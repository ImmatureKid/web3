# 017. 在钱包列表里加入 OKX（欧意）和币安（Binance）

> **一句话结论**：RainbowKit 的 `@rainbow-me/rainbowkit/wallets` 包**现成导出** `okxWallet` 和 `binanceWallet`（共 76 个钱包预设），直接加进 `wallets` 数组即可。但 RainbowKit 的**默认列表里并没有这两个**（默认只有 safe / rainbow / base3 / metaMask / walletConnect 五个），所以必须**显式声明整个列表**——这也顺带把原先「有 projectId 就用默认列表」的分支改成了统一显式列表。

---

## 问题背景

- **原始疑问**：`wagmi.ts` 第 80-81 行，把币安和欧意加上
- **涉及文件**：[`src/config/wagmi.ts`](../src/config/wagmi.ts)
- **改动前状态**：

```tsx
wallets: hasRealProjectId
  ? undefined
  : [
      {
        groupName: '浏览器钱包',
        wallets: [metaMaskWallet, rabbyWallet, injectedWallet],
      },
    ],
```

- **关联笔记**：[014](./014-connect-wallet-flow-and-multi-wallet.md)

---

## 一、RainbowKit 提供了哪些钱包预设

实测 `@rainbow-me/rainbowkit/wallets` 的导出：

```
导出总数: 76
```

全量列表（节选，共 76 个）：

```
anchorageDigitalWallet, argentWallet, backpackWallet, base, baseAccount, berasigWallet
bestWallet, bifrostWallet, binanceWallet, bitgetWallet, bitskiWallet, bitverseWallet
bloomWallet, braveWallet, bybitWallet, clvWallet, coin98Wallet, coinbaseWallet
compassWallet, coreWallet, ctrlWallet, dawnWallet, desigWallet, enkryptWallet
foxWallet, frameWallet, frontierWallet, gateWallet, geminiWallet, imTokenWallet
injectedWallet, iopayWallet, kaiaWallet, kaikasWallet, krakenWallet, kresusWallet
ledgerWallet, magicEdenWallet, mecoWallet, metaMaskWallet, mewWallet, nestWallet
novaWallet, oktoWallet, okxWallet, omniWallet, oneInchWallet, oneKeyWallet
paraSwapWallet, phantomWallet, portoWallet, rabbyWallet, rainbowWallet, ramperWallet
readyWallet, roninWallet, safeWallet, safeheronWallet, safepalWallet, seifWallet
subWallet, tahoWallet, talismanWallet, tokenPocketWallet, tokenaryWallet, trustWallet
uniswapWallet, universalProfilesWallet, valoraWallet, walletConnectWallet, wigwamWallet
xPortalWallet, xdefiWallet, zealWallet, zerionWallet, zilPayWallet
```

**`okxWallet` 和 `binanceWallet` 都在，不需要自己实现。**

---

## 二、关键发现：RainbowKit 默认列表里没有它们

这是本次改动最重要的认知。实测 `getDefaultConfig` 的实现：

```js
// node_modules/@rainbow-me/rainbowkit/dist/index.js
var getDefaultConfig = ({ appName, wallets, projectId, ... }) => {
  const connectors = connectorsForWallets(
    wallets || [
      {
        groupName: "Popular",
        wallets: [
          safeWallet,
          rainbowWallet,
          base3,
          metaMaskWallet,
          walletConnectWallet
        ]
      }
    ],
    { projectId, ... }
  )
  return createConfig({ connectors, chains, ... })
}
```

**默认列表只有 5 个钱包：Safe / Rainbow / Base / MetaMask / WalletConnect。**

这意味着：

| 场景 | 原代码行为 | 是否含 OKX/币安 |
| --- | --- | --- |
| **有真实 projectId** | `wallets: undefined` → 用默认列表 | ❌ **没有** |
| **无 projectId** | 显式列表 `[metaMask, rabby, injected]` | ❌ **没有** |

> **所以原代码的两种分支都需要改。** 只在「无 projectId」分支里加是不够的。

---

## 三、OKX / 币安 是「双模钱包」

