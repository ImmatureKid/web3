import { useTicker } from '@web3/core/hooks/useMarketData'
import { formatCompact, formatPercent, formatPrice } from '@web3/core/lib/format'
import { baseAsset, quoteAsset } from '@web3/core/config/constants'
import { Panel, Skeleton, Tnum } from '@web3/ui'

/** 24 小时行情概览卡片 */
export default function MarketStats({ symbol }: { symbol: string }) {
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
      label: '最新价',
      value: formatPrice(ticker.lastPrice),
      color: up ? 'text-app-up' : 'text-app-down',
    },
    {
      label: '24h 涨跌',
      value: formatPercent(ticker.priceChangePercent),
      color: up ? 'text-app-up' : 'text-app-down',
    },
    { label: '24h 最高', value: formatPrice(ticker.high) },
    { label: '24h 最低', value: formatPrice(ticker.low) },
    { label: `24h 成交量(${baseAsset(symbol)})`, value: formatCompact(ticker.volume) },
    { label: `24h 成交额(${quoteAsset(symbol)})`, value: formatCompact(ticker.quoteVolume) },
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