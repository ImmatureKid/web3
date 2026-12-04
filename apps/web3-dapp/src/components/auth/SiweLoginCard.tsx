import { useAccount } from 'wagmi'
import { useSiweAuth } from '@web3/core/hooks/useSiweAuth'
import { useI18n, type TranslateKey } from '@web3/core/i18n'
import { formatDateTime, shortAddress } from '@web3/core/lib/format'
import type { AuthStage } from '@web3/core/types/siwe'
import { Button, Chip, Panel } from '@web3/ui'

/** 各阶段对应的翻译 key */
const STAGE_KEY: Record<AuthStage, TranslateKey> = {
  idle: 'auth.stageIdle',
  challenging: 'auth.stageChallenging',
  signing: 'auth.stageSigning',
  verifying: 'auth.stageVerifying',
  authenticated: 'auth.stageAuthenticated',
  error: 'auth.stageError',
}

/** 登录卡片：SIWE（EIP-4361）签名登录入口与会话状态 */
export default function SiweLoginCard() {
  const { t } = useI18n()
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
      <Panel className="p-6 text-center">
        <div className="text-3xl">🔑</div>
        <h3 className="mt-3 text-sm font-semibold">{t('wallet.notConnected')}</h3>
        <p className="mt-2 text-xs text-app-muted">
          {t('auth.notConnectedHint')}
        </p>
      </Panel>
    )
  }

  return (
    <Panel>
      <Panel.Header as="div">
        <span>{t('auth.title')}</span>
        <Chip tone={session ? 'live' : 'mock'}>{t(STAGE_KEY[stage])}</Chip>
      </Panel.Header>

      <div className="space-y-4 p-4">
        {/* 已登录：会话详情 */}
        {session ? (
          <div className="space-y-3">
            <div className="grid gap-2 text-[12px] sm:grid-cols-2">
              <Field label={t('auth.loginAddress')} value={session.address} mono />
              <Field
                label={t('auth.boundChain')}
                value={`${chain?.name ?? t('common.unknown')}（chainId: ${session.chainId}）`}
              />
              <Field label={t('auth.issuedAt')} value={formatDateTime(new Date(session.issuedAt).getTime())} />
              <Field
                label={t('auth.expiresAt')}
                value={`${formatDateTime(new Date(session.expiresAt).getTime())}${t('auth.valid24h')}`}
              />
              <Field label={t('auth.sessionToken')} value={`${session.token.slice(0, 10)}…${session.token.slice(-6)}`} mono />
            </div>

            {addressMismatch && (
              <p className="rounded border border-app-border bg-app-panel-2 p-2 text-[11px] leading-relaxed text-app-accent">
                {t('auth.mismatch', {
                  current: shortAddress(address),
                  session: shortAddress(session.address),
                })}
              </p>
            )}

            <div className="flex items-center gap-2">
              <Button type="button" onClick={signOut}>
                {t('auth.signOut')}
              </Button>
              <span className="text-[11px] text-app-muted">{t('auth.signOutHint')}</span>
            </div>
          </div>
        ) : (
          <>
            <div className="rounded border border-app-border bg-app-panel-2 p-3 text-[11px] leading-relaxed text-app-muted">
              {t('auth.signHint', {
                address: shortAddress(address),
                chain: chain?.name ?? t('common.unknown'),
              })}
              <b className="text-app-text">{t('auth.noGas')}</b>
              {t('auth.signHintTail')}
            </div>

            <div className="flex items-center gap-2">
              <Button variant="primary" type="button"
                onClick={signIn}
                disabled={isPending}>
                {isPending ? t(STAGE_KEY[stage]) : t('auth.signIn')}
              </Button>
              {error && (
                <Button type="button" onClick={reset}>
                  {t('common.reset')}
                </Button>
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
              {t('auth.lastMessage')}
            </summary>
            <pre className="mt-2 overflow-x-auto whitespace-pre-wrap break-all font-mono text-[11px] leading-relaxed text-app-muted">
              {challenge.message}
            </pre>
            <p className="mt-2 text-[10px] leading-relaxed text-app-muted">
              {t('auth.nonceHint', { nonce: challenge.nonce })}
            </p>
          </details>
        )}
      </div>
    </Panel>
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
