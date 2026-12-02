# 016. ethers 和 viem 有什么区别、作用一样吗

> **一句话结论**：**能力几乎完全重叠，但设计哲学完全不同**——ethers v6 是**面向对象**（`new` 出对象 + 方法调用），viem 是**函数式 + 分层**（纯函数 + `.read`/`.write` 命名空间）。本项目必须选 viem，因为 **wagmi 和 RainbowKit 内部完全基于 viem**，用 ethers 就得放弃整个 React 钱包生态。ethers 在本项目只出现在工具箱页，用作「同题对照」的演示。

---

## 问题背景

- **原始疑问**：ethers 有啥用，跟 viem 一样的作用吗
- **涉及文件**：
  - [`src/pages/ToolsPage.tsx`](../src/pages/ToolsPage.tsx)（ethers 的唯一使用点）
  - [`src/config/wagmi.ts`](../src/config/wagmi.ts)（viem 的实际使用者）
  - [`package.json`](../package.json)
- **关联笔记**：[011](./011-with-rpc-and-rpc-urls.md)、[012](./012-rpc-urls-vs-chain.md)、[015](./015-kline-timeframe-switch.md)

---

## 一、能力对比：几乎完全重叠

实测两个包的顶层导出：

| | ethers | viem |
| --- | --- | --- |
| 顶层导出数 | 193 | 446 |
| 工具函数（编码 / 哈希 / 单位） | ✅ | ✅ |
| Provider / Client | ✅ | ✅ |
| Contract 封装 | ✅ | ✅ |
| 签名 / 私钥 | ✅ | ✅ |

**viem 导出更多**，因为它把每个动作都拆成独立函数（`getBalance`、`readContract`、`writeContract`… 共 27 个 action），而 ethers 把它们收进对象方法里。

**关键前提**：ethers 和 viem **是同一作者（Nick Johnson）写的两套 API**。viem 是 ethers 的「重新设计版」，不是第三方模仿。

---

## 二、核心差异：写法完全不同

### ① 读合约：OO vs 函数式

**ethers（面向对象）**

```ts
const provider = new JsonRpcProvider(rpcUrl)
const contract = new Contract(addr, abi, provider)

await contract.balanceOf(owner)        // ← 直接是方法
```

**viem（函数式 + 分层）**

```ts
const client = createPublicClient({ chain, transport: http() })
const contract = getContract({ address, abi, client })

await contract.read.balanceOf(owner)    // ← read 命名空间
```

**viem 用 `.read` / `.write` 命名空间把读写区分开**，读操作永远不会发交易——**类型层面就能防止误用**。

### ② ABI 编码：实例方法 vs 纯函数

```ts
// ethers：先 new 一个 Interface 实例（有状态对象）
const iface = new Interface(abi)
iface.encodeFunctionData('transfer', [addr, amt])

// viem：纯函数，对象参数（无状态）
encodeFunctionData({ abi, functionName: 'transfer', args: [addr, amt] })
```

**ethers 是「有状态对象」，viem 是「无状态函数」**——这是最本质的区别。

### ③ 解码结果结构不同

实测：

```
ethers  decode → 0x742d35Cc...  1000000000000000000n             ← 数组
viem    decode → transfer  0x742d35Cc...  1000000000000000000n     ← 带函数名的对象
```

**viem 的解码结果自带 `functionName`**，不用自己记解的是哪个函数。

### ④ 哈希

```
ethers  id('abc')               → 0x4e03657aea45a94fc7d47ba826c8d667c0d1e6e33a64a036ec44f58fa12d6c45
viem    keccak256(toHex('abc')) → 0x4e03657aea45a94fc7d47ba826c8d667c0d1e6e33a64a036ec44f58fa12d6c45
一致? true
```

**同一个东西，viem 要显式 `toHex`**，ethers 的 `id()` 自动处理字符串 → 字节。

### ⑤ 数值类型

实测 v6：

```
ethers v6: bigint → 1000000000000000000n
viem     : bigint → 1000000000000000000n
```

**但 ethers v5 是 `string`**——见下文「坑」。

