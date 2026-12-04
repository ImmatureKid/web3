import { formatEther } from 'viem'
import type { Address, Hex } from 'viem'
import type { AaPaymasterState, AaReceiptView, AaUserOperationView } from '@web3/core/types/aa'
import { useI18n } from '@web3/core/i18n'
import { shortAddress, shortHex } from '@web3/core/lib/format'
import { Chip, Panel, Tnum } from '@web3/ui'

function Field({ label, value, mono = true }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-start gap-2 border-b border-app-border/60 py-1.5 last:border-0">
      <span className="w-40 shrink-0 text-[11px] text-app-muted">{label}</span>
      <span className={`min-w-0 flex-1 break-all text-[11px] ${mono ? 'font-mono' : ''}`}>
        {value}
      </span>
    </div>
  )
}

export interface AaUserOperationCardProps {
  operation: AaUserOperationView | null
  receipt: AaReceiptView | null
  userOpHash: Hex | null
  paymaster: AaPaymasterState
  bundler: { mode: 'local' | 'remote'; entryPoint: Address; paymaster: Address }
}

/** UserOperation 字段明细 + 执行回执 */
export default function AaUserOperationCard({
  operation,
  receipt,
  userOpHash,
  paymaster,
  bundler,
}: AaUserOperationCardProps) {
  const { t } = useI18n()
  // Paymaster 额度：已用 / 上限 / 按最近一次消耗估算的剩余可用次数
  const remainingGas =
    paymaster.quota > paymaster.sponsoredGas ? paymaster.quota - paymaster.sponsoredGas : 0n
  const usedPercent =
    paymaster.quota > 0n
      ? Math.min(100, Number((paymaster.sponsoredGas * 100n) / paymaster.quota))
      : 0
  const estimatedRuns =
    paymaster.lastGasUsed > 0n ? remainingGas / paymaster.lastGasUsed : undefined

  return (
    <div className="space-y-4">
      <Panel>
        <Panel.Header as="div">
          <span>{t('aa.opTitle')}</span>
          <Chip tone="mock">ERC-4337 v0.6</Chip>
        </Panel.Header>
        <div className="p-4">
          {!operation ? (
            <p className="text-[11px] text-app-muted">{t('aa.opEmpty')}</p>
          ) : (
            <>
              <Field label={t('aa.fieldSender')} value={operation.sender} />
              <Field label={t('aa.fieldNonce')} value={operation.nonce.toString()} />
              <Field label={t('aa.fieldInitCode')} value={shortHex(operation.initCode, 18, 10)} />
              <Field label={t('aa.fieldCallData')} value={shortHex(operation.callData, 18, 10)} />
              <Field label="callGasLimit" value={operation.callGasLimit.toString()} />
              <Field label="verificationGasLimit" value={operation.verificationGasLimit.toString()} />
              <Field label="preVerificationGas" value={operation.preVerificationGas.toString()} />
              <Field label="maxFeePerGas" value={`${operation.maxFeePerGas} wei`} />
              <Field label="maxPriorityFeePerGas" value={`${operation.maxPriorityFeePerGas} wei`} />
              <Field
                label="paymasterAndData"
                value={
                  operation.paymasterAndData && operation.paymasterAndData !== '0x'
                    ? shortHex(operation.paymasterAndData, 18, 10)
                    : t('aa.fieldPaymasterSelf')
                }
              />
              <Field label="signature" value={shortHex(operation.signature, 12, 8)} />
              {userOpHash && <Field label="userOpHash" value={userOpHash} />}

              <details className="mt-2 text-[11px]">
                <summary className="cursor-pointer text-app-muted">{t('aa.expandRaw')}</summary>
                <pre className="mt-1 max-h-40 overflow-auto whitespace-pre-wrap break-all rounded bg-app-panel-2 p-2 font-mono text-[10px] text-app-muted">
                  initCode: {operation.initCode}
                  {'\n'}
                  callData: {operation.callData}
                  {'\n'}
                  signature: {operation.signature}
                </pre>
              </details>
            </>
          )}
        </div>
      </Panel>

      <Panel>
        <Panel.Header as="div">
          <span>{t('aa.receiptTitle')}</span>
          {receipt && (
            <Chip tone={receipt.success ? 'live' : 'mock'}>
              {receipt.success ? t('aa.statusOk') : t('aa.statusFailed')}
            </Chip>
          )}
        </Panel.Header>
        <div className="p-4">
          {!receipt ? (
            <p className="text-[11px] text-app-muted">{t('aa.receiptEmpty')}</p>
          ) : (
            <>
              <Field label="actualGasUsed" value={receipt.actualGasUsed.toString()} />
              <Field
                label="actualGasCost"
                value={t('aa.actualGasCost', {
                  wei: receipt.actualGasCost.toString(),
                  eth: formatEther(receipt.actualGasCost),
                })}
              />
              <Field label={t('aa.packTxHash')} value={receipt.transactionHash} />
              <Field
                label={t('aa.gasPayer')}
                value={paymaster.enabled ? t('aa.payerPaymaster') : t('aa.payerUser')}
              />
              {receipt.reason && <Field label={t('aa.failReason')} value={receipt.reason} />}
            </>
          )}

          <div className="mt-3 border-t border-app-border/60 pt-2 text-[11px] text-app-muted">
            <div className="flex items-center justify-between">
              <span>{t('aa.quota')}</span>
              <Tnum>
                {paymaster.sponsoredGas.toString()} / {paymaster.quota.toString()} Gas
              </Tnum>
            </div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded bg-app-panel-2">
              <div
                className="h-full rounded bg-app-down/70"
                style={{ width: `${usedPercent}%` }}
                aria-hidden
              />
            </div>
            <div className="mt-1 flex items-center justify-between">
              <span>{t('aa.remaining')}</span>
              <Tnum>
                {remainingGas.toString()} Gas
                {estimatedRuns !== undefined && (
                  <span className="ml-1 text-app-muted">
                    {t('aa.remainingHint', {
                      gas: paymaster.lastGasUsed.toString(),
                      count: estimatedRuns.toString(),
                    })}
                  </span>
                )}
              </Tnum>
            </div>
            {estimatedRuns !== undefined && estimatedRuns === 0n && (
              <p className="mt-1 text-app-down">
                {t('aa.quotaExhausted')}
              </p>
            )}
            <div className="mt-1 flex items-center justify-between">
              <span>EntryPoint</span>
              <span className="font-mono">{shortAddress(bundler.entryPoint)}</span>
            </div>
            <div className="mt-1 flex items-center justify-between">
              <span>Bundler</span>
              <Chip tone="mock">
                {bundler.mode === 'local' ? t('aa.bundlerLocal') : t('aa.bundlerRemote')}
              </Chip>
            </div>
          </div>
        </div>
      </Panel>
    </div>
  )
}