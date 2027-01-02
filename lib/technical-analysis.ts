export type MarketTrend = 'Bullish' | 'Bearish' | 'Mixed'

export type TechnicalAsset = {
  symbol: string
  tradePlan: {
    bias: 'Long scenario' | 'Short scenario' | 'No clear setup'
    entry: number | null
    stopLoss: number | null
    targets: [number, number, number] | null
    reason: string
  }
  name: string
  instrument: string
  price: number
  currency: string
  dailyChangePercent: number
  marketTime: string
  trend: MarketTrend
  rsi14: number
  rsiSignal: 'Overbought' | 'Oversold' | 'Neutral'
  sma20: number
  sma50: number
  macd: number
  macdSignal: number
  macdDirection: 'Bullish' | 'Bearish'
  support20d: number
  resistance20d: number
}

export type TechnicalAnalysisSnapshot = {
  source: 'Yahoo Finance'
  timeframe: string
  updatedAt: string
  assets: TechnicalAsset[]
}

export type AnalysisTimeframe = '1m' | '3m' | '5m' | '15m' | '30m' | '1h' | '4h' | '1d' | '1w'
export type TechnicalTradeSignal = {
  direction: 'Long' | 'Short' | 'No clear setup'
  analysisSource: 'ai' | 'live-market-fallback'
  entry: number | null
  entryZone: { lower: number; upper: number } | null
  stopLoss: number | null
  targets: [number, number, number] | null
  reason: string
}
export type MarketCandle = { time: number; open: number; high: number; low: number; close: number; volume: number }
export type ChartMarketData = {
  symbol: string
  name: string
  instrument: string
  providerSymbol: string
  category: AssetCategory
  unit: string | null
  timeframe: AnalysisTimeframe
  candles: MarketCandle[]
  livePrice: number
  marketTime: number
  source: 'Yahoo Finance'
  currency: string
  updatedAt: string
  isStale?: boolean
}

const TIMEFRAMES: Record<AnalysisTimeframe, { interval: string; range: string; label: string; aggregateSeconds?: number }> = {
  '1m': { interval: '1m', range: '5d', label: '1 minute' },
  '3m': { interval: '1m', range: '5d', label: '3 minutes', aggregateSeconds: 180 },
  '5m': { interval: '5m', range: '5d', label: '5 minutes' },
  '15m': { interval: '15m', range: '1mo', label: '15 minutes' },
  '30m': { interval: '30m', range: '1mo', label: '30 minutes' },
  '1h': { interval: '60m', range: '1mo', label: '1 hour' },
  '4h': { interval: '60m', range: '3mo', label: '4 hours', aggregateSeconds: 14_400 },
  '1d': { interval: '1d', range: '1y', label: 'Daily' },
  '1w': { interval: '1wk', range: '5y', label: 'Weekly' },
}

export const ANALYSIS_TIMEFRAMES = Object.keys(TIMEFRAMES) as AnalysisTimeframe[]

export type AssetCategory = 'crypto' | 'metal' | 'index' | 'equity'

type AssetConfig = {
  symbol: string
  name: string
  instrument: string
  yahooSymbol: string
  category?: AssetCategory
  unit?: string
}

type YahooChartResponse = {
  chart?: {
    result?: Array<{
      meta?: {
        regularMarketPrice?: number
        regularMarketTime?: number
        chartPreviousClose?: number
        currency?: string
      }
      timestamp?: number[]
      indicators?: {
        quote?: Array<{
          open?: Array<number | null>
          close?: Array<number | null>
          high?: Array<number | null>
          low?: Array<number | null>
          volume?: Array<number | null>
        }>
      }
    }>
    error?: { description?: string | null }
  }
}

