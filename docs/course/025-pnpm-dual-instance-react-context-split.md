# 025. monorepo 双实例：登录为什么报 `WagmiProviderNotFoundError`

## 一句话结论

`packages/web3-core` 把 `wagmi` 写在了 `dependencies` 里，pnpm 严格隔离于是给它装了**第二份物理目录**；两份 wagmi 各自在模块加载时创建了一个 `React Context`，`WagmiProvider` 写进 A、`useConfig` 去读 B，就报 `'useConfig' must be used within 'WagmiProvider'`。修法要三管齐下：**`peerDependencies` + `pnpm.overrides` + Vite `resolve.dedupe`**。

---

## 问题背景

线上部署跑通后，点「登录」按钮，控制台立刻抛：

```
Uncaught WagmiProviderNotFoundError: `useConfig` must be used within `WagmiProvider`.
```

这个报错有三个迷惑之处：

1. **报错点在 `useConfig`，但 `useConfig` 根本不是我写的**——它来自 wagmi 内部；
2. **报错只在登录页出现**，首页、行情页、钱包页全都正常；
3. **错误文案说「没有 Provider」**，但 `main.tsx` 里明明写着 `<WagmiProvider>`。

第 3 点最坑：明明有 Provider 却说没有，说明**Provider 和读 Context 的那个 `useConfig` 根本不是同一个 Context 对象**。

---

## 原理

### 1. React Context 是模块级单例

wagmi 的 Context 在模块加载时就创建好了：

```js
// wagmi/dist/esm/context.js
export const WagmiContext = createContext(undefined)

export function WagmiProvider({ children, config }) {
  return createElement(WagmiContext.Provider, { value: config }, children)
}
```

`createContext(undefined)` 在**模块顶层**执行。同一份模块被加载几次，`createContext` 也只执行一次，但**两份不同的模块文件 = 两个不同的 Context 对象**。

### 2. pnpm 严格隔离 → 同一个包会被装成多份

pnpm 不做 npm 那种「提升到根 node_modules」，每个包只能看到自己 `package.json` 里声明过的依赖。于是：

- `apps/web3-dapp` 声明了 `wagmi: ^2.14.0` → 装一份
- `packages/web3-core` 也声明了 `wagmi: ^2.14.0` → **再装一份**

两份的**版本号完全一样**（都是 2.19.5），但它们在磁盘上是**两个独立的目录**，是两个独立的 JS 模块。

### 3. pnpm 目录名里的 peer 哈希决定是否分叉

pnpm 的物理目录名长这样：

```
node_modules/.pnpm/wagmi@2.19.5_@tanstack+quer_bd384d7863aebf7762bf7c9605744e99/
node_modules/.pnpm/wagmi@2.19.5_@tanstack+quer_0ccff35ed3d24df217ed06c55670912f/
```

`@tanstack+quer_<哈希>` 是 **peer 依赖组合的哈希**。只要两侧解析出的 peer 依赖版本不完全一致，哈希就不同，pnpm 就会认为是两个不同的包，各装一份。

本项目的传导链是：

```
porto（rainbowkit 的传递依赖）
  └─ zod → 3.25.76 或 4.6.7（两个大版本并存）
      └─ abitype（viem 的依赖）跟着分裂
          └─ viem 的 peer 组合分裂（2.23.2 / 2.58.8）
              └─ wagmi 的 peer 哈希分裂 → 两份 wagmi
```

lockfile 里的证据：

```
wagmi@2.19.5(...)(viem@2.58.8(...)(zod@4.6.7))(zod@4.6.7)
wagmi@2.19.5(...)(viem@2.58.8(...)(zod@3.25.76))(zod@3.25.76)
```

### 4. 于是 Context 分裂

```
main.tsx          →  import { WagmiProvider } from 'wagmi'      → 实例 A
useSiweAuth.ts    →  import { useSignMessage } from 'wagmi'      → 实例 B
                                                        ↑
                                    core 的文件在 packages/web3-core/ 下，
                                    解析时从 core 自己的 node_modules 找 → 实例 B
```

`WagmiProvider` 写进 **A 的 Context**，B 实例的 `useConfig()` 去读 **B 的 Context** → 读不到 → 抛错。

**为什么只有登录页炸？** 因为首页/行情页/钱包页用的都是 app 自己的 hook（`apps/web3-dapp/src/` 下），解析到实例 A，自洽。只有走 `@web3/core` 的两个流程会跨实例：

| 跨实例的 hook | 所在文件 | 影响的页面 |
| --- | --- | --- |
| `useSiweAuth` | `packages/web3-core/src/hooks/useSiweAuth.ts` | 登录页 |
| `useAaFlow` | `packages/web3-core/src/hooks/useAaFlow.ts` | 账户抽象页 |

### 5. 决定性证据

直接 import 两个物理实例的 Context 比对：

