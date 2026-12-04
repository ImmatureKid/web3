import { useCallback, useEffect, useState } from 'react'
import { useAccount, useSignMessage } from 'wagmi'
import { getSession, issueChallenge, revokeSession, verifySignedMessage } from '../api/siwe'
import { useAuthStore } from '../store/authStore'
import { t } from '../i18n'
import type { AuthStage, SiweChallenge } from '../types/siwe'

/** 把各种异常翻译成人话 */
function normalizeError(error: unknown): string {
  if (!(error instanceof Error)) return t('error.siweUnknown')
  const raw = error.message || ''
  if (/user rejected|user denied|rejected the request/i.test(raw)) {
    return t('error.siweRejected')
  }
  if (/insufficient funds|gas required/i.test(raw)) {
    return t('error.siweInsufficientGas')
  }
  return raw
}

/**
 * SIWE（EIP-4361）签名登录状态机。
 *
 * 四步流程（EIP-4361 的标准流程）：
 *
 * 1. 前端向服务端请求 challenge（服务端生成一次性 nonce）
 * 2. 前端用钱包对 challenge 消息做 personal_sign 签名
 * 3. 前端把 message + signature 发回服务端
 * 4. 服务端验签 + 校验 nonce，通过后签发会话 token
 *
 * 全程**不产生任何链上交易、不消耗 Gas**，
 * 签名只是一次「用私钥证明地址归属」的离线操作。
 */
export function useSiweAuth() {
  const { address, chain, isConnected } = useAccount()
  const { signMessageAsync } = useSignMessage()
  const session = useAuthStore((state) => state.session)
  const setSession = useAuthStore((state) => state.setSession)
  const clearSession = useAuthStore((state) => state.clearSession)

  const [stage, setStage] = useState<AuthStage>('idle')
  const [challenge, setChallenge] = useState<SiweChallenge | null>(null)
  const [error, setError] = useState<string | null>(null)

  // 会话有效性检查：服务端已销毁或已过期就同步清掉本地状态
  useEffect(() => {
    if (!session) return
    const check = () => {
      if (!getSession(session.token)) {
        clearSession()
        setStage('idle')
      }
    }
    check()
    const timer = window.setInterval(check, 60_000)
    return () => window.clearInterval(timer)
  }, [session, clearSession])

  /** 当前钱包是否与已登录会话的地址一致 */
  const addressMismatch = Boolean(
    session && address && session.address.toLowerCase() !== address.toLowerCase(),
  )

  /** 发起签名登录 */
  const signIn = useCallback(async () => {
    if (!isConnected || !address || !chain) {
      setError(t('error.siweConnectFirst'))
      setStage('error')
      return
    }
    setError(null)
    setChallenge(null)
    try {
      // 步骤 1：索取挑战
      setStage('challenging')
      const issued = await issueChallenge(address, chain.id)
      setChallenge(issued)

      // 步骤 2：钱包签名（弹出签名窗口，等待用户确认）
      setStage('signing')
      const signature = await signMessageAsync({ message: issued.message })

      // 步骤 3 + 4：验签并换取会话
      setStage('verifying')
      const issuedSession = await verifySignedMessage({
        message: issued.message,
        signature,
        expectedAddress: address,
      })
      setSession(issuedSession)
      setStage('authenticated')
    } catch (err) {
      setStage('error')
      setError(normalizeError(err))
    }
  }, [isConnected, address, chain, signMessageAsync, setSession])

  /** 登出：销毁服务端会话 + 清空本地状态 */
  const signOut = useCallback(() => {
    if (session) revokeSession(session.token)
    clearSession()
    setChallenge(null)
    setError(null)
    setStage('idle')
  }, [session, clearSession])

  /** 复位错误提示，让用户可以重新发起 */
  const reset = useCallback(() => {
    setError(null)
    setStage('idle')
  }, [])

  return {
    /** 当前会话，未登录为 null */
    session,
    /** 登录流程阶段 */
    stage,
    /** 最近一次签发的挑战，用于在页面上展示待签名原文 */
    challenge,
    /** 错误信息 */
    error,
    /** 已登录会话的地址与当前钱包地址不一致 */
    addressMismatch,
    /** 是否处于流程进行中 */
    isPending: stage === 'challenging' || stage === 'signing' || stage === 'verifying',
    signIn,
    signOut,
    reset,
  }
}
