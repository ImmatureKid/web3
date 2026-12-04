/**
 * i18n 运行时。
 *
 * 设计要点（为什么不用 react-i18next）：
 *
 * 1. **零新依赖**。项目已经有 zustand，语言状态用 `create + persist` 存，
 *    与 `marketStore` / `authStore` 是同一套写法，不引入第二套状态管理心智。
 * 2. **编译期保证两边同步**。`zh.ts` 是 source of truth，`en.ts` 的类型由它推导，
 *    漏翻 / 拼错 key 在 `tsc` 阶段就报错，不会漏到线上。
 * 3. **组件外也能用**。`t()` 是模块级函数（内部读 store 的当前值），
 *    所以 `api/` / `hooks/` 这些非组件代码也能翻译错误消息；
 *    组件里用 `useI18n()` 拿到的 `t` 会订阅 locale 变化并触发重渲染。
 *
 * 目录约定：`src/i18n/` 属于「逻辑层」，所以放在 `@web3/core` 里，
 * app 与未来的 ui 包都能复用；core 不依赖 ui，方向不变。
 */

import { useCallback } from 'react'
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { en } from './en'
import type { Locale, Localized, TranslateParams } from './types'
import { zh } from './zh'

export type { Locale, Localized, TranslateParams } from './types'
export { zh } from './zh'
export { en } from './en'

/** 中文蓝本字典的类型 */
export type Dict = typeof zh

/**
 * 把嵌套字典摊平成点分路径的 key 联合类型。
 *
 * 例：`{ market: { lastPrice: '最新价' } }` → `'market.lastPrice'`
 *
 * 这样 `t()` 的入参是**字面量联合**而不是 `string`，
 * 传错 key 会直接被 TypeScript 拦下。
 */
type Leaves<T> = {
  [K in keyof T & string]: T[K] extends string ? K : `${K}.${Leaves<T[K]>}`
}[keyof T & string]

/** 全部合法的翻译 key */
export type TranslateKey = Leaves<Dict>

/**
 * 各语言的字典表。
 *
 * 注意类型用的是 `Localized<Dict>` 而不是 `Dict`：
 * `Dict = typeof zh` 保留的是**字面量类型**（`'最新价'`），
 * 而英文字典的 value 是普通 `string`，直接塞进 `Record<Locale, Dict>` 会类型不匹配。
 */
export const DICTIONARIES: Record<Locale, Localized<Dict>> = { zh, en }

/** 默认语言（项目本身是中文教学项目，中文优先） */
export const DEFAULT_LOCALE: Locale = 'zh'

/** localStorage 里的持久化键 */
const STORAGE_KEY = 'web3-i18n-store'

/**
 * persist 用的最小存储接口（zustand 的 `StateStorage`）。
 */
export interface I18nStorage {
  getItem: (name: string) => string | null
  setItem: (name: string, value: string) => void
  removeItem: (name: string) => void
}

/** 内存 storage 的全局键：保证同一进程内多次加载模块共享同一份数据 */
const MEMORY_STORAGE_KEY = '__web3_i18n_memory_storage__'

/** 内存版 storage（Node / 测试环境兜底） */
function createMemoryStorage(): I18nStorage {
  const map = new Map<string, string>()
  return {
    getItem: (name) => map.get(name) ?? null,
    setItem: (name, value) => {
      map.set(name, value)
    },
    removeItem: (name) => {
      map.delete(name)
    },
  }
}

/**
 * 选一个可用的存储实现。
 *
 * 浏览器：用 `localStorage`，刷新页面后保持语言。
 * Node（vitest / 构建脚本）：`localStorage` 不存在或访问抛错，
 * 降级到**内存实现**——zustand 自己在 storage 缺失时只会打一串
 * “storage is currently unavailable” 警告并放弃持久化，
 * 自己实现一个反而更安静、也能在测试里断言。
 */
function resolveStorage(): I18nStorage {
  try {
    if (typeof localStorage !== 'undefined') {
      // 访问一次确认真的可用（Node 的 experimental-webstorage 未启用时访问会抛错）
      localStorage.getItem(STORAGE_KEY)
      return localStorage
    }
  } catch {
    // 落到内存实现
  }
  const scope = globalThis as unknown as Record<string, I18nStorage | undefined>
  if (!scope[MEMORY_STORAGE_KEY]) {
    scope[MEMORY_STORAGE_KEY] = createMemoryStorage()
  }
  return scope[MEMORY_STORAGE_KEY]
}

/** 当前生效的存储实现（测试用它断言持久化行为） */
export const i18nStorage = resolveStorage()

