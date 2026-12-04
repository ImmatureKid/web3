import { useAccount } from 'wagmi'
import { getTokenConfig } from '@web3/core/config/tokens'
import { useI18n } from '@web3/core/i18n'
import TokenApproveCard from '@/components/token/TokenApproveCard'
import TokenBalanceCard from '@/components/token/TokenBalanceCard'
import TokenEventsCard from '@/components/token/TokenEventsCard'
import TokenTransferCard from '@/components/token/TokenTransferCard'
import { Chip, Panel } from '@web3/ui'

/**
 * 代币页：ERC-20 合约的读 / 写 / 事件三条链路。
 *
 * 与行情页的根本区别：
 *
 * - 行情页的数据来自中心化服务器，接口挂了可以降级成本地 Mock
 * - 代币页的数据来自区块链，**读失败就显示失败**，绝不伪造链上数据
 *
 * 降级策略在这里必须「诚实」——伪造的余额会让人误以为链上真的有钱。
 */
export default function TokenPage() {
  const { t } = useI18n()
  const { address, chain, isConnected } = useAccount()
  const chainId = chain?.id
  const token = getTokenConfig(chainId)

  if (!isConnected) {
    return (
      <Panel className="mx-auto max-w-md p-8 text-center">
        <div className="text-3xl">🪙</div>
        <h2 className="mt-3 text-lg font-semibold">{t('wallet.notConnected')}</h2>
        <p className="mt-2 text-sm text-app-muted">
          {t('token.notConnectedHint')}
        </p>
      </Panel>
    )
  }

  if (!chainId || !token) {
    return (
      <Panel className="mx-auto max-w-md p-8 text-center">
        <div className="text-3xl">⚙️</div>
        <h2 className="mt-3 text-lg font-semibold">{t('token.notConfigured')}</h2>
        <p className="mt-2 text-sm text-app-muted">
          {t('token.notConfiguredHint', {
            chain: chain?.name ?? t('common.unknown'),
            chainId: chainId ?? '--',
          })}
        </p>
      </Panel>
    )
  }

  return (
    <div className="space-y-4">
      <Panel className="p-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-sm font-semibold">{t('token.title')}</h2>
          <Chip tone="mock">{chain?.name}</Chip>
          <Chip tone="live">{token.symbol}</Chip>
          <span className="text-[11px] text-app-muted">
            {t('token.chains')}
          </span>
        </div>
        <p className="mt-2 text-[11px] leading-relaxed text-app-muted">
          {t('token.intro')}
        </p>
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <TokenBalanceCard token={token} chainId={chainId} account={address} />
        <TokenApproveCard token={token} chainId={chainId} account={address} />
        <TokenTransferCard token={token} chainId={chainId} account={address} />
        <TokenEventsCard token={token} chainId={chainId} />
      </div>
    </div>
  )
}