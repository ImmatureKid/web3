import type * as React from 'react'
import { cx } from './utils'

export interface SkeletonProps extends React.HTMLAttributes<HTMLDivElement> {
  /** 高度，默认 1rem */
  height?: number | string
}

/** 加载骨架屏 */
export function Skeleton({ height = '1rem', className, style, ...rest }: SkeletonProps) {
  return (
    <div
      className={cx('ui-skeleton', className)}
      style={{ height, ...style }}
      aria-hidden
      {...rest}
    />
  )
}
