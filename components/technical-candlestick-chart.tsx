'use client'

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import useSWR from 'swr'
import {
  CandlestickSeries,
  ColorType,
  HistogramSeries,
  LineSeries,
  LineStyle,
  createChart,
  createSeriesMarkers,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type MouseEventParams,
  type SeriesMarker,
  type Time,
  type UTCTimestamp,
} from 'lightweight-charts'
import { AlertTriangle, BarChart3, Loader, RefreshCw, RotateCcw, X } from 'lucide-react'
import { Dialog } from '@base-ui/react/dialog'
import { Button } from '@/components/ui/button'
import { analyzeSmartMoney } from '@/lib/smc-analysis'
import type { AnalysisTimeframe, ChartMarketData, TechnicalTradeSignal } from '@/lib/technical-analysis'

export type ChartIndicatorSettings = {
  volume: boolean
  sma20: boolean
  sma50: boolean
  ema20: boolean
  bollinger: boolean
}

const timeframes: { value: AnalysisTimeframe; label: string }[] = [
  { value: '1m', label: '1m' },
  { value: '3m', label: '3m' },
  { value: '5m', label: '5m' },
  { value: '15m', label: '15m' },
  { value: '30m', label: '30m' },
  { value: '1h', label: '1h' },
  { value: '4h', label: '4h' },
  { value: '1d', label: 'Daily' },
  { value: '1w', label: 'Weekly' },
]

const symbolGroups = [
  {
    label: 'Crypto',
    options: [
      { value: 'BTC', label: 'Bitcoin · BTC' },
      { value: 'ETH', label: 'Ether · ETH' },
      { value: 'SOL', label: 'Solana · SOL' },
      { value: 'BNB', label: 'BNB · BNB' },
      { value: 'XRP', label: 'XRP · XRP' },
      { value: 'DOGE', label: 'Dogecoin · DOGE' },
      { value: 'AVAX', label: 'Avalanche · AVAX' },
      { value: 'LINK', label: 'Chainlink · LINK' },
      { value: 'ADA', label: 'Cardano · ADA' },
      { value: 'DOT', label: 'Polkadot · DOT' },
      { value: 'LTC', label: 'Litecoin · LTC' },
    ],
  },
  {
    label: 'Metals · futures',
    options: [
      { value: 'GOLD', label: 'Gold · XAU futures' },
      { value: 'SILVER', label: 'Silver · XAG futures' },
      { value: 'PLATINUM', label: 'Platinum futures' },
      { value: 'PALLADIUM', label: 'Palladium futures' },
    ],
  },
  {
    label: 'U.S. indices',
    options: [
      { value: 'SPX', label: 'S&P 500' },
      { value: 'NASDAQ', label: 'Nasdaq Composite' },
      { value: 'DOW', label: 'Dow Jones Industrial Average' },
    ],
  },
  {
    label: 'Indian indices',
    options: [
      { value: 'NIFTY50', label: 'NIFTY 50 · NSE' },
      { value: 'BANKNIFTY', label: 'BANK NIFTY · NSE' },
      { value: 'FINNIFTY', label: 'NIFTY Financial Services · NSE' },
      { value: 'SENSEX', label: 'SENSEX · BSE' },
    ],
  },
  {
    label: 'Indian shares · NSE',
    options: [
      { value: 'RELIANCE', label: 'Reliance Industries' },
      { value: 'HDFCBANK', label: 'HDFC Bank' },
      { value: 'ICICIBANK', label: 'ICICI Bank' },
      { value: 'INFY', label: 'Infosys' },
      { value: 'TCS', label: 'TCS' },
      { value: 'BHARTIARTL', label: 'Bharti Airtel' },
      { value: 'SBIN', label: 'State Bank of India' },
      { value: 'LT', label: 'Larsen & Toubro' },
      { value: 'KOTAKBANK', label: 'Kotak Mahindra Bank' },
      { value: 'AXISBANK', label: 'Axis Bank' },
      { value: 'MARUTI', label: 'Maruti Suzuki India' },
      { value: 'TATAMOTORS', label: 'Tata Motors' },
      { value: 'TITAN', label: 'Titan Company' },
      { value: 'ONGC', label: 'Oil and Natural Gas Corporation' },
    ],
  },
  {
    label: 'U.S. shares · NASDAQ',
    options: [
      { value: 'AAPL', label: 'Apple · AAPL' },
      { value: 'MSFT', label: 'Microsoft · MSFT' },
      { value: 'NVDA', label: 'NVIDIA · NVDA' },
      { value: 'AMZN', label: 'Amazon · AMZN' },
      { value: 'GOOGL', label: 'Alphabet · GOOGL' },
      { value: 'META', label: 'Meta Platforms · META' },
      { value: 'TSLA', label: 'Tesla · TSLA' },
      { value: 'AMD', label: 'AMD · AMD' },
    ],
  },
]

function subscribePhoneViewport(onChange: () => void) {
  const query = window.matchMedia('(max-width: 639px)')
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

function getPhoneViewport() {
  return window.matchMedia('(max-width: 639px)').matches
}

async function loadChart(url: string): Promise<ChartMarketData> {
  const response = await fetch(url, { cache: 'no-store' })
  const result: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const message = typeof result === 'object' && result !== null && 'error' in result && typeof result.error === 'string'
      ? result.error
      : 'Unable to load chart data.'
    throw new Error(message)
  }
  if (typeof result !== 'object' || result === null || !('candles' in result) || !Array.isArray(result.candles)) {
    throw new Error('The market data service returned an unreadable chart.')
  }
  return result as ChartMarketData
}

// lightweight-charts only parses hex/rgb/hsl; theme tokens use color-mix(), so rasterize to get concrete RGBA.
function resolveThemeColor(token: string, fallback: string, scope: Element | null = null): string {
  try {
    const probe = document.createElement('span')
    probe.style.color = `var(${token})`
    probe.style.display = 'none'
    ;(scope ?? document.body).appendChild(probe)
    const computed = getComputedStyle(probe).color
    probe.remove()
    const canvas = document.createElement('canvas')
    canvas.width = 1
    canvas.height = 1
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context || !computed) return fallback
    context.clearRect(0, 0, 1, 1)
    context.fillStyle = '#000000'
    context.fillStyle = computed
    context.fillRect(0, 0, 1, 1)
    const [red, green, blue, alpha] = context.getImageData(0, 0, 1, 1).data
    if (alpha === 0) return fallback
    return `rgba(${red}, ${green}, ${blue}, ${(alpha / 255).toFixed(3)})`
  } catch {
    return fallback
  }
}

function resolveChartPalette(scope: Element | null) {
  return {
    bullish: resolveThemeColor('--trader-positive', '#00c896', scope),
    bearish: resolveThemeColor('--trader-negative', '#ff5263', scope),
    neutral: resolveThemeColor('--trader-neutral', '#a0aec0', scope),
    indicator: resolveThemeColor('--brand-primary', '#00d4ff', scope),
  }
}

function withOpacity(color: string, opacity: number) {
  const channels = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/i)
  return channels ? `rgba(${channels[1]}, ${channels[2]}, ${channels[3]}, ${opacity})` : color
}

function exponentialMovingAverage(values: number[], period: number): Array<number | null> {
  const output: Array<number | null> = Array(values.length).fill(null)
  if (values.length < period) return output

  const seed = values.slice(0, period).reduce((sum, value) => sum + value, 0) / period
  output[period - 1] = seed
  const multiplier = 2 / (period + 1)
  for (let index = period; index < values.length; index += 1) {
    output[index] = values[index] * multiplier + (output[index - 1] as number) * (1 - multiplier)
  }
  return output
}

function relativeStrengthIndex(values: number[], period: number): Array<number | null> {
  const output: Array<number | null> = Array(values.length).fill(null)
  for (let index = period; index < values.length; index += 1) {
    let gains = 0
    let losses = 0
    for (let changeIndex = index - period + 1; changeIndex <= index; changeIndex += 1) {
      const change = values[changeIndex] - values[changeIndex - 1]
      if (change > 0) gains += change
      else losses -= change
    }
    const averageGain = gains / period
    const averageLoss = losses / period
    output[index] = averageLoss === 0 ? (averageGain === 0 ? 50 : 100) : 100 - 100 / (1 + averageGain / averageLoss)
  }
  return output
}

