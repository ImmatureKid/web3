import { useTicker } from '@web3/core/hooks/useMarketData'
import { useI18n } from '@web3/core/i18n'
import { formatCompact, formatPercent, formatPrice } from '@web3/core/lib/format'
import { baseAsset, quoteAsset } from '@web3/core/config/constants'
import { Panel, Skeleton, Tnum } from '@web3/ui'

/** 24 小时行情概览卡片 */
export default function MarketStats({ symbol }: { symbol: string }) {
  const { t } = useI18n()
  const { data } = useTicker(symbol)
  const ticker = data?.data
  const up = (ticker?.priceChangePercent ?? 0) >= 0

  if (!ticker) {
    return (
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
        {Array.from({ length: 6 }).map((_, i) => (
          <Panel className="p-3" key={i}>
            <Skeleton className="h-3 w-14 rounded" />
            <Skeleton className="mt-2 h-5 w-20 rounded" />
          </Panel>
        ))}
      </div>
    )
  }

  const items = [
    {
      label: t('market.lastPrice'),
      value: formatPrice(ticker.lastPrice),
      color: up ? 'text-app-up' : 'text-app-down',
    },
    {
      label: t('market.change24h'),
      value: formatPercent(ticker.priceChangePercent),
      color: up ? 'text-app-up' : 'text-app-down',
    },
    { label: t('market.high24h'), value: formatPrice(ticker.high) },
    { label: t('market.low24h'), value: formatPrice(ticker.low) },
    { label: t('market.volume24h', { asset: baseAsset(symbol) }), value: formatCompact(ticker.volume) },
    { label: t('market.quoteVolume24h', { asset: quoteAsset(symbol) }), value: formatCompact(ticker.quoteVolume) },
  ]

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
      {items.map((item) => (
        <Panel className="px-3 py-2.5" key={item.label}>
          <div className="truncate text-[11px] text-app-muted">{item.label}</div>
          <Tnum as="div" className={`mt-1 text-sm font-semibold ${item.color ?? 'text-app-text'}`}>
            {item.value}
          </Tnum>
        </Panel>
      ))}
    </div>
  )
}