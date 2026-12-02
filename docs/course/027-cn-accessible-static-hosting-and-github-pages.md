# 027. 国内可直连的静态托管怎么选：EdgeOne 401 实测与 GitHub Pages 子路径部署

## 一句话结论

想让「国内读者点开就能看」，**GitHub Pages（`github.io`）实测可用，EdgeOne Pages 的自带域名在境内被官方合规拦截返回 401**——同一个项目、同一份构建产物，差别只在于托管平台给不给「境内可访问的域名」；而 GitHub Pages 只能挂在仓库子路径下，必须同时改 Vite `base`、React Router `basename`，并用 `404.html` 兜底实现 SPA 深链。

## 问题背景

项目原本部署在 Vercel，线上地址是 `https://qwer-qwer-9def.vercel.app`。写进简历准备投递时才发现：**国内网络打不开这个地址**。于是提出新需求：

> 「我要往简历里面写，别人也需要看。」

需求一下从「自己本地跑和看」升级为「任何国内读者都要能直连打开」。约束同时收紧：

| 约束 | 取值 | 原因 |
| --- | --- | --- |
| 有域名吗 | 没有 | 不想额外买 |
| 愿意备案吗 | 不愿意 | 备案周期长、材料麻烦 |
| 国内必须直连 | 必须 | 简历读者在国内 |

也就是说：**要一个「免域名 + 免备案 + 国内直连」的静态托管**。

## 原理

### 1. 「打不开」有三种完全不同的原因

同一个域名在境内访问失败，根因可能是三层，排查顺序不能乱：

| 层次 | 表现 | 探测方法 | 本项目实测 |
| --- | --- | --- | --- |
| DNS 污染 | 域名解析到错误 IP，连接超时 | `curl` 返回 `000`，`remote_ip` 为空 | `*.vercel.app` ✅ |
| SNI 阻断 | TCP 能连但 TLS 握手被掐 | `curl` 返回 `000`，能解析到 IP | 同样命中 |
| 应用层鉴权 | 正常返回 HTTP，但状态码非 2xx | `curl` 返回 `401` / `403` | `*.edgeone.dev` ✅ |

**关键判据**：`000` 是「连接都没建立」，`401` 是「连接建立、服务器明确拒绝」。前者是网络干扰，后者是平台策略——**别把两者混为一谈**。

### 2. 平台实测对照（本机国内网络，不走代理）

用 `curl.exe -s --max-time 20 -o NUL -w "%{http_code} | %{time_total}s | %{remote_ip}"` 逐个测：

| 平台 | 自带域名 | 样本站点 | 结果 |
| --- | --- | --- | --- |
| GitHub Pages | `github.io` | `vitepress.dev` / `pages.github.com` | **200 ✅** 0.5~2.3s |
| Netlify | `netlify.app` | `nuxt.com` | **200 ✅** 2.6s |
| Vercel | `vercel.app` | 本项目生产地址 | 000 ❌ 20s 超时 |
| Cloudflare | `cloudflare.com` | `pages.cloudflare.com` | 000 ❌ 15.8s 超时 |
| EdgeOne Pages | `edgeone.dev` | 本项目部署地址 | 401 ❌ |

**结论**：免域名的静态托管里，`github.io` 与 `netlify.app` 在国内可直连。选 GitHub Pages 的额外优势是**零新账号**——仓库本来就在 GitHub 上。

### 3. EdgeOne 为什么境内 401

EdgeOne（腾讯云 Makers）的部署**是成功的**：CLI 返回 `Deploy Success`，域名 `https://web3-dapp-ma5352g7.edgeone.dev`，境外服务器探测返回 `200 OK`。但本机（国内网络）访问同一个 URL：

```
HTTP/1.1 401 Authorization Required
x-debug-has-cookie: false
X-EOP-MSG: eo_time missing
Server: edgeone makers
```

官方错误码文档写得很直白：

> **401 UNAUTHORIZED** — 2.1 非中国大陆网络环境可直接访问，**中国大陆网络环境将返回 401 错误**。

腾讯云开发者社区也有同题问答：*「境外浏览器可以打开平台默认 edgeone.dev 域名；中国大陆手机打开同一默认域名，返回 401 UNAUTHORIZED」*。

**根因**：EdgeOne 在境内节点提供加速时，受《互联网信息服务管理办法》约束，未备案域名不能走境内节点；自带域名又无法备案，于是境内访问被边缘层直接拦掉。**唯一的解法是绑定一个已备案的自定义域名**——与「不备案」的前提直接冲突。

> ⚠️ 这类「部署成功但境内不可见」的坑，只能靠**在目标网络实测**发现。任何宣传语都不能替代本机 curl。

### 4. GitHub Pages 的两个硬约束

