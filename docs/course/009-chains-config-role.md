# 009. chains 配置是干啥用的（通俗版）

> **一句话结论**：`chains` 是一份**「本店支持的币种清单」**。你钱包现在连的是不在清单里的链，就等于「本店不收这个币」——wagmi 会直接报错拒绝，而不是让你连上然后在某个环节神秘失败。

---

## 问题背景

- **原始疑问**：这个 chains 主要是啥作用，说得通俗一点
- **涉及文件**：[`src/config/wagmi.ts`](../src/config/wagmi.ts)

---

## 原理：通俗类比

想象你开了一家交易所（就是本项目），门口挂一块牌子：

```
本店支持交易：
  Ethereum (ETH)
  Arbitrum (ARB)
  Optimism (OP)
  Base
  BNB Chain (BNB)
  Polygon (MATIC)
  Sepolia (测试网)
```

`chains` 就是这块牌子。

**它管三件事**：

| 事 | 通俗说 |
| --- | --- |
| **哪些链能连** | 牌子上没有的链，本店不接单，直接拒绝 |
| **默认连哪条** | 新用户第一次来，默认用清单里的**第一条** |
| **每条链怎么访问** | 每条链配一个 RPC 地址（相当于各家银行的转账通道） |

---

## 逐个作用拆解

### 作用 1：白名单——不在清单里就直接报错

这是最核心的作用。

wagmi 里有个专门的错误类型（`node_modules/@wagmi/core/dist/esm/errors/config.js`）：

```js
class ChainNotConfiguredError extends BaseError {
  constructor() {
    super('Chain not configured.')
  }
}
```

**触发时机**：

```ts
// 用户的钱包连在 Optimism(10)，但你的 chains 里没有 optimism
await switchChain({ chainId: 10 })
// → throws ChainNotConfiguredError('Chain not configured.')
```

**为什么会这样设计？**

因为如果允许连一条没配置的链，会出现一连串「后面才炸」的问题：

- 这条链没有 transport → 发请求时 `TransportNotConfiguredError`
- 这条链的 `chainId` 不在 `config.chains` → `useChainId` 返回的值对不上
- 这条链的原生币（gas token）信息未知 → 余额显示错误

**在入口就拦住**，比让用户走到一半才失败要好得多。

**本项目的实际影响**：

本项目配置了 7 条链：

```ts
export const supportedChains = [
  withRpc(mainnet),     // 1        Ethereum
  withRpc(arbitrum),    // 42161    Arbitrum One
  withRpc(optimism),    // 10       OP Mainnet
  withRpc(base),        // 8453     Base
  withRpc(bsc),         // 56       BNB Smart Chain
  withRpc(polygon),     // 137      Polygon PoS
  sepolia,              // 11155111 Ethereum Sepolia（测试网）
] as const satisfies readonly [Chain, ...Chain[]]
```

如果用户钱包连的是 **Polygon zkEVM（1101）** 或 **Fantom（250）**，本项目直接拒绝——这是**有意的产品决策**，不是 bug。

### 作用 2：决定默认链

wagmi 的 `createConfig` 里有这么一行：

```js
chainId: chains.getState()[0].id
```

**`chains[0].id`** 就是**初始的 chainId**。本项目 `supportedChains[0]` 是 `mainnet`，所以默认链是 **Ethereum (1)**。

这也解释了为什么类型必须写成 `readonly [Chain, ...Chain[]]`（非空元组）——**`chains[0]` 必须存在**，否则 `chains.getState()[0].id` 会抛 `Cannot read properties of undefined`。

**实际表现**：用户第一次连接钱包时，wagmi 会尝试让钱包切到 Ethereum。如果用户当前在 BSC，弹窗里会显示「切换网络」的请求。

### 作用 3：为每条链生成 RPC transport

RainbowKit 的 `createDefaultTransports`：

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

**每条链一个 transport**（transport = 「怎么发请求」的策略）。

`http()` 是**空参调用**——URL 在运行时才由 viem 内部回退取得（`node_modules/viem/_esm/clients/transports/http.js:32`）：

