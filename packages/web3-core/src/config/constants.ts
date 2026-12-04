import type { TranslateKey } from '../i18n'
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

/**
 * 周期选项。
 *
 * 这里只放**不可翻译**的数据（value / seconds），
 * 展示文案用 `labelKey` 指向 i18n 字典，由组件层 `t()` 渲染——
 * 直接写死中文字符串的话，切换英文时这些按钮仍会是中文。
 */
export const TIMEFRAMES: { value: Timeframe; labelKey: TranslateKey; seconds: number }[] = [
  { value: '1m', labelKey: 'market.timeframe1m', seconds: 60 },
  { value: '5m', labelKey: 'market.timeframe5m', seconds: 300 },
  { value: '15m', labelKey: 'market.timeframe15m', seconds: 900 },
  { value: '30m', labelKey: 'market.timeframe30m', seconds: 1800 },
  { value: '1h', labelKey: 'market.timeframe1h', seconds: 3600 },
  { value: '4h', labelKey: 'market.timeframe4h', seconds: 14400 },
  { value: '1d', labelKey: 'market.timeframe1d', seconds: 86400 },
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