# 024. 怎么测试部署一个——预览环境（Vercel + GitHub Actions）完整走通

> **一句话结论**：本机部署不上（`api.vercel.com` 被墙），但**不需要本机部署**——把「构建」交给 GitHub Actions（跑在 GitHub runner 上，不受你本机网络影响），把「上线」交给 Vercel。前提是先在 Vercel 网页后台建项目、拿 3 个凭证填进 GitHub Secrets，然后推一个非 `main` 分支，Actions 就会给你一个 `*.vercel.app` 的预览地址。

---

## 问题背景

- 提问位置：项目 CI-CD 上线后
- 原始疑问：**「我怎么测试部署一个」**
- 隐含前提：CI 已经绿了（见 [023](./023-ci-undeclared-dependency-troubleshooting.md)）

---

## 原理

### 1. 预览部署的四个环节

```
   你的代码
      │  push 到非 main 分支
      ▼
┌─────────────────┐
│ GitHub Actions  │  ← 跑在 GitHub 的 runner 上（不是你本机）
│  (preview-deploy)│
└────────┬────────┘
         │  1. vercel pull   拉取项目配置 + 环境变量
         │  2. vercel build  按配置构建
         │  3. vercel deploy --prebuilt  上传产物
         ▼
┌─────────────────┐
│    Vercel       │  → 返回 https://xxx-abc123.vercel.app
└─────────────────┘
```

**为什么不能直接在本机 `vercel deploy`？** 因为 CLI 要访问 `api.vercel.com`：

```
Test-NetConnection api.vercel.com -Port 443  →  False
Test-NetConnection vercel.com     -Port 443  →  True
```

网页后台（`vercel.com`）通，API（`api.vercel.com`）不通——典型的「网站能开、接口连不上」的网络环境差异。所以**部署这条路必须借道 GitHub Actions**：runner 在 GitHub 的机房，网络不受你本机限制。

### 2. 三个凭证的作用

| Secret | 从哪来 | 干什么 |
| --- | --- | --- |
| `VERCEL_TOKEN` | Vercel 网页后台 → Settings → Tokens | 证明「你是谁」，允许调 API |
| `VERCEL_ORG_ID` | Vercel 项目设置页 | 属于哪个组织/账号 |
| `VERCEL_PROJECT_ID` | Vercel 项目设置页 | 部署到哪个项目 |

有了 token + id，CLI 才知道「用谁的身份、部署到哪去」，不需要交互式登录。

### 3. monorepo 下 `vercel.json` 必须在仓库根

Vercel 会先找项目根目录的 `vercel.json`。本项目是 monorepo，所以它放在**仓库根**，并显式声明三件事：

```json
{
  "framework": "vite",
  "installCommand": "pnpm install --frozen-lockfile",
  "buildCommand": "pnpm turbo run build --filter=@web3/dapp",
  "outputDirectory": "apps/web3-dapp/dist",
  "devCommand": "pnpm dev --filter=@web3/dapp"
}
```

`buildCommand` 用 turbo 而不是 `pnpm -C apps/web3-dapp build`，因为 app 依赖 `@web3/ui`（需要先预构建出 `dist`）和 `@web3/core`（源码直引）。`--filter=@web3/dapp` 会让 turbo 自动把上游依赖的 build 一起跑掉。

### 4. SPA fallback：客户端路由必须有它

本项目 6 个页面全是客户端路由（`react-router-dom`），刷新 `/wallet` 时浏览器会直接向服务器请求这个路径。纯静态托管如果没有 fallback 规则，服务器找不到 `wallet` 这个文件 → **404**。

所以 `vercel.json` 里加：

```json
"rewrites": [
  { "source": "/(.*)", "destination": "/index.html" }
]
```

Vercel 的 `rewrites` 在**文件系统检查之后**才生效，所以这个「通配」规则不会误伤静态资源——`/assets/index-xxx.css` 先在文件系统里命中了，就不会再走 rewrite。

---

## 在本项目中的表现

### 已完成的可验证部分

