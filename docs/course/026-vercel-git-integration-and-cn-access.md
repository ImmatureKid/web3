# 026. 推 main 就自动部署——Vercel Git 集成打通，以及「国内连不上 vercel.app」到底怎么回事

## 一句话结论

Vercel GitHub App 装好后，推 `main` 会自动触发生产部署（实测 commit status 出现 `Vercel | success`）；
但 `*.vercel.app` 在国内被干扰是**网络层问题**，跟部署成功与否无关——
想在国内直连需要国内 CDN（要备案），不想备案就只能接受「线上要代理、本地完全够用」。

---

## 问题背景

上一轮把预览部署跑通了（`preview-deploy.yml` 手动 dispatch → `vercel deploy --prebuilt`），
但生产部署一直没动静：推 `main` 什么都不会发生。

排查后发现两件事叠在一起：

1. **Vercel 项目连错了仓库**——`Settings → Git` 里连的是 `ImmatureKid/qwer`
   （一个当天新建、只有一条 Initial commit 的空仓库），
   而代码其实在 `ImmatureKid/web3`。Vercel 监听的是 `qwer` 的 push，`web3` 自然毫无反应。
2. **国内网络根本连不上 `*.vercel.app`**——本机 `curl` 一律返回 `HTTP 000`，
   连部署成功页都打不开，一度以为是部署挂了。

---

## 原理

### 一、Vercel Git 集成是怎么工作的

Vercel 靠 **GitHub App** 感知仓库事件，链路是：

```
你 push 到 main
   ↓  GitHub 触发事件
Vercel 的 GitHub App 收到 webhook
   ↓  按项目配置拉代码、跑构建
Vercel 边缘节点部署产物
   ↓  回写 GitHub
commit status 上多出一条 context = "Vercel"
```

**GitHub App 是「授权」而非「安装」**：App 装在你的 GitHub 账号上，
但**每个项目单独指定连哪个仓库**。这就是为什么 App 装了、页面显示 `Connected`，
`web3` 仓库却毫无动静——它连的是另一个仓库。

### 二、为什么国内连不上 `*.vercel.app`

不是 DNS 解析不了（域名能解析），而是**中间链路被做了手脚**，典型有三种：

| 手段 | 表现 | 特征 |
| --- | --- | --- |
| **DNS 污染** | 解析到黑洞 IP / 台湾某段 IP | `nslookup` 结果和权威解析不一致 |
| **SNI 阻断** | 域名能解析，TLS 握手被 RST | `curl -v` 停在 `TLS handshake`，报 `Connection reset by peer` |
| **IP 段限速** | 能连上但极慢 | `ping` 通、`tracert` 丢包严重 |

你遇到的基本是前两种的组合。

**为什么自定义域名会好一些？**
干扰规则通常匹配 `vercel.app` 这个**域名字符串**或 Vercel 的 **IP 段**。
换成你自己的域名后，TLS 的 SNI 字段里是**你的域名**，字符串匹配不上 → 大概率能直连。
（速度还是绕海外节点，慢但能用。）

**但要真正快，就得用国内 CDN**——而国内 CDN 的硬性前提是 **ICP 备案**。

### 三、仓库里 `vercel.json` 的优先级

Vercel 项目的构建配置有两个来源：

```
Vercel Dashboard 的设置   ← 优先级更高（会覆盖）
        ↓ 没设置时
仓库里的 vercel.json       ← 跟着代码走，团队共享
```

本项目已经在 `vercel.json` 里写全了：

```json
{
  "framework": "vite",
  "installCommand": "pnpm install --frozen-lockfile",
  "buildCommand": "pnpm turbo run build --filter=@web3/dapp",
  "outputDirectory": "apps/web3-dapp/dist",
  "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }]
}
```

好处是**不用在后台点一遍，配置跟着代码走**，换机器、换项目、换人都一致。

> ⚠️ 但注意：如果你在 Dashboard 上手填过 Build 配置，它会**覆盖** `vercel.json`。
> 尤其 `Output Directory` 填成根 `dist`（而不是 `apps/web3-dapp/dist`），
> monorepo 项目会部署出一堆 404。

---

## 在本项目中的表现

### 一、自动部署打通的实测证据

```bash
git commit --allow-empty -m "chore: 验证 Vercel Git 集成自动部署"
git push origin main
# → 28ba7ce
```

**1. GitHub Actions（CI 独立跑）**

```
CI | completed | success | push | sha=28ba7ce
```

**2. Vercel 自动部署（Git 集成独立跑）**

```
GET /repos/ImmatureKid/web3/commits/28ba7ce/status
  total=1  state=success
  context : Vercel
  state   : success
  desc    : Deployment has completed
  target  : https://vercel.com/qwer-9def/qwer/8uL81CxcxtJnH5b4iywQYYne8iR4
```

