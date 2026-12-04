import { useCallback, useMemo, useState } from 'react'
import { useAccount, useSignMessage } from 'wagmi'
import { hexToBigInt, type Address, type Chain, type Hex } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { getUserOperationHash, type UserOperation } from 'viem/account-abstraction'
import {
  AA_ACCOUNT_SALT,
  AA_DEMO_OTHER_PRIVATE_KEY,
  AA_DEMO_OWNER_ADDRESS,
  AA_DEMO_OWNER_PRIVATE_KEY,
  AA_ENTRY_POINT_ADDRESS,
  AA_ENTRY_POINT_VERSION,
  AA_FEES,
  AA_GAS_LIMITS,
  AA_HAS_REAL_BUNDLER,
  AA_PAYMASTER_ADDRESS,
  AA_PAYMASTER_GAS_QUOTA,
  AA_TARGET_ADDRESS,
} from '../config/aa'
import {
  buildInitCode,
  deriveCounterfactualAddress,
  encodeExecuteCall,
} from '../api/aaAccount'
import { createAaBundlerClient } from '../api/aaBundler'
import { t } from '../i18n'
import type {
  AaFault,
  AaPaymasterState,
  AaReceiptView,
  AaStage,
  AaStepLog,
  AaUserOperationView,
} from '../types/aa'

/** 签名方式：本地演示账户（自动）或当前连接的钱包 */
export type AaSignerMode = 'demo' | 'wallet'

export interface UseAaFlowOptions {
  /** 当前链（决定 chainId，userOpHash 的计算依赖它） */
  chain: Chain
  signerMode: AaSignerMode
  /** 是否启用 Paymaster 赞助 Gas */
  paymasterEnabled: boolean
  /** 故障注入 */
  fault: AaFault
  /** 演示调用的目标地址 */
  target?: Address
}

const demoAccount = privateKeyToAccount(AA_DEMO_OWNER_PRIVATE_KEY)
const otherDemoAccount = privateKeyToAccount(AA_DEMO_OTHER_PRIVATE_KEY)

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * 从 viem 抛出的错误里提取可读信息。
 *
 * viem 会把 transport 抛出的原始错误包装成
 * `UnknownRpcError` / `UserOperationExecutionError`，
 * 原始信息藏在 `details` 字段里，直接取 `message` 只会看到
 * 「An unknown RPC error occurred.」这种没用的文案。
 */
function extractErrorMessage(err: unknown): string {
  if (err && typeof err === 'object' && 'details' in err) {
    const details = (err as { details?: unknown }).details
    if (typeof details === 'string' && details.trim()) return details
  }
  return err instanceof Error ? err.message : String(err)
}

/** 把 viem 的 UserOperation 转成页面展示用的视图模型 */
function toViewModel(operation: UserOperation<'0.6'>): AaUserOperationView {
  return {
    sender: operation.sender,
    nonce: operation.nonce,
    initCode: operation.initCode ?? '0x',
    callData: operation.callData,
    callGasLimit: operation.callGasLimit,
    verificationGasLimit: operation.verificationGasLimit,
    preVerificationGas: operation.preVerificationGas,
    maxFeePerGas: operation.maxFeePerGas,
    maxPriorityFeePerGas: operation.maxPriorityFeePerGas,
    paymasterAndData: operation.paymasterAndData,
    signature: operation.signature,
  }
}

/**
 * ERC-4337 账户抽象的完整流程编排。
 *
 * 流程与真实链上完全一致：
 *
 * 1. 构造 UserOperation（counterfactual 智能账户 + initCode + callData）
 * 2. 向 Bundler 请求 Paymaster 赞助数据（可选）
 * 3. `eth_estimateUserOperationGas` 预估 Gas
 * 4. 计算 userOpHash，owner 签名（EIP-191 personal_sign）
 * 5. `eth_sendUserOperation` 提交
 * 6. 轮询 `eth_getUserOperationReceipt` 拿回执
 */
