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
  /**
   * 部署基路径。
   *
   * 默认 '/'（根路径）适用于 Vercel、EdgeOne 这类独占域名的托管；
   * 但 GitHub Pages 只能挂在仓库子路径下（`https://<user>.github.io/web3/`），
   * 那时资源引用必须带上前缀，否则打包出来的 `/assets/xxx.js` 会 404。
   *
   * 所以把 base 做成可被环境变量覆盖：
   *   BASE_PATH=/web3/ pnpm build
   * 构建后 `import.meta.env.BASE_URL` 会等于这个值，
   * `main.tsx` 用它给 BrowserRouter 设 basename，两处自动对齐。
   */
  base: process.env.BASE_PATH || '/',
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
    /**
     * 强制这些包全仓库只解析一份（dedupe）。
     *
     * 为什么必须写：
     * pnpm 是严格隔离的，每个包只能看到自己声明过的依赖。
     * 如果 `packages/web3-core` 把 wagmi 写在 `dependencies` 里，
     * pnpm 就会给它装一份**独立的物理目录**——
     * 即使版本号一模一样（都是 2.19.5），也是两个不同的模块实例。
     *
     * 而 wagmi 的 Config 是靠 **React Context** 下发的：
     *   - `main.tsx` 的 `WagmiProvider` 来自 A 实例
     *   - `useSiweAuth` 里的 `useSignMessage` 来自 B 实例
     * 两者 Context 对象不是同一个 → B 实例的 `useConfig()` 找不到 Provider →
     * 抛 `Uncaught WagmiProviderNotFoundError: 'useConfig' must be used within 'WagmiProvider'`
     *
     * dedupe 把所有裸导入统一指回项目根的那一份，物理上杜绝 Context 分裂。
     */
    dedupe: [
      'wagmi',
      'viem',
      '@tanstack/react-query',
      '@rainbow-me/rainbowkit',
      'react',
      'react-dom',
    ],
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