# 034. 中英文切换怎么加——自研 i18n + 复用 RainbowKit 的 locale

> **一句话结论**：不装 `react-i18next`，用 `packages/web3-core/src/i18n/` 里三个文件（`zh.ts` / `en.ts` / `index.ts`）实现一套约 200 行的自研 i18n——中文蓝本推导英文类型、`tsc` 阶段强制两边同步、组件用 `useI18n()` 订阅语言、逻辑层用模块级 `t()` 翻译错误消息；RainbowKit 弹窗文案另外走它自带的 `locale` prop，钱包分组标题则运行时改写 `rkDetails.groupName`，**不重建 wagmi config**。

---

## 问题背景

- 提问位置：整个项目（`apps/web3-dapp/src/**` + `packages/web3-core/src/**`）
- 原始疑问：「在项目里面把切换中英文加上」
- 涉及代码：
  - 新增 `packages/web3-core/src/i18n/{types.ts,zh.ts,en.ts,index.ts}`
  - 新增 `packages/web3-core/src/__tests__/i18n.test.ts`
  - 新增 `apps/web3-dapp/src/components/providers/RainbowKitLocaleProvider.tsx`
  - 改 `apps/web3-dapp/src/main.tsx`、`components/layout/Header.tsx`
  - 改 `packages/web3-core/src/config/{constants.ts,wagmi.ts}`
  - 改 core 的 `api/{http,market,stream,siwe,aaBundler}.ts`、`hooks/{useKlines,useMarketData,useAaFlow,useToken,useSiweAuth}.ts`
  - 改 app 的 23 个组件 / 页面

### 先盘清楚：项目里的「文案」有三类

在动手之前必须分清这三类，因为它们的解决方式**完全不同**：

| 类别 | 例子 | 归属 |
| --- | --- | --- |
| ① 项目自己的界面文案 | 「最新价」「账户概览」「流程被拒绝」 | 自研 i18n 字典 |
| ② 逻辑层抛出的错误消息 | `请求失败: HTTP 500`、`nonce 校验失败：期望 N` | 自研 i18n 字典（模块级 `t()`） |
| ③ 第三方 UI 库的固定文案 | RainbowKit 弹窗里的「Connect Wallet」「Install」 | RainbowKit 自带的 `locale` prop |

第 ③ 类最容易被漏掉——只做 ① 的话，切换到英文后点开「连接钱包」，弹窗里还是英文的 Connect Wallet（或者反过来中文界面里冒出英文弹窗），体验是割裂的。

---

## 原理

### 一、为什么不用 `react-i18next`

不是「不能用」，是**不划算**：

1. **零新依赖**。项目已经有 zustand，语言状态用 `create + persist` 存，和 `marketStore` / `authStore` 是同一套写法。多引一个 i18n 框架等于多一套心智模型、多一份 lockfile 变动。
2. **本项目只需要两种语言、约 200 条文案**。i18next 的核心价值（复数规则、日期/数字格式化、插值回退链、命名空间按需加载）在中文 + 英文的场景里几乎用不上。
3. **类型安全要自己拿到**。这是最关键的一点：`react-i18next` 的 `t()` 入参是 `string`，写错 key 要到运行时才发现。而本项目可以让**类型系统**强制中文与英文同步。

### 二、三层结构：中文是唯一真源

```
packages/web3-core/src/i18n/
├── types.ts   # Locale / Localized<T> / TranslateParams（不依赖字典，无循环引用）
├── zh.ts      # 中文蓝本，as const —— 全部文案的 source of truth
├── en.ts      # 英文字典，类型是 Localized<typeof zh>
└── index.ts   # 运行时：查表、插值、zustand store、useI18n
```

`zh.ts` 用 `as const`，所以它的类型保留了**字面量**（`'最新价'` 而不是 `string`）。英文这一侧用 `Localized<T>` 把字面量「擦掉」但保留结构：

```ts
export type Localized<T> = {
  [K in keyof T]: T[K] extends string ? string : Localized<T[K]>
}
```

于是 `en.ts` 里**少一个 key、多一个 key、拼错一个 key**，`tsc` 立刻报错：

```
src/i18n/en.ts(35,5): error TS2353: Object literal may only specify known properties,
and 'lastPric' does not exist in type 'Localized<{ lastPrice: "最新价"; ... }>'
```

> ⚠️ 这里踩过一个坑：字典表写成 `Record<Locale, Dict>` 会报 TS2322——
> `Dict = typeof zh` 保留字面量类型，而英文 value 是普通 `string`，塞不进去。
> 正确写法是 `Record<Locale, Localized<Dict>>`。

### 三、key 的类型：把嵌套字典摊平成点分路径