```js
const url_ = url || chain?.rpcUrls.default.http[0]
```

本项目通过 `withRpc` 覆盖 `rpcUrls.default.http[0]`，所以：

```ts
withRpc(mainnet)
// 等价于
{
  ...mainnet,
  rpcUrls: {
    ...mainnet.rpcUrls,
    default: { http: [import.meta.env.VITE_RPC_ETHEREUM] },  // ← 自定义 RPC（真正生效）
    public:  { http: [import.meta.env.VITE_RPC_ETHEREUM] },  // ← 当前版本无人读取
  }
}
```

**没配自定义 RPC 时**，`withRpc` 原样返回，用 viem 内置的公共 RPC（viem@2.58.8 实际值）：

| 链 | viem 默认公共 RPC |
| --- | --- |
| Ethereum | `https://ethereum.reth.rs/rpc` |
| Arbitrum | `https://arb1.arbitrum.io/rpc` |
| Optimism | `https://mainnet.optimism.io` |
| Base | `https://mainnet.base.org` |
| BNB Chain | `https://56.rpc.thirdweb.com` |
| Polygon | `https://polygon.drpc.org` |
| Sepolia | `https://11155111.rpc.thirdweb.com` |

**公共 RPC 有速率限制**，生产环境建议配自己的（Alchemy / Infura / QuickNode）。

---

## 关键区分：`chains` vs `chainMeta`

这是本项目里最容易混淆的一对，单独讲清楚。

```ts
// chains：技术定义（wagmi 用）
export const supportedChains = [withRpc(mainnet), ...] as const satisfies readonly [Chain, ...Chain[]]

// chainMeta：展示信息（我们用）
export const chainMeta: Record<number, { label: string; short: string; color: string }> = {
  [mainnet.id]: { label: 'Ethereum', short: 'ETH', color: '#627eea' },
  [arbitrum.id]: { label: 'Arbitrum', short: 'ARB', color: '#28a0f0' },
  // ...
}
```

| | `supportedChains` | `chainMeta` |
| --- | --- | --- |
| **来源** | viem 的 `wagmi/chains` 导出 | **我们自己定义的** |
| **内容** | RPC 地址、explorer 链接、原生币符号、block 浏览器 | 显示名、缩写、品牌色 |
| **谁在用** | wagmi 内部（发请求、算 chainId、验证白名单） | 我们的 UI（渲染链图标/文字/颜色） |
| **少了会怎样** | wagmi 抛 `ChainNotConfiguredError` | UI 上链名显示为空 |
| **是同一个东西吗** | ❌ **完全独立的两套数据** | |

**为什么不用 RainbowKit 提供的链图标？**

RainbowKit 确实有链图标机制（`RainbowKitChainContext`），它需要链对象带 `iconUrl` / `iconBackground`：

```ts
// node_modules/@rainbow-me/rainbowkit/dist/components/RainbowKitProvider/RainbowKitChainContext.d.ts
export type RainbowKitChain = Chain & {
  iconUrl?: string | (() => Promise<string>)
  iconBackground?: string
}
```

但那个机制**只在 `ConnectButton` 内部用**（显示当前链的图标）。本项目自己写的 `ChainSelector` 不走 RainbowKit 的 UI，所以自己维护 `chainMeta` 更直接。

**注意**：`chainMeta` 用 **`chain.id`（number）** 做 key，不是 `chain.name`：

```ts
[mainnet.id]: { ... }    // ✅  → key 是 1
```

---

## 在本项目中的表现

### `useChainId` / `useChains` 的用法

wagmi 提供了从 `chains` 派生的 hooks：

```js
// node_modules/wagmi/dist/esm/hooks/useChains.js
export function useChains() {
  const config = useConfig()
  return config.chains
}

// node_modules/wagmi/dist/esm/hooks/useChainId.js
export function useChainId() {
  const config = useConfig()
  return useSyncExternalStoreWithTracked(
    (onChange) => watchChainId(config, { onChange }),
    () => getChainId(config),
    () => getInitialState(config).chainId,
  )
}
```

