# 014. 连接钱包：用户要填什么、完整逻辑、能否同时连多个

> **一句话结论**：用户**什么都不用填**，只需在钱包扩展里点「确认」。连接的本质是**拿到一个地址 + 一个 chainId**。数据层 `connections` 是 `Map`，**能存多条连接**；但 `current` 只有一个，`useAccount()` **永远只返回当前那一个的第一个地址**。

---

## 问题背景

- **原始疑问**：链接钱包用户需要填啥，具体的逻辑是啥？同时只能连一个钱包吗？
- **涉及文件**：[`src/components/wallet/WalletButton.tsx`](../src/components/wallet/WalletButton.tsx)、[`src/pages/WalletPage.tsx`](../src/pages/WalletPage.tsx)、[`src/config/wagmi.ts`](../src/config/wagmi.ts)、[`src/main.tsx`](../src/main.tsx)
- **关联笔记**：[010](./010-connect-wallet-attributes.md)（连接按钮属性）、[013](./013-rpc-urls-usage.md)（RPC 与钱包的分工）

---

## 一、用户需要填什么？

**分情况，取决于钱包类型。**

### 情况 A：浏览器扩展钱包（MetaMask / Rabby / OKX）—— 什么都不用填

本项目的默认路径。流程：

1. 点「连接钱包」按钮
2. 在 RainbowKit 弹窗里选一个钱包
3. **钱包扩展自己弹窗**，用户点「连接 / Next / 确认」
4. 完成

**表单输入：0 个。** 全程只有「点确认」。

### 情况 B：WalletConnect 扫码（手机钱包）—— 用户不用填，但开发者要填

用户只需**扫二维码**。但**开发者必须提供真实 `projectId`**。

本项目现状（`src/config/wagmi.ts`）：

```ts
const projectId = import.meta.env.VITE_WALLETCONNECT_PROJECT_ID || 'placeholder-project-id'
const hasRealProjectId = Boolean(import.meta.env.VITE_WALLETCONNECT_PROJECT_ID)
```

**没有真实 projectId 时，扫码路径会失败。** 这是那套降级逻辑存在的原因。

### 情况 C：多账号钱包 —— 用户要选账号

钱包里有 3 个地址时，MetaMask 弹窗会让用户选一个。wagmi 的 injected connector 走的是：

```js
// node_modules/@wagmi/core/dist/esm/connectors/injected.js
const requestedAccounts = await provider.request({ method: 'eth_requestAccounts' })
accounts = requestedAccounts.map((x) => getAddress(x))
```

`eth_requestAccounts` 触发钱包的账号选择 UI。

### 情况 D：`shimDisconnect` 触发的额外弹窗

wagmi 细节（`injected.js`）：

```js
export function injected(parameters = {}) {
  const { shimDisconnect = true, ... } = parameters
  // ...
  else if (shimDisconnect) {
    const permissions = await provider.request({
      method: 'wallet_requestPermissions',
      params: [{ eth_accounts: {} }],
    })
```

`shimDisconnect` 默认 `true`，作用是**尝试唤起钱包的「选择账号」界面**，让用户切到别的地址。若钱包不支持该方法会 catch 掉继续走 `eth_requestAccounts`。

**所以用户可能看到两次钱包弹窗——这是正常的，不是 bug。**

---

## 二、完整逻辑

### 调用链

```
① 用户点「连接钱包」
   src/components/wallet/WalletButton.tsx:6
   ↓
② RainbowKit 弹出 ConnectModal
   列出 config.connectors（来自 getDefaultConfig({ wallets })）
   ↓
③ 用户选一个钱包
   ↓
④ RainbowKit 的 connectWallet()
   node_modules/@rainbow-me/rainbowkit/dist/index.js:2024 附近
   ↓
⑤ 先问钱包当前在哪个链
   const walletChainId = await connector.getChainId()
   ↓
⑥ 决定连接时用哪个 chainId（优先级从高到低）
   ① RainbowKitProvider 的 initialChain（如果传了）  ← 本项目没传
   ② 钱包当前链，如果它在白名单里
   ③ supportedChains[0].id  ← 本项目 = Ethereum (1)
   ↓
⑦ connectAsync({ chainId, connector })
   ↓
⑧ wagmi 的 connect action
   node_modules/@wagmi/core/dist/esm/actions/connect.js
   ↓
⑨ connector.connect() → 触发钱包弹窗 → 用户确认
   eth_requestAccounts → 地址数组
   ↓
⑩ 写入 wagmi 状态
```

### 第 6 步源码（RainbowKit 侧）

```js
// node_modules/@rainbow-me/rainbowkit/dist/index.js  useWalletConnectors
async function connectWallet(connector, parameters) {
  const walletChainId = await connector.getChainId();
  const result = await connectAsync({
    ...parameters,
    chainId: parameters?.chainId ??
      intialChainId ??                                    // ① initialChain
      rainbowKitChains.find(({ id }) => id === walletChainId)?.id ??  // ② 钱包当前链
      rainbowKitChains[0]?.id,                            // ③ 第一条链
    connector
  })
  if (result) addRecentWalletId(connector.id)
  return result
}
```

