# 032. Secrets 从哪来——三级作用域、加密存储与注入机制

> **一句话结论**：secrets 有三个来源——**你自己配的**（网页端或 `gh secret set` 写入）、**GitHub 自动注入的**（`GITHUB_TOKEN`）、**第三方平台签发的**（Vercel / EdgeOne 的令牌）；它们被 GitHub 用仓库公钥**加密成密文存储**，任何 API / 网页 / CLI 都读不回明文，**只有 Actions 后端能解密**。作用域分三级（Repository / Organization / Environment），同名时 Environment 优先。

## 问题背景

- 提问位置：`.github/workflows/` 各处的 `${{ secrets.XXX }}`
- 原始疑问：`secrets` 到底是哪里来的？谁写进去的？为什么读不出来？
- 涉及文件：`Settings → Secrets and variables → Actions`、`gh secret set`、`deploy-github-pages.yml` 的 `environment:` 声明

## 原理

### 一、三个来源

| 来源 | 谁生成 | 怎么进仓库 | 典型例子 |
| --- | --- | --- | --- |
| **A. 人工/CLI 配置** | 你自己 | 网页端填，或 `gh secret set NAME --body "值"` | `VITE_WALLETCONNECT_PROJECT_ID` |
| **B. GitHub 自动注入** | GitHub | 不用配，每个 job 自动生成 | `GITHUB_TOKEN`、`ACTIONS_RUNTIME_TOKEN` |
| **C. 第三方平台签发** | 平台自己 | 先去平台控制台生成，再贴进来 | `VERCEL_TOKEN`、`EDGEONE_API_TOKEN` |

**C 类是最容易搞混的**：`VERCEL_TOKEN` 不是 GitHub 的东西，是 Vercel 签发的。
GitHub 只当"保险箱"，你把 Vercel 给的令牌存进去，流水线再用它去调 Vercel 的 API。

### 二、加密存储：为什么读不出来

GitHub 用**仓库的公钥**做 sealed box 加密（libsodium `crypto_box_seal`），
存下来的是密文。解密所需的私钥**只有 Actions 后端有**。

于是产生一个硬性结论：

```
写：✅  gh secret set / PUT /repos/{owner}/{repo}/actions/secrets/{name}
读：❌  GET 只能拿到 name / created_at / updated_at，永远拿不到值
```

实测证据（本项目）：

```bash
GET /repos/ImmatureKid/web3/actions/secrets/VERCEL_PROJECT_ID
{
  "name": "VERCEL_PROJECT_ID",
  "created_at": "2026-12-02T07:46:09Z",
  "updated_at": "2026-12-02T07:46:09Z"
}
```

**连 `encrypted_value` 字段都没有**（普通 PAT 没有 libsodium 解封所需的权限），
更不会有明文。

> **这条限制的直接后果**：无法用「仓库里的 secret A」去自动配置第三方平台。
> 比如想把 `VERCEL_TOKEN` 搬去 Vercel 的环境变量 —— 做不到，
> 因为读不出 `VERCEL_TOKEN` 的值。只能人工在 Vercel Dashboard 配，
> 或者在本地用自己手上的令牌去配（令牌不能塞进 GitHub secret 再取出来用）。

### 三、三级作用域

| 层级 | 配置位置 | 生效范围 |
| --- | --- | --- |
| **Repository secret** | 仓库 Settings → Secrets and variables → Actions | 本仓库所有 workflow |
| **Organization secret** | 组织 Settings → Secrets | 可勾选授权给部分仓库 |
| **Environment secret** | Environments → 某环境 → Secrets | **只有声明了该 `environment:` 的 job 能读到** |

**同名时的优先级：Environment > Organization > Repository**。

Environment 的真正价值不在加密，而在**它可以挂保护规则**：

- branch policy（限制哪些分支能部署）
- required reviewers（审批人）—— 审批通过才发环境变量

组合起来就是：**只有审核通过，流水线才能拿到生产环境的凭据**。

### 四、注入机制

```
${{ secrets.NAME }}
        ↓  写进 job / step 的 env:
env:
  FOO: ${{ secrets.NAME }}
        ↓
runner 进程的环境变量
        ↓
shell 里 $FOO
```

GitHub 预置了几个自动注入的环境变量：

| 变量 | 用途 |
| --- | --- |
| `GITHUB_TOKEN` | 访问仓库 API、push 分支、读 artifact |
| `ACTIONS_RUNTIME_TOKEN` | artifact 上传/下载的内部凭据 |
| `ACTIONS_ID_TOKEN_REQUEST_URL` / `..._TOKEN` | OIDC（云厂商免密登录） |

`GITHUB_TOKEN` 的权限由 workflow 顶部的 `permissions:` 字段限定，
不是万能 token：

| workflow | `permissions` | 原因 |
| --- | --- | --- |
| `deploy-github-pages.yml` | `contents: write` | 要 push 到 `gh-pages` 分支 |
| `deploy-edgeone.yml` | `contents: read` | 只读代码，不需要写 |
| `ci.yml` / `preview-deploy.yml` | 未声明 | 默认只读 |

### 五、谁拿不到 secrets

**fork 提的 PR：除了 `GITHUB_TOKEN`，其他 secret 全是空字符串。**

