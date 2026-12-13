'use client'

import { useEffect, useMemo, useRef } from 'react'
import useSWR from 'swr'
import {
  CandlestickSeries,
  ColorType,
  HistogramSeries,
  createChart,
  type IChartApi,
  type ISeriesApi,
  type UTCTimestamp,
} from 'lightweight-charts'
import { AlertTriangle, Loader, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { AnalysisTimeframe, ChartMarketData } from '@/lib/technical-analysis'

const timeframes: { value: AnalysisTimeframe; label: string }[] = [
  { value: '5m', label: '5m' },
  { value: '15m', label: '15m' },
  { value: '1h', label: '1h' },
  { value: '4h', label: '4h' },
  { value: '1d', label: 'Daily' },
]

const symbols = [
  { value: 'BTC', label: 'Bitcoin · BTC' },
  { value: 'ETH', label: 'Ether · ETH' },
  { value: 'GOLD', label: 'Gold · GC=F' },
]

async function loadChart(url: string): Promise<ChartMarketData> {
  const response = await fetch(url)
  const result = await response.json()
  if (!response.ok) throw new Error(result.error ?? 'Unable to load chart data.')
  return result as ChartMarketData
}

export function TechnicalCandlestickChart({
  symbol,
  timeframe,
  onSymbolChange,
  onTimeframeChange,
}: {
  symbol: string
  timeframe: AnalysisTimeframe
  onSymbolChange: (symbol: string) => void
  onTimeframeChange: (timeframe: AnalysisTimeframe) => void
}) {
  const chartContainer = useRef<HTMLDivElement>(null)
  const chartApi = useRef<IChartApi | null>(null)
  const candleSeries = useRef<ISeriesApi<'Candlestick'> | null>(null)
  const volumeSeries = useRef<ISeriesApi<'Histogram'> | null>(null)
  const chartUrl = `/api/trader/technical-analysis?symbol=${encodeURIComponent(symbol)}&timeframe=${timeframe}`
  const { data, error, isLoading, isValidating, mutate } = useSWR<ChartMarketData>(chartUrl, loadChart, {
    refreshInterval: timeframe === '5m' || timeframe === '15m' ? 60_000 : 120_000,
    revalidateOnFocus: true,
  })

  const formattedPrice = useMemo(() => new Intl.NumberFormat('en-US', {
    style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2,
  }), [])

  useEffect(() => {
    if (!chartContainer.current) return
    const chart = createChart(chartContainer.current, {
      autoSize: true,
      height: 390,
      layout: {
        background: { type: ColorType.Solid, color: '#0b0d10' },
        textColor: '#b7bdc7',
        fontFamily: 'Inter, system-ui, sans-serif',
        attributionLogo: false,
      },
      grid: {
        vertLines: { color: 'rgba(255,255,255,0.055)' },
        horzLines: { color: 'rgba(255,255,255,0.055)' },
      },
      rightPriceScale: { borderColor: 'rgba(255,255,255,0.12)' },
      timeScale: { borderColor: 'rgba(255,255,255,0.12)', timeVisible: true, secondsVisible: false },
      crosshair: { vertLine: { color: 'rgba(98,169,232,0.45)' }, horzLine: { color: 'rgba(98,169,232,0.45)' } },
    })
    candleSeries.current = chart.addSeries(CandlestickSeries, {
      upColor: '#26c99a',
      downColor: '#ef596a',
      borderUpColor: '#26c99a',
      borderDownColor: '#ef596a',
      wickUpColor: '#26c99a',
      wickDownColor: '#ef596a',
      priceLineVisible: true,
      lastValueVisible: true,
    })
    volumeSeries.current = chart.addSeries(HistogramSeries, {
      priceFormat: { type: 'volume' },
      priceScaleId: '',
      lastValueVisible: false,
      priceLineVisible: false,
    })
    chart.priceScale('').applyOptions({ scaleMargins: { top: 0.78, bottom: 0 } })
    chartApi.current = chart
    const observer = new ResizeObserver(() => chart.timeScale().fitContent())
    observer.observe(chartContainer.current)
    return () => {
      observer.disconnect()
      chartApi.current = null
      candleSeries.current = null
      volumeSeries.current = null
      chart.remove()
    }
  }, [])

  useEffect(() => {
    if (!data || !chartApi.current || !candleSeries.current || !volumeSeries.current) return
    candleSeries.current.setData(data.candles.map(candle => ({
      time: candle.time as UTCTimestamp,
      open: candle.open,
      high: candle.high,
      low: candle.low,
      close: candle.close,
    })))
    volumeSeries.current.setData(data.candles.map(candle => ({
      time: candle.time as UTCTimestamp,
      value: candle.volume,
      color: candle.close >= candle.open ? 'rgba(38,201,154,0.48)' : 'rgba(239,89,106,0.48)',
    })))
    chartApi.current.timeScale().fitContent()
  }, [data])

  const latest = data?.candles[data.candles.length - 1]
  const first = data?.candles[0]
  const change = latest && first ? ((latest.close - first.open) / first.open) * 100 : 0

  return (
    <section aria-label="Interactive market candlestick chart" className="overflow-hidden rounded-2xl border border-border bg-card">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
        <div className="flex flex-wrap items-center gap-3">
          <label className="sr-only" htmlFor="market-chart-symbol">Market symbol</label>
          <select
            id="market-chart-symbol"
            value={symbol}
            onChange={event => onSymbolChange(event.target.value)}
            className="max-w-44 rounded-lg border border-border bg-background px-3 py-2 text-sm font-semibold text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {symbols.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
          {data && <span className={`font-mono text-sm font-semibold ${change >= 0 ? 'text-primary' : 'text-destructive'}`}>{change >= 0 ? '+' : ''}{change.toFixed(2)}%</span>}
          {isValidating && <span className="flex items-center gap-1.5 text-xs text-muted-foreground"><Loader className="size-3 animate-spin" aria-hidden="true" />Updating</span>}
        </div>
        <Button variant="outline" size="sm" onClick={() => void mutate()} disabled={isValidating}>
          <RefreshCw data-icon="inline-start" />Refresh chart
        </Button>
      </header>
      <nav aria-label="Chart timeframe" className="flex gap-1 overflow-x-auto border-b border-border px-3 py-2">
        {timeframes.map(item => (
          <button
            key={item.value}
            type="button"
            aria-pressed={timeframe === item.value}
            onClick={() => onTimeframeChange(item.value)}
            className={`shrink-0 rounded-md px-3 py-1.5 text-sm font-semibold transition-colors ${timeframe === item.value ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground'}`}
          >
            {item.label}
          </button>
        ))}
      </nav>
      <div className="relative">
        <div ref={chartContainer} className="h-[320px] w-full sm:h-[390px]" />
        {isLoading && <div role="status" className="absolute inset-0 flex items-center justify-center gap-2 bg-background/75 text-sm text-muted-foreground"><Loader className="size-4 animate-spin text-primary" />Loading candles</div>}
        {error && <div role="alert" className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-background/90 px-5 text-center"><AlertTriangle className="size-5 text-destructive" /><p className="text-sm text-muted-foreground">{error instanceof Error ? error.message : 'Unable to load chart data.'}</p><Button variant="outline" size="sm" onClick={() => void mutate()}>Try again</Button></div>}
      </div>
      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-2.5 text-xs text-muted-foreground sm:px-5">
        <span>{data?.name ?? symbols.find(item => item.value === symbol)?.label} · {timeframes.find(item => item.value === timeframe)?.label} candles · Yahoo Finance</span>
        <span>Volume · green up / red down</span>
        {latest && <span className="font-mono text-foreground">Last close {formattedPrice.format(latest.close)}</span>}
      </footer>
    </section>
  )
}
