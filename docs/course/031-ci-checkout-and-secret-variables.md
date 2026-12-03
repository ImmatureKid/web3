# 031. 流水线怎么拿到代码和各平台变量的

> **一句话结论**：代码靠 `actions/checkout` 现拉（runner 是一次性的，job 结束即销毁）；变量则要**穿过四道闸门**才能真正进到前端产物里 —— `Secret → workflow env → turbo 白名单 → Vite 构建期替换`，每一道都要显式写，漏一道就静默失效。而三个部署平台里，**只有 Vercel 生产站不是在 Actions 上构建的**，它的变量来自 Vercel Dashboard，和 GitHub Secret 完全是两条路。

## 问题背景

- 提问位置：`.github/workflows/` 下的 5 个 workflow（`ci.yml` / `deploy-github-pages.yml` / `preview-deploy.yml` / `deploy-edgeone.yml` / `verify-deployment.yml`）
- 原始疑问：流水线是怎么拿到 Git 的代码的？各个平台的变量又是怎么传进构建的？
- 涉及文件：`actions/checkout`、`secrets` / `vars` / `inputs` 三种上下文、`turbo.json` 的 `env` 白名单、`vite` 的 `import.meta.env`

## 原理

### 一、代码：`actions/checkout` 到底做了什么

**前提认知**：GitHub Actions 的 runner 是**一次性虚拟机**。每个 job 都开一台全新的机器，跑完销毁。所以代码不是"仓库里本来就有的"，必须现拉。

`actions/checkout@v5` 的本质是一串 git 命令（简化后）：

```bash
git init
git remote add origin https://github.com/<owner>/<repo>.git
git fetch --depth=1 origin <sha>      # 浅克隆，默认 fetch-depth: 1
git checkout --force -B <branch> <sha>
```

**认证靠什么？** 默认用 `github.token`（即 `secrets.GITHUB_TOKEN`）—— 这是 GitHub **自动生成**的临时凭据，生命周期 = 一次 job，权限受 workflow 顶部的 `permissions:` 字段限制。默认还会通过 `persist-credentials: true` 把 token 写进 `.git/config` 的 `extraheader`，这样后续 `git push origin` 不用再带密码。

### 二、checkout 到底 checkout 哪个 commit？—— 取决于触发事件

| 触发事件 | checkout 到的 commit |
| --- | --- |
| `push` 到某分支 | 该分支的最新 commit |
| `pull_request` | **`refs/pull/N/merge`** —— GitHub 临时把 PR 分支合进 base 生成的「测试合并结果」，**不是 PR 分支自己的 commit** |
| `workflow_dispatch` | 触发时 `ref` 指向的 commit |

`pull_request` 用 merge commit 是有意设计：CI 跑的是「你的代码合进最新 base 之后」的状态，这样本地复现 CI 结果才有意义。

> 对应的安全边界：合并结果里**不包含** base 分支的 secrets 注入给 fork PR（GitHub 默认不给 fork PR 传 secrets）。
> 想要「base 的代码 + 有 secrets」必须用 `pull_request_target`，但那个组合极度危险（fork 的 PR 能在你的权限下执行代码），所以本项目一律用 `pull_request` + 显式 `if` 挡掉 fork。

### 三、变量：四个来源，五种上下文

| 来源 | 上下文 | 访问方式 | 特性 |
| --- | --- | --- | --- |
| GitHub 自动注入 | `github.*` | `${{ github.sha }}` / `$GITHUB_SHA` | runner 预置，无需配置 |
| 仓库加密变量 | `secrets.*` | `${{ secrets.NAME }}` | 加密存储，**只写不读**（API 拿不到明文） |
| 仓库普通变量 | `vars.*` | `${{ vars.NAME }}` | 不加密，适合放项目名、区域等非敏感值 |
| 手动触发参数 | `inputs.*` | `${{ inputs.area }}` | 仅 `workflow_dispatch` 有值，**其他事件里是空** |
| 步骤间传递 | `steps.<id>.outputs.*` | 写 `$GITHUB_OUTPUT` 再读 | job 内跨 step 传值 |

GitHub 自动注入的关键环境变量：