这是 GitHub 的安全设计 —— 否则任何人提个 PR 就能把你的 Vercel token 打印到日志里。
所以 preview 部署的 job 有一条 `if:` 提前短路（`preview-deploy.yml:24`）。

想在「跑 fork 的代码」的同时「用自己的 secret」只有 `pull_request_target` 一条路，
而它极度危险（PR 的代码能在你的权限下执行）。本项目一律不用。

## 在本项目中的表现

### 当前实际配置的 4 个 Repository secret

| 名称 | 来源 | 用途 |
| --- | --- | --- |
| `VERCEL_ORG_ID` | Vercel Dashboard → 团队设置 | 团队 ID，`?teamId=` 参数用 |
| `VERCEL_PROJECT_ID` | Vercel Dashboard → 项目设置 | 项目 ID，API 路径用 |
| `VERCEL_TOKEN` | Vercel Dashboard → Tokens | 调 Vercel API / CLI 的令牌（已轮换） |
| `VITE_WALLETCONNECT_PROJECT_ID` | Reown Dashboard | WalletConnect projectId |

查看命令（**只能看名字和时间，不能看值**）：

```bash
gh secret list
```

### 已存在的 Environment

```
github-pages   ← deploy-github-pages.yml:38 声明
  protection_rules: branch_policy
  deployment_branch_policy: { protected_branches: false, custom_branch_policies: true }
```

这个 environment **当前没有任何 environment secret** —— 用的是仓库级的 4 个。
它的作用是给 commit 页提供「Deployed to github-pages」卡片（笔记 028）。

### ⚠️ 发现：EdgeOne 的两个 secret 还没配

`deploy-edgeone.yml` 需要 `EDGEONE_API_TOKEN` / `EDGEONE_PROJECT`，但**当前仓库 secret 列表里没有它们**。

因此这条流水线命中的是这段分支：

```bash
if [ -z "$EDGEONE_API_TOKEN" ] || [ -z "$EDGEONE_PROJECT" ]; then
  echo "未配置 EDGEONE_API_TOKEN / EDGEONE_PROJECT，跳过部署。"
  exit 0
fi
```

**结果是「绿灯但什么都没做」** —— step 成功、workflow 成功，但没有任何部署发生。
这解释了为什么 EdgeOne 的域名能访问（那是历史上部署过的），而流水线看起来一直正常。

（`EDGEONE_API_TOKEN` 来自 EdgeOne Makers 控制台；`edgeone login --site china --local`
会把凭据写进工作区，记得进 `.gitignore` —— 见笔记 027。）

## 注意事项 / 坑

### 坑 1：secret 不会自动变成环境变量

配了 secret 不等于脚本里能读到 `$XXX`，必须在 `env:` 里显式映射：

```yaml
env:
  VERCEL_TOKEN: ${{ secrets.VERCEL_TOKEN }}
```

### 坑 2：`secrets` context 不能用在 step 级 `if:` 里

会导致**整个 workflow 文件校验失败**，run 页面一个 step 都没有。
正确做法：传进 `env`，在 shell 里 `if [ -z "$X" ]` 判断。

### 坑 3：workflow 顶层的 `env:` 拿不到 secrets

GitHub 的 context 可用性限制：workflow 级 `env` 只允许 `github` / `inputs` / `vars`，
`secrets` 只能在 **job 级 / step 级**的 `env:` 里用。本项目全部写在 job / step 级。

### 坑 4：ID 类的东西其实不该用 secret

`VERCEL_ORG_ID` / `VERCEL_PROJECT_ID` 是**标识符**，不是凭据。
用 secret 存它们的代价是：读不出来、每次换 token 要重配、无法在 PR 里看到。
更合适的是 **Repository variables**（`vars` 上下文，不加密但可见），
`gh variable set NAME --body "值"` 写入。

### 坑 5：secret 改名等于新建

secret **没有重命名**操作，改名 = 删旧的 + 建新的。
删掉之后所有还在用它的 workflow 会立刻拿到空字符串（不报错，静默失效），
所以删之前要先 grep 全仓确认没有引用。

### 坑 6：`gh secret list` 只给名字和时间

判断 secret 是否写成功，只能看 `gh secret list` 的更新时间，
不要试图读值来验证 —— 那条路走不通（除非你自己就是当初写入的人，本地还留着）。

## 小结

| 问题 | 答案 |
| --- | --- |
| secrets 从哪来？ | 自己配的（网页/`gh secret set`）+ GitHub 自动注入的（`GITHUB_TOKEN`）+ 第三方签发的（Vercel/EdgeOne 令牌） |
| 存在哪？ | GitHub 用仓库公钥加密成密文存储，**只写不读**，只有 Actions 后端能解密 |
| 有几层作用域？ | Repository / Organization / Environment，同名时 Environment 优先 |
| 怎么进到脚本里？ | `${{ secrets.X }}` → job/step 的 `env:` → runner 进程环境变量 → `$X` |
| 谁拿不到？ | fork 的 PR（除 `GITHUB_TOKEN` 外全是空串） |
| 本项目现状 | 4 个 Repository secret（Vercel 三件套 + projectId）；`github-pages` environment 无 secret；**EdgeOne 两个 secret 还没配，流水线是空跑** |
