# Web3 DApp Starter

一个开箱即用的 **Web3 前端工程脚手架**：内置 K 线行情图表、钱包连接、多链余额与常用链上工具演示。

技术栈：React 19 + TypeScript + Vite 6 + Tailwind CSS 4 + wagmi 2 + viem + RainbowKit 2 + lightweight-charts 5 + TanStack Query 5 + zustand + ethers 6 + @account-abstraction/contracts 0.6

> 📘 **需求文档**：项目的完整需求说明书（含「需求 → 代码」对照表），见 [`docs/需求文档.md`](./docs/需求文档.md)。建议先读它建立整体认知，再逐个功能对照代码看。
>
> 📖 **学习笔记**：本项目遇到的问题与解答都记录在 [`docs/course/`](./docs/course/)，从 [目录索引](./docs/course/README.md) 开始。

---

## 快速开始

```bash
npm install

# 可选：复制环境变量模板并填写
cp .env.example .env

npm run dev      # 开发服务器 http://localhost:5173
npm run build    # 生产构建（tsc 类型检查 + vite build）
npm run preview  # 预览生产产物
npm run typecheck
```

> Node.js 要求 >= 20.19（Vite 6 依赖）。

---

## 目录结构

```
src/
├── api/                    # 数据访问层（与 UI 解耦）
│   ├── http.ts             # 带超时/错误处理的 fetch 封装
│   ├── market.ts           # Binance REST 行情接口 + mock 兜底
│   ├── stream.ts           # Binance K 线 WebSocket 订阅
│   ├── aaAccount.ts        # ERC-4337 合约编码层（官方 ABI / initCode / CREATE2 推导）
│   └── aaBundler.ts        # 本地模拟 Bundler + Paymaster（ERC-4337 JSON-RPC）
├── components/
│   ├── chart/KlineChart.tsx    # lightweight-charts 蜡烛图 + 成交量副图
│   ├── market/                   # 交易对选择、周期切换、概览、盘口、成交明细
│   ├── token/                    # ERC-20 合约交互（概览 / 授权 / 转账 / 事件流）
│   ├── auth/SiweLoginCard.tsx    # SIWE 签名登录卡片 + 会话状态
│   ├── aa/                       # 账户抽象（流程控制台 / UserOperation 明细）
│   ├── wallet/                   # 钱包连接按钮、链切换
│   └── layout/Header.tsx         # 顶部导航
├── config/
│   ├── constants.ts        # 交易对、周期、接口地址等常量
│   ├── tokens.ts           # ERC-20 ABI + 各链代币地址表
│   ├── siwe.ts             # SIWE 域名 / URI / 链白名单 / 有效期
│   ├── aa.ts               # ERC-4337 EntryPoint / 工厂 / Paymaster / Gas / 额度
│   └── wagmi.ts            # wagmi 多链配置（EVM 6 条链）
├── hooks/
│   ├── useKlines.ts        # 历史 K 线（React Query）
│   ├── useLiveKline.ts     # 实时 K 线推送（WS + 降级）
│   ├── useMarketData.ts    # 概览 / 盘口 / 成交
│   ├── useToken.ts         # 合约读 / 写 / 事件（balanceOf·approve·transfer·Transfer）
│   ├── useSiweAuth.ts      # 签名登录状态机（challenge → 签名 → 验签 → 会话）
│   └── useAaFlow.ts        # UserOperation 六步流程编排（构造 → 赞助 → 预估 → 签名 → 提交 → 回执）
├── lib/
│   ├── format.ts           # 价格 / 数量 / 时间格式化
│   └── mock.ts             # 本地模拟行情生成器
├── pages/
│   ├── MarketPage.tsx      # 行情页（K 线 + 盘口 + 成交）
│   ├── WalletPage.tsx      # 钱包页（多链余额 / 签名 / 切链）
│   ├── TokenPage.tsx       # 代币页（ERC-20 读 / 写 / 事件）
│   ├── LoginPage.tsx       # 登录页（SIWE 签名登录）
│   ├── AaPage.tsx          # 账户抽象页（ERC-4337 UserOperation 全流程）
│   └── ToolsPage.tsx       # 工具箱（viem 与 ethers 能力演示）
├── store/
│   ├── marketStore.ts    # zustand 全局状态（交易对 / 周期，持久化）
│   └── authStore.ts      # zustand 全局状态（SIWE 会话，持久化）
└── types/
    ├── market.ts           # 行情类型定义
    ├── token.ts            # 代币 / 事件 / 交易状态类型
    ├── siwe.ts             # challenge / 会话 / 登录阶段类型
    └── aa.ts               # UserOperation / 回执 / Paymaster / 故障注入类型

docs/
├── 需求文档.md                # 项目需求说明书（需求 → 代码对照表）
└── course/                 # 学习笔记（问题 → 解答 → 原理）
    ├── README.md           #   索引 / 约定 / 模板 / 待补充主题线索
    ├── 001-react-strict-mode.md
    ├── 002-wagmi-provider.md
    ├── 003-wagmi-config-file.md
    ├── 004-get-default-config.md
    ├── 005-wagmi-vs-rainbowkit.md
    ├── 006-wagmi-rainbowkit-plain.md
    ├── 007-wagmi-state-management-analogy.md
    ├── 008-wagmi-config-items.md
    ├── 009-chains-config-role.md
    ├── 010-connect-wallet-attributes.md
    ├── 011-with-rpc-and-rpc-urls.md
    ├── 012-rpc-urls-vs-chain.md
    ├── 013-rpc-urls-usage.md
    ├── 014-connect-wallet-flow-and-multi-wallet.md
    ├── 015-kline-timeframe-switch.md
    ├── 016-ethers-vs-viem.md
    ├── 017-add-okx-binance-wallets.md
    ├── 018-walletconnect-projectid.md
    ├── 019-erc20-contract-interaction.md
    ├── 020-siwe-sign-in.md
    └── 021-erc4337-account-abstraction.md
```

