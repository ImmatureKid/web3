import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  DICTIONARIES,
  DEFAULT_LOCALE,
  i18nStorage,
  t,
  translate,
  useI18nStore,
} from '../i18n'
import { en } from '../i18n/en'
import { zh } from '../i18n/zh'

/**
 * Node 环境没有 localStorage，i18n 模块会降级到内存版 storage
 * （见 `i18n/index.ts` 的 `resolveStorage`），
 * 所以这里可以正常断言持久化行为，也不会有噪音输出。
 */

/**
 * 把嵌套字典摊平成「点分 key → 字符串」的扁平表。
 *
 * 为什么要自己摊平：`zh.ts` 用 `as const`，类型层面只能保证
 * 「键的存在性」两边一致，但占位符名、value 是否为空字符串
 * 这些是类型系统管不到的，只能靠测试兜住。
 */
function flatten(dict: unknown, prefix = ''): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [key, value] of Object.entries(dict as Record<string, unknown>)) {
    const path = prefix ? `${prefix}.${key}` : key
    if (typeof value === 'string') {
      out[path] = value
    } else if (value && typeof value === 'object') {
      Object.assign(out, flatten(value, path))
    }
  }
  return out
}

/** 取模板里的 `{name}` 占位符名 */
function placeholders(template: string): string[] {
  return [...template.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()
}

const flatZh = flatten(zh)
const flatEn = flatten(en)

afterEach(() => {
  useI18nStore.setState({ locale: DEFAULT_LOCALE })
})

describe('字典结构', () => {
  it('中英文 key 集合完全一致', () => {
    expect(Object.keys(flatEn).sort()).toEqual(Object.keys(flatZh).sort())
  })

  it('没有空字符串文案', () => {
    for (const [locale, dict] of Object.entries(DICTIONARIES)) {
      for (const [key, value] of Object.entries(flatten(dict))) {
        expect(value.length, `${locale} / ${key} 是空串`).toBeGreaterThan(0)
      }
    }
  })

  it('占位符名两边一致（类型系统管不到，靠测试兜住）', () => {
    for (const key of Object.keys(flatZh)) {
      expect(placeholders(flatEn[key]), `${key} 占位符不一致`).toEqual(
        placeholders(flatZh[key]),
      )
    }
  })

  it('文案不以中文结尾的半角括号等全角标点收尾（英文侧尤其敏感）', () => {
    // 中文模板里允许全角标点；英文模板里不应出现全角标点
    const fullWidth = /[（）：，。；！？【】“”]/
    for (const [key, value] of Object.entries(flatEn)) {
      expect(fullWidth.test(value), `${key} 含全角标点：${value}`).toBe(false)
    }
  })
})

describe('translate', () => {
  it('按语言返回对应文案', () => {
    expect(translate('zh', 'nav.market')).toBe('行情')
    expect(translate('en', 'nav.market')).toBe('Market')
  })

  it('找不到 key 时返回 key 本身（便于排查漏翻）', () => {
    expect(translate('zh', 'market.notExist' as never)).toBe('market.notExist')
  })

  it('填充 {name} 占位符', () => {
    expect(translate('zh', 'market.loadedCandles', { count: 42 })).toBe('已加载 42 根')
    expect(translate('en', 'market.loadedCandles', { count: 42 })).toBe('42 candles loaded')
  })

  it('缺参数时保留占位符原样', () => {
    expect(translate('zh', 'market.loadedCandles')).toBe('已加载 {count} 根')
  })

  it('bigint 参数需显式转字符串', () => {
    expect(translate('zh', 'aa.stepEstimateDetail', {
      callGasLimit: '1000',
      verificationGasLimit: '2000',
      preVerificationGas: '3000',
    })).toContain('callGasLimit=1000')
  })
})

describe('模块级 t()', () => {
  it('读取 store 当前语言', () => {
    expect(t('nav.tools')).toBe('工具箱')
    useI18nStore.setState({ locale: 'en' })
    expect(t('nav.tools')).toBe('Toolbox')
  })

  it('toggleLocale 在中英文之间来回切', () => {
    const { toggleLocale } = useI18nStore.getState()
    toggleLocale()
    expect(useI18nStore.getState().locale).toBe('en')
    toggleLocale()
    expect(useI18nStore.getState().locale).toBe('zh')
  })

  it('切换语言后写入 storage', () => {
    useI18nStore.getState().setLocale('en')
    const raw = i18nStorage.getItem('web3-i18n-store')
    expect(raw).toBeTruthy()
    expect(JSON.parse(raw as string).state.locale).toBe('en')
  })

  it('重新加载模块后从 storage 恢复语言（刷新页面保持语言）', async () => {
    useI18nStore.getState().setLocale('en')
    vi.resetModules()
    const reloaded = await import('../i18n')
    expect(reloaded.getLocale()).toBe('en')
  })
})