```ts
type Leaves<T> = {
  [K in keyof T & string]: T[K] extends string ? K : `${K}.${Leaves<T[K]>}`
}[keyof T & string]

export type TranslateKey = Leaves<Dict>
```

`{ market: { lastPrice: '最新价' } }` → `'market.lastPrice'`。
于是 `t()` 的入参是**字面量联合**而不是 `string`：

```ts
translate(locale, key: TranslateKey, params?)  // 传错 key 编译期就红
```

这还带来一个附带好处：组件里导航项、阶段名这类「一组 key」可以写成类型安全的数组：

```ts
const NAV_ITEMS: { to: string; labelKey: TranslateKey }[] = [
  { to: '/', labelKey: 'nav.market' },
  { to: '/wallet', labelKey: 'nav.wallet' },
  ...
]
```

### 四、双通道：`useI18n()` vs 模块级 `t()`

| | `useI18n()`（组件里） | 模块级 `t()`（api / hooks 里） |
| --- | --- | --- |
| 是否订阅 locale | ✅ 订阅，变化即重渲染 | ❌ 每次调用现读 `getState().locale` |
| 典型用途 | 界面文案 | 抛错时的错误消息 |
| 切换语言后 | 立即变 | **已生成的旧文案不变**，只影响之后新产生的内容 |

```ts
// 组件里
const { t, locale, toggleLocale } = useI18n()

// 逻辑层（不是 React 组件，没法用 hook）
throw new Error(t('error.siweNonceUsed'))
```

`useI18n()` 内部返回的 `t` 是 `useCallback(..., [locale])`，所以 locale 一变，依赖它的 `useMemo` 也会重算——**这也是为什么 `useMemo` 的依赖数组里必须有 `t`**（见下方坑位）。

### 五、找不到 key 时返回 key 本身

```ts
export function translate(locale, key, params?) {
  const template = lookup(DICTIONARIES[locale] ?? DICTIONARIES[DEFAULT_LOCALE], key)
  if (template === undefined) return key   // ← 不返回空串
  return interpolate(template, params)
}
```

漏翻的时候界面上直接显示 `market.lastPrice`，一眼看出是哪个 key 没配；返回空串的话页面上就是一片空白，排查全靠猜。

### 六、RainbowKit 的三层本地化

RainbowKit 自带 40+ 语言包，通过 `RainbowKitProvider` 的 `locale` prop 注入，它管的是**钱包弹窗里的固定文案**：

```tsx
<RainbowKitProvider locale={RAINBOWKIT_LOCALE[locale]} ... />
// RAINBOWKIT_LOCALE = { zh: 'zh-CN', en: 'en' }
```

**运行时改这个 prop 是生效的**——读它的源码 `I18nProvider` 就能看到：

```js
var I18nProvider = ({ children, locale }) => {
  const [updateCount, setUpdateCount] = useState(0)
  useEffect(() => {
    if (locale && locale !== i18n.locale) setLocale(locale)
    else if (!locale && browserLocale && browserLocale !== i18n.locale) setLocale(browserLocale)
  }, [locale, browserLocale])
  const memoizedValue = useMemo(() => ({ ... }), [updateCount])
  ...
}
```

`useEffect` 依赖 `locale` → `setLocale` → `i18n.onChange` → `setUpdateCount` → 重渲染。所以**不需要重建 RainbowKitProvider**，更不需要重建 wagmi config。

第三层是 RainbowKit 的**钱包分组标题**（「浏览器钱包」/「移动端 / 扫码」）。这个没有官方 API 可用：

- RainbowKit 内置可翻译的分组名只有 `Recommended / Other / Popular / More / Others / Installed`，自定义分组名一律原样显示；
- `groupName` 是在 `getDefaultConfig()` 创建 connector 时**一次性固化**的，之后切语言不会更新。

解决办法是直接改写 connector 上的 `rkDetails.groupName`——ConnectModal 每次打开都会重新读 `useWalletConnectors()`（它把 `rkDetails` 展开到 wallet 对象上），所以改完立刻生效：

```ts
function applyWalletGroupNames(): void {
  for (const connector of wagmiConfig.connectors) {
    const rk = (connector as { rkDetails?: { id?: string; groupName?: string } }).rkDetails
    if (!rk || typeof rk.groupName !== 'string') continue   // EIP-6963 注入式钱包没有 rkDetails
    rk.groupName = t(GROUP_NAME_KEYS[rk.id ?? ''] ?? 'wallet.groupBrowser')
  }
}

applyWalletGroupNames()
useI18nStore.subscribe(() => applyWalletGroupNames())
```

> **为什么不「重建 wagmi config」？** config 变化会让 wagmi 重建 client，中断进行中的签名 / 交易，并让钱包连接状态短暂掉线。改一个字符串的代价不该这么大。

