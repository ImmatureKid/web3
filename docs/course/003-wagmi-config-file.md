# 003. wagmi.ts 这个文件干了啥，都是常量吗

> **一句话结论**：不是全是常量。这个文件有 **4 类东西**——① 从 `import.meta.env` 读的环境变量；② 常量表（链、链的展示元信息）；③ 两个函数（`withRpc`、`getDefaultConfig` 的调用）；④ 派生常量（用上面东西算出来的 `wagmiConfig`）。它的职责是**把「链 + 钱包 + 项目配置」组装成 wagmi 的 config 对象**。

---

## 问题背景

- **提问位置**：[`src/config/wagmi.ts`](../src/config/wagmi.ts)（全文 85 行）
- **原始疑问**：这个文件干了啥 / 都是常量吗
- **涉及文件**：[`src/config/constants.ts`](../src/config/constants.ts)、[`.env.example`](../.env.example)

---

## 原理：先看完整文件

```ts
import { createConfig, http } from 'wagmi'
import { arbitrum, base, bsc, mainnet, optimism, polygon, sepolia } from 'wagmi/chains'
import { getDefaultConfig } from '@rainbow-me/rainbowkit'
import { injectedWallet, metaMaskWallet, rabbyWallet } from '@rainbow-me/rainbowkit/wallets'
import type { Chain } from 'viem'

import { APP_NAME } from './constants'

// ① 环境变量读取
const projectId = import.meta.env.VITE_WALLETCONNECT_PROJECT_ID || 'placeholder-project-id'
const hasRealProjectId = Boolean(import.meta.env.VITE_WALLETCONNECT_PROJECT_ID)

// ② 常量表
const RPC_OVERRIDES: Record<number, string | undefined> = {
  [mainnet.id]: import.meta.env.VITE_RPC_ETHEREUM,
  [arbitrum.id]: import.meta.env.VITE_RPC_ARBITRUM,
  // ...
}

// ③ 函数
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

// ② 常量表（导出）
export const supportedChains = [
  withRpc(mainnet), withRpc(arbitrum), withRpc(optimism),
  withRpc(base), withRpc(bsc), withRpc(polygon), sepolia,
] as const satisfies readonly [Chain, ...Chain[]]

export const chainMeta: Record<number, { label: string; short: string; color: string }> = {
  [mainnet.id]: { label: 'Ethereum', short: 'ETH', color: '#627eea' },
  // ...
}

// ④ 派生常量（导出）
export const wagmiConfig = getDefaultConfig({
  appName: APP_NAME,
  projectId,
  chains: supportedChains,
  ssr: true,
  wallets: hasRealProjectId
    ? undefined
    : [{ groupName: '浏览器钱包', wallets: [metaMaskWallet, rabbyWallet, injectedWallet] }],
})

export { projectId, hasRealProjectId }
```

---

## 四类东西逐个拆解

### 第 1 类：环境变量读取

```ts
const projectId = import.meta.env.VITE_WALLETCONNECT_PROJECT_ID || 'placeholder-project-id'
```

**`import.meta.env` 是什么？**

Vite 的魔法。它在**构建期**把 `import.meta.env.VITE_XXX` 直接替换成字面量字符串。

看构建产物 `dist/assets/*.js` 里能验证：原本的 `import.meta.env.VITE_WALLETCONNECT_PROJECT_ID` 已经被替换成了实际的字符串值。

**规则**：

| 规则 | 说明 |
| --- | --- |
| 必须以 `VITE_` 开头 | 只有 `VITE_` 前缀的变量才会暴露给客户端代码（安全考虑，避免泄露服务端密钥） |
| 只在构建期注入 | 不是运行时读 `.env` 文件，所以**改完 `.env` 必须重启 dev server** |
| 类型是 `string \| undefined` | 未定义时是 `undefined`，不是空字符串 |

对应 [`.env.example`](../.env.example)：

```bash
VITE_APP_NAME=Web3 DApp Starter
VITE_WALLETCONNECT_PROJECT_ID=
VITE_MARKET_REST_BASE=https://api.binance.com
VITE_MARKET_WS_BASE=wss://stream.binance.com:9443
VITE_RPC_ETHEREUM=
```

**`|| 'placeholder-project-id'` 是关键的安全兜底**：

WalletConnect 的 `projectId` 是向 Reown 服务端申请的真凭据。没有它时用占位符，可以保证代码不崩；但**连接时会向服务端发请求并被拒（403）**。

