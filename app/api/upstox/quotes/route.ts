import { NextResponse } from 'next/server'
import { getSignedInUserId, getUpstoxAccessToken } from '@/lib/upstox-session'
import { UPSTOX_INDEX_UNIVERSES, type UpstoxIndexUniverse } from '@/lib/upstox-instruments'

export const dynamic = 'force-dynamic'

function finiteNumber(value: unknown) {
  const parsed = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : Number.NaN
  return Number.isFinite(parsed) ? parsed : null
}

export async function GET(request: Request) {
  const userId = await getSignedInUserId()
  if (!userId) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })

  const token = await getUpstoxAccessToken(userId)
  if (!token) return NextResponse.json({ error: 'connect_required' }, { status: 401 })

  const universe = new URL(request.url).searchParams.get('universe') as UpstoxIndexUniverse | null
  if (!universe || !Object.hasOwn(UPSTOX_INDEX_UNIVERSES, universe)) {
    return NextResponse.json({ error: 'unsupported_universe' }, { status: 400 })
  }

  const instrument = UPSTOX_INDEX_UNIVERSES[universe]
  const apiUrl = new URL('https://api.upstox.com/v3/market-quote/quotes')
  apiUrl.searchParams.set('instrument_key', instrument.instrumentKey)

  try {
    const response = await fetch(apiUrl, {
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    })
    if (response.status === 401 || response.status === 403) {
      return NextResponse.json({ error: 'upstox_session_expired' }, { status: 401 })
    }
    if (!response.ok) {
      return NextResponse.json({ error: 'quote_unavailable' }, { status: response.status === 429 ? 429 : 502 })
    }

    const payload = await response.json() as {
      data?: Record<string, {
        last_price?: unknown
        net_change?: unknown
        percent_change?: unknown
        volume?: unknown
        ohlc?: { open?: unknown; high?: unknown; low?: unknown; close?: unknown }
      }>
    }
    const rawQuote = payload.data ? Object.values(payload.data)[0] : undefined
    const lastPrice = finiteNumber(rawQuote?.last_price)
    if (!rawQuote || lastPrice === null || lastPrice <= 0) {
      return NextResponse.json({ error: 'quote_unavailable' }, { status: 502 })
    }

    return NextResponse.json({
      instrumentKey: instrument.instrumentKey,
      symbol: instrument.label,
      lastPrice,
      netChange: finiteNumber(rawQuote.net_change),
      percentChange: finiteNumber(rawQuote.percent_change),
      volume: finiteNumber(rawQuote.volume),
      ohlc: {
        open: finiteNumber(rawQuote.ohlc?.open),
        high: finiteNumber(rawQuote.ohlc?.high),
        low: finiteNumber(rawQuote.ohlc?.low),
        close: finiteNumber(rawQuote.ohlc?.close),
      },
      fetchedAt: new Date().toISOString(),
    }, { headers: { 'Cache-Control': 'private, no-store, max-age=0' } })
  } catch {
    return NextResponse.json({ error: 'quote_unavailable' }, { status: 502 })
  }
}