### 七、持久化：浏览器用 localStorage，Node 降级到内存

语言用 zustand `persist` 存到 `localStorage`，刷新后保持：

```ts
export const useI18nStore = create<I18nState>()(
  persist((set) => ({ locale: DEFAULT_LOCALE, setLocale, toggleLocale }), {
    name: STORAGE_KEY,
    storage: createJSONStorage(() => i18nStorage),
    partialize: (state) => ({ locale: state.locale }),
  }),
)
```

`resolveStorage()` 的逻辑是：浏览器用 `localStorage`；Node（vitest / 构建脚本）里 `localStorage` 不存在或访问直接抛错，就降级到一个**内存实现**（挂在 `globalThis` 上，保证同一进程内多次加载模块共享同一份数据）。

不自己实现的话，zustand 在 storage 缺失时只会打一串
`[zustand persist middleware] Unable to update item 'web3-i18n-store', the given storage is currently unavailable.`
然后悄悄放弃持久化——测试里既吵又没法断言。

---

## 在本项目中的表现

### 1. 目录与依赖方向

i18n 属于**逻辑层**，所以放在 `@web3/core` 里，app 与未来的 ui 包都能复用；core 不依赖 ui，分层方向不变。

```
apps/web3-dapp  →  packages/web3-core （i18n / api / hooks / store / config / types）
```

### 2. Header 里的切换按钮

按钮上显示的是「**切过去**」的语言（当前中文就显示 `English`）：

```tsx
const { t, locale, toggleLocale } = useI18n()
...
<button type="button" onClick={toggleLocale}
  title={t('header.languageLabel')} aria-label={t('header.languageLabel')}>
  {locale === 'zh' ? t('header.languageEn') : t('header.languageZh')}
</button>
```

### 3. RainbowKit locale 的注入点

单独抽一个 Provider 文件（**不要写在 `main.tsx` 里**，见坑位）：

```tsx
// apps/web3-dapp/src/components/providers/RainbowKitLocaleProvider.tsx
export default function RainbowKitLocaleProvider({ children }: { children: ReactNode }) {
  const locale = useI18nStore((state) => state.locale)
  return (
    <RainbowKitProvider locale={RAINBOWKIT_LOCALE[locale]} modalSize="compact" ...>
      {children}
    </RainbowKitProvider>
  )
}
```

### 4. 逻辑层的错误消息也走字典

```ts
// packages/web3-core/src/api/http.ts
throw new Error(t('error.httpFailed', { status: res.status }))

// packages/web3-core/src/hooks/useAaFlow.ts
detail: t('aa.stepEstimateDetail', {
  callGasLimit: gas.callGasLimit.toString(),
  verificationGasLimit: gas.verificationGasLimit.toString(),
  preVerificationGas: gas.preVerificationGas.toString(),
})
```

### 5. 常量表里的展示文案也要改

`TIMEFRAMES` 原来直接写死中文 `label`，切到英文会露出「1分 / 1小时」。改成只存**不可翻译**的数据，展示文案用 key：

```ts
export const TIMEFRAMES: { value: Timeframe; labelKey: TranslateKey; seconds: number }[] = [
  { value: '1m', labelKey: 'market.timeframe1m', seconds: 60 },
  ...
]
```

```tsx
{TIMEFRAMES.map((tf) => <button key={tf.value}>{t(tf.labelKey)}</button>)}
```

### 6. 类型系统管不到的地方，用测试兜住

`zh.ts` / `en.ts` 的**占位符名**不会被类型校验（两边都写 `{count}` 才对，写成 `{cnt}` 类型上照样通过，但插值会静默失效）。所以加了一个字典结构测试：

```ts
it('占位符名两边一致（类型系统管不到，靠测试兜住）', () => {
  for (const key of Object.keys(flatZh)) {
    expect(placeholders(flatEn[key]), `${key} 占位符不一致`).toEqual(placeholders(flatZh[key]))
  }
})
```

同文件还测了：中英 key 集合一致、没有空字符串、英文侧不含全角标点、`translate` 的插值与 fallback、`t()` 跟随 store、写入 storage、以及「重新加载模块后从 storage 恢复语言」（模拟刷新页面）。

### 7. 改造范围

| 层 | 文件数 | 说明 |
| --- | --- | --- |
| app 组件 / 页面 | 23 | 行情、图表、代币、登录、账户抽象、工具箱、Header |
| core api / hooks | 7 | 全部会显示到界面上的错误消息与状态文案 |
| core config | 2 | `wagmi.ts`（钱包分组）、`constants.ts`（周期标签） |

---

## 注意事项 / 坑

### ① 模块级 `t()` 不订阅 locale