/**
 * RainbowKit 的 `Locale` 与本项目语言的映射。
 *
 * RainbowKit 内置了 40+ 语言包，通过 `RainbowKitProvider` 的 `locale` prop 注入，
 * 它管的是**钱包弹窗**里的固定文案（Connect Wallet / Install / WalletConnect …），
 * 与本项目自己的文案是两套体系，需要分别设置。
 */
export const RAINBOWKIT_LOCALE: Record<Locale, 'zh-CN' | 'en'> = {
  zh: 'zh-CN',
  en: 'en',
}

/* -------------------------------------------------------------------------- */
/*                                   翻译核心                                    */
/* -------------------------------------------------------------------------- */

/** 模板里的 `{name}` 占位符 */
const PLACEHOLDER = /\{(\w+)\}/g

/** 用参数填充模板里的 `{name}` 占位符；参数缺省时保留原样 */
function interpolate(template: string, params?: TranslateParams): string {
  if (!params) return template
  return template.replace(PLACEHOLDER, (match, name: string) =>
    name in params ? String(params[name]) : match,
  )
}

/** 按点分路径在字典里取值；取不到返回 undefined */
function lookup(dict: unknown, key: string): string | undefined {
  let cursor: unknown = dict
  for (const segment of key.split('.')) {
    if (cursor === null || typeof cursor !== 'object') return undefined
    cursor = (cursor as Record<string, unknown>)[segment]
  }
  return typeof cursor === 'string' ? cursor : undefined
}

/**
 * 按指定语言翻译一条文案。
 *
 * 找不到 key 时**返回 key 本身**（而不是抛错或返回空串）：
 * 这样漏翻的地方在界面上会直接显示 `market.lastPrice`，
 * 一眼就能看出是哪个 key 没配，而不是显示一片空白。
 */
export function translate(locale: Locale, key: TranslateKey, params?: TranslateParams): string {
  const template = lookup(DICTIONARIES[locale] ?? DICTIONARIES[DEFAULT_LOCALE], key)
  if (template === undefined) return key
  return interpolate(template, params)
}

/* -------------------------------------------------------------------------- */
/*                                   状态层                                      */
/* -------------------------------------------------------------------------- */

interface I18nState {
  /** 当前语言 */
  locale: Locale
  /** 切换到指定语言 */
  setLocale: (locale: Locale) => void
  /** 在中英文之间切换 */
  toggleLocale: () => void
}

/**
 * 语言状态（zustand + persist）。
 *
 * 持久化到 localStorage，刷新页面后保持用户选择的语言。
 */
export const useI18nStore = create<I18nState>()(
  persist(
    (set) => ({
      locale: DEFAULT_LOCALE,
      setLocale: (locale) => set({ locale }),
      toggleLocale: () =>
        set((state) => ({ locale: state.locale === 'zh' ? 'en' : 'zh' })),
    }),
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(() => i18nStorage),
      partialize: (state) => ({ locale: state.locale }),
    },
  ),
)

/**
 * 读取当前语言（非订阅式）。
 *
 * 给「模块级代码」用：比如 `api/siwe.ts` 抛错误时要按当前语言写文案，
 * 但它不是 React 组件，没法用 hook。
 */
export function getLocale(): Locale {
  return useI18nStore.getState().locale
}

/**
 * 模块级翻译函数。
 *
 * 内部读 store 的当前语言（不订阅），所以在普通函数 / api 层也能直接用：
 *
 * ```ts
 * throw new Error(t('error.siweNonceUsed'))
 * ```
 *
 * ⚠️ 注意：因为不订阅，语言切换后**已经生成过**的文案不会变，
 * 只影响「切换之后新产生」的内容。组件里请用 `useI18n()` 的 `t`。
 */
export function t(key: TranslateKey, params?: TranslateParams): string {
  return translate(getLocale(), key, params)
}

/* -------------------------------------------------------------------------- */
/*                                   React 接入                                   */
/* -------------------------------------------------------------------------- */

/**
 * 在组件里使用 i18n。
 *
 * ```tsx
 * const { t, locale, toggleLocale } = useI18n()
 * return <button onClick={toggleLocale}>{t('header.languageLabel')}</button>
 * ```
 *
 * 返回的 `t` 依赖 `locale`，语言一变组件就会重渲染。
 */
export function useI18n() {
  const locale = useI18nStore((state) => state.locale)
  const setLocale = useI18nStore((state) => state.setLocale)
  const toggleLocale = useI18nStore((state) => state.toggleLocale)

  const translateFn = useCallback(
    (key: TranslateKey, params?: TranslateParams) => translate(locale, key, params),
    [locale],
  )

  return { locale, setLocale, toggleLocale, t: translateFn }
}
