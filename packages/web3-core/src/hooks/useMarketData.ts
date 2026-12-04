import { useQuery } from '@tanstack/react-query'
import { fetchOrderBook, fetchRecentTrades, fetchTicker } from '../api/market'
import { t } from '../i18n'
import { anchorPrice, generateKlines, generateOrderBook, generateTicker, generateTrades } from '../lib/mock'

/** 24 小时行情概览 */
export function useTicker(symbol: string) {
  return useQuery({
    queryKey: ['ticker', symbol] as const,
    queryFn: () => fetchTicker(symbol),
    placeholderData: () => ({
      data: generateTicker(symbol, generateKlines(symbol, '1h', 24)),
      source: 'mock' as const,
      reason: t('market.fetching'),
    }),
    staleTime: 10_000,
    refetchInterval: 15_000,
    refetchOnWindowFocus: false,
  })
}

/** 盘口深度 */
export function useOrderBook(symbol: string) {
  return useQuery({
    queryKey: ['depth', symbol] as const,
    queryFn: () => fetchOrderBook(symbol, 20),
    placeholderData: () => ({
      data: generateOrderBook(symbol, anchorPrice(symbol)),
      source: 'mock' as const,
      reason: t('market.fetching'),
    }),
    staleTime: 3_000,
    refetchInterval: 5_000,
    refetchOnWindowFocus: false,
  })
}

/** 最近成交 */
export function useRecentTrades(symbol: string) {
  return useQuery({
    queryKey: ['trades', symbol] as const,
    queryFn: () => fetchRecentTrades(symbol, 24),
    placeholderData: () => ({
      data: generateTrades(symbol, anchorPrice(symbol), 24),
      source: 'mock' as const,
      reason: t('market.fetching'),
    }),
    staleTime: 2_000,
    refetchInterval: 4_000,
    refetchOnWindowFocus: false,
  })
}