const CHART_ASSETS: AssetConfig[] = [
  { symbol: 'BTC', name: 'Bitcoin', instrument: 'Bitcoin / U.S. Dollar', yahooSymbol: 'BTC-USD' },
  { symbol: 'ETH', name: 'Ether', instrument: 'Ethereum / U.S. Dollar', yahooSymbol: 'ETH-USD' },
  { symbol: 'SOL', name: 'Solana', instrument: 'Solana / U.S. Dollar', yahooSymbol: 'SOL-USD' },
  { symbol: 'BNB', name: 'BNB', instrument: 'BNB / U.S. Dollar', yahooSymbol: 'BNB-USD' },
  { symbol: 'XRP', name: 'XRP', instrument: 'XRP / U.S. Dollar', yahooSymbol: 'XRP-USD' },
  { symbol: 'DOGE', name: 'Dogecoin', instrument: 'Dogecoin / U.S. Dollar', yahooSymbol: 'DOGE-USD' },
  { symbol: 'AVAX', name: 'Avalanche', instrument: 'Avalanche / U.S. Dollar', yahooSymbol: 'AVAX-USD' },
  { symbol: 'LINK', name: 'Chainlink', instrument: 'Chainlink / U.S. Dollar', yahooSymbol: 'LINK-USD' },
  { symbol: 'ADA', name: 'Cardano', instrument: 'Cardano / U.S. Dollar', yahooSymbol: 'ADA-USD' },
  { symbol: 'DOT', name: 'Polkadot', instrument: 'Polkadot / U.S. Dollar', yahooSymbol: 'DOT-USD' },
  { symbol: 'LTC', name: 'Litecoin', instrument: 'Litecoin / U.S. Dollar', yahooSymbol: 'LTC-USD' },
  { symbol: 'GOLD', name: 'Gold', instrument: 'COMEX Gold Futures', yahooSymbol: 'GC=F', category: 'metal', unit: 'USD / troy oz' },
  { symbol: 'SILVER', name: 'Silver', instrument: 'COMEX Silver Futures', yahooSymbol: 'SI=F', category: 'metal', unit: 'USD / troy oz' },
  { symbol: 'PLATINUM', name: 'Platinum', instrument: 'NYMEX Platinum Futures', yahooSymbol: 'PL=F', category: 'metal', unit: 'USD / troy oz' },
  { symbol: 'PALLADIUM', name: 'Palladium', instrument: 'NYMEX Palladium Futures', yahooSymbol: 'PA=F', category: 'metal', unit: 'USD / troy oz' },
  { symbol: 'SPX', name: 'S&P 500', instrument: 'S&P 500 Index', yahooSymbol: '^GSPC', category: 'index', unit: 'index points' },
  { symbol: 'NASDAQ', name: 'Nasdaq Composite', instrument: 'Nasdaq Composite Index', yahooSymbol: '^IXIC', category: 'index', unit: 'index points' },
  { symbol: 'DOW', name: 'Dow Jones Industrial Average', instrument: 'Dow Jones Industrial Average', yahooSymbol: '^DJI', category: 'index', unit: 'index points' },
  { symbol: 'NIFTY50', name: 'NIFTY 50', instrument: 'NSE Nifty 50 Index', yahooSymbol: '^NSEI', category: 'index', unit: 'index points' },
  { symbol: 'KOTAKBANK', name: 'Kotak Mahindra Bank', instrument: 'NSE equity · KOTAKBANK', yahooSymbol: 'KOTAKBANK.NS', category: 'equity', unit: 'INR / share' },
  { symbol: 'AXISBANK', name: 'Axis Bank', instrument: 'NSE equity · AXISBANK', yahooSymbol: 'AXISBANK.NS', category: 'equity', unit: 'INR / share' },
  { symbol: 'MARUTI', name: 'Maruti Suzuki India', instrument: 'NSE equity · MARUTI', yahooSymbol: 'MARUTI.NS', category: 'equity', unit: 'INR / share' },
  { symbol: 'TATAMOTORS', name: 'Tata Motors', instrument: 'NSE equity · TATAMOTORS', yahooSymbol: 'TATAMOTORS.NS', category: 'equity', unit: 'INR / share' },
  { symbol: 'TITAN', name: 'Titan Company', instrument: 'NSE equity · TITAN', yahooSymbol: 'TITAN.NS', category: 'equity', unit: 'INR / share' },
  { symbol: 'ONGC', name: 'Oil and Natural Gas Corporation', instrument: 'NSE equity · ONGC', yahooSymbol: 'ONGC.NS', category: 'equity', unit: 'INR / share' },
  { symbol: 'AAPL', name: 'Apple', instrument: 'NASDAQ equity · AAPL', yahooSymbol: 'AAPL', category: 'equity', unit: 'USD / share' },
  { symbol: 'MSFT', name: 'Microsoft', instrument: 'NASDAQ equity · MSFT', yahooSymbol: 'MSFT', category: 'equity', unit: 'USD / share' },
  { symbol: 'NVDA', name: 'NVIDIA', instrument: 'NASDAQ equity · NVDA', yahooSymbol: 'NVDA', category: 'equity', unit: 'USD / share' },
  { symbol: 'AMZN', name: 'Amazon', instrument: 'NASDAQ equity · AMZN', yahooSymbol: 'AMZN', category: 'equity', unit: 'USD / share' },
  { symbol: 'GOOGL', name: 'Alphabet', instrument: 'NASDAQ equity · GOOGL', yahooSymbol: 'GOOGL', category: 'equity', unit: 'USD / share' },
  { symbol: 'META', name: 'Meta Platforms', instrument: 'NASDAQ equity · META', yahooSymbol: 'META', category: 'equity', unit: 'USD / share' },
  { symbol: 'TSLA', name: 'Tesla', instrument: 'NASDAQ equity · TSLA', yahooSymbol: 'TSLA', category: 'equity', unit: 'USD / share' },
  { symbol: 'AMD', name: 'Advanced Micro Devices', instrument: 'NASDAQ equity · AMD', yahooSymbol: 'AMD', category: 'equity', unit: 'USD / share' },
  { symbol: 'BANKNIFTY', name: 'BANK NIFTY', instrument: 'NSE Nifty Bank Index', yahooSymbol: '^NSEBANK', category: 'index', unit: 'index points' },
  { symbol: 'FINNIFTY', name: 'NIFTY FINANCIAL SERVICES', instrument: 'NSE Nifty Financial Services Index', yahooSymbol: 'NIFTY_FIN_SERVICE.NS', category: 'index', unit: 'index points' },
  { symbol: 'SENSEX', name: 'S&P BSE SENSEX', instrument: 'BSE Sensex Index', yahooSymbol: '^BSESN', category: 'index', unit: 'index points' },
  { symbol: 'RELIANCE', name: 'Reliance Industries', instrument: 'NSE equity · RELIANCE', yahooSymbol: 'RELIANCE.NS', category: 'equity', unit: 'INR / share' },
  { symbol: 'HDFCBANK', name: 'HDFC Bank', instrument: 'NSE equity · HDFCBANK', yahooSymbol: 'HDFCBANK.NS', category: 'equity', unit: 'INR / share' },
  { symbol: 'ICICIBANK', name: 'ICICI Bank', instrument: 'NSE equity · ICICIBANK', yahooSymbol: 'ICICIBANK.NS', category: 'equity', unit: 'INR / share' },
  { symbol: 'INFY', name: 'Infosys', instrument: 'NSE equity · INFY', yahooSymbol: 'INFY.NS', category: 'equity', unit: 'INR / share' },
  { symbol: 'TCS', name: 'Tata Consultancy Services', instrument: 'NSE equity · TCS', yahooSymbol: 'TCS.NS', category: 'equity', unit: 'INR / share' },
  { symbol: 'BHARTIARTL', name: 'Bharti Airtel', instrument: 'NSE equity · BHARTIARTL', yahooSymbol: 'BHARTIARTL.NS', category: 'equity', unit: 'INR / share' },
  { symbol: 'SBIN', name: 'State Bank of India', instrument: 'NSE equity · SBIN', yahooSymbol: 'SBIN.NS', category: 'equity', unit: 'INR / share' },
  { symbol: 'LT', name: 'Larsen & Toubro', instrument: 'NSE equity · LT', yahooSymbol: 'LT.NS', category: 'equity', unit: 'INR / share' },
]

