import { useEffect, useMemo, useState } from 'react'
import { useEstimateGas } from 'wagmi'
import { encodeFunctionData, isAddress, maxUint256, type Address } from 'viem'
import { erc20Abi } from '@web3/core/config/tokens'
import { useTokenAllowance, useTokenMetadata, useTokenWrite } from '@web3/core/hooks/useToken'
import { useI18n } from '@web3/core/i18n'
import { formatTokenAmount, parseTokenAmount } from '@web3/core/lib/format'
import type { TokenConfig } from '@web3/core/types/token'
import TxStatus from './TxStatus'
import { Button, Field, Label, Panel, Tnum } from '@web3/ui'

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
  const { t } = useI18n()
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
    <Panel as="section" className="p-4">
      <Panel.Header as="header" className="-mx-4 -mt-4 mb-4 px-4">
        <span>{t('token.approveTitle')}</span>
        <span className="text-[11px] font-normal text-app-muted">{t('token.writeContract')}</span>
      </Panel.Header>

      <Label htmlFor="spender">
        {t('token.spender')}
      </Label>
      <Field numeric id="spender"
        placeholder={t('token.spenderPlaceholder')}
        value={spenderInput}
        onChange={(e) => setSpenderInput(e.target.value)} />
      {spenderInput && !spenderValid && (
        <p className="mt-1 text-[11px] text-app-down">{t('token.invalidAddress')}</p>
      )}

      <div className="mt-3 flex items-center justify-between">
        <Label className="!mb-0" htmlFor="approve-amount">
          {t('token.approveAmount', { symbol: meta.symbol })}
        </Label>
        <Button
          type="button"
          variant={unlimited ? 'primary' : 'default'}
          className="!py-0.5 !text-[11px]"
          onClick={() => setUnlimited((v) => !v)}
        >
          {unlimited ? t('token.unlimitedOn') : t('token.unlimited')}
        </Button>
      </div>
      <Field numeric className="mt-1" id="approve-amount"
        placeholder="1"
        disabled={unlimited}
        value={unlimited ? '' : amountInput}
        onChange={(e) => setAmountInput(e.target.value)} />
      {!unlimited && amountInput && parsedAmount === undefined && (
        <p className="mt-1 text-[11px] text-app-down">
          {t('token.amountInvalid', { decimals })}
        </p>
      )}

      <div className="mt-3 rounded-lg border border-app-border bg-app-panel-2 p-3 text-xs">
        <div className="flex items-center justify-between">
          <span className="text-app-muted">{t('token.currentAllowance')}</span>
          <Tnum>
            {allowance.isLoading
              ? t('common.loading')
              : isUnlimitedAllowance
                ? t('token.infiniteAllowance')
                : formatTokenAmount(allowance.allowance, decimals)}
          </Tnum>
        </div>
        <div className="mt-1.5 flex items-center justify-between">
          <span className="text-app-muted">{t('token.estimateGas')}</span>
          <Tnum>
            {gas.isPending ? t('token.estimating') : (gas.data?.toString() ?? '--')}
          </Tnum>
        </div>
        {gas.error && (
          <p className="mt-1 text-[11px] text-app-down">
            {t('token.gasFailed', { message: gas.error.message })}
          </p>
        )}
      </div>

      <Button variant="primary" className="mt-3 w-full" type="button"
        disabled={!amountValid || write.stage === 'signing' || write.stage === 'pending'}
        onClick={handleApprove}>
        {write.stage === 'signing'
          ? t('token.waitingWallet')
          : write.stage === 'pending'
            ? t('token.waitingChain')
            : unlimited
              ? t('token.approveUnlimitedAction')
              : t('token.approveAction')}
      </Button>

      <TxStatus
        stage={write.stage}
        hash={write.hash}
        error={write.error}
        gasUsed={write.receipt?.gasUsed}
        blockNumber={write.receipt?.blockNumber}
      />
    </Panel>
  )
}