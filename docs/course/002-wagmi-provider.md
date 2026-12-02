# 002. WagmiProvider 是什么，有什么作用

> **一句话结论**：`<WagmiProvider>` 是 wagmi 的「全局注入口」——它把 `wagmiConfig`（连接器、链、状态仓库）注入整棵 React 树，让任何子组件都能用 `useAccount`、`useConnect` 等 hooks 直接拿到链上状态；同时它在挂载时自动尝试「重连上次的钱包」。

---

## 问题背景

- **提问位置**：[`src/main.tsx`](../src/main.tsx) 第 24–25 行
- **原始疑问**：这个是做什么的
- **涉及代码**：

```tsx
<StrictMode>
  <WagmiProvider config={wagmiConfig}>     // ← 第 24 行
    <QueryClientProvider client={queryClient}>
      ...
    </QueryClientProvider>
  </WagmiProvider>
</StrictMode>,
```

---

## 原理

### 它到底注入了什么

看 `node_modules/wagmi/dist/esm/context.js` 的源码：

```js
import { createContext, createElement } from 'react'
import { Hydrate } from './hydrate.js'

export const WagmiContext = createContext(undefined)

export function WagmiProvider(parameters) {
  const { config, children } = parameters
  return createElement(
    Hydrate,
    parameters,
    createElement(WagmiContext.Provider, { value: config }, children),
  )
}
```

拆开看就三件事：

1. **创建一个 React Context**：`WagmiContext`
2. **把 `config` 放进 Context**：`Context.Provider value={config}`
3. **在子节点外包一层 `Hydrate`**：负责挂载时的自动重连

所以 `WagmiProvider` 本质就是 **Context.Provider + 一点点副作用**。

### 为什么必须有它

看 `node_modules/wagmi/dist/esm/hooks/useConfig.js`：

```js
export function useConfig() {
  const config = React.useContext(WagmiContext)
  if (!config) throw new WagmiProviderNotFoundError()
  return config
}
```

**没有 Provider 就直接抛错**。这就是为什么 `src/components/wallet/WalletButton.tsx` 里只写：

```tsx
import { ConnectButton } from '@rainbow-me/rainbowkit'
```

却不需要手动 import 任何 config——因为 RainbowKit 内部的 hook 最终会走到 `useConfig()`，而 config 已经由 `WagmiProvider` 放在 Context 里了。

### 自动重连（Hydrate）

`node_modules/wagmi/dist/esm/hydrate.js`：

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

两个关键点：

| 机制 | 说明 |
| --- | --- |
| `reconnectOnMount = true`（默认） | 组件挂载时自动尝试恢复上次的连接状态 |
| `skipHydration: ssr` | SSR 场景下不在 render 期间重连，改为 `useEffect` 里做，避免服务端/客户端不一致 |

**「自动重连」的用户价值**：用户昨天连过钱包，今天刷新页面，站点会自动弹回钱包授权（只需点一次「确认」），而不是让他重新选钱包、重新授权。用户体验上的差别非常大。

重连的具体过程是：从 `localStorage` 读出上次的 `connector.id` 和连接信息 → 找到对应的 connector → 调用它的 `connect()` → 因为钱包扩展还在，直接复用已授权的账户。

---

## 在本项目中的表现

### 表现一：config 的单一来源

[`src/config/wagmi.ts`](../src/config/wagmi.ts) 是整个项目里**唯一**创建 config 的地方：

```ts
export const wagmiConfig = getDefaultConfig({
  appName: APP_NAME,
  projectId,
  chains: supportedChains,
  ssr: true,
  wallets: hasRealProjectId ? undefined : [{ groupName: '浏览器钱包', wallets: [...] }],
})
```

这份 config 内部装了：

- **connectors**（怎么连钱包）：MetaMask、Rabby、注入式、WalletConnect…
- **chains**（支持哪些链）：Ethereum、Arbitrum、Optimism、Base、BSC、Polygon、Sepolia
- **transports**（怎么发 RPC 请求）：每条链对应一个 `http()` transport
- **state**（当前状态）：`chainId` / `connections` / `current` / `status`

### 表现二：Provider 的嵌套顺序不能乱

本项目的顺序是：

```
StrictMode
  └─ WagmiProvider        ← 最外层（提供 config）
       └─ QueryClientProvider
            └─ RainbowKitProvider   ← 在 WagmiProvider 内层
                 └─ BrowserRouter
                      └─ App
```

**为什么 RainbowKitProvider 必须在 WagmiProvider 内层？**

因为 `RainbowKitProvider` 在初始化时会调用 `useAccountEffect`（内部依赖 `useConfig()` 拿 config）。如果它在 `WagmiProvider` 外层，初始化时 `useConfig()` 会抛 `WagmiProviderNotFoundError`。

