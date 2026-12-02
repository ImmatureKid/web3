import { useEffect, useRef, useState } from 'react'
import { connectKlineStream } from '../api/stream'
import { anchorPrice } from '../lib/mock'
import type { Kline, Timeframe } from '../types/market'

export type LiveStatus = 'connecting' | 'live' | 'mock'

/**
 * 实时 K 线推送。
 * 优先使用 Binance WebSocket；连接失败时自动降级为本地模拟推送，
 * 保证图表始终有数据流动（界面上会标注「模拟数据」）。
 *
 * 模拟推送会复用种子 K 线的时间戳，只更新最后一根（而非不断追加新 K 线），
 * 以免时间轴跳变、价格漂移，与概览/盘口价格失去一致性。
 */
export function useLiveKline(
  symbol: string,
  timeframe: Timeframe,
  seedCandle?: Kline,
) {
  const [liveCandle, setLiveCandle] = useState<Kline | null>(null)
  const [status, setStatus] = useState<LiveStatus>('connecting')

  const seedRef = useRef<Kline | undefined>(seedCandle)

  useEffect(() => {
    seedRef.current = seedCandle
  }, [seedCandle])

  useEffect(() => {
    setLiveCandle(null)
    setStatus('connecting')

    let disposed = false
    let mockTimer: number | null = null

    const stopMock = () => {
      if (mockTimer !== null) {
        window.clearInterval(mockTimer)
        mockTimer = null
      }
    }

    /** 本地模拟推送：复用种子 K 线的时间戳，收盘价锚定锚点价 */
    const startMock = () => {
      if (disposed || mockTimer !== null) return
      setStatus('mock')

      const tick = () => {
        const seed = seedRef.current
        const anchor = anchorPrice(symbol)
        // 收盘价严格锚定到锚点价，保证与 24h 概览 / 盘口中间价完全一致
        const close = anchor
        const open = seed?.open ?? anchor * 0.9998

        const candle: Kline = {
          // 沿用种子 K 线的时间戳：更新最后一根，而非追加新的一根
          time: seed?.time ?? Math.floor(Date.now() / 1000),
          open,
          high: Math.max(open, close) * (1 + Math.random() * 0.0003),
          low: Math.min(open, close) * (1 - Math.random() * 0.0003),
          close,
          volume: (seed?.volume ?? 100) * (0.99 + Math.random() * 0.02),
        }
        seedRef.current = candle
        setLiveCandle(candle)
      }

      tick()
      mockTimer = window.setInterval(tick, 2000)
    }

    const disposeStream = connectKlineStream(
      symbol,
      timeframe,
      ({ candle }) => {
        if (disposed) return
        stopMock()
        setStatus('live')
        seedRef.current = candle
        setLiveCandle(candle)
      },
      () => {
        if (disposed) return
        startMock()
      },
    )

    return () => {
      disposed = true
      stopMock()
      disposeStream()
    }
  }, [symbol, timeframe])

  return { liveCandle, status }
}