# 022. 单体项目要不要拆 monorepo？——组件库 + CI-CD 的完整改造

> **一句话结论**：拆。拆成 `apps/web3-dapp` + `packages/web3-core` + `packages/ui` 三段式，用 pnpm workspace 管依赖、turbo 管任务编排，再配 ESLint 9 + Vitest + GitHub Actions。但拆分的关键不在「建几个文件夹」，而在**两个包的形态要不一样**：`@web3/core` 源码直引（改逻辑不用预构建），`@web3/ui` 预构建（真实组件库形态，有 dist 和 d.ts）。搞混这一点，HMR 会失效、`.env` 会被构建期替换掉。

---

## 问题背景

- 提问位置：项目整体架构（第二轮审计发现的第 4 项补强建议）
- 原始疑问：
  - 现在所有代码都在 `src/` 下，写着写着就变成「一个大项目」，能不能拆成可复用的组件库？
  - 组件库拆出来了，怎么让别人（或者别的项目）用？
  - 代码提交上去之后，怎么保证「每次提交都是能跑通的」？
- 涉及代码：整个仓库（`apps/`、`packages/`、`.github/workflows/`）

### 改造前的状态

```
src/
├── api/ components/ config/ hooks/ lib/ pages/ store/ types/
└── App.tsx main.tsx index.css
package.json   # 单一 package，npm install
.eslintrc.cjs  # ESLint 8 旧配置
```

三个具体痛点：

1. **样式是「约定」不是「契约」**。`<div className="panel">` 这种写法，散落在 24 个文件里。改一次面板样式要全局搜索，且新人不知道 `panel` / `btn` / `chip` 这些 class 到底定义了没有。
2. **逻辑层和 UI 层焊死**。`src/api/market.ts` 想拿去给别的项目用，必须把整个 `src/` 拖过去。
3. **没有任何自动化闸门**。改坏了能不能跑，要靠人肉点一遍 6 个页面。

---

## 原理

### 1. Monorepo 的三种形态

| 形态 | 结构 | 适合 |
| --- | --- | --- |
| 完全 monorepo | 所有代码在一个 repo，一个 package.json | 小团队，想统一 lint / 依赖版本 |
| **多包 monorepo**（本次采用） | 一个 repo，多个 package.json，pnpm workspace 互联 | 组件库 + 应用同仓，需要跨包复用 |
| polyrepo | 每个包一个 repo | 包要独立发布、独立版本、跨组织协作 |

选择第二种的理由：**组件库和应用要一起改**（改一次 `Panel` 的 props，应用的 24 个文件都要跟着改）。如果分成两个 repo，每次联动改动都要开两个 PR、跑两轮 CI、解决版本同步问题——收益远小于成本。

### 2. pnpm workspace：解决「包之间互相引用」

核心是 `pnpm-workspace.yaml`：

```yaml
packages:
  - 'apps/*'
  - 'packages/*'
onlyBuiltDependencies:
  - esbuild
```

- `packages` 字段声明哪些目录是「包」，pnpm 会扫描它们的 `package.json`
- `workspace:*` 协议表示「依赖本仓库里的这个包」，pnpm 会建立软链，**不发布到 npm**
- `onlyBuiltDependencies` 是 pnpm 10 的新行为：默认拦截依赖的 `postinstall` 脚本。esbuild 必须放行，否则 Vite 启动会报 "esbuild binary missing"

```json
// apps/web3-dapp/package.json
"dependencies": {
  "@web3/core": "workspace:*",
  "@web3/ui": "workspace:*"
}
```

### 3. turbo：解决「任务编排 + 缓存」

`turbo.json`：

```json
{
  "tasks": {
    "build": { "dependsOn": ["^build"], "outputs": ["dist/**"] },
    "@web3/core#build": { "dependsOn": ["^build"], "outputs": [] },
    "typecheck": { "dependsOn": ["^typecheck"], "outputs": [] },
    "test": { "dependsOn": ["^build"], "outputs": [] },
    "lint": { "outputs": [] },
    "dev": { "cache": false, "persistent": true }
  }
}
```

