# 学习笔记

这里是本项目的**课程笔记目录**。每解决一个不懂的问题，就在这里新增一篇笔记，记录问题背景、解答思路和最终结论。

> 建议阅读顺序：先读项目总纲 📘 [项目需求文档](../需求文档.md)（含「需求 → 代码」对照表）建立整体认知，再按下方索引顺序阅读笔记。

---

## 约定

| 项目 | 规则 |
| --- | --- |
| 目录 | `docs/course/` |
| 文件命名 | `序号-主题短横线英文名.md`，序号三位补零，主题用英文小写短横线（如 `001-react-strict-mode.md`） |
| 文件标题 | `# 序号. 中文问题标题` |
| 序号 | 全局递增，不因主题分类而重置 |
| 语言 | 正文中文；代码、API 名、报错信息保留原文 |

> 序号的作用是让"提问顺序"和"笔记顺序"一一对应，方便回溯当时的上下文。

---

## 索引

| 序号 | 问题 | 涉及文件 | 难度 |
| --- | --- | --- | --- |
| 001 | [React StrictMode 是什么，有什么作用](./001-react-strict-mode.md) | `src/main.tsx` | 基础 |
| 002 | [WagmiProvider 是什么，有什么作用](./002-wagmi-provider.md) | `src/main.tsx`、`src/config/wagmi.ts` | 基础 |
| 003 | [wagmi.ts 这个文件干了啥，都是常量吗](./003-wagmi-config-file.md) | `src/config/wagmi.ts` | 中等 |
| 004 | [getDefaultConfig 这段干了啥](./004-get-default-config.md) | `src/config/wagmi.ts` | 中等 |
| 005 | [项目里用的是 WagmiProvider，为什么说 RainbowKit](./005-wagmi-vs-rainbowkit.md) | `src/main.tsx`、`src/config/wagmi.ts` | 基础 |
| 006 | [wagmi 和 RainbowKit 分别干啥，为什么后者依赖前者](./006-wagmi-rainbowkit-plain.md) | 整体概念 | 基础 |
| 007 | [wagmi 像 Redux 吗？——「状态是现实的镜像」](./007-wagmi-state-management-analogy.md) | 整体概念 | 中等 |
| 008 | [wagmiConfig 的每个配置从哪来、干什么用](./008-wagmi-config-items.md) | `src/config/wagmi.ts` | 中等 |
| 009 | [chains 配置是干啥用的（通俗版）](./009-chains-config-role.md) | `src/config/wagmi.ts` | 基础 |
| 010 | [「连接钱包」由哪些属性决定](./010-connect-wallet-attributes.md) | `wagmi.ts`、`WalletButton.tsx`、`main.tsx` | 中等 |
| 011 | [withRpc 是干啥的，为什么加了 default 和 public](./011-with-rpc-and-rpc-urls.md) | `src/config/wagmi.ts` | 中等 |
| 012 | [rpcUrls 就是链吗？——链的身份是 chainId](./012-rpc-urls-vs-chain.md) | `src/config/wagmi.ts` | 基础 |
| 013 | [rpcUrls 什么时候会用到、干什么用](./013-rpc-urls-usage.md) | `WalletPage.tsx`、`ChainSelector.tsx` | 中等 |
| 014 | [连接钱包：用户要填什么、完整逻辑、能否同时连多个](./014-connect-wallet-flow-and-multi-wallet.md) | `WalletButton.tsx`、`WalletPage.tsx`、`wagmi.ts` | 中等 |
| 015 | [K 线周期切换（tab）执行了啥代码、分别有啥作用](./015-kline-timeframe-switch.md) | `TimeframeSelector.tsx`、`useKlines.ts`、`useLiveKline.ts`、`mock.ts` | 中等 |
| 016 | [ethers 和 viem 有什么区别、作用一样吗](./016-ethers-vs-viem.md) | `ToolsPage.tsx`、`wagmi.ts` | 中等 |
| 017 | [在钱包列表里加入 OKX（欧意）和币安（Binance）](./017-add-okx-binance-wallets.md) | `wagmi.ts` | 中等 |
| 018 | [WalletConnect 的 projectId 是随便配置的吗](./018-walletconnect-projectid.md) | `wagmi.ts`、`.env.example` | 中等 |
| 019 | [ERC-20 合约交互：读、写、事件三条链路怎么走](./019-erc20-contract-interaction.md) | `TokenPage.tsx`、`useToken.ts`、`tokens.ts` | 中等 |
| 020 | [SIWE 签名登录是怎么做的？——用一条签名换会话](./020-siwe-sign-in.md) | `LoginPage.tsx`、`siwe.ts`、`useSiweAuth.ts` | 中等 |
| 021 | [ERC-4337 账户抽象是怎么跑的？——把「签名」和「发交易」拆成两件事](./021-erc4337-account-abstraction.md) | `AaPage.tsx`、`aaBundler.ts`、`aaAccount.ts`、`useAaFlow.ts` | 较难 |
| 022 | [单体项目要不要拆 monorepo？——组件库 + CI-CD 的完整改造](./022-monorepo-ci-cd-component-library.md) | `packages/ui`、`packages/web3-core`、`.github/workflows/` | 较难 |
| 023 | [CI 挂了但本地是绿的——「未声明依赖」怎么查、怎么根治](./023-ci-undeclared-dependency-troubleshooting.md) | `packages/web3-core/tsconfig.json`、`apps/web3-dapp/package.json`、`scripts/check-deps.mjs` | 较难 |
| 024 | [怎么测试部署一个——预览环境（Vercel + GitHub Actions）完整走通](./024-preview-deploy-vercel-github-actions.md) | `vercel.json`、`.github/workflows/preview-deploy.yml` | 中等 |
| 025 | [登录报错 `WagmiProviderNotFoundError`——monorepo 双实例让 React Context 分裂了](./025-pnpm-dual-instance-react-context-split.md) | `packages/web3-core/package.json`、`vite.config.ts`、`scripts/check-deps.mjs` | 较难 |
| 026 | [推 main 就自动部署——Vercel Git 集成打通，以及「国内连不上 vercel.app」到底怎么回事](./026-vercel-git-integration-and-cn-access.md) | `vercel.json`、`.github/workflows/ci.yml`、`apps/web3-dapp/package.json` | 中等 |
| 027 | [国内可直连的静态托管怎么选——EdgeOne 401 实测与 GitHub Pages 子路径部署](./027-cn-accessible-static-hosting-and-github-pages.md) | `vite.config.ts`、`main.tsx`、`.github/workflows/deploy-github-pages.yml` | 较难 |
| 028 | [流水线进度可视化——Job Summary 验收面板、Environment 部署卡片与本地实时跟随](./028-ci-visualization-job-summary-and-deployment-card.md) | `.github/workflows/deploy-github-pages.yml`、`preview-deploy.yml` | 中等 |
| 029 | [WalletConnect projectId 怎么配——从申请到本地、CI、线上三处落地](./029-walletconnect-projectid-setup-guide.md) | `packages/web3-core/src/config/wagmi.ts`、`turbo.json`、`.github/workflows/` | 中等 |
| 030 | [一键体检两处线上部署——部署自检流水线与环境变量的「配没配对」](./030-deployment-self-check-workflow.md) | `.github/workflows/verify-deployment.yml` | 中等 |
| 031 | [流水线怎么拿到代码和各平台变量的](./031-ci-checkout-and-secret-variables.md) | `.github/workflows/` | 中等 |
| 032 | [Secrets 从哪来——三级作用域、加密存储与注入机制](./032-secrets-origin-scope-and-injection.md) | `.github/workflows/`、`gh secret` | 中等 |
| 033 | [点击移动端钱包报 `RangeError: invalid border=0`——上游依赖不兼容](./033-cuer-qr-border-rangeerror-fix.md) | `package.json`（pnpm.overrides） | 中等 |
| 034 | [中英文切换怎么加——自研 i18n + 复用 RainbowKit 的 locale](./034-i18n-self-built-bilingual-switch.md) | `packages/web3-core/src/i18n/`、`Header.tsx`、`RainbowKitLocaleProvider.tsx` | 较难 |
| 035 | [登录与交易流程图——SIWE 登录、ERC-20 交易、ERC-4337 交易的完整链路](./035-login-and-transaction-flowcharts.md) | `useSiweAuth.ts`、`siwe.ts`、`useToken.ts`、`useAaFlow.ts`、`aaBundler.ts` | 中等 |

