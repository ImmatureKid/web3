/**
 * i18n 基础类型。
 *
 * 这个文件不依赖任何字典，避免与 `zh.ts` / `en.ts` 形成循环引用。
 */

/** 支持的语言 */
export type Locale = 'zh' | 'en'

/** 插值参数：模板里的 `{name}` 会被替换成对应的值 */
export type TranslateParams = Record<string, string | number>

/**
 * 把「以中文为蓝本」的字典类型映射成「同样结构、值全为 string」的翻译字典类型。
 *
 * 递归映射的关键在于 `T[K] extends string` 这个判断：
 * 叶子节点是字符串 → 目标类型也是字符串；
 * 非叶子节点是对象 → 目标类型递归映射成同样的子结构。
 *
 * 好处：`en.ts` 里少一个 key、拼错一个 key、多写一个 key，
 * 都会在 `tsc` 阶段直接报错，而不是等到运行时显示出一段 key 原文。
 */
export type Localized<T> = {
  [K in keyof T]: T[K] extends string ? string : Localized<T[K]>
}