两条链路**互不干扰**，并行跑完。

### 二、生产域名是 `qwer-qwer-9def.vercel.app`

**命名规律**：

```
生产域名 = <project>-<team-slug>.vercel.app
预览域名 = <project>-<hash>-<team-slug>.vercel.app
```

本项目 `project = qwer`、`team-slug = qwer-9def`：

| 候选 | 实测 |
| --- | --- |
| `qwer-qwer-9def.vercel.app` | ✅ **200** |
| `qwer-9def.vercel.app` | 404 |
| `qwer.vercel.app` | 404 |

> ⚠️ **`qwer.vercel.app` 是别人的项目。**
> Vercel 的项目名全局唯一，`qwer` 这种烂大街的名字早被占。
> 访问别人的 `qwer.vercel.app` 会 404，或者更糟——显示一个跟你完全无关的站点。
> **域名要以 Dashboard → Deployments 里最新那条部署显示的为准，不要靠猜。**

### 三、`deployment_status` 开关的影响

`Settings → Git` 里那三个 Events 开关（Pull Request Comments / Commit Comments /
**deployment_status Events**）控制 Vercel 往 GitHub 回写什么。

本次实测（`deployment_status Events` 处于**关闭**状态）：

```
GET /deployments     → 0      （没写 deployment 记录）
GET /environments    → 空     （没建 environment）
GET /commits/main/status → 1 条，context = "Vercel"   （写了 commit status）
```

**结论**：即使这个开关关着，Vercel 依然会写 commit status，
所以**判断自动部署有没有生效，查 commit status 就够了**，不必强求 `/deployments` 非空。

### 四、本机测不动线上 ≠ 部署失败

本机 `curl https://*.vercel.app` 一律 `HTTP 000`（DNS 污染 + SNI 阻断），
但以下路径都通：

| 工具 | 用途 |
| --- | --- |
| `api.hackertarget.com/httpheaders/?q=<url>` | 从境外服务器取真实响应头 |
| `image.thum.io/get/width/1200/<url>` | 从境外服务器截图 |

实测拿到：

```
/assets/web3-CZP0UzW8.js → 200  application/javascript; charset=utf-8
```

而且**线上 chunk 名与本地 `dist` 完全一致**（都是 `web3-CZP0UzW8.js`）
→ 说明 CI 与本地构建产物**逐字节相同** → 本地的「只有一份 wagmi」结论可以直接迁移到线上。

### 五、本地才是功能最全的环境

| 场景 | 本地 `pnpm dev` | 线上 |
| --- | --- | --- |
| 热更新 | ✅ | ❌ |
| `import.meta.env` 读取 | ✅ 读本地 `.env` | 读 Vercel 上的 Environment Variables |
| 行情源 / RPC 覆盖 | ✅ 本地可配 | 只能靠后台配 |
| WalletConnect | 需本地 `.env` | 需 Vercel Environment Variables |

### 六、`qwer` 临时仓库的由来与清理

`ImmatureKid/qwer` 这个仓库看起来莫名其妙（域名里带 qwer、仓库名也叫 qwer），来历如下：

| 时间 | 发生了什么 |
| --- | --- |
| 2026-12-02 06:58 | 在 <https://vercel.com/new> 上导入项目，Vercel 问「放哪个 GitHub 仓库」，于是**新建了一个 `qwer` 仓库**并把当时的代码快照推了进去（唯一一条 commit：`Initial commit / Created from https://vercel.com/new`，committer 是 `Vercel Commit`） |
| 之后 | 代码继续在 `ImmatureKid/web3` 里演进，Vercel 的 Git 集成也**改连到了 `web3`**（就是上面「坑 3」那次 Disconnect → 用现有项目重连） |
| 现在 | `qwer` 仓库就是个**没人再用的孤儿快照**，随时可以删 |

**实测验证它确实是子集**（删之前先对两个仓库的文件树做差集）：

```
qwer files=158   main files=179
ONLY_IN_QWER=0      ← qwer 里的每个文件在主仓库里都有
```

所以删掉它**不会丢任何代码**。

**删除对 Vercel 的影响：无。** 因为：

- Vercel 的 Git 集成指向的是 `ImmatureKid/web3`，不监听 `qwer`；
- Vercel 的**项目名**和**团队 slug** 存在 Vercel 侧（`project = qwer`、`team-slug = qwer-9def`），
  跟 GitHub 上那个同名仓库毫无关系——删了仓库，生产域名 `qwer-qwer-9def.vercel.app` **一个字都不会变**。

**怎么删：**

- 网页端：`https://github.com/ImmatureKid/qwer/settings` → 底部 **Danger Zone** → **Delete this repository** → 输入 `qwer` 确认。
- API：`DELETE /repos/{owner}/{repo}`，但需要 **`delete_repo` scope**。

