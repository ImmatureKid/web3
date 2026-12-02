/**
 * Vitest 全局初始化。
 *
 * `@testing-library/jest-dom/vitest` 会把一组 DOM 断言器
 * （toBeInTheDocument / toHaveClass / toHaveTextContent ...）
 * 注入到 vitest 的 expect 里。
 *
 * 注意导入路径末尾的 `/vitest`：
 * 裸导入 `@testing-library/jest-dom` 是给 Jest 用的，
 * 在 vitest 里会报「找不到 expect 扩展」。
 */
import '@testing-library/jest-dom/vitest'