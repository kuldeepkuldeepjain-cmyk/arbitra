import { NextResponse } from 'next/server'
import { getSignedInUserId, getUpstoxAccessToken } from '@/lib/upstox-session'
import { JugaadServiceError, requestJugaadService } from '@/lib/jugaad-data-service'

export const dynamic = 'force-dynamic'

const noStore = { 'Cache-Control': 'private, no-store, max-age=0' }
const UPSTOX_API = 'https://api.upstox.com'
const MAX_CANDIDATES = 8

type ScreenedStock = {
  symbol: string
  lastPrice: number | null
  percentChange: number | null
  volume: number | null
  value: number | null
}

type NSEScreening = {
  gainers: ScreenedStock[]
  mostActiveValue: ScreenedStock[]
  mostActiveVolume: ScreenedStock[]
}

type Candle = { timestamp: number; open: number; high: number; low: number; close: number; volume: number }
type UpstoxResult = { status: number | null; payload: unknown | null }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function finiteNumber(value: unknown) {
  const number = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : Number.NaN
  return Number.isFinite(number) ? number : null
}

function readCandles(payload: unknown): Candle[] {
  const data = isRecord(payload) && isRecord(payload.data) ? payload.data : null
  if (!data || !Array.isArray(data.candles)) return []

  return data.candles.flatMap((entry): Candle[] => {
    if (!Array.isArray(entry) || entry.length < 6 || typeof entry[0] !== 'string') return []
    const timestamp = Date.parse(entry[0])
    const [open, high, low, close, volume] = entry.slice(1, 6).map(finiteNumber)
    if (!Number.isFinite(timestamp) || open === null || high === null || low === null || close === null || volume === null || close <= 0 || volume < 0) return []
    return [{ timestamp, open, high, low, close, volume }]
  }).sort((left, right) => left.timestamp - right.timestamp)
}

async function fetchUpstoxJson(url: URL, token: string): Promise<UpstoxResult> {
  try {
    const response = await fetch(url, {
      headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(8_000),
    })
    return { status: response.status, payload: response.ok ? await response.json().catch(() => null) : null }
  } catch {
    return { status: null, payload: null }
  }
}

function getCandidateStocks(screening: NSEScreening) {
  const bySymbol = new Map<string, ScreenedStock>()
  for (const stock of [...screening.gainers, ...screening.mostActiveValue, ...screening.mostActiveVolume]) {
    const symbol = typeof stock.symbol === 'string' ? stock.symbol.trim().toUpperCase() : ''
    if (!/^[A-Z0-9][A-Z0-9&.-]{0,24}$/.test(symbol) || !Number.isFinite(stock.lastPrice) || (stock.lastPrice ?? 0) <= 0 || (stock.percentChange ?? 0) <= 0) continue
    const existing = bySymbol.get(symbol)
    if (!existing || (stock.value ?? 0) > (existing.value ?? 0)) bySymbol.set(symbol, { ...stock, symbol })
  }
  return [...bySymbol.values()]
    .sort((left, right) => (right.percentChange ?? 0) - (left.percentChange ?? 0) || (right.value ?? 0) - (left.value ?? 0))
    .slice(0, MAX_CANDIDATES)
}

function indiaDate(timestamp: number) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(timestamp)
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]))
  return `${values.year}-${values.month}-${values.day}`
}

function ema(values: number[], period: number) {
  const multiplier = 2 / (period + 1)
  return values.reduce((result, value, index) => {
    result.push(index === 0 ? value : value * multiplier + result[index - 1] * (1 - multiplier))
    return result
  }, [] as number[]).at(-1) ?? null
}

function evaluateSetup(stock: ScreenedStock, instrumentKey: string, candles: Candle[], livePrice: number | null, now: number) {
  if (candles.length < 22) return null
  const completedCandles = candles.slice(0, -1)
  const signalCandle = completedCandles.at(-1)!
  if (indiaDate(signalCandle.timestamp) !== indiaDate(now) || signalCandle.timestamp > now + 60_000 || now - signalCandle.timestamp > 15 * 60_000) return null

  const price = livePrice && livePrice > 0 ? livePrice : stock.lastPrice
  if (!price || price <= 0) return null

  const typicalVolume = completedCandles.reduce((total, candle) => total + ((candle.high + candle.low + candle.close) / 3) * candle.volume, 0)
  const totalVolume = completedCandles.reduce((total, candle) => total + candle.volume, 0)
  if (totalVolume <= 0) return null
  const vwap = typicalVolume / totalVolume
  const closes = completedCandles.map(candle => candle.close)
  const ema9 = ema(closes, 9)
  const ema20 = ema(closes, 20)
  const momentumBase = closes.at(-4)
  const momentumPercent = momentumBase ? ((signalCandle.close - momentumBase) / momentumBase) * 100 : Number.NEGATIVE_INFINITY
  const referenceVolumes = completedCandles.slice(-21, -1).map(candle => candle.volume)
  const averageVolume20 = referenceVolumes.length === 20 ? referenceVolumes.reduce((sum, volume) => sum + volume, 0) / 20 : 0
  const relativeVolume20 = averageVolume20 > 0 ? signalCandle.volume / averageVolume20 : 0
  if (
    ema9 === null || ema20 === null || ema9 <= ema20 || signalCandle.close <= ema9 || price <= vwap ||
    momentumPercent < 0.15 || relativeVolume20 < 1.25
  ) return null

  const recent = completedCandles.slice(-15)
  const trueRanges = recent.slice(1).map((candle, index) => {
    const previousClose = recent[index].close
    return Math.max(candle.high - candle.low, Math.abs(candle.high - previousClose), Math.abs(candle.low - previousClose))
  })
  if (trueRanges.length < 14) return null
  const atr = trueRanges.reduce((sum, value) => sum + value, 0) / trueRanges.length
  const recentLow = Math.min(...completedCandles.slice(-6).map(candle => candle.low))
  const stopLoss = Math.min(recentLow, price - atr * 0.8)
  const risk = price - stopLoss
  const riskPercent = (risk / price) * 100
  if (risk <= 0 || riskPercent < 0.25 || riskPercent > 1.5) return null

  return {
    symbol: stock.symbol,
    entry: price,
    stopLoss,
    target: price + risk * 1.5,
    riskPercent,
    dayChangePercent: stock.percentChange,
    momentumPercent,
    relativeVolume20,
    vwap,
    latestCandleAt: new Date(signalCandle.timestamp).toISOString(),
  }
}

