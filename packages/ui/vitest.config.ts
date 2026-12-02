import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

/**
 * 组件库包的测试配置。
 *
 * 用 jsdom 环境 + React Testing Library：
 * 组件库的价值在于「渲染出的 DOM 与 class 是否符合契约」，
 * 这些都必须放到真实的 DOM 里跑，node 环境跑不了。
 */
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
})