| 项 | 状态 |
| --- | --- |
| `vercel.json` 的 `buildCommand` | ✅ 实跑 `pnpm turbo run build --filter=@web3/dapp` → 3 tasks successful |
| `outputDirectory` | ✅ `apps/web3-dapp/dist` → `index.html`(989B) + `assets/` |
| SPA fallback | ✅ 本地：6 个路由全 200 返回 index.html(989B)；**线上：4 条路由全 200 + `content-disposition: inline; filename="index.html"`** |
| 静态资源不被误伤 | ✅ 本地 `/assets/index-*.css` → 200 `text/css` len=48501；**线上 5 个 assets 全 200，Content-Type 正确（css→text/css，js→application/javascript）** |
| CI 五道闸门 | ✅ 依赖声明检查 / 类型检查 / ESLint / 单测 / 构建 全绿 |
| Vercel API 连通性 | ❌ `api.vercel.com:443` 不通 → 本机部署走不通 |
| GitHub Actions 触发链路 | ✅ 推 `preview/smoke-test` 分支，CI 与 Preview Deploy 两个 workflow 同时被触发 |
| **Vercel 生产部署** | ✅ `Deployed to Production`（项目 `qwer`，1 分钟完成，站点正常渲染 K 线 / 订单簿 / 行情卡片） |
| 本机命令行访问线上站点 | ⚠️ 被本地 DNS 污染（`vercel.app` 被解析到 Meta/Dropbox 的 IP），浏览器不受影响 |

### 真实触发实测（缺凭证状态）

推了一个 `preview/smoke-test` 分支，两个 workflow 都被自动触发，实测结果：

| workflow | run id | 结果 | 说明 |
| --- | --- | --- | --- |
| CI | 46826064660 | ✅ success | 分支上五道闸门同样全绿 |
| Preview Deploy | 46826064615 | ❌ failure（exit 2） | **仅第 7 步「部署预览」失败**，前 6 步全绿（当时还没配凭证） |
| Preview Deploy（配好凭证后重跑） | 46835448285 | ✅ **success** | 八个 step 全绿，第 7 步 `vercel deploy --prebuilt` 成功 |
| Preview Deploy（修完 wagmi 双实例后重跑） | 46839297949 | ✅ **success** | 修复双实例后的第一版，sha `21fa94b` |
| Preview Deploy（文档同步后重跑） | 46849885609 | ✅ **success** | sha `0e49c91`，Build 27s / Ready 4s |

配好凭证后的关键日志：

```
> Downloading `preview` environment variables for qwer
> Downloading project settings
Build Completed in .vercel/output [32s]
```

拿预览地址的方式（不依赖 admin 权限的正规姿势）：

```bash
# 1. 触发（workflow_dispatch，不需要真的推代码）
curl -X POST -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  --data-binary '{"ref":"preview/smoke-test"}' \
  https://api.github.com/repos/ImmatureKid/web3/actions/workflows/preview-deploy.yml/dispatches

# 2. 等 run 跑完，拿 job id，再下日志（owner token 有权限，匿名 403）
curl -H "Authorization: Bearer $TOKEN" \
  https://api.github.com/repos/ImmatureKid/web3/actions/jobs/$JOB_ID/logs -o log.txt

# 3. 从日志里 grep 地址
grep -oE 'https://[a-zA-Z0-9.-]+\.vercel\.app' log.txt | tail -1
```


Preview Deploy 的步骤级结果：

```
1 Set up job       success
2 检出代码          success
3 安装 pnpm         success
4 安装 Node.js      success
5 安装依赖          success   ← pnpm install --frozen-lockfile 干净通过
6 构建校验          success   ← pnpm build 干净通过
7 部署预览          failure  ← exit 2：vercel CLI 拿不到凭证
8 回写 PR 评论      skipped
```

**这个结果本身就是最有价值的验证**：它一次性证明了

1. workflow 的触发条件写对了（非 main 分支 push 会触发）；
2. 干净环境下 `pnpm install --frozen-lockfile` + `pnpm build` 都通（不需要本地那套 npm 遗留的 `node_modules`）；
3. 整条链路只剩「Vercel 凭证」这一个外部依赖——配上 3 个 Secret 就能直接出地址。

也就是说：**剩下的不是代码问题，而是账号配置问题**。

本地验证 SPA 路由回退的命令：

```powershell
cd d:\web3\apps\web3-dapp
pnpm preview --port 4174 --host 127.0.0.1   # vite preview 会按 SPA 规则回退
```

