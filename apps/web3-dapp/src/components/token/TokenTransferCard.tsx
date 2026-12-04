import { useEffect, useMemo, useState } from 'react'
import { useEstimateGas } from 'wagmi'
import { encodeFunctionData, isAddress, type Address } from 'viem'
import { erc20Abi } from '@web3/core/config/tokens'
import { useTokenBalance, useTokenMetadata, useTokenWrite } from '@web3/core/hooks/useToken'
import { useI18n } from '@web3/core/i18n'
import { formatTokenAmount, parseTokenAmount } from '@web3/core/lib/format'
import type { TokenConfig } from '@web3/core/types/token'
import TxStatus from './TxStatus'
import { Button, Field, Label, Panel, Tnum } from '@web3/ui'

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
  const { t } = useI18n()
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
    <Panel as="section" className="p-4">
      <Panel.Header as="header" className="-mx-4 -mt-4 mb-4 px-4">
        <span>{t('token.transferTitle')}</span>
        <span className="text-[11px] font-normal text-app-muted">{t('token.writeContract')}</span>
      </Panel.Header>

      <Label htmlFor="transfer-to">
        {t('token.recipient')}
      </Label>
      <Field numeric id="transfer-to"
        placeholder={t('token.recipientPlaceholder')}
        value={toInput}
        onChange={(e) => setToInput(e.target.value)} />
      {toInput && !toValid && (
        <p className="mt-1 text-[11px] text-app-down">{t('token.invalidAddress')}</p>
      )}

      <Label className="mt-3" htmlFor="transfer-amount">
        {t('token.transferAmount', { symbol: meta.symbol })}
      </Label>
      <Field numeric id="transfer-amount"
        placeholder="1"
        value={amountInput}
        onChange={(e) => setAmountInput(e.target.value)} />
      {amountInput && parsedAmount === undefined && (
        <p className="mt-1 text-[11px] text-app-down">
          {t('token.amountInvalid', { decimals })}
        </p>
      )}
      {insufficient && (
        <p className="mt-1 text-[11px] text-app-down">
          {t('token.insufficient', {
            amount: formatTokenAmount(balance.balance, decimals),
            symbol: meta.symbol,
          })}
        </p>
      )}

      <div className="mt-3 rounded-lg border border-app-border bg-app-panel-2 p-3 text-xs">
        <div className="flex items-center justify-between">
          <span className="text-app-muted">{t('token.availableBalance')}</span>
          <Tnum>
            {balance.isLoading ? t('common.loading') : formatTokenAmount(balance.balance, decimals)}
          </Tnum>
        </div>
        <div className="mt-1.5 flex items-center justify-between">
          <span className="text-app-muted">{t('token.estimateGas')}</span>
          <Tnum>
            {gas.isPending ? t('token.estimating') : (gas.data?.toString() ?? '--')}
          </Tnum>
        </div>
      </div>

      <Button variant="primary" className="mt-3 w-full" type="button"
        disabled={
          !amountValid || insufficient || write.stage === 'signing' || write.stage === 'pending'
        }
        onClick={handleTransfer}>
        {write.stage === 'signing'
          ? t('token.waitingWallet')
          : write.stage === 'pending'
            ? t('token.waitingChain')
            : t('token.transferAction')}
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