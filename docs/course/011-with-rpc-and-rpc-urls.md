# 011. withRpc 是干啥的，为什么加了 default 和 public

> **一句话结论**：`withRpc` 是「**覆盖某条链的 RPC 地址**」的函数。加的 `default` 和 `public` 是 `rpcUrls` 对象的两个 key，但**真正生效的只有 `default`**——`public` 在 viem 2.58.8 + wagmi 2.19.5 + RainbowKit 2.2.11 这套组合里**没有任何代码读取它**，属于 viem 1.x 时代的遗留写法。

---

## 问题背景

- **提问位置**：[`src/config/wagmi.ts`](../src/config/wagmi.ts) 第 28–40 行
- **原始疑问**：这个是干啥的我看加了个 default public
- **涉及代码**：

```ts
/** 覆盖指定链的 RPC 地址，未配置则沿用 viem 公共 RPC */
function withRpc(chain: Chain): Chain {
  const url = RPC_OVERRIDES[chain.id]
  if (!url) return chain
  return {
    ...chain,
    rpcUrls: {
      ...chain.rpcUrls,
      default: { http: [url] },
      public: { http: [url] },
    },
  }
}
```

---

## 原理：`rpcUrls` 到底是什么

viem 的类型定义（`node_modules/viem/_types/types/chain.d.ts`）：

```ts
export type Chain = {
  id: number
  name: string
  nativeCurrency: ChainNativeCurrency
  /** Collection of RPC endpoints */
  rpcUrls: {
    [key: string]: ChainRpcUrls    // ← 索引签名：可以任意加 key
    default: ChainRpcUrls          // ← 唯一强制的 key
  }
  // ...
}

type ChainRpcUrls = {
  http: readonly string[]
  webSocket?: readonly string[]
}
```

**三个关键点**：

1. `rpcUrls` 是一个「**命名的 RPC 端点集合**」，每个 key 对应一组 URL
2. `default` 是**唯一必填**的 key（类型上强制要求 `default: ChainRpcUrls`）
3. `[key: string]: ChainRpcUrls` 索引签名说明——**其他 key 都是可选的**，比如 `public`、`alchemy`、`infura`、`blastapi`

### viem 的链定义长什么样

`node_modules/viem/chains/definitions/mainnet.ts`：

```ts
export const mainnet = defineChain({
  id: 1,
  name: 'Ethereum',
  nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
  blockTime: 12_000,
  rpcUrls: {
    default: {
      http: ['https://ethereum.reth.rs/rpc'],
    },
  },
  blockExplorers: { default: { name: 'Etherscan', url: 'https://etherscan.io', ... } },
  contracts: { ... },
})
```

**注意：viem 2.58.8 的主流链定义里只有 `default`，连 `public` 都没有了。**

我扫了 viem 全部链定义文件，`public: {` 只出现 **1 次**：

```
node_modules/viem/_esm/chains/definitions/xrplevmDevnet.js
```

而且那个也是和 `default` 填了同一个 URL（纯粹是遗留没清理）：

```js
rpcUrls: {
  default: { http: ['https://rpc.xrplevm.org/'] },
  public:  { http: ['https://rpc.xrplevm.org/'] },
},
```

---

## `public` 是干什么的（历史设计）

这是 **viem 1.x 时代**的思路：

| key | 含义 |
| --- | --- |
| `default` | 通用 RPC（通常带 API Key，需要注册） |
| `public` | 公共 RPC（免费但限流） |

viem 1.x 的链定义确实这么写：

```ts
// viem 1.x 风格
rpcUrls: {
  default: { http: ['https://eth.llamarpc.com'] },
  public:  { http: ['https://rpc.ankr.com/eth'] },
}
```

**设计意图**：让应用可以区分「用我的付费节点」还是「用免费的公共节点」。

**但 viem 2.x 简化了模型**：

- 现在只有 `createPublicClient` / `createWalletClient` / `createTestClient` 的区分，**不再是按 RPC 端点区分**
- `public` 这个 key 在运行时代码里**已经没有任何读取点**

### 实测 grep 结果

| 包 | `rpcUrls.public` 出现次数 |
| --- | --- |
| `viem/_esm/**/*.js` | **0** |
| `@wagmi/core/dist/esm/**` | **0** |
| `@rainbow-me/rainbowkit/dist` | **0** |

**唯一的读取点是 `default`**：

```ts
// viem/_esm/clients/transports/http.js:32
const url_ = url || chain?.rpcUrls.default.http[0]
if (!url_) throw new UrlRequiredError()
```

```ts
// @wagmi/core/dist/esm/utils/extractRpcUrls.js:3
const fallbackUrl = chain.rpcUrls.default.http[0]
```

---

## 真正的生效链路

这里有个容易记错的点：**RainbowKit 并不是显式读 `default`**。

