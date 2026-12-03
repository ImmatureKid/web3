# 028. 流水线进度可视化：Job Summary 验收面板、Environment 部署卡片与本地实时跟随

## 一句话结论

GitHub Actions 的「进度」其实是**两层**：**正在跑的每一步**看 run 页面的步骤时间轴（平台自带，不用配置），**跑完之后到底成没成**看我们自己写进 `$GITHUB_STEP_SUMMARY` 的 Markdown 面板——本项目把它做成了「部署验收表」（线上地址 + 逐条路由的 HTTP 码与内容校验）；再往上还有仓库首页的 **Environment 部署卡片**、commit/PR 上的 **check 状态**、README 里的**徽章**，以及本地用 `gh run watch` 实时跟随。

## 问题背景

原话：

> 「流水线运行的时候 有没有地方可以看可视化的进度」

当时的现状是：部署结果只能靠两处确认——一是翻 Actions 日志找 URL，二是手动 `curl` 线上地址。而且一旦流水线**在第一步就被拒**（连 step 都没跑起来），run 页面上几乎没有任何线索，只能靠猜。

所以这轮的目标有两个：

1. **把「结果」可视化**：部署完自动给一张表，不用人肉翻日志、不用手动 curl。
2. **把「失败」可视化**：失败原因要能从 run 页面一眼看出，而不是一个 0 秒的空白 run。

## 原理

### 1. GitHub Actions 的七个可观测层次

| 层次 | 载体 | 谁写的 | 本项目用在哪 |
| --- | --- | --- | --- |
| 步骤时间轴 | run 页面左侧步骤列表 + 实时日志 | 平台自带 | 所有 workflow |
| Job Summary | run 页面底部 Summary 面板 | **你写的**（`$GITHUB_STEP_SUMMARY`） | 部署验收表、预览地址 |
| Environment 卡片 | 仓库首页 / commit 页的「Deployed to」 | `environment:` 声明 + 平台 | `github-pages` 环境 |
| check / commit status | PR 页的红绿勾、commit 页状态 | 平台自动 | `CI`、`Deploy GitHub Pages` |
| 徽章 | README 顶部的 SVG | 一个 URL，无需额外配置 | CI / Pages Deploy |
| Deployment 记录 | `GET /repos/{o}/{r}/deployments` | 平台自动 | 部署审计 |
| 本地实时跟随 | `gh run watch <id>` | `gh` CLI | 调试期最常用 |

关键点：**前两层是「平台给的事实」，第三层开始是「你主动声明的产物」**。想要可读性，就得自己往 Summary 里写 Markdown。

### 2. Job Summary 的机制

GitHub Actions 给每个 step 注入一个环境变量 `$GITHUB_STEP_SUMMARY`，它是一个**文件路径**。往这个文件里写的内容会被追加到 run 页面底部的 Summary 面板，支持 Markdown（表格、代码块、emoji 都行）。

最常见的两种用法：

```bash
# 用法 A：printf 一次成型（推荐，避免转义地狱）
{
  echo "### 🚀 部署成功"
  echo ""
  echo "| 路由 | HTTP | 内容校验 |"
  echo "| --- | --- | --- |"
  printf "%b" "$ROWS"
} >> "$GITHUB_STEP_SUMMARY"
```

```yaml
# 用法 B：Markdown 里要出现反引号、行内代码，用 \` 转义
echo "| 提交 | [\`${GITHUB_SHA:0:8}\`](...) |"
```

要点：

- **管道符要转义**：表格单元格里的 `|` 会截断列，要写成 `\|`。
- **`\n` 在 `echo` 里不会自动换行**：要么用 `echo` 多行拼接，要么用 `printf "%b"` 让它解释转义。
- **Summary 属于 step 级别**：哪个 step 写的，就出现在哪个 job 的 Summary 里；多个 step 写的会**从上到下追加**。
- **写失败不会让 step 失败**：Summary 只是文件追加，写错了不影响 exit code。

### 3. Environment 与「Deployed to」卡片

在 job 上声明：

```yaml
environment:
  name: github-pages
  url: ${{ steps.publish.outputs.url }}
```

GitHub 会在仓库首页和对应 commit 页显示一张 **「Deployed to github-pages」** 卡片，点击直达 `url`。这比在 README 里硬写一个可能过期的地址更好——地址变了卡片跟着变。

但 environment 有一个**准入规则**：`deployment_branch_policy`。默认的 `github-pages` 环境通常是「仅受保护分支」，而本项目的主分支是 `main`（不是 `protected`），一旦声明了 environment 又没把 `main` 放进去，就会被**在第一步直接拒掉**：

```
Branch "main" is not allowed to deploy to github-pages due to environment protection rules
```

### 4. 本地实时跟随

```bash
gh run list --limit 5              # 看最近几条
gh run watch <run-id> --interval 10 # 实时跟随，日志直接刷在终端
gh run view <run-id>                # 看失败在哪个 step
```

## 在本项目中的表现

### 各流水线现在各产出什么

