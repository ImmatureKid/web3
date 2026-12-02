# 023. CI 挂了但本地是绿的——「未声明依赖」怎么查、怎么根治

> **一句话结论**：本地绿、CI 红的经典元凶是「包内 import 了某个第三方包，但这个包自己的 `package.json` 里没声明」。本地之所以能过，是 TypeScript 沿目录链向上找 `node_modules` 时命中了根目录那份**偶然提升**的包；CI 是全新 checkout + `pnpm install --frozen-lockfile`，pnpm 严格隔离不提升，必挂。根治只有一条：**用到什么就声明什么**，并用脚本在 CI 第一道门卡住。

---

## 问题背景

- 提问位置：项目 CI-CD 上线后的第一次实跑
- 原始疑问：怎么测试部署一个 → 前置卡点是 CI 一直红
- 现象：`main` 分支 push 上去，CI 的「类型检查」步骤失败，`exit code 2`，后续 ESLint / 单测 / 构建全部 skipped
- 报错内容：

```
command (/home/runner/work/web3/web3/packages/web3-core) .../pnpm run typecheck exited (2)
```

---

## 原理

### 1. TypeScript 的模块解析是「向上查找」，不是「就近声明」

`import { Address } from 'viem'` 这种**裸模块说明符**（bare specifier），TS 的解析过程是：

```
从当前文件所在目录开始，逐级向上找 node_modules
  packages/web3-core/src/          →  找 packages/web3-core/src/node_modules/viem
  packages/web3-core/              →  找 packages/web3-core/node_modules/viem
  packages/                       →  找 packages/node_modules/viem
  <仓库根>/                       →  找 <仓库根>/node_modules/viem   ← 命中就完事
```

**只要链上任何一环存在这个包，就算解析成功。** 关键在于：解析成功 ≠ 这个包被正确声明了。

### 2. pnpm 的「严格隔离」和 npm 的「扁平提升」是两种世界

| | npm（扁平安装） | pnpm（isolated，默认） |
| --- | --- | --- |
| 传递依赖去哪 | 全部提升到根 `node_modules` | 留在 `.pnpm/` 虚拟仓库，只在**声明方**的 `node_modules` 建软链 |
| 包 A 能用到包 B 的依赖吗 | 能（只要 B 传上来过） | 不能（A 必须自己声明） |
| 根 `node_modules` 长啥样 | 一大坨 | 只有根 `package.json` 直接声明的 |

于是：

- **本地（npm 时代遗留）**：根 `node_modules/viem`、`node_modules/vite` 真实存在 → 向上查找命中 → 编译通过 ✅
- **CI（全新 pnpm 安装）**：根 `node_modules` 里没有这两个，包自己的 `node_modules` 里也没有 → `TS2307 Cannot find module 'viem'` → `tsc` 退出码 2 ❌

### 3. 两个错误码对应两种漏声明

| 报错 | 场景 |
| --- | --- |
| `TS2688: Cannot find type definition file for 'vite/client'` | `tsconfig.json` 的 `types` 数组里写了它，或 `.d.ts` 里有 `/// <reference types="..." />` |
| `TS2307: Cannot find module 'viem'` | 源码里 `import ... from 'viem'` |

本项目两次 CI 失败，正好各中一个：

| 提交 | 包 | 漏声明 | 报错 |
| --- | --- | --- | --- |
| `d32f8fe` | `@web3/core` | `vite`（tsconfig `types` + `vite-env.d.ts` 引用） | TS2688 |
| `38ccd9f` | `@web3/dapp` | `viem`、`ethers`（源码 import） | TS2307 |

### 4. 为什么第二次修完 core，app 才暴露问题

turbo 的 `typecheck` 任务配置是：

```json
"typecheck": { "dependsOn": ["^typecheck"] }
```

`@web3/dapp` 依赖 `@web3/core`，所以 app 的 typecheck **排在 core 之后**。core 失败 → app 根本没跑 → app 的漏声明被掩盖了。修好 core，app 一跑就炸。