export const ANALYSIS_SYMBOLS = CHART_ASSETS.map(asset => asset.symbol)

const DAILY_OVERVIEW_ASSETS: AssetConfig[] = [
  { symbol: 'BTC', name: 'Bitcoin', instrument: 'Bitcoin / U.S. Dollar', yahooSymbol: 'BTC-USD' },
  { symbol: 'ETH', name: 'Ether', instrument: 'Ethereum / U.S. Dollar', yahooSymbol: 'ETH-USD' },
  { symbol: 'GOLD', name: 'Gold', instrument: 'COMEX Gold Futures', yahooSymbol: 'GC=F' },
  { symbol: 'SILVER', name: 'Silver', instrument: 'COMEX Silver Futures', yahooSymbol: 'SI=F' },
  { symbol: 'NIFTY50', name: 'NIFTY 50', instrument: 'NSE Nifty 50 Index', yahooSymbol: '^NSEI' },
  { symbol: 'BANKNIFTY', name: 'BANK NIFTY', instrument: 'NSE Bank Nifty Index', yahooSymbol: '^NSEBANK' },
]

const CACHE_TTL_MS = 60_000
const CHART_CACHE_TTL_MS: Record<AnalysisTimeframe, number> = {
  '1m': 5_000,
  '3m': 8_000,
  '5m': 10_000,
  '15m': 30_000,
  '30m': 45_000,
  '1h': 60_000,
  '4h': 90_000,
  '1d': 180_000,
  '1w': 300_000,
}
const CHART_STALE_TTL_MS = 10 * 60_000
const CHART_RETRY_DELAY_MS = 30_000