`hasRealProjectId` 就是这个判断的布尔化版本：

```ts
const hasRealProjectId = Boolean(import.meta.env.VITE_WALLETCONNECT_PROJECT_ID)
```

它被用来决定「用哪套钱包列表」（见下文）。

### 第 2 类：常量表（纯数据）

#### `RPC_OVERRIDES`

```ts
const RPC_OVERRIDES: Record<number, string | undefined> = {
  [mainnet.id]: import.meta.env.VITE_RPC_ETHEREUM,
  [arbitrum.id]: import.meta.env.VITE_RPC_ARBITRUM,
  // ...
}
```

用**链 ID（number）** 作为 key 的映射表。注意 `[mainnet.id]` 这种**计算属性名**写法——因为 `mainnet.id` 是常量，编译后就是 `1`。

> ⚠️ 这里用的是 **`chain.id`**（number，如 Ethereum = 1），不是 `chain.name`。详见 [009](./009-chains-config-role.md)。

#### `chainMeta`

```ts
export const chainMeta: Record<number, { label: string; short: string; color: string }> = {
  [mainnet.id]: { label: 'Ethereum', short: 'ETH', color: '#627eea' },
  [arbitrum.id]: { label: 'Arbitrum', short: 'ARB', color: '#28a0f0' },
  // ...
}
```

这是**纯 UI 数据**：链的展示名、缩写、品牌色。代码里用它来渲染链切换器。

**关键点**：`chainMeta` 是**我们自己定义的**，不是 viem/wagmi 提供的。它和 `supportedChains` 是两套独立的东西：

| | `supportedChains` | `chainMeta` |
| --- | --- | --- |
| 内容 | 链的**技术定义**（RPC、explorer、nativeCurrency） | 链的**展示信息**（名称、缩写、颜色） |
| 谁用 | wagmi 内部（发交易、算 chainId） | 我们的 UI（渲染链图标和文字） |
| 缺了会怎样 | wagmi 抛 `ChainNotConfiguredError` | UI 显示空白 |

### 第 3 类：函数

#### `withRpc`

```ts
function withRpc(chain: Chain): Chain {
  const url = RPC_OVERRIDES[chain.id]
  if (!url) return chain              // 没有自定义 RPC → 原样返回
  return {
    ...chain,
    rpcUrls: {
      ...chain.rpcUrls,
      default: { http: [url] },        // ← 覆盖 viem 的默认公共 RPC
      public:  { http: [url] },
    },
  }
}
```

这是一个**高阶函数**：接收一条链，返回「这条链（或它的 RPC 覆盖版）」。

**为什么这样能生效？**

因为 RainbowKit 的 `createDefaultTransports` 是这样工作的：

```js
var createDefaultTransports = (chains) => {
  const transportsObject = chains.reduce((acc, chain) => {
    const key = chain.id;
    acc[key] = http();        // ← 注意：不传 URL，空参调用
    return acc;
  }, {});
  return transportsObject;
};
```

`http()` 是**空参调用**，URL 从哪里来？要看 viem 的 `http` transport 实现（`node_modules/viem/_esm/clients/transports/http.js:32`）：

```js
export function http(url, config = {}) {
  return ({ chain, retryCount: retryCount_, timeout: timeout_ }) => {
    const url_ = url || chain?.rpcUrls.default.http[0]   // ← 运行时回退到链的 default
    if (!url_) throw new UrlRequiredError()
    // ...
  }
}
```

**完整链路**：

```
withRpc(mainnet) 覆盖 chain.rpcUrls.default.http[0]
        ↓
RainbowKit → http()（空参）
        ↓
viem 执行 transport 时 → url || chain.rpcUrls.default.http[0]
        ↓
拿到你配置的 VITE_RPC_ETHEREUM ✅
```

所以只要链被 `withRpc` 处理过（覆盖了 `default.http[0]`），自定义 RPC 就自动接上了。

> ⚠️ 这里容易记错：RainbowKit **并没有**显式读 `default` 并把 URL 传给 `http()`，它是**空参调用**，靠 viem 内部的 `url || chain.rpcUrls.default.http[0]` 回退才取到值。

**为什么要覆盖 RPC？**

viem 内置的公共 RPC（如 Ethereum 的 `https://ethereum.reth.rs/rpc`）有**速率限制**，生产环境高并发时会 429。用户填自己的 RPC（如 Alchemy、Infura）就稳定得多。

