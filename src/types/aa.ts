import type { Address, Hex } from 'viem'

/** 账户抽象流程的阶段 */
export type AaStage =
  | 'idle'
  | 'preparing'
  | 'estimating'
  | 'signing'
  | 'submitting'
  | 'polling'
  | 'confirmed'
  | 'rejected'

/** 单步执行日志 */
export interface AaStepLog {
  id: number
  /** 步骤标题 */
  title: string
  /** 该步骤调用的 JSON-RPC 方法（没有则为空） */
  rpc?: string
  status: 'pending' | 'ok' | 'failed'
  /** 补充说明 / 错误信息 */
  detail?: string
  /** 耗时（毫秒） */
  elapsedMs?: number
}

/** 页面上展示用的 UserOperation 视图模型 */
export interface AaUserOperationView {
  /** 智能账户地址（counterfactual，尚未上链） */
  sender: Address
  /** 账户级 nonce，防重放 */
  nonce: bigint
  /** 部署智能账户的初始化代码（工厂地址 + 工厂 calldata） */
  initCode: Hex
  /** 交给账户合约执行的调用数据 */
  callData: Hex
  callGasLimit: bigint
  verificationGasLimit: bigint
  preVerificationGas: bigint
  maxFeePerGas: bigint
  maxPriorityFeePerGas: bigint
  /** Paymaster 地址 + 数据（为空表示自付 Gas） */
  paymasterAndData?: Hex
  /** owner 对 userOpHash 的签名 */
  signature: Hex
}

/** 模拟 / 真实 Bundler 返回的回执视图模型 */
export interface AaReceiptView {
  userOpHash: Hex
  sender: Address
  nonce: bigint
  /** 实际消耗的 Gas */
  actualGasUsed: bigint
  /** 实际支付的费用（wei） */
  actualGasCost: bigint
  success: boolean
  /** 失败原因（成功时为空） */
  reason?: string
  /** 打包交易哈希 */
  transactionHash: Hex
  /** 使用 Paymaster 时记录赞助方 */
  sponsor?: string
}

/** Paymaster 赞助状态 */
export interface AaPaymasterState {
  /** 是否启用 Paymaster 赞助 */
  enabled: boolean
  /** 已赞助的 Gas 数量 */
  sponsoredGas: bigint
  /** 额度上限 */
  quota: bigint
  /** 本次操作由谁买单 */
  sponsor: string
  /**
   * 最近一次操作实际向 Paymaster 申请的 Gas 量。
   *
   * 用来估算「按当前消耗速度还剩几次可用」，
   * 避免用户连续点击到额度耗尽才被拒。
   */
  lastGasUsed: bigint
}

/** 故障注入选项，用于演示 EntryPoint / Bundler 的校验分支 */
export type AaFault =
  | 'none'
  | 'bad-signature'
  | 'stale-nonce'
  | 'paymaster-denied'
  | 'replay'