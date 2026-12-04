import { WS_BASE } from '../config/constants'
import type { Kline, Timeframe } from '../types/market'
import { t } from '../i18n'

/**
 * Binance K 线 WebSocket 订阅。
 * 连接失败（网络受限 / 被墙）时抛错，由调用方降级为本地模拟推送。
 */

export interface KlineStreamPayload {
  candle: Kline
  /** 该根 K 线是否已收盘 */
  closed: boolean
}

interface BinanceWsKline {
  e: 'kline'
  k: {
    t: number
    o: string
    h: string
    l: string
    c: string
    v: string
    x: boolean
  }
}

export function buildKlineStreamUrl(symbol: string, timeframe: Timeframe): string {
  return `${WS_BASE}/ws/${symbol.toLowerCase()}@kline_${timeframe}`
}

export function connectKlineStream(
  symbol: string,
  timeframe: Timeframe,
  onMessage: (payload: KlineStreamPayload) => void,
  onError?: (error: Error) => void,
): () => void {
  let socket: WebSocket | null = null
  let closed = false

  try {
    socket = new WebSocket(buildKlineStreamUrl(symbol, timeframe))
  } catch (err) {
    onError?.(err instanceof Error ? err : new Error(t('error.wsCreateFailed')))
    return () => {}
  }

  socket.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data as string) as BinanceWsKline
      if (data.e !== 'kline') return
      const k = data.k
      onMessage({
        candle: {
          time: Math.floor(k.t / 1000),
          open: Number(k.o),
          high: Number(k.h),
          low: Number(k.l),
          close: Number(k.c),
          volume: Number(k.v),
        },
        closed: k.x,
      })
    } catch {
      // 忽略无法解析的帧
    }
  }

  socket.onerror = () => {
    if (!closed) onError?.(new Error(t('error.wsError')))
  }

  socket.onclose = () => {
    if (!closed) onError?.(new Error(t('error.wsClosed')))
  }

  return () => {
    closed = true
    socket?.close()
    socket = null
  }
}