`useChainId()` 返回的是**当前连接的链 ID**——如果这个链不在 `chains` 里，wagmi 的 `getChainId` 会抛 `ChainNotConfiguredError`。

### 在 `ChainSelector.tsx` 里

```tsx
const { chainId } = useAccount()
const { switchChain } = useSwitchChain()

// chains 决定「哪些链可切」
const chains = Object.entries(chainMeta)

// chainMeta 决定「显示成什么样」
```

**两者配合**：可切的范围来自 `chains`（wagmi 层面），显示的内容来自 `chainMeta`（我们层面）。

---

## 注意事项 / 坑

### 坑 1：加链要同时改两处

要新增一条链，必须同时：

```ts
// ① src/config/wagmi.ts —— 加入 supportedChains
export const supportedChains = [
  withRpc(mainnet), ..., withRpc(polygon), sepolia,
  withRpc(fantom),        // ← 加这里
] as const satisfies readonly [Chain, ...Chain[]]

// ② src/config/wagmi.ts —— 加入 chainMeta（否则 UI 显示空白）
export const chainMeta = {
  ...,
  [fantom.id]: { label: 'Fantom', short: 'FTM', color: '#1969ff' },
}
```

**漏了 ② 的后果**：链能连、能切，但 UI 上显示空白或 `undefined`。

### 坑 2：加链可能需要加 RPC 覆盖

```ts
const RPC_OVERRIDES: Record<number, string | undefined> = {
  [mainnet.id]: import.meta.env.VITE_RPC_ETHEREUM,
  // 新链也要加（或者不加，走公共 RPC）
}
```

**漏了的后果**：能用公共 RPC，但速率受限。

### 坑 3：`chains` 数组的顺序有意义

```ts
supportedChains[0]  // ← 默认链
```

本项目把 `mainnet` 放第一位，所以默认链是 Ethereum。如果把 `bsc` 放第一位，**新用户连接后就会默认在 BSC**。

**建议**：主链放第一位。

### 坑 4：`as const satisfies` 不能省

```ts
// ❌ 少了 as const satisfies
export const supportedChains = [withRpc(mainnet), withRpc(arbitrum)]
// 类型是 (Chain)[] → 不满足非空元组要求 → RainbowKit 类型报错

// ✅ 正确
export const supportedChains = [...] as const satisfies readonly [Chain, ...Chain[]]
```

### 坑 5：链 ID 是 number，不是 string

```ts
[mainnet.id]: ...       // ✅  key = 1（number）
```

viem 的 `Chain.id` 类型是 `number`。Ethereum = 1、BSC = 56、Polygon = 137、Arbitrum = 42161、Base = 8453、Optimism = 10、Sepolia = 11155111。

**注意 Optimism 是 10 不是 42161**（42161 是 Arbitrum）。这两个经常被搞混。

### 坑 6：Sepolia 是测试网，没有真实价值

`sepolia` 用公共 RPC，不需要 `withRpc`。它的作用是**本地开发时测测试网流程**（部署合约、调测试币）。

---

## 小结

| 作用 | 通俗说法 | 技术体现 |
| --- | --- | --- |
| **白名单** | 「本店支持的币种清单」，不在清单里直接拒绝 | `ChainNotConfiguredError` |
| **默认链** | 新用户第一次来默认用清单第一条 | `chainId: chains.getState()[0].id` |
| **RPC 配置源** | 每条链配一个访问通道 | RainbowKit `http()`（空参）→ viem 内部回退到 `chain.rpcUrls.default.http[0]` |

**必须记住的区分**：
- `supportedChains` = **技术定义**（wagmi 用），来自 viem
- `chainMeta` = **展示信息**（我们用），自己定义
- **两者独立，加链要同时改**

**延伸阅读方向**：链配好了，那「连接钱包」这个 UI 到底由哪些属性决定？→ [010](./010-connect-wallet-attributes.md)