---

## 核心功能

### 1. K 线图表

- 基于 **lightweight-charts v5**（TradingView 官方库），蜡烛图 + 成交量副图
- 7 档周期：1m / 5m / 15m / 30m / 1h / 4h / 1d
- 支持鼠标滚轮缩放、拖拽平移、十字光标
- 历史数据走 REST，实时更新走 WebSocket（`series.update()` 增量刷新，不重绘全量）

v5 的 API 与 v4 有 breaking change，务必使用 `chart.addSeries(CandlestickSeries, options)` 形式：

```ts
import { CandlestickSeries, createChart } from 'lightweight-charts'

const chart = createChart(container, options)
const series = chart.addSeries(CandlestickSeries, { upColor: '#26a69a' })
series.setData(data)
```

### 2. 钱包连接（wagmi + RainbowKit）

- 支持 EVM 6 条链：Ethereum / Arbitrum / Optimism / Base / BSC / Polygon + Sepolia 测试网
- 顶部可一键切换网络，钱包页可查看各链原生币余额
- 支持 `personal_sign` 消息签名测试
- 通过 `.env` 可覆盖任意链的 RPC（走自建节点）

**WalletConnect 需要 projectId**：到 [Reown Dashboard](https://dashboard.reown.com/) 免费申请（Create Project → 填项目名与网站域名 → 复制 Project ID），填入 `.env` 的 `VITE_WALLETCONNECT_PROJECT_ID`。

> projectId 是**服务端签发的凭据**，不是随便填的字符串：无效值会被 Relay 服务端直接拒绝（403）。官方强烈建议同时把域名加入 Allowlist，防止 ID 被他人盗用。

未配置时应用会自动降级为**仅注册注入式钱包**（MetaMask / Rabby / OKX / 币安 / 其他浏览器钱包），既保证可用，又避免占位 ID 触发 Reown 远程配置的 403 噪音请求。

### 3. 行情数据与降级策略

数据链路：

```
Binance REST (/api/v3/klines, /ticker/24hr, /depth, /trades)
        ↓ 失败 / 超时（3.5s）
本地 mock 生成器（确定性随机数，同 symbol 结果稳定）
```

WebSocket 同理：连不上时切到本地模拟推送，界面上以「模拟数据」标签明示当前数据来源。

要点：

- **首屏不白屏**：React Query 的 `placeholderData` 先用 mock 数据渲染，真实数据到达后自动覆盖
- **价格自洽**：同一 symbol 的 K 线、24h 概览、盘口、成交全部锚定到同一个 `anchorPrice(symbol)`，不会出现各面板价格对不上
- **超时可控**：`REQUEST_TIMEOUT`（`src/api/market.ts`）默认 3.5s，避免受限网络下长时间等待

### 4. ERC-20 合约交互（代币页）

- **读**：`balanceOf` / `allowance` / `symbol` / `decimals`，走 `eth_call`，不签名、不烧 Gas
- **写**：`approve`（含无限授权）/ `transfer`，钱包代签 → 拿到 `txHash` → 轮询回执判成败
- **事件**：`Transfer` 实时监听 + 历史区块回溯，界面区分「推送订阅 / 轮询监听」
- 内置 6 条链的稳定币地址（USDC / USDT），可用 `VITE_TOKEN_ADDRESS` 换成任意 ERC-20 合约

```ts
// 读：eth_call，不需要签名
const { data: balance } = useReadContract({
  address: token.address, abi: erc20Abi, functionName: 'balanceOf', args: [address], chainId,
})

// 写：钱包代签 → txHash → 轮询回执
const { writeContractAsync, data: hash } = useWriteContract()
const { isSuccess } = useWaitForTransactionReceipt({ hash })

// 事件：WS transport 走 eth_subscribe，http transport 退化为轮询
watchContractEvent(client, { address, abi, eventName: 'Transfer', onLogs })
```

> **链上数据不做 Mock 降级**：行情接口挂了可以降级成本地模拟，但链上读失败必须**如实报错**——伪造的余额会让人误以为链上真的有钱。

> 完整原理与踩坑见 [笔记 019](./docs/course/019-erc20-contract-interaction.md)。

### 5. SIWE 签名登录（登录页）

用 **EIP-4361（Sign-In with Ethereum）** 实现无密码登录：服务端发一条绑定域名 / URI / 链 ID / 一次性 nonce 的结构化消息，钱包用私钥签它，服务端验签通过后签发会话。

- **四步流程**：索取 challenge → `personal_sign` 签名 → 回传 message + signature → 服务端验签并签发会话
- **不消耗 Gas**：签名是 EIP-191 离线签名，不广播交易、不产生链上交易
- **防重放**：nonce 由服务端生成、一次性、5 分钟过期；域名 / URI / chainId 全程比对
- **会话管理**：24 小时有效、服务端可随时吊销、登出即销毁；切换钱包地址时提示会话归属不一致

```ts
// 1. 服务端签发挑战（nonce 落库，消息绑定域名/URI/链）
const challenge = await issueChallenge(address, chainId)

// 2. 钱包签名（EIP-191 personal_sign，私钥不出钱包）
const signature = await signMessageAsync({ message: challenge.message })

// 3. 服务端验签 + 签发会话
const session = await verifySignedMessage({ message: challenge.message, signature })
```

> **本项目的边界**：项目零后端，nonce 表与会话表用 localStorage 模拟服务端存储，校验规则与真实服务端一致。上线时需把 `issueChallenge` / `verifySignedMessage` / `getSession` 搬到服务端，并把会话 token 改用 httpOnly Cookie。

> 完整原理与踩坑见 [笔记 020](./docs/course/020-siwe-sign-in.md)。

### 6. ERC-4337 账户抽象（账户抽象页）

把「签名」和「发交易」拆成两件事：**用户只对一条 UserOperation 签名**，链下的 **Bundler** 代为打包上链，链上的 **EntryPoint** 验签并执行，**Paymaster** 可以替用户垫 Gas。

- **四个角色**：Smart Account（官方 `SimpleAccount`，替用户持币）/ EntryPoint（链上单例合约）/ Bundler（链下服务）/ Paymaster（代付 Gas）
- **六步流程**：构造 UserOperation → 向 Paymaster 申请赞助 → `eth_estimateUserOperationGas` → owner `personal_sign` 签 `userOpHash` → `eth_sendUserOperation` → 轮询 `eth_getUserOperationReceipt`
- **counterfactual 地址**：智能账户地址在**部署之前**就能算出来（CREATE2 = 工厂地址 + salt + initcode 哈希，与 owner 无关）
- **故障注入**：错签名 / 错 nonce / Paymaster 拒绝 / 重放攻击，四类校验分支可肉眼观察
- **官方产物**：直接用 `@account-abstraction/contracts` 的 `SimpleAccount` / `SimpleAccountFactory` artifacts（ABI + 字节码），保证 initCode 与地址推导对齐链上实现

```ts
// 前端一行协议代码不用手写：viem 自带 ERC-4337 actions
const client = createClient({ chain, transport }).extend(bundlerActions).extend(paymasterActions)

await client.estimateUserOperationGas({ ...op, entryPointAddress })
await client.sendUserOperation({ ...op, entryPointAddress })
await client.getUserOperationReceipt({ hash })

// userOpHash 不从 viem 根导出，要从 viem/account-abstraction 导入
import { getUserOperationHash } from 'viem/account-abstraction'
```

> **本项目的边界**：项目零后端、无本地 EVM，所以 Bundler / Paymaster 跑在浏览器里（`src/api/aaBundler.ts`）——**协议语义是真的**（字段结构、userOpHash、验签、nonce、Gas 预估按协议实现，请求格式是真实 ERC-4337 JSON-RPC），**但不上链**。配置 `VITE_BUNDLER_URL` 后 transport 换成真实 HTTP，同样的代码即可对接 Pimlico / Alchemy。

> 完整原理与踩坑见 [笔记 021](./docs/course/021-erc4337-account-abstraction.md)。

---

## 常用 Web3 库用法速查

项目已在 `src/pages/ToolsPage.tsx` 中做成可交互演示：

| 能力 | viem | ethers |
| --- | --- | --- |
| 单位换算 | `parseEther` / `formatEther` / `formatUnits` | `parseEther` / `formatEther` |
| ABI 编码 | `encodeAbiParameters` | `Interface.encodeFunctionData` |
| ABI 解码 | `decodeAbiParameters` | `AbiCoder.decode` |
| 哈希 | `keccak256(stringToHex(s))` | `id(s)` |
| 地址校验 | `isAddress` / `getAddress` | `getAddress` / `isAddress` |
| 读取合约 | `readContract` | `contract.method.read()` |

两套库并存是有意为之：新项目建议以 **viem** 为主（与 wagmi 深度集成、Tree-shaking 友好），**ethers** 用于兼容既有代码或需要其 Provider 生态的场景。

---

## 环境变量

参见 `.env.example`：

| 变量 | 说明 | 默认值 |
| --- | --- | --- |
| `VITE_APP_NAME` | 应用名 | `Web3 DApp Starter` |
| `VITE_WALLETCONNECT_PROJECT_ID` | WalletConnect Cloud Project ID | 空（降级为注入式钱包） |
| `VITE_MARKET_REST_BASE` | 行情 REST 地址 | `https://api.binance.com` |
| `VITE_MARKET_WS_BASE` | 行情 WebSocket 地址 | `wss://stream.binance.com:9443` |
| `VITE_RPC_*` | 各链自定义 RPC | 空（用 viem 公共 RPC） |
| `VITE_WS_RPC_*` | 各链 WebSocket RPC（合约事件推送订阅） | 空（退化为轮询 `eth_getLogs`） |
| `VITE_TOKEN_ADDRESS` | ERC-20 合约地址（对所有链生效） | 空（用内置各链稳定币表） |
| `VITE_TOKEN_SYMBOL` | 代币符号 | 空（用合约 `symbol()` 或内置值） |
| `VITE_TOKEN_DECIMALS` | 代币精度 | 空（用合约 `decimals()` 或内置值） |
| `VITE_SIWE_DOMAIN` | SIWE 请求方域名（验签时严格比对） | 空（取当前页面 host） |
| `VITE_SIWE_URI` | SIWE 目标 URI | 空（取 `<当前域名>/login`） |
| `VITE_SIWE_STATEMENT` | 钱包里展示的声明文案 | 内置英文文案 |
| `VITE_SIWE_CHAIN_IDS` | 允许登录的链 ID 白名单 | `1,10,56,137,8453,42161,11155111` |
| `VITE_BUNDLER_URL` | ERC-4337 Bundler JSON-RPC 地址 | 空（用浏览器内的本地模拟 Bundler） |

自建行情源时，把 `VITE_MARKET_REST_BASE` / `VITE_MARKET_WS_BASE` 指向自己的服务即可（需保持 Binance 的接口格式）。

---

## 常见问题

**K 线图空白？**
检查容器是否有高度。`KlineChart` 通过 `autoSize` 自适应，父容器需有确定高度。

**连接钱包按钮点了没反应 / 报 403？**
说明 `VITE_WALLETCONNECT_PROJECT_ID` 未配置或无效。注入式钱包不受影响；扫码连接需先申请真实 ID。

**行情显示"模拟数据"？**
说明公网行情接口不可达（网络受限、地区屏蔽、接口限流）。此时应用会自动使用本地 mock，图表与交互仍可正常演示。

**切换链后余额不更新？**
`useBalance` 以 `chainId` 作为 query key，切换链会重新请求。若自建 RPC 有限流，注意 `useBalance` 的并发请求。

**代币页显示「读取失败」？**
链上读走公共 RPC，国内网络可能不可达（与行情接口同理）。配置 `VITE_RPC_*` 自建节点即可；代币页**不会**像行情页那样降级为假数据。

**代币页事件不刷新？**
未配置 `VITE_WS_RPC_*` 时，viem 的 `watchContractEvent` 在 http transport 下是**轮询**（默认间隔数秒），不是推送。需要实时推送就配 `wss://` 节点地址。

**签名登录报「nonce 无效」？**
nonce 一次性且 5 分钟过期，重新点一次「签名登录」即可。另外如果部署后改了域名，务必同步配置 `VITE_SIWE_DOMAIN`——服务端会比对消息里的 domain，不一致会直接拒绝。

**签名登录报「签名校验失败」？**
多半是消息被改动过（多一个空格、少一个换行都会导致验签失败）。本项目的做法是服务端用**原封不动的 message** 验签，前端也不重新拼消息。若换成智能合约钱包（Safe 等）仍失败，那是 EIP-1271 支持缺失（本项目验签走 viem 的 `verifyMessage`）。

**账户抽象页提示「本地模拟 Bundler」？**
这是预期行为。项目零后端也无可用本地 EVM，所以 Bundler / Paymaster 跑在浏览器里：协议请求格式、userOpHash、验签、nonce 校验都是真的，但交易不会真的上链。想接真实 Bundler，在 `.env` 里填 `VITE_BUNDLER_URL`（Pimlico / Alchemy 等的 4337 RPC 地址）即可，代码不用改。

**账户抽象页报「nonce 校验失败：期望 N，收到 M」？**
nonce 写死了或被重复使用。真实环境里 nonce 必须查链上 `EntryPoint.getNonce(sender, key)`；本地模拟 Bundler 提供了一个扩展方法直接给答案。如果连续跑了多次，点一下「重置」——它会同时复位本地模拟 Bundler 的 nonce 与 Paymaster 额度（真实 Bundler 模式下链上状态不可复位）。

**账户抽象页报「Paymaster 余额不足」？**
本地模拟 Paymaster 的赞助额度是内存计数器（默认 6,000,000 Gas，约够 10 次演示运行），用完就会被拒。面板上会显示剩余额度和「约可再跑几次」，点「重置」可复位。

---

## 后续可扩展方向

- ~~接入合约读写：`useReadContract` / `useWriteContract` + `useWaitForTransactionReceipt`~~ ✅ 已在代币页实现
- ~~加入代币列表（ERC-20 `balanceOf` / `allowance` / `approve`）与授权额度管理~~ ✅ 已在代币页实现
- ERC-721 / ERC-1155：NFT 铸造、挂单、`ownerOf`、`setApprovalForAll`、IPFS 元数据解析
- ~~SIWE（EIP-4361）签名登录：nonce → challenge → `signMessage` → 后端验签 → 会话管理~~ ✅ 已在登录页实现
- 给 SIWE 接入真实后端：nonce / 会话表入库、token 改 httpOnly Cookie、支持 EIP-1271 智能合约钱包
- ~~ERC-4337 账户抽象：UserOperation 构造、EntryPoint、Bundler 广播、Paymaster 代付 Gas~~ ✅ 已在账户抽象页实现（本地模拟 Bundler，可一键切真实 Bundler RPC）
- DeFi 模块：报价（quote）、滑点保护、流动性质押 / 收益领取、APY 展示
- 交易记录与 Gas 策略：`useEstimateGas` / `useGasPrice` / EIP-1559 费用选择
- 接入真实后端（Binance API 需要 API Key，公开接口有频率限制）
- 多语言（RainbowKit 已内置 60+ 语言包，可通过 `locale` 属性切换）