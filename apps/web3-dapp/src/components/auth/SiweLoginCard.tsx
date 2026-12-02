import { useAccount } from 'wagmi'
import { useSiweAuth } from '@web3/core/hooks/useSiweAuth'
import { formatDateTime, shortAddress } from '@web3/core/lib/format'
import type { AuthStage } from '@web3/core/types/siwe'

/** 各阶段对应的展示文案 */
const STAGE_TEXT: Record<AuthStage, string> = {
  idle: '未登录',
  challenging: '正在索取挑战…',
  signing: '等待钱包签名…',
  verifying: '正在验签…',
  authenticated: '已登录',
  error: '登录失败',
}

/** 登录卡片：SIWE（EIP-4361）签名登录入口与会话状态 */
export default function SiweLoginCard() {
  const { isConnected, address, chain } = useAccount()
  const {
    session,
    stage,
    challenge,
    error,
    addressMismatch,
    isPending,
    signIn,
    signOut,
    reset,
  } = useSiweAuth()

  if (!isConnected) {
    return (
      <div className="panel p-6 text-center">
        <div className="text-3xl">🔑</div>
        <h3 className="mt-3 text-sm font-semibold">尚未连接钱包</h3>
        <p className="mt-2 text-xs text-app-muted">
          签名登录需要用钱包私钥对一条消息签名，请先点击右上角「连接钱包」。
        </p>
      </div>
    )
  }

  return (
    <div className="panel">
      <div className="panel-header">
        <span>SIWE 签名登录</span>
        <span className={`chip ${session ? 'chip-live' : 'chip-mock'}`}>{STAGE_TEXT[stage]}</span>
      </div>

      <div className="space-y-4 p-4">
        {/* 已登录：会话详情 */}
        {session ? (
          <div className="space-y-3">
            <div className="grid gap-2 text-[12px] sm:grid-cols-2">
              <Field label="登录地址" value={session.address} mono />
              <Field label="绑定链" value={`${chain?.name ?? '未知'}（chainId: ${session.chainId}）`} />
              <Field label="签发时间" value={formatDateTime(new Date(session.issuedAt).getTime())} />
              <Field
                label="过期时间"
                value={`${formatDateTime(new Date(session.expiresAt).getTime())}（24 小时内有效）`}
              />
              <Field label="会话令牌" value={`${session.token.slice(0, 10)}…${session.token.slice(-6)}`} mono />
            </div>

            {addressMismatch && (
              <p className="rounded border border-app-border bg-app-panel-2 p-2 text-[11px] leading-relaxed text-app-accent">
                ⚠️ 当前连接的钱包地址（{shortAddress(address)}）与登录会话（{shortAddress(session.address)}）
                不一致，会话仍属于原地址。建议登出后用当前钱包重新登录。
              </p>
            )}

            <div className="flex items-center gap-2">
              <button type="button" className="btn" onClick={signOut}>
                登出并销毁会话
              </button>
              <span className="text-[11px] text-app-muted">登出会同时让服务端作废该 token</span>
            </div>
          </div>
        ) : (
          <>
            <div className="rounded border border-app-border bg-app-panel-2 p-3 text-[11px] leading-relaxed text-app-muted">
              将用当前钱包 <span className="text-app-text">{shortAddress(address)}</span>（
              {chain?.name ?? '未知网络'}）签一条 EIP-4361 消息。
              <b className="text-app-text">签名不产生链上交易、不消耗 Gas</b>
              ，服务端校验通过后会签发一个 24 小时有效的会话。
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                className="btn btn-primary"
                onClick={signIn}
                disabled={isPending}
              >
                {isPending ? STAGE_TEXT[stage] : '签名登录'}
              </button>
              {error && (
                <button type="button" className="btn" onClick={reset}>
                  重置
                </button>
              )}
            </div>
          </>
        )}

        {error && (
          <p className="rounded border border-app-down/40 bg-app-down/10 p-2 text-[11px] leading-relaxed text-app-down">
            {error}
          </p>
        )}

        {/* 最近一次待签名消息原文 */}
        {challenge && (
          <details className="rounded border border-app-border bg-app-panel-2 p-3">
            <summary className="cursor-pointer text-[12px] font-medium text-app-text">
              最近一次待签名消息（EIP-4361）
            </summary>
            <pre className="mt-2 overflow-x-auto whitespace-pre-wrap break-all font-mono text-[11px] leading-relaxed text-app-muted">
              {challenge.message}
            </pre>
            <p className="mt-2 text-[10px] leading-relaxed text-app-muted">
              nonce：{challenge.nonce}（一次性，5 分钟内有效，用掉即作废）
            </p>
          </details>
        )}
      </div>
    </div>
  )
}

/** 会话字段展示 */
function Field({
  label,
  value,
  mono,
}: {
  label: string
  value: string
  mono?: boolean
}) {
  return (
    <div className="rounded border border-app-border bg-app-panel-2 px-3 py-2">
      <div className="text-[10px] uppercase tracking-wide text-app-muted">{label}</div>
      <div className={`mt-0.5 truncate text-[12px] text-app-text ${mono ? 'font-mono' : ''}`}>
        {value}
      </div>
    </div>
  )
}