```js
// @rainbow-me/rainbowkit/dist/index.js
var createDefaultTransports = (chains) => {
  const transportsObject = chains.reduce((acc, chain) => {
    const key = chain.id;
    acc[key] = http();      // ← 注意：不传 URL！空参调用
    return acc;
  }, {});
  return transportsObject;
};
```

**`http()` 是空参调用**，URL 从哪来？回到 viem 的 `http.js:32`：

```js
const url_ = url || chain?.rpcUrls.default.http[0]
```

**完整链路**：

```
withRpc(mainnet) 覆盖 chain.rpcUrls.default.http[0]
        ↓
createDefaultTransports → http()  （空参）
        ↓
viem 的 http() 执行时 → url || chain.rpcUrls.default.http[0]
        ↓
拿到你配置的 VITE_RPC_ETHEREUM ✅
```

**结论：只要覆盖 `default` 就能生效，`public` 加不加都一样。**

---

## 逐行讲 `withRpc`

```ts
function withRpc(chain: Chain): Chain {
  const url = RPC_OVERRIDES[chain.id]     // ① 按 chain.id 查自定义 RPC
  if (!url) return chain                  // ② 没配 → 原样返回
  return {
    ...chain,                            // ③ 浅拷贝链的其他字段
    rpcUrls: {
      ...chain.rpcUrls,                  // ④ 保留原有的其他 key
      default: { http: [url] },          // ⑤ 覆盖 default ← 真正生效的
      public: { http: [url] },           // ⑥ 覆盖 public ← 没人读
    },
  }
}
```

### ① 按 `chain.id` 查

`RPC_OVERRIDES` 是 `Record<number, string | undefined>`，key 是链 ID（number）：

```ts
const RPC_OVERRIDES: Record<number, string | undefined> = {
  [mainnet.id]: import.meta.env.VITE_RPC_ETHEREUM,   // → 1
  [arbitrum.id]: import.meta.env.VITE_RPC_ARBITRUM,  // → 42161
  [optimism.id]: import.meta.env.VITE_RPC_OPTIMISM,  // → 10
  [base.id]: import.meta.env.VITE_RPC_BASE,          // → 8453
  [bsc.id]: import.meta.env.VITE_RPC_BSC,            // → 56
  [polygon.id]: import.meta.env.VITE_RPC_POLYGON,    // → 137
}
```

### ② 没配就原样返回（最重要的短路）

```ts
if (!url) return chain
```

`VITE_RPC_ETHEREUM` 没配时是 `undefined`，**直接返回 viem 原始对象，一个字段都不动**。

对应本项目 `sepolia`：

```ts
sepolia,   // ← 没包 withRpc，测试网用公共 RPC 就行
```

### ③ 浅拷贝，不污染 viem 的全局常量

```ts
{ ...chain, rpcUrls: { ...chain.rpcUrls, ... } }
```

**这是必须写的**。如果写成：

```ts
chain.rpcUrls.default = { http: [url] }   // ❌ 危险
```

就直接改掉了 viem 内部 `mainnet` 这个**全局共享对象**——同一页面里任何引用 `mainnet` 的代码都会受影响，跨项目还会互相污染。

### ④ 保留原有的其他 key

```ts
...chain.rpcUrls
```

比如某条链原本有 `public` 或 `alchemy` key，展开后不会被丢掉。

### ⑤⑥ 覆盖两个 key

```ts
default: { http: [url] },
public:  { http: [url] },
```

`http` 是**数组**——viem 允许一条链配多个 RPC 端点（配合 `fallback` transport 做自动故障转移）。本项目只放一个。

---

## `public` 到底该不该保留

| 方案 | 说明 |
| --- | --- |
| **保留（现状）** | 无害。万一将来某个库读 `public`，也能拿到正确地址。属于「防御性写法」 |
| **删掉** | 更简洁。实测无人读取，行为完全不变 |

**本项目建议保留**，理由：

1. **零成本**——一个对象字面量，无运行时开销
2. **防御性**——viem 1.x 时代的代码、某些第三方库、以及未来版本可能重新启用 `public` 语义
3. **可读性**——一眼看出「这条链的所有 RPC 入口都指向同一个自建节点」，不会让人误以为漏配了

**但必须知道它是无效的**，这样就不会在排查问题时白费功夫（比如「我明明改了 `public` 怎么没生效」）。

---

## 在本项目中的表现

### 实际生效的 transport 表

RainbowKit 的 `createDefaultTransports` 给每条链生成一个 `http()`（空参），viem 在运行时读 `chain.rpcUrls.default.http[0]`：

| 链 | chainId | `default.http[0]` 实际值 |
| --- | --- | --- |
| Ethereum | 1 | `VITE_RPC_ETHEREUM` 或 `https://ethereum.reth.rs/rpc` |
| Arbitrum | 42161 | `VITE_RPC_ARBITRUM` 或 viem 默认 |
| Optimism | 10 | `VITE_RPC_OPTIMISM` 或 viem 默认 |
| Base | 8453 | `VITE_RPC_BASE` 或 viem 默认 |
| BNB Chain | 56 | `VITE_RPC_BSC` 或 viem 默认 |
| Polygon | 137 | `VITE_RPC_POLYGON` 或 viem 默认 |
| Sepolia | 11155111 | `https://sepolia.drpc.org`（未包 `withRpc`） |

