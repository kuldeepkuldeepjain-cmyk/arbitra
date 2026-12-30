'use server'

import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { tradeJournalEntries, tradingPriceAlerts } from '@/lib/db/schema'
import { runSmaCrossoverBacktest } from '@/lib/backtest'
import { isAdvancedTradingMarket, toBinanceMarketSymbol } from '@/lib/advanced-trading'
import { and, desc, eq } from 'drizzle-orm'
import { headers } from 'next/headers'
import type { MarketCandle } from '@/lib/technical-analysis'

const BACKTEST_TIMEFRAMES = ['1h', '4h', '1d'] as const
const MAX_ACTIVE_ALERTS = 20
const JOURNAL_PAGE_SIZE = 50

type AlertDirection = 'above' | 'below'
type JournalSide = 'long' | 'short'
type BacktestTimeframe = (typeof BACKTEST_TIMEFRAMES)[number]

async function getUserId() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user?.id) throw new Error('Unauthorized')
  return session.user.id
}

function requirePositiveNumber(value: unknown, label: string, maximum = 1_000_000_000_000) {
  const number = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(number) || number <= 0 || number > maximum) {
    throw new Error(`${label} must be a positive, valid number.`)
  }
  return number
}

async function fetchBinanceJson<T>(path: string, params: URLSearchParams): Promise<T> {
  const hosts = ['https://api.binance.com', 'https://api.binance.us']
  for (const host of hosts) {
    try {
      const response = await fetch(`${host}${path}?${params.toString()}`, {
        signal: AbortSignal.timeout(8000),
        cache: 'no-store',
      })
      if (response.ok) return await response.json() as T
    } catch {
      continue
    }
  }
  throw new Error('Public market data is temporarily unavailable. Try again shortly.')
}

export async function getPriceAlerts() {
  const userId = await getUserId()
  return db
    .select()
    .from(tradingPriceAlerts)
    .where(and(eq(tradingPriceAlerts.userId, userId), eq(tradingPriceAlerts.status, 'active')))
    .orderBy(desc(tradingPriceAlerts.createdAt))
    .limit(MAX_ACTIVE_ALERTS)
}

export async function refreshPriceAlerts() {
  const userId = await getUserId()
  const activeAlerts = await db
    .select({
      id: tradingPriceAlerts.id,
      symbol: tradingPriceAlerts.symbol,
      direction: tradingPriceAlerts.direction,
      targetPrice: tradingPriceAlerts.targetPrice,
    })
    .from(tradingPriceAlerts)
    .where(and(eq(tradingPriceAlerts.userId, userId), eq(tradingPriceAlerts.status, 'active')))
    .orderBy(desc(tradingPriceAlerts.createdAt))
    .limit(MAX_ACTIVE_ALERTS)

  const latestPrices: Record<string, number> = {}
  if (activeAlerts.length) {
    const binanceSymbols = [...new Set(activeAlerts.map(alert => {
      if (!isAdvancedTradingMarket(alert.symbol)) return null
      return toBinanceMarketSymbol(alert.symbol)
    }).filter((symbol): symbol is string => Boolean(symbol)))]

    if (binanceSymbols.length) {
      const params = new URLSearchParams({ symbols: JSON.stringify(binanceSymbols) })
      const prices = await fetchBinanceJson<Array<{ symbol: string; price: string }>>('/api/v3/ticker/price', params)
      for (const price of prices) {
        const pair = `${price.symbol.slice(0, -4)}/USDT`
        const parsed = Number(price.price)
        if (isAdvancedTradingMarket(pair) && Number.isFinite(parsed) && parsed > 0) latestPrices[pair] = parsed
      }
    }

    for (const alert of activeAlerts) {
      const currentPrice = latestPrices[alert.symbol]
      const targetPrice = Number(alert.targetPrice)
      const isTriggered = alert.direction === 'above' ? currentPrice >= targetPrice : currentPrice <= targetPrice
      if (Number.isFinite(currentPrice) && isTriggered) {
        await db.update(tradingPriceAlerts)
          .set({ status: 'triggered', triggeredAt: new Date(), updatedAt: new Date() })
          .where(and(
            eq(tradingPriceAlerts.id, alert.id),
            eq(tradingPriceAlerts.userId, userId),
            eq(tradingPriceAlerts.status, 'active'),
          ))
      }
    }
  }

  const alerts = await db
    .select()
    .from(tradingPriceAlerts)
    .where(eq(tradingPriceAlerts.userId, userId))
    .orderBy(desc(tradingPriceAlerts.createdAt))
    .limit(40)

  return { alerts, latestPrices, checkedAt: new Date().toISOString() }
}

export async function createPriceAlert(input: { symbol: string; direction: AlertDirection; targetPrice: number }) {
  const userId = await getUserId()
  if (!input || !isAdvancedTradingMarket(input.symbol)) throw new Error('Choose a supported market pair.')
  if (input.direction !== 'above' && input.direction !== 'below') throw new Error('Choose whether the alert is above or below the target.')
  const targetPrice = requirePositiveNumber(input.targetPrice, 'Target price')

  const currentAlerts = await db
    .select({ id: tradingPriceAlerts.id })
    .from(tradingPriceAlerts)
    .where(and(eq(tradingPriceAlerts.userId, userId), eq(tradingPriceAlerts.status, 'active')))
    .limit(MAX_ACTIVE_ALERTS)
  if (currentAlerts.length >= MAX_ACTIVE_ALERTS) throw new Error(`You can keep up to ${MAX_ACTIVE_ALERTS} active alerts.`)

  const [alert] = await db.insert(tradingPriceAlerts).values({
    userId,
    symbol: input.symbol,
    direction: input.direction,
    targetPrice: String(targetPrice),
    status: 'active',
    updatedAt: new Date(),
  }).returning()
  return alert
}

