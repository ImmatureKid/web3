import type { AaFault, AaStage, AaStepLog } from '@web3/core/types/aa'
import type { AaSignerMode } from '@web3/core/hooks/useAaFlow'
import { useI18n, type TranslateKey } from '@web3/core/i18n'
import { Button, Chip, Field, Label, Panel, Select, Tnum } from '@web3/ui'

/** 各阶段对应的翻译 key */
const STAGE_KEY: Record<AaStage, TranslateKey> = {
  idle: 'aa.stageIdle',
  preparing: 'aa.stagePreparing',
  estimating: 'aa.stageEstimating',
  signing: 'aa.stageSigning',
  submitting: 'aa.stageSubmitting',
  polling: 'aa.stagePolling',
  confirmed: 'aa.stageConfirmed',
  rejected: 'aa.stageRejected',
}

/** 故障注入选项（文案走字典，label / hint 都是翻译 key） */
const FAULTS: { value: AaFault; labelKey: TranslateKey; hintKey: TranslateKey }[] = [
  { value: 'none', labelKey: 'aa.faultNone', hintKey: 'aa.faultNoneHint' },
  {
    value: 'bad-signature',
    labelKey: 'aa.faultBadSignature',
    hintKey: 'aa.faultBadSignatureHint',
  },
  {
    value: 'stale-nonce',
    labelKey: 'aa.faultStaleNonce',
    hintKey: 'aa.faultStaleNonceHint',
  },
  {
    value: 'paymaster-denied',
    labelKey: 'aa.faultPaymasterDenied',
    hintKey: 'aa.faultPaymasterDeniedHint',
  },
  {
    value: 'replay',
    labelKey: 'aa.faultReplay',
    hintKey: 'aa.faultReplayHint',
  },
]

export interface AaFlowCardProps {
  stage: AaStage
  steps: AaStepLog[]
  error: string | null
  signerMode: AaSignerMode
  onSignerModeChange: (mode: AaSignerMode) => void
  paymasterEnabled: boolean
  onPaymasterChange: (enabled: boolean) => void
  fault: AaFault
  onFaultChange: (fault: AaFault) => void
  target: string
  onTargetChange: (target: string) => void
  walletConnected: boolean
  onRun: () => void
  onReset: () => void
}

/**
 * ERC-4337 流程控制台。
 *
 * 这一块刻意做成「可注入故障」的：只有能亲眼看到
 * 「签名错了会被拒」「nonce 重复会被拒」「Paymaster 没钱会拒」，
 * 才算真的理解 EntryPoint 到底做了什么。
 */
export default function AaFlowCard(props: AaFlowCardProps) {
  const {
    stage,
    steps,
    error,
    signerMode,
    onSignerModeChange,
    paymasterEnabled,
    onPaymasterChange,
    fault,
    onFaultChange,
    target,
    onTargetChange,
    walletConnected,
    onRun,
    onReset,
  } = props

  const { t } = useI18n()
  const running = stage !== 'idle' && stage !== 'confirmed' && stage !== 'rejected'
  const currentFault = FAULTS.find((item) => item.value === fault)

  return (
    <Panel>
      <Panel.Header as="div">
        <span>{t('aa.consoleTitle')}</span>
        <Chip tone={stage === 'confirmed' ? 'live' : 'mock'}>
          {t(STAGE_KEY[stage])}
        </Chip>
      </Panel.Header>

      <div className="space-y-3 p-4">
        <div>
          <Label as="span">{t('aa.signerMode')}</Label>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant={signerMode === 'demo' ? 'primary' : 'default'}
              onClick={() => onSignerModeChange('demo')}
            >
              {t('aa.demoAccount')}
            </Button>
            <Button
              type="button"
              variant={signerMode === 'wallet' ? 'primary' : 'default'}
              onClick={() => onSignerModeChange('wallet')}
              disabled={!walletConnected}
              title={walletConnected ? t('aa.walletSignerTitle') : t('aa.connectFirst')}
            >
              {t('aa.walletSigner')}
            </Button>
          </div>
          <p className="mt-1 text-[11px] text-app-muted">
            {signerMode === 'demo' ? t('aa.demoHint') : t('aa.walletHint')}
          </p>
        </div>

        <label className="flex items-center gap-2 text-[13px]">
          <input
            type="checkbox"
            checked={paymasterEnabled}
            onChange={(event) => onPaymasterChange(event.target.checked)}
          />
          <span>{t('aa.paymasterLabel')}</span>
        </label>

        <div>
          <Label htmlFor="aa-target">
            {t('aa.targetLabel')}
          </Label>
          <Field className="font-mono text-xs" id="aa-target"
            value={target}
            onChange={(event) => onTargetChange(event.target.value)} />
        </div>

        <div>
          <Label htmlFor="aa-fault">
            {t('aa.faultLabel')}
          </Label>
          <Select id="aa-fault"
            value={fault}
            onChange={(event) => onFaultChange(event.target.value as AaFault)}>
            {FAULTS.map((item) => (
              <option key={item.value} value={item.value}>
                {t(item.labelKey)}
              </option>
            ))}
          </Select>
          <p className="mt-1 text-[11px] text-app-muted">
            {currentFault ? t(currentFault.hintKey) : ''}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="primary" type="button" onClick={onRun} disabled={running}>
            {running ? t('aa.running') : t('aa.runAction')}
          </Button>
          <Button type="button"
            onClick={onReset}
            disabled={running}
            title={t('aa.resetTitle')}>
            {t('aa.resetAction')}
          </Button>
        </div>
        <p className="-mt-2 text-[11px] text-app-muted">
          {t('aa.resetHint')}
        </p>

        {error && (
          <div className="rounded border border-app-down/40 bg-app-down/10 p-3 text-xs text-app-down">
            <div className="font-semibold">{t('aa.rejectedTitle')}</div>
            <div className="mt-1 break-words font-mono">{error}</div>
          </div>
        )}

        <div>
          <div className="mb-1 flex items-center justify-between">
            <Label as="span" className="mb-0">{t('aa.logs')}</Label>
            <span className="text-[11px] text-app-muted">
              {t('aa.stepCount', { count: steps.length })}
            </span>
          </div>
          {steps.length === 0 ? (
            <p className="text-[11px] text-app-muted">{t('aa.logsEmpty')}</p>
          ) : (
            <ol className="space-y-1.5">
              {steps.map((step) => (
                <li
                  key={step.id}
                  className="rounded border border-app-border bg-app-panel-2 p-2 text-[11px]"
                >
                  <div className="flex items-center gap-2">
                    <Chip
                      tone={
                        step.status === 'ok'
                          ? 'live'
                          : step.status === 'failed'
                            ? 'mock'
                            : 'default'
                      }
                    >
                      {step.status === 'ok'
                        ? t('aa.statusOk')
                        : step.status === 'failed'
                          ? t('aa.statusFailed')
                          : t('aa.statusPending')}
                    </Chip>
                    <span className="font-semibold">{step.title}</span>
                    {step.rpc && (
                      <span className="font-mono text-[10px] text-app-muted">{step.rpc}</span>
                    )}
                    {step.elapsedMs !== undefined && (
                      <Tnum className="ml-auto text-app-muted">{step.elapsedMs}ms</Tnum>
                    )}
                  </div>
                  {step.detail && (
                    <div className="mt-1 break-all font-mono text-[10px] text-app-muted">
                      {step.detail}
                    </div>
                  )}
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </Panel>
  )
}