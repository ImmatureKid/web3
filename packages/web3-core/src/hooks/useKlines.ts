import { useQuery } from '@tanstack/react-query'
import { fetchKlines } from '../api/market'
import { t } from '../i18n'
import { generateKlines } from '../lib/mock'
import type { Timeframe } from '../types/market'

/**
 * 历史 K 线（React Query 缓存，切换交易对/周期复用）。
 *
 * 使用 placeholderData 先用本地模拟数据占位渲染，避免公网行情不可达时首屏长时间空白；
 * 真实数据到达后会自动覆盖占位数据。
 */
export function useKlines(symbol: string, timeframe: Timeframe, limit = 300) {
  return useQuery({
    queryKey: ['klines', symbol, timeframe, limit] as const,
    queryFn: () => fetchKlines(symbol, timeframe, limit),
    placeholderData: () => ({
      data: generateKlines(symbol, timeframe, limit),
      source: 'mock' as const,
      reason: t('market.fetching'),
    }),
    staleTime: 30_000,
    refetchOnWindowFocus: false,
    retry: 1,
  })
}