```powershell
# 路由清单以 apps/web3-dapp/src/App.tsx 的 <Routes> 为准：
#   /  /wallet  /login  /token  /aa  /tools   （path="*" 兜底到行情页）
foreach ($r in @("/","/wallet","/login","/token","/aa","/tools")) {
  $resp = Invoke-WebRequest -Uri "http://127.0.0.1:4174$r" -UseBasicParsing
  Write-Output "$r -> $($resp.StatusCode) len=$($resp.RawContentLength)"
}
```

### workflow 的触发条件

```yaml
on:
  pull_request:                    # 任何 PR
  push:
    branches-ignore:
      - main                       # 推 main 不触发（main 留给正式部署）
  workflow_dispatch:               # 手动触发
```

加 `branches-ignore: [main]` 是为了避免「每推一次 main 就部署一次预览」浪费配额。**推一个特性分支**是最省事的测试方式。

---

## 注意事项 / 坑

### 1. 本机网络不通 API ≠ 部署不可行

别因为 `vercel deploy` 报 `Error: fetch failed` 就以为配置错了。区分两种失败：

| 报错 | 含义 |
| --- | --- |
| `No existing credentials found` / `Log in to continue` | 真的没登录（凭证问题） |
| `Error: fetch failed` + TCP 443 不通 | **网络问题**，凭证可能是对的 |

本机当时就是后者。解法不是折腾代理，而是**改走 GitHub Actions**。

### 2. `vercel link` 生成的 `.vercel/` 必须忽略

本地跑过 `vercel link` 后会生成 `.vercel/project.json`，里面含 `projectId` / `orgId`。这属于本地状态，不该进仓库：

```gitignore
# Vercel CLI 的项目关联信息（vercel link 生成，含 projectId / orgId）
.vercel/
```

### 3. 部署前先在本地验证一遍 build

workflow 里在部署前加了一步：

```yaml
- name: 构建校验
  run: pnpm build
```

构建不过就别浪费 Vercel 部署配额，也更快定位问题。

### 4. 预览地址从日志里 grep 出来

```yaml
- name: 部署预览
  id: deploy
  env:
    VERCEL_ORG_ID: ${{ secrets.VERCEL_ORG_ID }}
    VERCEL_PROJECT_ID: ${{ secrets.VERCEL_PROJECT_ID }}
    VERCEL_TOKEN: ${{ secrets.VERCEL_TOKEN }}
  run: |
    npx vercel pull --yes --environment=preview --token="$VERCEL_TOKEN"
    npx vercel build --token="$VERCEL_TOKEN"
    npx vercel deploy --prebuilt --token="$VERCEL_TOKEN" --yes | tee deploy.log
    url=$(grep -oE 'https://[a-zA-Z0-9.-]+\.vercel\.app' deploy.log | tail -1)
    echo "url=$url" >> "$GITHUB_OUTPUT"
```

`--prebuilt` 让 Vercel 直接用上一步的产物，不在它那边重新构建——省时间也省心。`tail -1` 取最后一个地址（deploy.log 里可能有多个 URL，最后那个才是本次部署的）。

### 5. PR 评论回写要判事件类型

```yaml
- name: 回写 PR 评论
  if: github.event_name == 'pull_request'
```

非 PR 场景（比如手动触发）没有 `context.issue.number`，不判一下会直接报错。

### 6. 别把 `npx vercel` 写成 `vercel`

workflow 里用 `npx vercel` 而不是全局 `vercel`——runner 是干净环境，没有全局包。`npx` 会自动下载最新版的 CLI。

### 7. 本地 DNS 可能把 `vercel.app` 解析到不相干的 IP（DNS 污染）

本机验证线上站点时踩到的：Vercel 部署**已经成功**（浏览器能正常打开），但命令行 `curl https://xxx.vercel.app` 一律返回 `HTTP 000`（连接失败）。

原因不是站点挂了，是**本地 DNS 解析结果被污染**：

```powershell
nslookup qwer.vercel.app
# 名称:    qwer.vercel.app
# Addresses:  2a03:2880:f12a:83:face:b00c:0:25de   ← 这是 Facebook/Meta 的 IPv6 段
#           162.125.32.12                            ← 这是 Dropbox 的 IP 段
```

`face:b00c` 这个十六进制后缀是 Meta 的标志性 IPv6 段，跟 Vercel 毫无关系。Vercel 的真实 Anycast 地址在 `76.76.21.21` 附近。

识别方法（看到这些就断定是污染）：