`okxWallet` 的实现（`dist/wallets/walletConnectors/chunk-XGDZDZJL.js`）：

```js
var okxWallet = ({ projectId, walletConnectParameters }) => {
  const isOKXInjected = hasInjectedProvider({ namespace: "okxwallet" });
  const shouldUseWalletConnect = !isOKXInjected;
  return {
    id: "okx",
    name: "OKX Wallet",
    rdns: "com.okex.wallet",
    ...
    qrCode: shouldUseWalletConnect ? { getUri: (uri) => uri, instructions: {...} } : void 0,
    extension: { instructions: {...} },
  }
}
```

`binanceWallet` 同理（`chunk-DHYFE65T.js`）：

```js
var binanceWallet = ({ projectId, walletConnectParameters }) => {
  const isBinanceInjected = hasInjectedProvider({
    namespace: "binancew3w.isExtension",
    flag: "isBinance"
  });
  const shouldUseWalletConnect = !isBinanceInjected;
  return {
    id: "binance",
    name: "Binance Wallet",
    rdns: "com.binance.wallet",
    installed: !shouldUseWalletConnect ? isBinanceInjected : void 0,
    ...
  }
}
```

### 行为矩阵

| 浏览器状态 | 走的通道 | 需要 projectId？ |
| --- | --- | --- |
| **装了 OKX / 币安扩展** | EIP-1193 注入 | ❌ **不需要** |
| **没装扩展** | WalletConnect 扫码 | ✅ 需要 |

**关键点：这个判断在工厂函数被调用时执行**，而 `WalletList.wallets` 存的正是工厂函数本身：

```ts
export type WalletList = {
  groupName: string;
  wallets: CreateWalletFn[];   // ← 存函数，不是函数调用结果
}[];
```

RainbowKit 内部在 `connectorsForWallets` 里才调用它们：

```js
for (const createWallet of wallets) {
  const wallet = createWallet({ projectId, appName, appIcon, ... });
  ...
}
```

**所以是运行时自适应的**——同一个构建产物，有扩展走注入、没扩展走扫码。

---

## 四、最终改动

### `src/config/wagmi.ts`

**导入：**

```tsx
import { getDefaultConfig, type WalletList } from '@rainbow-me/rainbowkit'
import {
  injectedWallet,
  metaMaskWallet,
  rabbyWallet,
  okxWallet,
  binanceWallet,
  walletConnectWallet,
} from '@rainbow-me/rainbowkit/wallets'
```

**钱包列表（新增 `walletList` 常量）：**

```tsx
/**
 * 钱包列表（显式指定，不再使用 RainbowKit 默认列表）。
 *
 * 默认列表只有 `safe / rainbow / base3 / metaMask / walletConnect` 五个，
 * 不包含 OKX、币安等国内常用钱包，因此这里改为显式声明。
 *
 * - 「浏览器钱包」：扩展注入类钱包。浏览器装了对应扩展即可用，走 EIP-1193 注入，
 *   **不经过 WalletConnect，不需要 projectId**。
 * - 「移动端 / 扫码」：走 WalletConnect 协议，必须配置真实的 projectId 才可用，
 *   否则点击会向 Reown 服务端发起无效请求（403/400 噪音）。
 *
 * OKX / 币安 属于 RainbowKit 的「注入优先、WalletConnect 兜底」双模钱包：
 * 浏览器检测到对应扩展时走注入（无需 projectId），未安装时自动回退为扫码连接。
 */
const walletList: WalletList = [
  {
    groupName: '浏览器钱包',
    wallets: [metaMaskWallet, rabbyWallet, okxWallet, binanceWallet, injectedWallet],
  },
  ...(hasRealProjectId
    ? [{ groupName: '移动端 / 扫码', wallets: [walletConnectWallet] }]
    : []),
]
```

**传给 `getDefaultConfig`：**

```tsx
export const wagmiConfig = getDefaultConfig({
  appName: APP_NAME,
  projectId,
  chains: supportedChains,
  ssr: true,
  /** 显式钱包列表，见上方 walletList 注释 */
  wallets: walletList,
})
```