> ⚠️ **classic PAT 的 `repo` scope 不包含删除仓库的权限**。用只勾了 `repo` 的 token 调 DELETE 会得到
> `403 {"message":"Must have admin rights to Repository."}`——报错文案说的是「需要 admin 权限」，
> 但实际上仓库权限已经是 admin（`permissions.admin = true`），真正缺的是 **scope**。
> `gh secret list` / `gh api -i user` 的 `X-OAuth-Scopes` 头能直接看到当前 token 有哪些 scope。

---

## 注意事项 / 坑

**坑 1：App 装了 ≠ 生效，要看「连的是哪个仓库」。**
`Settings → Git` 页面第一屏就是答案。显示的仓库名必须和你的代码仓库**一字不差**。

**坑 2：`/deployments` 为 0 不代表没部署。**
先查 commit status（`/commits/<sha>/status`），那里才有 Vercel 的 context。

**坑 3：改连接时小心「新建项目」。**
`Disconnect` 后重新连，弹窗会问「用什么设置创建项目」，
**必须选「使用现有项目」**，否则会多出一个 Vercel 项目，域名又变一个。

**坑 4：`Output Directory` 在 monorepo 里必须带包路径。**
本项目是 `apps/web3-dapp/dist`，不是 `dist`。

**坑 5：`preview-deploy.yml` 的 `branches-ignore: main`。**
推 main 不会触发预览部署（避免和 Git 集成的生产部署打架），只跑 `ci.yml`。
两条 workflow 各管一段，**推 main = CI 跑一遍 + Vercel 自动生产部署**。

**坑 6：本机 000 ≠ 线上 404 ≠ 部署失败。**
三个状态含义完全不同：

```
000 → 你本机网络被干扰（境外服务器测是 200）
404 → 服务器真的没有（域名指错 / 产物没部署上）
200 → 正常
```

**坑 7：国内访问的三个现实选项**（都不完美）：

| 方案 | 成本 | 需备案 | 国内体验 |
| --- | --- | --- | --- |
| 继续用 Vercel + 代理 | 0 | 否 | 需代理 |
| 自定义域名指向 Vercel | 域名 60~80 元/年 | 否 | 能直连但慢 |
| EdgeOne Pages（腾讯云） | 0 | 否（用海外节点） | 国内可直连，优于 Vercel |
| 国内 CDN（阿里云/腾讯云） | 域名 + 服务器 | **要** | 最快 |

**不想备案 + 没有域名** → 现实答案是 **EdgeOne Pages**（腾讯云的 Pages 产品，
GitHub 仓库直连部署，体验和 Vercel 几乎一致，国内可直连控制台）。
但它的构建服务器在国内，拉 GitHub 源码偶尔超时，稳妥做法是加一个 Gitee 镜像。

**坑 8：`vercel.json` 里的 `rewrites` 不能替代静态资源兜底。**
Vercel 的 `rewrites` 在**文件系统检查之后**才生效，
所以 `/assets/xxx.js` 会优先命中真实文件，`/login` 这种 SPA 路由才回退到 `index.html`。
顺序反了会导致所有 JS 404。

**坑 9：删仓库需要的 `delete_repo` scope 不在 `repo` 里。**

`DELETE /repos/{owner}/{repo}` 报 `403 Must have admin rights to Repository.` 时，先看仓库的
`permissions.admin` 是不是 `true`——是 `true` 还报错，那就是 **scope 不够**：
classic PAT 勾了 `repo` 也不含删除仓库（那是单独的 `delete_repo`）。
最快的办法是走网页端 Danger Zone；或者新建一个勾上 `delete_repo` 的 classic PAT 调 API。

---

## 小结

| 问题 | 答案 |
| --- | --- |
| 推 main 怎么自动部署？ | 装 Vercel GitHub App + 在 `Settings → Git` 连对仓库 + `Settings → Git Commits` 里 Production Branch 设为 `main` |
| 怎么确认生效？ | `GET /repos/<owner>/<repo>/commits/<sha>/status` 里有 `context = Vercel` 且 `state = success` |
| 生产域名怎么确定？ | `Dashboard → Deployments` 最新那条显示的地址；规律是 `<project>-<team-slug>.vercel.app` |
| 国内连不上怎么办？ | 是网络干扰不是部署问题。自己看 → 直接本地 `pnpm dev`；要线上直连 → 自定义域名或 EdgeOne Pages |
| 构建配置放哪？ | 放仓库 `vercel.json`，跟着代码走；Dashboard 里的同名设置会覆盖它，要保持一致 |
| `qwer` 仓库能删吗？ | 能。它只是 `vercel.com/new` 导入时留下的代码快照（158 个文件全是主仓库的子集），且 Vercel Git 集成早已改连 `web3`——删掉不影响自动部署，也不影响 `qwer-qwer-9def.vercel.app` 这个域名 |