### 表现三：`ssr: true` 的含义

本项目用了 `ssr: true`，意思是「这个应用将来可能跑在 SSR 环境（Next.js）」。它带来的行为变化是 `Hydrate` 不会在 render 期间同步重连，而是推迟到 `useEffect`：

```js
if (!config._internal.ssr) {
  onMount(() => { if (reconnectOnMount) reconnect(config) })
}
```

即使本项目现在是纯 SPA（Vite + CSR），设 `ssr: true` 也**没有副作用**，只是让代码「未来可迁移」。这是一个前瞻性的写法。

### 表现四：状态读取的底层机制

wagmi 的 hooks 内部用的是 React 18 官方的 `useSyncExternalStore`：

`node_modules/wagmi/dist/esm/hooks/useAccount.js`：

```js
export function useAccount(parameters = {}) {
  const config = useConfig(parameters)
  return useSyncExternalStoreWithTracked(
    (onChange) => watchAccount(config, { onChange }),
    () => getAccount(config),
    () => getInitialState(config),
  )
}
```

翻译成人话：**wagmi 的状态存在 React 之外（一个 zustand store 里），React 组件通过 `useSyncExternalStore` 订阅这个外部 store 的变化**。

这带来一个重要特性（详见 [007](./007-wagmi-state-management-analogy.md)）：**组件不能随便 `setState` 改账户状态**，因为那会与钱包的真实状态脱节。

---

## 注意事项 / 坑

### 坑 1：Provider 缺失时报错信息很晦涩

如果忘了套 `WagmiProvider`，报错是：

```
WagmiProviderNotFoundError: wagmi config not found. Is the WagmiProvider used?
```

`useConfig()` 会在**任何** wagmi hook 被调用时抛出，所以堆栈可能指向某个深层组件而不是根节点。排查时先确认根上有没有 Provider。

### 坑 2：Provider 的 `config` prop 引用必须稳定

```tsx
<WagmiProvider config={wagmiConfig}>
```

`wagmiConfig` 是模块级常量，引用永远不变。**如果写成 `<WagmiProvider config={createConfig(...)}>` 每次渲染都新建一个 config**，会导致：

- 所有订阅者全部重新订阅
- 状态被重置
- 无限重渲染风险

**配置必须在模块作用域创建**，这是本项目把 config 放在 `src/config/wagmi.ts` 而不是组件里的原因。

### 坑 3：React Query 的 Provider 和 wagmi 的 Provider 是两回事

`QueryClientProvider` 管的是「服务端数据」（K 线、盘口、成交），`WagmiProvider` 管的是「链上状态」（账户、余额、链 ID）。两者数据源完全不同：

| Provider | 管什么 | 例子 |
| --- | --- | --- |
| `WagmiProvider` | 链上 / 钱包 | 账户地址、链 ID、余额、连接状态 |
| `QueryClientProvider` | 外部 API | K 线数据、24h 行情、深度、成交明细 |

本项目里 `useKlines` 用 React Query（数据来自 Binance 公共 API），`useBalance` 用 wagmi（数据来自链上/RPC），两套体系并存。

### 坑 4：`ssr: true` 与 `skipHydration` 的区别

- `ssr: true`（config 层）：告诉 wagmi「这个 app 可能是 SSR 的」，影响 `Hydrate` 的重连时机
- `skipHydration: ssr`（provider 层）：告诉 wagmi「在 SSR 时跳过 hydrate 这一步」

本项目只设了前者，足够了。

---

## 小结

| 维度 | 结论 |
| --- | --- |
| 本质 | React Context.Provider + 自动重连副作用 |
| 注入内容 | `wagmiConfig`（connectors / chains / transports / state） |
| 为什么必须有 | `useConfig()` 找不到就抛 `WagmiProviderNotFoundError` |
| 附加价值 | 挂载时自动重连上次钱包（`reconnectOnMount` 默认 true） |
| 位置要求 | 必须在所有使用 wagmi hooks 的组件**外层**；RainbowKitProvider 还要在它内层 |
| 配置要求 | `config` 必须是**稳定的模块级引用**，不能在组件里创建 |
| 状态机制 | 外部 zustand store + `useSyncExternalStore` 订阅 |

**延伸阅读方向**：`WagmiProvider` 里的 `Hydrate` 调用的 `reconnect(config)` 走的是 wagmi 的连接器机制；弄懂「connector」这个概念后，才能理解 [004](./004-get-default-config.md) 里 RainbowKit 如何批量生成 connector，以及 [010](./010-connect-wallet-attributes.md) 里「连接钱包」这个 UI 到底由谁决定。