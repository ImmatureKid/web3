#!/usr/bin/env node
/**
 * check-deps.mjs —— 检查两件事：
 *   1. 包内 import 的第三方包是否都在自己的 package.json 里声明了
 *   2. 「单例包」在全仓库是否只存在一份物理实例
 *
 * 为什么需要这个脚本
 * -----------------
 *
 * ### 1. 依赖声明
 *
 * TypeScript / Vite 解析裸模块 import（如 import { Address } from 'viem'）时，
 * 会从当前文件所在目录沿目录链逐级向上找 node_modules。
 * 于是会出现一种「本地能过、CI 必挂」的假象：
 *
 *   - 本地根 node_modules 里恰好有 viem（npm 时代遗留或手工装过）
 *     → 向上查找命中根目录那份 → 编译通过
 *   - CI 是全新 checkout + pnpm install --frozen-lockfile
 *     → pnpm 严格隔离，不会把传递依赖提升到根 node_modules
 *     → 包自己的 node_modules 里又没有 → TS2307 Cannot find module
 *
 * 根治办法是「用到什么就声明什么」，这个脚本负责在提交前把漏声明的揪出来。
 *
 * ### 2. 单例包
 *
 * pnpm 严格隔离下，同一个包可能被装成**多个物理目录**（peer 依赖组合不同就会分叉），
 * 即使版本号完全相同也是**两个不同的模块实例**。
 *
 * 对 React Context 来说这是致命的：
 * wagmi 的 `WagmiContext` 在模块加载时创建（`createContext(undefined)`），
 * 两份 wagmi → 两个 Context 对象 → Provider 写入 A、useConfig 读取 B →
 * `Uncaught WagmiProviderNotFoundError: 'useConfig' must be used within 'WagmiProvider'`。
 *
 * 这个错只在登录（SIWE）时才出现，因为只有 `@web3/core` 里的 hook 走另一份实例，
 * 靠人工点击很难在 CI 里发现，所以必须自动拦。
 *
 * 用法：node scripts/check-deps.mjs
 * 退出码：0 = 全部合规；1 = 存在未声明依赖或单例包分裂（CI 会因此失败）
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

/** 需要检查的包：目录相对仓库根 */
const PACKAGE_DIRS = ['packages/web3-core', 'packages/ui', 'apps/web3-dapp']

/** Node 内置模块，不需要在 package.json 声明 */
const BUILTIN = new Set([
  'assert', 'buffer', 'child_process', 'crypto', 'events', 'fs', 'http', 'https',
  'net', 'os', 'path', 'stream', 'tls', 'tty', 'url', 'util', 'worker_threads', 'zlib',
])

/** 匹配 import / export ... from / import() / require() 里的模块说明符 */
const SPECIFIER_PATTERNS = [
  /(?:^|\n)\s*import\s+(?:type\s+)?(?:[\s\S]*?\sfrom\s+)?['"]([^'"]+)['"]/g,
  /(?:^|\n)\s*export\s+(?:type\s+)?(?:\*|\{[\s\S]*?\})\s+from\s+['"]([^'"]+)['"]/g,
  /\bimport\(\s*['"]([^'"]+)['"]\s*\)/g,
  /\brequire\(\s*['"]([^'"]+)['"]\s*\)/g,
]

/** 相对路径 / 路径别名 / 绝对路径，都不是「第三方包」，跳过 */
function isLocalSpecifier(spec) {
  return spec.startsWith('.') || spec.startsWith('/') || spec.startsWith('@/')
}

/** 'viem/chains' -> 'viem'；'@tanstack/react-query' -> '@tanstack/react-query' */
function toPackageName(spec) {
  if (spec.startsWith('@')) return spec.split('/').slice(0, 2).join('/')
  return spec.split('/')[0]
}

function collectSourceFiles(dir) {
  const out = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'dist') continue
      out.push(...collectSourceFiles(full))
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      out.push(full)
    }
  }
  return out
}

function collectSpecifiers(text) {
  const specs = new Set()
  for (const pattern of SPECIFIER_PATTERNS) {
    pattern.lastIndex = 0
    let match
    while ((match = pattern.exec(text)) !== null) specs.add(match[1])
  }
  return specs
}

let totalMissing = 0
const report = []

