import type * as React from 'react'
import { cx } from './utils'

export type TnumProps = React.HTMLAttributes<HTMLElement> & {
  /** 渲染成什么标签（默认 span） */
  as?: 'span' | 'div' | 'dd' | 'dt' | 'code' | 'p' | 'pre'
}

/**
 * 等宽数字。
 *
 * 行情类界面里价格、涨跌额、成交量需要**纵向逐位对齐**才能快速比大小，
 * 默认比例数字（proportional numerals）每行宽度不同，肉眼很难逐行比较。
 * `font-variant-numeric: tabular-nums` 让所有数字占位等宽。
 */
export function Tnum({ as = 'span', className, children, ...rest }: TnumProps) {
  const Tag = as as 'span'
  return (
    <Tag className={cx('ui-tnum', className)} {...rest}>
      {children}
    </Tag>
  )
}