> 这类问题的排查节奏往往是「修一个冒一个」，别以为改完第一个就绿了。

---

## 在本项目中的表现

### 根因定位的关键动作

GitHub 的 CI 日志需要仓库管理员权限才能下载（`GET /actions/jobs/{id}/logs` 返回 403）。但**公开仓库的 check-run annotations 可以匿名读**：

```
GET /repos/{owner}/{repo}/commits/{sha}/check-runs
GET /repos/{owner}/{repo}/check-runs/{check_run_id}/annotations
```

拿到的注解长这样：

```json
{
  "annotation_level": "failure",
  "path": ".github",
  "start_line": 31,
  "message": "command (/home/runner/work/web3/web3/packages/web3-core) .../pnpm run typecheck exited (2)"
}
```

注意 `path` 是 `.github`——因为 turbo 把错误包在 `packages/web3-core/src/xxx.ts:13:7 - error TS2307: ...` 里，GitHub 的注解解析器没认出路径，退化成 workflow 文件名。但 `message` 里的**包路径**和**错误码**都保留了，足够定位。

### 本地复现的正确姿势

「本地干净副本」≠「CI 环境」。最初的副本放在 `d:\web3\.tmp\ci-sim\`，结果 typecheck **照样通过**——因为副本仍在 `d:\web3` 目录树里，向上查找照样命中 `d:\web3\node_modules\vite`。

用 `tsc --traceResolution` 才看穿真相：

```
======== Resolving type reference directive 'vite/client' ========
File 'D:/web3/node_modules/vite/client.d.ts' exists - use it as a name resolution result.
======== was successfully resolved to 'D:/web3/node_modules/vite/client.d.ts' ========
```

**解析到的是主工作区的根 `node_modules`，不是副本自己的。** 这就是「偶然提升」的铁证。

### 对照实验（可复现）

| 条件 | 结果 |
| --- | --- |
| 副本 + 装了 core 的 vite 依赖 + 隐藏根 `node_modules/vite` | ✅ 通过 |
| 副本 + 移除 core 的 vite 依赖 + 隐藏根 `node_modules/vite` | ❌ `TS2688`，`EXIT=2`（**复现了 CI**） |

隐藏根 `node_modules/vite` 的手法：

```powershell
Rename-Item .\node_modules\vite vite__hidden_tmp   # 临时移走
# ... 跑测试 ...
Rename-Item .\node_modules\vite__hidden_tmp vite   # 立刻还原
```

### 修复

```diff
  // packages/web3-core/package.json
  "devDependencies": {
    "typescript": "~5.7.3",
+   "vite": "^6.1.0",
    "vitest": "^3.2.7"
  }
```

```diff
  // apps/web3-dapp/package.json
  "dependencies": {
    ...
+   "ethers": "^6.13.5",
    ...
+   "viem": "^2.23.0",
    "wagmi": "^2.14.0"
  }
```

版本号和 `packages/ui`、`apps/web3-dapp` 里已有的保持一致，避免 lockfile 里出现多份 vite。

---

## 注意事项 / 坑

### 1. 加了依赖后必须更新 lockfile

CI 用的是 `pnpm install --frozen-lockfile`——lockfile 和 `package.json` 对不上就直接失败。所以改完 `package.json` 要跑一次：

```bash
pnpm install        # 会自动更新 pnpm-lock.yaml
```

然后确认 `pnpm-lock.yaml` 里对应 importer 段多了条目：

```yaml
  packages/web3-core:
    devDependencies:
      vite:
        specifier: ^6.1.0
        version: 6.4.6(...)