`api/` `hooks/` 里用的是模块级 `t()`，它每次调用现读 `getState().locale`，**不订阅**。所以切换语言后，**已经生成过**的文案不会变（比如切换前就报出来的错误仍显示中文）。这是可接受的取舍：组件内一律用 `useI18n()`，逻辑层的错误消息只要是「切换之后新产生」的就没问题。

### ② `bigint` 必须显式 `.toString()`

```ts
export type TranslateParams = Record<string, string | number>
```

`bigint` 既不是 `string` 也不是 `number`，直接传会类型报错。所有链上数值（`gas.callGasLimit`、`nonce`、`actualGasUsed`）都要 `.toString()`。

### ③ 占位符名不被类型系统校验

见上文。中文写 `{count}`、英文写成 `{cnt}` 类型上完全合法，但英文界面会残留一段 `{cnt}`。已用单元测试兜住。

### ④ 变量名 `t` 会被遮蔽

```tsx
const { t } = useI18n()
{TIMEFRAMES.map((t) => ...)}   // ← 这里的 t 遮蔽了翻译函数，t('...') 直接报错
```

改法：把 map 的参数改名（`tf`），**包括 `className` 里的 `timeframe === t.value`**——最容易漏的就是 JSX 属性里的那一处。

### ⑤ `useMemo` 的依赖数组漏了 `t`

`ToolsPage` 里有四个 `useMemo`（viemEncoded / ethersEncoded / ethersDecoded / addressInfo），依赖数组原本是 `[]`，但函数体里用了 `t`。后果有两个：切语言后文案不更新 + eslint `react-hooks/exhaustive-deps` 报警。全部改成 `[t]`。

### ⑥ 全角标点

中文模板里的 `（24 小时内有效）` 括号是全角，直接照搬到英文会变成 `（valid for 24 hours）`。做法是把括号**收进模板**：

```ts
// zh
valid24h: '（24 小时内有效）',
// en
valid24h: '(valid for 24 hours)',
```

同理，`auth.signHint` 里夹着 `<b>` 标签导致中英句子结构不同，就拆成 `signHint` + `signHintTail` 两段。

### ⑦ 不要在 `main.tsx` 里定义组件

一开始把 `RainbowKitLocaleProvider` 直接写在 `main.tsx` 里，eslint 立刻报：

```
warning  Fast refresh only works when a file has exports.
```

入口文件里定义组件会让 Vite 的 React Fast Refresh 失效——改一处文案就要整页刷新。抽到 `components/providers/RainbowKitLocaleProvider.tsx` 就好了。

### ⑧ 别用重建 wagmi config 的方式做「运行时改文案」

config 变化 = wagmi 重建 client = 中断进行中的签名 / 交易 + 钱包短暂掉线。改 `rkDetails.groupName` 这种可变属性就够了。

### ⑨ 纯文本化的取舍

`token.eventsNote`、`auth.boundary`、`token.intro`、`aa.intro` 这几段原本含 `<code>` 内联样式（等宽字体标协议名）。改成字典后是纯文本渲染，**牺牲了内联代码高亮**，换来翻译一致性。协议名（`eth_subscribe` / `EntryPoint` / `UserOperation`）在英文语境下本来就无需高亮，可以接受。

### ⑩ 漏网的「写死文案」不止在组件里

`config/constants.ts` 的 `TIMEFRAMES` 就是典型：它是「配置」不是「组件」，很容易被漏掉。改造时可以写个脚本扫一遍**非注释行里的中文字符串**来兜底（本次扫完只剩这一处）。

---

## 小结

- **不引第三方 i18n 框架**：`zh.ts`（`as const`）→ `en.ts`（`Localized<typeof zh>`）→ `index.ts`（运行时），约 200 行，零新依赖，和项目现有的 zustand 写法同构。
- **类型系统当第一道防线**：`Localized<T>` 保证 key 集合一致，`Leaves<T>` 让 `t()` 只接受合法 key；占位符名这类管不到的，用单元测试补上。
- **双通道**：组件用 `useI18n()`（订阅 + 重渲染），逻辑层用模块级 `t()`（不订阅，现读现用）。
- **找不到 key 返回 key 本身**，漏翻一眼可见。
- **RainbowKit 三层**：弹窗文案走 `locale` prop（运行时改 prop 即生效）；钱包分组标题运行时改写 `rkDetails.groupName`；项目自身文案走自研字典。**绝不重建 wagmi config**。
- **持久化**：`persist` + `localStorage`，Node 环境降级到内存实现（顺带让测试能断言）。
- 真正耗时的不是写 i18n 本身，而是**把散落在 30 多个文件里的写死文案全部找出来**——包括 `constants.ts` 这种「配置型」文件，以及 `className` 里、`useMemo` 依赖数组里那些容易被忽略的角落。