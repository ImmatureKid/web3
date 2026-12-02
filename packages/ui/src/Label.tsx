import type * as React from 'react'
import { cx } from './utils'

export type LabelProps = React.LabelHTMLAttributes<HTMLLabelElement> & {
  /**
   * 渲染成什么标签。
   *
   * 表单里的标签应该是 `<label>`；但有些地方只是「一段灰色小标题」
   * （例如只读的展示项），用 `<label>` 语义不对，这时传 `as="div"`。
   */
  as?: 'label' | 'div' | 'span'
}

/** 表单字段标签 */
export function Label({ as = 'label', className, children, ...rest }: LabelProps) {
  const Tag = as as 'label'
  return (
    <Tag className={cx('ui-label', className)} {...rest}>
      {children}
    </Tag>
  )
}