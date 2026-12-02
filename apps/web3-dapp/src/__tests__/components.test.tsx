import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Panel, Tnum } from '@web3/ui'
import { formatPrice } from '@web3/core/lib/format'

/**
 * 跨包集成测试。
 *
 * 这组测试验证的是 **monorepo 改造后最容易出问题的那一环**：
 * app 通过 `@web3/ui` / `@web3/core` 拿到的到底是源码还是产物、
 * 解析路径在 dev 与 test 下是否一致、组件的 class 是否真的带上了。
 *
 * 如果这里挂了，通常意味着：
 * - workspace 包的 `exports` 字段写错了
 * - vitest 的 alias 没配对，解析到了不存在的路径
 * - ui 包忘了在 index.ts 里导出新组件
 */
describe('@web3/ui 在 app 中可用', () => {
  it('Panel 渲染出 ui-panel', () => {
    const { container } = render(<Panel>面板内容</Panel>)
    expect(container.firstElementChild).toHaveClass('ui-panel')
    expect(screen.getByText('面板内容')).toBeInTheDocument()
  })

  it('Tnum 渲染出 ui-tnum', () => {
    render(<Tnum>1234.56</Tnum>)
    expect(screen.getByText('1234.56')).toHaveClass('ui-tnum')
  })
})

describe('@web3/core 在 app 中可用', () => {
  it('formatPrice 返回带千分位的字符串', () => {
    expect(formatPrice(68000)).toBe('68,000.00')
  })
})

describe('ui 组件与 core 格式化组合使用', () => {
  it('价格用 Tnum 渲染时带 ui-tnum 与 app 主题色', () => {
    render(<Tnum className="text-app-up">{formatPrice(1234.5)}</Tnum>)
    const el = screen.getByText('1,234.50')
    expect(el).toHaveClass('ui-tnum', 'text-app-up')
  })
})