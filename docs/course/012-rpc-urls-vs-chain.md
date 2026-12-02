# 012. rpcUrls 就是链吗？——链的身份是 chainId

> **一句话结论**：**不是**。`rpcUrls` 只是 `Chain` 对象上的**一个字段**（共 11 个字段之一），内容是一堆访问地址。链的身份由 **`chain.id`（chainId）** 决定——同一个 RPC URL 完全可能服务着多条不同的链。

---

## 问题背景

- **原始疑问**：这个 rpcUrl 就是链吗
- **涉及文件**：[`src/config/wagmi.ts`](../src/config/wagmi.ts)
- **关联笔记**：[011](./011-with-rpc-and-rpc-urls.md)（`withRpc` 与 `default`/`public`）、[009](./009-chains-config-role.md)（`chains` 白名单）

---

## 原理：实测 viem 的 Chain 对象

### mainnet 的全部顶层字段

在项目里直接跑：

```bash
node -e "const {mainnet}=require('viem/chains'); console.log(Object.keys(mainnet).join(', '))"
```

输出：

```
formatters, fees, serializers, id, name, nativeCurrency,
blockTime, rpcUrls, blockExplorers, contracts, extend
```

**`rpcUrls` 只是这 11 个字段里的一个**，和 `id`、`name`、`nativeCurrency` 是**平级**关系。

### rpcUrls 的完整内容

```json
{
  "default": {
    "http": ["https://ethereum.reth.rs/rpc"]
  }
}
```

**它就是一堆 URL 地址，没有任何链的身份信息。**

---

## 反例：同一个 RPC 服务着 5 条不同的链

我扫了 viem 全部 **733 条链**，按 `rpcUrls.default.http[0]` 分组，找出被多条链共用的 URL：

| RPC URL | 服务着哪些链 | 各自的 chainId |
| --- | --- | --- |
| `http://127.0.0.1:8545` | `anvil` / `foundry` / `hardhat` / `cannon` / `localhost` | 31337 / 31337 / 31337 / 13370 / 1337 |
| `https://evmrpc-testnet.0g.ai` | `zeroG` / `zeroGGalileoTestnet` / `zeroGTestnet` | 16600 / 16601 / 16602 |
| `https://rpc.bitlayer.org` | `bitlayer` / `btr` | 200901 / 200901 |
| `https://rpc.hychain.com/http` | `hychain` / `hychainTestnet` | 2911 / 29112 |

**同一个 URL，连的是完全不同的链**（chainId 不同）。

所以：**URL ≠ 链**。URL 只是「入口地址」，真正的链身份由 **`chain.id`** 决定。

---

## 用「写字楼」比喻

把链想象成一栋写字楼：

| 链的字段 | 类比 |
| --- | --- |
| `id: 1` | **门牌号**（唯一标识，链的身份） |
| `name: 'Ethereum'` | 大楼的名字 |
| `nativeCurrency: { symbol: 'ETH' }` | 这栋楼用的货币 |
| `blockTime: 12_000` | 出块周期（12 秒一块） |
| `blockExplorers` | 快递地址查询方式（Etherscan 链接） |
| `contracts` | 大楼里固定住户的地址（ENS 合约、Multicall3 合约） |
| **`rpcUrls`** | **这栋楼的接待窗口地址**（你从哪个门进去） |

`rpcUrls` 是「**从哪儿进这栋楼**」，不是「**这栋楼本身**」。

- 同一栋楼可以有**多个接待窗口**（`default` / `public` / `alchemy`）
- 同一个窗口也可以**多栋楼共用**（`localhost:8545` 那 5 条链）

---

## 链 ID 从哪来？——`eth_chainId`

RPC 服务器本身是「多链通吃」的。你连上 `127.0.0.1:8545` 后发一个请求：

```json
{ "jsonrpc": "2.0", "id": 1, "method": "eth_chainId", "params": [] }
```

返回：

```json
{ "result": "0x7a69" }   // = 31337
```

**这个返回值才是链 ID。**

而 `id` / `name` / `nativeCurrency` 这些链的定义，是**客户端本地的一份「链登记表」**，用来把 chainId 翻译成人能看的信息。

---

## 在本项目中的表现：三层「链相关数据」

这个项目里有**三套**链相关的东西，最容易混：

| 数据 | 位置 | 是什么 |
| --- | --- | --- |
| `supportedChains` | `src/config/wagmi.ts` | **链的技术定义**（viem 的 `Chain` 对象），含 `rpcUrls` / `id` / `nativeCurrency` |
| `chainMeta` | `src/config/wagmi.ts` | **链的展示信息**（我们自己定义的 `label` / `short` / `color`） |
| `RPC_OVERRIDES` | `src/config/wagmi.ts` | **链 ID → 自定义 RPC 地址**的映射表 |

