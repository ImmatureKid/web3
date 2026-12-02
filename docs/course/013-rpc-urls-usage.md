# 013. rpcUrls 什么时候会用到、干什么用

> **一句话结论**：`rpcUrls` 是**读链上数据的通道地址**。只有当你需要「**从链上查询数据**」时才会用到它——本项目里就是**查余额**这一个动作。而**签名、切换网络这些操作走的是钱包扩展，不经过 RPC**。

---

## 问题背景

- **原始疑问**：那这些 rpcUrl 什么时候会用到 干啥用
- **涉及文件**：[`src/pages/WalletPage.tsx`](../src/pages/WalletPage.tsx)、[`src/components/wallet/ChainSelector.tsx`](../src/components/wallet/ChainSelector.tsx)
- **关联笔记**：[011](./011-with-rpc-and-rpc-urls.md)、[012](./012-rpc-urls-vs-chain.md)

---

## 原理：先分清两类操作

Web3 应用的操作分两大类，这是理解这个问题的关键：

| 类型 | 走谁 | 用到 `rpcUrls` 吗 | 本项目例子 |
| --- | --- | --- | --- |
| **读链上数据** | 你的 dapp → RPC 服务器 | ✅ **用** | `useBalance` 查余额 |
| **让钱包操作** | 你的 dapp → 钱包扩展 | ❌ **不用** | `personal_sign` 签名、`switchChain` 切链 |

**为什么？**

- **读数据**只需要一个 HTTP 接口发 JSON-RPC 请求 → 这就是 RPC 的活
- **签名/切链**必须由**用户的私钥**完成 → 私钥在钱包扩展里，你的 dapp 碰不到，只能「请求钱包去做」

---

## 证据 1：签名走钱包，不走 RPC

`src/pages/WalletPage.tsx:34`

```tsx
const sig = await signMessageAsync({ message })
```

调用链：

```
signMessageAsync
   ↓
connector.signMessage({ message })
   ↓
provider.request({ method: 'personal_sign', params: [...] })
   ↓
钱包扩展弹窗 → 用户确认 → 用私钥签名 → 返回签名
```

**全程没有 HTTP 请求**，更没有碰 `rpcUrls`。RPC 服务器根本不知道你在签名。

---

## 证据 2：切链走钱包，不走 RPC

`src/pages/WalletPage.tsx:112` / `src/components/wallet/ChainSelector.tsx:17`

```tsx
switchChain({ chainId: c.id })
```

wagmi 的 `switchChain` action（`node_modules/@wagmi/core/dist/esm/actions/switchChain.js`）：

```js
export async function switchChain(config, parameters) {
  const { chainId } = parameters
  const connection = config.state.connections.get(parameters.connector?.uid ?? config.state.current)
  if (connection) {
    const connector = connection.connector
    if (!connector.switchChain) throw new SwitchChainNotSupportedError({ connector })
    const chain = await connector.switchChain({ chainId })   // ← 走 connector
    return chain
  }
  // 无连接时只改本地状态
  const chain = config.chains.find((x) => x.id === chainId)
  if (!chain) throw new ChainNotConfiguredError()
  config.setState((x) => ({ ...x, chainId }))
  return chain
}
```

injected connector 内部（`node_modules/@wagmi/core/dist/esm/connectors/injected.js`）：

```js
async getChainId() {
  const hexChainId = await provider.request({ method: 'eth_chainId' })   // ← 问钱包，不是问 RPC
  return numberToHex(parseInt(hexChainId, 16))
}

async switchChain({ chainId }) {
  // ...
  await provider.request({
    method: 'wallet_switchEthereumChain',                              // ← 钱包的专有方法
    params: [{ chainId: numberToHex(chainId) }],
  })
  const currentChainId = await this.getChainId()
}
```

**注意 `eth_chainId` 也是问钱包**，不是问 RPC 服务器——钱包扩展自己知道当前连的哪条链。

`wallet_switchEthereumChain` 是 **EIP-3326** 定义的**钱包专有方法**，只有钱包扩展认识，RPC 服务器完全不知道这个方法。

---

## 证据 3：查余额才真的走 RPC

