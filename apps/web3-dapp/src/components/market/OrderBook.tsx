import { useOrderBook } from '@web3/core/hooks/useMarketData'
import { useI18n } from '@web3/core/i18n'
import { formatFixed, formatPrice } from '@web3/core/lib/format'
import { Panel, Skeleton, Tnum } from '@web3/ui'

/** 盘口深度（买盘 / 卖盘） */
export default function OrderBook({ symbol }: { symbol: string }) {
  const { t } = useI18n()
  const { data, isLoading } = useOrderBook(symbol)
  const book = data?.data

  const maxTotal = Math.max(
    ...(book?.asks.map((l) => l.total) ?? [0]),
    ...(book?.bids.map((l) => l.total) ?? [0]),
    1,
  )

  /**
   * 最优卖价 / 买价。
   * 深度接口约定 asks 升序、bids 降序（即首档为最优），
   * 这里取 min/max 以兼容两种排序，避免中间价算错。
   */
  const bestAsk = book?.asks.length ? Math.min(...book.asks.map((l) => l.price)) : 0
  const bestBid = book?.bids.length ? Math.max(...book.bids.map((l) => l.price)) : 0
  const midPrice = (bestAsk + bestBid) / 2

  /** 卖盘在视觉上展示为降序（卖压在上方） */
  const asksDesc = book ? [...book.asks].sort((a, b) => b.price - a.price) : []

  return (
    <Panel as="section" className="flex h-full flex-col">
      <Panel.Header as="header">
        <span>{t('market.orderBook')}</span>
        <span className="text-[11px] font-normal text-app-muted">
          {data?.source === 'mock' ? t('market.mockData') : t('market.live')}
        </span>
      </Panel.Header>

      <div className="grid grid-cols-3 px-3 py-1.5 text-[11px] text-app-muted">
        <span>{t('market.price')}</span>
        <span className="text-right">{t('market.amount')}</span>
        <span className="text-right">{t('market.total')}</span>
      </div>

      <div className="flex-1 overflow-hidden">
        {isLoading || !book ? (
          <div className="space-y-1 px-3">
            {Array.from({ length: 10 }).map((_, i) => (
              <Skeleton className="h-4 w-full rounded" key={i} />
            ))}
          </div>
        ) : (
          <>
            {/* 卖盘：视觉上从高到低 */}
            <div>
              {asksDesc.map((level, i) => (
                <Row key={`ask-${i}`} price={level.price} amount={level.amount} total={level.total} max={maxTotal} side="ask" />
              ))}
            </div>

            {/* 中间价 */}
            <div className="my-1 flex items-center justify-between border-y border-app-border bg-app-panel-2 px-3 py-1.5">
              <span className="text-[11px] text-app-muted">{t('market.midPrice')}</span>
              <Tnum className="text-sm font-semibold text-app-text">
                {formatPrice(midPrice)}
              </Tnum>
            </div>

            {/* 买盘：从高到低 */}
            <div>
              {book.bids.map((level, i) => (
                <Row key={`bid-${i}`} price={level.price} amount={level.amount} total={level.total} max={maxTotal} side="bid" />
              ))}
            </div>
          </>
        )}
      </div>
    </Panel>
  )
}

function Row({
  price,
  amount,
  total,
  max,
  side,
}: {
  price: number
  amount: number
  total: number
  max: number
  side: 'ask' | 'bid'
}) {
  const ratio = Math.min(total / max, 1) * 100
  const color = side === 'ask' ? 'text-app-down' : 'text-app-up'
  const barColor = side === 'ask' ? 'rgba(239, 83, 80, 0.12)' : 'rgba(38, 166, 154, 0.12)'

  return (
    <div className="relative grid grid-cols-3 px-3 py-[3px] text-[11px] hover:bg-app-panel-2">
      <div
        className="pointer-events-none absolute inset-y-0 right-0"
        style={{ width: `${ratio}%`, backgroundColor: barColor }}
        aria-hidden
      />
      <Tnum className={`relative ${color}`}>{formatPrice(price)}</Tnum>
      <Tnum className="relative text-right text-app-text">{formatFixed(amount, 4)}</Tnum>
      <Tnum className="relative text-right text-app-muted">{formatFixed(total, 3)}</Tnum>
    </div>
  )
}