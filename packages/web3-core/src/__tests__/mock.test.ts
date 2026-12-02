import { describe, expect, it } from 'vitest'
import {
  anchorPrice,
  basePriceOf,
  generateKlines,
  generateOrderBook,
  generateTicker,
  generateTrades,
  timeframeSeconds,
} from '../lib/mock'
import { TIMEFRAMES } from '../config/constants'

/**
 * Mock 数据的意义在于「接口挂了界面也不能塌」，
 * 同时它必须**自洽**：概览价、盘口中间价、K 线末根收盘价要能对上。
 * 所以这里重点测一致性，而不是具体数值。
 */
describe('basePriceOf', () => {
  it('已知交易对返回基准价', () => {
    expect(basePriceOf('BTCUSDT')).toBe(68000)
    expect(basePriceOf('ETHUSDT')).toBe(3500)
  })

  it('未知交易对回落到 100', () => {
    expect(basePriceOf('FOOBAR')).toBe(100)
  })
})

describe('anchorPrice', () => {
  it('同一 symbol 恒定（可复现）', () => {
    expect(anchorPrice('BTCUSDT')).toBe(anchorPrice('BTCUSDT'))
  })

  it('不同 symbol 锚点不同', () => {
    expect(anchorPrice('BTCUSDT')).not.toBe(anchorPrice('ETHUSDT'))
  })
})

describe('timeframeSeconds', () => {
  it('与 TIMEFRAMES 表一致', () => {
    for (const tf of TIMEFRAMES) {
      expect(timeframeSeconds(tf.value)).toBe(tf.seconds)
    }
  })

  it('未知周期回落到 3600', () => {
    expect(timeframeSeconds('bogus' as never)).toBe(3600)
  })
})

describe('generateKlines', () => {
  it('返回指定根数', () => {
    expect(generateKlines('BTCUSDT', '1h', 50)).toHaveLength(50)
  })

  it('末根收盘价严格等于锚点价（各面板价格自洽）', () => {
    const candles = generateKlines('BTCUSDT', '1h', 30)
    const last = candles[candles.length - 1]
    expect(last.close).toBe(anchorPrice('BTCUSDT'))
  })

  it('每根满足 low <= open/close <= high', () => {
    const candles = generateKlines('ETHUSDT', '15m', 40)
    for (const k of candles) {
      expect(k.high).toBeGreaterThanOrEqual(Math.max(k.open, k.close))
      expect(k.low).toBeLessThanOrEqual(Math.min(k.open, k.close))
      expect(k.low).toBeGreaterThan(0)
    }
  })

  it('时间戳递增且间隔等于周期秒数', () => {
    const candles = generateKlines('BTCUSDT', '5m', 10)
    const step = timeframeSeconds('5m')
    for (let i = 1; i < candles.length; i++) {
      expect(candles[i].time - candles[i - 1].time).toBe(step)
    }
  })
})

describe('generateTicker', () => {
  it('lastPrice 与 K 线末根收盘价一致', () => {
    const candles = generateKlines('BTCUSDT', '1h', 30)
    const ticker = generateTicker('BTCUSDT', candles)
    expect(ticker.lastPrice).toBe(candles[candles.length - 1].close)
  })

  it('high 是所有 high 的最大值', () => {
    const candles = generateKlines('ETHUSDT', '1h', 30)
    const ticker = generateTicker('ETHUSDT', candles)
    expect(ticker.high).toBe(Math.max(...candles.map((c) => c.high)))
  })

  it('空 K 线时回落到锚点价', () => {
    const ticker = generateTicker('BTCUSDT', [])
    expect(ticker.lastPrice).toBe(anchorPrice('BTCUSDT'))
  })
})

describe('generateOrderBook', () => {
  const book = generateOrderBook('BTCUSDT', 68000, 5)

  it('档位数量正确', () => {
    expect(book.asks).toHaveLength(5)
    expect(book.bids).toHaveLength(5)
  })

  it('asks 升序（首档最优），bids 降序（首档最优）', () => {
    for (let i = 1; i < book.asks.length; i++) {
      expect(book.asks[i].price).toBeGreaterThan(book.asks[i - 1].price)
    }
    for (let i = 1; i < book.bids.length; i++) {
      expect(book.bids[i].price).toBeLessThan(book.bids[i - 1].price)
    }
  })

  it('total 是累计量，单调递增', () => {
    for (let i = 1; i < book.asks.length; i++) {
      expect(book.asks[i].total).toBeGreaterThan(book.asks[i - 1].total)
    }
  })
})

describe('generateTrades', () => {
  it('返回指定条数', () => {
    expect(generateTrades('BTCUSDT', 68000, 12)).toHaveLength(12)
  })

  it('价格围绕中间价波动', () => {
    const trades = generateTrades('BTCUSDT', 68000, 20)
    for (const t of trades) {
      expect(Math.abs(t.price - 68000)).toBeLessThan(68000 * 0.01)
    }
  })
})