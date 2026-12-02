# 部署到 EdgeOne Pages（国内可直连，免备案）

> 这份文档是**操作手册**：如何在没有域名、不做 ICP 备案的前提下，
> 把本项目部署到一个**国内网络能直接打开**的地址上。
>
> 背景与原理见 [笔记 026](./course/026-vercel-git-integration-and-cn-access.md)。

---

## 为什么需要它

Vercel 的 `*.vercel.app` 在国内会被干扰（DNS 污染 / SNI 阻断），
**部署本身是好的，只是打不开**。面试官点不开简历里的链接，比没有链接更减分。

EdgeOne Pages（腾讯云）的取舍：

| 维度 | 情况 |
| --- | --- |
| 费用 | 免费版够用 |
| 备案 | **不需要**（选「全球可用区（不含中国大陆）」） |
| 自带域名 | 平台分配固定项目域名，无需自己买 |
| HTTPS | 自动签发 |
| 国内访问 | 可直连（走海外节点，比 `vercel.app` 稳） |
| 构建方式 | ① 控制台导入 Git 仓库 ② 直接上传产物 |

> **本项目采用 ② 直接上传产物**：EdgeOne 的构建服务器在国内，
> 拉 GitHub 源码经常超时。改成「GitHub Actions 构建 → 只上传产物」，
> 构建环节留在能访问 GitHub 的服务器上，最稳。

---

## 一次性准备（约 15 分钟）

### 第 1 步：注册腾讯云账号

打开 <https://console.cloud.tencent.com/edgeone/makers>，用微信 / QQ 扫码登录即可，
**不需要企业认证**，免费版个人账号直接可用。

### 第 2 步：创建「直接上传」类型项目

控制台 → **创建项目** → 场景选 **「直接上传」（Direct Upload）**。

> ⚠️ **必须选「直接上传」**。`edgeone makers deploy` 官方说明写得很明确：
> 「To use an existing project, it must be of the direct upload type.」
> 如果选了「导入 Git 仓库」，CLI 部署会失败。

项目名建议 `web3-dapp`（记下来，后面要用）。

### 第 3 步：生成 API Token

项目页面 → **设置 / API Token** → 新建 → 复制保存。

Token 只在创建时完整显示一次，**立刻存到 GitHub Secret**（下一步就是干这个的）。

### 第 4 步：配 GitHub 仓库 Secret

仓库 → **Settings → Secrets and variables → Actions** → **New repository secret**，建两个：

| Name | Value |
| --- | --- |
| `EDGEONE_API_TOKEN` | 第 3 步复制的 Token |
| `EDGEONE_PROJECT` | 第 2 步的项目名，如 `web3-dapp` |

> 🔐 **Token 只进 Secret，不进代码、不进文档、不进聊天记录。**

---

## 部署

推 `main` 即触发（workflow：`.github/workflows/deploy-edgeone.yml`）：

```bash
git push origin main
```

或者手动触发：Actions → **Deploy EdgeOne** → **Run workflow**。

流程：

```
checkout → pnpm install → pnpm build → 拷贝 edgeone.json → edgeone CLI 上传
```

CLI 命令等价于：

```bash
npx -y edgeone@latest makers deploy apps/web3-dapp/dist \
  --name "$EDGEONE_PROJECT" \
  --token "$EDGEONE_API_TOKEN" \
  --area overseas \
  --env production
```

| 参数 | 含义 |
| --- | --- |
| `--name` | 项目名，不存在则创建，存在则更新 |
| `--token` | API Token（CI 非交互环境必需） |
| `--area overseas` | **加速区域**：海外节点 = 免备案。改成 `global` 则走含大陆节点，自定义域名需备案 |
| `--env production` | 部署到生产环境（`preview` 是预览环境） |

---

## 拿到项目域名

部署成功后，控制台 → 项目 → **域名管理**，会看到平台分配的**固定项目域名**，
形如 `https://<项目名>-<hash>.edgeone.app`。

**每次新部署都能通过同一个项目域名访问到最新内容**，所以这个地址可以直接写进简历——
它不会像 Vercel 预览地址那样每次都变。

把这个地址同步到三处：

1. 仓库 **Settings → 主页（Homepage）** 字段
2. `README.md` 顶部的「在线体验」和徽章
3. 简历上的 Demo 链接

---

## 验证清单

| 检查项 | 怎么验 |
| --- | --- |
| 首页能打开 | 浏览器访问项目域名 |
| 深层路由不 404 | 访问 `<域名>/login`、`<域名>/aa` |
| 静态资源正常 | 页面不白屏，Network 里 `/assets/*.js` 全 200 |
| 内容是最新 | 页脚 / 导航栏与本地一致 |
| HTTPS 正常 | 地址栏是 🔒，无证书告警 |

> 如果 `/login` 直接访问 **404**（首页却正常）：
> 说明 SPA 回退规则没生效。去控制台项目 → **路由 / 重写规则**，
> 手动加一条 `/* → /index.html`。仓库里的 `edgeone.json` 已经声明了这条规则，
> 若平台没读取到（不同上传方式行为可能不同），以控制台配置为准。

---

## 备选：控制台「导入 Git 仓库」模式

不写 workflow、让 EdgeOne 自己构建也行：

控制台 → 创建项目 → 选 **「导入 Git 仓库」** → 授权 GitHub → 选 `ImmatureKid/web3` →
构建配置填：

| 项 | 值 |
| --- | --- |
| 包管理器 | pnpm |
| 安装命令 | `pnpm install --frozen-lockfile` |
| 构建命令 | `pnpm turbo run build --filter=@web3/dapp` |
| 输出目录 | `apps/web3-dapp/dist` |

**但它有两个坑**：

1. **构建服务器在国内，拉 GitHub 源码经常超时**（本次项目的 CI 就在 GitHub 上跑，能访问 GitHub）
2. `edgeone.json` 需要在**仓库根目录**且项目类型要匹配

所以本项目选了「CI 构建 + 直接上传」。

---

## FAQ

**Q：EdgeOne 的免费版有额度限制吗？**
有（存储 / 带宽 / 构建次数），个人项目量级完全够用。

**Q：能用 EdgeOne 部署后端 / Edge Functions 吗？**
可以，`edgeone makers` 支持 Functions。但本项目是纯静态 SPA，用不上。

**Q：Vercel 还要留着吗？**
留着有价值：它验证了「Git 集成自动部署」这条链路，是简历上能讲的工程实践。
两套并行互不干扰——Vercel 走 `main` 自动部署，EdgeOne 走 `deploy-edgeone.yml`。
