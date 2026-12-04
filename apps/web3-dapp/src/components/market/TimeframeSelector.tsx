import { TIMEFRAMES } from '@web3/core/config/constants'
import { useI18n } from '@web3/core/i18n'
import { useMarketStore } from '@web3/core/store/marketStore'

/** K 线周期切换 */
export default function TimeframeSelector() {
  const { t } = useI18n()
  const timeframe = useMarketStore((s) => s.timeframe)
  const setTimeframe = useMarketStore((s) => s.setTimeframe)

  return (
    <div className="flex items-center gap-1" role="tablist" aria-label={t('market.timeframeAria')}>
      {TIMEFRAMES.map((tf) => (
        <button
          key={tf.value}
          type="button"
          role="tab"
          aria-selected={timeframe === tf.value}
          onClick={() => setTimeframe(tf.value)}
          className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
            timeframe === tf.value
              ? 'bg-app-accent text-app-bg font-semibold'
              : 'text-app-muted hover:bg-app-panel-2 hover:text-app-text'
          }`}
        >
          {t(tf.labelKey)}
        </button>
      ))}
    </div>
  )
}