三者的关系：

```
RPC_OVERRIDES[chain.id]  →  找到 URL
        ↓
withRpc(chain) 覆盖 chain.rpcUrls.default.http[0]
        ↓
supportedChains 里的这条链，就有了新的「入口地址」
        ↓
chainMeta[chain.id]  →  拿到「Ethereum / ETH / #627eea」显示信息
```

**一句话区分**：
- `rpcUrls` 变的是「**从哪进**」
- `id` 变的是「**是哪条链**」
- `chainMeta` 变的是「**怎么显示**」

### 为什么 `RPC_OVERRIDES` 用 chainId 做 key

```ts
const RPC_OVERRIDES: Record<number, string | undefined> = {
  [mainnet.id]: import.meta.env.VITE_RPC_ETHEREUM,   // key = 1
  [arbitrum.id]: import.meta.env.VITE_RPC_ARBITRUM,  // key = 42161
}
```

**因为换 RPC 地址时，链还是那条链**——`chainId` 不变，`name` 不变，只有 `rpcUrls` 变。

**换 RPC ≠ 换链。**

---

## 注意事项 / 坑

### 坑 1：`rpcUrls` 里没有 `id`，不能靠它判断链

```ts
// ❌ 错误：URL 不是链标识
if (chain.rpcUrls.default.http[0] === 'https://...') { /* ... */ }

// ✅ 正确：用 chainId
if (chain.id === 1) { /* Ethereum */ }
```

### 坑 2：`chainId` 才是切链的凭证

```ts
switchChain({ chainId: 42161 })   // ← 用 id，不用 name
```

wagmi 会拿这个 chainId 去和钱包当前链比对，不一致就发起 `wallet_switchEthereumChain`。

### 坑 3：多条链共用同一 URL 时，必须靠 chainId 区分

用 `127.0.0.1:8545` 这种多链节点时，**每条链必须有自己的 chainId 定义**——否则 wagmi 会认为它们是同一条链，切换和余额查询全乱。

### 坑 4：`rpcUrls` 的 `http` 是数组，但 viem 只取 `http[0]`

```ts
default: { http: ['https://node1.com', 'https://node2.com'] }
```

viem 的 `http()` 传输层只取第一个：

```js
const url_ = url || chain?.rpcUrls.default.http[0]
```

要启用多节点自动故障转移，得显式用 `fallback` transport（见 [011](./011-with-rpc-and-rpc-urls.md) 坑 5）。

### 坑 5：`blockExplorers` 也是独立字段

```ts
blockExplorers: {
  default: {
    name: 'Etherscan',
    url: 'https://etherscan.io',
    apiUrl: 'https://api.etherscan.io/api',
  }
}
```

它是「怎么查看这条链上的交易」，和 `rpcUrls`（怎么读数据）是**两件事**。UI 上「在 Etherscan 查看」的链接就来自这里。

### 坑 6：别把 `chainMeta` 当成链定义

`chainMeta` 是**我们自己编的展示字典**，不是 viem 的东西：

```ts
export const chainMeta: Record<number, { label: string; short: string; color: string }> = {
  [mainnet.id]: { label: 'Ethereum', short: 'ETH', color: '#627eea' },
}
```

它和 `supportedChains` 是**两套独立数据**，加链时必须同时改（见 [009](./009-chains-config-role.md) 坑 1）。

---

## 小结

| 问题 | 答案 |
| --- | --- |
| `rpcUrls` 就是链吗 | ❌ **不是**。它是 `Chain` 对象上的一个字段（共 11 个字段之一） |
| `rpcUrls` 是什么 | 这条链的**访问入口地址**（一个 key → 一组 URL） |
| 链的身份由什么决定 | **`chain.id`（chainId）**，由 `eth_chainId` 从服务器取得 |
| 一个 RPC URL 对应几条链 | **可能多条**。实测 `127.0.0.1:8545` 服务 5 条不同的链 |
| 一条链有几个 RPC | **多个**。`rpcUrls` 下可以有 `default` / `public` / `alchemy` 等多个 key |
| 换 RPC 算换链吗 | ❌ **不算**。改的只是「从哪进」，`chainId` 和 `name` 都不变 |

**一句话记忆**：
> **`rpcUrls` 是链的「门牌上的收件地址」，`chain.id` 才是「门牌号」。地址可以变、可以共用，门牌号才是这条链的身份。**

**延伸阅读方向**：本项目里有三套链相关数据（`supportedChains` / `chainMeta` / `RPC_OVERRIDES`），加一条新链要同时改哪几处、漏了会怎样？→ [009](./009-chains-config-role.md) 坑 1