### 三个设计决策

#### ① 为什么不用 `wallets: undefined` 走默认列表

默认列表不含 OKX/币安，**用户需求无法满足**。

而且显式声明的另一个好处是**行为可控**：默认列表里的 Safe / Rainbow / Base3 是 RainbowKit 自家钱包，对国内用户意义不大。

#### ② 为什么 OKX / 币安 放在「浏览器钱包」组而不是扫码组

因为它们**装了扩展就走注入，不需要 projectId**。

放这里 → 装了扩展的用户直接可用；没装的用户看到的是下载引导（`downloadUrls` 里带了 Chrome / Edge / Firefox / 移动端地址），有 projectId 时扫码也能用。

#### ③ 为什么把 `walletConnectWallet` 单独拆一组并条件启用

- **有真实 projectId** → 提供通用扫码入口，任何移动端钱包都能连
- **无真实 projectId** → 不注册。原来的注释说明了原因：WalletConnect 会向 Reown 服务端拉远程配置，占位 projectId 会产生 403/400 噪音

**展开运算符 `...(cond ? [...] : [])`** 让「条件分组」写起来很干净，TS 也能正确推断出 `WalletList` 类型。

---

## 五、验证

### ① TypeScript 类型

```
npm run typecheck
→ tsc -b --noEmit
→ exit=0
```

`WalletList.wallets` 的类型是 `CreateWalletFn[]`：

```ts
export type CreateWalletFn = (
  createWalletParams: CoinbaseWalletOptions
    & Omit<WalletConnectWalletOptions, 'projectId'>
    & DefaultWalletOptions
) => Wallet;
```

而三个钱包工厂的类型是：

| 钱包 | 类型签名 |
| --- | --- |
| `okxWallet` | `({ projectId, walletConnectParameters }: OKXWalletOptions) => Wallet` |
| `binanceWallet` | `({ projectId, walletConnectParameters }: BinanceWalletOptions) => Wallet` |
| `walletConnectWallet` | `({ projectId, options }: WalletConnectWalletOptions) => Wallet` |

**函数参数逆变**下，`CreateWalletFn` 的参数类型是它们参数类型的超集，因此全部兼容 ✅

### ② 运行时注册结果（Node 实测）

调用 RainbowKit 内部的 `connectorsForWallets` 验证：

```
════════════════════════════════════════
  hasRealProjectId = false
════════════════════════════════════════
  分组数: 1
  ▸ 浏览器钱包  (5 个)
      - MetaMask         id=metaMask  rdns=io.metamask          → WalletConnect(扫码)
      - Rabby Wallet     id=rabby     rdns=io.rabby             → 注入(injected)
      - OKX Wallet       id=okx       rdns=com.okex.wallet      → WalletConnect(扫码)
      - Binance Wallet   id=binance   rdns=com.binance.wallet   → WalletConnect(扫码)
      - Browser Wallet   id=injected  rdns=undefined            → 注入(injected)
  → connectorsForWallets 生成 5 个 connector

════════════════════════════════════════
  hasRealProjectId = true
════════════════════════════════════════
  分组数: 2
  ▸ 浏览器钱包  (5 个)      ← 同上
  ▸ 移动端 / 扫码  (1 个)
      - WalletConnect    id=walletConnect  → WalletConnect(扫码)
  → connectorsForWallets 生成 7 个 connector
```

> **为什么 Node 里 OKX/币安显示为「扫码」？**
> 因为 Node 环境下没有 `window`，`hasInjectedProvider()` 必然返回 false → `shouldUseWalletConnect = true`。
> **这恰好证明了双模机制存在**，也说明浏览器里装了扩展时会自动切到注入模式。
>
> connector 数量比钱包多，是因为 RainbowKit 会为 WalletConnect 类钱包额外创建一个 modal connector。

### ③ 浏览器实测

```
打开 http://localhost:5174/ → 点击「连接钱包」→ 弹窗
```

**弹窗内容：**

| 分组名称 | 组内钱包显示名 |
| --- | --- |
| **浏览器钱包** | MetaMask、Rabby Wallet、**OKX Wallet**、**Binance Wallet**、Browser Wallet |