- `dependsOn: ["^build"]` 里的 `^` 表示「**依赖的包**先构建」。`@web3/dapp` 的 build 会自动先构建 `@web3/ui`
- `outputs` 声明产物目录，turbo 据此做缓存——改了源码就重跑，没改就直接复用
- `"@web3/core#build"` 是**包级覆盖**：`@web3/core` 是源码直引、没有产物，所以 `outputs: []`，否则 turbo 会警告 "no output files found"

> 注意 Turborepo 2.x 把 `pipeline` 改名成了 `tasks`，网上很多老文章还在用旧字段。

### 4. 最关键的一点：两个包的形态必须不同

这是本次改造里最容易踩坑、也最值得记住的地方。

| 包 | 导出什么 | 为什么 | 改代码后要做什么 |
| --- | --- | --- | --- |
| `@web3/core` | **源码**（`./src/index.ts`） | 逻辑层，改一行要立刻在 app 里体现 | 不用构建，HMR 直接穿透 |
| `@web3/ui` | **产物**（`./dist/index.js` + `.d.ts`） | 真实组件库形态，能被外部项目消费 | 跑 `pnpm build` |

**为什么 core 不能也预构建？**

`packages/web3-core/src/config/constants.ts` 里有：

```ts
export const REST_BASE = (
  import.meta.env.VITE_MARKET_REST_BASE || 'https://api.binance.com'
).replace(/\/$/, '')
```

`import.meta.env.VITE_*` 是 **Vite 在构建期做文本替换**的。如果 core 被预构建成 `dist/index.js`，那 `import.meta.env.VITE_MARKET_REST_BASE` 在**构建 core 的时候**就被替换掉了——构建 core 的那次构建不知道 app 的 `.env` 里有这个变量，于是被替换成 `undefined`，最终 app 拿到的是 `undefined` 而不是用户的配置。

源码直引则让 Vite 在**打包 app 时**才替换，此时 app 的 `.env` 已经加载完毕，语义正确。

**为什么 ui 必须预构建？**

因为组件库的交付物就是 `dist`。真实的组件库要能 `npm publish`，要提供 `.d.ts` 给 TS 用户，要 extern 掉 `react`（避免宿主出现双 React 实例）。这些只有在「库模式构建」下才成立：

```ts
// packages/ui/vite.config.ts
build: {
  lib: { entry: 'src/index.ts', name: 'Web3UI', fileName: 'index', formats: ['es'] },
  cssCodeSplit: false,
  rollupOptions: {
    external: ['react', 'react-dom', 'react/jsx-runtime'],
  },
}
```

### 5. 库内部不能用路径别名

这是第二个大坑。

原本 `src/` 里有 `paths: { "@/*": ["./src/*"] }`，所有文件都写 `import { formatPrice } from '@/lib/format'`。拆包后 `packages/web3-core` 里**不能再用 `@/`**：

```
TS2307: Cannot find module '@/lib/format'
```

原因：**TypeScript 编译某个文件时，用的是「当前编译单元所属的 tsconfig」**，不存在「每个文件一个 tsconfig」。当 app 编译 core 的源码时，用的是 app 的 tsconfig，`@/` 映射到 `apps/web3-dapp/src/lib/format`——不存在。

**解法：库内部一律用相对路径。**

```ts
// packages/web3-core/src/lib/mock.ts
import { TIMEFRAMES } from '../config/constants'
```

只有**应用包**（`apps/web3-dapp`）才能用别名，因为它有自己独立的 tsconfig。

### 6. Tailwind v4 的跨包扫描

Tailwind v4 用 `@source` 显式登记扫描源。自动内容检测以**启动目录**（cwd）为基准，扫不到别的包里去，所以必须手动登记：

```css
/* packages/ui/src/styles.css */
@import 'tailwindcss';
@source './';

/* apps/web3-dapp/src/index.css */
@import '@web3/ui/styles.css';
@source './';
@source '../../../packages/ui/src';
```

`@source './'` 的路径是**相对于这个 CSS 文件**的，不是相对于 cwd。

