import { useAccount } from 'wagmi'
import type { Address } from 'viem'
import { useTokenBalance, useTokenMetadata } from '@web3/core/hooks/useToken'
import { useI18n } from '@web3/core/i18n'
import { formatTokenAmount } from '@web3/core/lib/format'
import type { TokenConfig } from '@web3/core/types/token'
import { Button, Panel, Tnum } from '@web3/ui'

/**
 * 代币概览卡片：合约信息 + 链上元数据 + 我的余额。
 *
 * 全部是「读」操作：走 `eth_call`，不消耗 Gas、不需要钱包签名。
 */
export default function TokenBalanceCard({
  token,
  chainId,
  account,
}: {
  token: TokenConfig
  chainId: number
  account?: Address
}) {
  const { t } = useI18n()
  const { chain } = useAccount()
  const explorer = chain?.blockExplorers?.default?.url

  const meta = useTokenMetadata(token, chainId)
  const balance = useTokenBalance(token, chainId, account)

  return (
    <Panel as="section" className="p-4">
      <Panel.Header as="header" className="-mx-4 -mt-4 mb-4 px-4">
        <span>{t('token.overview')}</span>
        <span className="text-[11px] font-normal text-app-muted">{t('token.readContract')}</span>
      </Panel.Header>

      <dl className="space-y-3">
        <div>
          <dt className="text-xs text-app-muted">{t('token.contractAddress')}</dt>
          <dd className="mt-1 flex items-center gap-2">
            <Tnum as="code" className="break-all text-xs text-app-text">{token.address}</Tnum>
            {explorer && (
              <a
                className="shrink-0 text-[11px] text-app-accent underline-offset-2 hover:underline"
                href={`${explorer}/address/${token.address}`}
                target="_blank"
                rel="noreferrer"
              >
                {t('common.explorer')}
              </a>
            )}
          </dd>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <dt className="text-xs text-app-muted">{t('token.onChainSymbol')}</dt>
            <dd className="mt-1 text-sm">
              {meta.isLoading ? '...' : meta.symbol}
              {meta.error && (
                <span className="ml-1 text-[11px] text-app-down">{t('token.readFailed')}</span>
              )}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-app-muted">{t('token.decimals')}</dt>
            <Tnum as="dd" className="mt-1 text-sm">
              {meta.isLoading ? '...' : meta.decimals}
            </Tnum>
          </div>
        </div>

        <div className="rounded-lg border border-app-border bg-app-panel-2 p-3">
          <dt className="text-xs text-app-muted">{t('token.myBalance')}</dt>
          <Tnum as="dd" className="mt-1 text-lg">
            {balance.isLoading ? t('common.loading') : formatTokenAmount(balance.balance, meta.decimals)}
            <span className="ml-1 text-xs text-app-muted">{meta.symbol}</span>
          </Tnum>
          {balance.balance !== undefined && (
            <Tnum as="dd" className="mt-0.5 text-[11px] text-app-muted">
              {t('token.rawValue', { value: balance.balance.toString() })}
            </Tnum>
          )}
          {balance.error && (
            <dd className="mt-1 text-[11px] text-app-down">{balance.error.message}</dd>
          )}
        </div>
      </dl>

      <div className="mt-3 flex items-center justify-between">
        <span className="text-[11px] text-app-muted">
          {t('token.configSource', {
            source:
              token.source === 'env'
                ? t('token.configSourceEnv')
                : t('token.configSourceBuiltin'),
          })}
        </span>
        <Button className="!py-1 !text-xs" type="button"
          disabled={balance.isLoading}
          onClick={() => balance.refetch()}>
          {t('common.refresh')}
        </Button>
      </div>
    </Panel>
  )
}