# 030. 一键体检两处线上部署——部署自检流水线与环境变量的「配没配对」

## 一句话结论

新增一条 `Verify Deployment` 流水线（手动触发），在 **GitHub Actions 的境外 runner** 上同时检查
「GitHub Pages 产物含不含 projectId」「Vercel 生产站产物含不含 projectId」
「Vercel 环境变量配到了哪些 target」，结果直接渲染成 **Job Summary 表格**；
Vercel API 的 v9 路径是 `/v9/projects/{projectId}?teamId={teamId}`（**单项目段**，
写成 `/v9/projects/{orgId}/{projectId}` 会 404）。

## 问题背景

配置 WalletConnect projectId 时，「配好没有」这件事有三层不确定性：

1. **本机测不了 Vercel**。国内网络访问 `*.vercel.app` 被干扰（DNS 污染 / SNI 阻断，见笔记 026），
   `api.vercel.com` 同样超时 → 本地 `curl` 拿到的 `000` 说明不了任何问题。
2. **Dashboard 上「更新成功」不等于「生效」**。Vercel 的环境变量改完必须**重新部署**才进产物，
   而「这次部署到底带没带上这个变量」在界面上看不出来。
3. **产物是否内联了某个值，只能从线上产物反查**。这是唯一可信的判据。

## 原理

### 一、为什么自检要放在 GitHub Actions 里

GitHub 的托管 runner 跑在境外机房，能直连 `*.vercel.app` 与 `api.vercel.com`；
而本机（国内网络）不行。所以「体检线上」这件事必须借道 Actions。

这也是本仓库里 `preview-deploy.yml` 能在本机连不上 Vercel 的情况下照常工作的原因——
**凭据在 runner 上，网络也在 runner 上**。

### 二、Job Summary 是唯一值得读的输出

`$GITHUB_STEP_SUMMARY` 里的内容会渲染到 run 页面底部，天然适合放「体检报告」这种
给人看的表格。但它有个坑：**只有写进 Summary 的内容不会出现在日志里**。

本项目第一次写完自检流水线就踩了：所有结果都 `>> "$GITHUB_STEP_SUMMARY"`，
结果本地用 `gh run view --log` 抓不到任何判定值（只能看到一屏 `echo` 脚本回显）。

**结论：判定结果要同时 `echo` 到 stdout**（一行一个 `key=value`），日志与 Summary 双写：

```bash
echo "vercel_status=${VERCEL_STATUS}"
echo "vercel_has_id=${VERCEL_HAS_ID}"
```

这样自动化脚本可以直接 grep 日志里的 `key=value`，人则看 Summary 的表格。

### 三、Vercel API v9 的路径要点

```
GET https://api.vercel.com/v9/projects/{projectIdOrName}/env?teamId={teamId}
GET https://api.vercel.com/v9/projects/{projectIdOrName}?teamId={teamId}
```

- 项目只有**一段**（id 或 name），团队维度靠 `?teamId=` 传；
- 写成 `/v9/projects/{orgId}/{projectId}/env`（两段）→ **404**；
- 响应体是 `{ "envs": [ { "key", "value", "target": [...] } ] }`，
  `target` 是数组，取值形如 `production` / `preview` / `development`。

> **只输出 key 与 target，不输出 value**——value 是敏感值；而 projectId 这类
> `VITE_` 变量本来是公开的客户端凭据，做「有没有」的布尔判断就够了。

## 在本项目中的表现

### 一、流水线结构

`.github/workflows/verify-deployment.yml`，`on: workflow_dispatch`（手动触发），
三个 step：体检 Vercel 生产站 → 体检 GitHub Pages → 汇总「现象 → 原因 → 处理」对照表。

产物体检的逻辑是通用的：从 `index.html` 里正则捞出 JS 资源名，
再逐个 `curl` 下来 `grep` 目标值：

```bash
HTML=$(curl -sS --max-time 30 "$SITE_URL")
for F in $(printf '%s' "$HTML" | grep -oE '/assets/[A-Za-z0-9._-]+\.js' | sort -u); do
  if curl -sS --max-time 60 "${SITE_URL}${F}" | grep -q "$PROJECT_ID"; then
    HAS_ID="✅ 已内联"; break
  fi
done
```

两处地址的 JS 路径前缀不同（Pages 是 `/web3/assets/...`，Vercel 是 `/assets/...`），
正则要分别写。

### 二、实测输出

```
env_diag=http=200 count=1 keys=[VITE_WALLETCONNECT_PROJECT_ID]
env_targets=development, preview, production
vercel_status=200   vercel_has_id=✅ 已内联
pages_status=200    pages_has_id=✅ 已内联
```

即：**GitHub Pages 与 Vercel 生产站的产物里都内联了 projectId**，
且 Vercel 的环境变量三个 target 全配上了。

## 注意事项 / 坑

**坑 1：`curl | grep -q` 会报 `curl: (23)`。**

`grep -q` 一匹配上就退出，管道另一端的 `curl` 收到 SIGPIPE → 打印
`Failure writing output to destination`。**这不是错误**：管道的退出码取最后一个命令
（`grep`），`if` 条件判断依旧正确。但日志里那行红字看着像失败，容易误判。

> GitHub 默认用 `bash -e`，但 `if` 条件里的命令失败不触发退出，脚本不会被误杀。

**坑 2：Vercel API 两段路径 404。**

见上文原理部分。排查手法：先把 HTTP 状态码、响应数组长度、key 列表打到日志里
（`env_diag=http=... count=... keys=[...]`），一眼就能区分「路径错了」和「没配变量」。

**坑 3：本地解析 Actions 日志会被中文编码搞乱。**

Windows PowerShell 控制台按 GBK 输出，`gh run view --log` 里的中文变成乱码，
`Select-String` 很容易抓错行。**抓取时只匹配 ASCII 的 `key=value` 片段**，
并且先剥 ANSI 转义：`($_.Line -replace '\x1b\[[0-9;]*m','')`。

**坑 4：Job Summary 内容抓不到。**

见上文原理部分。判定值必须双写 stdout。

**坑 5：不能靠本地 `curl` 判断线上是否正常。**

本机 `curl https://*.vercel.app` 返回超时 = `000`，这是**网络干扰**，
不是站点挂了。此时唯一可信的判据是「境外节点发起的请求」——
Actions runner 或第三方代理服务（`api.hackertarget.com` 只能看响应头，拿不到 body）。

## 小结

| 问题 | 答案 |
| --- | --- |
| 怎么判断环境变量有没有真生效？ | 重新部署后看产物里有没有内联这个值；Dashboard 的「更新成功」不算数 |
| 本机测不了 Vercel 怎么办？ | 把体检放进 GitHub Actions（runner 在境外，能直连） |
| Vercel 读环境变量的 API 怎么调？ | `GET /v9/projects/{projectId}/env?teamId={teamId}`，读 `.envs[].target` |
| 结果怎么读？ | 看 Job Summary 的表格；要脚本化就 grep 日志里的 `key=value` |
| 一键自检怎么跑？ | Actions → **Verify Deployment** → Run workflow |

> 相关笔记：[029（WalletConnect projectId 三处落地）](./029-walletconnect-projectid-setup-guide.md)、[026（Vercel Git 集成与国内访问）](./026-vercel-git-integration-and-cn-access.md)、[028（流水线可视化 Job Summary）](./028-ci-visualization-job-summary-and-deployment-card.md)
