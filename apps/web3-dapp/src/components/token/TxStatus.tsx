import { useAccount } from 'wagmi'
import { useI18n, type TranslateKey } from '@web3/core/i18n'
import type { TxStage } from '@web3/core/types/token'
import { Label, Tnum } from '@web3/ui'

/** 各阶段对应的翻译 key */
const STAGE_KEY: Record<TxStage, TranslateKey> = {
  idle: 'token.txStageIdle',
  signing: 'token.txStageSigning',
  pending: 'token.txStagePending',
  success: 'token.txStageSuccess',
  failed: 'token.txStageFailed',
}

/** 状态 chip 的配色：成功=绿，进行中=黄，失败=红 */
function chipClass(stage: TxStage): string {
  if (stage === 'success') return 'chip chip-live'
  if (stage === 'failed') return 'chip border-app-down/40 bg-app-down/10 text-app-down'
  if (stage === 'idle') return 'chip border-app-border text-app-muted'
  return 'chip chip-mock'
}

/**
 * 交易状态展示区。
 *
 * 把「写操作」的统一形态收敛到一个组件里：状态 + 交易哈希 + 错误 + 区块浏览器链接，
 * 避免每个业务组件各写一遍。
 */
export default function TxStatus({
  stage,
  hash,
  error,
  gasUsed,
  blockNumber,
}: {
  stage: TxStage
  hash?: `0x${string}`
  error?: Error | null
  gasUsed?: bigint
  blockNumber?: bigint
}) {
  const { t } = useI18n()
  const { chain } = useAccount()
  const explorer = chain?.blockExplorers?.default?.url

  if (stage === 'idle' && !hash) return null

  return (
    <div className="mt-3 space-y-2 rounded-lg border border-app-border bg-app-panel-2 p-3">
      <div className="flex items-center gap-2">
        <span className={chipClass(stage)}>{t(STAGE_KEY[stage])}</span>
        {stage === 'pending' && (
          <span className="text-[11px] text-app-muted">{t('token.waitingBlock')}</span>
        )}
        {stage === 'success' && gasUsed !== undefined && (
          <Tnum className="text-[11px] text-app-muted">Gas: {gasUsed.toString()}</Tnum>
        )}
      </div>

      {hash && (
        <div className="text-[11px] text-app-muted">
          <Label as="div" className="!mb-1">{t('token.txHash')}</Label>
          <div className="flex items-center gap-2">
            <Tnum as="code" className="break-all text-app-text">{hash}</Tnum>
            {explorer && (
              <a
                className="shrink-0 text-app-accent underline-offset-2 hover:underline"
                href={`${explorer}/tx/${hash}`}
                target="_blank"
                rel="noreferrer"
              >
                {t('common.explorer')}
              </a>
            )}
          </div>
        </div>
      )}

      {blockNumber !== undefined && (
        <div className="text-[11px] text-app-muted">
          {t('token.blockHeight', { number: blockNumber.toString() })}
        </div>
      )}

      {error && (
        <p className="rounded bg-app-down/10 p-2 text-[11px] leading-relaxed text-app-down">
          {error.message}
        </p>
      )}
    </div>
  )
}