export async function cancelPriceAlert(id: number) {
  const userId = await getUserId()
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error('Invalid alert.')
  await db.update(tradingPriceAlerts)
    .set({ status: 'cancelled', updatedAt: new Date() })
    .where(and(
      eq(tradingPriceAlerts.id, id),
      eq(tradingPriceAlerts.userId, userId),
      eq(tradingPriceAlerts.status, 'active'),
    ))
  return { ok: true }
}

export async function getTradeJournalEntries() {
  const userId = await getUserId()
  return db
    .select()
    .from(tradeJournalEntries)
    .where(eq(tradeJournalEntries.userId, userId))
    .orderBy(desc(tradeJournalEntries.tradedAt))
    .limit(JOURNAL_PAGE_SIZE)
}

export async function createTradeJournalEntry(input: {
  symbol: string
  side: JournalSide
  quantity: number
  entryPrice: number
  exitPrice?: number | null
  fees: number
  note: string
}) {
  const userId = await getUserId()
  if (!input || !isAdvancedTradingMarket(input.symbol)) throw new Error('Choose a supported market pair.')
  if (input.side !== 'long' && input.side !== 'short') throw new Error('Choose a valid position direction.')
  const quantity = requirePositiveNumber(input.quantity, 'Quantity', 1_000_000_000)
  const entryPrice = requirePositiveNumber(input.entryPrice, 'Entry price')
  const exitPrice = input.exitPrice == null || input.exitPrice === 0
    ? null
    : requirePositiveNumber(input.exitPrice, 'Exit price')
  const fees = input.fees == null || input.fees === 0 ? 0 : requirePositiveNumber(input.fees, 'Fees', 1_000_000_000)
  const note = typeof input.note === 'string' ? input.note.trim() : ''
  if (note.length > 1000) throw new Error('Journal notes must be 1,000 characters or fewer.')

  const [entry] = await db.insert(tradeJournalEntries).values({
    userId,
    symbol: input.symbol,
    side: input.side,
    quantity: String(quantity),
    entryPrice: String(entryPrice),
    exitPrice: exitPrice == null ? null : String(exitPrice),
    fees: String(fees),
    note,
  }).returning()
  return entry
}

export async function deleteTradeJournalEntry(id: number) {
  const userId = await getUserId()
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error('Invalid journal entry.')
  await db.delete(tradeJournalEntries)
    .where(and(eq(tradeJournalEntries.id, id), eq(tradeJournalEntries.userId, userId)))
  return { ok: true }
}

export async function getPublicOrderBook(symbol: string) {
  await getUserId()
  if (!isAdvancedTradingMarket(symbol)) throw new Error('Choose a supported market pair.')
  const params = new URLSearchParams({ symbol: toBinanceMarketSymbol(symbol), limit: '20' })
  const book = await fetchBinanceJson<{ bids: [string, string][]; asks: [string, string][] }>('/api/v3/depth', params)
  const toLevels = (levels: [string, string][]) => levels.map(([price, quantity]) => ({
    price: Number(price),
    quantity: Number(quantity),
    notional: Number(price) * Number(quantity),
  })).filter(level => Number.isFinite(level.price) && Number.isFinite(level.quantity) && level.price > 0 && level.quantity > 0)
  const bids = toLevels(book.bids).slice(0, 10)
  const asks = toLevels(book.asks).slice(0, 10)
  if (!bids.length || !asks.length) throw new Error('The exchange returned an incomplete order book.')

  const bestBid = bids[0].price
  const bestAsk = asks[0].price
  const bidNotional = bids.reduce((total, level) => total + level.notional, 0)
  const askNotional = asks.reduce((total, level) => total + level.notional, 0)
  const midPrice = (bestBid + bestAsk) / 2
  const largestBid = bids.reduce((largest, level) => level.notional > largest.notional ? level : largest, bids[0])
  const largestAsk = asks.reduce((largest, level) => level.notional > largest.notional ? level : largest, asks[0])

  return {
    symbol,
    bids,
    asks,
    bestBid,
    bestAsk,
    midPrice,
    spreadPct: (bestAsk - bestBid) / midPrice * 100,
    bidNotional,
    askNotional,
    imbalancePct: (bidNotional + askNotional) > 0 ? bidNotional / (bidNotional + askNotional) * 100 : 50,
    largestBid,
    largestAsk,
    updatedAt: new Date().toISOString(),
  }
}

export async function runPublicMarketBacktest(symbol: string, timeframe: BacktestTimeframe) {
  await getUserId()
  if (!isAdvancedTradingMarket(symbol)) throw new Error('Choose a supported market pair.')
  if (!BACKTEST_TIMEFRAMES.includes(timeframe)) throw new Error('Choose a supported backtest timeframe.')

  const params = new URLSearchParams({ symbol: toBinanceMarketSymbol(symbol), interval: timeframe, limit: '500' })
  const rows = await fetchBinanceJson<unknown[][]>('/api/v3/klines', params)
  const candles: MarketCandle[] = rows.flatMap(row => {
    if (row.length < 6) return []
    const time = Number(row[0])
    const open = Number(row[1])
    const high = Number(row[2])
    const low = Number(row[3])
    const close = Number(row[4])
    const volume = Number(row[5])
    if (![time, open, high, low, close, volume].every(Number.isFinite) || close <= 0) return []
    return [{ time: Math.floor(time / 1000), open, high, low, close, volume }]
  })
  if (candles.length < 51) throw new Error('Not enough public candle history to run this backtest.')
  return runSmaCrossoverBacktest({ symbol, timeframe, candles })
}