选中 GitHub Pages 后，它的限制立刻成为新问题。

#### 约束一：只能挂在仓库子路径下

仓库是 `ImmatureKid/web3`，仓库主页站点是 `ImmatureKid.github.io`，所以项目地址必然是 `https://immaturekid.github.io/web3/`——**多一层 `/web3` 前缀**。

这会打破两处默认假设：

- **Vite 的 `base`**：默认 `'/'`，产物里的资源引用是 `/assets/index-xxx.js`。挂在子路径下时，浏览器会去 `https://immaturekid.github.io/assets/index-xxx.js`（少了 `/web3`）→ **全部 404，白屏**。
- **React Router 的 `basename`**：默认空串，Router 认为自己在根路径。访问 `/web3/login` 时，Router 内部把它当成相对路径去找 `/web3/web3/login` → 路由匹配不上。

**解法：让两者共用同一个来源。** Vite 在构建时会把 `base` 的值注入 `import.meta.env.BASE_URL`，所以只要把 `base` 做成可配置，`main.tsx` 直接读它即可自动对齐：

```ts
// vite.config.ts
base: process.env.BASE_PATH || '/',
```

```tsx
// main.tsx
const basename = import.meta.env.BASE_URL.replace(/\/$/, '')
<BrowserRouter basename={basename}>
```

注意 React Router 的 `basename` **不带尾部斜杠**（`/web3` 而不是 `/web3/`），否则路由匹配会多出一个空段。

而且同一份代码要同时部署到 Vercel（根路径）和 GitHub Pages（子路径），所以 `base` 必须是**按环境变量切换**而不是写死：

| 部署目标 | `BASE_PATH` | 产物里的资源引用 | Router basename |
| --- | --- | --- | --- |
| Vercel / EdgeOne | 不设（默认） | `/assets/xxx.js` | `''` |
| GitHub Pages | `/web3/` | `/web3/assets/xxx.js` | `/web3` |

#### 约束二：不支持重写规则，SPA 深链会 404

React Router 是 `BrowserRouter`，用户直接访问 `/login` 时浏览器会向服务器请求 `/login`。Vercel 有 `rewrites` 规则能把它重写到 `/index.html`，**GitHub Pages 没有任何重写配置**。

标准解法是 `404.html` 兜底：把 `index.html` 复制一份成 `404.html` 放在站点根目录。服务器找不到 `/login` 时返回 `404.html`（内容其实就是首页），浏览器拿到后 React Router 接管，按当前 URL 渲染 `/login` 路由。

```bash
cp apps/web3-dapp/dist/index.html apps/web3-dapp/dist/404.html
```

## 在本项目中的表现

### 改动清单

| 文件 | 改动 |
| --- | --- |
| `apps/web3-dapp/vite.config.ts` | 新增 `base: process.env.BASE_PATH \|\| '/'` |
| `apps/web3-dapp/src/main.tsx` | 新增 `basename` 计算，`<BrowserRouter basename={basename}>` |
| `turbo.json` | `build` 任务加 `env: ["BASE_PATH"]`（严格环境模式下也能透传） |
| `.github/workflows/deploy-github-pages.yml` | 新增：`BASE_PATH=/web3/` 构建 → 复制 `404.html` → 推到 `gh-pages` 分支 |
| `.github/workflows/deploy-edgeone.yml` | 改为**仅手动触发**（境内 401，自动跑只会让 CI 长期挂红） |
| `.gitignore` | 新增 `.edgeone/`（`edgeone login --local` 会在工作区写下含 Token 的凭据文件） |

### 发布链路

```
git push main
    ↓
deploy-github-pages.yml
    ↓ BASE_PATH=/web3/ pnpm build      → 产物资源引用带 /web3/ 前缀
    ↓ cp index.html 404.html             → SPA 深链兜底
    ↓ git push --force ... HEAD:gh-pages → 产物分支（纯产物，无历史包袱）
    ↓
GitHub Pages 自动发布 → https://immaturekid.github.io/web3/
```

### 线上验收（国内网络实测）

| 路径 | 状态码 | 说明 |
| --- | --- | --- |
| `/web3/` | **200** | 首页正常 |
| `/web3/login` | 404 | **状态码是 404 但内容正确**——404.html 回退生效，浏览器侧无感知 |
| `/web3/wallet` `/web3/token` `/web3/aa` `/web3/tools` | 404 | 同上 |
| `/web3/404.html` | 200 | 回退页确实在站点根 |

`/web3/login` 返回的 HTML 里 `<div id="root">` 与 `<script src="/web3/assets/index-xxx.js">` 都在，说明服务端给对了内容；再由 Chrome headless 实际截图确认，登录页（EIP-4361 Sign-In with Ethereum）渲染完整。

## 注意事项 / 坑

