import { defineConfig } from 'vitest/config'

/**
 * 逻辑层包的测试配置。
 *
 * 默认是 node 环境——`@web3/core` 里可测的部分主要是纯函数
 * （格式化、mock 数据生成、地址截断），不需要 DOM。
 * 真要测 React hooks 时再单独开 jsdom + setupFiles。
 */
export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    include: ['src/**/*.test.{ts,tsx}'],
  },
})