源码注释写明了意图：

> The goal here is to ensure users are always on a supported chain when connecting.

### 第 10 步源码（wagmi 侧）

```js
// node_modules/@wagmi/core/dist/esm/actions/connect.js
export async function connect(config, parameters) {
  // "Register" connector if not already created
  let connector;
  if (typeof parameters.connector === 'function')
    connector = config._internal.connectors.setup(parameters.connector)
  else
    connector = parameters.connector;

  // Check if connector is already connected
  if (connector.uid === config.state.current)
    throw new ConnectorAlreadyConnectedError();

  try {
    config.setState((x) => ({ ...x, status: 'connecting' }))
    connector.emitter.emit('message', { type: 'connecting' })

    const { connector: _, ...rest } = parameters
    const data = await connector.connect(rest)          // ← 钱包弹窗在这里

    connector.emitter.off('connect', config._internal.events.connect)
    connector.emitter.on('change', config._internal.events.change)
    connector.emitter.on('disconnect', config._internal.events.disconnect)

    await config.storage?.setItem('recentConnectorId', connector.id)   // ← 记住用的哪个钱包

    config.setState((x) => ({
      ...x,
      connections: new Map(x.connections).set(connector.uid, {
        accounts: (rest.withCapabilities
          ? data.accounts.map((account) => typeof account === 'object' ? account.address : account)
          : data.accounts),
        chainId: data.chainId,
        connector: connector,
      }),
      current: connector.uid,          // ← 当前活跃连接
      status: 'connected',
    }))
```

---

## 三、能同时连多个钱包吗？

### 答案：数据层支持多个，UI 层只暴露一个

#### 数据层：`connections` 是 Map，可以有多条

```js
connections: new Map(x.connections).set(connector.uid, {...})
```

`connections` 是 `Map<uid, connection>`，**key 是 connector 的 uid**。

`disconnect` 源码最能说明这点：

```js
// node_modules/@wagmi/core/dist/esm/actions/disconnect.js
const connections = config.state.connections;
if (connector) {
  await connector.disconnect()
  connections.delete(connector.uid);      // ← 只删这一个
}
config.setState((x) => {
  // if no connections exist, move to disconnected state
  if (connections.size === 0)
    return { ...x, connections: new Map(), current: null, status: 'disconnected' }
  // switch over to another connection        ← 断开一个后，自动切到另一个
  const nextConnection = connections.values().next().value
  return { ...x, current: nextConnection.connector.uid, ... }
})
```

**「断开一个后自动切换到另一个」这段代码，只有在能同时存在多个连接时才有意义。** 这是设计上的证据。

wagmi 还提供了专门的 hook：

```ts
import { useConnections } from 'wagmi'
const connections = useConnections()   // 拿到全部连接
```

#### UI 层：`current` 只有一个

```js
// node_modules/@wagmi/core/dist/esm/actions/getAccount.js
export function getAccount(config) {
  const uid = config.state.current;               // ← 只看 current
  const connection = config.state.connections.get(uid)
  const addresses = connection?.accounts
  const address = addresses?.[0]                  // ← 只取第一个地址
  ...
}
```

**`useAccount()` 永远只返回「当前连接 + 第一个地址」。**

本项目 `src/pages/WalletPage.tsx:15`：

```tsx
const { address, chain, isConnected } = useAccount()
```

拿到的**永远是 `current` 那一个钱包的地址**。

#### RainbowKit UI：连上后没有「再连一个」的入口

`ConnectButtonRenderer` 渲染逻辑：

```jsx
ready2 && account && connectionStatus === "connected"
  ? /* 已连接：渲染账号按钮 + 链图标 */
  : /* 未连接：渲染 "Connect Wallet" 按钮 */
```

已连接时点击弹出的账户面板里**只有「断开连接」**。grep RainbowKit 源码，**没有任何 `connect another` 入口**。

**所以 UI 上用户不可能同时连两个钱包——必须先断开再连下一个。**

#### 但可以手动做到多连接

```tsx
const { connectAsync } = useConnect()
const { connectors } = useConnectors()

await connectAsync({ connector: connectors[1], chainId: 1 })
```

这会让 `connections` 里有 2 条，`current` 指向新连的那个。**但 `useAccount()` 只给新的那个**，旧地址要用 `useConnections()` 取。

---

## 四、另一条路径：自动重连

页面刷新后 wagmi 会**自动恢复上次连接**。

`reconnect` action（`node_modules/@wagmi/core/dist/esm/actions/reconnect.js`）：