---

## 三、各自的强项

| | ethers v6 | viem |
| --- | --- | --- |
| **上手难度** | ✅ 更直观，`new Contract` 后方法自动补全 | ⚠️ 要理解 client / transport / account 分层 |
| **合约交互** | ✅ `contract.foo()` 极简 | ✅ 但要区分 `.read` / `.write` / `.simulate` |
| **TypeScript 类型** | ⚠️ 泛型签名复杂，合约类型推导弱 | ✅ 泛型设计优秀，链 / ABI 类型推导强 |
| **Tree-shaking** | ⚠️ 单一入口难裁剪 | ✅ **按函数粒度导出，天然可摇树** |
| **与 wagmi 配合** | ❌ **不兼容** | ✅ **唯一选择** |
| **与 RainbowKit 配合** | ❌ 不兼容 | ✅ 唯一选择 |
| **Bundle 体积** | ⚠️ 实测约 108 KB（见下文实测） | ✅ 只用到的才进包 |

---

## 四、为什么本项目选 viem 而不是 ethers

**决定性原因：wagmi 只支持 viem。**

```
wagmi 2.x  →  内部完全基于 viem
RainbowKit →  内部完全基于 viem
```

前面几轮笔记已实测确认的证据：

| 证据 | 位置 |
| --- | --- |
| `getBalance` → viem 的 `eth_getBalance` | `@wagmi/core/dist/esm/query/getBalance.js` |
| `createConfig` → `transport: (parameters) => rest.transports[chainId]({...})` | `@wagmi/core/dist/esm/createConfig.js` |
| `connectors/injected` → `provider.request({ method: 'eth_chainId' })` | `@wagmi/core/dist/esm/connectors/injected.js` |
| `switchChain` → `wallet_switchEthereumChain`（EIP-3326） | `@wagmi/core/dist/esm/actions/switchChain.js` |

**如果这个项目想用 ethers，就得放弃 wagmi 和 RainbowKit**，自己重写钱包连接、链切换、签名、状态管理那一整套。

### 本项目的分层职责

| 库 | 角色 | 实际使用点 |
| --- | --- | --- |
| **viem** | 真正的底层能力提供者（编码 / 哈希 / RPC 调用） | 被 wagmi 间接调用；`ToolsPage` 直接用工具函数 |
| **wagmi** | React 化的 hooks 封装（`useBalance` / `useSignMessage`…） | `WalletPage.tsx`、`ChainSelector.tsx` |
| **RainbowKit** | 连接钱包的 UI | `WalletButton.tsx` |
| **ethers** | **只在工具箱页当对照组** | `ToolsPage.tsx:14` |

```
┌─────────────────────────────────────────────────┐
│  RainbowKit（UI 层）                             │
│    ↓                                            │
│  wagmi（React hooks 层）                         │
│    ↓                                            │
│  viem（底层能力：编码/哈希/RPC/签名）              │
└─────────────────────────────────────────────────┘
         ↕ 同一套语义，两种写法
┌─────────────────────────────────────────────────┐
│  ethers（另一套实现，同样的能力）                  │
│  —— 本项目仅在工具箱页做教学对比                   │
└─────────────────────────────────────────────────┘
```

---

## 五、viem 在本项目里的使用点分布

> 本节回答「viem 在项目里面哪里用了」。答案是**两层**：项目自己直接 import 的 3 处 + wagmi 内部间接依赖的 60 个文件。

### 第一层：直接 import（只有 3 个文件）

| 文件 | 行号 | 用了什么 | 干什么 |
| --- | --- | --- | --- |
| [`src/config/wagmi.ts`](../src/config/wagmi.ts) | 3 | `viem/chains` 的 7 个链对象 | **提供链定义** |
| [`src/config/wagmi.ts`](../src/config/wagmi.ts) | 4 | `type Chain` | `withRpc()` 的参数类型 |
| [`src/pages/WalletPage.tsx`](../src/pages/WalletPage.tsx) | 9 | `formatEther` | wei → ETH 单位换算 |
| [`src/pages/ToolsPage.tsx`](../src/pages/ToolsPage.tsx) | 2-13 | 11 个工具函数 | 工具箱页的演示 |

