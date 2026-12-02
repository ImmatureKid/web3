import { useEffect, useMemo, useState } from 'react'
import { useEstimateGas } from 'wagmi'
import { encodeFunctionData, isAddress, maxUint256, type Address } from 'viem'
import { erc20Abi } from '@web3/core/config/tokens'
import { useTokenAllowance, useTokenMetadata, useTokenWrite } from '@web3/core/hooks/useToken'
import { formatTokenAmount, parseTokenAmount } from '@web3/core/lib/format'
import type { TokenConfig } from '@web3/core/types/token'
import TxStatus from './TxStatus'

/**
 * 授权额度卡片（ERC-20 `approve`）。
 *
 * 为什么要 approve：代币合约的 `transferFrom` 要求调用方（spender）
 * 事先拿到 owner 的额度授权，否则只能转走自己的币。
 * 「无限授权」= 把额度设成 uint256 的最大值。
 */
export default function TokenApproveCard({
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

  const [spenderInput, setSpenderInput] = useState('')
  const [amountInput, setAmountInput] = useState('1')
  const [unlimited, setUnlimited] = useState(false)

  // spender 默认填自己的地址，方便先跑通流程
  useEffect(() => {
    if (!spenderInput && account) setSpenderInput(account)
  }, [account, spenderInput])

  const spenderValid = isAddress(spenderInput)
  const parsedAmount = useMemo(
    () => (unlimited ? undefined : parseTokenAmount(amountInput, decimals)),
    [amountInput, decimals, unlimited],
  )
  const amount = unlimited ? maxUint256 : parsedAmount
  const amountValid = unlimited ? spenderValid : spenderValid && parsedAmount !== undefined

  const allowance = useTokenAllowance(token, chainId, account, spenderValid ? spenderInput : undefined)
  const write = useTokenWrite()

  /** 预估 Gas：把 approve 的 calldata 交给节点做 eth_estimateGas */
  const calldata = useMemo(() => {
    if (!spenderValid || amount === undefined) return undefined
    return encodeFunctionData({
      abi: erc20Abi,
      functionName: 'approve',
      args: [spenderInput as Address, amount],
    })
  }, [spenderInput, amount, spenderValid])

  const gas = useEstimateGas({
    account,
    to: token.address,
    data: calldata,
    chainId,
    query: { enabled: Boolean(calldata && account) },
  })

  /** 授权成功后刷新额度 */
  useEffect(() => {
    if (write.isSuccess) allowance.refetch()
  }, [write.isSuccess, allowance])

  const handleApprove = async () => {
    if (!amountValid || amount === undefined) return
    try {
      await write.writeContractAsync({
        address: token.address,
        abi: erc20Abi,
        functionName: 'approve',
        args: [spenderInput as Address, amount],
        chainId,
      })
    } catch {
      // 错误已被 useTokenWrite 捕获并展示，这里只需要吞掉 rejection
    }
  }

  const isUnlimitedAllowance =
    allowance.allowance !== undefined && allowance.allowance === maxUint256

  return (
    <section className="panel p-4">
      <header className="panel-header -mx-4 -mt-4 mb-4 px-4">
        <span>授权额度（approve）</span>
        <span className="text-[11px] font-normal text-app-muted">写合约 · 需钱包签名</span>
      </header>

      <label className="label" htmlFor="spender">
        被授权方（spender）
      </label>
      <input
        id="spender"
        className="field tnum"
        placeholder="0x...  被授权合约的地址"
        value={spenderInput}
        onChange={(e) => setSpenderInput(e.target.value)}
      />
      {spenderInput && !spenderValid && (
        <p className="mt-1 text-[11px] text-app-down">地址格式非法</p>
      )}

      <div className="mt-3 flex items-center justify-between">
        <label className="label !mb-0" htmlFor="approve-amount">
          授权数量（{meta.symbol}）
        </label>
        <button
          type="button"
          className={`btn !py-0.5 !text-[11px] ${unlimited ? 'btn-primary' : ''}`}
          onClick={() => setUnlimited((v) => !v)}
        >
          {unlimited ? '无限授权中' : '无限授权'}
        </button>
      </div>
      <input
        id="approve-amount"
        className="field tnum mt-1"
        placeholder="1"
        disabled={unlimited}
        value={unlimited ? '' : amountInput}
        onChange={(e) => setAmountInput(e.target.value)}
      />
      {!unlimited && amountInput && parsedAmount === undefined && (
        <p className="mt-1 text-[11px] text-app-down">
          数量非法或超出精度（该代币最多 {decimals} 位小数）
        </p>
      )}

      <div className="mt-3 rounded-lg border border-app-border bg-app-panel-2 p-3 text-xs">
        <div className="flex items-center justify-between">
          <span className="text-app-muted">当前额度</span>
          <span className="tnum">
            {allowance.isLoading
              ? '加载中...'
              : isUnlimitedAllowance
                ? '∞ 无限授权'
                : formatTokenAmount(allowance.allowance, decimals)}
          </span>
        </div>
        <div className="mt-1.5 flex items-center justify-between">
          <span className="text-app-muted">预估 Gas</span>
          <span className="tnum">
            {gas.isPending ? '估算中...' : (gas.data?.toString() ?? '--')}
          </span>
        </div>
        {gas.error && (
          <p className="mt-1 text-[11px] text-app-down">Gas 预估失败：{gas.error.message}</p>
        )}
      </div>

      <button
        type="button"
        className="btn btn-primary mt-3 w-full"
        disabled={!amountValid || write.stage === 'signing' || write.stage === 'pending'}
        onClick={handleApprove}
      >
        {write.stage === 'signing'
          ? '等待钱包确认...'
          : write.stage === 'pending'
            ? '等待上链确认...'
            : unlimited
              ? '发起无限授权'
              : '发起授权'}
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