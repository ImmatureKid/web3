import type { AaFault, AaStage, AaStepLog } from '@web3/core/types/aa'
import type { AaSignerMode } from '@web3/core/hooks/useAaFlow'

const STAGE_TEXT: Record<AaStage, string> = {
  idle: '待运行',
  preparing: '构造中',
  estimating: '预估 Gas',
  signing: '等待签名',
  submitting: '提交中',
  polling: '等待回执',
  confirmed: '已确认',
  rejected: '被拒绝',
}

const FAULTS: { value: AaFault; label: string; hint: string }[] = [
  { value: 'none', label: '正常流程', hint: '构造 → 预估 → 签名 → 提交 → 回执' },
  {
    value: 'bad-signature',
    label: '签名被篡改',
    hint: 'EntryPoint 验签失败，返回 SIG_VALIDATION_FAILED',
  },
  {
    value: 'stale-nonce',
    label: 'nonce 不匹配',
    hint: 'NonceManager 拒绝过期 / 乱序的 nonce',
  },
  {
    value: 'paymaster-denied',
    label: 'Paymaster 拒绝',
    hint: 'Paymaster 额度不足，拒绝为该用户垫付 Gas',
  },
  {
    value: 'replay',
    label: '重放攻击',
    hint: '同一条 UserOperation 提交两次，第二次必被 nonce 拦下',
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

  const running = stage !== 'idle' && stage !== 'confirmed' && stage !== 'rejected'
  const currentFault = FAULTS.find((item) => item.value === fault)

  return (
    <div className="panel">
      <div className="panel-header">
        <span>UserOperation 流程控制台</span>
        <span className={`chip ${stage === 'confirmed' ? 'chip-live' : 'chip-mock'}`}>
          {STAGE_TEXT[stage]}
        </span>
      </div>

      <div className="space-y-3 p-4">
        <div>
          <span className="label">签名方式</span>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={`btn ${signerMode === 'demo' ? 'btn-primary' : ''}`}
              onClick={() => onSignerModeChange('demo')}
            >
              本地演示账户
            </button>
            <button
              type="button"
              className={`btn ${signerMode === 'wallet' ? 'btn-primary' : ''}`}
              onClick={() => onSignerModeChange('wallet')}
              disabled={!walletConnected}
              title={walletConnected ? '用当前钱包签名 userOpHash' : '请先连接钱包'}
            >
              当前钱包签名
            </button>
          </div>
          <p className="mt-1 text-[11px] text-app-muted">
            {signerMode === 'demo'
              ? '使用 anvil 默认的第 0 个测试私钥（公开密钥，仅供演示），签名过程全自动。'
              : '用钱包的 personal_sign 签 userOpHash——注意这与 SIWE 登录签名的是「消息」不同。'}
          </p>
        </div>

        <label className="flex items-center gap-2 text-[13px]">
          <input
            type="checkbox"
            checked={paymasterEnabled}
            onChange={(event) => onPaymasterChange(event.target.checked)}
          />
          <span>启用 Paymaster 赞助 Gas（用户不用自己掏 Gas）</span>
        </label>

        <div>
          <label className="label" htmlFor="aa-target">
            演示调用的目标地址（智能账户 execute 的收款方）
          </label>
          <input
            id="aa-target"
            className="field font-mono text-xs"
            value={target}
            onChange={(event) => onTargetChange(event.target.value)}
          />
        </div>

        <div>
          <label className="label" htmlFor="aa-fault">
            故障注入（演示 EntryPoint / Bundler 的校验分支）
          </label>
          <select
            id="aa-fault"
            className="field"
            value={fault}
            onChange={(event) => onFaultChange(event.target.value as AaFault)}
          >
            {FAULTS.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
          <p className="mt-1 text-[11px] text-app-muted">{currentFault?.hint}</p>
        </div>

        <div className="flex items-center gap-2">
          <button type="button" className="btn btn-primary" onClick={onRun} disabled={running}>
            {running ? '执行中…' : '运行完整流程'}
          </button>
          <button
            type="button"
            className="btn"
            onClick={onReset}
            disabled={running}
            title="清空本页展示，并复位本地模拟 Bundler 的状态（账户 nonce、已提交操作、Paymaster 额度）。接真实 Bundler 时不会复位链上状态。"
          >
            重置
          </button>
        </div>
        <p className="-mt-2 text-[11px] text-app-muted">
          「重置」会同时复位本地模拟 Bundler 的 nonce 与 Paymaster 额度，可以反复从 nonce=0 开始演示；
          接真实 Bundler 时链上状态不可复位。
        </p>

        {error && (
          <div className="rounded border border-app-down/40 bg-app-down/10 p-3 text-xs text-app-down">
            <div className="font-semibold">流程被拒绝</div>
            <div className="mt-1 break-words font-mono">{error}</div>
          </div>
        )}

        <div>
          <div className="mb-1 flex items-center justify-between">
            <span className="label mb-0">执行日志</span>
            <span className="text-[11px] text-app-muted">{steps.length} 步</span>
          </div>
          {steps.length === 0 ? (
            <p className="text-[11px] text-app-muted">点击「运行完整流程」开始。</p>
          ) : (
            <ol className="space-y-1.5">
              {steps.map((step) => (
                <li
                  key={step.id}
                  className="rounded border border-app-border bg-app-panel-2 p-2 text-[11px]"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`chip ${
                        step.status === 'ok'
                          ? 'chip-live'
                          : step.status === 'failed'
                            ? 'chip-mock'
                            : 'chip'
                      }`}
                    >
                      {step.status === 'ok' ? '成功' : step.status === 'failed' ? '失败' : '进行中'}
                    </span>
                    <span className="font-semibold">{step.title}</span>
                    {step.rpc && (
                      <span className="font-mono text-[10px] text-app-muted">{step.rpc}</span>
                    )}
                    {step.elapsedMs !== undefined && (
                      <span className="tnum ml-auto text-app-muted">{step.elapsedMs}ms</span>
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
    </div>
  )
}