for (const pkgDir of PACKAGE_DIRS) {
  const absDir = path.join(ROOT, pkgDir)
  const pkgJson = JSON.parse(fs.readFileSync(path.join(absDir, 'package.json'), 'utf8'))

  const declared = new Set([
    ...Object.keys(pkgJson.dependencies ?? {}),
    ...Object.keys(pkgJson.devDependencies ?? {}),
    ...Object.keys(pkgJson.peerDependencies ?? {}),
  ])

  /** 包名 -> 使用它的源文件（相对该包） */
  const usage = new Map()

  for (const file of collectSourceFiles(absDir)) {
    const text = fs.readFileSync(file, 'utf8')
    for (const spec of collectSpecifiers(text)) {
      if (isLocalSpecifier(spec)) continue
      if (spec.startsWith('node:')) continue
      if (BUILTIN.has(spec)) continue

      const name = toPackageName(spec)
      if (name === pkgJson.name) continue // 引用自己

      if (!usage.has(name)) usage.set(name, new Set())
      usage.get(name).add(path.relative(absDir, file).split(path.sep).join('/'))
    }
  }

  const missing = []
  for (const [name, files] of usage) {
    if (declared.has(name)) continue
    missing.push({ name, files: [...files].sort() })
  }

  if (missing.length > 0) {
    totalMissing += missing.length
    report.push({ pkg: pkgJson.name, dir: pkgDir, missing })
  }
}

/**
 * 必须全仓库只有一份物理实例的包。
 *
 * 判据：这些包要么用 React Context 下发全局状态（wagmi / react-query），
 * 要么是单例缓存（viem 的 client），要么是 React 本身（多个 React 会让 hooks 直接崩）。
 */
const SINGLETON_PACKAGES = [
  'wagmi',
  'viem',
  '@tanstack/react-query',
  '@rainbow-me/rainbowkit',
  'react',
  'react-dom',
]

/** 解析软链（pnpm 在 Windows 上用的是 junction）后的真实路径 */
function realpathOrNull(target) {
  try {
    return fs.realpathSync(target)
  } catch {
    return null
  }
}

/**
 * 检查单例包是否分裂。
 *
 * 注意：不能直接数 `.pnpm/wagmi@*` 目录个数——
 * pnpm 不会及时清理不再被引用的孤儿目录，会误报。
 * 真正要看的是「各包自己的 node_modules 里指向的是不是同一个实体」。
 */
function checkSingletonPackages() {
  const problems = []

  for (const pkg of SINGLETON_PACKAGES) {
    /** 包名 -> 解析到的真实路径 */
    const resolved = new Map()

    for (const pkgDir of PACKAGE_DIRS) {
      const absDir = path.join(ROOT, pkgDir)
      const real = realpathOrNull(path.join(absDir, 'node_modules', pkg))
      if (!real) continue // 该包本来就不依赖它
      resolved.set(pkgDir, real.toLowerCase())
    }

    const distinct = new Set(resolved.values())
    if (distinct.size > 1) {
      problems.push({ pkg, resolved })
    }
  }

  return problems
}

const singletonProblems = checkSingletonPackages()

if (singletonProblems.length > 0) {
  console.error('[check-deps] 单例包被装成了多份物理实例（会导致 React Context 分裂）：')
  for (const { pkg, resolved } of singletonProblems) {
    console.error(`\n  ${pkg}`)
    for (const [pkgDir, real] of resolved) {
      console.error(`    ${pkgDir} -> ${real}`)
    }
    console.error('    修复：')
    console.error(`      1. 把该包从子包的 dependencies 移到 peerDependencies（由消费方提供）`)
    console.error(`      2. 在根 package.json 的 pnpm.overrides 里锁定它的传递依赖版本`)
    console.error(`      3. 重新 pnpm install，并确认各包指向同一个实体`)
  }
  console.error(`\n[check-deps] 共 ${singletonProblems.length} 个单例包发生分裂`)
  process.exit(1)
}

if (totalMissing === 0) {
  console.log('[check-deps] OK 所有包的第三方依赖均已声明，且单例包未分裂')
  process.exit(0)
}

console.error('[check-deps] 存在未声明的依赖（本地可能靠 node_modules 偶然提升侥幸通过，CI 会失败）：')
for (const { pkg, dir, missing } of report) {
  console.error(`\n  ${pkg} (${dir})`)
  for (const { name, files } of missing) {
    console.error(`    - ${name}`)
    for (const f of files) console.error(`        ${f}`)
    console.error(`      修复：pnpm --filter ${pkg} add ${name}`)
  }
}
console.error(`\n[check-deps] 共 ${totalMissing} 个未声明依赖`)
process.exit(1)
