/**
 * SIWE（EIP-4361）签名登录配置。
 *
 * 全部配置项都可用环境变量覆盖，方便部署到不同域名时无需改代码。
 */

/** 浏览器环境判断（构建期可能被静态求值） */
const hasWindow = typeof window !== 'undefined'
const fallbackOrigin = 'http://localhost:5173'
const fallbackHost = 'localhost:5173'

/**
 * 请求方域名（EIP-4361 的 domain 字段）。
 * 必须是 RFC 4501 dns authority，签名登录时服务端会严格比对，
 * 生产环境务必配置为真实域名，否则任何人都能伪造登录请求。
 */
export const SIWE_DOMAIN = import.meta.env.VITE_SIWE_DOMAIN?.trim() || (hasWindow ? window.location.host : fallbackHost)

/** 请求方 URI（EIP-4361 的 uri 字段），用于把签名绑定到具体页面 */
export const SIWE_URI =
  import.meta.env.VITE_SIWE_URI?.trim() || `${hasWindow ? window.location.origin : fallbackOrigin}/login`

/**
 * 用户在钱包弹窗里看到的声明文本。
 * EIP-4361 建议使用 ASCII，避免部分钱包对非 ASCII 的渲染问题。
 */
export const SIWE_STATEMENT =
  import.meta.env.VITE_SIWE_STATEMENT?.trim() ||
  'Sign in to Web3 DApp Starter. This request does not trigger a blockchain transaction and costs no gas.'

/** EIP-4361 协议版本 */
export const SIWE_VERSION = '1'

/** 允许发起登录的链 ID 白名单（EIP-4361 要求消息与链绑定） */
export const SIWE_ALLOWED_CHAIN_IDS: number[] = (
  import.meta.env.VITE_SIWE_CHAIN_IDS
    ? String(import.meta.env.VITE_SIWE_CHAIN_IDS)
        .split(',')
        .map((item: string) => Number(item.trim()))
        .filter((item: number) => Number.isFinite(item))
    : [1, 10, 56, 137, 8453, 42161, 11155111]
)

/** nonce 有效期：超过这个时间未完成签名就作废（毫秒） */
export const NONCE_TTL_MS = 5 * 60 * 1000

/** 会话有效期：签发后 24 小时内有效（毫秒） */
export const SESSION_TTL_MS = 24 * 60 * 60 * 1000