async function scanStock(stock: ScreenedStock, token: string, now: number) {
  const searchUrl = new URL(`${UPSTOX_API}/v2/instruments/search`)
  searchUrl.searchParams.set('query', stock.symbol)
  const search = await fetchUpstoxJson(searchUrl, token)
  if (search.status === 401 || search.status === 403) return { unauthorized: true as const, idea: null }
  if (!search.payload) return { unauthorized: false as const, idea: null }

  const data = isRecord(search.payload) && 'data' in search.payload ? search.payload.data : search.payload
  const matches = Array.isArray(data) ? data.filter(isRecord) : []
  const instrument = matches.find(entry => {
    const symbol = typeof entry.trading_symbol === 'string' ? entry.trading_symbol : entry.symbol
    const key = typeof entry.instrument_key === 'string' ? entry.instrument_key : ''
    const exchange = typeof entry.exchange === 'string' ? entry.exchange.toUpperCase() : ''
    return typeof symbol === 'string' && symbol.toUpperCase() === stock.symbol && key.startsWith('NSE_EQ|') && (!exchange || exchange.startsWith('NSE'))
  })
  const instrumentKey = typeof instrument?.instrument_key === 'string' ? instrument.instrument_key : null
  if (!instrumentKey) return { unauthorized: false as const, idea: null }

  const encodedInstrument = encodeURIComponent(instrumentKey)
  const candleUrl = new URL(`${UPSTOX_API}/v3/historical-candle/intraday/${encodedInstrument}/minutes/5`)
  const quoteUrl = new URL(`${UPSTOX_API}/v3/market-quote/quotes`)
  quoteUrl.searchParams.set('instrument_key', instrumentKey)
  const [candleResult, quoteResult] = await Promise.all([
    fetchUpstoxJson(candleUrl, token),
    fetchUpstoxJson(quoteUrl, token),
  ])
  if ([candleResult.status, quoteResult.status].some(status => status === 401 || status === 403)) return { unauthorized: true as const, idea: null }

  const quoteData = isRecord(quoteResult.payload) && isRecord(quoteResult.payload.data) ? quoteResult.payload.data : null
  const rawQuote = quoteData && isRecord(quoteData[instrumentKey]) ? quoteData[instrumentKey] : quoteData ? Object.values(quoteData).find(isRecord) : undefined
  const livePrice = isRecord(rawQuote) ? finiteNumber(rawQuote.last_price) : null
  const candles = readCandles(candleResult.payload)
  return { unauthorized: false as const, idea: evaluateSetup(stock, instrumentKey, candles, livePrice, now) }
}

export async function POST() {
  const userId = await getSignedInUserId()
  if (!userId) return NextResponse.json({ code: 'unauthorized', error: 'Sign in to run the intraday scan.' }, { status: 401, headers: noStore })

  const token = await getUpstoxAccessToken(userId)
  if (!token) return NextResponse.json({ code: 'connect_required', error: 'Connect Upstox to scan fresh intraday candles.' }, { status: 401, headers: noStore })

  try {
    const screening = await requestJugaadService<NSEScreening>('v1/screening')
    const candidates = getCandidateStocks(screening)
    const now = Date.now()
    const results = await Promise.all(candidates.map(stock => scanStock(stock, token, now)))
    if (results.some(result => result.unauthorized)) {
      return NextResponse.json({ code: 'upstox_session_expired', error: 'Reconnect Upstox to scan current intraday candles.' }, { status: 401, headers: noStore })
    }
    const ideas = results.flatMap(result => result.idea ? [result.idea] : [])
    return NextResponse.json({ ideas, scannedAt: new Date(now).toISOString(), scannedCount: candidates.length }, { headers: noStore })
  } catch (error) {
    if (error instanceof JugaadServiceError) {
      return NextResponse.json({ code: error.code, error: error.message }, { status: error.status, headers: noStore })
    }
    console.error('[nse-intraday-suggestions] scan failed:', error)
    return NextResponse.json({ code: 'service_unavailable', error: 'The intraday scan is temporarily unavailable.' }, { status: 502, headers: noStore })
  }
}
