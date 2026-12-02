import { TIMEFRAMES } from '@web3/core/config/constants'
import { useMarketStore } from '@web3/core/store/marketStore'

/** K 线周期切换 */
export default function TimeframeSelector() {
  const timeframe = useMarketStore((s) => s.timeframe)
  const setTimeframe = useMarketStore((s) => s.setTimeframe)

  return (
    <div className="flex items-center gap-1" role="tablist" aria-label="K 线周期">
      {TIMEFRAMES.map((t) => (
        <button
          key={t.value}
          type="button"
          role="tab"
          aria-selected={timeframe === t.value}
          onClick={() => setTimeframe(t.value)}
          className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
            timeframe === t.value
              ? 'bg-app-accent text-app-bg font-semibold'
              : 'text-app-muted hover:bg-app-panel-2 hover:text-app-text'
          }`}
        >
          {t.label}
        </button>
      ))}
    </div>
  )
}