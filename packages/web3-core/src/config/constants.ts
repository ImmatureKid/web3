import type { Timeframe } from '../types/market'

export const APP_NAME = import.meta.env.VITE_APP_NAME || 'Web3 DApp Starter'

export const REST_BASE = (
  import.meta.env.VITE_MARKET_REST_BASE || 'https://api.binance.com'
).replace(/\/$/, '')

export const WS_BASE = (
  import.meta.env.VITE_MARKET_WS_BASE || 'wss://stream.binance.com:9443'
).replace(/\/$/, '')

/** 可选交易对（现货） */
export const SYMBOLS = [
  'BTCUSDT',
  'ETHUSDT',
  'BNBUSDT',
  'SOLUSDT',
  'XRPUSDT',
  'DOGEUSDT',
  'ADAUSDT',
  'AVAXUSDT',
] as const

export type Symbol = (typeof SYMBOLS)[number]

/** 周期选项 */
export const TIMEFRAMES: { value: Timeframe; label: string; seconds: number }[] = [
  { value: '1m', label: '1分', seconds: 60 },
  { value: '5m', label: '5分', seconds: 300 },
  { value: '15m', label: '15分', seconds: 900 },
  { value: '30m', label: '30分', seconds: 1800 },
  { value: '1h', label: '1小时', seconds: 3600 },
  { value: '4h', label: '4小时', seconds: 14400 },
  { value: '1d', label: '1天', seconds: 86400 },
]

export const DEFAULT_SYMBOL: Symbol = 'BTCUSDT'
export const DEFAULT_TIMEFRAME: Timeframe = '1h'

/** K 线图表高度（px），骨架屏与图表共用，避免切换时布局跳动 */
export const CHART_HEIGHT = 520

/** 交易所基础币种 */
export function baseAsset(symbol: string): string {
  return symbol.replace(/USDT$|BUSD$|USDC$/, '')
}

export function quoteAsset(symbol: string): string {
  return symbol.endsWith('USDT') ? 'USDT' : symbol.replace(/^[A-Z]+/, '')
}