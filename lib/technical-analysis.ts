export type MarketTrend = 'Bullish' | 'Bearish' | 'Mixed'

export type TechnicalAsset = {
  symbol: string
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

type AssetConfig = {
  symbol: string
  name: string
  instrument: string
  yahooSymbol: string
}

type Candle = { timestamp: number; close: number; high: number; low: number }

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
          close?: Array<number | null>
          high?: Array<number | null>
          low?: Array<number | null>
        }>
      }
    }>
    error?: { description?: string | null }
  }
}

const ASSETS: AssetConfig[] = [
  { symbol: 'BTC', name: 'Bitcoin', instrument: 'Bitcoin / U.S. Dollar', yahooSymbol: 'BTC-USD' },
  { symbol: 'ETH', name: 'Ether', instrument: 'Ethereum / U.S. Dollar', yahooSymbol: 'ETH-USD' },
  { symbol: 'GOLD', name: 'Gold', instrument: 'COMEX Gold Futures', yahooSymbol: 'GC=F' },
]

const CACHE_TTL_MS = 60_000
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
  const trend: MarketTrend = price > sma20 && sma20 > sma50
    ? 'Bullish'
    : price < sma20 && sma20 < sma50
      ? 'Bearish'
      : 'Mixed'
  const marketTimestamp = meta.regularMarketTime ?? lastCandle.timestamp

  return {
    symbol: config.symbol,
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
    support20d: Math.min(...lows20),
    resistance20d: Math.max(...highs20),
  }
}

async function buildSnapshot(): Promise<TechnicalAnalysisSnapshot> {
  const assets = await Promise.all(ASSETS.map(fetchAsset))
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