#### ① `wagmi.ts` —— 最核心的一处

```tsx
import { arbitrum, base, bsc, mainnet, optimism, polygon, sepolia } from 'viem/chains'
import type { Chain } from 'viem'
```

实测这 7 个链对象的内容：

```
mainnet    id=1        name=Ethereum          rpc=https://ethereum.reth.rs/rpc
arbitrum   id=42161    name=Arbitrum One      rpc=https://arb1.arbitrum.io/rpc
optimism   id=10       name=OP Mainnet        rpc=https://mainnet.optimism.io
base       id=8453     name=Base              rpc=https://mainnet.base.org
bsc        id=56       name=BNB Smart Chain   rpc=https://56.rpc.thirdweb.com
polygon    id=137      name=Polygon           rpc=https://polygon.drpc.org
sepolia    id=11155111 name=Sepolia           rpc=https://11155111.rpc.thirdweb.com
```

**每个对象带 `id`（链身份）、`name`、`rpcUrls`（默认 RPC）、`nativeCurrency`、`blockExplorers`。**

这些对象被 `withRpc()` 处理后塞进 `supportedChains`，再交给 `getDefaultConfig({ chains })`：

```tsx
export const supportedChains = [
  withRpc(mainnet), withRpc(arbitrum), withRpc(optimism),
  withRpc(base), withRpc(bsc), withRpc(polygon), sepolia,
] as const satisfies readonly [Chain, ...Chain[]]

export const wagmiConfig = getDefaultConfig({ chains: supportedChains, ... })
```

> 这就串联了笔记 011–013：**`rpcUrls` 来自 viem 的链定义 → 可被 `.env` 覆盖 → 最终成为 wagmi 的 transport 配置。**

#### ② `WalletPage.tsx` —— 只有一处

```tsx
import { formatEther } from 'viem'   // :9
```

使用点在 `:209`：

```tsx
{data ? `${Number(data.formatted).toFixed(6)} (wei: ${formatEther(data.value).slice(0, 10)}...)` : ''}
```

**把 wei 数值转成可读的 ETH 字符串**（截断前 10 位显示）。

`data.value` 是 **bigint**——viem v2 与 ethers v6 统一后的类型。

#### ③ `ToolsPage.tsx` —— 11 个工具函数

| 函数 | 用途 | 区块 |
| --- | --- | --- |
| `parseEther` / `formatEther` / `formatUnits` | wei/gwei/ether 换算 | 单位换算 |
| `encodeAbiParameters` / `parseAbi` | ABI 编码 | ABI 编码（与 ethers 对照） |
| `keccak256` / `stringToHex` | 哈希 | keccak256（与 ethers 对照） |
| `getAddress` / `isAddress` | EIP-55 Checksum | 地址工具 |

### 第二层：间接依赖（wagmi 内部）

实测 `@wagmi/core/dist/esm` 的 import 统计：

```
引用 viem 的文件数: 60 / 163      ← 37% 的文件直接依赖 viem
import 语句总数  : 65

按子路径分布:
  viem/actions          46 处
  viem/                 15 处
  viem/utils             2 处
  viem/experimental      1 处
  viem/chains            1 处
```

**本项目实际触达的链路：**

```
useBalance      →  @wagmi/core/actions/getBalance.js   →  from 'viem' + from 'viem/actions'
useSignMessage  →  @wagmi/core/actions/signMessage.js  →  from 'viem/actions'
```

`@wagmi/core/actions/getBalance.js` 的实际内容：

```js
import { formatUnits, hexToString, trim } from 'viem';
import { getBalance as viem_getBalance } from 'viem/actions';
```

**所以 `useBalance()` 底层真的在调 viem 的 `eth_getBalance` 并用 viem 的 `formatUnits` 格式化。**

### 完整链路图