| 变量 | 含义 |
| --- | --- |
| `GITHUB_REPOSITORY` | `owner/repo` |
| `GITHUB_SHA` | 本次事件的 commit SHA |
| `GITHUB_REF` / `GITHUB_REF_NAME` | 完整 ref / 短分支名 |
| `GITHUB_ACTOR` | 触发者 |
| `GITHUB_OUTPUT` | step outputs 的写入文件路径 |
| `GITHUB_STEP_SUMMARY` | Job Summary 面板的写入文件路径 |

### 四、变量进到前端产物，要穿过四道闸门

这是全链路最核心的一段。以 `VITE_WALLETCONNECT_PROJECT_ID` 为例：

```
① GitHub Secret（仓库设置里加密存储）
        │  ${{ secrets.VITE_WALLETCONNECT_PROJECT_ID }}
        ▼
② workflow 的 env:（变成 runner 进程的环境变量）
        │  turbo 只透传白名单里的变量
        ▼
③ turbo.json → tasks.build.env（白名单 + 参与缓存哈希）
        │  vite 启动时读 process.env
        ▼
④ Vite 构建期静态替换 import.meta.env.VITE_WALLETCONNECT_PROJECT_ID
        ▼
   产物 index-xxxx.js 里内联字面量
```

**四道闸门每一道都要显式写，漏一道就静默失效**：

| 闸门 | 漏了会怎样 | 本项目写法 |
| --- | --- | --- |
| ① → ② | secret 配了但脚本里拿不到（`$XXX` 是空） | `env: { VITE_...: ${{ secrets.VITE_... }} }` |
| ② → ③ | turbo 不透传 → vite 读不到 → 产物里是 `undefined` | `turbo.json` → `tasks.build.env` |
| ③ → ④ | 变量参与了传递但没被静态替换 | 源码必须写 `import.meta.env.VITE_...` |
| 缓存哈希 | 改了值但 turbo 认为是「输入没变」→ 复用旧产物 | 显式声明进 `env` 数组即参与哈希 |

**turbo 2.11 的 env inference**：turbo 会静态扫描源码里出现的 `import.meta.env.X`，自动放行。但本项目仍显式声明，理由有二：

1. app 的构建脚本是 `vite build`，vite 是**动态**读 `process.env`，静态扫描不一定覆盖；
2. 显式声明后变量才**参与缓存哈希**，改了 ID 会触发重建，不会在产物里留旧值。

另外 `turbo.json` 顶层的 `"globalDependencies": ["**/.env.*local"]` 解决的是**本地**场景：`.env.local` 不是源码，默认不进哈希，改了它 turbo 会复用旧缓存。

## 在本项目中的表现

### 五个平台的变量来源对照

| 平台 | 代码从哪来 | 构建在哪跑 | 变量从哪来 |
| --- | --- | --- | --- |
| **CI**（只校验） | `actions/checkout` | Actions runner | 不需要 secret |
| **GitHub Pages** | `actions/checkout` | Actions runner | Secret：`VITE_WALLETCONNECT_PROJECT_ID`、`GITHUB_TOKEN` |
| **Vercel 预览** | `actions/checkout` | Actions runner（`vercel build`） | Secret：`VERCEL_TOKEN` / `VERCEL_ORG_ID` / `VERCEL_PROJECT_ID` / `VITE_WALLETCONNECT_PROJECT_ID` |
| **Vercel 生产** | **Vercel Git 集成自己拉** | **Vercel 的构建服务器** | **Vercel Dashboard → Environment Variables**（三处注入的另一处） |
| **EdgeOne** | `actions/checkout` | Actions runner | Secret：`EDGEONE_API_TOKEN` / `EDGEONE_PROJECT` |

> **最关键的一条对比**：Vercel 生产站是唯一**不由 Actions 构建**的部署目标。
> 它的代码是 Vercel 自己从 GitHub 拉的，变量是 Vercel 自己的构建环境注入的，
> **GitHub Secret 里的 projectId 不会自动出现在 Vercel 生产站** —— 必须手动去 Dashboard 配。
> 这正是「projectId 三处注入」的由来，也是 `verify-deployment.yml` 要专门查 Vercel env API 的原因。

### 逐个平台的注入点

**GitHub Pages**（`deploy-github-pages.yml`）：

