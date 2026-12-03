# 029. WalletConnect projectId 怎么配：从申请到本地、CI、线上三处落地

## 一句话结论

配 projectId 是三件事：**去 [dashboard.reown.com](https://dashboard.reown.com/) 申请一个 32 位十六进制的 Project ID → 把它作为 `VITE_WALLETCONNECT_PROJECT_ID` 分别注入到「本地 `.env.local` / GitHub Secret / Vercel 环境变量」三个地方 → 把 `localhost`、`immaturekid.github.io`、`*.vercel.app` 这些域名加进 Reown 的白名单**。本仓库侧已经改好（`turbo.json` 白名单 + 两条流水线注入），所以**拿到 ID 后只填值即可，不用改代码**。

## 问题背景

- **原始疑问**：配 WalletConnect projectId 这个怎么配
- **涉及文件**：
  - [`packages/web3-core/src/config/wagmi.ts`](../../packages/web3-core/src/config/wagmi.ts)（读取与判定处）
  - [`apps/web3-dapp/.env.example`](../../apps/web3-dapp/.env.example)（变量占位）
  - [`turbo.json`](../../turbo.json)（构建期变量白名单）
  - [`.github/workflows/deploy-github-pages.yml`](../../.github/workflows/deploy-github-pages.yml)、[`.github/workflows/preview-deploy.yml`](../../.github/workflows/preview-deploy.yml)（CI 注入）
  - [`apps/web3-dapp/src/components/layout/Header.tsx`](../../apps/web3-dapp/src/components/layout/Header.tsx)（未配置时的提示）
- **关联笔记**：[018（projectId 是不是随便填的）](./018-walletconnect-projectid.md)——那篇讲**原理与校验机制**，本篇讲**在这个 monorepo + CI/CD 结构里具体怎么落地**。

## 原理

### 1. 这个变量在代码里的三处作用

```ts
// packages/web3-core/src/config/wagmi.ts
const projectId = import.meta.env.VITE_WALLETCONNECT_PROJECT_ID || 'placeholder-project-id'
const hasRealProjectId = Boolean(import.meta.env.VITE_WALLETCONNECT_PROJECT_ID)
```

| 变量 | 作用 | 不配会怎样 |
| --- | --- | --- |
| `projectId` | 传给 RainbowKit / wagmi（**真假都要传**，占位符兜底） | 用占位符，扫码请求会被 Relay 拒（403） |
| `hasRealProjectId` | **决定要不要注册「移动端 / 扫码」钱包分组** | 分组压根不出现 → 干净降级，**没有任何 403 噪音** |
| `Header.tsx` 的 chip | `!hasRealProjectId` 时显示「未配置 WalletConnect ID」 | 页面右上角一直挂着一个提醒 chip |

钱包列表的条件注册（本项目当前实现）：

```ts
const walletList: WalletList = [
  { groupName: '浏览器钱包', wallets: [metaMaskWallet, rabbyWallet, okxWallet, binanceWallet, injectedWallet] },
  ...(hasRealProjectId
    ? [{ groupName: '移动端 / 扫码', wallets: [walletConnectWallet] }]
    : []),
]
```

> **关键设计**：用「有没有配」来**开关功能**，而不是「配错了也照样显示」。
> 所以未配置时是**干净降级**；配错了才会出现「分组在、点了必 403」的最坏情况（笔记 018 坑 1）。

### 2. 为什么 `VITE_` 前缀决定了三处注入方式

Vite 只把 **`VITE_` 前缀**的变量暴露给客户端代码，且是**构建期内联**（不是运行时读取）：

```
.env 文件 ─┐
           ├─→ Vite 构建期替换 → import.meta.env.VITE_XXX → 内联进 bundle
process.env ┘
```

由此推出三条硬性结论：

1. **值会公开**（打进产物，反编译 JS 就能拿到）。所以它**不是服务端密钥**，而是「客户端凭据」——安全靠的是 **Allowlist**，不是保密。
2. **改了必须重建**（构建期常量，不是运行时读）。本地改 `.env.local` 要重启 dev server；线上改环境变量要重新部署。
3. **它是构建输入**，所以 CI 里必须把它**传进构建进程**，而不是「设成 secret 就完事」。

### 3. monorepo 下的三处「注入点」

| 注入点 | 位置 | 谁来读 |
| --- | --- | --- |
| **本地开发** | `apps/web3-dapp/.env.local` | Vite 的 `envDir`（默认 = 跑 vite 的包目录，即 `apps/web3-dapp/`） |
| **CI / 部署** | 进程环境变量 | Vite 的 `loadEnv` 会把 `process.env` 里 `VITE_` 前缀的变量也收进来 |
| **源码包** | `packages/web3-core` | 源码直引，`import.meta.env` 在**打包 app 时**才被替换 → app 的 envDir 决定读哪个 `.env` |

> ⚠️ 根目录的 `.env` **不会**被 app 读到——Vite 只看 `apps/web3-dapp/`。

### 4. turbo 这一层的真实作用（实测纠偏）

一开始我以为「turbo 严格环境模式会把未声明的 env 过滤掉」，**实测发现不完全是这样**。用 `turbo run build --dry=json` 看任务的环境变量集合：

```
TASK=@web3/core#build
  specified.env=
  inferred=VITE_WALLETCONNECT_PROJECT_ID=…      ← 源码静态扫描推断出来的
TASK=@web3/dapp#build
  specified.env=BASE_PATH,VITE_WALLETCONNECT_PROJECT_ID
  configured=VITE_WALLETCONNECT_PROJECT_ID=…
```

即 **turbo 2.11 的 env inference** 会扫描包源码里静态出现的 `import.meta.env.X`，自动把该变量放行。实测也印证了这点：把 `turbo.json` 的白名单改回只有 `BASE_PATH`，构建产物里**依然能搜到**注入的假 ID。

那为什么还要显式声明？两个实打实的理由：

1. **inference 是静态扫描，只认源码里写死的变量名**。app 的构建脚本是 `vite build`，vite 是**运行时动态**读 `process.env` 的，扫描不一定覆盖到 app 这一层。
2. **声明后变量才参与缓存哈希**。不声明时，turbo 认为「构建结果与这个变量无关」，改了 ID 可能命中旧缓存，**产物里留着旧 ID**——这种 bug 极难发现。

所以本仓库的改动是：

```jsonc
// turbo.json
"build": {
  "dependsOn": ["^build"],
  "outputs": ["dist/**"],
  "env": ["BASE_PATH", "VITE_WALLETCONNECT_PROJECT_ID"]   // ← 新增
}
```

## 在本项目中的表现

### 已经替你改好的部分

| 文件 | 改动 | 为什么需要 |
| --- | --- | --- |
| `turbo.json` | `tasks.build.env` 增加 `VITE_WALLETCONNECT_PROJECT_ID` | 让变量参与构建 + 缓存哈希 |
| `.github/workflows/deploy-github-pages.yml` | 构建 step 加 `env: VITE_WALLETCONNECT_PROJECT_ID: ${{ secrets.VITE_WALLETCONNECT_PROJECT_ID }}` | GitHub Pages 线上站能带上 ID |
| `.github/workflows/preview-deploy.yml` | 构建校验 step 加同名 env | 预览环境与生产一致 |
| `README.md` | 新增「配 WalletConnect（扫码 / 移动端钱包）」小节 | 操作指引 |

**未配置 secret 时不会报错**：GitHub 对不存在的 secret 展开成空字符串 → `hasRealProjectId = false` → 行为与「不配置」完全一致。

### 你要做的三步

#### 第 1 步：申请 Project ID

1. 打开 <https://dashboard.reown.com/>，注册 / 登录
2. **Create Project**
3. 填 Project Name（如 `web3-dapp`）、Project Homepage（如 `https://immaturekid.github.io/web3/`）
4. 复制 **Project ID**（32 位十六进制）

> 不是随便填的字符串：它参与 CACAO 签名校验，服务端只认自己签发过的（笔记 018 有 403 实测）。

#### 第 2 步：填进三处

| 场景 | 填在哪 | 命令 / 路径 |
| --- | --- | --- |
| 本地 | `apps/web3-dapp/.env.local` | `VITE_WALLETCONNECT_PROJECT_ID=<ID>` |
| GitHub Pages | 仓库 Secrets | `gh secret set VITE_WALLETCONNECT_PROJECT_ID --body "<ID>"`（或 UI 新建同名 secret） |
| Vercel | Project → Settings → Environment Variables | 同名变量，Production / Preview / Development 全勾 |

> `apps/web3-dapp/.env.local` 已被 `.gitignore` 覆盖（`.env` / `.env.local` / `.env.*.local`），不会误提交。

#### 第 3 步：加域名白名单

Reown Dashboard → 你的 Project → **Project Domains** → **Configure Domains** → 逐个添加。

**格式规则**（官方 Relay 文档）：`[scheme://]<hostname[:port]`

| 写法 | 效果 |
| --- | --- |
| `example.com` | 同时允许 `http://example.com` 与 `https://example.com`（**不带 scheme 更宽松**，本项目用这个） |
| `https://example.com` | 只允许 https |
| `*.vercel.app` | 允许**两段标签**的域名（`qwer-qwer-9def.vercel.app` ✅） |
| `*.*.vercel.app` | 允许**三段标签**的域名（Vercel 预览域名 `qwer-5253bi3sq-qwer-9def.vercel.app` ✅） |
| `localhost` / `127.0.0.1` | **官方规定永远允许**，不需要手动加 |

> ⚠️ **通配符按「标签」匹配，一个 `*` 只顶一个完整标签。**
> 域名用 `.` 分段，每段就是一个标签（连字符 `-` **不分标签**）。
> 官方原文给的例子：
>
> | 规则 | 允许 | 不允许 |
> | --- | --- | --- |
> | `https://*.example.com` | `www.example.com` | `example.com` |
> | `https://*.*.example.com` | `www.subdomain.example.com` | `www.example.com`、`example.com` |
>
> 所以 **Vercel 的生产域名（两段）和预览域名（三段）要写两条不同的规则**，只写 `*.vercel.app` 会漏掉预览环境。

本项目要加的：

| 域名 | 对应场景 | 标签数 |
| --- | --- | --- |
| `immaturekid.github.io` | GitHub Pages（国内直连地址） | 2 |
| `qwer-qwer-9def.vercel.app` | Vercel 生产站 | 2 |
| `*.vercel.app` | 任意两段标签的 vercel 域名（覆盖生产站） | 2 |
| `*.*.vercel.app` | **Vercel 预览环境**（域名每次都变，三段标签） | 3 |
| ~~`localhost`~~ | 本地开发——**官方规定永远允许，无需添加** | — |

> ⚠️ 只写 host，**不要写路径**。GitHub Pages 明明是 `https://immaturekid.github.io/web3/`，白名单里填的仍是 `immaturekid.github.io`。

### 怎么验证生效

| 层次 | 验证方式 | 期望结果 |
| --- | --- | --- |
| 构建层 | `Select-String -Path apps/web3-dapp/dist/assets/*.js -Pattern "<你的ID>"` | 能搜到（说明变量进了产物） |
| UI 层 | 打开线上站 | 右上角「未配置 WalletConnect ID」chip **消失** |
| UI 层 | 点「连接钱包」 | 弹窗多出「**移动端 / 扫码**」分组 |
| 协议层 | 用手机钱包扫码 | 能连上（不报 403 / `not been authorized yet`） |

## 注意事项 / 坑

### 坑 1：`.env` 要放 `apps/web3-dapp/`，不是仓库根

Vite 的 `envDir` 默认 = 跑 vite 的包目录。放根目录的话，app 读不到；`packages/web3-core` 又是源码直引、随 app 打包，所以**只有 app 目录下的 `.env` 才有效**。

### 坑 2：改了 `.env.local` 不重启 dev server，值不会变

`import.meta.env` 是构建期常量。改完要重启 `pnpm dev`。

### 坑 3：CI 里设了 secret 但没改 `turbo.json`，可能命中旧缓存

如前所述，`env` 白名单决定了变量是否参与 turbo 的缓存哈希。**改了变量名一定要同步改 `turbo.json`**，否则会出现「明明配了，产物里还是旧值」的诡异现象。

### 坑 4：Vercel 预览环境变量不一定跟着 CLI 部署走

`preview-deploy.yml` 走 `vercel pull` → 会把 **Dashboard 里已配置**的环境变量拉到 `.vercel/.env.*.local`；但**新加的变量**需要重新 pull 才生效（或者直接在 workflow 里用 secret 注入，本项目已经这么做，两条路都通）。

### 坑 5：白名单只写 host，别写完整 URL

填 `https://immaturekid.github.io/web3/` 会不匹配。要填 `immaturekid.github.io`。GitHub Pages 是子路径部署，但白名单认的是 host。

### 坑 6：白名单改完 15 分钟才生效

官方 Relay 文档明确写：allowlist 的更新需要 **15 分钟**才能生效。改完域名立刻去测，很可能还是报 “not authorized”，别误以为格式写错了。

### 坑 7：通配符按标签匹配，Vercel 生产域名和预览域名不是同一个段数

本项目真实域名（从 Actions 日志里取）：

```
生产： qwer-qwer-9def.vercel.app              → 2 段标签
预览： qwer-5253bi3sq-qwer-9def.vercel.app   → 3 段标签
```

所以 `*.vercel.app`（2 段）**匹配不到预览域名**，必须再补一条 `*.*.vercel.app`（3 段）。

判断段数时记住：**用 `.` 分段，连字符不分段**。`qwer-qwer-9def` 是一个标签，不是三个。

（这坑本质上是「想当然以为 `*.` 能匹配任意层级子域」——它不能。）

### 坑 8：报错码能区分「三种不同的错」

官方 Relay 错误码：

| 错误码 | 含义 | 典型原因 |
| --- | --- | --- |
| `401` | Project ID 不存在 / JWT 过期 | ID 抄错，或用了已删除项目的 ID |
| `403` | 存在但无效 | ID 填了随机值（笔记 018 实测），或 origin 不在 allowlist |
| `1013` | 请求过多 | 配额超了（个人项目很少碰到） |

RainbowKit / AppKit 侧的 `APKT002 Invalid App Configuration` 则明确写着 *The origin isn't in your allowlist*。

### 坑 10：配好了也可能连不上——Relay 服务端在国内被干扰

笔记 018 实测过：`relay.walletconnect.com`（注意是 `.com`）在国内被 DNS 污染（解析到 Dropbox 的 IP 段）。projectId 配对了、域名也加白了，但手机扫码依然可能连不上——**这跟配置无关，是网络问题**。判断方法：手机上开代理能连上，就是网络干扰。

> 2026-12-03 补测（线上 Pages 实测）：本项目实际用的是 `relay.walletconnect.org`（`.org`）。
> 本机 `nslookup relay.walletconnect.org` 解析出 `18.143.11.80 / 13.250.209.155 / 3.1.236.148`
> ——都是 AWS 亚太（新加坡）的正常 IP，**并没有被污染**；但 WebSocket 握手仍然以
> `close code=1006, wasClean=false` 失败，且 `fetch` 直接 `Failed to fetch`（对照 `api.binance.com` 也一样不通）。
>
> 结论：`.org` 这次栽的不是「DNS 污染」，而是**IP 段被阻断/限速**（笔记 026 表格里的第三种手段）。
> 两个域名的表现不同，所以**排查时要先 `nslookup` 看清解析结果，再判断是哪一种干扰**，
> 不要一律归因于 DNS 污染。

**但要分清「白名单问题」和「网络问题」**——两者的报错形态完全不同：

| 现象 | 判定 |
| --- | --- |
| WebSocket `close code=1006` / 连接超时，**连 HTTP 握手响应都没拿到** | **网络干扰**（relay 被墙），白名单和 projectId 都没问题 |
| 握手返回 `403` / 客户端报 `Unauthorized` / `not been authorized` | **白名单问题**（当前 origin 未授权） |
| `401` | projectId 不存在或 JWT 过期 |
| appkit config 接口返回 `403` | projectId 无效 |

> **1006 是关键判据**：它意味着连接在 TCP/TLS 层就被粗暴断开，
> 请求根本没到达 Reown 的鉴权逻辑 —— 所以不可能是白名单问题。

### 坑 11：projectId 有效性有一个「一秒验证」的办法

不用开浏览器、不用配对，直接打这个接口：

```
GET https://api.web3modal.org/appkit/v1/config?projectId=<你的ID>
```

| 返回 | 含义 |
| --- | --- |
| `200` + JSON（带 swap / activity 等 features 列表） | **projectId 真实有效** |
| `403 Forbidden` | projectId 无效 / 不存在 |

本项目实测：真实 ID → `200`；把 ID 换成 `0000…` → `403`。
这就是一个现成的「有效性对照组」，能立刻把「ID 没配对」和「网络连不上」区分开。

> 注意：这个接口走 **HTTP**（不是 WebSocket），所以在国内网络通常能通。
> 正是这一点让它能成为诊断工具 —— **连 relay 失败时，用它证明 ID 本身没问题**。

### 坑 12：PowerShell 里改 JSON 文件别用 `Set-Content -Encoding UTF8`

PowerShell 5.1 的 `-Encoding UTF8` 会写 **UTF-8 BOM**（`EF BB BF`）。写进 `turbo.json` / `package.json` 这类 JSON 后，turbo / npm 会解析失败（表现为构建突然失败、日志里报 JSON 解析错误）。安全做法：用编辑工具改，或用 `Set-Content -Encoding utf8NoBOM`（PS 7+）。

> 本次就踩了这个坑：临时改 `turbo.json` 做对照实验时写入 BOM，构建直接中断、`dist` 被清空。**做实验前先备份**。

### 坑 13：`projectId` 会公开在产物里

`VITE_` 前缀 = 内联进 bundle，任何人打开 DevTools 都能看到。这是**设计如此**（客户端凭据），所以别指望「藏起来」，靠 Allowlist 限制使用方。

### 坑 14：Deploy workflow 成功 ≠ 线上已更新

GitHub Pages 是**两段式**部署：

1. `Deploy GitHub Pages`（本仓库的 workflow）—— 构建 + 调 `deploy-pages` 上传产物，**这一步 success 只代表产物上传了**
2. `pages build and deployment`（GitHub 内部的 run）—— 真正发布到 CDN，**这一步完成才代表线上生效**

本项目实测踩到：workflow 47s 就 success 了，但紧接着 curl 线上拿到的还是**旧产物**（`index-B2kZkQ_j.js`）。等第二个 run 跑完再验，文件名变成 `index-Dfo122Ux.js`，ID 就在里面。

> 结论：验证线上产物前，先确认 `pages build and deployment` 那个 run 也 completed；或者干脆等 1-2 分钟再验。另外 CDN 有缓存，改完后别立刻怀疑「没生效」。

### 坑 15：GitHub Secret 的值读不回来，所以 Vercel 那侧只能手动配

GitHub Actions 的 secret **只能写、不能读**（API 和 `gh` 都拿不到明文，只能看到名字和更新时间）。所以：

- ✅ 能做：`gh secret set VITE_WALLETCONNECT_PROJECT_ID --body "<ID>"`（一步到位，本项目实测可用）
- ❌ 不能做：用仓库里的 secret 自动去写 Vercel 环境变量（`VERCEL_TOKEN` 的值读不出来）
- 绕法：① Vercel Dashboard 手动加（三个环境全勾）② 或者在 `preview-deploy.yml` 里把变量提到 **job 级 env**，这样 `vercel build` 会继承进程环境变量 → 预览环境自动带上

本项目已做 ②。但 Vercel 的 **Git 集成**（推 main 自动部署生产站）走的是 Vercel 侧的构建环境，**必须在 Dashboard 里配**才能带上 ID。

## 本项目实测记录（2026-12-03）

已经用一个真实 ID 跑通了整条链路（具体 ID 不在文档里明文记录，它本来就会打进公开的前端 bundle）：

| 层 | 结果 |
| --- | --- |
| 本地构建 | `pnpm build --force` 后产物 `assets/index-*.js` 能搜到 ID ✅ |
| GitHub Pages | 线上 `index-Dfo122Ux.js` 能搜到 ID ✅ |
| GitHub Secret | `gh secret set` 写入成功，`gh secret list` 能看到名字和更新时间 ✅ |
| 预览流水线 | `preview-deploy.yml` 改成 job 级 env 后，`vercel build` 也能拿到变量 ✅ |
| Vercel 生产站 | ✅ 已完成：环境变量三个 target 全配（development / preview / production），生产站产物已内联 ID |
| Reown 白名单 | ✅ 已加：`immaturekid.github.io`、`qwer-qwer-9def.vercel.app`、`*.vercel.app`、`*.*.vercel.app` |

### 三、浏览器端实测（2026-12-03，线上 GitHub Pages）

用浏览器打开 `https://immaturekid.github.io/web3/` 实际点了一遍：

| 检查项 | 结果 |
| --- | --- |
| 右上角「未配置 WalletConnect ID」chip | ✅ **不出现**（说明 projectId 已注入） |
| 弹窗里「移动端 / 扫码」分组 | ✅ **存在**（该分组只在 `hasRealProjectId === true` 时注册） |
| 点击后是否出二维码 | ❌ **没出**，按钮卡在 loading |
| 底层报错 | `Subscribing to <topic> failed, please try again` |
| `GET api.web3modal.org/appkit/v1/config?projectId=<真实ID>` | **200**（ID 真实有效） |
| 同接口 + 伪造 ID `0000…` | **403**（对照实验，证明前一个 200 不是假阳性） |
| `wss://relay.walletconnect.org` 握手 | ❌ `close code=1006, wasClean=false`，**无 HTTP 响应** |

**结论：配置层面全部正确。**

> ⚠️ **2026-12-03 修正**：本小节最初把「二维码出不来」归因为「relay 在国内被干扰」。
> 这个结论**只对了一半**：1006 确实是该网络环境的真实限制，
> 但它**不是**二维码出不来的原因 —— 真正的 blocker 是一个上游依赖 bug
> （`cuer@0.0.3` 给 `qr@0.7.2` 传了非法的 `border: 0`，抛 `RangeError: invalid border=0`）。
>
> 判断依据：**用户在能触发这个 `RangeError` 的环境里**，说明 relay 实际是通的
> （二维码 URI 已经拿到，才会进入渲染阶段）。
>
> 完整排查与修复见 [笔记 033](./033-cuer-qr-border-rangeerror-fix.md)。

> 这一轮的验证方法值得记住：**先打 HTTP 接口证明 ID 有效，再看 WebSocket 的错误码区分网络与白名单**，
> 两者都是「排除了才会信」的证据，而不是靠猜。

## 小结

1. **申请**：`dashboard.reown.com` → Create Project → 32 位十六进制 Project ID（免费）。
2. **填值**：本地 `apps/web3-dapp/.env.local` / GitHub Secret / Vercel 环境变量，**三处都要填**才算全平台可用。
3. **加白名单**：`immaturekid.github.io` + `qwer-qwer-9def.vercel.app` + `*.vercel.app` + `*.*.vercel.app`（本项目专用清单，不是通用清单；`localhost` 官方规定永远允许，不用加）。
4. **仓库侧已就绪**：`turbo.json` 白名单 + 两条流水线注入都已加好，**拿到 ID 直接填，不用改代码**。
5. **验证**：产物里搜得到 ID + 右上角 chip 消失 + 弹窗多出「移动端 / 扫码」分组。
6. **两个易错点**：`.env` 位置（app 目录）、`turbo.json` 的 env 声明（否则缓存不感知变量变化）。

> 相关笔记：[018（projectId 是不是随便填的）](./018-walletconnect-projectid.md)、[017（加入 OKX / 币安钱包）](./017-add-okx-binance-wallets.md)、[022（monorepo 与 CI-CD 改造）](./022-monorepo-ci-cd-component-library.md)