export function useAaFlow(options: UseAaFlowOptions) {
  const { chain, signerMode, paymasterEnabled, fault, target } = options
  const { address: walletAddress } = useAccount()
  const { signMessageAsync } = useSignMessage()

  const [stage, setStage] = useState<AaStage>('idle')
  const [steps, setSteps] = useState<AaStepLog[]>([])
  const [operation, setOperation] = useState<AaUserOperationView | null>(null)
  const [userOpHash, setUserOpHash] = useState<Hex | null>(null)
  const [receipt, setReceipt] = useState<AaReceiptView | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [paymaster, setPaymaster] = useState<AaPaymasterState>({
    enabled: paymasterEnabled,
    sponsoredGas: 0n,
    quota: AA_PAYMASTER_GAS_QUOTA,
    sponsor: t('aa.sponsorUser'),
    lastGasUsed: 0n,
  })

  const chainId = chain.id
  const { client, local } = useMemo(
    () => createAaBundlerClient(chain, { chainId }),
    [chain, chainId],
  )

  const pushStep = useCallback((log: Omit<AaStepLog, 'id'>) => {
    setSteps((prev) => [...prev, { ...log, id: prev.length + 1 }])
  }, [])

  /**
   * 重置本页状态。
   *
   * 在「本地模拟 Bundler」模式下会**一并复位模拟链上的状态**
   * （账户 nonce、已提交操作、Paymaster 已用额度），
   * 让用户可以反复从 nonce=0 开始演示。
   *
   * ⚠️ 接真实 Bundler 时不会复位链上状态：
   * 真实环境的 nonce 存在 EntryPoint、额度存在 Paymaster 的 deposit 里，
   * 浏览器无权也不该去改。
   */
  const reset = useCallback(() => {
    local?.reset()
    setStage('idle')
    setSteps([])
    setOperation(null)
    setUserOpHash(null)
    setReceipt(null)
    setError(null)
    setPaymaster({
      enabled: paymasterEnabled,
      sponsoredGas: 0n,
      quota: AA_PAYMASTER_GAS_QUOTA,
      sponsor: paymasterEnabled ? t('aa.sponsorMock') : t('aa.sponsorUser'),
      lastGasUsed: 0n,
    })
  }, [paymasterEnabled, local])

  const run = useCallback(async () => {
    setStage('preparing')
    setError(null)
    setSteps([])
    setReceipt(null)
    setUserOpHash(null)

    const owner = signerMode === 'demo' ? AA_DEMO_OWNER_ADDRESS : walletAddress
    if (!owner) {
      setStage('rejected')
      setError(t('aa.walletModeNeedsWallet'))
      return
    }

    try {
      // 提交阶段拿到的 hash（state 更新是异步的，这里用局部变量更可靠）
      let submittedHash: Hex | null = null

      // ---------- 1. 构造 UserOperation ----------
      const startedAt = Date.now()
      const sender = deriveCounterfactualAddress(AA_ACCOUNT_SALT)
      const initCode = buildInitCode(owner, AA_ACCOUNT_SALT)
      const callData = encodeExecuteCall({ to: target ?? AA_TARGET_ADDRESS, value: 0n })

      /**
       * 取账户当前应该使用的 nonce。
       *
       * 真实环境下这个值来自链上 `EntryPoint.getNonce(sender, key)`；
       * 本地模拟 Bundler 提供了一个扩展方法直接给答案。
       * 两者都拿不到时回退到 0（只会出现在接真实 Bundler 且未查链的场景）。
       */
      let nonce = 0n
      try {
        const raw = await client.request({
          method: 'aa_getAccountNonce' as never,
          params: [sender],
        })
        nonce = hexToBigInt(raw as Hex)
      } catch {
        nonce = 0n
      }

      let op: UserOperation<'0.6'> = {
        sender,
        nonce: fault === 'stale-nonce' ? 999n : nonce,
        initCode,
        callData,
        callGasLimit: AA_GAS_LIMITS.callGasLimit,
        verificationGasLimit: AA_GAS_LIMITS.verificationGasLimit,
        preVerificationGas: AA_GAS_LIMITS.preVerificationGas,
        maxFeePerGas: AA_FEES.maxFeePerGas,
        maxPriorityFeePerGas: AA_FEES.maxPriorityFeePerGas,
        paymasterAndData: '0x',
        signature: '0x',
      }

      if (fault === 'stale-nonce') {
        // 伪造一个与链上不符的 nonce，演示 EntryPoint 的 nonce 校验
        pushStep({
          title: t('aa.stepFaultNonce'),
          status: 'ok',
          detail: t('aa.stepFaultNonceDetail', { nonce: nonce.toString() }),
        })
      }

      pushStep({
        title: t('aa.stepBuild'),
        status: 'ok',
        detail: t('aa.stepBuildDetail', { sender }),
        elapsedMs: Date.now() - startedAt,
      })

      // ---------- 2. Paymaster 赞助数据 ----------
      if (paymasterEnabled) {
        setStage('preparing')
        const started = Date.now()
        try {
          const data = await client.getPaymasterData({
            chainId,
            entryPointAddress: AA_ENTRY_POINT_ADDRESS,
            context: { quotaMultiplier: fault === 'paymaster-denied' ? 1000 : 1 },
            sender: op.sender,
            nonce: op.nonce,
            initCode: op.initCode,
            callData: op.callData,
            callGasLimit: op.callGasLimit,
            verificationGasLimit: op.verificationGasLimit,
            preVerificationGas: op.preVerificationGas,
            maxFeePerGas: op.maxFeePerGas,
            maxPriorityFeePerGas: op.maxPriorityFeePerGas,
          })
          op = { ...op, paymasterAndData: data.paymasterAndData ?? '0x' }
          pushStep({
            title: t('aa.stepPaymaster'),
            rpc: 'pm_getPaymasterData',
            status: 'ok',
            detail: t('aa.stepPaymasterDetail', { ms: Date.now() - started }),
            elapsedMs: Date.now() - started,
          })
        } catch (err) {
          pushStep({
            title: t('aa.stepPaymaster'),
            rpc: 'pm_getPaymasterData',
            status: 'failed',
            detail: extractErrorMessage(err),
            elapsedMs: Date.now() - started,
          })
          throw err
        }
      }

      // ---------- 3. Gas 预估 ----------
      setStage('estimating')
      {
        const started = Date.now()
        try {
          const gas = await client.estimateUserOperationGas({
            ...op,
            entryPointAddress: AA_ENTRY_POINT_ADDRESS,
          })
          op = {
            ...op,
            preVerificationGas: gas.preVerificationGas,
            verificationGasLimit: gas.verificationGasLimit,
            callGasLimit: gas.callGasLimit,
          }
          pushStep({
            title: t('aa.stepEstimate'),
            rpc: 'eth_estimateUserOperationGas',
            status: 'ok',
            detail: t('aa.stepEstimateDetail', {
              callGasLimit: gas.callGasLimit.toString(),
              verificationGasLimit: gas.verificationGasLimit.toString(),
              preVerificationGas: gas.preVerificationGas.toString(),
            }),
            elapsedMs: Date.now() - started,
          })
        } catch (err) {
          pushStep({
            title: t('aa.stepEstimate'),
            rpc: 'eth_estimateUserOperationGas',
            status: 'failed',
            detail: extractErrorMessage(err),
            elapsedMs: Date.now() - started,
          })
          throw err
        }
      }

      // ---------- 4. 计算 userOpHash 并签名 ----------
      setStage('signing')
      {
        const started = Date.now()
        const hash = getUserOperationHash({
          chainId,
          entryPointAddress: AA_ENTRY_POINT_ADDRESS,
          entryPointVersion: AA_ENTRY_POINT_VERSION,
          userOperation: op,
        })
        setUserOpHash(hash)

        let signature: Hex
        if (signerMode === 'demo') {
          signature = await demoAccount.signMessage({ message: { raw: hash } })
        } else {
          signature = await signMessageAsync({ message: hash })
        }

        if (fault === 'bad-signature') {
          // 用「别人的私钥」重新签一次：签名格式完全合法，
          // 但恢复出来的地址不是 owner，EntryPoint 会判定 SIG_VALIDATION_FAILED
          signature = await otherDemoAccount.signMessage({ message: { raw: hash } })
        }

        op = { ...op, signature }
        setOperation(toViewModel(op))

        pushStep({
          title: signerMode === 'demo' ? t('aa.stepSignDemo') : t('aa.stepSignWallet'),
          status: 'ok',
          detail: t('aa.stepSignDetail', { hash }),
          elapsedMs: Date.now() - started,
        })
      }

      // ---------- 4.5 重放演示：先把同一条操作提交一次 ----------
      if (fault === 'replay') {
        try {
          await client.sendUserOperation({ ...op, entryPointAddress: AA_ENTRY_POINT_ADDRESS })
          pushStep({
            title: t('aa.stepReplay'),
            rpc: 'eth_sendUserOperation',
            status: 'ok',
            detail: t('aa.stepReplayDetail'),
          })
        } catch (err) {
          pushStep({
            title: t('aa.stepReplay'),
            rpc: 'eth_sendUserOperation',
            status: 'failed',
            detail: extractErrorMessage(err),
          })
        }
      }

      // ---------- 5. 提交 ----------
      setStage('submitting')
      {
        const started = Date.now()
        try {
          const hash = await client.sendUserOperation({
            ...op,
            entryPointAddress: AA_ENTRY_POINT_ADDRESS,
          })
          submittedHash = hash
          setUserOpHash(hash)
          pushStep({
            title: t('aa.stepSubmit'),
            rpc: 'eth_sendUserOperation',
            status: 'ok',
            detail: t('aa.stepSubmitDetail', { hash }),
            elapsedMs: Date.now() - started,
          })
        } catch (err) {
          pushStep({
            title: t('aa.stepSubmit'),
            rpc: 'eth_sendUserOperation',
            status: 'failed',
            detail: extractErrorMessage(err),
            elapsedMs: Date.now() - started,
          })
          throw err
        }
      }

      // ---------- 6. 轮询回执 ----------
      setStage('polling')
      {
        const started = Date.now()
        const hash = submittedHash
        let lastError: unknown
        for (let attempt = 1; attempt <= 10; attempt++) {
          try {
            const result = await client.getUserOperationReceipt({ hash: hash! })
            setReceipt({
              userOpHash: result.userOpHash,
              sender: result.sender,
              nonce: result.nonce,
              actualGasUsed: result.actualGasUsed,
              actualGasCost: result.actualGasCost,
              success: result.success,
              reason: result.reason,
              transactionHash: result.receipt.transactionHash,
              sponsor: result.paymaster,
            })
            setPaymaster((prev) => ({
              ...prev,
              enabled: paymasterEnabled,
              sponsoredGas: local?.state.sponsoredGas ?? prev.sponsoredGas,
              sponsor: paymasterEnabled ? t('aa.sponsorMock') : t('aa.sponsorUser'),
              // 本次向 Paymaster 申请的 Gas（EntryPoint 侧的口径：
              // preVerificationGas + verificationGasLimit + callGasLimit）
              lastGasUsed: paymasterEnabled
                ? op.preVerificationGas + op.verificationGasLimit + op.callGasLimit
                : 0n,
            }))
            pushStep({
              title: t('aa.stepReceipt'),
              rpc: 'eth_getUserOperationReceipt',
              status: 'ok',
              detail: t('aa.stepReceiptDetail', {
                attempt,
                gas: result.actualGasUsed.toString(),
              }),
              elapsedMs: Date.now() - started,
            })
            setStage('confirmed')
            return
          } catch (err) {
            lastError = err
            await sleep(200)
          }
        }
        pushStep({
          title: t('aa.stepReceipt'),
          rpc: 'eth_getUserOperationReceipt',
          status: 'failed',
          detail: extractErrorMessage(lastError),
          elapsedMs: Date.now() - started,
        })
        throw lastError
      }
    } catch (err) {
      setStage('rejected')
      setError(extractErrorMessage(err))
    }
  }, [
    chainId,
    client,
    fault,
    local,
    paymasterEnabled,
    pushStep,
    signMessageAsync,
    signerMode,
    target,
    walletAddress,
  ])

  return {
    stage,
    steps,
    operation,
    userOpHash,
    receipt,
    error,
    paymaster,
    run,
    reset,
    bundler: {
      mode: AA_HAS_REAL_BUNDLER ? ('remote' as const) : ('local' as const),
      entryPoint: AA_ENTRY_POINT_ADDRESS,
      paymaster: AA_PAYMASTER_ADDRESS,
    },
  }
}