| 现象 | 判断 |
| --- | --- |
| 解析到 `2a03:2880:f12a:83:face:b00c:*` | Meta 段 → 被污染 |
| 解析到 `162.125.32.*` | Dropbox 段 → 被污染 |
| 浏览器能开、命令行 curl 不通 | 典型的「DNS 分流」：浏览器走 DoH，命令行走系统 DNS |
| 公共 DNS（`nslookup x 8.8.8.8`）超时 | UDP 53 出站被限，无法用公共 DNS 绕 |

解法（任选）：

- 换网络（手机热点 / 换 DNS 服务器）
- 浏览器改用 DoH（Chrome 的 "Secure DNS"）——这也是为什么浏览器能正常打开
- 命令行强制指定真实 IP：`curl --resolve xxx.vercel.app:443:76.76.21.21 https://xxx.vercel.app`
  （本机实测仍失败，说明该 IP 段本身也被出口网络阻断了）

**结论**：本机连不上 Vercel 不代表部署失败。判断部署是否成功，看 **Vercel 后台的 Deployment 状态 + 浏览器能不能打开**。

### 8. 部署成功了，但域名 404——Vercel 项目名被占用

实际踩到的第二个坑：Vercel 后台显示 **`Deployed to Production`**（1 分钟完成，部署成功页还自动抓了一张渲染好的站点截图），但从干净网络访问 `https://qwer.vercel.app` 却返回：

```
HTTP/2 404
X-Vercel-Error: NOT_FOUND
Server: Vercel
X-Vercel-Id: iad1::cttv2-...
```

Vercel 的 404 页正文是 `This page doesn't exist / It may have been moved, removed, or never existed.`——**不是** SPA 的 index.html。

**根因**：Vercel 的**项目名全局唯一**。`qwer` 这种烂大街的名字早被占了，Vercel 给你分配的真实域名是带后缀的 `qwer-<hash>.vercel.app`，而 `qwer.vercel.app` 指向的是另一个（没有可用部署的）项目。

**识别特征**：

| 现象 | 判断 |
| --- | --- |
| 部署成功页有截图，但直接访问 404 且响应头带 `X-Vercel-Error: NOT_FOUND` | 域名指错了 |
| `X-Vercel-Id: iad1::...`（Vercel 自己回了 404，不是你的应用） | 服务端就没有产物 |
| GitHub API `/deployments`、`/environments`、`/commits/main/status` 全是 0 | Vercel GitHub 集成没生效（没装 GitHub App / 没授权仓库） |

**解法**：

1. 进 Vercel 项目 → **Settings → Domains**（或 Deployments 页看最新部署的 URL），拿真实域名；
2. 顺手把项目名改成不容易被占的（如 `web3-dapp-<你的名字>`），顺便解决域名太难看的问题；
3. 在项目 **Settings → Git** 里安装 Vercel GitHub App 并授权 `ImmatureKid/web3`，之后推 `main` 才会自动部署（否则 GitHub 侧一条 deployment/status 记录都不会有）。

> 教训：**部署成功 ≠ 域名正确**。每次部署完都应该访问一次真实域名确认拿到 200，
> 而不是看到「Deployed to Production」就收工。

### 9. 部署成功但访问被 302 到 `vercel.com/sso-api`——Deployment Protection

预览部署跑通之后（GitHub Actions 八个 step 全 success），从干净网络访问拿到的预览地址：

```
HTTP/1.1 302 Found
Location: https://vercel.com/sso-api?url=https%3A%2F%2Fxxx.vercel.app%2F&nonce=...
X-Robots-Tag: noindex
Server: Vercel
```

**根因**：Vercel 的 **Deployment Protection（部署保护）** 开着。它会给未认证的请求回 302，把人送去 Vercel 登录页（`sso-api`）。第三方回源服务、爬虫、`curl`、以及**没登录 Vercel 的浏览器**都会撞上这个墙。

识别特征：

| 现象 | 判断 |
| --- | --- |
| 302 → `vercel.com/sso-api` + `X-Robots-Tag: noindex` | Deployment Protection，不是你的应用在重定向 |
| 换成任意子路由（`/wallet`、`/tools`）也是同样的 302 | 说明是**全站拦截**，与 SPA 回退无关 |
| 登录 Vercel 后在浏览器里能正常打开 | 进一步坐实是保护而非故障 |

**解法**（三步，官方文档 <https://vercel.com/docs/deployment-protection>）：

