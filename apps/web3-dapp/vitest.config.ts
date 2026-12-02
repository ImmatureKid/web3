import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import path from 'node:path'

/**
 * 应用包的测试配置。
 *
 * 这里**必须**给 workspace 包配 alias，指向**源码**而不是构建产物：
 * - `@web3/core` → packages/web3-core/src（它本来就是源码直引）
 * - `@web3/ui`   → packages/ui/src
 *
 * 原因：测试跑的时候不应该要求先 `pnpm build`，
 * 否则「改一行组件 → 跑测试」会先卡在一次全量构建上。
 * alias 指向源码后，单测永远是「改完立刻跑」。
 */
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      '@web3/core': path.resolve(__dirname, '../../packages/web3-core/src'),
      '@web3/ui': path.resolve(__dirname, '../../packages/ui/src'),
    },
    /**
     * 与 `vite.config.ts` 保持一致：关键包只允许存在一份物理实例。
     *
     * 测试环境同样会解析 workspace 包的源码，
     * 如果 core 与 app 各有一份 wagmi，React Context 就会分裂——
     * 单测里会表现为 `WagmiProviderNotFoundError`，
     * 而线上只在登录/签名时才炸，很容易漏掉。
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
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
})