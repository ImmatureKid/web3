import { SYMBOLS } from '@web3/core/config/constants'
import { useI18n } from '@web3/core/i18n'
import { useMarketStore } from '@web3/core/store/marketStore'
import { Select } from '@web3/ui'

/** 交易对选择器 */
export default function SymbolPicker() {
  const { t } = useI18n()
  const symbol = useMarketStore((s) => s.symbol)
  const setSymbol = useMarketStore((s) => s.setSymbol)

  return (
    <div className="flex items-center gap-2">
      <label htmlFor="symbol-select" className="text-xs text-app-muted">
        {t('market.symbol')}
      </label>
      <Select className="!w-auto !py-1.5 font-medium" id="symbol-select"
        value={symbol}
        onChange={(e) => setSymbol(e.target.value)}>
        {SYMBOLS.map((s) => (
          <option key={s} value={s}>
            {s}
          </option>
        ))}
      </Select>
    </div>
  )
}