```
你的代码
  WalletPage.tsx:24   useBalance({ address, chainId })
        ↓
  wagmi/hooks/useBalance.js
        ↓
  @wagmi/core/query/getBalance.js     queryKey: ['balance', filterQueryOptions(options)]
        ↓
  @wagmi/core/actions/getBalance.js
        ↓
  viem/actions → getBalance()          →  eth_getBalance (JSON-RPC)
  viem         → formatUnits()         →  格式化数值
```

签名链路同理：

```
useSignMessage → @wagmi/core/actions/signMessage.js → viem/actions → signMessage()
```

### 汇总表

| 层级 | 位置 | viem 的角色 |
| --- | --- | --- |
| **直接 · 链定义** | `wagmi.ts:3` | 提供 7 条链的 `id`/`name`/`rpcUrls` |
| **直接 · 类型** | `wagmi.ts:4` | `Chain` 类型 |
| **直接 · 单位换算** | `WalletPage.tsx:9` | `formatEther` |
| **直接 · 工具演示** | `ToolsPage.tsx:2-13` | 11 个纯函数 |
| **间接 · 读链上数据** | wagmi → viem/actions | `eth_getBalance` 等 |
| **间接 · 签名** | wagmi → viem/actions | `signMessage` |
| **间接 · transport** | `@wagmi/core/createConfig.js` | `rest.transports[chainId]({...})` |
| **间接 · 连接器** | `@wagmi/core/connectors/injected.js` | `provider.request({ method: 'eth_chainId' })` |

### 一句话总结

> **viem 在本项目有「明」和「暗」两种用法：**
>
> - **明的 3 处**：`wagmi.ts` 拿链定义（最关键，7 条链的 `id`/`rpcUrls` 都来自这里）、`WalletPage.tsx` 拿 `formatEther`、`ToolsPage.tsx` 拿 11 个工具函数做演示。
> - **暗的一层**：`wagmi/core` 有 **60/163 个文件**直接 import viem（其中 46 处用 `viem/actions`），**你写的每一个 `useBalance` / `useSignMessage` 底下都是 viem 在干活**。

### 为什么 viem 是必需的

```
viem  →  wagmi  →  RainbowKit
```

**反过来不成立。** 如果去掉 viem，wagmi 直接崩——它没有自己的 RPC 实现，**viem 就是它的引擎**。

---

## 六、在本项目中的表现（ethers 的三组对照实验）

### ethers 的唯一使用点

`src/pages/ToolsPage.tsx:14`：

```tsx
import { AbiCoder, Interface, id as ethersId } from 'ethers'
```

**全项目只有这一个 import**，只用了 3 个 API：

| ethers API | 用途 | 行号 |
| --- | --- | --- |
| `Interface` | `encodeFunctionData` 编码函数调用 | `:46-52` |
| `AbiCoder` | 底层 ABI 编解码 | `:60-66` |
| `id()` | keccak256 哈希 | `:83` |

### 三组对照实验

**① keccak256 —— 完全一致**

```
viem   : 0xb90c2c3326a586fd76c1d9ed18c4d7d97f5c3b0233519a884be061a0824cf710
ethers : 0xb90c2c3326a586fd76c1d9ed18c4d7d97f5c3b0233519a884be061a0824cf710
```

**② ABI 编码 —— 参数一致，前缀不同**

```
viem   : 0x000000000000000000000000742d35cc...
ethers : 0xa9059cbb000000000000000000000000742d35cc...
```

**差异不是 bug**：

| | viem `encodeAbiParameters` | ethers `encodeFunctionData` |
| --- | --- | --- |
| 编码对象 | **纯参数** | **完整 calldata** |
| 函数选择器 | ❌ 不含 | ✅ 含前 4 字节 `a9059cbb` |

`0xa9059cbb` = `keccak256("transfer(address,uint256)")[:4]`。

**ethers 多出的 4 字节是必需的**——合约靠它知道该调哪个函数。**这恰恰是这个对照实验的价值**：让你看到「参数编码成 calldata 还要加函数选择器」这个容易忽略的细节。

**③ AbiCoder 往返 —— 正确**

```
encoded : 0x...002a...0a48656c6c6f2057656233
decoded : 42 | Hello Web3
```

---