**关于 `default` 和 `public` 两个 key**：

| key | 状态 |
| --- | --- |
| `default` | ✅ **唯一真正生效的**——viem / wagmi / RainbowKit 全部只读它 |
| `public` | ⚠️ **当前版本无人读取**——viem 1.x 的历史遗留（当时用于区分「付费节点 vs 免费公共节点」），viem 2.x 简化模型后已废弃 |

实测在 `viem@2.58.8` / `wagmi@2.19.5` / `rainbowkit@2.2.11` 三个包里 grep `rpcUrls.public`，命中数均为 **0**。

保留 `public` 无害（零成本 + 防御性），但要知道**改它不会有任何效果**。详见 [011](./011-with-rpc-and-rpc-urls.md)。

### 第 4 类：派生常量

```ts
export const wagmiConfig = getDefaultConfig({ ... })
```

这是整个文件的**最终产物**，也是全项目唯一的 config 实例。

---

## 重点：`as const satisfies` 这个组合技

```ts
export const supportedChains = [...] as const satisfies readonly [Chain, ...Chain[]]
```

这是本文件里**最值得学**的一行。它同时做了两件事：

### `as const` —— 收窄字面量类型

```ts
const a = [mainnet, arbitrum]           // 类型：(Chain | typeof arbitrum)[]
const b = [mainnet, arbitrum] as const  // 类型：readonly [typeof mainnet, typeof arbitrum]
```

`as const` 让数组变成 **readonly 元组**，并且每个元素保留**字面量类型**（`typeof mainnet` 而不是宽泛的 `Chain`）。

好处：后续 `chains[0].id` 的类型是精确的 `1`，而不是 `number`。

### `satisfies` —— 校验但不拓宽

```ts
// ❌ 类型注解：会拓宽，丢失字面量信息
const chains: readonly [Chain, ...Chain[]] = [mainnet, arbitrum]
//   ↑ 元素类型被拓宽成 Chain，chains[0].id 变成 number

// ✅ satisfies：校验通过，但保留精确类型
const chains = [mainnet, arbitrum] as const satisfies readonly [Chain, ...Chain[]]
//   ↑ 元素类型仍是 typeof mainnet，chains[0].id 是 1
```

### 为什么必须是「非空元组」

RainbowKit 的类型定义（`node_modules/@rainbow-me/rainbowkit/dist/config/getDefaultConfig.d.ts`）：

```ts
export type _chains = readonly [RainbowKitChain, ...RainbowKitChain[]]
```

注意开头的 `[RainbowKitChain, ...]`——这叫**非空元组**（non-empty tuple），意思是**第一个元素必须存在**，数组不能是空的。

为什么？因为 RainbowKit 需要 `chains[0]` 作为**默认链**（新用户连接时默认连到哪条链）。

如果写成 `readonly Chain[]`，TypeScript 就会报错：

```
Type 'Chain[]' is not assignable to type 'readonly [RainbowKitChain, ...RainbowKitChain[]]'
```

### 三个关键字的分工

| 关键字 | 作用 | 丢什么 |
| --- | --- | --- |
| `as const` | 加 `readonly` + 保留字面量类型 | — |
| `satisfies T` | 校验是否符合 `T` | **不拓宽**类型 |
| `: T`（类型注解） | 校验是否符合 `T` | **会拓宽**类型 |

一句话记忆：**`satisfies` 是「检查但不改变」，`: T` 是「检查并改变」。**

---

## 在本项目中的表现

### 配置文件的分层组织

本项目有两个配置文件，职责分离得很清晰：

| 文件 | 职责 | 内容 |
| --- | --- | --- |
| [`src/config/constants.ts`](../src/config/constants.ts) | 纯常量 | `APP_NAME`、`DEFAULT_SYMBOL`、`DEFAULT_TIMEFRAME`、K 线周期列表等 |
| [`src/config/wagmi.ts`](../src/config/wagmi.ts) | 链 + 钱包 + config | 环境变量、链定义、RPC 覆盖、钱包列表、config 创建 |

`constants.ts` 里：

```ts
export const APP_NAME = import.meta.env.VITE_APP_NAME || 'Web3 DApp Starter'
```

注意 **同一个 `.env` 变量读取模式**在两个文件里都出现——这是有意的，把「配置来源」集中在 env，「配置组装」放在 config 模块。

### 降级策略：有无 projectId 走两套钱包列表

