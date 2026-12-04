import { useRecentTrades } from '@web3/core/hooks/useMarketData'
import { useI18n } from '@web3/core/i18n'
import { formatFixed, formatPrice, formatTime } from '@web3/core/lib/format'
import { Panel, Skeleton, Tnum } from '@web3/ui'

/** 最近成交明细 */
export default function RecentTrades({ symbol }: { symbol: string }) {
  const { t } = useI18n()
  const { data, isLoading } = useRecentTrades(symbol)
  const trades = data?.data ?? []

  return (
    <Panel as="section" className="flex h-full flex-col">
      <Panel.Header as="header">
        <span>{t('market.recentTrades')}</span>
        <span className="text-[11px] font-normal text-app-muted">
          {data?.source === 'mock' ? t('market.mockData') : t('market.live')}
        </span>
      </Panel.Header>

      <div className="grid grid-cols-3 px-3 py-1.5 text-[11px] text-app-muted">
        <span>{t('market.price')}</span>
        <span className="text-right">{t('market.amount')}</span>
        <span className="text-right">{t('market.time')}</span>
      </div>

      <div className="flex-1 overflow-y-auto">
        {isLoading && trades.length === 0 ? (
          <div className="space-y-1 px-3">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton className="h-4 w-full rounded" key={i} />
            ))}
          </div>
        ) : (
          trades.map((t) => (
            <div
              key={t.id}
              className="grid grid-cols-3 px-3 py-[3px] text-[11px] hover:bg-app-panel-2"
            >
              <Tnum className={t.isBuyerMaker ? 'text-app-down' : 'text-app-up'}>
                {formatPrice(t.price)}
              </Tnum>
              <Tnum className="text-right text-app-text">{formatFixed(t.amount, 4)}</Tnum>
              <Tnum className="text-right text-app-muted">{formatTime(t.time)}</Tnum>
            </div>
          ))
        )}
      </div>
    </Panel>
  )
}