```js
const a = await import('.../wagmi@...0ccff35e/node_modules/wagmi/dist/esm/context.js')
const b = await import('.../wagmi@...bd384d78/node_modules/wagmi/dist/esm/context.js')

console.log(a.WagmiContext === b.WagmiContext)   // false
```

**版本号一模一样（2.19.5），Context 却不是同一个对象。** 这就是全部原因。

---

## 在本项目中的表现

### 诊断路径

1. **先分清「哪些正常、哪些炸」**——这一步直接指向根因：

   | 页面 | 用到的 wagmi 来源 | 结果 |
   | --- | --- | --- |
   | 首页 / 行情 / 钱包 | `apps/web3-dapp/src/**`（实例 A） | ✅ 正常 |
   | 登录 | `useSiweAuth` → 实例 B | ❌ 抛错 |
   | 账户抽象 | `useAaFlow` → 实例 B | ❌ 抛错 |

2. **数物理实例**：

   ```powershell
   Get-ChildItem node_modules\.pnpm -Directory -Filter "wagmi@*"
   # → 两个目录，版本相同、peer 哈希不同
   ```

3. **看各包指向谁**：

   ```powershell
   Get-Item apps\web3-dapp\node_modules\wagmi -Force | Select Target
   Get-Item packages\web3-core\node_modules\wagmi -Force | Select Target
   # → 两个不同的 .pnpm 路径
   ```

### 三处修复

**① 依赖层：core 把这些包改成 `peerDependencies`**

`packages/web3-core/package.json`：

```jsonc
{
  "dependencies": {
    "@account-abstraction/contracts": "^0.6.0",
    "ethers": "^6.13.5",
    "siwe": "^3.0.0",
    "zustand": "^5.1.0"
  },
  "peerDependencies": {
    "@rainbow-me/rainbowkit": "^2.2.8",
    "@tanstack/react-query": "^5.66.0",
    "react": "^19.0.0",
    "react-dom": "^19.0.0",
    "viem": "^2.23.0",
    "wagmi": "^2.14.0"
  },
  "devDependencies": {
    // 同一批包再声明一次，供 core 自己 typecheck / test 使用
    "@rainbow-me/rainbowkit": "^2.2.8",
    "@tanstack/react-query": "^5.66.0",
    "viem": "^2.23.0",
    "wagmi": "^2.14.0"
  }
}
```

**语义解释**：`@web3/core` 是一份「逻辑层源码」，它**假定宿主应用已经装好了 wagmi**，由宿主提供具体实例。这样它就不可能自己再养一份。

**② 根层：锁定 peer 依赖版本，掐断分裂链**

根 `package.json`：

```json
{
  "pnpm": {
    "overrides": {
      "viem": "2.58.8",
      "zod": "4.6.7"
    }
  }
}
```

只做 ① 是不够的——core 的 `devDependencies` 里那份 wagmi 仍可能因为 peer 哈希不同而另装一份。锁住 `viem` 和 `zod` 后，整条传导链收敛，peer 哈希统一。

**③ 构建层：Vite `resolve.dedupe` 兜底**

`apps/web3-dapp/vite.config.ts`：

```ts
resolve: {
  alias: { '@': path.resolve(__dirname, './src') },
  dedupe: [
    'wagmi',
    'viem',
    '@tanstack/react-query',
    '@rainbow-me/rainbowkit',
    'react',
    'react-dom',
  ],
}
```

`dedupe` 让所有裸导入统一指回项目根的那一份，**物理上杜绝 Context 分裂**。
`vitest.config.ts` 里也要配一份同样的——测试同样走 Vite resolver，只配 build 不配 test，等于留了个缺口。

### 修复效果实测

```
pnpm install
  Packages: +1 -41          ← 少装了 41 个包（省下来的都是重复实例）
```

lockfile 收敛：

```
wagmi 条目：1 条
zod   条目：1 条（4.6.7）
```

各包指向同一实体：

```
apps/web3-dapp   → wagmi@2.19.5_@tanstack+quer_0ccff35e...
packages/web3-core → wagmi@2.19.5_@tanstack+quer_0ccff35e...   ← 同一个
```

产物层面（`dist/assets/*.js` 全文搜索）：

```
WagmiProviderNotFoundError  →  web3-CZP0UzW8.js = 1 次
```

**只有 1 次**，说明产物里只有一份 wagmi（修复前会是 2 次）。

### 运行时实测（本地 dev server）

`pnpm dev` 起来后，在浏览器里实测：

| 检查项 | 结果 |
| --- | --- |
| 控制台 error | **0 条**（全程仅 1 条 Binance WebSocket warn，与 wagmi 无关） |
| `WagmiProviderNotFoundError` | **未复现** |
| 连接钱包弹窗 | 正常，5 个钱包全在（MetaMask / Rabby / OKX / 币安 / Browser） |
| `/`、`/login`、`/wallet`、`/aa`、`/token`、`/tools` | 全部正常渲染 |

**最直接的运行时证据**——用浏览器 Performance API 数一下实际加载了几份 wagmi：

