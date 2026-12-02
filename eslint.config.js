/**
 * ESLint 9 flat config（替代旧的 .eslintrc）。
 *
 * flat config 的心智模型：
 * - 一个 `eslint.config.js` 导出**数组**，数组每一项就是一个「配置对象」。
 * - 配置对象可以带 `files` 限定作用范围，像「洋葱层」一样叠加。
 * - 后面的项覆盖前面的项，所以「通用规则 → 特定目录规则 → 忽略项」的顺序很重要。
 *
 * 为什么单独抽一个 `packages/tsconfig` 出来给 ESLint 用：
 * typescript-eslint 做类型感知规则（type-aware lint）时，
 * 需要一个能覆盖全仓库的 tsconfig；如果用 app 的 tsconfig，
 * 它只 include 了 apps/web3-dapp/src，packages 里的代码就没法做类型检查。
 */
import js from '@eslint/js'
import globals from 'globals'
import tseslint from 'typescript-eslint'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/node_modules/**',
      '**/.turbo/**',
      '**/coverage/**',
      '.tmp/**',
      '**/*.config.js',
      '**/*.config.ts',
    ],
  },

  /* ---------- 全仓库基础规则 ---------- */
  js.configs.recommended,
  ...tseslint.configs.recommended,

  /* ---------- 全仓库通用设置 ---------- */
  {
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: {
        ...globals.browser,
        ...globals.node,
      },
    },
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/no-explicit-any': 'warn',
      'no-console': ['warn', { allow: ['warn', 'error'] }],
      eqeqeq: ['error', 'smart'],
      'prefer-const': 'error',
    },
  },

  /* ---------- 应用代码（apps/*）：React 规则 ---------- */
  {
    files: ['apps/**/*.{ts,tsx}'],
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
    },
  },

  /* ---------- 测试文件：放宽未使用变量 ---------- */
  {
    files: ['**/*.{test,spec}.{ts,tsx}'],
    rules: {
      '@typescript-eslint/no-unused-vars': 'off',
      '@typescript-eslint/no-explicit-any': 'off',
    },
  },

  /* ---------- 配置与脚本文件：Node 环境 ---------- */
  {
    files: ['*.{js,mjs,cjs}', '**/vite.config.ts', '**/vitest.config.ts'],
    languageOptions: {
      globals: globals.node,
    },
    rules: {
      'no-console': 'off',
    },
  },
)