`src/pages/WalletPage.tsx:24`

```tsx
const { data: balance } = useBalance({
  address,
  chainId: chain?.id,
  query: { enabled: Boolean(address) },
})
```

完整调用链：

```
useBalance (wagmi/hooks)
   ↓  React Query
getBalanceQueryOptions → queryFn
   ↓
getBalance (@wagmi/core action)
   ↓  原生币（无 token 参数）时走这个分支
viem_getBalance (viem action)
   ↓  JSON-RPC 方法：eth_getBalance
client.request({ method: 'eth_getBalance', params: [address, blockTag] })
   ↓
http transport → POST 到 rpcUrls.default.http[0]
   ↓
RPC 服务器返回余额（wei）
```

viem 的 `getBalance` 源码注释里明确标了：

```
* JSON-RPC Methods: eth_getBalance
```

client 的 transport 来自 `createConfig` 的 `getClient()`（`node_modules/@wagmi/core/dist/esm/createConfig.js`）：

```js
client = createClient({
  ...properties,
  chain,
  batch: properties.batch ?? { multicall: true },
  transport: (parameters) => rest.transports[chainId]({ ...parameters, connectors }),
})
```

`rest.transports[chainId]` 就是 RainbowKit 生成的 `http()`，它内部回退到 `chain.rpcUrls.default.http[0]`——**`rpcUrls` 在这一刻才真正被用到**。

---

## 在本项目中的表现：完整 RPC 调用清单

| 触发点 | 代码位置 | RPC 方法 | 走 rpcUrls？ |
| --- | --- | --- | --- |
| **查当前链余额** | `WalletPage.tsx:24` | `eth_getBalance` | ✅ |
| **查 6 条链余额** | `WalletPage.tsx:187` | `eth_getBalance` × 6 | ✅ |
| 连接时读 chainId | wagmi 内部 | `eth_chainId` | ❌ 问钱包 |
| 切链 | `WalletPage.tsx:112` | `wallet_switchEthereumChain` | ❌ 问钱包 |
| 签名 | `WalletPage.tsx:34` | `personal_sign` | ❌ 问钱包 |
| K 线行情 | `useKlines.ts` | — | ❌ 走 Binance REST API |
| 盘口 / 成交 | `useMarketData.ts` | — | ❌ 走 Binance REST API |

**只有 `useBalance` 两处走 RPC。**

### 最重的场景：多链余额

`src/pages/WalletPage.tsx:170-173`：

```tsx
{supportedChains.map((c) => (
  <ChainBalanceCard key={c.id} chainId={c.id} address={address} />
))}
```

**这是本项目里 RPC 用得最重的地方**：一个页面同时挂 6 个 `useBalance`，每个链一个独立请求。

**打开钱包页 → 浏览器并发发出 6 个 `eth_getBalance`，分别打到 6 个不同的 RPC 端点。**

这正好解释了「为什么要配自定义 RPC」：

| | 公共 RPC | 自建 RPC |
| --- | --- | --- |
| 速率限制 | 严格（免费档通常 ~30 req/s） | 自己定 |
| 多链并发 6 个请求 | 容易 429 | 稳 |
| 响应延迟 | 全球 CDN，取决于用户位置 | 取决于服务器位置 |

**如果 6 个请求里有两个被打到同一个公共 RPC 且共用同一个 IP 配额，很容易触发限流。**

---

## 通用规律：什么时候用 RPC

### 会用到

| 场景 | RPC 方法 |
| --- | --- |
| 查地址余额 | `eth_getBalance` |
| 查代币余额（ERC-20） | `eth_call` → `balanceOf` |
| 读合约 | `eth_call` |
| 查区块高度 | `eth_blockNumber` |
| 查交易回执 | `eth_getTransactionReceipt` |
| 查交易详情 | `eth_getTransactionByHash` |
| 监听新块 | `eth_subscribe` / `eth_newFilter` |
| 查 gas 价格 | `eth_gasPrice` / `eth_feeHistory` |
| 查 nonce | `eth_getTransactionCount` |

### 不会用到