---

## 笔记模板

新增笔记时按此结构组织：

```markdown
# 序号. 问题标题

> **一句话结论**：先给答案，再展开。

## 问题背景
- 提问位置：文件路径 + 行号
- 原始疑问：
- 涉及代码：

## 原理
（为什么是这样，底层机制是什么）

## 在本项目中的表现
（结合真实代码说明）

## 注意事项 / 坑

## 小结
```

---

## 待补充的主题线索

以下是在搭建与验证过程中出现、但尚未展开的主题，后续提问时可直接引用编号续写：

- `useEffect` 的依赖数组与执行时机（清理函数、闭包陷阱）
- React Context 与 Provider 嵌套顺序（为什么 RainbowKitProvider 必须在 WagmiProvider 内）
- **pnpm 严格隔离导致的包多实例问题（025 已详细展开）**
- **React Context 为何会因模块多份而分裂（025 已详细展开）**
- wagmi hooks 的内部实现（`useSyncExternalStore` 订阅钱包状态）
- React Query 的 `placeholderData` 与 `staleTime` 区别
- WebSocket 连接的建立、重连与降级策略
- zustand `persist` 中间件的持久化机制
- Tailwind CSS v4 的 `@theme` 与 `@layer` 指令
- Vite 的 `manualChunks` 分包与生产构建优化
- viem 与 ethers 在 ABI 编解码上的差异
- wagmi 的 `useBalance` 缓存策略与多链并发请求
- TypeScript 的 `satisfies` vs 类型注解 `: T`（003 已详细展开）
- `import.meta.env` 的构建期替换机制与 Vite 变量暴露规则
- 配置模块的组织套路（`constants.ts` 与 `wagmi.ts` 对照）
- RainbowKit 的「钱包工厂函数 → 钱包描述 → connector」三层结构
- wagmi `createConfig` 的完整参数（connectors / chains / transports / ssr / multiInjectedProviderDiscovery）
- viem / wagmi / RainbowKit 三层职责划分（005 已展开）
- RainbowKit 的 `ConnectButton` props 与 wagmi 状态的配合
- `useSyncExternalStore` 与 React 外部状态订阅
- zustand `persist` 与 wagmi 内部 `persist` 的差异
- 「受控状态」vs「自有状态」的判据（外部事实 vs UI 偏好）
- EIP-6963 多钱包发现协议（`multiInjectedProviderDiscovery`）
- wagmi `storage` 的 localStorage key（`wagmi.store`）与序列化格式
- `chainId` 是 number、`chain.id` 才是链的唯一标识
- `ChainNotConfiguredError` 的触发路径（链不在 `chains` 白名单）
- RainbowKit `ConnectButton` 的 4 个 props 与 `ResponsiveValue` 断点（768px）
- EIP-6963 发现的钱包如何合并进 `useWalletConnectors`
- RainbowKit 连接时自动切链的优先级链
- OKX / 币安等特定钱包的 connector 选择逻辑（注入式 vs WalletConnect 双模）
- viem 的 `rpcUrls` 结构：`default` 与 `public` 的历史由来（011 已展开）
- viem `fallback` transport 与多节点自动故障转移
- viem `batch` 批处理机制与 RPC 限流的关系
- `createAlchemyTransport` / `createPublicClient` / `createWalletClient` 的区别
- viem `createConfig` 的 `client` 自定义选项
- `chainId` 与 `eth_chainId` RPC 方法的对应关系
- 一个 RPC 服务多条链时（多链节点）的 chainId 区分
- viem `blockExplorers` 与 `rpcUrls` 的职责区分
- 「读链上数据」vs「让钱包操作」两类操作的分野
- EIP-3326 `wallet_switchEthereumChain` 与 `eth_chainId` 的钱包专有方法
- viem `batch.multicall` 与 Multicall3 合约（单链内聚合，跨链无效）
- React Query 的 `queryKey` 含 `chainId` → 切链自动重新请求
- wagmi `connections` Map 与 `current` 的关系，`useConnections()` 多连接用法
- `ConnectButton.Custom` 自定义连接按钮与多地址下拉
- `eth_requestAccounts` vs `wallet_requestPermissions` 的区别
- React Query `placeholderData`（函数形式）vs `keepPreviousData` 的差异
- Binance WS K 线流按周期分流（`@kline_1m` / `@kline_5m` 是不同连接）
- lightweight-charts `setData()` 全量 vs `update()` 增量、`fitContent()` 的必要性
- ethers（面向对象）vs viem（函数式 + 分层）的设计差异，wagmi/RainbowKit 为何只认 viem
- ethers v5 → v6 破坏性升级：`string` → `bigint` 数值类型
- viem `.read` / `.write` 命名空间如何在类型层面区分读写
- RainbowKit `wallets` 默认列表只有 5 个（safe/rainbow/base3/metaMask/walletConnect），不含 OKX/币安
- OKX / 币安 是「注入优先、WalletConnect 兜底」的双模钱包（`hasInjectedProvider` → `shouldUseWalletConnect`）
- `WalletList.wallets` 存的是工厂**函数**而非调用结果，注入检测延后到运行时
- WalletConnect projectId 是服务端签发凭据，参与 CACAO 签名校验，无效值返回 403
- Reown Dashboard（`dashboard.reown.com`）已取代旧的 `cloud.walletconnect.com`
- `hasRealProjectId` 只判空不判格式，填错字符串比不填更糟
- ERC-20 的 `approve` / `allowance` / `transferFrom` 三件套关系，以及「无限授权」的安全权衡
- `eth_call` vs `eth_sendTransaction`：`revert` 在两种调用下的报错方式差异
- viem `watchContractEvent` 在 http transport 下退化为轮询（源码 `shouldPoll()` 实测）
- `eth_subscribe`（推送）与 `eth_getLogs`（回溯）为什么必须配合使用
- wagmi `useWaitForTransactionReceipt` 的轮询机制与 `pollingInterval`
- 链上数量用 `bigint` 的原因，以及 `formatUnits` / `parseUnits` 的精度边界
- 多链同地址不同合约：所有链上读都必须带 `chainId`
- 交易 nonce 与并发写操作：连续发两笔交易时的排队与替换
- ERC-4337 账户抽象：UserOperation / EntryPoint / Bundler / Paymaster 的职责划分
- SIWE（EIP-4361）四步流程与 nonce / domain / uri / chainId 各自的安全职责
- EIP-191 `personal_sign` 的消息前缀，与 EIP-712 `eth_signTypedData` 的区别
- `siwe` 库的 ABNF 解析约束：nonce 只能字母数字、地址必须 EIP-55 checksum
- EIP-1271：智能合约钱包（Safe）的签名验签方式，viem `verifyMessage` 不支持
- 「连接钱包」与「签名登录」的信任边界差异
- 会话 token 存 localStorage 的 XSS 风险 vs httpOnly Cookie
- wagmi `useSignMessage` 的 `signMessageAsync` 与拒签错误（UserRejectedRequestError）
- viem `getAddress` 的 EIP-55 checksum 规范化作用
- ERC-4337 的 `paymasterAndData` 为什么不是 `abi.encode(address, bytes)`（021 已展开）
- ERC-4337 counterfactual 地址的 CREATE2 推导，与 owner 无关的原因
- ERC-4337 UserOperation 11 个字段与 v0.6 / v0.7 的格式差异（`initCode` 拆成 `factory` + `factoryData`）
- `EntryPoint.getNonce` 与账户级 nonce（192 位 key）的语义
- Bundler 的「攒批打包」策略与 `handleOps` 的多操作原子性
- Paymaster 的 `deposit` / `addStake` / `unlockStake` 资金模型
- ERC-4337 v0.7 的 `UserOperationV07` 与 EntryPoint 0.7 的差别
- viem `bundlerActions` / `paymasterActions` 的方法清单与参数形状
- `toSmartAccount`（viem）封装与本项目手写编码层的取舍
- 智能账户钱包（Safe）与 ERC-4337 账户的关系
- pnpm workspace 与 `workspace:*` 协议的软链机制
- Turborepo 2.x 的 `tasks` 字段（不是旧版 `pipeline`）与包级覆盖语法 `@web3/core#build`
- pnpm 10 的 `onlyBuiltDependencies` 与 postinstall 拦截
- 源码直引 vs 预构建：`import.meta.env` 构建期替换对包形态的约束
- 库内部禁用 `paths` 别名的原因（TS 用编译单元所属 tsconfig 解析）
- Tailwind v4 的 `@source` 跨包扫描与 `@theme` 令牌继承
- ESLint 9 flat config 的数组叠加模型与 `tseslint.config()` 辅助函数
- Vitest 2 vs 3 的 `Assertion` 类型来源差异（`vitest` vs `@vitest/expect`）
- jest-dom 6.x vs 7.x 的类型增强目标差异
- GitHub Actions 的 `concurrency` 取消机制与 `pnpm/action-setup` 的 `packageManager` 读取
- `--frozen-lockfile` 在 CI 中的意义
- Vercel 预览部署三步（pull / build / deploy --prebuilt）与 monorepo 下 `vercel.json` 的位置
- 组件库 `sideEffects: ["*.css"]` 声明的作用（避免 CSS 被 tree-shake 掉）
- `Object.assign` 组合式导出与子组件各自的 props 类型保留
- TypeScript 裸模块 import 的「向上查找 node_modules」解析机制
- pnpm 严格隔离 vs npm 扁平提升：为什么本地能过、CI 必挂
- TS2688（类型引用找不到）vs TS2307（模块找不到）的区别
- `tsc --traceResolution` 看模块到底解析到了哪个路径
- GitHub 公开仓库的 check-run annotations 匿名读取（拿 CI 报错不必是 admin）
- `pnpm --filter <pkg> add <dep>` 与 lockfile 同步
- GitHub Actions 各 action 版本的 node runtime（用 `action.yml` 的 `using:` 判断）
- SPA fallback 与 Vercel `rewrites` 的生效时机（文件系统检查之后）
- Vercel `api.vercel.com` 不通时，改走 GitHub Actions 部署
- 预览部署的三个凭证：`VERCEL_TOKEN` / `VERCEL_ORG_ID` / `VERCEL_PROJECT_ID`
- **Vercel GitHub App 的「授权」与「连仓库」是两件事（026 已展开）**
- **国内网络访问 `*.vercel.app` 被干扰的三种手段：DNS 污染 / SNI 阻断 / IP 段限速（026 已展开）**
- **Vercel 域名规律 `<project>-<team-slug>.vercel.app`，项目名被占用时会分配带后缀的真域名（026 已展开）**
- **`vercel.json` 与 Dashboard 构建配置的优先级关系（Dashboard 会覆盖）（026 已展开）**
- **Vercel `deployment_status` 开关关着时，commit status 仍会有 Vercel context（026 已展开）**
- **`qwer` 临时仓库的来历（vercel.com/new 导入快照）与清理，以及 `delete_repo` scope 不在 `repo` 里（026 已展开）**
- **部署自检流水线：境外 runner 体检线上产物 + Vercel 环境变量 target（030 已展开）**
- **Vercel API v9 的项目路径是单段 + `?teamId=`，两段会 404（030 已展开）**
- **Job Summary 里的内容不在日志里，判定值要双写 stdout（030 已展开）**
- **境内访问境外静态站的免备案方案：自定义域名 / EdgeOne Pages / 国内 CDN 的取舍（027 已展开）**
- **EdgeOne Pages 自带域名在境内返回 401 的官方口径（027 已展开）**
- **GitHub Pages 挂仓库子路径时，`base` 与 `basename` 必须同步改（027 已展开）**
- **GitHub Pages 无重写规则，用 `404.html` 兼顶 SPA 深链（027 已展开）**
- **GitHub Actions 的 `GITHUB_TOKEN` 不会自动注入 `run:` 步骤（027 已展开）**
- **GitHub Pages 要求源分支（`gh-pages`）先于站点存在（027 已展开）**
- **EdgeOne CLI 的真实包名与命令树：`edgeone`（非 `edgeone-cli`）、`makers deploy`**
- **`edgeone login --site china --local` 把凭据写进工作区，需进 `.gitignore`**
- **GitHub Actions 的可观测层次：时间轴 / Job Summary / Environment 卡片 / check / 徽章 / `gh` CLI（028 已展开）**
- **`$GITHUB_STEP_SUMMARY` 写 Markdown 表格的转义坑（`|` 与 `\n`）（028 已展开）**
- **step 级 `if` 里不能用 `secrets` context，否则整个 workflow 文件校验失败（028 已展开）**
- **run 名字变成文件路径 = workflow 文件没解析成功（028 已展开）**
- **environment 的 `deployment_branch_policy` 与「Branch not allowed to deploy」排查（028 已展开）**
- **`PATCH /environments/{env}` 与 `POST /environments/{env}/deployment-branch-policies` 的权限差异（028 已展开）**
- **WalletConnect projectId 的三处注入：本地 `.env.local` / GitHub Secret / Vercel 环境变量（029 已展开）**
- **turbo 2.11 的 env inference：源码静态扫描会自动放行 `import.meta.env.X`（029 已展开）**
- **`turbo.json` 的 `tasks.build.env` 同时决定变量透传与缓存哈希（029 已展开）**
- **Vite 的 envDir = 跑 vite 的包目录，monorepo 里 `.env` 必须放 app 包下（029 已展开）**
- **`actions/checkout` 拉的是 PR 的 merge commit，不是 PR 分支自己的 commit（031 已展开）**
- **变量进到前端产物要穿四道闸门：Secret → workflow env → turbo 白名单 → Vite 构建期替换（031 已展开）**
- **Secret 不会自动变成环境变量，必须在 `env:` 里显式映射（031 已展开）**
- **Vercel 生产站是唯一不由 Actions 构建的部署目标，变量来自 Vercel Dashboard（031 已展开）**
- **`GITHUB_TOKEN` 的权限由 workflow 顶部的 `permissions:` 字段限定（031 已展开）**
- **`persist-credentials` 写入的凭据只对 origin 有效，push 到别的 remote 要在 URL 里带 token（031 已展开）**
- **`uses: actions/checkout@v5` 是对外部仓库的引用，运行时才下载到 `_actions/`（031 已展开）**
- **`uses:` 的三种写法：外部仓库 action / Docker 镜像 / 本地 action（031 已展开）**
- **secrets 三个来源：人工配置 / GitHub 自动注入 / 第三方平台签发（032 已展开）**
- **secrets 加密存储的硬性后果：能写不能读，无法用 secret A 去自动配置平台 B（032 已展开）**
- **secrets 三级作用域：Repository / Organization / Environment，同名 Environment 优先（032 已展开）**
- **workflow 顶层 `env:` 拿不到 secrets，只能在 job / step 级用（032 已展开）**
- **ID 类值（如 VERCEL_PROJECT_ID）更适合用 `vars` 而不是 `secrets`（032 已展开）**
- **secret 没有重命名操作，改名 = 删旧建新，删之前先 grep 全仓（032 已展开）**
- **`qr@0.7.2` 依据 ISO/IEC 18004 要求 `border >= 1`，否则抛 `RangeError`（033 已展开）**
- **上游用精确版本号锁死传递依赖时，`pnpm update` 不生效，要用 `pnpm.overrides`（033 已展开）**
- **React 渲染期抛异常 = 静默失败，页面上无提示但功能不工作（033 已展开）**
- **pnpm 不清理孤儿目录，判断单例包是否分裂要看 realpath 而非目录个数（033 已展开）**
- **自研 i18n 的三层结构：中文蓝本 `as const` → `Localized<T>` 推导英文 → `Leaves<T>` 摊平成点分 key（034 已展开）**
- **模块级 `t()` 与 `useI18n()` 的双通道：前者不订阅 locale，后者订阅并触发重渲染（034 已展开）**
- **RainbowKit 的 `locale` prop 运行时改动即生效（`I18nProvider` 内部 `useEffect` + `setLocale`）（034 已展开）**
- **RainbowKit 钱包分组标题 `rkDetails.groupName` 的运行时改写，与「不重建 wagmi config」的理由（034 已展开）**
- **zustand `persist` 在 storage 缺失时的降级行为，与自建内存 storage 的必要性（034 已展开）**
- **三类流程骨架的分野：签明文消息（SIWE）/ 签交易（ERC-20）/ 签 userOpHash（ERC-4337）（035 已展开）**
- **服务端验签的校验顺序：便宜的字符串比较在前，密码学验签在后（035 已展开）**
- **链上写操作的三段式骨架：请求签名 → 拿到凭证 → 等回执判成败（035 已展开）**
- **ERC-4337 的签名对象是 userOpHash，所以估 Gas 必须排在签名前（035 已展开）**