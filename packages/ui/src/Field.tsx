import type * as React from 'react'
import { cx } from './utils'

export interface FieldProps extends React.InputHTMLAttributes<HTMLInputElement> {
  /**
   * 是否用等宽数字渲染。
   *
   * 金额 / 数量类输入框里的数字需要和右侧的等宽展示对齐，
   * 否则输入过程中数字宽度会跳变。
   */
  numeric?: boolean
}

/** 单行输入框 */
export function Field({ numeric, className, ...rest }: FieldProps) {
  return <input className={cx('ui-field', numeric && 'ui-tnum', className)} {...rest} />
}

export type TextareaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement>

/** 多行文本域，与 Field 共用视觉样式 */
export function Textarea({ className, ...rest }: TextareaProps) {
  return <textarea className={cx('ui-field', className)} {...rest} />
}

export type SelectProps = React.SelectHTMLAttributes<HTMLSelectElement>

/** 下拉选择框，与 Field 共用视觉样式 */
export function Select({ className, ...rest }: SelectProps) {
  return <select className={cx('ui-field', className)} {...rest} />
}