```js
// Try recently-used connectors first
let recentConnectorId;
try {
  recentConnectorId = await config.storage?.getItem('recentConnectorId')
} catch { }

const scores = {};
for (const [, connection] of config.state.connections) {
  scores[connection.connector.id] = 1;
}
if (recentConnectorId) scores[recentConnectorId] = 0;    // ← 上次用的排最前

const sorted = Object.keys(scores).length > 0
  ? [...connectors].sort((a, b) => (scores[a.id] ?? 10) - (scores[b.id] ?? 10))
  : connectors;

// 逐个尝试
for (const connector of sorted) {
  const provider = await connector.getProvider().catch(() => undefined)
  if (!provider) continue

  // 已经检查过的 provider 实例就跳过
  // （injected connectors 可能共享同一个 window.ethereum）
  if (providers.some((x) => x === provider)) continue

  const isAuthorized = await connector.isAuthorized()
  if (!isAuthorized) continue

  const data = await connector.connect({ isReconnecting: true, chainId })
  ...
}
```

| 机制 | 说明 |
| --- | --- |
| `recentConnectorId` | 存在 storage 里，**上次用的钱包优先尝试** |
| `isAuthorized()` | 钱包里已授权过 → 直接连，**不再弹窗** |
| 跳过重复 provider | 多个 injected connector 共享 `window.ethereum` 时只试一次 |
| `isReconnecting: true` | 走 `getAccounts()` 而非 `eth_requestAccounts`，**不弹窗** |

**所以用户刷新页面后，通常什么都不用点，钱包自动就连上了。**

---

## 五、注意事项 / 坑

### 坑 1：`useAccount()` 只能拿到一个地址

`getAccount` 里写死了：

```js
const addresses = connection?.accounts
const address = addresses?.[0]     // ← 只取第一个
```

**多账号钱包选中了哪个地址，就只返回那个。** 想看全部用 `useConnections()`。

### 坑 2：`ConnectorAlreadyConnectedError` 只挡「同一个 connector」

```js
if (connector.uid === config.state.current)
  throw new ConnectorAlreadyConnectedError()
```

连**同一个**钱包两次会报错；连**不同的**钱包不报错，但会顶掉 `current`。

### 坑 3：EIP-6963 会让钱包列表变长

wagmi 默认 `multiInjectedProviderDiscovery: true`，通过广播 `eip6963:requestProvider` 事件发现所有已装扩展的钱包。

**用户浏览器装了 3 个钱包扩展，弹窗里就有 3 个钱包。**

### 坑 4：连接时可能弹两次钱包窗口

`wallet_requestPermissions` + `eth_requestAccounts`。见上文情况 D。

### 坑 5：`useAccount()` 在 SSR / hydration 阶段返回空

`getDefaultConfig({ ssr: true })` 开启后，SSR 时 `address` 初始是 `undefined`，**hydration 完成后才变成真实值**。

所以 `WalletPage.tsx:27` 用了 `query: { enabled: Boolean(address) }`——**没有地址就不发请求**，否则会白发一批 `eth_getBalance`。

### 坑 6：项目当前用的是占位 projectId

```ts
const projectId = import.meta.env.VITE_WALLETCONNECT_PROJECT_ID || 'placeholder-project-id'
```

**后果**：扫码路径（WalletConnect）会失败。只有纯注入式钱包（MetaMask / Rabby / OKX / 币安扩展）能正常连。

### 坑 7：连接时可能触发切链弹窗

连接时 RainbowKit 已经把 chainId 设成「钱包当前链（如果在白名单）」或「第一条链」。**如果钱包当前链不在白名单**（例如用户连在 Polygon 但白名单里没有），连接时就会触发一次切链弹窗。

本项目 `supportedChains` 有 7 条主流链，这个弹窗一般只在冷门链上出现。

### 坑 8：`disconnect` 后 `current` 的切换

如果真有多条连接，断开当前那个后 wagmi 会**自动切到 Map 里的下一条**。本项目 UI 上不存在多连接，所以感知不到。

---

## 六、小结

| 问题 | 答案 |
| --- | --- |
| 用户要填什么 | **扩展钱包：什么都不填**，只点确认。多账号钱包要**选账号**。扫码钱包：要**扫二维码**（但开发者需要真实 projectId） |
| 具体逻辑 | 选钱包 → `getChainId()` 问钱包当前链 → 定 chainId → `connector.connect()` 触发钱包弹窗 → 写入 `connections` Map + `current` |
| 连接时用哪条链 | 优先级：`initialChain` > 钱包当前链（在白名单内）> `supportedChains[0]` |
| 同时能连几个钱包 | **数据层能（`connections` 是 Map）**，但 **UI 层只暴露 `current` 一个**。`useAccount()` 永远返回当前那一个的第一个地址 |
| 刷新页面会怎样 | **自动重连**。`recentConnectorId` 记住上次用的钱包，`isAuthorized()` 通过就静默连上，不弹窗 |

**一句话记忆**：
> **连接钱包时用户不用「填表」，只用「点确认」。** 连上的本质是：**拿到一个地址 + 一个 chainId**，其余全是钱包扩展在弹窗里完成的。**wagmi 底层支持多连接（Map），但只把 `current` 那一个暴露给 `useAccount()`。**

**延伸阅读方向**：本项目 `WalletButton.tsx` 只用了 RainbowKit 内置 `ConnectButton`（4 个 prop）。如果要做「自定义连接按钮 + 多连接切换 + 多地址下拉」，需要了解 `ConnectButton.Custom` 与 `useConnections()` 的配合方式。