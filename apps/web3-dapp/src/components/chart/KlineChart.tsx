import { useEffect, useRef } from 'react'
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineStyle,
  createChart,
  type IChartApi,
  type ISeriesApi,
  type UTCTimestamp,
} from 'lightweight-charts'
import type { Kline } from '@web3/core/types/market'
import { CHART_HEIGHT } from '@web3/core/config/constants'
import { useI18n } from '@web3/core/i18n'

const UP_COLOR = '#26a69a'
const DOWN_COLOR = '#ef5350'
const VOLUME_UP = 'rgba(38, 166, 154, 0.5)'
const VOLUME_DOWN = 'rgba(239, 83, 80, 0.5)'

interface KlineChartProps {
  candles: Kline[]
  /** 实时推送的最新 K 线（会覆盖/追加到最后一根） */
  liveCandle?: Kline | null
  /**
   * 容器高度（px）。
   * 注意：仅用于设置外层容器高度，真正驱动图表自适应的是 lightweight-charts 的
   * `autoSize`（内部 ResizeObserver）。因此修改该值不会重建图表实例，
   * 已写入的数据不会丢失。
   */
  height?: number
}

/**
 * K 线主图（蜡烛图 + 成交量副图）。
 * 使用 lightweight-charts v5 API：chart.addSeries(CandlestickSeries, options)
 */
export default function KlineChart({ candles, liveCandle, height = CHART_HEIGHT }: KlineChartProps) {
  const { t } = useI18n()
  const containerRef = useRef<HTMLDivElement | null>(null)
  const chartRef = useRef<IChartApi | null>(null)
  const candleSeriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null)
  const volumeSeriesRef = useRef<ISeriesApi<'Histogram'> | null>(null)

  // 初始化图表（只执行一次）
  // 依赖数组固定为空：图表实例的生命周期与数据、高度完全解耦。
  // 若把 height 放进依赖，height 变化会导致「重建空图 + 写数据的 effect 被跳过」，
  // 表现为图表空白。容器尺寸变化交给 autoSize（ResizeObserver）自动处理。
  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const chart = createChart(container, {
      height: container.clientHeight || CHART_HEIGHT,
      layout: {
        background: { type: ColorType.Solid, color: '#131722' },
        textColor: '#848e9c',
        fontSize: 11,
        attributionLogo: false,
      },
      grid: {
        vertLines: { color: 'rgba(42, 46, 57, 0.6)' },
        horzLines: { color: 'rgba(42, 46, 57, 0.6)' },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {
          color: '#5a6472',
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: '#2a2e39',
        },
        horzLine: {
          color: '#5a6472',
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: '#2a2e39',
        },
      },
      rightPriceScale: {
        borderColor: '#2a2e39',
        scaleMargins: { top: 0.08, bottom: 0.26 },
      },
      timeScale: {
        borderColor: '#2a2e39',
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 4,
        barSpacing: 8,
      },
      handleScroll: { mouseWheel: true, pressedMouseMove: true },
      handleScale: { mouseWheel: true, pinch: true },
      autoSize: true,
    })

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: UP_COLOR,
      downColor: DOWN_COLOR,
      borderUpColor: UP_COLOR,
      borderDownColor: DOWN_COLOR,
      wickUpColor: UP_COLOR,
      wickDownColor: DOWN_COLOR,
      priceLineVisible: true,
      lastValueVisible: true,
    })

    const volumeSeries = chart.addSeries(HistogramSeries, {
      priceFormat: { type: 'volume' },
      priceScaleId: 'volume',
      lastValueVisible: false,
      priceLineVisible: false,
    })
    chart.priceScale('volume').applyOptions({
      scaleMargins: { top: 0.8, bottom: 0 },
      borderVisible: false,
    })

    chartRef.current = chart
    candleSeriesRef.current = candleSeries
    volumeSeriesRef.current = volumeSeries

    return () => {
      chart.remove()
      chartRef.current = null
      candleSeriesRef.current = null
      volumeSeriesRef.current = null
    }
  }, [])

  // 历史数据 -> setData
  useEffect(() => {
    const candleSeries = candleSeriesRef.current
    const volumeSeries = volumeSeriesRef.current
    if (!candleSeries || !volumeSeries || candles.length === 0) return

    const sorted = [...candles].sort((a, b) => a.time - b.time)

    candleSeries.setData(
      sorted.map((k) => ({
        time: k.time as UTCTimestamp,
        open: k.open,
        high: k.high,
        low: k.low,
        close: k.close,
      })),
    )

    volumeSeries.setData(
      sorted.map((k) => ({
        time: k.time as UTCTimestamp,
        value: k.volume,
        color: k.close >= k.open ? VOLUME_UP : VOLUME_DOWN,
      })),
    )

    chartRef.current?.timeScale().fitContent()
  }, [candles])

  // 实时 K 线 -> update
  useEffect(() => {
    const candleSeries = candleSeriesRef.current
    const volumeSeries = volumeSeriesRef.current
    if (!candleSeries || !volumeSeries || !liveCandle) return

    const time = liveCandle.time as UTCTimestamp

    candleSeries.update({
      time,
      open: liveCandle.open,
      high: liveCandle.high,
      low: liveCandle.low,
      close: liveCandle.close,
    })

    volumeSeries.update({
      time,
      value: liveCandle.volume,
      color: liveCandle.close >= liveCandle.open ? VOLUME_UP : VOLUME_DOWN,
    })
  }, [liveCandle])

  return (
    <div
      ref={containerRef}
      className="w-full"
      style={{ height: `${height}px` }}
      aria-label={t('market.chartAria')}
    />
  )
}