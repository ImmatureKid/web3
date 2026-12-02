import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { DEFAULT_SYMBOL, DEFAULT_TIMEFRAME } from '../config/constants'
import type { Timeframe } from '../types/market'

interface MarketState {
  symbol: string
  timeframe: Timeframe
  setSymbol: (symbol: string) => void
  setTimeframe: (timeframe: Timeframe) => void
}

/**
 * 行情全局状态（zustand + persist）。
 * 刷新页面后保留上次选择的交易对与周期。
 */
export const useMarketStore = create<MarketState>()(
  persist(
    (set) => ({
      symbol: DEFAULT_SYMBOL,
      timeframe: DEFAULT_TIMEFRAME,
      setSymbol: (symbol) => set({ symbol }),
      setTimeframe: (timeframe) => set({ timeframe }),
    }),
    {
      name: 'web3-market-store',
      partialize: (state) => ({ symbol: state.symbol, timeframe: state.timeframe }),
    },
  ),
)