```yaml
permissions:
  contents: write            # ← GITHUB_TOKEN 能 push 到 gh-pages 的前提

steps:
  - uses: actions/checkout@v5
  - run: pnpm build
    env:
      BASE_PATH: /web3/                        # Pages 挂在子路径，资源引用要带前缀
      VITE_WALLETCONNECT_PROJECT_ID: ${{ secrets.VITE_WALLETCONNECT_PROJECT_ID }}
  - run: git push --force "https://x-access-token:${GITHUB_TOKEN}@github.com/..."
    env:
      GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}   # ← 必须显式传，否则 push 报认证失败
```

注意 `BASE_PATH` 是**普通环境变量**（不是 secret），但同样要写进 `turbo.json` 的 `env` 白名单，
否则它不会传给 vite，`import.meta.env.BASE_URL` 拿不到值。

**Vercel 预览**（`preview-deploy.yml`）—— 为什么 projectId 放在 **job 级** env：

```yaml
jobs:
  deploy:
    env:
      VITE_WALLETCONNECT_PROJECT_ID: ${{ secrets.VITE_WALLETCONNECT_PROJECT_ID }}
```

不是 step 级，因为 `vercel build` 会**继承当前进程的系统环境变量**：
放在 job 级，一步到位覆盖「构建校验」和「vercel build」两处；
放 step 级则只有 `pnpm build` 那一步拿得到。

三步的语义分工：

| 命令 | 作用 |
| --- | --- |
| `vercel pull` | 拉项目配置（构建命令、输出目录、环境变量）到 `.vercel/` |
| `vercel build` | 按该配置构建 |
| `vercel deploy --prebuilt` | **跳过 Vercel 侧构建**，直接用上面的产物 |

**EdgeOne**（`deploy-edgeone.yml`）—— 它的特殊性：

- EdgeOne 的构建服务器在国内，拉 GitHub 源码经常超时 → 改成**在 Actions 构建，只上传产物**；
- `edgeone.json` 必须放在**上传目录的根下**才被平台识别（所以用 `cp` 拷进 `dist/`）；
- 加速区域通过 `workflow_dispatch` 的 `inputs.area` 传入：

```yaml
env:
  EDGEONE_AREA: ${{ inputs.area || 'overseas' }}    # ← || 兜底：非 dispatch 事件里 inputs 为空
```

### step 之间的数据传递

```bash
echo "url=${SITE_URL}" >> "$GITHUB_OUTPUT"      # 写
url=${{ steps.publish.outputs.url }}              # 读（用 id 定位 step）
```

写入 `$GITHUB_STEP_SUMMARY` 的内容则渲染到 run 页面底部的 Summary 面板。

## 注意事项 / 坑

### 坑 1：Secret 不会自动变成环境变量

配了 secret 不等于脚本里能读到 `$XXX`。**必须在 `env:` 里显式映射**，
secret 的值不会自动注入到 `run:` 步骤的进程环境里。

### 坑 2：`secrets` context 不能用在 step 级 `if:` 里

写成 `if: ${{ secrets.EDGEONE_API_TOKEN != '' }}` 会导致**整个 workflow 文件校验失败**，
GitHub 报 "This run likely failed because of a workflow file issue"，run 页面里一个 step 都没有。

正确做法（`deploy-edgeone.yml` 已采用）：把 secret 传进 `env`，在 shell 里判断：

```bash
if [ -z "$EDGEONE_API_TOKEN" ]; then echo "跳过"; exit 0; fi
```

### 坑 3：fork 的 PR 拿不到 secrets

GitHub 默认不给 fork PR 传 secrets，所以 fork 提的 PR 上，`secrets.VERCEL_TOKEN` 是空字符串。
`preview-deploy.yml` 用 `if:` 提前短路：

```yaml
if: github.event.pull_request.head.repo.full_name == github.repository || github.event_name != 'pull_request'
```

注意这层判断是**双保险** —— GitHub 默认行为已经挡住 fork 了，显式写是为了更早短路、不浪费 runner。

### 坑 4：`permissions:` 决定 `GITHUB_TOKEN` 的能力

`GITHUB_TOKEN` 不是万能的。它的权限由 workflow 顶部的 `permissions:` 字段限定：

- `deploy-github-pages.yml` 写 `contents: write`（要 push 到 `gh-pages` 分支）；
- `deploy-edgeone.yml` 只写 `contents: read`（只读代码）。

### 坑 5：checkout 存下的凭据只在 origin 上有效