```
Vercel Dashboard → 选项目 qwer → 侧栏 Settings → Deployment Protection
→ 找到 "Vercel Authentication" 区块 → 把 toggle 关掉 → Save
```

直达链接（省掉找菜单的时间）：

```
https://vercel.com/d?to=%2F%5Bteam%5D%2F%5Bproject%5D%2Fsettings%2Fdeployment-protection
```

> 官方原文：*"Disabling — All existing deployments become unprotected when Vercel Authentication is disabled"*。
> **关闭立即生效，不用重新部署**，已有的预览地址也会立刻变成公开可访问。

**如果界面上找不到那个 toggle**，说明保护是开在**团队默认**里，或者用别的保护方法：

- 项目页 Deployment Protection 里还有一列「保护范围」：`All Deployments` / `Standard Protection` / **`None`** —— 选 `None`；
- 团队级默认：右上角头像 → **Settings → Deployment Protection** → 把默认值改成 `None`
  （否则以后新建的项目会自动继承保护，又会 302）；

**API 对照**（`deploymentType` 取值，改哪个一目了然）：

| `deploymentType` | 含义 |
| --- | --- |
| `none` | 不保护 |
| `all_except_custom_domains` | Standard Protection（保护除生产域名外的所有） |
| `all` | All Deployments（连生产域名也保护） |
| `preview` | (Legacy) 只保护预览部署 |

**另一个选项：保留保护 + 放行自动化**
如果不想彻底公开（防扫描），但希望 CI 能访问：
**Settings → Deployment Protection → Protection Bypass for Automation → Create**，
把 secret 存成 GitHub Secret `VERCEL_AUTOMATION_BYPASS_SECRET`，
请求时带上头 `x-vercel-protection-bypass: <secret>` 即可穿过保护。
注意：**这只对自动化请求生效，浏览器里看站点照样要登录**。

> 排查顺序记住这条：**先看响应码和 `Location` 头，再谈应用逻辑**。
> 302/404 都可能是「平台层面的拦截」，与应用代码无关。

### 10. 线上最终验收（关掉保护后）

关掉 Deployment Protection 后，从干净网络（第三方回源服务，绕开本地 DNS 污染）实测：

```
/                      → 200  text/html
/wallet                → 200  text/html
/tools                 → 200  text/html
/aa                    → 200  text/html
```

> ⚠️ **路由清单别写错。** 真实路由定义在 `apps/web3-dapp/src/App.tsx`：
>
> | 路径 | 页面 |
> | --- | --- |
> | `/` | 行情页 |
> | `/wallet` | 钱包页 |
> | `/login` | 登录页（SIWE） |
> | `/token` | 代币页（ERC-20） |
> | `/aa` | 账户抽象页（ERC-4337） |
> | `/tools` | 工具箱页 |
> | `*` | 兜底 → 行情页 |
>
> 账户抽象页是 **`/aa`**，不是 `/account-abstraction`。
> 写错会静默命中 `path="*"` 兜底——**HTTP 依然返回 200**，
> 但你测的根本不是那个页面，很容易得出「路由正常」的错误结论。

关键响应头：

```
content-disposition: inline; filename="index.html"
content-type: text/html; charset=utf-8
server: Vercel
x-vercel-cache: HIT
x-vercel-id: iad1:iad1:iad1::wfs52-...
```

`filename="index.html"` 是铁证——**服务器返回的就是我们的 SPA 入口，而不是 Vercel 的 404 页**。
另外页面 `<title>` 是 **/wallet 对应的标题**（不是首页标题），说明客户端路由也确实跑起来了。

静态资源同时验证（担心 `rewrites` 把 `/assets/*` 也吃掉）：

| 路径 | 结果 |
| --- | --- |
| `/assets/index-BOgrXpug.css` | 200 `text/css` |
| `/assets/index-IPvU57ki.js` | 200 `application/javascript` |
| `/assets/react-DGsfr8pX.js` | 200 `application/javascript` |
| `/assets/web3-BJkPoLmj.js` | 200 `application/javascript` |
| `/assets/chart-hi1tlQKB.js` | 200 `application/javascript` |
| `/assets/does-not-exist-xyz.css`（故意不存在） | 200 `text/html` ← 被 rewrites 回退到 index.html |

