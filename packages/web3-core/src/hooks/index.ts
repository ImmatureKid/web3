/**
 * hooks 统一出口。
 *
 * app 侧统一 `import { useToken, useMarketData } from '@web3/core/hooks'`，
 * 避免在 app 里出现几十条指向 core 内部目录的深路径 import。
 */
export * from './useAaFlow'
export * from './useKlines'
export * from './useLiveKline'
export * from './useMarketData'
export * from './useSiweAuth'
export * from './useToken'
