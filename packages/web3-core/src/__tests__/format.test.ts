import { describe, expect, it } from 'vitest'
import {
  formatAmount,
  formatCompact,
  formatFixed,
  formatPercent,
  formatPrice,
  formatTokenAmount,
  parseTokenAmount,
  priceDigits,
  shortAddress,
  shortHex,
} from '../lib/format'

/**
 * 格式化函数是整个项目「数据 → 界面」的唯一入口，
 * 逻辑层出错会直接表现为界面上数字对不上，所以必须锁死行为。
 */
describe('priceDigits', () => {
  it('按量级自适应小数位', () => {
    expect(priceDigits(68000)).toBe(2)
    expect(priceDigits(3500)).toBe(2)
    expect(priceDigits(150)).toBe(4)
    expect(priceDigits(0.52)).toBe(5)
    expect(priceDigits(0.0012)).toBe(8)
  })

  it('非有限数回落到 2 位', () => {
    expect(priceDigits(Number.NaN)).toBe(2)
    expect(priceDigits(Number.POSITIVE_INFINITY)).toBe(2)
  })
})

describe('formatPrice', () => {
  it('空值返回 --', () => {
    expect(formatPrice(undefined)).toBe('--')
    expect(formatPrice(null)).toBe('--')
    expect(formatPrice(Number.NaN)).toBe('--')
  })

  it('千分位 + 固定小数位', () => {
    expect(formatPrice(68000)).toBe('68,000.00')
    expect(formatPrice(1234.5678, 2)).toBe('1,234.57')
  })
})

describe('formatFixed', () => {
  it('保留指定小数位', () => {
    expect(formatFixed(1.23456, 4)).toBe('1.2346')
    expect(formatFixed(1.23456, 2)).toBe('1.23')
  })

  it('空值返回 --', () => {
    expect(formatFixed(undefined)).toBe('--')
  })
})

describe('formatCompact', () => {
  it('大数字转 K / M / B', () => {
    expect(formatCompact(1234)).toBe('1.23K')
    expect(formatCompact(1234567)).toBe('1.23M')
    expect(formatCompact(1234567890)).toBe('1.23B')
  })

  it('小数字保持原样', () => {
    expect(formatCompact(12.345)).toBe('12.35')
  })
})

describe('formatPercent', () => {
  it('正数带 + 号', () => {
    expect(formatPercent(1.234)).toBe('+1.23%')
  })

  it('负数保留负号', () => {
    expect(formatPercent(-1.234)).toBe('-1.23%')
  })

  it('空值返回 --', () => {
    expect(formatPercent(undefined)).toBe('--')
  })
})

describe('shortAddress', () => {
  const addr = '0x1234567890abcdef1234567890abcdef12345678'

  it('截断成 头...尾', () => {
    expect(shortAddress(addr)).toBe('0x12...5678')
  })

  it('自定义长度', () => {
    expect(shortAddress(addr, 6)).toBe('0x1234...345678')
  })

  it('短地址原样返回', () => {
    expect(shortAddress('0xabcd')).toBe('0xabcd')
  })

  it('空值返回 --', () => {
    expect(shortAddress(undefined)).toBe('--')
  })
})

describe('shortHex', () => {
  it('0x 与空串都返回 0x', () => {
    expect(shortHex(undefined)).toBe('0x')
    expect(shortHex('0x')).toBe('0x')
  })

  it('足够短则原样返回', () => {
    expect(shortHex('0xabcd')).toBe('0xabcd')
  })

  it('过长则截断', () => {
    const hex = `0x${'a'.repeat(40)}`
    expect(shortHex(hex, 10, 8)).toBe(`0x${'a'.repeat(8)}...${'a'.repeat(8)}`)
  })
})

describe('formatAmount', () => {
  it('0 返回 0', () => {
    expect(formatAmount(0)).toBe('0')
  })

  it('极小值用科学计数法', () => {
    expect(formatAmount(0.00001)).toBe('1.0000e-5')
  })

  it('小于 1 保留 6 位', () => {
    expect(formatAmount(0.5)).toBe('0.500000')
  })

  it('大于 1000 转紧凑格式', () => {
    expect(formatAmount(12345)).toBe('12.35K')
  })
})

describe('formatTokenAmount', () => {
  it('18 位小数的 1 个代币显示为 1', () => {
    expect(formatTokenAmount(10n ** 18n)).toBe('1.0000')
  })

  it('6 位小数的 USDC', () => {
    expect(formatTokenAmount(1234567n, 6)).toBe('1.2346')
  })

  it('空值返回 --', () => {
    expect(formatTokenAmount(undefined)).toBe('--')
  })
})

describe('parseTokenAmount', () => {
  it('合法输入转 bigint', () => {
    expect(parseTokenAmount('1', 18)).toBe(10n ** 18n)
    expect(parseTokenAmount('1.5', 6)).toBe(1500000n)
  })

  it('空串 / 非法字符返回 undefined', () => {
    expect(parseTokenAmount('', 18)).toBeUndefined()
    expect(parseTokenAmount('abc', 18)).toBeUndefined()
    expect(parseTokenAmount('-1', 18)).toBeUndefined()
  })

  it('小数位超过精度时返回 undefined（不能静默截断成 0）', () => {
    // viem 的 parseUnits 会把 0.0000001 截断成 0n，必须提前拦掉
    expect(parseTokenAmount('0.0000001', 6)).toBeUndefined()
  })

  it('小数位刚好等于精度是合法的', () => {
    expect(parseTokenAmount('0.000001', 6)).toBe(1n)
  })
})