## 七、注意事项 / 坑

### 坑 1：ethers v5 → v6 是破坏性升级

| | v5 | v6 |
| --- | --- | --- |
| 数值类型 | `string`（`'1000000000000000000'`） | **`bigint`**（`1000000000000000000n`） |
| 链配置 | `network` | `chain` |
| `Web3Provider` | 独立包 `@ethersproject/providers` | 内置 `BrowserProvider` |

**本项目用的是 ethers 6.17.0**，实测 `parseEther('1')` 返回 `bigint`。

**从旧教程抄 v5 的代码**（对数值做字符串专属操作）在 v6 会直接崩。

### 坑 2：ethers 的体积代价

实测（独立 vite lib 模式 + esbuild minify，两个入口只差一个 ethers import）：

```
含 ethers : 108.4 KB
不含      :   0.1 KB
差值      : 108.3 KB
```

ethers 6.17.0 的 `sideEffects: false`，**tree-shake 后仍占约 108 KB**。

> 这是「教学演示」的代价。生产项目若不需要这个对照演示，**去掉 ethers 能省 108 KB**。

### 坑 3：不要在同一个项目里混用两套库做同一件事

本项目里 viem 和 ethers 都在 `ToolsPage` 出现，但**职责严格分离**：

- **ethers**：只做「教学演示」，产出字符串给人看
- **viem**：只做「真实计算」，产出参与业务的数据

**如果两边都参与同一份数据的计算，就可能出现类型 / 编码不一致的诡异 bug**（比如 viem 编码的参数 + ethers 编码的选择器拼在一起）。

### 坑 4：PowerShell 改含中文的文件会破坏编码

在做体积对照实验时，用 `Set-Content` 改 `ToolsPage.tsx` 导致 UTF-8 中文被按 ANSI 重写，TS 报了一堆 JSX 语法错误。

**正确做法**：用 Node 的 `readFileSync` / `writeFileSync`（显式 `'utf8'`）。

```js
import { readFileSync, writeFileSync } from 'node:fs'
const s = readFileSync(f, 'utf8')
writeFileSync(f, s.replace(...), 'utf8')   // ← 显式 utf8
```

---

## 八、什么时候该用哪个

### 用 ethers 的场景

| 场景 | 原因 |
| --- | --- |
| **接入已有 ethers 生态的合约 SDK** | 很多 DeFi 协议（如 Uniswap v3 SDK）只提供 ethers 版 |
| **Solidity 生成的 TypeScript 类型** | `typechain` 对 ethers 支持更成熟 |
| **团队已有 ethers 代码** | 迁移成本 > 收益 |
| **写脚本 / 后端服务** | ethers 6 的 Provider 抽象更方便 |

### 用 viem 的场景

| 场景 | 原因 |
| --- | --- |
| **React + wagmi + RainbowKit** | ✅ **wagmi / RainbowKit 强制要求** |
| **现代新项目** | TS 类型更好、可摇树、体积可控 |
| **需要精细控制 transport 层** | viem 的 `transport` 可组合（http / ws / 自定义） |

---

## 九、小结

| 问题 | 答案 |
| --- | --- |
| **作用一样吗** | ✅ **能力几乎完全重叠**（编码 / 哈希 / 单位 / RPC / 合约 / 签名） |
| **写法一样吗** | ❌ **完全不同**：ethers 面向对象（`new` + 方法），viem 函数式（纯函数 + `.read`/`.write`） |
| **本项目为什么用 viem** | **wagmi 和 RainbowKit 内部完全基于 viem**，用 ethers 就得放弃整个 React 钱包生态 |
| **ethers 在本项目干嘛** | 只在工具箱页当对照组（3 个 API、约 108 KB） |
| **最大坑** | **ethers v5 → v6 是破坏性升级**（`string` → `bigint`），老教程代码会崩 |

**一句话记忆**：
> **ethers 和 viem 是「同一件事的两种写法」——ethers 是面向对象的老将，viem 是函数式的新设计。能力上平替，但本项目必须选 viem，因为 wagmi 和 RainbowKit 只认 viem。**