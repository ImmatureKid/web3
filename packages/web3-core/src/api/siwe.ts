import { SiweMessage, generateNonce } from 'siwe'
import { getAddress, isAddress, verifyMessage, type Hex } from 'viem'
import {
  NONCE_TTL_MS,
  SESSION_TTL_MS,
  SIWE_ALLOWED_CHAIN_IDS,
  SIWE_DOMAIN,
  SIWE_STATEMENT,
  SIWE_URI,
  SIWE_VERSION,
} from '../config/siwe'
import type { SiweChallenge, SiweSession } from '../types/siwe'
import { t } from '../i18n'

/**
 * ⚠️ 本文件扮演的是「认证服务端」的职责。
 *
 * 真实生产环境里，nonce 的生成、校验、会话签发**必须**放在服务端，
 * 因为只要 nonce 由前端生成，攻击者就能自己造一个 nonce 绕过重放保护，
 * 再拿任意私钥签一条自己构造的 message 直接登录。
 *
 * 本项目是零后端的教学脚手架，所以把服务端逻辑原样写在了浏览器里，
 * 用 localStorage 模拟数据库，好处是：
 *
 * - 完整跑通 EIP-4361 的四步流程，校验规则与真实服务端一致
 * - 刷新页面后 nonce / session 仍在，可以观察「一次性」「过期」的行为
 *
 * 迁移到真实后端时，只需要把这三个函数搬到服务端并改成 HTTP 接口：
 * issueChallenge / verifySignedMessage / getSession。
 */

const NONCE_STORE_KEY = 'web3-siwe-nonces'
const SESSION_STORE_KEY = 'web3-siwe-sessions'

/** 服务端侧的 nonce 记录 */
interface NonceRecord {
  nonce: string
  /** 签发挑战时绑定的钱包地址 */
  address: string
  /** 签发挑战时绑定的链 ID */
  chainId: number
  /** 签发时间戳（毫秒） */
  createdAt: number
  /** 是否已被使用（用过即作废，防重放） */
  used: boolean
}

/** 读取 localStorage 里的「服务端表」 */
function readStore<T>(key: string): Record<string, T> {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as Record<string, T>) : {}
  } catch {
    return {}
  }
}

/** 写回 localStorage 里的「服务端表」 */
function writeStore<T>(key: string, data: Record<string, T>): void {
  try {
    localStorage.setItem(key, JSON.stringify(data))
  } catch {
    // localStorage 不可用（隐私模式 / 配额超限）时静默降级为内存态
  }
}

/** 生成会话令牌：32 字节 CSPRNG 随机数 */
function randomToken(): string {
  const bytes = new Uint8Array(32)
  crypto.getRandomValues(bytes)
  return `0x${Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')}`
}

/** 清理过期数据，每次签发挑战时顺手做一次 */
function cleanupExpired(): void {
  const now = Date.now()
  const nonces = readStore<NonceRecord>(NONCE_STORE_KEY)
  for (const [key, record] of Object.entries(nonces)) {
    if (record.used || now - record.createdAt > NONCE_TTL_MS) delete nonces[key]
  }
  writeStore(NONCE_STORE_KEY, nonces)

  const sessions = readStore<SiweSession>(SESSION_STORE_KEY)
  for (const [key, session] of Object.entries(sessions)) {
    if (new Date(session.expiresAt).getTime() <= now) delete sessions[key]
  }
  writeStore(SESSION_STORE_KEY, sessions)
}

/**
 * 步骤 1：签发挑战（challenge）。
 *
 * 服务端在这里做三件事：
 *
 * 1. 生成一次性 nonce 并落库（前端拿不到也伪造不了，因为库里必须存在）
 * 2. 把地址、链 ID、域名、URI、有效期全部写进消息，让签名与上下文绑定
 * 3. 消息里绝不能包含任何「敏感信息」，因为它会明文展示给用户
 */
export async function issueChallenge(address: string, chainId: number): Promise<SiweChallenge> {
  if (!isAddress(address)) {
    throw new Error(t('error.siweInvalidAddress'))
  }
  if (!SIWE_ALLOWED_CHAIN_IDS.includes(chainId)) {
    throw new Error(t('error.siweChainNotAllowed', { chainId }))
  }

  cleanupExpired()

  const checksum = getAddress(address)
  const nonce = generateNonce()
  const issuedAt = new Date()
  const expiresAt = new Date(issuedAt.getTime() + NONCE_TTL_MS)

  // siwe 库会按 EIP-4361 的 ABNF 语法校验消息，不合法会在构造时直接抛错
  const message = new SiweMessage({
    domain: SIWE_DOMAIN,
    address: checksum,
    statement: SIWE_STATEMENT,
    uri: SIWE_URI,
    version: SIWE_VERSION,
    chainId,
    nonce,
    issuedAt: issuedAt.toISOString(),
    expirationTime: expiresAt.toISOString(),
  }).prepareMessage()

  const nonces = readStore<NonceRecord>(NONCE_STORE_KEY)
  nonces[nonce] = { nonce, address: checksum, chainId, createdAt: issuedAt.getTime(), used: false }
  writeStore(NONCE_STORE_KEY, nonces)

  return {
    message,
    nonce,
    issuedAt: issuedAt.toISOString(),
    expiresAt: expiresAt.toISOString(),
    domain: SIWE_DOMAIN,
    uri: SIWE_URI,
    chainId,
    address: checksum,
  }
}

