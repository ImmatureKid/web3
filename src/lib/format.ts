/** 数值 / 时间格式化工具 */

import { formatUnits, parseUnits } from 'viem'

/** 根据价格量级自适应小数位 */
export function priceDigits(price: number): number {
  if (!Number.isFinite(price)) return 2
  if (price >= 1000) return 2
  if (price >= 1) return 4
  if (price >= 0.01) return 5
  return 8
}

export function formatPrice(value: number | undefined | null, digits?: number): string {
  if (value === undefined || value === null || !Number.isFinite(value)) return '--'
  const d = digits ?? priceDigits(value)
  return value.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })
}

/** 保留固定小数位（表格里的数量等） */
export function formatFixed(value: number | undefined | null, digits = 4): string {
  if (value === undefined || value === null || !Number.isFinite(value)) return '--'
  return value.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })
}

/** 大数字紧凑显示：1.23K / 4.56M / 7.89B */
export function formatCompact(value: number | undefined | null, digits = 2): string {
  if (value === undefined || value === null || !Number.isFinite(value)) return '--'
  const abs = Math.abs(value)
  if (abs >= 1e9) return `${(value / 1e9).toFixed(digits)}B`
  if (abs >= 1e6) return `${(value / 1e6).toFixed(digits)}M`
  if (abs >= 1e3) return `${(value / 1e3).toFixed(digits)}K`
  return value.toFixed(digits)
}

export function formatPercent(value: number | undefined | null): string {
  if (value === undefined || value === null || !Number.isFinite(value)) return '--'
  return `${value >= 0 ? '+' : ''}${value.toFixed(2)}%`
}

/** HH:MM:SS */
export function formatTime(ts: number): string {
  const d = new Date(ts)
  return [d.getHours(), d.getMinutes(), d.getSeconds()]
    .map((n) => String(n).padStart(2, '0'))
    .join(':')
}

/** MM-DD HH:mm */
export function formatDateTime(ts: number): string {
  const d = new Date(ts)
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${mm}-${dd} ${formatTime(ts).slice(0, 5)}`
}

export function shortAddress(address?: string, size = 4): string {
  if (!address) return '--'
  if (address.length <= size * 2 + 2) return address
  return `${address.slice(0, size)}...${address.slice(-size)}`
}

/** 十六进制数据（calldata / 签名 / 哈希）截断展示 */
export function shortHex(hex?: string, head = 10, tail = 8): string {
  if (!hex || hex === '0x') return '0x'
  if (hex.length <= head + tail + 2) return hex
  return `${hex.slice(0, head)}...${hex.slice(-tail)}`
}

/** 数值转科学计数法（代币数量等） */
export function formatAmount(value: number | undefined | null): string {
  if (value === undefined || value === null || !Number.isFinite(value)) return '--'
  if (value === 0) return '0'
  if (value < 0.0001) return value.toExponential(4)
  if (value < 1) return value.toFixed(6)
  if (value < 1000) return value.toFixed(4)
  return formatCompact(value)
}

/**
 * 代币数量格式化：bigint（最小单位）→ 可读字符串。
 *
 * 链上代币数量一律是 bigint，直接 `Number()` 会丢精度
 * （USDC 有 6 位小数，1e18 量级就会超过 Number 的安全整数范围），
 * 所以先用 viem 的 `formatUnits` 在「字符串域」做十进制换算，再转数字展示。
 */
export function formatTokenAmount(
  value: bigint | undefined | null,
  decimals = 18,
): string {
  if (value === undefined || value === null) return '--'
  try {
    const raw = formatUnits(value, decimals)
    const n = Number(raw)
    if (!Number.isFinite(n)) return raw
    return formatAmount(n)
  } catch {
    return '--'
  }
}

/**
 * 用户输入的代币数量 → bigint（最小单位）。
 *
 * 返回 undefined 表示输入非法或超出精度。
 *
 * ⚠️ 实测坑：viem 的 `parseUnits` 对「小数位超过精度」的输入是**静默截断**而非报错
 * （`parseUnits('0.0000001', 6)` 直接得到 `0n`，`{ strict: true }` 也不例外，
 * strict 只拦「不是合法十进制数」的情况）。
 * 如果不提前拦掉，用户输入 0.0000001 会变成一笔 approve(0) / transfer(0) 的空交易，
 * 白白浪费 Gas 还以为「转错了没反应」。所以这里显式检查小数位数。
 */
export function parseTokenAmount(input: string, decimals = 18): bigint | undefined {
  const v = input.trim()
  if (!v || !/^\d*\.?\d*$/.test(v)) return undefined

  // 小数位数超过该代币的精度 → 视为非法输入
  const dot = v.indexOf('.')
  if (dot >= 0 && v.length - dot - 1 > decimals) return undefined

  try {
    return parseUnits(v, decimals)
  } catch {
    return undefined
  }
}