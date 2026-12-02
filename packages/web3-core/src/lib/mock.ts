import type { Kline, OrderBookLevel, Ticker24h, Timeframe, Trade } from '../types/market'
import { TIMEFRAMES } from '../config/constants'

/**
 * 本地 Mock 行情数据。
 * 作用：公网行情接口不可达（网络受限 / 限流 / 服务下线）时，保证 UI 与图表依然可用，
 * 便于前端联调与演示。所有生成过程使用确定性随机数，同一 symbol+period 结果稳定。
 *
 * 一致性保证：同一 symbol 的所有面板（K 线 / 24h 概览 / 盘口 / 成交）都锚定到
 * 同一个 anchorPrice(symbol)，因此页面上不会出现「概览价与盘口价对不上」的情况。
 */

/** 可复现的伪随机数发生器 */
function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function hashString(str: string): number {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** 各交易对的价格基准（仅用于生成量级合理的 mock 数据） */
const BASE_PRICE: Record<string, number> = {
  BTCUSDT: 68000,
  ETHUSDT: 3500,
  BNBUSDT: 600,
  SOLUSDT: 150,
  XRPUSDT: 0.52,
  DOGEUSDT: 0.14,
  ADAUSDT: 0.45,
  AVAXUSDT: 35,
}

export function basePriceOf(symbol: string): number {
  return BASE_PRICE[symbol] ?? 100
}

/**
 * 该交易对的锚点价格：同一 symbol 恒定不变，
 * 作为 K 线 / 概览 / 盘口 / 成交的统一基准。
 */
export function anchorPrice(symbol: string): number {
  const rand = mulberry32(hashString(`anchor-${symbol}`))
  const base = basePriceOf(symbol)
  return round(base * (0.94 + rand() * 0.12))
}

export function timeframeSeconds(timeframe: Timeframe): number {
  return TIMEFRAMES.find((t) => t.value === timeframe)?.seconds ?? 3600
}

/**
 * 生成 mock K 线序列。
 * 序列整体会被等比缩放，使最后一根的收盘价严格等于 anchorPrice(symbol)。
 */
export function generateKlines(
  symbol: string,
  timeframe: Timeframe,
  limit = 300,
  now = Date.now(),
): Kline[] {
  const step = timeframeSeconds(timeframe)
  const end = Math.floor(now / 1000 / step) * step
  const rand = mulberry32(hashString(`${symbol}-${timeframe}`))
  const base = basePriceOf(symbol)
  const volatility = 0.012

  const candles: Kline[] = []
  let price = base * (0.92 + rand() * 0.16)

  for (let i = limit; i > 0; i--) {
    const time = end - i * step
    const drift = (rand() - 0.5) * volatility * price
    const open = price
    const close = Math.max(open + drift, base * 0.2)
    const high = Math.max(open, close) + rand() * volatility * price * 0.6
    const low = Math.min(open, close) - rand() * volatility * price * 0.6
    const volume = (0.4 + rand()) * (base > 1000 ? 120 : 8000)
    candles.push({
      time,
      open: round(open),
      high: round(high),
      low: round(low),
      close: round(close),
      volume: round(volume),
    })
    price = close
  }

  return calibrate(candles, anchorPrice(symbol))
}

/** 等比缩放价格轴，使最后一根收盘价等于目标价（保持 K 线形态不变） */
function calibrate(candles: Kline[], target: number): Kline[] {
  const last = candles[candles.length - 1]
  if (!last || last.close === 0) return candles

  const factor = target / last.close
  return candles.map((k) => ({
    ...k,
    open: round(k.open * factor),
    high: round(k.high * factor),
    low: round(k.low * factor),
    close: round(k.close * factor),
  }))
}

/** 基于 mock K 线生成 24h 概览（lastPrice 与 K 线末根收盘价一致） */
export function generateTicker(symbol: string, candles: Kline[]): Ticker24h {
  const last = candles.length ? candles[candles.length - 1].close : anchorPrice(symbol)
  const first = candles.length ? candles[0].open : last
  const priceChange = last - first
  const priceChangePercent = first ? (priceChange / first) * 100 : 0
  const highs = candles.map((c) => c.high)
  const lows = candles.map((c) => c.low)
  const volume = candles.reduce((sum, c) => sum + c.volume, 0)

  return {
    symbol,
    lastPrice: last,
    priceChange,
    priceChangePercent,
    high: highs.length ? Math.max(...highs) : last,
    low: lows.length ? Math.min(...lows) : last,
    volume,
    quoteVolume: volume * last,
    open: first,
  }
}

/** 生成 mock 盘口（以锚点价为中间价） */
export function generateOrderBook(symbol: string, mid: number, depth = 12): {
  asks: OrderBookLevel[]
  bids: OrderBookLevel[]
} {
  const rand = mulberry32(hashSymbolTick(symbol))
  const tick = mid >= 1000 ? 0.5 : mid >= 100 ? 0.05 : 0.0001

  const build = (side: 1 | -1): OrderBookLevel[] => {
    let total = 0
    return Array.from({ length: depth }, (_, i) => {
      const amount = round((0.05 + rand() * 1.6) * (mid > 1000 ? 0.8 : 40))
      total += amount
      return {
        price: round(mid + side * tick * (i + 1)),
        amount,
        total: round(total),
      }
    })
  }

  // 与 Binance /api/v3/depth 保持一致：asks 升序、bids 降序，即首档即最优价
  return { asks: build(1), bids: build(-1) }
}

/** 生成 mock 成交明细（以锚点价为基准） */
export function generateTrades(symbol: string, mid: number, count = 20): Trade[] {
  const rand = mulberry32(hashSymbolTick(symbol) + count)
  const tick = mid >= 1000 ? 0.5 : mid >= 100 ? 0.05 : 0.0001
  const now = Date.now()

  return Array.from({ length: count }, (_, i) => ({
    id: now - i * 1000 + i,
    price: round(mid + (rand() - 0.5) * tick * 8),
    amount: round((0.01 + rand() * 0.8) * (mid > 1000 ? 0.5 : 20)),
    time: now - i * 1200,
    isBuyerMaker: rand() > 0.5,
  }))
}

/** 每一 tick 变化的种子，保证盘口/成交在多次调用间有变化 */
function hashSymbolTick(symbol: string): number {
  return hashString(`${symbol}-${Math.floor(Date.now() / 3000)}`)
}

function round(v: number): number {
  return Number(v.toFixed(8))
}