import type * as React from 'react'
import { cx } from './utils'

export interface ChipProps extends React.HTMLAttributes<HTMLSpanElement> {
  /**
   * 语义色调：
   * - `live` 绿色：表示「实时 / 已连接」
   * - `mock` 黄色：表示「模拟数据 / 未接真实后端」
   * - `default` 中性：其他状态
   */
  tone?: 'default' | 'live' | 'mock'
}

export function Chip({ tone = 'default', className, children, ...rest }: ChipProps) {
  return (
    <span
      className={cx('ui-chip', tone === 'live' && 'ui-chip-live', tone === 'mock' && 'ui-chip-mock', className)}
      {...rest}
    >
      {children}
    </span>
  )
}
