/**
 * 轻量 className 合并器。
 *
 * 不引第三方 `clsx` / `tailwind-merge`：组件库不应该给宿主强加依赖，
 * 而这里的合并需求只是「拼接若干片段 + 忽略 falsy」，手写十行足够。
 */
export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ')
}

/** 组件库版本号，调试时可用于确认加载的是哪份产物 */
export const UI_VERSION = '0.2.0'