type ChartCacheEntry = {
  value: ChartMarketData
  expiresAt: number
  staleUntil: number
  retryAt?: number
}

const chartCache = new Map<string, ChartCacheEntry>()
const pendingCharts = new Map<string, Promise<ChartMarketData>>()
let cachedSnapshot: { value: TechnicalAnalysisSnapshot; expiresAt: number } | null = null
let pendingSnapshot: Promise<TechnicalAnalysisSnapshot> | null = null

function simpleMovingAverage(values: number[], period: number) {
  if (values.length < period) throw new Error('Insufficient candle history')
  const window = values.slice(-period)
  return window.reduce((sum, value) => sum + value, 0) / period
}

function relativeStrengthIndex(values: number[], period: number) {
  if (values.length <= period) throw new Error('Insufficient candle history')
  const recent = values.slice(-(period + 1))
  let gains = 0
  let losses = 0

  for (let index = 1; index < recent.length; index += 1) {
    const change = recent[index] - recent[index - 1]
    if (change > 0) gains += change
    else losses -= change
  }

  const averageGain = gains / period
  const averageLoss = losses / period
  if (averageLoss === 0) return averageGain === 0 ? 50 : 100
  return 100 - 100 / (1 + averageGain / averageLoss)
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

function macdValues(closes: number[]) {
  const fast = exponentialMovingAverage(closes, 12)
  const slow = exponentialMovingAverage(closes, 26)
  const macdLine: number[] = []

  for (let index = 0; index < closes.length; index += 1) {
    if (fast[index] !== null && slow[index] !== null) {
      macdLine.push((fast[index] as number) - (slow[index] as number))
    }
  }

  const signalLine = exponentialMovingAverage(macdLine, 9)
  const macd = macdLine[macdLine.length - 1]
  const signal = signalLine[signalLine.length - 1]
  if (macd == null || signal == null) throw new Error('Insufficient candle history')
  return { macd, signal }
}

async function fetchAsset(config: AssetConfig): Promise<TechnicalAsset> {
  const url = new URL(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(config.yahooSymbol)}`)
  url.searchParams.set('range', '3mo')
  url.searchParams.set('interval', '1d')

  const response = await fetch(url, {
    cache: 'no-store',
    headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0' },
    signal: AbortSignal.timeout(10_000),
  })
  if (!response.ok) throw new Error(`Market data provider returned ${response.status}`)

  const payload = (await response.json()) as YahooChartResponse
  const chart = payload.chart?.result?.[0]
  const quote = chart?.indicators?.quote?.[0]
  const timestamps = chart?.timestamp ?? []
  const closes = quote?.close ?? []
  const highs = quote?.high ?? []
  const lows = quote?.low ?? []
  const candles = timestamps.flatMap((timestamp, index) => {
    const close = closes[index]
    const high = highs[index]
    const low = lows[index]
    if (
      typeof close !== 'number' || !Number.isFinite(close) || close <= 0 ||
      typeof high !== 'number' || !Number.isFinite(high) ||
      typeof low !== 'number' || !Number.isFinite(low)
    ) return []
    return [{ timestamp, close, high, low }]
  })

  if (!chart || candles.length < 50) {
    throw new Error(payload.chart?.error?.description ?? `Not enough market history for ${config.symbol}`)
  }

  const meta = chart.meta ?? {}
  const candleCloses = candles.map(candle => candle.close)
  const lastCandle = candles[candles.length - 1]
  const previousClose = meta.chartPreviousClose ?? candles[candles.length - 2].close
  const price = meta.regularMarketPrice ?? lastCandle.close
  if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(previousClose) || previousClose <= 0) {
    throw new Error(`Invalid market quote for ${config.symbol}`)
  }

  const rsi14 = relativeStrengthIndex(candleCloses, 14)
  const sma20 = simpleMovingAverage(candleCloses, 20)
  const sma50 = simpleMovingAverage(candleCloses, 50)
  const { macd, signal } = macdValues(candleCloses)
  const recentCandles = candles.slice(-20)
  const lows20 = recentCandles.map(candle => candle.low)
  const highs20 = recentCandles.map(candle => candle.high)
  const support20d = Math.min(...lows20)
  const resistance20d = Math.max(...highs20)
  const trend: MarketTrend = price > sma20 && sma20 > sma50
    ? 'Bullish'
    : price < sma20 && sma20 < sma50
      ? 'Bearish'
      : 'Mixed'
  const marketTimestamp = meta.regularMarketTime ?? lastCandle.timestamp
  const longConfirmed = trend === 'Bullish' && macd >= signal && rsi14 < 70 && price > support20d
  const shortConfirmed = trend === 'Bearish' && macd < signal && rsi14 > 30 && price < resistance20d
  const bias: TechnicalAsset['tradePlan']['bias'] = longConfirmed
    ? 'Long scenario'
    : shortConfirmed
      ? 'Short scenario'
      : 'No clear setup'
  const entry = bias === 'No clear setup' ? null : price
  const stopLoss = bias === 'Long scenario' ? support20d : bias === 'Short scenario' ? resistance20d : null
  const risk = entry !== null && stopLoss !== null ? Math.abs(entry - stopLoss) : 0
  const targets: [number, number, number] | null = risk > 0
    ? bias === 'Long scenario'
      ? [entry! + risk, entry! + risk * 2, entry! + risk * 3]
      : [entry! - risk, entry! - risk * 2, entry! - risk * 3]
    : null
  const reason = bias === 'Long scenario'
    ? `Price is above the 20-day and 50-day averages, MACD is bullish, and RSI (${rsi14.toFixed(1)}) is not overbought; the 20-day low is used as the scenario invalidation level.`
    : bias === 'Short scenario'
      ? `Price is below the 20-day and 50-day averages, MACD is bearish, and RSI (${rsi14.toFixed(1)}) is not oversold; the 20-day high is used as the scenario invalidation level.`
      : `Trend, MACD, and RSI do not currently align for a directional setup (trend: ${trend.toLowerCase()}, MACD: ${macd >= signal ? 'bullish' : 'bearish'}, RSI: ${rsi14.toFixed(1)}).`

  return {
    symbol: config.symbol,
    tradePlan: { bias, entry, stopLoss, targets, reason },
    name: config.name,
    instrument: config.instrument,
    price,
    currency: meta.currency ?? 'USD',
    dailyChangePercent: ((price - previousClose) / previousClose) * 100,
    marketTime: new Date(marketTimestamp * 1000).toISOString(),
    trend,
    rsi14,
    rsiSignal: rsi14 >= 70 ? 'Overbought' : rsi14 <= 30 ? 'Oversold' : 'Neutral',
    sma20,
    sma50,
    macd,
    macdSignal: signal,
    macdDirection: macd >= signal ? 'Bullish' : 'Bearish',
    support20d,
    resistance20d,
  }
}

async function buildSnapshot(): Promise<TechnicalAnalysisSnapshot> {
  const assets = await Promise.all(DAILY_OVERVIEW_ASSETS.map(fetchAsset))
  return {
    source: 'Yahoo Finance',
    timeframe: '3 months · daily candles',
    updatedAt: new Date().toISOString(),
    assets,
  }
}

export async function getTechnicalAnalysisSnapshot(): Promise<TechnicalAnalysisSnapshot> {
  const now = Date.now()
  if (cachedSnapshot && cachedSnapshot.expiresAt > now) return cachedSnapshot.value
  if (pendingSnapshot) return pendingSnapshot

  const request = buildSnapshot()
  pendingSnapshot = request
  try {
    const snapshot = await request
    cachedSnapshot = { value: snapshot, expiresAt: Date.now() + CACHE_TTL_MS }
    return snapshot
  } finally {
    if (pendingSnapshot === request) pendingSnapshot = null
  }
}

export function isAnalysisTimeframe(value: unknown): value is AnalysisTimeframe {
  return typeof value === 'string' && Object.hasOwn(TIMEFRAMES, value)
}

export function getAnalysisAsset(symbol: unknown) {
  return CHART_ASSETS.find(asset => asset.symbol === symbol) ?? null
}

export function getGiniMarketAsset(value: unknown): AssetConfig | null {
  if (typeof value !== 'string') return null
  const symbol = value.trim().toUpperCase()
  if (!/^(?:\^)?[A-Z0-9][A-Z0-9.^=-]{0,31}$/.test(symbol)) return null

  const knownAsset = CHART_ASSETS.find(asset => asset.symbol === symbol)
  if (knownAsset) return knownAsset

  return {
    symbol,
    name: symbol,
    instrument: `Yahoo Finance ticker ${symbol}`,
    yahooSymbol: symbol,
    category: symbol.endsWith('-USD') ? 'crypto' : symbol.startsWith('^') ? 'index' : 'equity',
  }
}

async function fetchChartMarketData(symbol: string, timeframe: AnalysisTimeframe): Promise<ChartMarketData> {
  const asset = getGiniMarketAsset(symbol)
  if (!asset) throw new Error('Unsupported market symbol')
  const config = TIMEFRAMES[timeframe]
  const url = new URL(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(asset.yahooSymbol)}`)
  url.searchParams.set('range', config.range)
  url.searchParams.set('interval', config.interval)

  const response = await fetch(url, {
    cache: 'no-store',
    headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0' },
    signal: AbortSignal.timeout(12_000),
  })
  if (!response.ok) throw new Error(`Market data provider returned ${response.status}`)

  const payload = (await response.json()) as YahooChartResponse
  const chart = payload.chart?.result?.[0]
  const quote = chart?.indicators?.quote?.[0]
  if (!chart || !quote) throw new Error(payload.chart?.error?.description ?? `No chart data for ${asset.symbol}`)

  const candles: MarketCandle[] = (chart.timestamp ?? []).flatMap((time, index) => {
    const open = quote.open?.[index]
    const high = quote.high?.[index]
    const low = quote.low?.[index]
    const close = quote.close?.[index]
    const volume = quote.volume?.[index] ?? 0
    if ([open, high, low, close].some(value => typeof value !== 'number' || !Number.isFinite(value))) return []
    if ((open as number) <= 0 || (high as number) <= 0 || (low as number) <= 0 || (close as number) <= 0) return []
    return [{ time, open: open as number, high: high as number, low: low as number, close: close as number, volume: typeof volume === 'number' && Number.isFinite(volume) ? volume : 0 }]
  })

  const normalizedCandles = config.aggregateSeconds
    ? aggregateCandles(candles, config.aggregateSeconds)
    : candles
  if (normalizedCandles.length < 20) throw new Error(`Not enough ${config.label} candles for ${asset.symbol}`)

  const meta = chart.meta
  const livePrice = meta?.regularMarketPrice
  const marketTime = meta?.regularMarketTime
  if (
    typeof livePrice !== 'number' || !Number.isFinite(livePrice) || livePrice <= 0 ||
    typeof marketTime !== 'number' || !Number.isFinite(marketTime) || marketTime <= 0
  ) {
    throw new Error(`Live market quote unavailable for ${asset.symbol}`)
  }

  return {
    symbol: asset.symbol,
    name: asset.name,
    instrument: asset.instrument,
    providerSymbol: asset.yahooSymbol,
    category: asset.category ?? 'crypto',
    unit: asset.unit ?? null,
    timeframe,
    candles: normalizedCandles.slice(-1500),
    livePrice,
    marketTime,
    source: 'Yahoo Finance',
    currency: meta?.currency ?? 'USD',
    updatedAt: new Date().toISOString(),
  }
}