`persist-credentials` 把 token 写进 `.git/config` 的 `extraheader`，作用范围是 `origin` 这一个 remote。
`deploy-github-pages.yml` 是**新建** 一个 `git init` 的仓库、push 到另一个 remote，
所以必须在 URL 里显式带 token：

```bash
git push --force "https://x-access-token:${GITHUB_TOKEN}@github.com/${GITHUB_REPOSITORY}.git" HEAD:gh-pages
```

### 坑 6：PR 触发时 checkout 的是 merge commit

`pull_request` 事件下 `actions/checkout` 拉的是 `refs/pull/N/merge`，
即「PR 分支合进 base 的临时结果」。想拉 PR 分支自己的 commit 要显式指定 `ref: ${{ github.event.pull_request.head.sha }}`。

### 坑 7：turbo 缓存会骗人

两个方向都会骗：

- 改了 `.env.local` → 需要 `globalDependencies: ["**/.env.*local"]` 兜底；
- 改了 GitHub Secret → 需要把变量写进 `tasks.build.env` 才会进缓存哈希。

两者都缺，就会出现「Secret 明明改了，产物里还是旧值」的错觉。

### 坑 8：`env` 的就近原则

step 级 > job 级 > workflow 级。job 级 env 会被该 job 的**所有** step 继承，
也是让 `vercel build` 子进程能拿到变量的前提（见上文预览部署）。

## 附：action 到底是什么，代码在哪

`uses: actions/checkout@v5` **不是本仓库的文件**，而是对外部仓库的引用。

```yaml
uses: actions/checkout@v5
#      └──┬───┘ └──┬──┘ └─┬┘
#    GitHub 官方组织  仓库名  版本 tag
```

完整地址：`github.com/actions/checkout`（tag `v5`）。

`uses:` 有三种写法：

```yaml
uses: actions/checkout@v5          # ① 官方 / 第三方仓库的 action（最常用）
uses: docker://alpine:3.8          # ② 直接跑一个 Docker 镜像
uses: ./.github/actions/my-action   # ③ 本地 action（必须是目录，内含 action.yml）
```

**下载时机**：不是 clone 本仓库时，而是 runner 执行到那一行才现拉到
`RUNNER_TEMP/_actions/actions/checkout/v5/`，然后执行它的入口
（checkout 是 JS 写的，入口 `dist/index.js`）。

**action 的本质 = 一个目录 + 一个 `action.yml`**：

```yaml
name: 'Checkout'
inputs:
  repository: { default: '' }
  ref: { default: '' }
  token: { default: '' }
runs:
  using: 'node20'
  main: 'dist/index.js'
```

`with:` 里的键 = 这份 `action.yml` 声明的 `inputs`。

本项目用到的 5 个外部 action：

| action | 作用 |
| --- | --- |
| `actions/checkout@v5` | 拉代码 |
| `pnpm/action-setup@v5` | 装 pnpm（自动读根 `package.json` 的 `packageManager`） |
| `actions/setup-node@v5` | 装 Node（`cache: pnpm` 跨 run 复用依赖缓存） |
| `actions/upload-artifact@v7` | 上传构建产物 |
| `actions/github-script@v8` | 在 step 里跑 JS（回写 PR 评论） |

## 小结

| 问题 | 答案 |
| --- | --- |
| 代码怎么到 runner 上？ | `actions/checkout` 现拉（runner 一次性）；默认用自动生成的 `GITHUB_TOKEN` 认证，PR 场景拉的是 merge commit |
| 变量有哪几个来源？ | `github.*`（自动）/ `secrets.*`（加密，只写不读）/ `vars.*`（普通）/ `inputs.*`（手动触发参数）/ `steps.*.outputs.*`（步骤间） |
| 变量怎么进到前端产物？ | 四道闸门：Secret → workflow `env:` → `turbo.json` 的 `tasks.build.env` → Vite 构建期替换 `import.meta.env`，缺一道静默失效 |
| 各平台变量分别在哪？ | Pages / Vercel 预览 / EdgeOne = GitHub Secret；**Vercel 生产 = Vercel Dashboard 环境变量**（唯一不由 Actions 构建的） |
| 最容易误解的一点 | 配了 secret 不等于脚本里能读到，必须在 `env:` 显式映射 |