设计令牌（`--color-app-panel` 等）定义在 ui 包的 `@theme` 里，通过 `@import '@web3/ui/styles.css'` 引入 app，所以 app 里能直接用 `bg-app-panel` / `text-app-muted`。

### 7. ESLint 9 flat config

ESLint 9 废弃了 `.eslintrc.*`，改成 `eslint.config.js` 导出**数组**：

```js
export default tseslint.config(
  { ignores: ['**/dist/**', '.tmp/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['apps/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks, 'react-refresh': reactRefresh },
    rules: { ...reactHooks.configs.recommended.rules },
  },
)
```

心智模型：**像洋葱层一样叠加**，后面的项覆盖前面的项。所以顺序是「通用 → 特定目录 → 忽略项」。

`tseslint.config()` 是 typescript-eslint 提供的辅助函数，它会把 `files` / `ignores` 这些 ESLint 特有字段从每个配置对象里挑出来放到正确位置，手写数组容易放错。

### 8. Vitest 在 monorepo 里的三种环境

| 包 | 环境 | 理由 |
| --- | --- | --- |
| `@web3/core` | `node` | 测的是纯函数（格式化、mock 生成），不需要 DOM |
| `@web3/ui` | `jsdom` | 测的是渲染结果，必须有真实 DOM |
| `@web3/dapp` | `jsdom` | 测跨包集成 |

**app 包的 vitest 必须配 alias 指向源码**：

```ts
resolve: {
  alias: {
    '@web3/core': path.resolve(__dirname, '../../packages/web3-core/src'),
    '@web3/ui': path.resolve(__dirname, '../../packages/ui/src'),
  },
}
```

原因：不配的话 `@web3/ui` 会走 `exports` 字段指向 `dist`，测试前必须先 build，「改一行组件 → 跑测试」会先卡在一次全量构建上。alias 指向源码后，测试永远是「改完立刻跑」。

---

## 在本项目中的表现

### 最终目录结构

```
web3/
├── apps/
│   └── web3-dapp/              # 应用包 @web3/dapp
│       ├── src/
│       │   ├── components/ pages/ App.tsx main.tsx index.css
│       │   ├── test/setup.ts
│       │   └── __tests__/components.test.tsx
│       ├── package.json  tsconfig.json  vite.config.ts  vitest.config.ts
│       └── index.html  .env.example
│
├── packages/
│   ├── ui/                     # 组件库 @web3/ui
│   │   ├── src/
│   │   │   ├── Panel.tsx Button.tsx Chip.tsx Field.tsx Label.tsx Skeleton.tsx Tnum.tsx
│   │   │   ├── styles.css      # Tailwind v4 @theme + @layer components
│   │   │   ├── utils.ts        # cx() 合并器
│   │   │   ├── index.ts        # 统一出口
│   │   │   ├── test/setup.ts
│   │   │   └── __tests__/components.test.tsx
│   │   ├── package.json  tsconfig.json  tsconfig.build.json
│   │   └── vite.config.ts  vitest.config.ts
│   │
│   ├── web3-core/              # 逻辑层 @web3/core
│   │   ├── src/
│   │   │   ├── api/ config/ hooks/ lib/ store/ types/
│   │   │   ├── index.ts        # 命名空间导出
│   │   │   ├── hooks/index.ts  # 6 个 hook 的统一出口
│   │   │   └── __tests__/format.test.ts mock.test.ts
│   │   ├── package.json  tsconfig.json  vitest.config.ts
│   │   └── vite-env.d.ts
│   │
│   └── tsconfig/               # 共享 tsconfig 配置 @web3/tsconfig
│       ├── base.json           # 通用严格配置
│       ├── react-library.json  # 继承 base + jsx: react-jsx
│       └── package.json
│
├── .github/workflows/
│   ├── ci.yml                 # typecheck + lint + test + build
│   └── preview-deploy.yml     # Vercel 预览部署
├── pnpm-workspace.yaml  turbo.json  eslint.config.js  vercel.json
└── package.json              # 根：private + packageManager + 统一脚本
```

### 组件库导出的组件

