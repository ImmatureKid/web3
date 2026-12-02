import { formatEther } from 'viem'
import type { Address, Hex } from 'viem'
import type { AaPaymasterState, AaReceiptView, AaUserOperationView } from '@web3/core/types/aa'
import { shortAddress, shortHex } from '@web3/core/lib/format'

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
      <div className="panel">
        <div className="panel-header">
          <span>UserOperation 字段</span>
          <span className="chip chip-mock">ERC-4337 v0.6</span>
        </div>
        <div className="p-4">
          {!operation ? (
            <p className="text-[11px] text-app-muted">尚未构造。运行流程后这里会显示完整的 11 个字段。</p>
          ) : (
            <>
              <Field label="sender（智能账户）" value={operation.sender} />
              <Field label="nonce（防重放）" value={operation.nonce.toString()} />
              <Field label="initCode（工厂 + calldata）" value={shortHex(operation.initCode, 18, 10)} />
              <Field label="callData（execute）" value={shortHex(operation.callData, 18, 10)} />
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
                    : '0x（自付 Gas）'
                }
              />
              <Field label="signature" value={shortHex(operation.signature, 12, 8)} />
              {userOpHash && <Field label="userOpHash" value={userOpHash} />}

              <details className="mt-2 text-[11px]">
                <summary className="cursor-pointer text-app-muted">展开完整 initCode / callData</summary>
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
      </div>

      <div className="panel">
        <div className="panel-header">
          <span>执行回执</span>
          {receipt && (
            <span className={`chip ${receipt.success ? 'chip-live' : 'chip-mock'}`}>
              {receipt.success ? '成功' : '失败'}
            </span>
          )}
        </div>
        <div className="p-4">
          {!receipt ? (
            <p className="text-[11px] text-app-muted">尚未拿到回执。</p>
          ) : (
            <>
              <Field label="actualGasUsed" value={receipt.actualGasUsed.toString()} />
              <Field
                label="actualGasCost"
                value={`${receipt.actualGasCost.toString()} wei（≈ ${formatEther(receipt.actualGasCost)} ETH）`}
              />
              <Field label="打包交易哈希" value={receipt.transactionHash} />
              <Field label="Gas 由谁支付" value={paymaster.enabled ? 'Paymaster（模拟赞助）' : '用户自付'} />
              {receipt.reason && <Field label="失败原因" value={receipt.reason} />}
            </>
          )}

          <div className="mt-3 border-t border-app-border/60 pt-2 text-[11px] text-app-muted">
            <div className="flex items-center justify-between">
              <span>Paymaster 额度</span>
              <span className="tnum">
                {paymaster.sponsoredGas.toString()} / {paymaster.quota.toString()} Gas
              </span>
            </div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded bg-app-panel-2">
              <div
                className="h-full rounded bg-app-down/70"
                style={{ width: `${usedPercent}%` }}
                aria-hidden
              />
            </div>
            <div className="mt-1 flex items-center justify-between">
              <span>剩余额度</span>
              <span className="tnum">
                {remainingGas.toString()} Gas
                {estimatedRuns !== undefined && (
                  <span className="ml-1 text-app-muted">
                    （按上次 {paymaster.lastGasUsed.toString()} Gas/次估算，约可再跑 {estimatedRuns.toString()} 次）
                  </span>
                )}
              </span>
            </div>
            {estimatedRuns !== undefined && estimatedRuns === 0n && (
              <p className="mt-1 text-app-down">
                额度已用尽，下一次运行会被 Paymaster 拒绝；点「重置」可复位本地模拟状态。
              </p>
            )}
            <div className="mt-1 flex items-center justify-between">
              <span>EntryPoint</span>
              <span className="font-mono">{shortAddress(bundler.entryPoint)}</span>
            </div>
            <div className="mt-1 flex items-center justify-between">
              <span>Bundler</span>
              <span className="chip chip-mock">
                {bundler.mode === 'local' ? '本地模拟 Bundler' : '真实 Bundler RPC'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}