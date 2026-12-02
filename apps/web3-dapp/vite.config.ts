import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'

/**
 * 注意这里**没有**给 `@web3/core` / `@web3/ui` 配 alias。
 *
 * monorepo 里 workspace 包由 pnpm 软链进 node_modules，
 * 解析交给各包的 package.json `exports` 字段：
 * - `@web3/core` 导出源码（`./src/index.ts`），逻辑层改动免去预构建，HMR 直接穿透
 * - `@web3/ui` 导出构建产物（`./dist/index.js`）+ 单独导出的样式表
 *
 * 如果在 vite 里再写 alias 覆盖，反而会绕过 exports 字段，
 * 造成「dev 用源码、build 用产物」两套解析路径不一致。
 */
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5173,
    host: true,
    // 若需通过 https 访问钱包本地签名，vite 需配置 https（可选）
    // https: { cert: '', key: '' },
  },
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 1600,
    rollupOptions: {
      output: {
        manualChunks: {
          // 拆分重依赖，避免单个 chunk 过大
          react: ['react', 'react-dom', 'react-router-dom'],
          web3: ['wagmi', 'viem', '@rainbow-me/rainbowkit', '@tanstack/react-query'],
          chart: ['lightweight-charts'],
        },
      },
    },
  },
})