### 坑 1：`GITHUB_TOKEN` 不会自动注入到 `run:` 步骤

第一次跑流水线，`git push` 直接失败：

```
remote: Invalid username or token. Password authentication is not supported for Git operations.
fatal: Authentication failed
exit code 128
```

`GITHUB_TOKEN` 虽然是自动生成的 secret，但**不会自动变成 shell 环境变量**，必须显式传：

```yaml
- name: 发布到 gh-pages 分支
  env:
    GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
  run: |
    git push --force "https://x-access-token:${GITHUB_TOKEN}@github.com/${GITHUB_REPOSITORY}.git" HEAD:gh-pages
```

### 坑 2：Pages 要求源分支先存在

用 API 开启 Pages 时报：

```
422 Unprocessable Entity
The gh-pages branch must exist before GitHub Pages can be built.
```

而 `gh-pages` 分支恰恰是流水线创建的 → **死锁**。解法：先让流水线跑一次把分支推上去，再开 Pages；或者直接手动建分支。

### 坑 3：只看状态码会把「回退成功」误判成「部署失败」

GitHub Pages 的 SPA 回退，HTTP 状态码**永远是 404**（它本质上是 404 页面）。只测状态码会以为部署挂了。必须**同时检查响应内容**：

```bash
curl -s "$base/login" | grep -q 'id="root"' && echo "回退生效"
```

### 坑 4：PowerShell 下 `curl.exe -d '{...}'` 会把 JSON 引号吃掉

调 GitHub API 时用 `curl.exe -d '{"source":{...}}'` 得到 `400 Problems parsing JSON`。改用 `Invoke-RestMethod` + `ConvertTo-Json` 才正确：

```powershell
$b = @{ source = @{ branch = "gh-pages"; path = "/" } } | ConvertTo-Json -Depth 5
Invoke-RestMethod -Method Post -Uri ".../pages" -Headers $h -Body $b -ContentType "application/json"
```

### 坑 5：`git push` 到 github.com 会被随机 reset

本机实测连续 5 次 `Connection was reset` / `Failed to connect to server port 443`，第 6 次才成功；而 `api.github.com` 全程正常。**API 通不代表 git 协议通**，两者走的是不同的接入路径。做法是带退避的重试循环，并以 `$LASTEXITCODE` 与远端 hash 变化判定成功，不看终端有没有红色字。

### 坑 6：EdgeOne「部署成功」≠「国内可见」

`edgeone makers deploy` 返回 `Deploy Success`、境外访问 200，但境内 401。如果只看部署日志就宣布「搞定」，会浪费一整轮。**平台合规策略只能在目标网络实测发现。**

### 坑 7：`.edgeone/auth.json` 不能进版本库

`edgeone login --local` 会把登录凭据写到工作区的 `.edgeone/auth.json`（含 API Token）。必须加进 `.gitignore`。

### 坑 8：部署流水线本身还会出岔子

给 Pages 流水线加上 `environment: github-pages`（为了拿「Deployed to」卡片）后，遇到过两个与部署内容无关的坑：环境分支策略把 job 在第一步就拒掉；step 级 `if` 里用了 `secrets` context 导致整个 workflow 文件校验失败（run 0 秒、无 step、run 名字变成文件路径）。排查过程与修法见 [笔记 028](./028-ci-visualization-job-summary-and-deployment-card.md)。

## 小结

1. **选托管平台前，先在目标网络实测**。本项目实测结论：`github.io` ✅ / `netlify.app` ✅ / `vercel.app` ❌ / `edgeone.dev` 401 ❌。宣传语一律不作数。
2. **「部署成功」和「用户能访问」是两件事**，中间的差可能是网络干扰，也可能是平台合规策略，靠状态码区分：`000` 是网络层，`401` 是应用层。
3. **GitHub Pages 挂子路径必须改两处**：`base`（资源引用）和 `basename`（路由匹配），且要让它们共用 `import.meta.env.BASE_URL` 这一个来源，避免手工同步出错。
4. **GitHub Pages 没有重写规则**，`cp index.html 404.html` 是 SPA 深链的标准解法；注意此时 HTTP 状态码是 404，验证要看内容不看状态码。
5. **`GITHUB_TOKEN` 要显式 `env:` 注入**，`gh-pages` 分支要先于 Pages 站点存在，两者有先后依赖。
6. **国内可直连 + 免域名 + 免备案**这个组合，GitHub Pages 是目前实测最省事的答案；Vercel / EdgeOne 保留作为境外镜像与备案后的备用通道。

> 相关笔记：[026（Vercel Git 集成与国内访问）](./026-vercel-git-integration-and-cn-access.md)、[024（预览部署流水线）](./024-preview-deploy-vercel-github-actions.md)
