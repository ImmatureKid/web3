import { useMemo } from 'react'
import KlineChart from '@/components/chart/KlineChart'
import MarketStats from '@/components/market/MarketStats'
import OrderBook from '@/components/market/OrderBook'
import RecentTrades from '@/components/market/RecentTrades'
import SymbolPicker from '@/components/market/SymbolPicker'
import TimeframeSelector from '@/components/market/TimeframeSelector'
import { useKlines } from '@web3/core/hooks/useKlines'
import { useLiveKline } from '@web3/core/hooks/useLiveKline'
import { useMarketStore } from '@web3/core/store/marketStore'
import { formatPrice } from '@web3/core/lib/format'
import { baseAsset, quoteAsset, CHART_HEIGHT } from '@web3/core/config/constants'
import { Chip, Panel, Skeleton, Tnum } from '@web3/ui'

/** 行情页：K 线主图 + 盘口 + 成交明细 */
export default function MarketPage() {
  const symbol = useMarketStore((s) => s.symbol)
  const timeframe = useMarketStore((s) => s.timeframe)

  const { data, isFetching, isPlaceholderData } = useKlines(symbol, timeframe)
  const candles = data?.data ?? []

  const seedCandle = candles.length ? candles[candles.length - 1] : undefined
  const { liveCandle, status } = useLiveKline(symbol, timeframe, seedCandle)

  const last = liveCandle ?? seedCandle
  const change = last && seedCandle ? last.close - seedCandle.open : 0
  const changePercent = last && seedCandle?.open ? (change / seedCandle.open) * 100 : 0
  const isUp = change >= 0

  const statusChip = useMemo(() => {
    if (status === 'live') {
      return (
        <Chip tone="live">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-app-up" />
          实时推送
        </Chip>
      )
    }
    if (status === 'mock') {
      return <Chip tone="mock">模拟数据</Chip>
    }
    return <Chip tone="mock">连接中...</Chip>
  }, [status])

  return (
    <div className="flex flex-col gap-4">
      {/* 行情概览 */}
      <MarketStats symbol={symbol} />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        {/* 左侧：K 线 */}
        <div className="flex flex-col gap-4">
          <Panel as="section" className="overflow-hidden">
            <header className="flex flex-wrap items-center gap-3 border-b border-app-border px-4 py-3">
              <SymbolPicker />
              <div className="flex items-baseline gap-3">
                <span className="text-xl font-semibold">
                  {last ? formatPrice(last.close) : '--'}
                </span>
                <Tnum className={`text-sm ${isUp ? 'text-app-up' : 'text-app-down'}`}>
                  {isUp ? '+' : ''}
                  {change.toFixed(2)} ({isUp ? '+' : ''}
                  {changePercent.toFixed(2)}%)
                </Tnum>
              </div>

              <div className="ml-auto flex items-center gap-3">
                <TimeframeSelector />
                {statusChip}
                {isFetching && !isPlaceholderData && (
                  <span className="text-[11px] text-app-muted">刷新中...</span>
                )}
              </div>
            </header>

            {candles.length === 0 ? (
              <Skeleton className="w-full" style={{ height: CHART_HEIGHT }} />
            ) : (
              <KlineChart candles={candles} liveCandle={liveCandle} height={CHART_HEIGHT} />
            )}

            <footer className="flex flex-wrap items-center gap-4 border-t border-app-border px-4 py-2 text-[11px] text-app-muted">
              <span>
                数据源：
                {data?.source === 'live' ? 'Binance 公开行情' : '本地 Mock 兜底'}
                {data?.reason ? `（${data.reason}）` : ''}
              </span>
              <span>
                交易对：{baseAsset(symbol)} / {quoteAsset(symbol)}
              </span>
              <span>周期：{timeframe}</span>
              <span>已加载 {candles.length} 根</span>
            </footer>
          </Panel>

          {/* 成交明细（宽屏下移到图表下方） */}
          <div className="xl:hidden">
            <RecentTrades symbol={symbol} />
          </div>
        </div>

        {/* 右侧：盘口 */}
        <div className="flex flex-col gap-4">
          <OrderBook symbol={symbol} />
          <div className="hidden xl:block">
            <RecentTrades symbol={symbol} />
          </div>
        </div>
      </div>
    </div>
  )
}