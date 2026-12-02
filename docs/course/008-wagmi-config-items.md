# 008. wagmiConfig 的每个配置从哪来、干什么用

> **一句话结论**：`getDefaultConfig` 最终调用的是 wagmi 的 `createConfig`，它接受 11 个配置项。其中 **5 个是本项目显式传的**（`appName` / `projectId` / `chains` / `ssr` / `wallets`），**6 个是 RainbowKit 或 wagmi 自动填的默认值**。本文逐项说明每个配置的来源和作用。

---

## 问题背景

- **原始疑问**：解释一下 wagmiConfig 这几个配置都是怎么来的，并且说出各自的作用
- **涉及文件**：[`src/config/wagmi.ts`](../src/config/wagmi.ts)、`node_modules/@wagmi/core/dist/esm/createConfig.js`

---

## 原理：配置的三个来源

```
┌─ 第 1 层：我们的代码 ─────────────────────────────────┐
│  getDefaultConfig({                                    │
│    appName, projectId, chains, ssr, wallets            │
│  })                                                    │
└───────────────────────┬───────────────────────────────┘
                        │  RainbowKit 补默认值
┌───────────────────────▼───────────────────────────────┐
│  createConfig({                                        │
│    chains,                                             │
│    connectors,        ← RainbowKit 生成的 connector 列表 │
│    transports,        ← RainbowKit 按 chains 生成的     │
│    ssr,               ← 透传                           │
│    multiInjectedProviderDiscovery: true,  ← RainbowKit 固定 │
│  })                                                    │
└───────────────────────┬───────────────────────────────┘
                        │  wagmi 补默认值
┌───────────────────────▼───────────────────────────────┐
│  createStore(persist(subscribeWithSelector(...)))      │
│    storage: createStorage({ storage: getDefaultStorage() })  ← wagmi 默认 │
│    syncConnectedChain: true                                  ← wagmi 默认 │
└────────────────────────────────────────────────────────┘
```

---

## 逐项拆解：显式配置的 5 个

### 1. `appName`

```ts
appName: APP_NAME
```

**来源**：[`src/config/constants.ts`](../src/config/constants.ts)

```ts
export const APP_NAME = import.meta.env.VITE_APP_NAME || 'Web3 DApp Starter'
```

**作用**：① WalletConnect 握手时告诉对端「我是哪个应用」；② 在 RainbowKit 的连接弹窗里显示应用标识；③ 某些钱包（如 Trust Wallet）会把它写进连接请求。

**注意**：它必须**全局唯一且稳定**，因为部分钱包会记住第一次授权的应用名。

### 2. `projectId`

```ts
projectId
```

**来源**：

```ts
const projectId = import.meta.env.VITE_WALLETCONNECT_PROJECT_ID || 'placeholder-project-id'
```