最后一行是**预期行为**：资源不存在时回退到 `index.html`，由前端路由决定怎么处理。
这同时证明了 Vercel 的 `rewrites` 在**文件系统检查之后**才生效——静态资源优先，回退只接管剩下的。

页面截图确认：导航栏（行情/钱包/代币/登录/账户抽象/工具箱）、「尚未连接钱包」空状态、
右上角 Connect Wallet 按钮全部正常渲染。

> ⚠️ 线上唯一的小瑕疵：右上角显示「未配置 WalletConnect ID」徽章。
> 因为 Vercel 上没配 `VITE_WALLETCONNECT_PROJECT_ID` 环境变量，
> 代码回退到占位值（见笔记 018）。要去 Reown Dashboard 申请 projectId，
> 然后在 Vercel 项目 → Settings → Environment Variables 里补上。

---

## 小结

1. **测试部署 = 推一个非 main 分支**，等 GitHub Actions 跑完，点日志里的 `*.vercel.app` 链接。
2. 本机 `vercel deploy` 走不通（`api.vercel.com` 不通）很正常，**部署走 GitHub Actions 就好**。
3. 前置三步（一次性）：
   - Vercel 网页后台建项目 → 拿到 `VERCEL_ORG_ID` / `VERCEL_PROJECT_ID`
   - Vercel 后台生成 `VERCEL_TOKEN`
   - 三个值都填进 GitHub 仓库的 Settings → Secrets and variables → Actions
4. monorepo 的 `vercel.json` 放**仓库根**，声明 `buildCommand`（turbo + filter）和 `outputDirectory`。
5. 客户端路由项目**必须有 SPA fallback**，否则刷新子路由 404。
6. `.vercel/` 要进 `.gitignore`。

## 具体操作步骤

### 第一步：Vercel 后台建项目（浏览器里做）

0. **首次登录会看到 `Social Account is not yet connected to any Vercel user. Sign up?`——这是正常的，点 `Sign up` 即可。**

   它的意思是：Vercel 发现你当前登录的这个 GitHub 账号还没关联任何 Vercel 用户，询问你是要顺便注册一个。
   点 `Sign up` 会用这个 GitHub 账号直接创建 Vercel 账号（免费 Hobby 版，个人项目完全够用）。

   > ⚠️ **但先确认一件事**：如果你以前用**别的邮箱**注册过 Vercel，就该点 `Log in` 而不是 `Sign up`，
   > 否则会得到两个 Vercel 账号、两个 Team ID，凭证很容易填错。Vercel 会用 GitHub 账号的邮箱去匹配已有账号，
   > 邮箱一致就会直接认领原账号。注册后建议把邮箱验证掉（未验证的账号建项目会受限）。

1. 打开 https://vercel.com → 用 GitHub 账号登录
2. 点 **Add New...** → **Project** → **Import** 你的 `ImmatureKid/web3` 仓库
3. Framework Preset 选 **Vite**
4. **不要改** Root Directory / Build Settings（`vercel.json` 已声明好，Vercel 会读它）
5. Deploy —— 第一次大概率失败（因为还没配 secrets），没关系，拿到项目 ID 就行
6. 项目页 → **Settings** → **General** → 复制 **Project ID**
7. 右上角头像 → **Settings** → **Teams** → 复制 **Team ID**（就是 ORG_ID）
8. 右上角头像 → **Settings** → **Tokens** → **Create Token** → 复制生成的 token

### 第二步：填 GitHub Secrets

仓库页 → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**，逐个建 3 个：

| Name | Value |
| --- | --- |
| `VERCEL_ORG_ID` | 第一步拿到的 Team ID |
| `VERCEL_PROJECT_ID` | 第一步拿到的 Project ID |
| `VERCEL_TOKEN` | 第一步生成的 token |

### 第三步：触发预览部署

```bash
git checkout -b feature/deploy-test
# 随便改点东西（比如 README 加一行）
git add .
git commit -m "chore: 触发预览部署测试"
git push -u origin feature/deploy-test
```

### 第四步：拿预览地址

1. 打开仓库 → **Actions** → 看 **Preview Deploy** 这个 workflow
2. 展开 **部署预览** 步骤 → 日志末尾有 `https://xxx.vercel.app`
3. 或者开一个 PR，评论里会自动贴出预览链接

### 第五步：清理

```bash
git checkout main
git branch -d feature/deploy-test
git push origin --delete feature/deploy-test
```
