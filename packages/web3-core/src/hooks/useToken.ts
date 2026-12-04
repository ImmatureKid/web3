import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  useAccount,
  usePublicClient,
  useReadContract,
  useWaitForTransactionReceipt,
  useWriteContract,
} from 'wagmi'
import { createPublicClient, webSocket, type Address } from 'viem'
import { watchContractEvent } from 'viem/actions'
import { erc20Abi } from '../config/tokens'
import { getWsRpcUrl } from '../config/wagmi'
import { t } from '../i18n'
import type { TokenConfig, TokenEventItem, TxStage } from '../types/token'

/** 历史事件回溯的区块范围（主网大额代币活跃，范围过大会拉回海量日志） */
const HISTORY_BLOCK_RANGE = 500n

/** 历史事件最多展示条数 */
const HISTORY_LIMIT = 20

/**
 * 把 viem 的原始日志转成本项目的展示模型。
 *
 * 注意：事件参数在 viem 的类型里是可选的（`from?: Address`），
 * 因为 `indexed` 参数在某些情况下可能取不到，
 * 所以这里显式过滤掉不完整的日志，而不是用 `!` 强行断言。
 */
function toEventItem(
  log: {
    transactionHash: `0x${string}`
    blockNumber: bigint
    args: { from?: `0x${string}`; to?: `0x${string}`; value?: bigint }
  },
  timestamp: number,
  origin: TokenEventItem['origin'],
): TokenEventItem | undefined {
  const { from, to, value } = log.args
  if (from === undefined || to === undefined || value === undefined) return undefined
  return {
    hash: log.transactionHash,
    blockNumber: log.blockNumber,
    from,
    to,
    value,
    timestamp,
    origin,
  }
}

/**
 * 读：代币元数据（symbol / decimals）。
 *
 * 这是最典型的「读合约」：走 `eth_call`，只查不改，不消耗 Gas，
 * 不需要钱包签名（只需要一个地址即可）。
 */
export function useTokenMetadata(token: TokenConfig, chainId: number) {
  const symbol = useReadContract({
    address: token.address,
    abi: erc20Abi,
    functionName: 'symbol',
    chainId,
  })

  const decimals = useReadContract({
    address: token.address,
    abi: erc20Abi,
    functionName: 'decimals',
    chainId,
  })

  return {
    /** 链上读到的符号，失败时回落到配置里的兜底值 */
    symbol: (symbol.data as string | undefined) ?? token.symbol,
    /** 链上读到的精度，失败时回落到配置里的兜底值 */
    decimals: (decimals.data as number | undefined) ?? token.decimals,
    isLoading: symbol.isPending || decimals.isPending,
    error: symbol.error ?? decimals.error,
  }
}

/**
 * 读：某地址的代币余额（`balanceOf`）。
 */
export function useTokenBalance(
  token: TokenConfig,
  chainId: number,
  account?: Address,
) {
  const query = useReadContract({
    address: token.address,
    abi: erc20Abi,
    functionName: 'balanceOf',
    args: account ? [account] : undefined,
    chainId,
    query: { enabled: Boolean(account) },
  })

  return {
    balance: query.data as bigint | undefined,
    isLoading: query.isPending,
    error: query.error,
    refetch: query.refetch,
  }
}

/**
 * 读：某地址对某 spender 的授权额度（`allowance`）。
 */
export function useTokenAllowance(
  token: TokenConfig,
  chainId: number,
  owner?: Address,
  spender?: Address,
) {
  const query = useReadContract({
    address: token.address,
    abi: erc20Abi,
    functionName: 'allowance',
    args: owner && spender ? [owner, spender] : undefined,
    chainId,
    query: { enabled: Boolean(owner && spender) },
  })

  return {
    allowance: query.data as bigint | undefined,
    isLoading: query.isPending,
    error: query.error,
    refetch: query.refetch,
  }
}

/**
 * 写：发起合约写操作（approve / transfer）。
 *
 * 三段式流程（这是所有链上写操作的通用骨架）：
 *
 * 1. `writeContractAsync` —— 钱包弹窗，用户签名；返回 txHash
 * 2. `useWaitForTransactionReceipt` —— 用 txHash 轮询回执，等上链确认
 * 3. 拿到回执后按 `status` 判断成功 / revert，并刷新相关读数据
 *
 * 注意：私钥在钱包里，DApp 只能「请求钱包代签」，
 * 所以第 1 步必然要等用户手动确认，无法自动化。
 */
export function useTokenWrite() {
  const {
    writeContractAsync,
    data: hash,
    isPending: isSigning,
    error: writeError,
    reset,
  } = useWriteContract()

  const receipt = useWaitForTransactionReceipt({ hash })

  let stage: TxStage = 'idle'
  if (writeError) stage = 'failed'
  else if (receipt.error) stage = 'failed'
  else if (receipt.isSuccess) stage = 'success'
  else if (hash) stage = 'pending'
  else if (isSigning) stage = 'signing'

  return {
    /** 交易哈希（已广播，等待上链） */
    hash,
    /** 当前阶段 */
    stage,
    /** 等待上链确认中 */
    isConfirming: receipt.isLoading,
    /** 错误信息（钱包拒签 / RPC 失败 / revert 都会落到这里） */
    error: writeError ?? receipt.error,
    /** 上链成功 */
    isSuccess: receipt.isSuccess,
    /** 回执（成功后可拿到 gasUsed / blockNumber） */
    receipt: receipt.data,
    /** 发起写操作 */
    writeContractAsync,
    /** 重置状态（清空 hash，便于发起下一笔） */
    reset,
  }
}