**作用**：WalletConnect 协议的项目标识。向 [Reown Cloud](https://cloud.reown.com) 申请。

**没有会怎样**：

| 场景 | 结果 |
| --- | --- |
| 装了钱包扩展 + 走注入式 | ✅ 正常工作，projectId 根本用不到 |
| 手机扫码（WalletConnect） | ❌ 向 Reown 服务端握手被拒（403/400） |

**来源分类**：环境变量（运行时可配）→ 决定「有没有真实值」→ 决定 `wallets` 用哪套列表。

### 3. `chains`

```ts
chains: supportedChains
```

**来源**：[`src/config/wagmi.ts`](../src/config/wagmi.ts) 里的 `supportedChains`

```ts
export const supportedChains = [
  withRpc(mainnet), withRpc(arbitrum), withRpc(optimism),
  withRpc(base), withRpc(bsc), withRpc(polygon), sepolia,
] as const satisfies readonly [Chain, ...Chain[]]
```

**作用**：**白名单**。详见 [009](./009-chains-config-role.md)。

### 4. `ssr`

```ts
ssr: true
```

**来源**：手写。

**作用**：告诉 wagmi「这个 app 可能会跑在 SSR 环境（Next.js）」。

**具体影响**（`node_modules/wagmi/dist/esm/hydrate.js`）：

```js
export function Hydrate(parameters) {
  const { config, children } = parameters
  const { reconnectOnMount = true } = config._internal?.state ?? {}

  if (!config._internal.ssr) {
    onMount(() => {
      if (reconnectOnMount) reconnect(config)
    })
  }

  return createElement(WagmiContext.Provider, { value: config }, children)
}
```

- `ssr: false`（默认）→ 在 `onMount` 里同步重连
- `ssr: true` → 改走 `useEffect` 路径，避免服务端渲染期间触发副作用导致 hydration 不匹配

**本项目是纯 SPA**，设 `ssr: true` 目前**没有实际影响**，纯粹是为将来可能迁到 Next.js 留的余地。

### 5. `wallets`

```ts
wallets: hasRealProjectId
  ? undefined
  : [{ groupName: '浏览器钱包', wallets: [metaMaskWallet, rabbyWallet, injectedWallet] }]
```

**来源**：手写（RainbowKit 的参数，不是 wagmi 的）。

**作用**：决定连接弹窗里**列出哪些钱包**。

**`undefined` 的语义**：`connectorsForWallets(wallets ?? defaultWallets, ...)` → 用 RainbowKit 默认 5 个（Safe / Rainbow / Base3 / MetaMask / WalletConnect）。

详见 [004](./004-get-default-config.md)。

---

## 逐项拆解：自动填的 6 个

### 6. `connectors`

**来源**：RainbowKit 的 `connectorsForWallets` 生成。

**作用**：wagmi 认识的核心概念——「怎么连钱包」。

**最终内容** = 配置的钱包展开 + `multiInjectedProviderDiscovery` 发现的 EIP-6963 钱包。

### 7. `transports`

**来源**：RainbowKit 的 `createDefaultTransports`：

```js
var createDefaultTransports = (chains) => {
  const transportsObject = chains.reduce((acc, chain) => {
    const key = chain.id;
    acc[key] = http();        // ← 空参调用，不传 URL
    return acc;
  }, {});
  return transportsObject;
};
```

**作用**：**每条链用什么方式发 RPC 请求**。

**关键**：`http()` 是**空参调用**，URL 在运行时才由 viem 内部回退取得（`node_modules/viem/_esm/clients/transports/http.js:32`）：

```js
const url_ = url || chain?.rpcUrls.default.http[0]
```

**所以生效链路是**：`withRpc` 覆盖 `chain.rpcUrls.default.http[0]` → RainbowKit 的 `http()`（空参）→ viem 执行 transport 时 `url || chain.rpcUrls.default.http[0]` → 拿到你配置的 RPC。

> ⚠️ 常见误解：RainbowKit **并没有**显式读 `default` 再把 URL 传给 `http()`。详见 [011](./011-with-rpc-and-rpc-urls.md)。

**本项目实际值**（有自定义 RPC 时）：

| 链 | chainId | 实际使用的 RPC |
| --- | --- | --- |
| Ethereum | 1 | `VITE_RPC_ETHEREUM` |
| Arbitrum | 42161 | `VITE_RPC_ARBITRUM` |
| Optimism | 10 | `VITE_RPC_OPTIMISM` |
| Base | 8453 | `VITE_RPC_BASE` |
| BNB Chain | 56 | `VITE_RPC_BSC` |
| Polygon | 137 | `VITE_RPC_POLYGON` |
| Sepolia | 11155111 | viem 默认公共 RPC（未包 `withRpc`） |

### 8. `multiInjectedProviderDiscovery`

**来源**：RainbowKit 里**固定写死** `true`，不暴露给用户配置。

**作用**：开启 **EIP-6963** 多钱包发现。

**工作方式**：页面加载时，wagmi 往 `window` 派发 `eip6963:request` 事件，已安装的合规钱包扩展会广播自己的信息：

```
页面派发 eip6963:request
      ↓
钱包 A 广播 { uuid, name: 'OKX Wallet', icon, rdns }
钱包 B 广播 { uuid, name: 'Binance Wallet', icon, rdns }
      ↓
wagmi 收集 → 生成 injected connector → 分组名 'Installed'
```

**意义**：用户装了 5 个钱包，弹窗里就都列出来（并标「已安装」），不需要开发者挨个配置。

**实测行为**：安装扩展后刷新页面才能被发现（因为发现是页面加载时的一次性广播）。

### 9. `storage`

**来源**：wagmi 默认值：

```js
storage = createStorage({ storage: getDefaultStorage() })
```

**作用**：状态持久化到 localStorage，**主要是为了刷新页面后能自动重连**。

**`getDefaultStorage()` 的三重防御**（`node_modules/@wagmi/core/dist/esm/exports/createStorage.js`）：

```js
function getDefaultStorage() {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return noopStorage      // ① SSR 环境 → 空实现
  }
  try {
    const storage = window.localStorage
    const testKey = 'wagmi.test'
    storage.setItem(testKey, '1')
    storage.removeItem(testKey)
    return storage            // ② 真实 localStorage
  } catch {
    return noopStorage        // ③ 隐私模式/配额满 → 静默降级
  }
}
```

**实际存储的 key**：

```js
function createStorage({ storage, key: prefix = 'wagmi', ... }) {
  const storageKey = `${prefix}.${name}`   // name = 'store'
  // → 'wagmi.store'
}
```

**看真实存储内容**：DevTools → Application → Local Storage → `wagmi.store`：

```json
{
  "state": {
    "chainId": 1,
    "connections": { ... },
    "current": "..."
  },
  "version": 1
}
```

### 10. `syncConnectedChain`

**来源**：wagmi 默认值 `true`。

**作用**：连接成功后，**自动把钱包切到当前 `config.chainId` 指向的链**。

**具体行为**：

| 场景 | `syncConnectedChain: true` | `syncConnectedChain: false` |
| --- | --- | --- |
| 你在 Arbitrum 页连了一个在 Ethereum 的钱包 | 自动切到 Arbitrum | 保持 Ethereum（UI 会显示链不一致提示） |
| 钱包不支持目标链 | 提示用户手动切 | 保持原状 |

**本项目的影响**：`ChainSelector` 里 `switchChain({ chainId })` 会同时更新 `config.chainId` 和钱包的链。配合 `syncConnectedChain: true`，从别的页面进来时连接钱包会更「顺」。

### 11. `reconnectOnMount`（`_internal`）

**来源**：wagmi 默认 `true`（在 `Hydrate` 里）。

**作用**：组件挂载时自动尝试恢复上次的连接。

```js
const { reconnectOnMount = true } = config._internal?.state ?? {}
```

**用户价值**：昨天连过钱包，今天打开站点 → 自动弹授权 → 点「确认」就回来了。

---

## 汇总对照表

| # | 配置项 | 来源 | 本项目值 | 作用 |
| --- | --- | --- | --- | --- |
| 1 | `appName` | 我们（`constants.ts`） | `VITE_APP_NAME` 或默认 | WC 握手时的应用标识 |
| 2 | `projectId` | 我们（env） | 占位符或真实值 | WC 协议凭据 |
| 3 | `chains` | 我们 | 7 条链 | 链白名单 + 默认链 + transport 源 |
| 4 | `ssr` | 我们 | `true` | SSR 兼容性（当前无影响） |
| 5 | `wallets` | 我们 | 3 个 or 默认 5 个 | 连接弹窗里列哪些钱包 |
| 6 | `connectors` | RainbowKit | 3 + EIP-6963 发现 | 实际怎么连钱包 |
| 7 | `transports` | RainbowKit | 每链一个 `http()` | 每条链的 RPC 请求方式 |
| 8 | `multiInjectedProviderDiscovery` | RainbowKit 固定 | `true` | EIP-6963 自动发现钱包 |
| 9 | `storage` | wagmi 默认 | localStorage | 状态持久化 → 支持重连 |
| 10 | `syncConnectedChain` | wagmi 默认 | `true` | 连接后自动切到目标链 |
| 11 | `reconnectOnMount` | wagmi 默认 | `true` | 挂载时自动重连 |

**显式 5 + 自动 6 = 11**

---

## 在本项目中的表现：一张链路图

```
用户点击「连接钱包」
        ↓
ConnectButton (RainbowKit UI)
        ↓
useConnect() → config.connectors (wagmi 核心)
        ↓
选中的 connector.connect()
        ↓
├─ 注入式：window.ethereum.request({ method: 'eth_requestAccounts' })
└─ WalletConnect：向 Reown 服务端握手（用 projectId）
        ↓
connector 广播 connect 事件
        ↓
wagmi 的 watchAccount 收到
        ↓
store.setState({ connections, current, status: 'connected' })
        ↓  ↑  persist
localStorage['wagmi.store']    React 组件 useAccount() 重新渲染
```

**这条链路上每个配置项各管一段**：

- `wallets` / `connectors` → 前两段（弹窗内容、怎么连）
- `projectId` → 第三段的 WC 分支
- `storage` → 最后一段的持久化
- `syncConnectedChain` / `reconnectOnMount` → 连接前后的链切换和恢复

---

## 注意事项 / 坑

### 坑 1：`chains` 少配一条链 = 该链完全不可用

不是「只是不支持显示」，而是**抛异常**：

```js
// node_modules/@wagmi/core/dist/esm/errors/config.js
class ChainNotConfiguredError extends BaseError {
  constructor() {
    super('Chain not configured.')
  }
}
```

用户钱包在一条不在 `chains` 里的链上 → 连不上，或连上后调 `switchChain` 直接抛错。

### 坑 2：`transports` 是按 `chains` 生成的

`createDefaultTransports(chains)` 是纯函数映射。**改了 `chains` 就会自动重建 transports**，不需要手动同步。

### 坑 3：`multiInjectedProviderDiscovery` 关不掉（通过 RainbowKit）

RainbowKit 的 `getDefaultConfig` 里写死了 `multiInjectedProviderDiscovery: true`。

**如果需要关掉**，得绕过 RainbowKit 直接用 `createConfig`：

```ts
import { createConfig, http } from 'wagmi'

export const wagmiConfig = createConfig({
  chains: supportedChains,
  connectors: [...],           // 自己准备 connector 列表
  transports: { 1: http(...), ... },
  multiInjectedProviderDiscovery: false,
})
```

代价：失去 RainbowKit 的配置工厂和全部 UI。

### 坑 4：`storage` 的 key 前缀可改

```js
createStorage({ key: 'myapp' })   // → 'myapp.store'
```

本项目用默认的 `wagmi`。如果同时部署多个 dapp 到同一域名，**改前缀可以避免 key 冲突**。

### 坑 5：`projectId` 泄露了会怎样

`projectId` 是**公开标识**，不是私钥，暴露在浏览器端是设计如此（`VITE_` 前缀的所有变量都会打进产物）。

但**不要**把私钥、助记词之类的东西放进 `.env` 的 `VITE_` 变量里——它们会被打进前端产物，任何人都能看到。

### 坑 6：`ssr: true` 配了但没用 Next.js

不影响功能，但会让人困惑。如果确定不做 SSR，可以改成 `false` 让语义更准确。不过留 `true` 是「未来可迁移」的常见做法，不算错。

---

## 小结

| 分类 | 配置项 |
| --- | --- |
| **我们显式配置的（5）** | `appName`、`projectId`、`chains`、`ssr`、`wallets` |
| **RainbowKit 自动填的（3）** | `connectors`、`transports`、`multiInjectedProviderDiscovery` |
| **wagmi 默认的（3）** | `storage`、`syncConnectedChain`、`reconnectOnMount` |

**最值得记住的三条**：
1. `chains` 是白名单，链不在里面 → `ChainNotConfiguredError`
2. `transports` 最终取 `chain.rpcUrls.default.http[0]`（viem 内部回退）→ `withRpc` 覆盖这里就生效
3. `storage` 落到 localStorage 的 `wagmi.store` → 刷新能自动重连的原理

**延伸阅读方向**：`chains` 这个白名单具体管着哪几件事？→ [009](./009-chains-config-role.md)