```js
performance.getEntriesByType('resource')
  .filter(e => e.name.includes('wagmi.js')).length
// → 1
```

`viem.js` / `rainbowkit.js` / `react.js` / `react-dom_client.js` 也都是 **1**。

> 登录页能**完整渲染**本身就是有力证据：
> `useSiweAuth` 内部的 `useAccount` / `useSignMessage` 要是在 Provider 之外，
> React 会直接抛错卸载整棵组件树，页面会白屏或只剩半截。

---

## 注意事项 / 坑

### 1. 不能用「数 `.pnpm` 目录个数」判断是否分裂

pnpm **不会及时清理**不再被引用的孤儿目录。修完之后 `node_modules/.pnpm` 里还留着旧的 `wagmi@...bd384d78` 目录，但没有任何包引用它。

正确判据是「**各包自己的 `node_modules` 里指向的是不是同一个实体**」：

```js
fs.realpathSync('packages/web3-core/node_modules/wagmi')
  === fs.realpathSync('apps/web3-dapp/node_modules/wagmi')   // true 才算没分裂
```

`fs.realpathSync` 会**穿透 pnpm 在 Windows 上用的 junction**，一路解析到 `.pnpm` 下的真实目录。

### 2. PowerShell 删不掉 pnpm 的 junction

想手动造分裂来验证时：

```powershell
Remove-Item packages\web3-core\node_modules\wagmi -Force
# → Remove-Item : 未将对象引用设置到对象的实例。（NullReferenceException）
# → 而且非交互模式下会卡在「是否确实要继续?」的确认提示上
```

`cmd /c rmdir` 能删，但 IDE 沙箱会拦截。
**结论：别手动改 `node_modules`，要验证就改配置 + `pnpm install`。**

### 3. `Set-Content -Encoding UTF8` 会写 BOM，GitHub API 直接 400

```powershell
Set-Content -Path .tmp\dispatch-body.json -Value '{"ref":"main"}' -Encoding UTF8
curl.exe ... --data-binary "@.tmp/dispatch-body.json" ...
# → HTTP 400 {"message":"Problems parsing JSON"}
```

PowerShell 5.1 的 `-Encoding UTF8` 会写 **BOM**（`EF BB BF`），GitHub 拿到 BOM 就解析失败。

正确写法：

```powershell
$enc = New-Object System.Text.UTF8Encoding $false
[System.IO.File]::WriteAllText($path, '{"ref":"main"}', $enc)
```

### 4. 「用了 `dedupe` 就万事大吉」是错的

`dedupe` 只在**构建/测试解析阶段**生效，依赖树里那两份物理实例还在，磁盘和内存都白占，而且**任何新引入的单例包都可能重蹈覆辙**。

正解是「`peerDependencies` 治本 + `overrides` 收敛 + `dedupe` 兜底」三件套。

### 5. 这类 bug 必须靠自动检查兜住

靠人工点登录才发现，成本太高。项目已有两道防线（本次新增）：

**① `scripts/check-deps.mjs` 增加「单例包未分裂」检查**（CI 第一道闸门）：

```js
const SINGLETON_PACKAGES = [
  'wagmi', 'viem', '@tanstack/react-query',
  '@rainbow-me/rainbowkit', 'react', 'react-dom',
]
```

**② 回归测试**（`apps/web3-dapp/src/__tests__/wagmi-context.test.tsx`）：

```tsx
it('core 的 useSiweAuth 能拿到 app 侧 WagmiProvider 下发的 context', () => {
  const { result, unmount } = renderHook(() => useSiweAuth(), { wrapper: Wrapper })
  expect(typeof result.current.signIn).toBe('function')
  unmount()
})

it('缺少 WagmiProvider 时确实会抛错（证明上面的断言有效）', () => {
  expect(() => renderHook(() => useSiweAuth())).toThrow(/WagmiProvider/)
})
```

第二个测试是**反向验证**：证明第一个测试的通过不是因为断言写空了，而是真的拿到了 Context。
两个测试合起来才有意义——只写第一个，会得到一个「永远绿」的假测试。

---

## 小结

| 现象 | 根因 | 修法 |
| --- | --- | --- |
| `useConfig must be used within 'WagmiProvider'` | core 与 app 各有一份 wagmi，两个 React Context | core 改 `peerDependencies` |
| 为什么 pnpm 会装两份 | peer 依赖组合不同 → 目录名哈希不同 | 根 `pnpm.overrides` 锁 `viem`/`zod` |
| 怎么兜底 | 依赖层之外再加一层构建层保险 | Vite/Vitest `resolve.dedupe` |
| 怎么防止复发 | 人工点登录才能发现，成本太高 | `check-deps.mjs` 单例检查 + 回归测试 |

**一句话记住**：pnpm 严格隔离下，「版本号一样」不等于「同一个模块」。
凡是靠 React Context / 全局单例传状态的包（wagmi、react-query、react 本身），
在 monorepo 里都**必须**只有一个物理实例。