```ts
wallets: hasRealProjectId
  ? undefined                                                    // 有真实 ID → 用 RainbowKit 默认列表
  : [{ groupName: '浏览器钱包', wallets: [metaMaskWallet, rabbyWallet, injectedWallet] }]
```

| 情况 | `wallets` | 效果 |
| --- | --- | --- |
| 有真实 projectId | `undefined` | RainbowKit 默认 5 个（Safe、Rainbow、Base3、MetaMask、WalletConnect） |
| 无 projectId | 自定义分组 | 只有 3 个**纯注入式**钱包 |

**为什么要降级？**

`walletConnectWallet` 依赖 WalletConnect 协议，需要向 Reown 服务端握手。用占位 projectId 会产生 403 错误请求——在浏览器控制台里刷一片红，很难看。

而降级后的 3 个钱包全是**注入式**（读 `window.ethereum`），完全离线可用。

**`undefined` 的语义**：告诉 RainbowKit「用默认值」。这是 `getDefaultConfig` 的参数设计——`wallets?: WalletList`，不传就是默认列表。

### 导出 `projectId` 和 `hasRealProjectId`

```ts
export { projectId, hasRealProjectId }
```

这两个值被 UI 层用来做**提示**。比如在钱包页面显示「当前为占位 projectId，扫码连接不可用，请配置 `.env`」。

---

## 注意事项 / 坑

### 坑 1：`chain.id` 是 number，`chain.name` 是 string

```ts
[mainnet.id]: ...   // ✅ 1
```

链 ID 在 viem 里是 **number**（Ethereum = 1、BSC = 56、Polygon = 137）。用 `chain.name` 当 key 会得到一个字符串 key，查找时类型对不上。

### 坑 2：改 `.env` 后必须重启 dev server

`import.meta.env` 是**构建期**注入的，不是运行时读取。改了 `.env` 但不重启，Vite 不会重新注入。

### 坑 3：`withRpc` 返回的是新对象

```ts
return { ...chain, rpcUrls: { ...chain.rpcUrls, default: {...}, public: {...} } }
```

这是**浅拷贝 + 局部覆盖**，`mainnet` 原始对象不会被污染。写法正确——如果写成 `chain.rpcUrls.default = {...}` 就会污染 viem 的全局常量（那会导致所有用 mainnet 的项目都被改）。

### 坑 4：`Record<number, string | undefined>` 里的 `| undefined`

因为 `import.meta.env.VITE_RPC_ETHEREUM` 未配置时是 `undefined`。如果写成 `Record<number, string>`，TypeScript 会报错（`undefined` 不能赋给 `string`）。

配合 `withRpc` 里的 `if (!url) return chain` 兜底——**没有自定义 RPC 时用 viem 默认的公共 RPC**。

### 坑 5：`sepolia` 没有包 `withRpc`

```ts
withRpc(mainnet), withRpc(arbitrum), ..., withRpc(polygon), sepolia
```

`sepolia` 是**测试网**，用公共 RPC 就行，不需要自定义。这不是遗漏。

### 坑 6：config 必须在模块作用域创建

前面 [002](./002-wagmi-provider.md) 提过，这里再强调一次：`wagmiConfig` 是 `export const`，模块加载时创建一次。**绝对不要**在组件里或函数里创建 config。

---

## 小结

| 分类 | 内容 | 关键点 |
| --- | --- | --- |
| ① 环境变量 | `projectId`、`hasRealProjectId`、`RPC_OVERRIDES` | `import.meta.env` 构建期注入；`VITE_` 前缀；改完要重启 |
| ② 常量表 | `RPC_OVERRIDES`、`supportedChains`、`chainMeta` | `chainMeta` 是纯 UI 数据，与 `supportedChains` 独立 |
| ③ 函数 | `withRpc` | 覆盖 `rpcUrls.default` → RainbowKit 的 transport 自动生效 |
| ④ 派生常量 | `wagmiConfig` | 全项目唯一实例，必须模块作用域创建 |

**核心知识点**：`as const satisfies readonly [Chain, ...Chain[]]`
- `as const` → 保留字面量类型
- `satisfies` → 校验但不拓宽
- 非空元组 → RainbowKit 需要 `chains[0]` 作默认链

**延伸阅读方向**：`getDefaultConfig` 内部到底做了哪几步？它怎么把「钱包工厂函数」变成「connector」的？→ [004](./004-get-default-config.md)