| 组件 | 职责 | 关键 prop |
| --- | --- | --- |
| `Panel` | 带标题栏的容器 | `as`（div/section/header/article/aside）、`title`、`actions` |
| `Button` | 按钮 | `variant`（default/primary）、`size`（sm/md） |
| `Chip` | 状态徽标 | `tone`（default/live/mock） |
| `Field` / `Textarea` / `Select` | 表单控件 | `numeric`（追加等宽数字） |
| `Label` | 表单标签 | `as`（label/div/span） |
| `Skeleton` | 骨架屏 | `height` |
| `Tnum` | 等宽数字 | `as`（span/div/dd/dt/code/p/pre） |

`Button` 默认 `type="button"`——HTML 的 `<button>` 默认是 `submit`，放在 `<form>` 里会意外提交表单，组件库层面直接给更安全的默认值。

`Panel` 的 props 用 `Omit<React.HTMLAttributes<HTMLDivElement>, 'title'>`：原生 `title` 是「悬浮提示（string）」，而面板的 `title` 是「标题栏内容（ReactNode）」，两者同名不同义，不 Omit 的话 TS 直接报 TS2430。

### 迁移规模

原来散落各处的语义 class（`panel` / `btn` / `chip` / `field` / `label` / `skeleton` / `tnum`）共 **130 处标签、24 个文件**，全部换成组件。

迁移用的是一个**逐字符扫描的 JSX 解析器**而不是正则，原因有两个：

1. JSX 开标签里经常有 `onClick={() => setX(1)}`，箭头函数的 `>` 会让正则提前截断标签
2. `<div className="panel">` 改成 `<Panel>` 之后，对应的 `</div>` 也必须跟着改成 `</Panel>`，需要标签配对

所以扫描器要跟踪 `{` 的深度、跳过字符串字面量，再用栈把开闭标签配对起来。

剩余 11 处**模板字符串** className（`` className={`chip ${ok ? 'chip-live' : 'chip-mock'}`} ``）没法自动处理——脚本读不出最终 class 列表，手工改成了 `<Chip tone={ok ? 'live' : 'mock'}>`。

### 验证结果

| 检查项 | 结果 |
| --- | --- |
| `pnpm typecheck` | 3/3 包通过 |
| `pnpm lint` | 0 error，6 warning（`aaBundler.ts` 里的 `any`，第三方类型不好收紧） |
| `pnpm test` | 74 个用例全绿（core 47 + ui 23 + app 4） |
| `pnpm build` | 3/3 包通过，app 产物 48227 字符 CSS |
| CSS 抽查 | 14/14 项通过（`.ui-panel` / `.ui-btn` / `.ui-chip-live` / `--color-app-accent` 等），缺失 0 项 |

---

## 注意事项 / 坑

### 1. `git mv` 到不存在的目标目录会失败

```
git mv src/components apps/web3-dapp/src/components
# fatal: destination directory 'apps/web3-dapp/src/components' does not exist
```

先 `New-Item -ItemType Directory -Force` 建出父目录。

### 2. `git mv` 遇到冲突会卡在交互询问

```
fatal: Unable to create '.../index.lock': File exists
Should I try again? (y/n)
```

它会**占着 `index.lock` 等输入**，CI / 脚本里就是死锁。处理：

```powershell
Get-Process git | Stop-Process -Force
Remove-Item .git\index.lock -ErrorAction SilentlyContinue
```

之后改用 `Move-Item`（git 能自动识别 rename）。

### 3. 目录合并的坑

`Move-Item` 目标目录已存在时会**部分合并**，导致 app 里混入被改坏的版本。正确做法是先删目标目录再移动。

### 4. 脚本改 import 时丢了目录层级

正则 `@/(?:config|api|...)/` → `@web3/core/` 会把 `@/config/tokens` 写成 `@web3/core/tokens`（丢了 `config/` 这一层）。修复：`@web3/core/$1/`。

更稳妥的做法是改之前先 `git checkout <commit> -- src` 恢复现场，改完 diff 逐条核对。

### 5. 脚本会误改被引用的包内部

