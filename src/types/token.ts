/** 代币（ERC-20）相关类型 */

/** 代币配置来源 */
export type TokenSource = 'builtin' | 'env'

/**
 * 一个代币在某条链上的配置。
 *
 * 注意：`decimals` 是 ERC-20 合约自带的元数据，前端也可以用
 * `readContract` 读 `decimals()` / `symbol()` 动态获取，
 * 这里的字段只是「不查链就能显示」的兜底信息。
 */
export interface TokenConfig {
  /** 合约地址 */
  address: `0x${string}`
  /** 显示符号，如 USDC */
  symbol: string
  /** 小数位数（USDC=6，USDT/DAI=18） */
  decimals: number
  /** 配置来源：内置表 / 环境变量覆盖 */
  source: TokenSource
}

/** 链上事件（Transfer）在本项目中的展示模型 */
export interface TokenEventItem {
  /** 交易哈希 */
  hash: `0x${string}`
  /** 区块高度 */
  blockNumber: bigint
  /** 转出地址 */
  from: `0x${string}`
  /** 转入地址 */
  to: `0x${string}`
  /** 数量（原始单位，bigint） */
  value: bigint
  /** 事件时间戳（毫秒） */
  timestamp: number
  /** 数据来源：实时订阅 / 历史回溯 */
  origin: 'live' | 'history'
}

/** 写操作的阶段状态机 */
export type TxStage =
  | 'idle' // 未发起
  | 'signing' // 等待用户在钱包里确认
  | 'pending' // 已广播，等待上链确认
  | 'success' // 交易成功
  | 'failed' // 交易失败 / 被拒绝 / revert