function aggregateCandles(candles: MarketCandle[], periodSeconds: number): MarketCandle[] {
  const groups = new Map<number, MarketCandle[]>()
  for (const candle of candles) {
    const bucket = Math.floor(candle.time / periodSeconds) * periodSeconds
    const group = groups.get(bucket) ?? []
    group.push(candle)
    groups.set(bucket, group)
  }
  return Array.from(groups.entries()).map(([time, group]) => ({
    time,
    open: group[0].open,
    high: Math.max(...group.map(candle => candle.high)),
    low: Math.min(...group.map(candle => candle.low)),
    close: group[group.length - 1].close,
    volume: group.reduce((sum, candle) => sum + candle.volume, 0),
  }))
}

export async function getChartMarketData(symbol: string, timeframe: AnalysisTimeframe): Promise<ChartMarketData> {
  const key = `${symbol}:${timeframe}`
  const now = Date.now()
  const cached = chartCache.get(key)

  if (cached && cached.expiresAt > now) return cached.value
  if (cached && cached.staleUntil > now && cached.retryAt && cached.retryAt > now) {
    return { ...cached.value, isStale: true }
  }

  const pending = pendingCharts.get(key)
  if (pending) return pending

  const request = fetchChartMarketData(symbol, timeframe)
  pendingCharts.set(key, request)
  try {
    const value = await request
    chartCache.set(key, {
      value,
      expiresAt: Date.now() + CHART_CACHE_TTL_MS[timeframe],
      staleUntil: Date.now() + CHART_CACHE_TTL_MS[timeframe] + CHART_STALE_TTL_MS,
    })
    return value
  } catch (error) {
    const previous = chartCache.get(key)
    if (previous && previous.staleUntil > Date.now()) {
      previous.retryAt = Date.now() + CHART_RETRY_DELAY_MS
      return { ...previous.value, isStale: true }
    }
    throw error
  } finally {
    if (pendingCharts.get(key) === request) pendingCharts.delete(key)
  }
}