全局替换 `@/config/aa` → `@web3/core/config/aa` 时，core 包**自己内部**的相对引用也会被改掉。需要写反向脚本还原。

### 6. `pnpm install --force` 也救不回缺失的软链

根 `node_modules/@eslintjs/` 目录缺失（lockfile 里有记录但链接丢了），`pnpm install` 说「Already up to date」不重装，`--force` 装完还是没有。

最后发现是**路径搞错了**：包名是 `@eslint/js`（scope 是 `@eslint`），实际路径是 `node_modules/@eslint/js`，不是 `node_modules/@eslintjs/js`。

**教训：排查依赖缺失前，先确认包名与 scope 的关系。**

### 7. vitest 2 与 vitest 3 的类型差异

vitest 2.x 内置 vite 5 的类型，vitest 3.x 才是 vite 6。`vitest.config.ts` 里 `defineConfig` 与 `@vitejs/plugin-react` 的类型会冲突：

```
Type 'Plugin<any>' is not assignable to type 'Plugin<any>'.
Types of property 'apply' are incompatible.
```

同理，`@testing-library/jest-dom` 6.x 的类型增强针对 vitest 2（`declare module 'vitest'` 里扩展 `Assertion`），vitest 3 里 `Assertion` 改成了从 `@vitest/expect` re-export，增强落空了：

```
error TS2339: Property 'toHaveClass' does not exist on type 'Assertion<HTMLElement>'.
```

**必须同时升级**：vitest → 3.x，jest-dom → 7.x。

### 8. `.turbo/` 会被 git 误提交

turbo 会在**每个包目录下**生成 `.turbo/`（任务日志）。首次提交前没加 `.gitignore`，就已经进了 git 索引。

`.gitignore` 补上后，还需要把已入库的文件从索引移除（`git rm -r --cached`），否则 `.gitignore` 对已跟踪文件无效。

### 9. CI 里 `pnpm install --frozen-lockfile` 是硬要求

不加这个参数，CI 会在 lockfile 与 `package.json` 不一致时**悄悄重新解析依赖**，导致「CI 通过的依赖树」≠「本地 lockfile 锁定的依赖树」。CI 应该直接失败。

### 10. Vercel 预览部署在 monorepo 下的两个关键点

1. **`vercel.json` 放仓库根目录**（不是 `apps/web3-dapp/`）。放子目录的话，Vercel 的工作目录变成子目录，pnpm workspace 的根就找不到了。

   ```json
   {
     "buildCommand": "pnpm turbo run build --filter=@web3/dapp",
     "outputDirectory": "apps/web3-dapp/dist"
   }
   ```

2. **`--prebuilt` 部署**：`vercel pull` → `vercel build` → `vercel deploy --prebuilt`。第三步用 `--prebuilt` 跳过 Vercel 侧的二次构建，直接用本地产物，省时间也省配额。

---

## 小结

1. **拆 monorepo 的收益不在「文件夹变多了」**，而在三件事：组件库能被复用、逻辑层能被复用、CI 能跨包统一执行。
2. **包的形态要按需选择**：逻辑层源码直引（保住 `import.meta.env` 的运行时语义 + HMR 穿透），UI 层预构建（真实组件库形态）。
3. **库内部禁用路径别名**，因为 TS 编译某文件用的是「当前编译单元的 tsconfig」。
4. **Tailwind v4 跨包必须 `@source` 显式登记**，自动检测扫不到别的包。
5. **ESLint 9 flat config 是数组叠加模型**，用 `tseslint.config()` 辅助函数避免字段放错。
6. **Vitest 环境按包选**：纯函数用 node，组件用 jsdom；app 包的 vitest alias 指向源码，保证「改完立刻跑」。
7. **CI 是闸门不是装饰**：`typecheck + lint + test + build` 四道，全用 `--frozen-lockfile` 锁依赖。
8. **预览部署让「改一行长什么样」变成点个链接**，前提是 `vercel.json` 放在仓库根。

> 完整改造记录见 [笔记 022 配套目录结构](../README.md) 与项目 [README](../../README.md)。