function macdIndicators(values: number[]) {
  const fast = exponentialMovingAverage(values, 12)
  const slow = exponentialMovingAverage(values, 26)
  const macd: Array<number | null> = values.map((_, index) =>
    fast[index] === null || slow[index] === null ? null : (fast[index] as number) - (slow[index] as number),
  )
  const availableMacd = macd.filter((value): value is number => value !== null)
  const compactSignal = exponentialMovingAverage(availableMacd, 9)
  const signal: Array<number | null> = Array(values.length).fill(null)
  let compactIndex = 0
  for (let index = 0; index < values.length; index += 1) {
    if (macd[index] !== null) {
      signal[index] = compactSignal[compactIndex]
      compactIndex += 1
    }
  }
  const histogram = macd.map((value, index) => value === null || signal[index] === null ? null : value - (signal[index] as number))
  return { macd, signal, histogram }
}

function QuickReadItem({ label, value, explanation }: { label: string; value: string; explanation: string }) {
  return (
    <div className="rounded-lg border border-border bg-background p-3">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className="mt-1 text-sm font-semibold text-foreground">{value}</p>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{explanation}</p>
    </div>
  )
}

function ChartQuickRead({
  trend,
  momentum,
  rsi,
}: {
  trend: string
  momentum: string
  rsi: number
}) {
  const trendRead = trend === 'Bullish structure'
    ? { value: 'Upward bias', explanation: 'The 20-candle average is above the 50-candle average.' }
    : trend === 'Bearish structure'
      ? { value: 'Downward bias', explanation: 'The 20-candle average is below the 50-candle average.' }
      : trend === 'Neutral structure'
        ? { value: 'Mixed direction', explanation: 'The short- and longer-term averages do not agree.' }
        : { value: 'Building history', explanation: 'More candles are needed to compare the averages.' }
  const momentumRead = momentum === 'Bullish momentum'
    ? { value: 'Positive', explanation: 'MACD is above its signal line, suggesting upward momentum.' }
    : momentum === 'Bearish momentum'
      ? { value: 'Negative', explanation: 'MACD is below its signal line, suggesting downward momentum.' }
      : { value: 'Building history', explanation: 'More candles are needed to calculate momentum.' }
  const rsiRead = rsi >= 70
    ? { value: 'Strong recent buying', explanation: 'RSI is above 70. High readings can persist during a rising market.' }
    : rsi <= 30
      ? { value: 'Strong recent selling', explanation: 'RSI is below 30. Low readings can persist during a falling market.' }
      : { value: 'Within its usual range', explanation: 'RSI is between 30 and 70, with no extreme reading.' }

  return (
    <section aria-labelledby="chart-quick-read-title" className="border-b border-border bg-background/40 px-3 py-4 sm:px-4">
      <div className="mb-3">
        <h3 id="chart-quick-read-title" className="text-sm font-semibold text-foreground">Quick read</h3>
        <p className="text-xs leading-relaxed text-muted-foreground">A plain-language summary of recent candles on the selected timeframe.</p>
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        <QuickReadItem label="Direction" value={trendRead.value} explanation={trendRead.explanation} />
        <QuickReadItem label="Momentum" value={momentumRead.value} explanation={momentumRead.explanation} />
        <QuickReadItem label={`Buying and selling · RSI ${rsi.toFixed(0)}`} value={rsiRead.value} explanation={rsiRead.explanation} />
      </div>
      <details className="mt-3 rounded-lg border border-border bg-card px-3 py-2.5">
        <summary className="cursor-pointer text-sm font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">What do these chart terms mean?</summary>
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">A candle is one bar on the chart. Its duration matches the timeframe you selected; for example, on a 1-hour chart, one candle represents one hour.</p>
        <dl className="mt-3 grid gap-x-5 gap-y-3 text-xs leading-relaxed sm:grid-cols-2">
          <div><dt className="font-semibold text-foreground">Candles and wicks</dt><dd className="text-muted-foreground">The candle body shows where price opened and closed. The thin lines, or wicks, show the highest and lowest prices reached during that interval.</dd></div>
          <div><dt className="font-semibold text-foreground">SMA and EMA</dt><dd className="text-muted-foreground">Both average closing prices. SMA weights each candle equally; EMA gives more weight to recent candles. The 20- and 50-candle averages help compare shorter- and longer-term direction.</dd></div>
          <div><dt className="font-semibold text-foreground">RSI · Relative Strength Index</dt><dd className="text-muted-foreground">A 0–100 measure of recent gains versus losses. Above 70 is often called overbought and below 30 oversold, but either condition can last and is not a buy or sell signal by itself.</dd></div>
          <div><dt className="font-semibold text-foreground">MACD and signal line</dt><dd className="text-muted-foreground">MACD compares faster and slower price averages to estimate momentum. Its signal line smooths MACD; MACD above the signal suggests upward momentum relative to that line, and below suggests downward momentum.</dd></div>
          <div><dt className="font-semibold text-foreground">MACD histogram</dt><dd className="text-muted-foreground">Bars show the gap between MACD and its signal line. Growing bars mean that gap is widening; shrinking bars mean it is narrowing. It does not show price volume.</dd></div>
          <div><dt className="font-semibold text-foreground">Volume</dt><dd className="text-muted-foreground">The amount traded during each candle. Comparing it with recent candles can show whether activity is higher or lower than usual; volume alone does not tell you which way price will move.</dd></div>
          <div><dt className="font-semibold text-foreground">Bollinger bands</dt><dd className="text-muted-foreground">Here, the bands sit two standard deviations above and below a 20-candle average. Wider bands usually mean higher volatility; touching a band is not automatically a reversal signal.</dd></div>
          <div><dt className="font-semibold text-foreground">Support and resistance</dt><dd className="text-muted-foreground">Recent price areas where the market previously found buyers or sellers. Daily levels use the lowest low and highest high from the last 20 daily candles. They are reference zones, not guaranteed floors or ceilings.</dd></div>
          <div><dt className="font-semibold text-foreground">ATR · Average True Range</dt><dd className="text-muted-foreground">Estimates how much price typically moves per candle, including gaps from the prior close. It measures movement size, not direction.</dd></div>
          <div><dt className="font-semibold text-foreground">Swing highs and lows</dt><dd className="text-muted-foreground">Local turning points in price. This chart labels a structure break when a candle closes beyond a recent swing point; one break alone does not confirm a lasting trend.</dd></div>
          <div><dt className="font-semibold text-foreground">Liquidity sweep</dt><dd className="text-muted-foreground">A candle briefly moves beyond a prior swing high or low, then closes back across that level. The buy-side or sell-side label names the level swept; it does not prove why the move happened.</dd></div>
          <div><dt className="font-semibold text-foreground">Fair value gap · FVG</dt><dd className="text-muted-foreground">A three-candle price imbalance: the first and third candles do not overlap across a range. The chart marks that range as a possible area of interest, not a gap that must later fill.</dd></div>
          <div><dt className="font-semibold text-foreground">Smart Money Concepts</dt><dd className="text-muted-foreground">An interpretation framework that groups swing structure, liquidity sweeps, and fair value gaps. These labels describe chart patterns; they are not confirmed evidence of who is trading.</dd></div>
        </dl>
      </details>
      <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">These indicators describe past price movement; they are not predictions or trade recommendations.</p>
    </section>
  )
}

