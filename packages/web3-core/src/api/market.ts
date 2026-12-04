import { REST_BASE } from '../config/constants'
import { fetchJson, buildQuery } from './http'
import { t } from '../i18n'
import {
  anchorPrice,
  generateKlines,
  generateOrderBook,
  generateTicker,
  generateTrades,
} from '../lib/mock'
import type {
  DataSource,
  Kline,
  OrderBookLevel,
  Ticker24h,
  Timeframe,
  Trade,
} from '../types/market'

/**
 * 行情数据访问层（REST）。
 * 每个方法都会返回 { data, source }：公网接口可用时 source='live'，
 * 不可用时自动降级为本地 mock，保证前端在离线/受限网络下仍可运行。
 */

export interface MarketPayload<T> {
  data: T
  source: DataSource
  /** 降级原因（仅 source==='mock' 时有值） */
  reason?: string
}

type BinanceKline = [
  number, string, string, string, string, string, number, ...unknown[],
]

interface BinanceTicker24h {
  symbol: string
  lastPrice: string
  priceChange: string
  priceChangePercent: string
  highPrice: string
  lowPrice: string
  volume: string
  quoteVolume: string
  openPrice: string
}

interface BinanceDepth {
  bids: [string, string][]
  asks: [string, string][]
}

interface BinanceTrade {
  id: number
  price: string
  qty: string
  time: number
  isBuyerMaker: boolean
}

/** 行情请求超时时间：网络受限时快速失败并降级到 mock，避免首屏长时间空白 */
const REQUEST_TIMEOUT = 3500

/** 拉取历史 K 线 */
export async function fetchKlines(
  symbol: string,
  timeframe: Timeframe,
  limit = 300,
): Promise<MarketPayload<Kline[]>> {
  const url = `${REST_BASE}/api/v3/klines${buildQuery({ symbol, interval: timeframe, limit })}`
  try {
    const raw = await fetchJson<BinanceKline[]>(url, REQUEST_TIMEOUT)
    const data = raw.map((row) => ({
      time: Math.floor(row[0] / 1000),
      open: Number(row[1]),
      high: Number(row[2]),
      low: Number(row[3]),
      close: Number(row[4]),
      volume: Number(row[5]),
    }))
    return { data, source: 'live' }
  } catch (err) {
    return {
      data: generateKlines(symbol, timeframe, limit),
      source: 'mock',
      reason: err instanceof Error ? err.message : t('error.marketUnavailable'),
    }
  }
}

/** 拉取 24 小时行情概览 */
export async function fetchTicker(symbol: string): Promise<MarketPayload<Ticker24h>> {
  const url = `${REST_BASE}/api/v3/ticker/24hr${buildQuery({ symbol })}`
  try {
    const raw = await fetchJson<BinanceTicker24h>(url, REQUEST_TIMEOUT)
    return {
      data: {
        symbol: raw.symbol,
        lastPrice: Number(raw.lastPrice),
        priceChange: Number(raw.priceChange),
        priceChangePercent: Number(raw.priceChangePercent),
        high: Number(raw.highPrice),
        low: Number(raw.lowPrice),
        volume: Number(raw.volume),
        quoteVolume: Number(raw.quoteVolume),
        open: Number(raw.openPrice),
      },
      source: 'live',
    }
  } catch (err) {
    const candles = generateKlines(symbol, '1h', 24)
    return {
      data: generateTicker(symbol, candles),
      source: 'mock',
      reason: err instanceof Error ? err.message : t('error.marketUnavailable'),
    }
  }
}

/** 拉取盘口（买盘 / 卖盘） */
export async function fetchOrderBook(
  symbol: string,
  limit = 20,
): Promise<MarketPayload<{ asks: OrderBookLevel[]; bids: OrderBookLevel[] }>> {
  const url = `${REST_BASE}/api/v3/depth${buildQuery({ symbol, limit })}`
  try {
    const raw = await fetchJson<BinanceDepth>(url, REQUEST_TIMEOUT)
    const toLevels = (rows: [string, string][]): OrderBookLevel[] => {
      let total = 0
      return rows.map(([price, amount]) => {
        const amt = Number(amount)
        total += amt
        return { price: Number(price), amount: amt, total }
      })
    }
    return {
      data: { asks: toLevels(raw.asks), bids: toLevels(raw.bids) },
      source: 'live',
    }
  } catch (err) {
    return {
      data: generateOrderBook(symbol, anchorPrice(symbol)),
      source: 'mock',
      reason: err instanceof Error ? err.message : t('error.marketUnavailable'),
    }
  }
}

/** 拉取最近成交 */
export async function fetchRecentTrades(
  symbol: string,
  limit = 20,
): Promise<MarketPayload<Trade[]>> {
  const url = `${REST_BASE}/api/v3/trades${buildQuery({ symbol, limit })}`
  try {
    const raw = await fetchJson<BinanceTrade[]>(url, REQUEST_TIMEOUT)
    return {
      data: raw.map((t) => ({
        id: t.id,
        price: Number(t.price),
        amount: Number(t.qty),
        time: t.time,
        isBuyerMaker: t.isBuyerMaker,
      })),
      source: 'live',
    }
  } catch (err) {
    return {
      data: generateTrades(symbol, anchorPrice(symbol), limit),
      source: 'mock',
      reason: err instanceof Error ? err.message : t('error.marketUnavailable'),
    }
  }
}