| 场景 | 走谁 |
| --- | --- |
| 签名消息 | 钱包（`personal_sign`） |
| 发交易 | 钱包（`eth_sendTransaction` 由钱包转发） |
| 切链 | 钱包（`wallet_switchEthereumChain`） |
| 授权代币 | 钱包（`eth_sendTransaction`） |

**注意最后一行**：发交易是钱包发起的，但**等回执要问 RPC**（`eth_getTransactionReceipt`）。所以「发起」和「确认」是两条不同的路。

---

## 注意事项 / 坑

### 坑 1：RPC 挂了不等于钱包坏了

如果余额显示 `--` 但签名功能正常，那大概率是 **RPC 节点的问题**，不是钱包的问题。

排查：DevTools → Network，看对 `rpcUrls.default.http[0]` 的请求是否失败（429 / 403 / 超时）。

### 坑 2：公共 RPC 的限流是「按 IP」

免费公共 RPC 通常按 IP 限流。**公司网络 / 机房多人共用一个出口 IP 时会互相抢配额**，表现是「本机偶尔余额加载不出来」。

### 坑 3：RPC 返回的是 `wei`，不是 ETH

```tsx
{balance && formatAmount(Number(balance.formatted))}
```

`balance.value` 是 bigint（wei），`balance.formatted` 是 viem 按 `nativeCurrency.decimals` 转好的字符串。**别自己乘 10^18**——有些链 decimals 不是 18。

### 坑 4：切链后余额会重新请求

`useBalance` 的 queryKey 里含 `chainId`（`node_modules/@wagmi/core/dist/esm/query/getBalance.js`）：

```js
export function getBalanceQueryKey(options = {}) {
  return ['balance', filterQueryOptions(options)]
}
```

`chainId` 变了 → queryKey 变了 → React Query 认为是新查询 → 重新发 RPC。

**所以「切链 → 余额刷新」是自动的**，不用手动 invalidate。

### 坑 5：多链余额是并发的，注意限流

6 个 `useBalance` = 6 个并发请求。缓解方式：

```ts
import { fallback, http } from 'wagmi'

transports: {
  1: fallback([http('https://node1'), http('https://node2')]),
}
```

或者给低优先级的链配置更宽松的节点。

### 坑 6：改 RPC 后可能要清缓存

React Query 会缓存余额（`staleTime`）。改了 `.env` 重启后如果余额还是旧值，可能是**缓存没过期**。清一下 React Query 的持久化缓存，或等 `staleTime` 过期。

### 坑 7：`batch.multicall` 会把请求合并

`createConfig` 里默认开了：

```js
batch: properties.batch ?? { multicall: true }
```

viem 会把多个 `eth_call` 合并成一次 Multicall3 合约调用。**这会减少 RPC 请求数**，但要求链上部署了 Multicall3 合约（viem 的链定义里带 `contracts.multicall3` 地址）。

---

## 小结

| 问题 | 答案 |
| --- | --- |
| `rpcUrls` 什么时候用到 | **需要从链上「读数据」时**——本项目就是查余额（`useBalance`） |
| 干什么用 | 提供 HTTP 端点地址，让 dapp 能发 JSON-RPC 请求（`eth_getBalance` 等） |
| 签名/切链用吗 | ❌ **不用**。走钱包扩展（`personal_sign` / `wallet_switchEthereumChain`），私钥在钱包里 |
| 本项目几处在用 | **2 处**：当前链余额（`WalletPage.tsx:24`）+ 6 条链余额（`WalletPage.tsx:187`） |
| 最重的场景 | 多链余额页——**一次并发 6 个 `eth_getBalance`**，这是必须配自定义 RPC 的主因 |

**一句话记忆**：
> **`rpcUrls` 是「查询通道」，不是「操作通道」。** 查数据走 RPC，签名切链走钱包。**凡是「读」的都要 RPC，凡是「签」「发」「切」的都不需要。**

**延伸阅读方向**：本项目余额查询是「6 个并发独立请求」。想优化成「一次 Multicall3 调用拿全部链余额」，需要了解 viem 的 `batch.multicall` 与 Multicall3 合约——但要注意 Multicall3 只在**单条链内**聚合，无法跨链聚合。