export function TechnicalCandlestickChart({
  symbol,
  timeframe,
  onSymbolChange,
  onTimeframeChange,
  signal = null,
  indicatorSettings,
  onIndicatorSettingsChange,
}: {
  symbol: string
  timeframe: AnalysisTimeframe
  onSymbolChange: (symbol: string) => void
  onTimeframeChange: (timeframe: AnalysisTimeframe) => void
  signal?: TechnicalTradeSignal | null
  indicatorSettings: ChartIndicatorSettings
  onIndicatorSettingsChange: (settings: ChartIndicatorSettings) => void
}) {
  const chartContainer = useRef<HTMLDivElement>(null)
  const chartPalette = useRef({ bullish: '#00c896', bearish: '#ff5263', neutral: '#a0aec0', indicator: '#00d4ff' })
  const chartApi = useRef<IChartApi | null>(null)
  const candleSeries = useRef<ISeriesApi<'Candlestick'> | null>(null)
  const sma20Series = useRef<ISeriesApi<'Line'> | null>(null)
  const sma50Series = useRef<ISeriesApi<'Line'> | null>(null)
  const ema20Series = useRef<ISeriesApi<'Line'> | null>(null)
  const bollingerUpperSeries = useRef<ISeriesApi<'Line'> | null>(null)
  const bollingerLowerSeries = useRef<ISeriesApi<'Line'> | null>(null)
  const volumeSeries = useRef<ISeriesApi<'Histogram'> | null>(null)
  const rsiSeries = useRef<ISeriesApi<'Line'> | null>(null)
  const macdSeries = useRef<ISeriesApi<'Line'> | null>(null)
  const macdSignalSeries = useRef<ISeriesApi<'Line'> | null>(null)
  const macdHistogramSeries = useRef<ISeriesApi<'Histogram'> | null>(null)
  const rsiGuides = useRef<IPriceLine[]>([])
  const markerPlugin = useRef<ISeriesMarkersPluginApi<Time> | null>(null)
  const livePriceLine = useRef<IPriceLine | null>(null)
  const smartMoneyLines = useRef<IPriceLine[]>([])
  const aiSignalLines = useRef<IPriceLine[]>([])
  const lastDataKey = useRef<string | null>(null)
  const [smartMoneyEnabled, setSmartMoneyEnabled] = useState(true)
  const { volume: volumeEnabled, sma20: sma20Enabled, sma50: sma50Enabled, ema20: ema20Enabled, bollinger: bollingerEnabled } = indicatorSettings
  const updateIndicator = (key: keyof ChartIndicatorSettings) => onIndicatorSettingsChange({ ...indicatorSettings, [key]: !indicatorSettings[key] })
  const isPhoneViewport = useSyncExternalStore(subscribePhoneViewport, getPhoneViewport, () => false)
  const [chartHeight, setChartHeight] = useState<number | null>(null)
  const [indicatorPaneHeight, setIndicatorPaneHeight] = useState<number | null>(null)
  const effectiveChartHeight = chartHeight ?? (isPhoneViewport ? 260 : 340)
  const effectiveIndicatorPaneHeight = indicatorPaneHeight ?? (isPhoneViewport ? 64 : 80)
  const [hoveredCandle, setHoveredCandle] = useState<{ time: number; open: number; high: number; low: number; close: number } | null>(null)
  const [streamCandle, setStreamCandle] = useState<{ time: number; open: number; high: number; low: number; close: number; volume: number } | null>(null)
  const [streamPrice, setStreamPrice] = useState<number | null>(null)
  const [connectedStreamKey, setConnectedStreamKey] = useState<string | null>(null)
  const streamConnected = connectedStreamKey === `${symbol}:${timeframe}`
  const chartUrl = `/api/trader/technical-analysis?symbol=${encodeURIComponent(symbol)}&timeframe=${timeframe}`
  const { data, error, isLoading, isValidating, mutate } = useSWR<ChartMarketData>(chartUrl, loadChart, {
    refreshInterval: 20_000,
    revalidateOnFocus: true,
    dedupingInterval: 4000,
  })
  const latestLoadedTime = data?.candles[data.candles.length - 1]?.time
  const displayedCandle = hoveredCandle ?? streamCandle ?? data?.candles[data.candles.length - 1] ?? null
  const smartMoney = useMemo(() => data ? analyzeSmartMoney(data.candles) : null, [data])
  const liveStats = useMemo(() => {
    if (!data?.candles.length) return null
    const candles = data.candles
    const closes = candles.map(candle => candle.close)
    const recent = candles.slice(-20)
    const rsiValues = relativeStrengthIndex(closes, 14)
    const rsi = rsiValues[rsiValues.length - 1] ?? 50
    const sma20 = closes.length >= 20 ? closes.slice(-20).reduce((sum, close) => sum + close, 0) / 20 : null
    const sma50 = closes.length >= 50 ? closes.slice(-50).reduce((sum, close) => sum + close, 0) / 50 : null
    const ema20Values = exponentialMovingAverage(closes, 20)
    const ema20 = ema20Values[ema20Values.length - 1]
    const macdValues = macdIndicators(closes)
    const macd = macdValues.macd[macdValues.macd.length - 1] ?? null
    const macdSignal = macdValues.signal[macdValues.signal.length - 1] ?? null
    const macdHistogram = macdValues.histogram[macdValues.histogram.length - 1] ?? null
    const bollingerMiddle = sma20
    const bollingerDeviation = bollingerMiddle === null ? null : Math.sqrt(
      closes.slice(-20).reduce((sum, close) => sum + (close - bollingerMiddle) ** 2, 0) / 20,
    )
    const bollingerUpper = bollingerMiddle !== null && bollingerDeviation !== null ? bollingerMiddle + 2 * bollingerDeviation : null
    const bollingerLower = bollingerMiddle !== null && bollingerDeviation !== null ? bollingerMiddle - 2 * bollingerDeviation : null
    const current = candles[candles.length - 1]
    const trueRanges = candles.slice(1).map((candle, index) => Math.max(
      candle.high - candle.low,
      Math.abs(candle.high - candles[index].close),
      Math.abs(candle.low - candles[index].close),
    ))
    const recentTrueRanges = trueRanges.slice(-14)
    const atr14 = recentTrueRanges.length === 14
      ? recentTrueRanges.reduce((sum, range) => sum + range, 0) / 14
      : null
    const priorVolumes = candles.slice(-21, -1).map(candle => candle.volume).filter(volume => volume > 0)
    const averageVolume = priorVolumes.length ? priorVolumes.reduce((sum, volume) => sum + volume, 0) / priorVolumes.length : null
    const relativeVolume = priorVolumes.length === 20 && averageVolume && current.volume > 0 ? current.volume / averageVolume : null
    const bollingerPosition = bollingerUpper === null || bollingerLower === null
      ? 'Building history'
      : current.close > bollingerUpper
        ? 'Above upper band'
        : current.close < bollingerLower
          ? 'Below lower band'
          : 'Inside bands'
    return {
      current,
      high20: Math.max(...recent.map(candle => candle.high)),
      low20: Math.min(...recent.map(candle => candle.low)),
      rsi,
      sma20,
      sma50,
      ema20,
      macd,
      macdSignal,
      macdHistogram,
      atr14,
      bollingerUpper,
      bollingerLower,
      bollingerPosition,
      bollingerWidthPercent: bollingerMiddle && bollingerUpper !== null && bollingerLower !== null
        ? ((bollingerUpper - bollingerLower) / bollingerMiddle) * 100
        : null,
      relativeVolume,
      averageVolume,
      volume: current.volume,
      trend: sma20 === null || sma50 === null ? 'Building history' : sma20 > sma50 ? 'Bullish structure' : sma20 < sma50 ? 'Bearish structure' : 'Neutral structure',
      macdDirection: macd === null || macdSignal === null ? 'Building history' : macd >= macdSignal ? 'Bullish momentum' : 'Bearish momentum',
    }
  }, [data])

  const formattedPrice = useMemo(() => new Intl.NumberFormat(data?.currency === 'INR' ? 'en-IN' : 'en-US', {
    style: 'currency', currency: data?.currency ?? 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2,
  }), [data?.currency])

  useEffect(() => {
    if (!chartContainer.current) return
    const themeScope = chartContainer.current.closest('.analysis-terminal')
    const { bullish: bullishColor, bearish: bearishColor, neutral: neutralColor, indicator: indicatorColor } = resolveChartPalette(themeScope)
    chartPalette.current = { bullish: bullishColor, bearish: bearishColor, neutral: neutralColor, indicator: indicatorColor }
    const chartSurface = resolveThemeColor('--card', '#151c25', themeScope)
    const chartText = resolveThemeColor('--muted-foreground', '#a6b2c2', themeScope)
    const chartBorder = resolveThemeColor('--border', '#263341', themeScope)
    const chart = createChart(chartContainer.current, {
      autoSize: true,
      height: 390,
      layout: {
        background: { type: ColorType.Solid, color: chartSurface },
        textColor: chartText,
        fontFamily: 'Inter, system-ui, sans-serif',
        attributionLogo: false,
      },
      grid: {
        vertLines: { color: chartBorder },
        horzLines: { color: chartBorder },
      },
      rightPriceScale: { borderColor: chartBorder, autoScale: true },
      timeScale: { borderColor: chartBorder, timeVisible: true, secondsVisible: false, rightOffset: 4 },
      handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
      handleScale: { mouseWheel: true, pinch: true, axisPressedMouseMove: true },
      crosshair: { vertLine: { color: withOpacity(indicatorColor, 0.65) }, horzLine: { color: withOpacity(indicatorColor, 0.65) } },
    })
    candleSeries.current = chart.addSeries(CandlestickSeries, {
      upColor: bullishColor,
      downColor: bearishColor,
      borderUpColor: bullishColor,
      borderDownColor: bearishColor,
      wickUpColor: bullishColor,
      wickDownColor: bearishColor,
      priceLineVisible: true,
      lastValueVisible: true,
    })
    sma20Series.current = chart.addSeries(LineSeries, {
      color: bullishColor,
      lineWidth: 2,
      title: 'SMA 20',
      priceLineVisible: false,
      lastValueVisible: true,
      crosshairMarkerVisible: false,
    })
    sma50Series.current = chart.addSeries(LineSeries, {
      color: chartText,
      lineWidth: 2,
      title: 'SMA 50',
      priceLineVisible: false,
      lastValueVisible: true,
      crosshairMarkerVisible: false,
    })
    ema20Series.current = chart.addSeries(LineSeries, {
      color: indicatorColor,
      lineWidth: 2,
      title: 'EMA 20',
      priceLineVisible: false,
      lastValueVisible: true,
      crosshairMarkerVisible: false,
      visible: false,
    })
    bollingerUpperSeries.current = chart.addSeries(LineSeries, {
      color: withOpacity(indicatorColor, 0.82),
      lineWidth: 1,
      title: 'BB upper',
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
      visible: false,
    })
    bollingerLowerSeries.current = chart.addSeries(LineSeries, {
      color: withOpacity(indicatorColor, 0.82),
      lineWidth: 1,
      title: 'BB lower',
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
      visible: false,
    })
    markerPlugin.current = createSeriesMarkers(candleSeries.current, [])
    volumeSeries.current = chart.addSeries(HistogramSeries, {
      priceFormat: { type: 'volume' },
      priceScaleId: '',
      lastValueVisible: false,
      priceLineVisible: false,
    })
    chart.priceScale('').applyOptions({ scaleMargins: { top: 0.78, bottom: 0 } })

    const rsiPaneIndex = chart.addPane().paneIndex()
    chart.panes()[rsiPaneIndex].setHeight(110)
    rsiSeries.current = chart.addSeries(LineSeries, {
      color: indicatorColor,
      lineWidth: 2,
      title: 'RSI 14',
      priceFormat: { type: 'price', precision: 1, minMove: 0.1 },
      priceLineVisible: false,
      lastValueVisible: true,
      crosshairMarkerVisible: false,
    }, rsiPaneIndex)
    rsiGuides.current = [
      { price: 70, color: withOpacity(bearishColor, 0.72), title: '70' },
      { price: 50, color: chartBorder, title: '' },
      { price: 30, color: withOpacity(bullishColor, 0.72), title: '30' },
    ].map(guide => rsiSeries.current!.createPriceLine({
      price: guide.price,
      color: guide.color,
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      axisLabelVisible: guide.title !== '',
      title: guide.title,
    }))

    const macdPaneIndex = chart.addPane().paneIndex()
    chart.panes()[macdPaneIndex].setHeight(110)
    macdHistogramSeries.current = chart.addSeries(HistogramSeries, {
      color: bullishColor,
      priceFormat: { type: 'price', precision: 4, minMove: 0.0001 },
      lastValueVisible: false,
      priceLineVisible: false,
    }, macdPaneIndex)
    macdSeries.current = chart.addSeries(LineSeries, {
      color: indicatorColor,
      lineWidth: 2,
      title: 'MACD',
      priceFormat: { type: 'price', precision: 4, minMove: 0.0001 },
      priceLineVisible: false,
      lastValueVisible: true,
      crosshairMarkerVisible: false,
    }, macdPaneIndex)
    macdSignalSeries.current = chart.addSeries(LineSeries, {
      color: chartText,
      lineWidth: 1,
      title: 'Signal',
      priceFormat: { type: 'price', precision: 4, minMove: 0.0001 },
      priceLineVisible: false,
      lastValueVisible: true,
      crosshairMarkerVisible: false,
    }, macdPaneIndex)

    const handleCrosshairMove = (param: MouseEventParams) => {
      const series = candleSeries.current
      const point = series ? param.seriesData.get(series) : undefined
      if (
        !point ||
        !('open' in point) ||
        !('high' in point) ||
        !('low' in point) ||
        !('close' in point) ||
        typeof point.time !== 'number' ||
        typeof point.open !== 'number' ||
        typeof point.high !== 'number' ||
        typeof point.low !== 'number' ||
        typeof point.close !== 'number'
      ) {
        setHoveredCandle(null)
        return
      }
      setHoveredCandle({
        time: point.time,
        open: point.open,
        high: point.high,
        low: point.low,
        close: point.close,
      })
    }
    chart.subscribeCrosshairMove(handleCrosshairMove)

    chartApi.current = chart
    return () => {
      chart.unsubscribeCrosshairMove(handleCrosshairMove)
      chartApi.current = null
      candleSeries.current = null
      sma20Series.current = null
      sma50Series.current = null
      ema20Series.current = null
      bollingerUpperSeries.current = null
      bollingerLowerSeries.current = null
      volumeSeries.current = null
      rsiSeries.current = null
      macdSeries.current = null
      macdSignalSeries.current = null
      macdHistogramSeries.current = null
      rsiGuides.current = []
      markerPlugin.current = null
      livePriceLine.current = null
      smartMoneyLines.current = []
      aiSignalLines.current = []
      chart.remove()
    }
  }, [])

  useEffect(() => {
    const panes = chartApi.current?.panes()
    panes?.[1]?.setHeight(effectiveIndicatorPaneHeight)
    panes?.[2]?.setHeight(effectiveIndicatorPaneHeight)
  }, [effectiveIndicatorPaneHeight])

  useEffect(() => {
    if (!data || !chartApi.current || !candleSeries.current || !volumeSeries.current) return
    const { bullish: bullishColor, bearish: bearishColor } = chartPalette.current
    if (livePriceLine.current) candleSeries.current.removePriceLine(livePriceLine.current)
    candleSeries.current.setData(data.candles.map(candle => ({
      time: candle.time as UTCTimestamp,
      open: candle.open,
      high: candle.high,
      low: candle.low,
      close: candle.close,
    })))
    const makeAverage = (period: number) => data.candles.flatMap((candle, index) => {
      if (index < period - 1) return []
      const window = data.candles.slice(index - period + 1, index + 1)
      return [{
        time: candle.time as UTCTimestamp,
        value: window.reduce((sum, item) => sum + item.close, 0) / period,
      }]
    })
    sma20Series.current?.setData(makeAverage(20))
    sma50Series.current?.setData(makeAverage(50))
    const closes = data.candles.map(candle => candle.close)
    const ema20Values = exponentialMovingAverage(closes, 20)
    ema20Series.current?.setData(data.candles.flatMap((candle, index) => {
      const value = ema20Values[index]
      return value === null ? [] : [{ time: candle.time as UTCTimestamp, value }]
    }))
    const rsiValues = relativeStrengthIndex(closes, 14)
    rsiSeries.current?.setData(data.candles.flatMap((candle, index) => {
      const value = rsiValues[index]
      return value === null ? [] : [{ time: candle.time as UTCTimestamp, value }]
    }))
    const macdValues = macdIndicators(closes)
    macdSeries.current?.setData(data.candles.flatMap((candle, index) => {
      const value = macdValues.macd[index]
      return value === null ? [] : [{ time: candle.time as UTCTimestamp, value }]
    }))
    macdSignalSeries.current?.setData(data.candles.flatMap((candle, index) => {
      const value = macdValues.signal[index]
      return value === null ? [] : [{ time: candle.time as UTCTimestamp, value }]
    }))
    macdHistogramSeries.current?.setData(data.candles.flatMap((candle, index) => {
      const value = macdValues.histogram[index]
      return value === null ? [] : [{
        time: candle.time as UTCTimestamp,
        value,
        color: value >= 0 ? withOpacity(bullishColor, 0.75) : withOpacity(bearishColor, 0.75),
      }]
    }))
    const bollingerBand = (direction: 'upper' | 'lower') => data.candles.flatMap((candle, index) => {
      if (index < 19) return []
      const window = closes.slice(index - 19, index + 1)
      const middle = window.reduce((sum, close) => sum + close, 0) / 20
      const deviation = Math.sqrt(window.reduce((sum, close) => sum + (close - middle) ** 2, 0) / 20)
      return [{
        time: candle.time as UTCTimestamp,
        value: direction === 'upper' ? middle + 2 * deviation : middle - 2 * deviation,
      }]
    })
    bollingerUpperSeries.current?.setData(bollingerBand('upper'))
    bollingerLowerSeries.current?.setData(bollingerBand('lower'))
    livePriceLine.current = candleSeries.current.createPriceLine({
      price: data.livePrice,
      title: 'Live price',
      color: bullishColor,
      lineWidth: 2,
      axisLabelVisible: true,
      lineVisible: true,
    })
    volumeSeries.current.setData(data.candles.map(candle => ({
      time: candle.time as UTCTimestamp,
      value: candle.volume,
      color: candle.close >= candle.open ? withOpacity(bullishColor, 0.56) : withOpacity(bearishColor, 0.56),
    })))

    for (const line of smartMoneyLines.current) candleSeries.current.removePriceLine(line)
    smartMoneyLines.current = []
    for (const line of aiSignalLines.current) candleSeries.current.removePriceLine(line)
    aiSignalLines.current = []
    const markers: SeriesMarker<Time>[] = []
    if (smartMoneyEnabled && smartMoney) {
      const addLevel = (price: number | null, title: string, color: string) => {
        if (price === null || !Number.isFinite(price)) return
        smartMoneyLines.current.push(candleSeries.current!.createPriceLine({
          price,
          title,
          color,
          lineWidth: 1,
          axisLabelVisible: true,
          lineVisible: true,
        }))
      }
      addLevel(smartMoney.swingHigh?.price ?? null, 'Swing high', bullishColor)
      addLevel(smartMoney.swingLow?.price ?? null, 'Swing low', bullishColor)
      if (smartMoney.fairValueGap) {
        addLevel(smartMoney.fairValueGap.lower, `${smartMoney.fairValueGap.direction} FVG`, bullishColor)
        addLevel(smartMoney.fairValueGap.upper, 'FVG boundary', bullishColor)
      }
      if (!signal || signal.direction === 'No clear setup') {
        addLevel(smartMoney.entry, 'Entry', bullishColor)
        addLevel(smartMoney.stopLoss, 'SL', bearishColor)
        addLevel(smartMoney.targets?.[0] ?? null, 'T1 · 1R', bullishColor)
        addLevel(smartMoney.targets?.[1] ?? null, 'T2 · 2R', bullishColor)
        addLevel(smartMoney.targets?.[2] ?? null, 'T3 · 3R', bullishColor)
      }

      if (smartMoney.structure !== 'Range') {
        markers.push({
          time: data.candles[data.candles.length - 1].time as UTCTimestamp,
          position: smartMoney.bias === 'Bullish' ? 'belowBar' : 'aboveBar',
          shape: smartMoney.bias === 'Bullish' ? 'arrowUp' : 'arrowDown',
          color: smartMoney.bias === 'Bullish' ? bullishColor : bearishColor,
          text: smartMoney.structure === 'Bullish break' ? 'BOS ↑' : 'BOS ↓',
        })
      }
      for (const sweep of smartMoney.liquiditySweeps) {
        const sellSideSweep = sweep.side === 'Sell-side'
        markers.push({
          time: sweep.time as UTCTimestamp,
          position: sellSideSweep ? 'belowBar' : 'aboveBar',
          shape: sellSideSweep ? 'arrowUp' : 'arrowDown',
          color: sellSideSweep ? bullishColor : bearishColor,
          text: `${sweep.side} sweep`,
        })
      }
    }
    if (signal?.entry !== null && signal?.entry !== undefined && signal.stopLoss !== null && signal.targets) {
      const addSignalLevel = (price: number, title: string, color: string) => {
        aiSignalLines.current.push(candleSeries.current!.createPriceLine({
          price,
          title,
          color,
          lineWidth: title.includes('Entry') || title.includes('SL') ? 2 : 1,
          axisLabelVisible: true,
          lineVisible: true,
        }))
      }
      if (signal.entryZone) {
        addSignalLevel(signal.entryZone.lower, 'AI entry zone low', bullishColor)
        addSignalLevel(signal.entryZone.upper, 'AI entry zone high', bullishColor)
      }
      addSignalLevel(signal.entry, 'AI entry', bullishColor)
      addSignalLevel(signal.stopLoss, 'AI stop · SL', bearishColor)
      signal.targets.forEach((target, index) => addSignalLevel(target, `AI target · T${index + 1}`, bullishColor))
    }
    markers.sort((left, right) => Number(left.time) - Number(right.time))
    markerPlugin.current?.setMarkers(markers)
    const dataKey = `${data.symbol}:${data.timeframe}`
    if (lastDataKey.current !== dataKey) {
      chartApi.current.timeScale().fitContent()
      setHoveredCandle(null)
      lastDataKey.current = dataKey
    }
  }, [data, smartMoney, smartMoneyEnabled, signal])

  useEffect(() => {
    const interval = timeframe === '1m' ? '1m' : timeframe === '5m' ? '5m' : null
    const cryptoSymbols = new Set(['BTC', 'ETH', 'SOL', 'BNB', 'XRP', 'DOGE', 'AVAX', 'LINK', 'ADA'])
    if (!interval || data?.category !== 'crypto' || !cryptoSymbols.has(symbol)) return

    let retryTimer: ReturnType<typeof setTimeout> | null = null
    let retryDelay = 1000
    let disposed = false
    let socket: WebSocket | null = null

    const connect = () => {
      if (disposed) return
      socket = new WebSocket(`wss://stream.binance.com:9443/ws/${symbol.toLowerCase()}usdt@kline_${interval}`)
      socket.onopen = () => {
        retryDelay = 1000
        setStreamCandle(null)
        setStreamPrice(null)
        setConnectedStreamKey(`${symbol}:${timeframe}`)
      }
      socket.onmessage = event => {
        try {
          const payload = JSON.parse(event.data as string) as { k?: { t?: number; o?: string; h?: string; l?: string; c?: string; v?: string; x?: boolean } }
          const kline = payload.k
          if (!kline) return
          const time = Number(kline.t) / 1000
          const open = Number(kline.o)
          const high = Number(kline.h)
          const low = Number(kline.l)
          const close = Number(kline.c)
          const volume = Number(kline.v)
          if (![time, open, high, low, close, volume].every(Number.isFinite) || close <= 0 || (latestLoadedTime !== undefined && time < latestLoadedTime)) return

          const candle = { time, open, high, low, close, volume }
          candleSeries.current?.update({ time: time as UTCTimestamp, open, high, low, close })
          volumeSeries.current?.update({
            time: time as UTCTimestamp,
            value: volume,
            color: close >= open ? withOpacity(chartPalette.current.bullish, 0.56) : withOpacity(chartPalette.current.bearish, 0.56),
          })
          setStreamCandle(candle)
          setStreamPrice(close)
          if (kline.x) void mutate()
        } catch {
          // Ignore malformed provider frames and keep the last valid candle visible.
        }
      }
      socket.onerror = () => socket?.close()
      socket.onclose = () => {
        setConnectedStreamKey(null)
        if (disposed) return
        retryTimer = setTimeout(connect, retryDelay)
        retryDelay = Math.min(retryDelay * 2, 30_000)
      }
    }

    connect()
    return () => {
      disposed = true
      if (retryTimer) clearTimeout(retryTimer)
      if (socket) {
        socket.onclose = null
        socket.onerror = null
        socket.close()
      }
    }
  }, [symbol, timeframe, data?.category, latestLoadedTime, mutate])

  useEffect(() => {
    volumeSeries.current?.applyOptions({ visible: volumeEnabled })
    sma20Series.current?.applyOptions({ visible: sma20Enabled })
    sma50Series.current?.applyOptions({ visible: sma50Enabled })
    ema20Series.current?.applyOptions({ visible: ema20Enabled })
    bollingerUpperSeries.current?.applyOptions({ visible: bollingerEnabled })
    bollingerLowerSeries.current?.applyOptions({ visible: bollingerEnabled })
  }, [volumeEnabled, sma20Enabled, sma50Enabled, ema20Enabled, bollingerEnabled])

  const first = data?.candles[0]
  const livePrice = streamPrice ?? data?.livePrice
  const change = data && first ? (((livePrice ?? data.livePrice) - first.open) / first.open) * 100 : 0

  return (
    <section aria-label="Interactive market candlestick chart" className="overflow-hidden rounded-2xl border border-border bg-card">
      <header className="flex flex-col gap-3 border-b border-border px-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="flex min-w-0 flex-wrap items-center gap-2 sm:gap-3">
          <label className="sr-only" htmlFor="market-chart-symbol">Market symbol</label>
          <select
            id="market-chart-symbol"
            value={symbol}
            onChange={event => onSymbolChange(event.target.value)}
            className="max-w-44 rounded-lg border border-border bg-background px-3 py-2 text-sm font-semibold text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {symbolGroups.map(group => (
              <optgroup key={group.label} label={group.label}>
                {group.options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
              </optgroup>
            ))}
          </select>
          {data && <span className={`font-mono text-sm font-semibold ${change >= 0 ? 'text-primary' : 'text-destructive'}`}>{change >= 0 ? '+' : ''}{change.toFixed(2)}% <span className="font-sans font-normal text-muted-foreground">range</span></span>}
          {data?.isStale ? (
            <span role="status" className="inline-flex items-center gap-1.5 rounded-full border border-destructive/25 bg-destructive/10 px-2 py-1 text-[11px] font-medium text-destructive" title={`Last available candle data: ${new Date(data.updatedAt).toLocaleString()}`}>
              <AlertTriangle className="size-3" aria-hidden="true" />Cached data · {new Date(data.updatedAt).toLocaleTimeString()}
            </span>
          ) : (
            <span role="status" className="inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-primary/5 px-2 py-1 text-[11px] font-medium text-primary">
              <span className={`size-1.5 rounded-full ${streamConnected ? 'bg-primary' : 'bg-muted-foreground'}`} aria-hidden="true" />
              {streamConnected ? 'WebSocket live' : 'Market feed'}
            </span>
          )}
          {isValidating && <span className="flex items-center gap-1.5 text-xs text-muted-foreground"><Loader className="size-3 animate-spin" aria-hidden="true" />Updating</span>}
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
          <Dialog.Root>
            <Dialog.Trigger className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-border bg-background px-3 text-sm font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <BarChart3 data-icon="inline-start" aria-hidden="true" />
              Analysis
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Backdrop className="fixed inset-0 bg-black/60 backdrop-blur-sm data-starting-style:opacity-0 data-ending-style:opacity-0" />
              <Dialog.Viewport className="fixed inset-0 flex items-center justify-center overflow-y-auto p-3 sm:p-6">
                <Dialog.Popup className="flex max-h-[calc(100dvh-1.5rem)] w-full max-w-2xl flex-col overflow-y-auto rounded-2xl border border-border bg-card p-4 text-foreground shadow-2xl outline-none sm:max-h-[calc(100dvh-3rem)] sm:p-6">
                  <header className="flex items-start justify-between gap-4">
                    <div>
                      <Dialog.Title className="text-lg font-semibold text-foreground sm:text-xl">
                        {data ? `${data.name} · SMC analysis` : 'SMC analysis'}
                      </Dialog.Title>
                      <Dialog.Description className="mt-1 text-sm leading-relaxed text-muted-foreground">
                        {data ? `${data.instrument} (${data.providerSymbol}) · ${timeframes.find(item => item.value === timeframe)?.label} candles` : 'Calculated from the selected instrument and timeframe candles.'}
                      </Dialog.Description>
                    </div>
                    <Dialog.Close aria-label="Close analysis" className="rounded-md p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      <X aria-hidden="true" />
                    </Dialog.Close>
                  </header>

                  {data && <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-background px-3 py-2.5">
                    <span className="text-xs font-medium text-muted-foreground">{data.isStale ? 'Latest available cached quote' : 'Latest live quote'}</span>
                          <span className="font-mono text-sm font-semibold text-foreground">{formattedPrice.format(livePrice ?? data.livePrice)}{data.category === 'metal' ? ' / troy oz' : ''}</span>
                  </div>}

                  {smartMoney ? (
                    <>
                      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Structure and bias</p>
                          <p className="mt-1 text-sm font-semibold text-foreground">{smartMoney.structure} · {smartMoney.bias}</p>
                        </div>
                        <span className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${smartMoney.entry !== null ? 'border-primary/30 bg-primary/10 text-primary' : 'border-border bg-muted text-muted-foreground'}`}>
                          {smartMoney.entry !== null ? 'Conditional setup' : 'Wait for confirmation'}
                        </span>
                      </div>

                      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
                        <div className="rounded-lg border border-primary/25 bg-primary/5 p-3">
                          <p className="text-xs text-muted-foreground">Entry · FVG midpoint</p>
                          <p className="mt-1 font-mono text-sm font-semibold text-foreground">{smartMoney.entry === null ? '—' : formattedPrice.format(smartMoney.entry)}</p>
                        </div>
                        <div className="rounded-lg border border-destructive/25 bg-destructive/5 p-3">
                          <p className="text-xs text-muted-foreground">Stop loss · SL</p>
                          <p className="mt-1 font-mono text-sm font-semibold text-destructive">{smartMoney.stopLoss === null ? '—' : formattedPrice.format(smartMoney.stopLoss)}</p>
                        </div>
                        {smartMoney.targets?.map((target, index) => (
                          <div key={`analysis-target-${index + 1}`} className="rounded-lg border border-primary/25 bg-primary/5 p-3">
                            <p className="text-xs text-muted-foreground">Target · T{index + 1} ({index + 1}R)</p>
                            <p className="mt-1 font-mono text-sm font-semibold text-primary">{formattedPrice.format(target)}</p>
                          </div>
                        ))}
                        {!smartMoney.targets && <div className="col-span-2 rounded-lg border border-border bg-background p-3 sm:col-span-3">
                          <p className="text-xs text-muted-foreground">Targets · T1 / T2 / T3</p>
                          <p className="mt-1 text-sm font-medium text-muted-foreground">Not issued — no valid entry and structural stop combination.</p>
                        </div>}
                      </div>

                      <div className="mt-4 grid gap-3 sm:grid-cols-2">
                        <div className="rounded-lg border border-border bg-background p-3">
                          <p className="text-xs font-medium text-muted-foreground">Entry zone · fair value gap</p>
                          <p className="mt-1 font-mono text-sm font-semibold text-foreground">
                            {smartMoney.entryGap ? `${formattedPrice.format(smartMoney.entryGap.lower)} – ${formattedPrice.format(smartMoney.entryGap.upper)} · ${smartMoney.entryGap.direction}` : 'No untouched aligned gap'}
                          </p>
                        </div>
                        <div className="rounded-lg border border-border bg-background p-3">
                          <p className="text-xs font-medium text-muted-foreground">Confirmed swing levels</p>
                          <p className="mt-1 font-mono text-sm font-semibold text-foreground">
                            H {smartMoney.swingHigh ? formattedPrice.format(smartMoney.swingHigh.price) : '—'} · L {smartMoney.swingLow ? formattedPrice.format(smartMoney.swingLow.price) : '—'}
                          </p>
                        </div>
                      </div>

                      <div className="mt-4 rounded-lg border border-border bg-background p-3.5">
                        <p className="text-sm font-semibold text-foreground">SMC read</p>
                        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{smartMoney.setupReason}</p>
                        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                          {smartMoney.liquiditySweeps.length
                            ? `Recent liquidity sweeps: ${smartMoney.liquiditySweeps.map(sweep => `${sweep.side} at ${formattedPrice.format(sweep.level)}`).join('; ')}.`
                            : 'No confirmed liquidity sweep in the recent candle scan.'}
                          {' '}T1/T2/T3 are risk-multiple projections (1R/2R/3R), not guaranteed liquidity objectives. The entry is conditional, not a live order.
                        </p>
                      </div>
                      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                        Estimates based on the latest fetched candles; the current candle can change. This is educational market information, not personalized financial advice or a promise of future performance.
                      </p>
                    </>
                  ) : (
                    <p className="mt-5 rounded-lg border border-border bg-background p-4 text-sm text-muted-foreground">Load enough candles to calculate SMC levels.</p>
                  )}
                </Dialog.Popup>
              </Dialog.Viewport>
            </Dialog.Portal>
          </Dialog.Root>
          <Button
            type="button"
            variant={smartMoneyEnabled ? 'default' : 'outline'}
            size="sm"
            aria-pressed={smartMoneyEnabled}
            onClick={() => setSmartMoneyEnabled(enabled => !enabled)}
          >
            SMC {smartMoneyEnabled ? 'On' : 'Off'}
          </Button>
          <Button variant="outline" size="sm" onClick={() => void mutate()} disabled={isValidating}>
            <RefreshCw data-icon="inline-start" />Refresh chart
          </Button>
        </div>
      </header>
      <nav aria-label="Chart timeframe" className="grid grid-cols-3 gap-1 border-b border-border px-3 py-2 sm:flex sm:overflow-x-auto">
        {timeframes.map(item => (
          <button
            key={item.value}
            type="button"
            aria-pressed={timeframe === item.value}
            onClick={() => onTimeframeChange(item.value)}
            className={`min-h-10 w-full rounded-md px-2 py-2 text-xs font-semibold transition-colors sm:min-h-0 sm:w-auto sm:shrink-0 sm:px-3 sm:py-1.5 sm:text-sm ${timeframe === item.value ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground'}`}
          >
            {item.label}
          </button>
        ))}
      </nav>
      <details className="border-b border-border bg-background/40 px-3 py-2.5 sm:px-4">
        <summary className="cursor-pointer list-none text-sm font-medium text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
          Chart settings <span className="ml-1 text-xs font-normal">· indicators, size, and view</span>
        </summary>
        <div className="flex flex-col gap-3 pt-3">
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Chart indicators">
            <Button type="button" size="sm" variant={volumeEnabled ? 'default' : 'outline'} aria-pressed={volumeEnabled} onClick={() => updateIndicator('volume') }>Volume</Button>
            <Button type="button" size="sm" variant={sma20Enabled ? 'default' : 'outline'} aria-pressed={sma20Enabled} onClick={() => updateIndicator('sma20') }><span className="size-2 rounded-full bg-primary" aria-hidden="true" />SMA 20</Button>
            <Button type="button" size="sm" variant={sma50Enabled ? 'default' : 'outline'} aria-pressed={sma50Enabled} onClick={() => updateIndicator('sma50') }><span className="size-2 rounded-full bg-muted-foreground" aria-hidden="true" />SMA 50</Button>
            <Button type="button" size="sm" variant={ema20Enabled ? 'default' : 'outline'} aria-pressed={ema20Enabled} onClick={() => updateIndicator('ema20') }><span className="size-2 rounded-full bg-primary" aria-hidden="true" />EMA 20</Button>
            <Button type="button" size="sm" variant={bollingerEnabled ? 'default' : 'outline'} aria-pressed={bollingerEnabled} onClick={() => updateIndicator('bollinger') }>Bollinger</Button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="market-chart-height" className="text-xs font-medium text-muted-foreground">Price panel height</label>
            <select id="market-chart-height" value={effectiveChartHeight} onChange={event => setChartHeight(Number(event.target.value))} className="h-9 rounded-lg border border-border bg-background px-2.5 text-sm font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <option value={260}>Compact</option><option value={340}>Standard</option><option value={420}>Expanded</option>
            </select>
            <label htmlFor="market-indicator-height" className="text-xs font-medium text-muted-foreground">Indicator panes</label>
            <select id="market-indicator-height" value={effectiveIndicatorPaneHeight} onChange={event => setIndicatorPaneHeight(Number(event.target.value))} className="h-9 rounded-lg border border-border bg-background px-2.5 text-sm font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <option value={64}>Compact</option><option value={80}>Standard</option><option value={120}>Expanded</option>
            </select>
          </div>
          <p className="text-[11px] leading-relaxed text-muted-foreground">Drag to pan · scroll or pinch to zoom · drag price scale to adjust</p>
        </div>
      </details>
      {liveStats && data && (
        <section aria-label="Live chart summary" className="grid grid-cols-2 items-center gap-x-3 gap-y-2 border-b border-border bg-background/40 px-3 py-3 sm:grid-cols-3 sm:gap-x-6 sm:px-5">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Live price</p>
            <p className="mt-0.5 font-mono text-lg font-semibold tracking-tight text-foreground">{formattedPrice.format(livePrice ?? data.livePrice)}</p>
          </div>
          <p className="text-xs text-muted-foreground">
            Current candle <span className="font-mono text-foreground">H {formattedPrice.format(streamCandle?.high ?? liveStats.current.high)} · L {formattedPrice.format(streamCandle?.low ?? liveStats.current.low)}</span>
          </p>
          <time className="col-span-2 border-t border-border pt-2 text-xs text-muted-foreground sm:col-span-1 sm:border-0 sm:pt-0 sm:text-right" dateTime={new Date(data.marketTime * 1000).toISOString()}>
            Quote {new Date(data.marketTime * 1000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
          </time>
        </section>
      )}
      {liveStats && <ChartQuickRead trend={liveStats.trend} momentum={liveStats.macdDirection} rsi={liveStats.rsi} />}
      {signal && (
        <div aria-live="polite" className="flex flex-wrap items-center gap-2 border-b border-border bg-background/60 px-4 py-3 sm:px-5">
          <span className="rounded-full border border-primary/25 bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">
            {signal.direction === 'No clear setup'
              ? `${signal.analysisSource === 'ai' ? 'AI read' : 'Chart read'} · no setup`
              : `${signal.analysisSource === 'ai' ? 'AI-reviewed' : 'Chart-derived'} · ${signal.direction} scenario`}
          </span>
          {signal.entry !== null && signal.stopLoss !== null && signal.targets ? (
            <>
              <span className="text-xs text-muted-foreground">Entry {formattedPrice.format(signal.entry)}</span>
              <span className="text-xs text-destructive">SL {formattedPrice.format(signal.stopLoss)}</span>
              <span className="text-xs text-primary">Targets {signal.targets.map(target => formattedPrice.format(target)).join(' · ')}</span>
            </>
          ) : <span className="text-xs text-muted-foreground">{signal.reason}</span>}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-background/40 px-3 py-2.5 sm:px-4">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs" aria-label="Chart OHLC values">
          <span className="font-semibold text-foreground">{hoveredCandle ? 'Selected candle' : 'Latest candle'}</span>
          {displayedCandle ? (
            <>
              <time className="text-muted-foreground" dateTime={new Date(Number(displayedCandle.time) * 1000).toISOString()}>
                {new Date(Number(displayedCandle.time) * 1000).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
              </time>
              <span className="font-mono text-muted-foreground">O <span className="text-foreground">{formattedPrice.format(displayedCandle.open)}</span></span>
              <span className="font-mono text-muted-foreground">H <span className="text-foreground">{formattedPrice.format(displayedCandle.high)}</span></span>
              <span className="font-mono text-muted-foreground">L <span className="text-foreground">{formattedPrice.format(displayedCandle.low)}</span></span>
              <span className="font-mono text-muted-foreground">C <span className={displayedCandle.close >= displayedCandle.open ? 'text-primary' : 'text-destructive'}>{formattedPrice.format(displayedCandle.close)}</span></span>
            </>
          ) : <span className="text-muted-foreground">Waiting for candle data</span>}
        </div>
        <div className="flex items-center gap-2" role="group" aria-label="Chart view controls">
          <Button type="button" size="sm" variant="outline" onClick={() => chartApi.current?.timeScale().fitContent()} disabled={!data}>
            <RotateCcw data-icon="inline-start" aria-hidden="true" />Fit chart
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => { setHoveredCandle(null); chartApi.current?.timeScale().scrollToRealTime() }} disabled={!data}>
            Latest
          </Button>
        </div>
      </div>
      <div className="relative">
        <div ref={chartContainer} aria-label="Candlestick chart with RSI and MACD indicator panels" className="w-full" style={{ height: `${effectiveChartHeight + effectiveIndicatorPaneHeight * 2}px` }} />
        <div aria-hidden="true" className="pointer-events-none absolute left-3 z-10 flex items-center gap-2 text-xs" style={{ top: `${effectiveChartHeight + 5}px` }}>
          <span className="rounded bg-card/90 px-2 py-1 font-semibold text-foreground">RSI · 14</span>
          <span className="rounded bg-card/90 px-2 py-1 font-mono text-muted-foreground">{liveStats ? liveStats.rsi.toFixed(1) : '—'}</span>
        </div>
        <div aria-hidden="true" className="pointer-events-none absolute left-3 z-10 flex items-center gap-2 text-xs" style={{ top: `${effectiveChartHeight + effectiveIndicatorPaneHeight + 5}px` }}>
          <span className="rounded bg-card/90 px-2 py-1 font-semibold text-foreground">MACD · 12 / 26 / 9</span>
          <span className="rounded bg-card/90 px-2 py-1 font-mono text-muted-foreground">{liveStats?.macd === null || liveStats?.macd === undefined ? '—' : formattedPrice.format(liveStats.macd)}</span>
        </div>
        {isLoading && <div role="status" className="absolute inset-0 flex items-center justify-center gap-2 bg-background/75 text-sm text-muted-foreground"><Loader className="size-4 animate-spin text-primary" />Loading candles</div>}
        {error && !data && <div role="alert" className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-background/90 px-5 text-center"><AlertTriangle className="size-5 text-destructive" /><p className="text-sm text-muted-foreground">{error instanceof Error ? error.message : 'Unable to load chart data.'}</p><Button variant="outline" size="sm" onClick={() => void mutate()}>Try again</Button></div>}
      </div>
      {liveStats && (
        <details className="border-t border-border bg-background/40 px-4 py-3 sm:px-5">
          <summary className="cursor-pointer list-none text-sm font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
            Indicator details <span className="ml-1 text-xs font-normal text-muted-foreground">· {liveStats.trend} · selected timeframe</span>
          </summary>
          <div className="grid grid-cols-2 gap-2 pt-3 sm:grid-cols-4" aria-label="Technical indicator values">
            <div className="rounded-lg border border-border bg-card px-3 py-2.5"><p className="text-xs text-muted-foreground">20-candle average · SMA</p><p className="mt-1 font-mono text-sm font-semibold text-foreground">{liveStats.sma20 === null ? 'Building history' : formattedPrice.format(liveStats.sma20)}</p></div>
            <div className="rounded-lg border border-border bg-card px-3 py-2.5"><p className="text-xs text-muted-foreground">50-candle average · SMA</p><p className="mt-1 font-mono text-sm font-semibold text-foreground">{liveStats.sma50 === null ? 'Building history' : formattedPrice.format(liveStats.sma50)}</p></div>
            <div className="rounded-lg border border-border bg-card px-3 py-2.5"><p className="text-xs text-muted-foreground">Short-term average · EMA 20</p><p className="mt-1 font-mono text-sm font-semibold text-foreground">{liveStats.ema20 === null ? 'Building history' : formattedPrice.format(liveStats.ema20)}</p></div>
            <div className="rounded-lg border border-border bg-card px-3 py-2.5"><p className="text-xs text-muted-foreground">Recent buying vs selling · RSI 14</p><p className="mt-1 font-mono text-sm font-semibold text-foreground">{liveStats.rsi.toFixed(1)} <span className="font-sans text-xs font-normal text-muted-foreground">{liveStats.rsi >= 70 ? 'Overbought' : liveStats.rsi <= 30 ? 'Oversold' : 'Neutral'}</span></p></div>
            <div className="rounded-lg border border-border bg-card px-3 py-2.5"><p className="text-xs text-muted-foreground">Momentum · MACD 12/26/9</p><p className="mt-1 font-mono text-sm font-semibold text-foreground">{liveStats.macd === null || liveStats.macdSignal === null ? 'Building history' : `${liveStats.macdDirection} · ${formattedPrice.format(liveStats.macd)}`}</p><p className="text-[11px] text-muted-foreground">Signal {liveStats.macdSignal === null ? '—' : formattedPrice.format(liveStats.macdSignal)}</p></div>
            <div className="rounded-lg border border-border bg-card px-3 py-2.5"><p className="text-xs text-muted-foreground">Momentum difference · histogram</p><p className="mt-1 font-mono text-sm font-semibold text-foreground">{liveStats.macdHistogram === null ? 'Building history' : `${liveStats.macdHistogram >= 0 ? '+' : ''}${liveStats.macdHistogram.toFixed(4)}`}</p></div>
            <div className="rounded-lg border border-border bg-card px-3 py-2.5"><p className="text-xs text-muted-foreground">Typical price range · ATR 14</p><p className="mt-1 font-mono text-sm font-semibold text-foreground">{liveStats.atr14 === null ? 'Building history' : formattedPrice.format(liveStats.atr14)}</p></div>
            <div className="rounded-lg border border-border bg-card px-3 py-2.5"><p className="text-xs text-muted-foreground">Recent price band · Bollinger</p><p className="mt-1 font-mono text-sm font-semibold text-foreground">{liveStats.bollingerPosition}</p><p className="text-[11px] text-muted-foreground">Width {liveStats.bollingerWidthPercent === null ? '—' : `${liveStats.bollingerWidthPercent.toFixed(2)}%`}</p></div>
            <div className="rounded-lg border border-border bg-card px-3 py-2.5"><p className="text-xs text-muted-foreground">Volume vs recent average</p><p className="mt-1 font-mono text-sm font-semibold text-foreground">{liveStats.relativeVolume === null ? 'Unavailable' : `${liveStats.relativeVolume.toFixed(2)}× average`}</p><p className="text-[11px] text-muted-foreground">Current candle vs prior 20</p></div>
          </div>
        </details>
      )}
      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-2.5 text-xs text-muted-foreground sm:px-5">
        <span>{data ? `${data.name} · ${data.instrument} (${data.providerSymbol})` : symbolGroups.flatMap(group => group.options).find(item => item.value === symbol)?.label} · {timeframes.find(item => item.value === timeframe)?.label} candles · Source: {data?.source ?? 'Yahoo Finance'}</span>
        <span>Auto-refresh · 5 seconds</span>
        {data && error
          ? <span role="status" className="font-mono text-destructive">Showing last successful quote · refresh failed</span>
          : data
            ? <time className="font-mono text-foreground" dateTime={new Date(data.marketTime * 1000).toISOString()}>
              Quote {formattedPrice.format(data.livePrice)}{data.category === 'metal' ? ' / oz' : ''} · {new Date(data.marketTime * 1000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
            </time>
            : null}
      </footer>
      {smartMoneyEnabled && smartMoney && (
        <details className="border-t border-border bg-background/60 px-4 py-3 sm:px-5">
          <summary aria-label="Expand Smart Money Concepts analysis" className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
            <span className="text-sm font-medium text-foreground">SMC structure and risk levels</span>
            <span className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${smartMoney.bias === 'Bullish' ? 'border-primary/30 bg-primary/10 text-primary' : smartMoney.bias === 'Bearish' ? 'border-destructive/30 bg-destructive/10 text-destructive' : 'border-border bg-muted text-muted-foreground'}`}>
              {smartMoney.structure} · {smartMoney.bias}
            </span>
          </summary>
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-7">
            <div className="rounded-lg border border-border bg-card p-3">
              <p className="text-xs text-muted-foreground">Swing high</p>
              <p className="mt-1 font-mono text-sm font-semibold text-foreground">{smartMoney.swingHigh ? formattedPrice.format(smartMoney.swingHigh.price) : '—'}</p>
            </div>
            <div className="rounded-lg border border-border bg-card p-3">
              <p className="text-xs text-muted-foreground">Swing low</p>
              <p className="mt-1 font-mono text-sm font-semibold text-foreground">{smartMoney.swingLow ? formattedPrice.format(smartMoney.swingLow.price) : '—'}</p>
            </div>
            <div className="rounded-lg border border-border bg-card p-3">
              <p className="text-xs text-muted-foreground">Recent liquidity sweeps · 30 candles</p>
              <div className="mt-1 flex flex-col gap-1 font-mono text-xs font-semibold text-foreground">
                {smartMoney.liquiditySweeps.length > 0
                  ? smartMoney.liquiditySweeps.map(sweep => (
                    <span key={`${sweep.time}-${sweep.side}`}>
                      {sweep.side} · {formattedPrice.format(sweep.level)} · {new Date(sweep.time * 1000).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
                    </span>
                  ))
                  : <span>None in the last 30 candles</span>}
              </div>
            </div>
            <div className="rounded-lg border border-border bg-card p-3">
              <p className="text-xs text-muted-foreground">Recent FVG</p>
              <p className="mt-1 font-mono text-sm font-semibold text-foreground">
                {smartMoney.fairValueGap ? `${smartMoney.fairValueGap.direction} · ${formattedPrice.format(smartMoney.fairValueGap.lower)}–${formattedPrice.format(smartMoney.fairValueGap.upper)}` : 'None detected'}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-card p-3">
              <p className="text-xs text-muted-foreground">Entry · FVG midpoint</p>
              <p className="mt-1 font-mono text-sm font-semibold text-foreground">{smartMoney.entry !== null ? formattedPrice.format(smartMoney.entry) : 'Wait for setup'}</p>
            </div>
            <div className="rounded-lg border border-border bg-card p-3">
              <p className="text-xs text-muted-foreground">Stop loss · SL</p>
              <p className="mt-1 font-mono text-sm font-semibold text-destructive">{smartMoney.stopLoss !== null ? formattedPrice.format(smartMoney.stopLoss) : 'Not confirmed'}</p>
            </div>
            <div className="rounded-lg border border-border bg-card p-3">
              <p className="text-xs text-muted-foreground">Targets · T1 / T2 / T3 (1R / 2R / 3R)</p>
              <p className="mt-1 font-mono text-sm font-semibold text-primary">
                {smartMoney.targets ? smartMoney.targets.map(target => formattedPrice.format(target)).join(' / ') : 'Not confirmed'}
              </p>
            </div>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
            {smartMoney.setupReason}{' '}Sweeps are scanned across the latest 30 candles against swing levels confirmed before each candle; a sweep requires a wick through the level and a close back inside.
            {' '}SMC marks are educational estimates and do not execute orders. The latest candle may still be forming and can change.
          </p>
        </details>
      )}
    </section>
  )
}
