/** 行情相关类型定义 */

/** K 线周期 */
export type Timeframe = '1m' | '5m' | '15m' | '30m' | '1h' | '4h' | '1d'

/** 单根 K 线（time 为秒级 unix 时间戳） */
export interface Kline {
  time: number
  open: number
  high: number
  low: number
  close: number
  volume: number
}

/** 24 小时行情概览 */
export interface Ticker24h {
  symbol: string
  lastPrice: number
  priceChangePercent: number
  priceChange: number
  high: number
  low: number
  volume: number
  quoteVolume: number
  open: number
}

/** 盘口档位 */
export interface OrderBookLevel {
  price: number
  amount: number
  total: number
}

/** 成交明细 */
export interface Trade {
  id: number
  price: number
  amount: number
  time: number
  isBuyerMaker: boolean
}

/** 数据来源标记：真实行情 or 本地兜底 */
export type DataSource = 'live' | 'mock'