### 这个 RPC 用来干什么

本项目里凡是「读链上数据」的地方都走它：

| 场景 | 代码 | 走哪个 transport |
| --- | --- | --- |
| 查看多链原生币余额 | `useBalance` | ✅ 你的 RPC |
| `personal_sign` 签名 | `useSignMessage` | ✅ 你的 RPC |
| 切换链 | `useSwitchChain` | ✅ 你的 RPC（`eth_chainId`） |
| 工具箱里的 `readContract` | `src/pages/ToolsPage.tsx` | ✅ 你的 RPC |

**注意**：K 线、盘口、成交明细走的是 **Binance 公共 API**，跟 RPC 无关。

---

## 注意事项 / 坑

### 坑 1：改了 `.env` 要重启 dev server

`import.meta.env` 是**构建期**注入的。改完 `.env` 不重启，`RPC_OVERRIDES` 还是旧值。

### 坑 2：`chain.id` 是 number

```ts
RPC_OVERRIDES[chain.id]   // ✅ chain.id 是 number
```

如果误写成 `RPC_OVERRIDES[chain.name]`（string），`Record<number, ...>` 的索引签名会直接让 TypeScript 报错——这是好事。

### 坑 3：`Record<number, string | undefined>` 的 `| undefined` 不能省

`import.meta.env.VITE_RPC_ETHEREUM` 未配置时类型是 `string | undefined`。写成 `Record<number, string>` 会报类型错误。

配合 `if (!url) return chain` 兜底。

### 坑 4：自定义 RPC 反而可能更慢

viem 内置的公共 RPC（如 `https://ethereum.reth.rs/rpc`）是**全球分布的 CDN**，延迟低。填一个冷门自建节点反而可能更慢甚至超时。

**自建 RPC 的真正价值是**：稳定的速率配额、可预期的响应时间、能连私有链/测试网。

### 坑 5：`default` 只取 `http[0]`

```js
const url_ = url || chain?.rpcUrls.default.http[0]
```

**只取第一个**。要真正启用多节点故障转移，得显式用 `fallback` transport：

```ts
import { fallback, http } from 'wagmi'

transports: {
  1: fallback([
    http('https://node1.example.com'),
    http('https://node2.example.com'),
  ]),
}
```

RainbowKit 的 `createDefaultTransports` 不做这件事——它只给一条链生成**一个** `http()`。

### 坑 6：改 RPC 后钱包侧不受影响

**钱包扩展有自己的 RPC 配置**，不受你 dapp 的 `rpcUrls` 影响。你改的只是「你的应用读取链上数据」的通道。

用户看到的余额（`useBalance`）走你的 dapp RPC；而钱包内部显示的余额走钱包自己的设置——两者可能不一致。

### 坑 7：`rpcUrls` 的其它 key 也不是完全没用

索引签名允许任意 key，但**只有 viem/wagmi 明确知道名字的那些才有意义**：

- `default` — 唯一被通用逻辑读取的
- `public` — viem 1.x 遗留，当前无读取点
- `alchemy` / `infura` / `blastapi` — **只有 `createAlchemyTransport` 等专用工厂会读**

如果想用 Alchemy 的批量请求能力，应该写：

```ts
import { createAlchemyTransport } from 'wagmi'

transports: {
  1: createAlchemyTransport({ apiKey: 'xxx' }),
}
```

而不是在 `rpcUrls` 里加 `alchemy` key。

---

## 小结

| 问题 | 答案 |
| --- | --- |
| `withRpc` 干啥 | 覆盖某条链的 RPC 地址；没配置就原样返回 viem 的公共 RPC |
| `default` / `public` 是啥 | `rpcUrls` 对象的两个 key。`default` 必填，其他 key 可选 |
| 真正生效的 | **只有 `default`** |
| `public` 有用吗 | **在 viem 2.58.8 / wagmi 2.19.5 / RainbowKit 2.2.11 里没有任何代码读它**——viem 1.x 的历史遗留 |
| 为什么还保留 | 零成本 + 防御性 + 语义清晰 |
| 生效链路 | `withRpc` 改 `default.http[0]` → RainbowKit 的 `http()`（空参）→ viem 内部 `url \|\| chain.rpcUrls.default.http[0]` |

**一句话记忆**：
> `rpcUrls` 是「一条链的多个 RPC 入口」，`default` 是唯一必填且唯一被读的那个；`public` 是 viem 1.x 的遗物，现在纯属装饰。

**延伸阅读方向**：想真正做「多节点自动故障转移」，得了解 viem 的 `fallback` transport 和 `batch` 批处理机制——这决定了你的 dapp 在高并发下会不会被 RPC 限流。