/**
 * 步骤 3：验签并换取会话。
 *
 * 校验顺序刻意从「便宜的字符串比较」到「昂贵的密码学验签」，
 * 先把明显不对的请求挡掉，最后才做 ECDSA 恢复。
 */
export async function verifySignedMessage(params: {
  /** 用户签名的原文，必须与签发挑战时完全一致 */
  message: string
  /** 钱包返回的签名 */
  signature: string
  /** 当前连接的钱包地址，用于防「拿 A 账号的签名登录 B 账号」 */
  expectedAddress?: string
}): Promise<SiweSession> {
  const { message, signature, expectedAddress } = params

  // 1. 解析消息：ABNF 语法不合法直接拒绝
  let parsed: SiweMessage
  try {
    parsed = new SiweMessage(message)
  } catch (error) {
    throw new Error(
      t('error.siweBadFormat', {
        message: error instanceof Error ? error.message : String(error),
      }),
    )
  }

  // 2. 绑定关系校验：域名 / URI / 版本 / 链白名单
  if (parsed.domain !== SIWE_DOMAIN) {
    throw new Error(
      t('error.siweDomainMismatch', { expected: SIWE_DOMAIN, actual: parsed.domain }),
    )
  }
  if (parsed.uri !== SIWE_URI) {
    throw new Error(t('error.siweUriMismatch', { expected: SIWE_URI, actual: parsed.uri }))
  }
  if (parsed.version !== SIWE_VERSION) {
    throw new Error(t('error.siweVersionUnsupported', { version: parsed.version }))
  }
  if (!SIWE_ALLOWED_CHAIN_IDS.includes(parsed.chainId)) {
    throw new Error(t('error.siweChainIdNotAllowed', { chainId: parsed.chainId }))
  }

  // 3. nonce 校验：必须存在、未用过、未过期
  const nonces = readStore<NonceRecord>(NONCE_STORE_KEY)
  const record = nonces[parsed.nonce]
  if (!record) {
    throw new Error(t('error.siweNonceInvalid'))
  }
  if (record.used) {
    throw new Error(t('error.siweNonceUsed'))
  }
  if (Date.now() - record.createdAt > NONCE_TTL_MS) {
    throw new Error(t('error.siweNonceExpired'))
  }

  // 4. 地址 / 链一致性校验
  const signer = getAddress(parsed.address)
  if (record.address.toLowerCase() !== signer.toLowerCase()) {
    throw new Error(t('error.siweAddressMismatch'))
  }
  if (record.chainId !== parsed.chainId) {
    throw new Error(
      t('error.siweChainMismatch', { actual: parsed.chainId, expected: record.chainId }),
    )
  }
  if (expectedAddress && expectedAddress.toLowerCase() !== signer.toLowerCase()) {
    throw new Error(t('error.siweSignerMismatch'))
  }

  // 5. 消息时间窗口校验
  if (parsed.expirationTime && new Date(parsed.expirationTime).getTime() < Date.now()) {
    throw new Error(t('error.siweMessageExpired'))
  }
  if (parsed.notBefore && new Date(parsed.notBefore).getTime() > Date.now()) {
    throw new Error(t('error.siweNotYetValid'))
  }

  // 6. 密码学验签：EIP-191 personal_sign 恢复出的地址必须等于消息地址
  const valid = await verifyMessage({ address: signer, message, signature: signature as Hex })
  if (!valid) {
    throw new Error(t('error.siweInvalidSignature'))
  }

  // 7. 消费 nonce（一次性）+ 签发会话
  record.used = true
  nonces[parsed.nonce] = record
  writeStore(NONCE_STORE_KEY, nonces)

  const issuedAt = new Date()
  const expiresAt = new Date(issuedAt.getTime() + SESSION_TTL_MS)
  const session: SiweSession = {
    token: randomToken(),
    address: signer,
    chainId: parsed.chainId,
    issuedAt: issuedAt.toISOString(),
    expiresAt: expiresAt.toISOString(),
  }

  const sessions = readStore<SiweSession>(SESSION_STORE_KEY)
  sessions[session.token] = session
  writeStore(SESSION_STORE_KEY, sessions)

  return session
}

/**
 * 步骤 4：校验会话是否仍然有效。
 *
 * 前端持有 token，每次使用受保护资源前都要问一次服务端。
 */
export function getSession(token: string): SiweSession | undefined {
  if (!token) return undefined
  const sessions = readStore<SiweSession>(SESSION_STORE_KEY)
  const session = sessions[token]
  if (!session) return undefined
  if (new Date(session.expiresAt).getTime() <= Date.now()) {
    delete sessions[token]
    writeStore(SESSION_STORE_KEY, sessions)
    return undefined
  }
  return session
}

/** 登出：服务端销毁会话 */
export function revokeSession(token: string): void {
  if (!token) return
  const sessions = readStore<SiweSession>(SESSION_STORE_KEY)
  delete sessions[token]
  writeStore(SESSION_STORE_KEY, sessions)
}