```

### 2. 根治：把检查做成脚本，挂在 CI 第一道门

光靠人肉 review 很难发现这类问题——**代码本身看不出毛病**，只有依赖树对不上时才炸。所以本项目加了 `scripts/check-deps.mjs`：

```bash
pnpm check:deps
```

它做三件事：

1. 扫每个包源码里所有 `import` / `export ... from` / `import()` / `require()` 的模块说明符
2. 逐个比对该包 `package.json` 的 `dependencies` / `devDependencies` / `peerDependencies`
3. 有漏的 → 打印包名 + 用到它的所有文件 + 修复命令，退出码 1

接进 CI：

```yaml
- name: 安装依赖
  run: pnpm install --frozen-lockfile

# 第一道闸门：依赖声明自检
- name: 依赖声明检查
  run: pnpm check:deps

- name: 类型检查
  run: pnpm typecheck
```

效果（已做正反向验证）：

```
[check-deps] OK 所有包的第三方依赖均已声明
```

人为删掉 `apps/web3-dapp` 的 `viem` 声明后：

```
[check-deps] 存在未声明的依赖（本地可能靠 node_modules 偶然提升侥幸通过，CI 会失败）：

  @web3/dapp (apps/web3-dapp)
    - viem
        src/components/aa/AaUserOperationCard.tsx
        src/components/token/TokenApproveCard.tsx
        ...
      修复：pnpm --filter @web3/dapp add viem
```

### 3. `pnpm --filter` 修依赖更快

```bash
pnpm --filter @web3/dapp add viem          # 装到 app 的 dependencies
pnpm --filter @web3/core add -D vite       # 装到 core 的 devDependencies
```

别手动改 `package.json` 再 `pnpm install`，容易把版本写成 `latest` 或漏掉 lockfile。

### 4. 本地验证 ≠ CI 验证

要真正模拟 CI，必须满足三点：

- **目录不在任何有 `node_modules` 的父目录里**（否则向上查找会命中）
- 用 `pnpm install --frozen-lockfile`（不是 `npm install`）
- 根 `node_modules` 里不能有「历史遗留」的包

本项目最终的验证方式：排除 `node_modules` / `dist` / `.git` / `.turbo` 后整仓复制 → `pnpm install --frozen-lockfile` → 确认根 `node_modules` 无 `viem` / `vite` → `pnpm verify` 全绿。

### 5. 顺手清掉 GitHub Actions 的 Node 20 弃用警告

CI 注解里有一条：

```
Node.js 20 is deprecated. The following actions target Node.js 20
but are being forced to run on Node.js 24:
actions/checkout@v4, actions/setup-node@v4, pnpm/action-setup@v4
```

这是 GitHub runner 的运行时弃用提醒（不影响成败，但会一直刷）。查各 action 的 `action.yml` 里 `using:` 字段就知道哪个大版本已经切到 node24：

| Action | node20 | node24 |
| --- | --- | --- |
| `actions/checkout` | v4 | **v5+** |
| `actions/setup-node` | v4 | **v5+** |
| `pnpm/action-setup` | v4 | **v5+** |
| `actions/github-script` | v7 | **v8+** |
| `actions/upload-artifact` | v4 | **v6+** |

判断方法（不用查文档）：

```bash
curl -sL https://raw.githubusercontent.com/actions/checkout/v5/action.yml | grep using:
# → using: node24
```

---

## 小结

1. **本地绿、CI 红**的第一嫌疑就是「漏声明依赖」——本地靠 `node_modules` 偶然提升侥幸通过。
2. 定位手段：`tsc --traceResolution` 看解析到哪个路径；GitHub 公开仓库用 check-run annotations 匿名读错误。
3. 修复：`pnpm --filter <pkg> add <dep>`，别手改 `package.json`。
4. 根治：`scripts/check-deps.mjs` + CI 第一道门，让漏声明在提交时就被拦下。
5. 别忘了 `--frozen-lockfile`：改了 `package.json` 必须 `pnpm install` 更新 lockfile。
6. turbo 的 `dependsOn: ["^typecheck"]` 会让上游失败掩盖下游问题，修一个可能冒一个。
