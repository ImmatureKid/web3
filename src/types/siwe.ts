/**
 * SIWE（Sign-In with Ethereum，EIP-4361）签名登录相关类型。
 *
 * 术语对照：
 *
 * - challenge：服务端下发的「待签名消息」，包含一次性 nonce
 * - nonce：一次性随机串，防止签名被重放
 * - session：登录成功后服务端签发的会话凭据
 */

/** 服务端下发的挑战（challenge） */
export interface SiweChallenge {
  /** 待签名的 EIP-4361 消息原文 */
  message: string
  /** 一次性随机串，防止重放攻击 */
  nonce: string
  /** 签发时间（ISO 8601） */
  issuedAt: string
  /** 消息过期时间（ISO 8601） */
  expiresAt: string
  /** 请求方域名（EIP-4361 的 domain 字段） */
  domain: string
  /** 请求方 URI（EIP-4361 的 uri 字段） */
  uri: string
  /** 绑定的链 ID */
  chainId: number
  /** 绑定的钱包地址（EIP-55 checksum 格式） */
  address: string
}

/** 登录成功后服务端签发的会话 */
export interface SiweSession {
  /** 会话令牌，服务端签发 */
  token: string
  /** 会话绑定的钱包地址 */
  address: string
  /** 签发时的链 ID */
  chainId: number
  /** 签发时间（ISO 8601） */
  issuedAt: string
  /** 过期时间（ISO 8601） */
  expiresAt: string
}

/** 登录流程阶段，用于驱动 UI 状态 */
export type AuthStage =
  /** 未开始 */
  | 'idle'
  /** 正在向服务端索取 challenge */
  | 'challenging'
  /** 等待用户在钱包里签名 */
  | 'signing'
  /** 正在服务端验签并换取会话 */
  | 'verifying'
  /** 已登录 */
  | 'authenticated'
  /** 流程出错 */
  | 'error'
