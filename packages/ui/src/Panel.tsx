import type * as React from 'react'
import { cx } from './utils'

/* ------------------------------------------------------------------ *
 * Panel：带标题栏的容器
 * ------------------------------------------------------------------ */

/** Panel 允许渲染成的标签 */
export type PanelTag = 'div' | 'section' | 'header' | 'article' | 'aside'

/**
 * 标题栏左侧内容。
 *
 * 这里必须把 HTMLAttributes 自带的 `title?: string` 排除掉：
 * 原生 title 是「悬浮提示」，而面板的 title 是「标题栏内容」（可以是任意节点）。
 * 两者同名不同义，不 Omit 的话 TS 会直接报「类型不兼容」。
 */
export interface PanelProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> {
  title?: React.ReactNode
  /** 标题栏右侧操作区 */
  actions?: React.ReactNode
  /**
   * 渲染成什么标签。
   *
   * 面板在语义上不总是 div——页面级容器用 `section`、卡片头用 `header`
   * 更利于无障碍与 SEO，所以这里允许换标签。
   * TS 上按 `div` 的 props 收窄（HTMLAttributes 对这些标签基本通用）。
   */
  as?: PanelTag
}

function PanelRoot({
  title,
  actions,
  className,
  children,
  as = 'div',
  ...rest
}: PanelProps) {
  const Tag = as as 'div'
  const hasHeader = title !== undefined || actions !== undefined
  return (
    <Tag className={cx('ui-panel', className)} {...rest}>
      {hasHeader && (
        <div className="ui-panel-header">
          <span className="ui-panel-title">{title}</span>
          {actions !== undefined && <div className="ui-panel-actions">{actions}</div>}
        </div>
      )}
      {children}
    </Tag>
  )
}

function PanelHeader({
  className,
  children,
  as = 'div',
  ...rest
}: React.HTMLAttributes<HTMLDivElement> & { as?: PanelTag }) {
  const Tag = as as 'div'
  return (
    <Tag className={cx('ui-panel-header', className)} {...rest}>
      {children}
    </Tag>
  )
}

function PanelTitle({ className, children, ...rest }: React.HTMLAttributes<HTMLSpanElement>) {
  return (
    <span className={cx('ui-panel-title', className)} {...rest}>
      {children}
    </span>
  )
}

function PanelActions({ className, children, ...rest }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cx('ui-panel-actions', className)} {...rest}>
      {children}
    </div>
  )
}

function PanelBody({ className, children, ...rest }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cx('ui-panel-body', className)} {...rest}>
      {children}
    </div>
  )
}

/**
 * 组合式导出：`Panel.Header` / `Panel.Title` / `Panel.Actions` / `Panel.Body`。
 *
 * 用 Object.assign 而不是嵌套对象字面量，是为了保留每个子组件各自的
 * props 类型（Panel.Header 的 props 与 Panel 完全不同）。
 */
export const Panel = Object.assign(PanelRoot, {
  Header: PanelHeader,
  Title: PanelTitle,
  Actions: PanelActions,
  Body: PanelBody,
})