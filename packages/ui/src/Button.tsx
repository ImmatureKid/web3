import type * as React from 'react'
import { cx } from './utils'

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** 视觉变体：default 为描边，primary 为主色实心 */
  variant?: 'default' | 'primary'
  /** 尺寸：sm 更紧凑，md 为默认 */
  size?: 'sm' | 'md'
}

/**
 * 按钮。
 *
 * 默认 `type="button"`：HTML 的 `<button>` 默认 type 是 `submit`，
 * 放在 `<form>` 里会意外提交表单，组件库层面直接给出更安全的默认值。
 */
export function Button({
  variant = 'default',
  size = 'md',
  type = 'button',
  className,
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cx(
        'ui-btn',
        variant === 'primary' && 'ui-btn-primary',
        size === 'sm' && 'ui-btn-sm',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  )
}
