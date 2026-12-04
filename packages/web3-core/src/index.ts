/**
 * @web3/core 顶层出口。
 *
 * 这里刻意采用**命名空间导出**（`export * as xxx from`）而不是扁平 `export *`：
 * 逻辑层里 `config/`、`api/`、`types/` 三层都有同名概念
 * （例如 `config/tokens` 与 `types/token` 都有 TokenConfig 语义），
 * 扁平导出会产生 duplicate export 冲突，命名空间则天然隔离。
 *
 * 需要精确引入单个符号时，也可以走子路径：
 * `import { formatPrice } from '@web3/core/lib/format'`
 */

/* ---------- 配置层 ---------- */
export * as constants from './config/constants'
export * as wagmiConfig from './config/wagmi'
export * as tokenConfig from './config/tokens'
export * as siweConfig from './config/siwe'
export * as aaConfig from './config/aa'

/* ---------- API 层 ---------- */
export * as httpApi from './api/http'
export * as marketApi from './api/market'
export * as streamApi from './api/stream'
export * as siweApi from './api/siwe'
export * as aaAccountApi from './api/aaAccount'
export * as aaBundlerApi from './api/aaBundler'

/* ---------- 状态层 ---------- */
export * as marketStore from './store/marketStore'
export * as authStore from './store/authStore'

/* ---------- 国际化层 ---------- */
export * as i18n from './i18n'

/* ---------- 工具层 ---------- */
export * as format from './lib/format'
export * as mock from './lib/mock'

/* ---------- 类型层 ---------- */
export * as marketTypes from './types/market'
export * as tokenTypes from './types/token'
export * as siweTypes from './types/siwe'
export * as aaTypes from './types/aa'

/* ---------- hooks ---------- */
export * from './hooks'
