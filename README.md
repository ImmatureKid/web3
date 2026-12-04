# Web3 DApp Starter

[![CI](https://github.com/ImmatureKid/web3/actions/workflows/ci.yml/badge.svg)](https://github.com/ImmatureKid/web3/actions/workflows/ci.yml)
[![Pages Deploy](https://github.com/ImmatureKid/web3/actions/workflows/deploy-github-pages.yml/badge.svg)](https://github.com/ImmatureKid/web3/actions/workflows/deploy-github-pages.yml)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white)](https://vite.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![wagmi](https://img.shields.io/badge/wagmi-2-CC6EF5?logo=ethereum&logoColor=white)](https://wagmi.sh/)
[![RainbowKit](https://img.shields.io/badge/RainbowKit-2-E4405F?logo=rainbowkit&logoColor=white)](https://www.rainbowkit.com/)
[![Vercel](https://img.shields.io/badge/deploy-Vercel-000?logo=vercel&logoColor=white)](https://qwer-qwer-9def.vercel.app)
[![GitHub Pages](https://img.shields.io/badge/online-GitHub%20Pages-159957?logo=github&logoColor=white)](https://immaturekid.github.io/web3/)
[![License: MIT](https://img.shields.io/badge/license-MIT-yellow.svg)](./LICENSE)

> 🔗 **在线体验**：<https://immaturekid.github.io/web3/> —— **国内网络直连，不用翻墙**
>
> 🔗 **Vercel 镜像**：<https://qwer-qwer-9def.vercel.app> —— 同一份代码，走 GitHub 集成自动发布

一个开箱即用的 **Web3 前端工程脚手架**：内置 K 线行情图表、钱包连接、多链余额与常用链上工具演示。

技术栈：React 19 + TypeScript + Vite 6 + Tailwind CSS 4 + wagmi 2 + viem + RainbowKit 2 + lightweight-charts 5 + TanStack Query 5 + zustand + ethers 6 + @account-abstraction/contracts 0.6

工程形态：**pnpm workspace + Turborepo monorepo**（应用包 + 组件库 + 逻辑层 + 共享 tsconfig），配 **ESLint 9**、**Vitest**、**GitHub Actions CI** 与 **Vercel 预览部署**。

> 📘 **需求文档**：项目的完整需求说明书（含「需求 → 代码」对照表），见 [`docs/需求文档.md`](./docs/需求文档.md)。建议先读它建立整体认知，再逐个功能对照代码看。
>
> 📖 **学习笔记**：本项目遇到的问题与解答都记录在 [`docs/course/`](./docs/course/)，从 [目录索引](./docs/course/README.md) 开始。

---

## 界面预览

### 行情：K 线 + 盘口 + 逐笔成交

lightweight-charts 绘制，1 分钟到 1 天多周期切换；数据源优先 Binance 实时接口，
失败自动降级到本地 Mock 兜底（截图中右下角标注了当前数据源）。

![行情页](./docs/images/market.png)

### 钱包：多链余额与自定义 RPC

wagmi 2 + RainbowKit 2，支持 4 种注入式钱包与 WalletConnect 扫码登录；
每个链的 RPC URL 可单独覆盖，不填则走公共节点。

![钱包页](./docs/images/wallet.png)

### 代币：ERC-20 读 / 写 / 事件三条链路

`balanceOf` / `allowance` / `approve` / `transfer` 走 viem，
`Transfer` 事件用 `watchContractEvent` 订阅（HTTP transport 下自动退化为轮询）。

![代币页](./docs/images/token.png)

### 账户抽象：ERC-4337 UserOperation 全流程

把「签名」和「发交易」拆成两件事：用户只对 `userOpHash` 签名（不花 Gas），
由 Bundler 代付并打包提交。页面内置本地模拟 Bundler，可跑完整六步流程。

![账户抽象页](./docs/images/aa.png)

### 工具箱：viem 与 ethers 同操作对照

同一笔调用分别用 viem 和 ethers 实现，直观对比两套 API 的风格差异。

![工具箱页](./docs/images/tools.png)

---

## 快速开始

```bash
# 需要 pnpm 10（根 package.json 的 packageManager 字段已锁定版本）
pnpm install

# 可选：复制环境变量模板并填写
cp apps/web3-dapp/.env.example apps/web3-dapp/.env

pnpm dev          # 开发服务器 http://localhost:5173（turbo 会启动所有包）
pnpm build        # 生产构建（turbo 编排：先构建 ui，再构建 app）
pnpm preview      # 预览生产产物
pnpm typecheck    # 全仓类型检查
pnpm lint         # ESLint 9
pnpm test         # Vitest 单元测试
pnpm verify       # check:deps + typecheck + lint + test + build 五道闸门
```

> Node.js 要求 >= 20.19（Vite 6 依赖），见 `.nvmrc`。
>
> 环境变量现在放在 **`apps/web3-dapp/.env`**（monorepo 下应用包有自己的工作目录）。

### 线上地址

| 环境 | 地址 | 触发方式 |
| --- | --- | --- |
| **国内直连（推荐）** | `https://immaturekid.github.io/web3/` | 推 `main` → `deploy-github-pages.yml` → 构建后推 `gh-pages` 分支 → GitHub Pages 自动发布 |
| 预览 | `https://qwer-5253bi3sq-qwer-9def.vercel.app`（每次部署都会变，最新地址看 Actions 日志） | 推非 `main` 分支 / 开 PR / 手动 dispatch → `preview-deploy.yml` 生成 |
| 生产（Vercel） | `https://qwer-qwer-9def.vercel.app` | 推 `main` → Vercel GitHub 集成自动部署（已装 Vercel GitHub App，已授权 `ImmatureKid/web3`） |
| 境外（EdgeOne） | `https://web3-dapp-ma5352g7.edgeone.dev` | 手动 dispatch → `deploy-edgeone.yml`（**境内返回 401**，见下方说明） |

> ⚠️ **平台能不能用，不看「免费不免费」，看目标网络能不能连。**
> 本机实测（国内网络、不走代理）：
>
> | 平台自带域名 | 结果 |
> | --- | --- |
> | `github.io`（GitHub Pages） | **200 ✅** 0.5~2.3s |
> | `netlify.app`（Netlify） | **200 ✅** 2.6s |
> | `vercel.app`（Vercel） | 000 ❌ 20s 超时（DNS 污染 / SNI 阻断） |
> | `edgeone.dev`（EdgeOne Pages） | 401 ❌ 官方合规拦截，**非中国大陆网络才可访问** |
>
> 所以「让国内读者能打开」的答案是 **GitHub Pages**。
> EdgeOne 部署本身是成功的（境外访问 200），但官方错误码文档写明
> 「中国大陆网络环境将返回 401」，除非绑定**已备案**的自定义域名。
> 详见 [笔记 027](./docs/course/027-cn-accessible-static-hosting-and-github-pages.md)。

> ⚠️ **别想当然地认为生产域名就是 `<项目名>.vercel.app`**：Vercel 的项目名全局唯一，
> `qwer` 这种常见名字很可能已被占用，Vercel 会自动分配带后缀的真实域名
> （形如 `qwer-<hash>-qwer-<hash>.vercel.app`）。**以后台 Domains 页列出的为准**，
> 否则会出现「部署成功但访问 404 NOT_FOUND」。
>
> 如果访问时跳转到 `vercel.com/sso-api`，是 Vercel 的 **Deployment Protection** 开着，
> 去项目 Settings → Deployment Protection 关掉即可（已关闭）。
>
> 预览部署的三个 Secret（`VERCEL_TOKEN` / `VERCEL_ORG_ID` / `VERCEL_PROJECT_ID`）已配置，
> 完整步骤见 [笔记 024](./docs/course/024-preview-deploy-vercel-github-actions.md)。
>
> **线上已验收**：4 条路由全 200 且返回 `index.html`（SPA 回退生效），
> 5 个静态资源 Content-Type 正确（`rewrites` 不误伤 `/assets/*`）。

---

## 目录结构

```
web3/
├── apps/
│   └── web3-dapp/              ★ 应用包 @web3/dapp
│       ├── src/
│       │   ├── components/          # chart / market / token / auth / aa / wallet / layout / providers
│       │   ├── pages/               # MarketPage / WalletPage / TokenPage / LoginPage / AaPage / ToolsPage
│       │   ├── test/setup.ts        # Vitest 全局初始化
│       │   ├── __tests__/           # 跨包集成测试
│       │   ├── App.tsx  main.tsx  index.css
│       ├── package.json  tsconfig.json  vite.config.ts  vitest.config.ts
│       └── index.html  .env.example
│
├── packages/
│   ├── ui/                     ★ 组件库 @web3/ui（预构建，有 dist + d.ts）
│   │   ├── src/
│   │   │   ├── Panel.tsx  Button.tsx  Chip.tsx  Field.tsx  Label.tsx  Skeleton.tsx  Tnum.tsx
│   │   │   ├── styles.css         # Tailwind v4 @theme 令牌 + @layer components 语义类
│   │   │   ├── utils.ts           # cx() className 合并器
│   │   │   ├── index.ts           # 统一出口
│   │   │   └── __tests__/         # 组件契约测试
│   │   ├── package.json  tsconfig.json  tsconfig.build.json
│   │   └── vite.config.ts  vitest.config.ts
│   │
│   ├── web3-core/              ★ 逻辑层 @web3/core（源码直引，HMR 穿透）
│   │   ├── src/
│   │   │   ├── api/               # http / market / stream / siwe / aaAccount / aaBundler
│   │   │   ├── config/            # constants / tokens / siwe / aa / wagmi
│   │   │   ├── hooks/             # useKlines / useLiveKline / useMarketData / useToken / useSiweAuth / useAaFlow
│   │   │   ├── i18n/              # 自研 i18n：types / zh / en / index（翻译字典 + store）
│   │   │   ├── lib/               # format / mock
│   │   │   ├── store/             # marketStore / authStore
│   │   │   ├── types/             # market / token / siwe / aa
│   │   │   ├── index.ts           # 命名空间导出
│   │   │   └── __tests__/         # 纯函数与 mock 一致性测试
│   │   ├── package.json  tsconfig.json  vitest.config.ts
│   │   └── vite-env.d.ts
│   │
│   └── tsconfig/               ★ 共享 tsconfig 配置 @web3/tsconfig
│       ├── base.json              # 通用严格配置
│       ├── react-library.json     # 继承 base + jsx: react-jsx
│       └── package.json
│
├── .github/workflows/
│   ├── ci.yml                    # check:deps + typecheck + lint + test + build
│   ├── preview-deploy.yml        # Vercel 预览部署（PR / 非 main 分支）
│   ├── deploy-github-pages.yml   # GitHub Pages 部署（国内可直连的固定地址）
│   ├── verify-deployment.yml     # 部署自检（手动）：体检两处线上产物 + Vercel 环境变量
│   └── deploy-edgeone.yml        # EdgeOne Pages 部署（手动触发；境内 401）
│
├── docs/
│   ├── 需求文档.md                # 项目需求说明书（需求 → 代码对照表）
│   └── course/                 # 学习笔记（问题 → 解答 → 原理）
│       ├── README.md           #   索引 / 约定 / 模板 / 待补充主题线索
│       └── 001-react-strict-mode.md … 035-login-and-transaction-flowcharts.md
│
├── scripts/
│   └── check-deps.mjs           # 依赖声明自检 + 单例包未分裂（防「本地绿、CI 红」）
│
├── pnpm-workspace.yaml        # workspace 包声明 + onlyBuiltDependencies
├── turbo.json                 # 任务图（build / typecheck / test / lint / dev）
├── eslint.config.js           # ESLint 9 flat config
├── vercel.json                # Vercel 构建配置（monorepo 下放根目录，含 SPA fallback）
└── package.json               # 根：private + packageManager + 统一脚本
```

### Monorepo 分层规则

```
apps/web3-dapp  →  packages/ui      （渲染层：页面与组件）
                →  packages/web3-core （逻辑层：api / hooks / store / config / types）
```

- `@web3/ui` 与 `@web3/core` **互不依赖**，避免循环引用
- `@web3/core` **不引用 `@web3/ui`**（逻辑层不该知道样式）
- 库内部一律用**相对路径**（TS 编译某文件用的是当前编译单元的 tsconfig，别名必然失效）
- 两个包的形态不同：`@web3/core` **源码直引**（保住 `import.meta.env` 语义 + HMR 穿透），`@web3/ui` **预构建**（真实组件库形态）

> 完整原理与踩坑见 [笔记 022](./docs/course/022-monorepo-ci-cd-component-library.md)。

---

## 组件库（@web3/ui）

应用里不再写 `<div className="panel">`，而是用组件：

| 组件 | 职责 | 关键 prop |
| --- | --- | --- |
| `Panel` | 带标题栏的容器 | `as`（div/section/header/article/aside）、`title`、`actions` |
| `Button` | 按钮 | `variant`（default/primary）、`size`（sm/md） |
| `Chip` | 状态徽标 | `tone`（default/live/mock） |
| `Field` / `Textarea` / `Select` | 表单控件 | `numeric`（追加等宽数字） |
| `Label` | 表单标签 | `as`（label/div/span） |
| `Skeleton` | 骨架屏 | `height` |
| `Tnum` | 等宽数字（行情逐位对齐） | `as`（span/div/dd/dt/code/p/pre） |

```tsx
import { Button, Chip, Panel, Tnum } from '@web3/ui'

<Panel as="section" className="p-4">
  <Panel.Header as="header">
    <span>行情概览</span>
    <Chip tone="live">实时推送</Chip>
  </Panel.Header>
  <Tnum className="text-app-up">+1,234.50</Tnum>
</Panel>
```

样式不走组件内置，而是由宿主单独引入：

```css
/* apps/web3-dapp/src/index.css */
@import '@web3/ui/styles.css';
@source './';
@source '../../../packages/ui/src';   /* Tailwind v4 跨包扫描必须显式登记 */
```

---

## 工程化与 CI

| 能力 | 实现 | 命令 |
| --- | --- | --- |
| 任务编排 + 缓存 | Turborepo 2.x（`tasks` + `dependsOn: ["^build"]`） | `pnpm build` |
| 依赖声明自检 | `scripts/check-deps.mjs`（防止本地绿、CI 红）+ 单例包未分裂检查 | `pnpm check:deps` |
| 代码规范 | ESLint 9 flat config + typescript-eslint + react-hooks | `pnpm lint` |
| 单元测试 | Vitest 3（core 用 node 环境，ui/app 用 jsdom） | `pnpm test` |
| 类型检查 | 每个包独立 `tsc --noEmit`，turbo 编排 | `pnpm typecheck` |
| 持续集成 | GitHub Actions（`ci.yml`） | push / PR 自动触发 |
| 生产部署 | Vercel（GitHub 集成 + 仓库根 `vercel.json`） | 推 `main` 自动部署 |
| 预览部署 | GitHub Actions + Vercel（`preview-deploy.yml`） | PR / 非 main 分支自动触发 |
| 国内直连部署 | GitHub Actions + GitHub Pages（`deploy-github-pages.yml`：子路径 base + `404.html` 回退） | 推 `main` 自动发布 |
| 流水线可视化 | Job Summary 验收面板 + Environment 部署卡片 + README 徽章 | run 页面底部 Summary |
| 部署自检 | `verify-deployment.yml`：体检两处线上产物含不含 projectId + Vercel 环境变量配了哪些环境 | Actions → Verify Deployment → Run workflow |

CI 流水线固定五道闸门：`check:deps → typecheck → lint → test → build`，依赖安装一律 `--frozen-lockfile`，保证 CI 通过的依赖树 = lockfile 锁定的依赖树。

> **为什么多一道 `check:deps`？** 包内 `import` 了什么，就必须在自己的 `package.json` 里声明什么。
> 否则本地会靠根 `node_modules` 的偶然提升侥幸编译通过，CI 干净环境（pnpm 严格隔离）必挂。
> 详见 [笔记 023](docs/course/023-ci-undeclared-dependency-troubleshooting.md)。

> **它还检查「单例包未分裂」。** pnpm 严格隔离下，同一个包可能被装成**多个物理目录**
> （版本号一模一样也是两个模块实例）。对靠 React Context 传状态的包（wagmi、react-query）
> 这会让 Provider 与 hook 读的不是同一个 Context，登录时报
> `WagmiProviderNotFoundError`。该检查会对比各包 `node_modules` 的真实路径，提前拦下。
> 详见 [笔记 025](docs/course/025-pnpm-dual-instance-react-context-split.md)。

预览部署需要在仓库 Settings → Secrets 配三个变量：`VERCEL_TOKEN`、`VERCEL_ORG_ID`、`VERCEL_PROJECT_ID`。
若要开启 WalletConnect 扫码连接，再加一个 `VITE_WALLETCONNECT_PROJECT_ID`（见上方「配 WalletConnect」）。

**测试部署的最短路径**：推一个非 `main` 分支 → Actions 跑 `Preview Deploy` → 日志里拿 `*.vercel.app` 地址。
完整步骤见 [笔记 024](docs/course/024-preview-deploy-vercel-github-actions.md)。

### 流水线进度在哪看

| 想看什么 | 去哪看 |
| --- | --- |
| 正在跑的第几步、实时日志 | Actions → 对应 run 页面左侧步骤时间轴 |
| 部署完的结论 | run 页面底部 **Summary 面板**：线上地址 + 逐条路由的 HTTP 码与内容校验表 |
| 线上地址（不用翻日志） | 仓库首页 / commit 页的 **「Deployed to github-pages」卡片** |
| PR 评审 | PR 页的红绿勾 + 自动回写的「🚀 预览环境已就绪」评论 |
| 两处线上部署到底带没带上某个配置 | Actions → **Verify Deployment** → Run workflow，底部 Summary 给出体检表 |
| 总体状态 | README 顶部的 `CI` / `Pages Deploy` 徽章 |
| 本地实时跟随 | `gh run watch <run-id> --interval 10` |

> 深层路由的 HTTP 状态码是 404 属于正常现象（GitHub Pages 无重写规则，用 `404.html` 兼顶 SPA 深链），
> 验收要看**内容**（`id="root"` 在不在）而不是状态码。
> 详见 [笔记 028](docs/course/028-ci-visualization-job-summary-and-deployment-card.md)。

### 变量是怎么进到产物里的

CI 里配了 Secret，**不等于**构建脚本能读到 —— 中间要穿过四道闸门，缺一道就静默失效：

```
Secret  →  workflow 的 env:  →  turbo.json 的 tasks.build.env  →  Vite 构建期替换 import.meta.env
```

| 平台 | 代码从哪来 | 构建在哪跑 | 变量从哪来 |
| --- | --- | --- | --- |
| GitHub Pages | Actions checkout | Actions runner | 仓库 Secret |
| Vercel 预览 | Actions checkout | Actions runner（`vercel build`） | 仓库 Secret |
| **Vercel 生产** | **Vercel Git 集成自己拉** | **Vercel 的构建服务器** | **Vercel Dashboard 环境变量** |
| EdgeOne | Actions checkout | Actions runner | 仓库 Secret |

> ⚠️ Vercel 生产站是**唯一不由 Actions 构建**的部署目标，
> 所以 GitHub Secret 里的 `VITE_WALLETCONNECT_PROJECT_ID` **不会**自动出现在那里 —— 必须手动去 Dashboard 配。
> 这正是「projectId 三处注入」的由来。
> 完整原理与 8 个坑见 [笔记 031](docs/course/031-ci-checkout-and-secret-variables.md)。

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
- **超时可控**：`REQUEST_TIMEOUT`（`packages/web3-core/src/api/market.ts`）默认 3.5s，避免受限网络下长时间等待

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

> **本项目的边界**：项目零后端、无本地 EVM，所以 Bundler / Paymaster 跑在浏览器里（`packages/web3-core/src/api/aaBundler.ts`）——**协议语义是真的**（字段结构、userOpHash、验签、nonce、Gas 预估按协议实现，请求格式是真实 ERC-4337 JSON-RPC），**但不上链**。配置 `VITE_BUNDLER_URL` 后 transport 换成真实 HTTP，同样的代码即可对接 Pimlico / Alchemy。

> 完整原理与踩坑见 [笔记 021](./docs/course/021-erc4337-account-abstraction.md)。

### 7. 中英文切换（自研 i18n）

顶部右上角一个按钮即可在中文 / English 之间切换，**不引第三方 i18n 框架**（零新依赖）。

- **三层结构**：`packages/web3-core/src/i18n/` —— `zh.ts`（中文蓝本，`as const`）→ `en.ts`（类型 `Localized<typeof zh>`）→ `index.ts`（查表 / 插值 / zustand store / `useI18n`）
- **编译期保证两边同步**：中文少一个 key、英文多一个 key，`tsc` 直接报错，漏翻漏不到线上
- **双通道**：组件用 `useI18n()`（订阅语言，变化即重渲染）；逻辑层用模块级 `t()`（api / hooks 抛错时翻译错误消息）
- **覆盖范围**：23 个组件 / 页面 + 7 个 api / hooks 的错误消息 + 配置常量里的展示文案（如 K 线周期标签）
- **持久化**：zustand `persist` → `localStorage`，刷新页面保持语言；Node 环境自动降级到内存实现
- **RainbowKit 同步切换**：弹窗文案走 `RainbowKitProvider` 的 `locale` prop（运行时改 prop 即生效），钱包分组标题运行时改写 `rkDetails.groupName`，**不重建 wagmi config**（否则会中断进行中的签名 / 交易）

```ts
const { t, locale, toggleLocale } = useI18n()

// 按钮上显示的是「切过去」的语言
<button type="button" onClick={toggleLocale}>
  {locale === 'zh' ? t('header.languageEn') : t('header.languageZh')}
</button>
```

> 完整原理与 10 个坑见 [笔记 034](./docs/course/034-i18n-self-built-bilingual-switch.md)。

### 8. 关键流程图速查

项目里其实只有**三种流程骨架**，看懂它们就看懂了所有跟链上交互的代码：

| 流程 | 签什么 | 谁广播 | 消耗 Gas | 图 |
| --- | --- | --- | --- | --- |
| SIWE 签名登录 | 一条明文消息 | 没人（离线签名） | **0** | [笔记 035](./docs/course/035-login-and-transaction-flowcharts.md) |
| ERC-20 交易 | 一笔交易（calldata） | 钱包 / RPC 节点 | 有 | 同上 |
| ERC-4337 交易 | 一个 UserOperation | Bundler 代发 | 有（可 Paymaster 代付） | 同上 |

```mermaid
flowchart LR
    L1["签明文消息"] --> L2["服务端验签"] --> L3["会话 token"]
    T1["签交易"] --> T2["广播"] --> T3["等回执"]
    A1["签 userOpHash"] --> A2["Bundler 代发"] --> A3["等回执"]
```

> 笔记 035 里有 **8 张 Mermaid 图**：登录时序图、登录状态机、服务端验签校验顺序、ERC-20 交易流程、写操作三段式骨架、4337 六步流程、模拟 Bundler 的校验顺序、三图对照。

---

## 常用 Web3 库用法速查

项目已在 `apps/web3-dapp/src/pages/ToolsPage.tsx` 中做成可交互演示：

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

参见 `apps/web3-dapp/.env.example`（monorepo 下应用包有自己的工作目录，`.env` 放在 `apps/web3-dapp/`）：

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

> **为何 `.env` 要放在 `apps/web3-dapp/`？**
> Vite 只读取**工作目录**（即运行 vite 的那个包目录）下的 `.env`。
> monorepo 里每个包是独立的工作目录，所以 app 的 `.env` 必须在 `apps/web3-dapp/`。
> 同时 `packages/web3-core` 采用**源码直引**，`import.meta.env.VITE_*` 在打包 app 时才被替换，app 的 `.env` 能正确生效。

### 配 WalletConnect（扫码 / 移动端钱包）

项目默认**不配** `VITE_WALLETCONNECT_PROJECT_ID`：注入式钱包（MetaMask / Rabby / OKX / 币安）照常可用，只是「扫码 / 移动端」这一组不会出现。想开这一组，三步：

#### 1. 申请 projectId（免费）

到 [dashboard.reown.com](https://dashboard.reown.com/) 注册 → **Create Project** → 填项目名与网站 → 复制 **Project ID**（一串 32 位十六进制）。

> ⚠️ 不能随便填：它参与 **CACAO 签名校验**，服务端只认自己签发过的，无效值一律 403。
> 原理与实测证据见 [笔记 018](docs/course/018-walletconnect-projectid.md)。

#### 2. 把 ID 填进环境变量

| 场景 | 填在哪 |
| --- | --- |
| 本地开发 | `apps/web3-dapp/.env.local` → `VITE_WALLETCONNECT_PROJECT_ID=<你的 ID>` |
| GitHub Pages | 仓库 Settings → Secrets and variables → Actions → 新建 `VITE_WALLETCONNECT_PROJECT_ID`（流水线会自动注入） |
| Vercel | Project → Settings → Environment Variables → 加同名变量（Production / Preview / Development 都勾上） |

> **CI 里怎么把变量传进构建？**
> 靠 `turbo.json` 的 `tasks.build.env` 白名单。实测 turbo 2.11 还有一层 **env inference**
> （扫源码里静态出现的 `import.meta.env.X`，自动放行），但显式声明仍然必要：
> ① app 的构建脚本是 `vite build`，vite 是**动态**读 `process.env`，静态扫描不一定覆盖；
> ② 声明后变量才**参与缓存哈希**，改了 ID 会触发重建，不会在产物里留旧值。
> 所以换变量名时记得同步改那里。

#### 3. 把域名加进白名单

Reown Dashboard → 你的 Project → **Project Domains** → **Configure Domains** → 逐个添加（只写 host，不带 `https://`、不带路径）：

| 域名 | 对应场景 |
| --- | --- |
| `immaturekid.github.io` | GitHub Pages（国内直连地址） |
| `qwer-qwer-9def.vercel.app` | Vercel 生产站 |
| `*.vercel.app` | 两段标签的 vercel 域名 |
| `*.*.vercel.app` | Vercel 预览环境（域名每次都变，三段标签） |

> `localhost` **不用加**——官方规定本地 origin 永远允许。
> 白名单格式是 `[scheme://]<hostname[:port]`：**不带 scheme 更宽松**（http 和 https 都允许）；hostname 必须精确匹配；**改完 15 分钟生效**，别加完立刻断定没用。
>
> ⚠️ **通配符按「标签」匹配，一个 `*` 只顶一个完整标签**（用 `.` 分段，连字符不分段）。
> Vercel 生产域名是两段标签、预览域名是三段标签，所以**上面两条规则缺一不可**——
> 只写 `*.vercel.app` 会漏掉预览环境。

#### 验证是否生效

- 页面右上角「**未配置 WalletConnect ID**」的提示消失；
- 连接钱包弹窗里多出「**移动端 / 扫码**」分组；
- 点击「移动端 / 扫码」后**二维码能正常渲染**（控制台不应有 `RangeError` 等异常）；
- 产物里能搜到你的 ID（说明变量确实进了构建）：`Select-String -Path apps/web3-dapp/dist/assets/*.js -Pattern "<你的ID>"`。

完整步骤与原理见 [笔记 029](docs/course/029-walletconnect-projectid-setup-guide.md)。

---

## 常见问题

**K 线图空白？**
检查容器是否有高度。`KlineChart` 通过 `autoSize` 自适应，父容器需有确定高度。

**连接钱包按钮点了没反应 / 报 403？**
说明 `VITE_WALLETCONNECT_PROJECT_ID` 未配置或无效。注入式钱包不受影响；扫码连接需先申请真实 ID，并按上方「配 WalletConnect」把域名加进白名单。

**扫码弹窗能打开，但二维码不显示、控制台报 `RangeError: invalid border=0`？**
这是**上游依赖不兼容**（已在本项目修复）：`rainbowkit` 把传递依赖 `cuer` 锁死在 `0.0.3`，
该版本给二维码库 `qr@0.7.2` 传了非法的 `border: 0`，而 `qr` 按 ISO 规范要求必须有静区（`border >= 1`）。
根 `package.json` 的 `pnpm.overrides` 已把 `cuer` 覆盖到 `0.0.4`。
若换环境后复现，先确认 `pnpm-lock.yaml` 里有 `cuer: 0.0.4`。详见 [笔记 033](docs/course/033-cuer-qr-border-rangeerror-fix.md)。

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
- ~~多语言：自研中英文切换（零新依赖，类型安全）+ 复用 RainbowKit `locale`~~ ✅ 已完成（中 / EN，见 [笔记 034](./docs/course/034-i18n-self-built-bilingual-switch.md)）
- ~~组件库拆分（@web3/ui）+ 逻辑层抽包（@web3/core）+ monorepo 工程化~~ ✅ 已完成（见 [笔记 022](./docs/course/022-monorepo-ci-cd-component-library.md)）
- 把 `@web3/ui` 发布到 npm 公共 registry（当前 `private: true`，仅内部 workspace 使用）
- CI 增加覆盖率报告（`vitest --coverage` + Codecov）与分支保护规则（要求 CI 通过才能合入）
- 给 `@web3/core` 补 hooks 层的测试（目前只覆盖了纯函数，需 mock React Query / wagmi）