| Workflow | 触发 | 可视化产物 |
| --- | --- | --- |
| `ci.yml` | push / PR | check 状态（PR 页红绿勾）+ README 的 `CI` 徽章 |
| `deploy-github-pages.yml` | push `main` / 手动 | **Summary「🚀 部署成功」+ 六条路由自检表** + **Environment「Deployed to github-pages」卡片** + README 的 `Pages Deploy` 徽章 |
| `preview-deploy.yml` | PR / 非 `main` 分支 push / 手动 | PR 评论「🚀 预览环境已就绪」+ Summary「预览环境已就绪」 |
| `deploy-edgeone.yml` | 仅手动 | Summary 提示「去 Makers 控制台看域名」 |

### 部署验收表长什么样

`deploy-github-pages.yml` 的「等待发布并验收」step 在推完 `gh-pages` 后，轮询 CDN 直到首页 200，再逐条打表：

| 路由 | HTTP | 内容校验 |
| --- | --- | --- |
| `/` | 200 | ✅ 正常 |
| `/login` | 404 | ✅ 正常 |
| `/wallet` | 404 | ✅ 正常 |
| `/token` | 404 | ✅ 正常 |
| `/aa` | 404 | ✅ 正常 |
| `/tools` | 404 | ✅ 正常 |

> 深层路由 HTTP 404 属正常现象：GitHub Pages 不支持重写规则，本项目用 `404.html` 兼顶 SPA 深链，**看内容不看状态码**。

这张表的价值是：**它把「部署成功」和「线上真的能用」区分开了**。HTTP 404 但内容校验 ✅，说明 `404.html` 兜底生效；如果哪天 base 配错导致资源 404，`id="root"` 还在但 JS 加载失败，表格里的「内容校验」会变成 ❌，能立刻定位。

### 本轮实测结果

修完两个故障后（见下节），本次 run 的最终状态：

| Workflow | 结论 |
| --- | --- |
| `CI` | ✅ success |
| `Deploy GitHub Pages` | ✅ success |
| `pages build and deployment` | ✅ success |
| `Deploy EdgeOne` | 不再出现 error run（文件校验通过，push 不触发它） |

线上复验：`/` → 200，`/login` `/wallet` `/token` `/aa` `/tools` → 404 但内容含 `id="root"` 且资源引用带 `/web3/assets/` 前缀，符合预期。

## 注意事项 / 坑

### 坑 1：`secrets` context 不能用在 step 的 `if` 里 → 整个 workflow 文件校验失败

原写法：

```yaml
- name: 部署到 EdgeOne
  if: ${{ secrets.EDGEONE_API_TOKEN != '' }}   # ❌
```

后果不是「这个 step 被跳过」，而是**整个 workflow 文件校验不通过**。GitHub 照样会创建一个 run，但：

- run 耗时 **0 秒**；
- run 页面里**一个 step 都没有**；
- 报错只有一句 `This run likely failed because of a workflow file issue`；
- **run 的名字显示成文件路径**（`.github/workflows/deploy-edgeone.yml`）而不是 `name:` 里写的名字。

最后这条是最好的识别特征：正常情况下 API 返回的 `name` 是你写的 `name:`，一旦变成路径，说明**这个 workflow 文件根本没被解析成功**，跟你这次提交的代码逻辑毫无关系。

正确写法——把 secret 传进 env，在 shell 里判断：

```yaml
- name: 部署到 EdgeOne
  env:
    EDGEONE_API_TOKEN: ${{ secrets.EDGEONE_API_TOKEN }}
    EDGEONE_PROJECT: ${{ secrets.EDGEONE_PROJECT }}
  run: |
    if [ -z "$EDGEONE_API_TOKEN" ] || [ -z "$EDGEONE_PROJECT" ]; then
      echo "未配置 EDGEONE_API_TOKEN / EDGEONE_PROJECT，跳过部署。"
      exit 0
    fi
    npx -y edgeone@latest makers deploy ...
```

### 坑 2：environment 的分支策略会把部署**在第一步就拒掉**

现象：

```
Branch "main" is not allowed to deploy to github-pages due to environment protection rules
```

原因是 `github-pages` 环境的 `deployment_branch_policy` 处于「仅指定分支」模式，但白名单是空的：

```json
{ "protected_branches": false, "custom_branch_policies": true }
```

`protected_branches: false` 表示**受保护分支也不放行**（本项目的 `main` 不是 protected），`custom_branch_policies: true` 表示「只放行白名单里的分支」，而白名单为空 → **任何分支都不许部署**。

修复（放行 `main`）：

```http
POST /repos/{owner}/{repo}/environments/{env}/deployment-branch-policies
{ "name": "main", "type": "branch" }
```

> ⚠️ 一个不对称之处：想直接改 `deployment_branch_policy`（比如切成「所有分支」）要用 `PATCH /environments/{env}`，**classic PAT 会返回 404（权限不足）**；而上面的 `POST` 添加分支策略用同一个 token 却能成功。卡住时优先用「加白名单分支」这条路。