/**
 * 事件：监听代币合约的 `Transfer` 事件。
 *
 * 两条数据来源：
 *
 * - **实时订阅**：`watchContractEvent` → 底层实现取决于 transport 类型：
 *   - `webSocket` transport → `eth_subscribe`，节点**主动推送**新日志
 *   - `http` transport → **退化为轮询**，反复 `eth_getLogs` 扫新区块
 * - **历史回溯**：`getContractEvents` → 底层是 `eth_getLogs`，一次性拉一段区块范围的历史日志
 *
 * 两者互补：只有订阅会漏掉「页面打开之前」发生的事件。
 */
export function useTokenEvents(token: TokenConfig, chainId: number) {
  const [events, setEvents] = useState<TokenEventItem[]>([])
  const [isLive, setIsLive] = useState(false)
  const [isLoadingHistory, setIsLoadingHistory] = useState(false)
  const [historyError, setHistoryError] = useState<string>('')

  const { chain } = useAccount()
  const httpClient = usePublicClient({ chainId })
  const wsUrl = getWsRpcUrl(chainId)

  /**
   * 监听用的 client：
   * - 配了 `VITE_WS_RPC_*` → 用 WebSocket transport（真推送）
   * - 没配 → 用 wagmi 的 publicClient（http transport，轮询）
   */
  const client = useMemo(() => {
    if (!wsUrl || !chain) return httpClient
    try {
      return createPublicClient({ chain, transport: webSocket(wsUrl) })
    } catch {
      return httpClient
    }
  }, [wsUrl, chain, httpClient])

  /** 是否为推送式订阅（而非轮询） */
  const isPush = Boolean(wsUrl && chain)

  /** 实时订阅：新事件插到列表最前面 */
  useEffect(() => {
    if (!client) return
    const unwatch = watchContractEvent(client, {
      address: token.address,
      abi: erc20Abi,
      eventName: 'Transfer',
      onLogs: (logs) => {
        setIsLive(true)
        const items = logs
          .map((log) => toEventItem(log, Date.now(), 'live'))
          .filter((item): item is TokenEventItem => item !== undefined)
        if (items.length === 0) return
        setEvents((prev) => [...items, ...prev].slice(0, 50))
      },
      onError: () => {
        setIsLive(false)
      },
    })
    return () => {
      unwatch()
    }
  }, [client, token.address])

  /** 历史回溯：拉最近一段区块的 Transfer 日志 */
  const loadHistory = useCallback(async () => {
    if (!client) return
    setIsLoadingHistory(true)
    setHistoryError('')
    try {
      const toBlock = await client.getBlockNumber()
      const fromBlock =
        toBlock > HISTORY_BLOCK_RANGE ? toBlock - HISTORY_BLOCK_RANGE : 0n

      const logs = await client.getContractEvents({
        address: token.address,
        abi: erc20Abi,
        eventName: 'Transfer',
        fromBlock,
        toBlock,
      })

      const recent = logs.slice(-HISTORY_LIMIT).reverse()

      // 逐条查区块时间戳太费 RPC 请求，这里对去重后的区块号批量取一次
      const blockNumbers = [...new Set(recent.map((l) => l.blockNumber))]
      const blockTime = new Map<bigint, number>()
      await Promise.all(
        blockNumbers.map(async (bn) => {
          try {
            const block = await client.getBlock({ blockNumber: bn })
            blockTime.set(bn, Number(block.timestamp) * 1000)
          } catch {
            // 单个区块取不到就跳过，不影响整体
          }
        }),
      )

      const fallback = await client
        .getBlock({ blockNumber: toBlock })
        .then((b) => Number(b.timestamp) * 1000)
        .catch(() => Date.now())

      const items = recent
        .map((log) => toEventItem(log, blockTime.get(log.blockNumber) ?? fallback, 'history'))
        .filter((item): item is TokenEventItem => item !== undefined)

      setEvents((prev) => {
        // 实时事件已在列表里的，按交易哈希去重
        const seen = new Set(prev.map((e) => `${e.hash}-${e.blockNumber}`))
        const merged = [...items.filter((i) => !seen.has(`${i.hash}-${i.blockNumber}`)), ...prev]
        return merged.slice(0, 50)
      })
    } catch (err) {
      setHistoryError(err instanceof Error ? err.message : t('error.historyFetchFailed'))
    } finally {
      setIsLoadingHistory(false)
    }
  }, [client, token.address])

  return {
    events,
    /** 监听是否已建立 */
    isLive,
    /** 推送式订阅（eth_subscribe）还是轮询（http transport 退化） */
    isPush,
    /** 拉历史中 */
    isLoadingHistory,
    /** 历史拉取错误 */
    historyError,
    loadHistory,
  }
}