- ✅ `OKX Wallet` 存在，DOM `data-testid="rk-wallet-option-okx"`，图标黑底白色 OKX 标识
- ✅ `Binance Wallet` 存在，DOM `data-testid="rk-wallet-option-binance"`，图标黄色菱形
- ✅ 只有 1 个分组（「移动端 / 扫码」未出现，因为未配置 `VITE_WALLETCONNECT_PROJECT_ID`）
- ✅ **控制台无 WalletConnect 403/400 错误、无 React 报错**
- ✅ 网络面板无任何 `walletconnect.com` / `reown.com` 请求

### ④ 构建产物

```
dist/assets/okxWallet-QOP2OIPE-KJdrgOlU.js        ← 图标按需动态 import
dist/assets/binanceWallet-RCEFB436-BQzVuR1w.js
built in 16.19s
```

**图标资源是独立的 chunk**（`iconUrl: async () => (await import("./okxWallet-QOP2OIPE.js")).default`），**不进入主包**，只有弹窗渲染时才加载。

---

## 六、注意事项 / 坑

### 坑 1：别只改「无 projectId」分支

原代码是三元表达式，**两个分支都要考虑**。有 projectId 走默认列表，而默认列表**恰恰没有** OKX/币安。

### 坑 2：`wallets` 数组里存的是**函数**，不是调用结果

```ts
wallets: [metaMaskWallet, rabbyWallet, okxWallet, binanceWallet, injectedWallet]
//        ↑ 函数引用，不是 metaMaskWallet({ projectId })
```

如果写成 `metaMaskWallet({ projectId })`，会得到 `Wallet` 对象而不是 `CreateWalletFn` → **类型报错**。

好处是：**注入检测延后到运行时**，同一份产物能适配「有扩展 / 无扩展」两种环境。

### 坑 3：钱包显示名是英文

实测显示的是 `OKX Wallet` / `Binance Wallet`，**不是中文**。

RainbowKit 的显示名由钱包预设自身定义（`name: "OKX Wallet"`），要改中文得用 `WalletList` 之外的 `WalletDetails` 定制，或者装 `@rainbow-me/rainbowkit-locales` + `RainbowKitProvider` 的 `locale` 属性（后者改的是界面文案，不改钱包名）。

### 坑 4：无 projectId 时，未装扩展的用户点了 OKX/币安会报错

这是双模设计的固有行为——没装扩展 → 回退 WalletConnect → 占位 projectId 无效。

**规避方式**：装扩展（推荐），或配置真实的 `VITE_WALLETCONNECT_PROJECT_ID`。

**权衡**：如果为了「零噪音」而不注册 OKX/币安，**装了扩展的用户也连不上**——得不偿失。

### 坑 5：`injectedWallet` 要放最后

`injectedWallet` 是「其他浏览器钱包」的**通用兜底入口**（显示为 "Browser Wallet"）。放在列表末尾，避免抢在具名钱包前面。

---

## 七、小结

| 问题 | 答案 |
| --- | --- |
| **OKX / 币安要不要自己实现** | ❌ **不用**，`@rainbow-me/rainbowkit/wallets` 现成导出，共 76 个预设 |
| **为什么不能只加到现有数组** | 因为 RainbowKit **默认列表里没有它们**（默认只有 5 个），必须显式声明整个列表 |
| **这两个钱包需要 projectId 吗** | **装了扩展就不需要**（注入模式）；没装才回退扫码 |
| **改动后弹窗长什么样** | 1 个分组「浏览器钱包」：MetaMask / Rabby Wallet / **OKX Wallet** / **Binance Wallet** / Browser Wallet |
| **验证结果** | typecheck exit=0、build 成功、浏览器实测两个钱包均出现、无 WC 报错 |

**一句话记忆**：
> **RainbowKit 的默认列表只有 5 个钱包（不含 OKX/币安），要加国内钱包必须显式声明 `wallets`；而 OKX/币安是「注入优先、WC 兜底」的双模钱包——装了扩展就能用，连 projectId 都不需要。**