import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Button, Chip, Field, Label, Panel, Skeleton, Tnum, cx } from '../index'

/**
 * 组件库测试。
 *
 * 测的核心不是「组件能不能渲染」（那是 React 自己的事），
 * 而是**组件对外承诺的契约**：
 * 1. 渲染成什么标签（语义正确）
 * 2. 输出什么 class（样式层依赖它）
 * 3. 默认值是否安全（比如 Button 默认 type="button"）
 */
describe('cx', () => {
  it('拼接非空片段', () => {
    expect(cx('a', 'b')).toBe('a b')
  })

  it('忽略 false / null / undefined', () => {
    expect(cx('a', false, null, undefined, 'b')).toBe('a b')
  })
})

describe('Panel', () => {
  it('默认渲染成 div，并带 ui-panel', () => {
    const { container } = render(<Panel>内容</Panel>)
    const el = container.firstElementChild as HTMLElement
    expect(el.tagName).toBe('DIV')
    expect(el).toHaveClass('ui-panel')
  })

  it('as="section" 时渲染成 section', () => {
    const { container } = render(<Panel as="section">内容</Panel>)
    expect(container.firstElementChild?.tagName).toBe('SECTION')
  })

  it('传 title 时自动生成标题栏', () => {
    render(<Panel title="行情概览">内容</Panel>)
    expect(screen.getByText('行情概览')).toHaveClass('ui-panel-title')
  })

  it('未传 title / actions 时不生成标题栏', () => {
    const { container } = render(<Panel>内容</Panel>)
    expect(container.querySelector('.ui-panel-header')).toBeNull()
  })

  it('合并外部 className', () => {
    const { container } = render(<Panel className="p-4">内容</Panel>)
    expect(container.firstElementChild).toHaveClass('ui-panel', 'p-4')
  })
})

describe('Button', () => {
  it('默认 type 是 button，避免在 form 里意外提交', () => {
    render(<Button>点击</Button>)
    expect(screen.getByRole('button')).toHaveAttribute('type', 'button')
  })

  it('variant="primary" 时加 ui-btn-primary', () => {
    render(<Button variant="primary">主按钮</Button>)
    const btn = screen.getByRole('button')
    expect(btn).toHaveClass('ui-btn')
    expect(btn).toHaveClass('ui-btn-primary')
  })

  it('默认 variant 不带 ui-btn-primary', () => {
    render(<Button>次按钮</Button>)
    expect(screen.getByRole('button')).not.toHaveClass('ui-btn-primary')
  })

  it('disabled 时按钮不可用', () => {
    render(<Button disabled>禁用</Button>)
    expect(screen.getByRole('button')).toBeDisabled()
  })
})

describe('Chip', () => {
  it('tone="live" 时加 ui-chip-live', () => {
    render(<Chip tone="live">实时</Chip>)
    expect(screen.getByText('实时')).toHaveClass('ui-chip', 'ui-chip-live')
  })

  it('tone="mock" 时加 ui-chip-mock', () => {
    render(<Chip tone="mock">模拟</Chip>)
    expect(screen.getByText('模拟')).toHaveClass('ui-chip', 'ui-chip-mock')
  })

  it('默认 tone 只有 ui-chip', () => {
    render(<Chip>默认</Chip>)
    const chip = screen.getByText('默认')
    expect(chip).toHaveClass('ui-chip')
    expect(chip).not.toHaveClass('ui-chip-live')
    expect(chip).not.toHaveClass('ui-chip-mock')
  })
})

describe('Field', () => {
  it('渲染 input 并带 ui-field', () => {
    render(<Field placeholder="地址" />)
    const input = screen.getByPlaceholderText('地址')
    expect(input.tagName).toBe('INPUT')
    expect(input).toHaveClass('ui-field')
  })

  it('numeric 时追加 ui-tnum', () => {
    render(<Field numeric placeholder="数量" />)
    expect(screen.getByPlaceholderText('数量')).toHaveClass('ui-field', 'ui-tnum')
  })
})

describe('Label', () => {
  it('默认渲染成 label', () => {
    render(<Label htmlFor="x">标题</Label>)
    const el = screen.getByText('标题')
    expect(el.tagName).toBe('LABEL')
    expect(el).toHaveClass('ui-label')
  })

  it('as="span" 时渲染成 span（只读展示场景）', () => {
    render(<Label as="span">小标题</Label>)
    expect(screen.getByText('小标题').tagName).toBe('SPAN')
  })
})

describe('Skeleton', () => {
  it('渲染占位块并默认高度 1rem', () => {
    const { container } = render(<Skeleton />)
    const el = container.firstElementChild as HTMLElement
    expect(el).toHaveClass('ui-skeleton')
    expect(el.style.height).toBe('1rem')
  })

  it('height 传数字时按 px 处理', () => {
    const { container } = render(<Skeleton height={80} />)
    expect((container.firstElementChild as HTMLElement).style.height).toBe('80px')
  })
})

describe('Tnum', () => {
  it('默认渲染成 span 并带 ui-tnum', () => {
    render(<Tnum>123.45</Tnum>)
    const el = screen.getByText('123.45')
    expect(el.tagName).toBe('SPAN')
    expect(el).toHaveClass('ui-tnum')
  })

  it('as="div" 时渲染成 div', () => {
    render(<Tnum as="div">88.00</Tnum>)
    expect(screen.getByText('88.00').tagName).toBe('DIV')
  })

  it('as="pre" 时渲染成 pre（代码块场景）', () => {
    render(<Tnum as="pre">0xdeadbeef</Tnum>)
    expect(screen.getByText('0xdeadbeef').tagName).toBe('PRE')
  })
})