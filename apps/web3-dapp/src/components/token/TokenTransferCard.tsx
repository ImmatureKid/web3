import { useEffect, useMemo, useState } from 'react'
import { useEstimateGas } from 'wagmi'
import { encodeFunctionData, isAddress, type Address } from 'viem'
import { erc20Abi } from '@web3/core/config/tokens'
import { useTokenBalance, useTokenMetadata, useTokenWrite } from '@web3/core/hooks/useToken'
import { formatTokenAmount, parseTokenAmount } from '@web3/core/lib/format'
import type { TokenConfig } from '@web3/core/types/token'
import TxStatus from './TxStatus'

/**
 * 转账卡片（ERC-20 `transfer`）。
 *
 * `transfer` 从自己的地址转出，不需要任何授权额度，
 * 这也是它和 `approve` 的本质区别：
 *
 * - `transfer`  = 花自己的币
 * - `transferFrom` = 花别人的币（需要先 approve）
 */
export default function TokenTransferCard({
  token,
  chainId,
  account,
}: {
  token: TokenConfig
  chainId: number
  account?: Address
}) {
  const meta = useTokenMetadata(token, chainId)
  const decimals = meta.decimals

  const [toInput, setToInput] = useState('')
  const [amountInput, setAmountInput] = useState('1')

  const toValid = isAddress(toInput)
  const parsedAmount = useMemo(
    () => parseTokenAmount(amountInput, decimals),
    [amountInput, decimals],
  )
  const amountValid = toValid && parsedAmount !== undefined && parsedAmount > 0n

  const balance = useTokenBalance(token, chainId, account)
  const write = useTokenWrite()

  const calldata = useMemo(() => {
    if (!toValid || parsedAmount === undefined) return undefined
    return encodeFunctionData({
      abi: erc20Abi,
      functionName: 'transfer',
      args: [toInput as Address, parsedAmount],
    })
  }, [toInput, parsedAmount, toValid])

  const gas = useEstimateGas({
    account,
    to: token.address,
    data: calldata,
    chainId,
    query: { enabled: Boolean(calldata && account) },
  })

  /** 转账成功后刷新余额 */
  useEffect(() => {
    if (write.isSuccess) balance.refetch()
  }, [write.isSuccess, balance])

  /** 余额不足提示 */
  const insufficient =
    parsedAmount !== undefined &&
    balance.balance !== undefined &&
    parsedAmount > balance.balance

  const handleTransfer = async () => {
    if (!amountValid || parsedAmount === undefined) return
    try {
      await write.writeContractAsync({
        address: token.address,
        abi: erc20Abi,
        functionName: 'transfer',
        args: [toInput as Address, parsedAmount],
        chainId,
      })
    } catch {
      // 错误已由 useTokenWrite 捕获
    }
  }

  return (
    <section className="panel p-4">
      <header className="panel-header -mx-4 -mt-4 mb-4 px-4">
        <span>转账（transfer）</span>
        <span className="text-[11px] font-normal text-app-muted">写合约 · 需钱包签名</span>
      </header>

      <label className="label" htmlFor="transfer-to">
        收款地址
      </label>
      <input
        id="transfer-to"
        className="field tnum"
        placeholder="0x...  收款方地址"
        value={toInput}
        onChange={(e) => setToInput(e.target.value)}
      />
      {toInput && !toValid && (
        <p className="mt-1 text-[11px] text-app-down">地址格式非法</p>
      )}

      <label className="label mt-3" htmlFor="transfer-amount">
        转账数量（{meta.symbol}）
      </label>
      <input
        id="transfer-amount"
        className="field tnum"
        placeholder="1"
        value={amountInput}
        onChange={(e) => setAmountInput(e.target.value)}
      />
      {amountInput && parsedAmount === undefined && (
        <p className="mt-1 text-[11px] text-app-down">
          数量非法或超出精度（该代币最多 {decimals} 位小数）
        </p>
      )}
      {insufficient && (
        <p className="mt-1 text-[11px] text-app-down">
          余额不足，当前可用 {formatTokenAmount(balance.balance, decimals)} {meta.symbol}
        </p>
      )}

      <div className="mt-3 rounded-lg border border-app-border bg-app-panel-2 p-3 text-xs">
        <div className="flex items-center justify-between">
          <span className="text-app-muted">可用余额</span>
          <span className="tnum">
            {balance.isLoading ? '加载中...' : formatTokenAmount(balance.balance, decimals)}
          </span>
        </div>
        <div className="mt-1.5 flex items-center justify-between">
          <span className="text-app-muted">预估 Gas</span>
          <span className="tnum">
            {gas.isPending ? '估算中...' : (gas.data?.toString() ?? '--')}
          </span>
        </div>
      </div>

      <button
        type="button"
        className="btn btn-primary mt-3 w-full"
        disabled={
          !amountValid || insufficient || write.stage === 'signing' || write.stage === 'pending'
        }
        onClick={handleTransfer}
      >
        {write.stage === 'signing'
          ? '等待钱包确认...'
          : write.stage === 'pending'
            ? '等待上链确认...'
            : '发起转账'}
      </button>

      <TxStatus
        stage={write.stage}
        hash={write.hash}
        error={write.error}
        gasUsed={write.receipt?.gasUsed}
        blockNumber={write.receipt?.blockNumber}
      />
    </section>
  )
}