也可以在 UI 上改：**Settings → Environments → github-pages → Deployment branches and policies → Add main branch**。

### 坑 3：加了 `environment:` 之后，失败会「看起来什么都没做」

因为 environment 的准入检查发生在 **job 启动前**，一旦被拒，run 页面只有一个红色叉，**连 `actions/checkout` 都不会执行**。排查这类问题时，先看 run 页面的 step 数量：0 个 step = job 根本没开始（环境/权限/并发层面被拒），不是脚本本身出错。

### 坑 4：`gh` CLI 的两个环境问题

- `gh auth login --with-token` 会要求 **`read:org` scope**，普通 PAT 会被拒（`missing required scope 'read:org'`）。绕过办法是直接用环境变量 `GH_TOKEN=<token>` 调用 `gh`，不需要登录态文件。
- Windows 上 `winget` 刚装完的 `gh` 不在当前 PATH 里，报 `无法将"gh"项识别为 cmdlet`；用绝对路径 `C:\Program Files\GitHub CLI\gh.exe` 即可。

### 坑 5：Summary 表格里的 `|` 和 `\n`

单元格内容含 `|` 会多切一列（本项目表格里所有路径都加了反引号，天然规避）；`\n` 在 `echo` 里是字面量，得靠 `printf "%b"` 或多次 `echo`。

### 坑 6：`git push` 到 github.com 会被随机 reset

本机实测连续 5 次 `Connection was reset`，第 6 次才成功，而 `api.github.com` 全程正常。推送一律用**带退避的重试循环**，并用 `$LASTEXITCODE` + 远端 hash 判定成功。（详见 [027](./027-cn-accessible-static-hosting-and-github-pages.md) 坑 5）

### 坑 7：GitHub API 在 PowerShell 下的 JSON 引号

`curl.exe -d '{...}'` 会被 PowerShell 吃引号导致 `400 Problems parsing JSON`；改用 `Invoke-RestMethod` + `ConvertTo-Json`。同理 `PATCH` 的 body 建议用**单引号包裹的原始 JSON 字符串**，避免 `ConvertTo-Json` 把布尔值变成字符串。

### 坑 8：`gh run view` 的 ANNOTATIONS 段会报「Node.js 20 is deprecated」

流水线成功，但 run 页面的 Annotations 里挂着一黄条：

```
! Node.js 20 is deprecated. The following actions target Node.js 20 but are being
  forced to run on Node.js 24: actions/checkout@v4, actions/setup-node@v4,
  pnpm/action-setup@v4
```

注意这里的 Node 20 指的是 **action 自身的 runtime**，不是我们装的 Node 版本。GitHub runner 已停止支持 node20 runtime，会强制把它抬到 node24。

判断某个 action 版本跑在什么 runtime 上，看它 `action.yml` 里的 `using:` 字段：

```bash
curl -s https://raw.githubusercontent.com/actions/checkout/v4/action.yml | grep using:   # node20
curl -s https://raw.githubusercontent.com/actions/checkout/v5/action.yml | grep using:   # node24
```

实测结果：`checkout` 与 `pnpm/action-setup` 的 v4→v5 就是 node20→node24 的分界；`setup-node` 是 composite action，`action.yml` 里没有 `using:` 字段，要看它的 release note。

本项目把 `deploy-github-pages.yml` 与 `deploy-edgeone.yml` 的 v4 升到 v5（与 `ci.yml` / `preview-deploy.yml` 对齐）后，告警消失。**顺带说明**：`actions/upload-artifact` v7、`actions/github-script` v8 本来就是 node24，不需要动。

## 小结

1. **「实时过程」不用自己造**：run 页面的步骤时间轴和实时日志是平台自带的，够用。
2. **「结果」必须自己写**：往 `$GITHUB_STEP_SUMMARY` 追加 Markdown，就是唯一能定制的结果面板。本项目用它做「部署验收表」，把「部署成功」和「线上可用」区分开。
3. **`environment:` 是拿「Deployed to」卡片的方式**，但它自带分支准入；`main` 不在白名单里会让 job **在第一步就被拒**，run 页面 0 个 step。
4. **`secrets` 不能写在 step 的 `if` 里**，那会让整个 workflow 文件校验失败，表现为 0 秒、无 step、run 名字变成文件路径的空白 run。
5. **run 名字变成文件路径 = 文件没解析成功**，这是最快的排障信号，别去查业务逻辑。
6. **本地调试用 `gh run watch`**，Windows 上注意 `gh.exe` 的绝对路径和 `GH_TOKEN` 传参方式（`gh run watch` 官方注明不支持 fine-grained PAT，因为拿不到 `checks:read`）。

> 相关笔记：[027（国内可直连托管选型与 GitHub Pages 子路径部署）](./027-cn-accessible-static-hosting-and-github-pages.md)、[024（预览部署流水线）](./024-preview-deploy-vercel-github-actions.md)、[026（Vercel Git 集成与国内访问）](./026-vercel-git-integration-and-cn-access.md)
