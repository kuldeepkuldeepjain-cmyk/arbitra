import { NextResponse } from 'next/server'
import { getSignedInUserId } from '@/lib/upstox-session'
import { JugaadServiceError, requestJugaadService } from '@/lib/jugaad-data-service'
import { consumeNseQuoteBudget } from '@/lib/nse-quote-rate-limit'

export const dynamic = 'force-dynamic'

const noStore = { 'Cache-Control': 'private, no-store, max-age=0' }

type NSEQuote = {
  symbol: string
  companyName: string | null
  lastPrice: number | null
  change: number | null
  percentChange: number | null
  open: number | null
  high: number | null
  low: number | null
  previousClose: number | null
  vwap: number | null
  volume: number | null
  value: number | null
  fetchedAt: string
}

function isNSEQuote(value: unknown): value is NSEQuote {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const record = value as Record<string, unknown>
  const numericFields = ['lastPrice', 'change', 'percentChange', 'open', 'high', 'low', 'previousClose', 'vwap', 'volume', 'value']
  return typeof record.symbol === 'string' &&
    (record.companyName === null || typeof record.companyName === 'string') &&
    typeof record.fetchedAt === 'string' && Number.isFinite(Date.parse(record.fetchedAt)) &&
    numericFields.every(field => record[field] === null || (typeof record[field] === 'number' && Number.isFinite(record[field])))
}

export async function GET(request: Request) {
  const userId = await getSignedInUserId()
  if (!userId) return NextResponse.json({ code: 'unauthorized', error: 'Sign in to view market data.' }, { status: 401, headers: noStore })

  const { searchParams } = new URL(request.url)
  const rawSymbol = searchParams.get('symbol')
  const symbol = rawSymbol?.trim().toUpperCase() ?? ''
  if (!/^[A-Z0-9][A-Z0-9&.-]{0,24}$/.test(symbol)) {
    return NextResponse.json({ code: 'invalid_symbol', error: 'Enter a valid NSE equity symbol.' }, { status: 400, headers: noStore })
  }

  let rateLimit: Awaited<ReturnType<typeof consumeNseQuoteBudget>>
  try {
    rateLimit = await consumeNseQuoteBudget(userId)
  } catch {
    console.error('[nse-quote] rate limiter unavailable')
    return NextResponse.json({ code: 'rate_limit_unavailable', error: 'Market data is temporarily unavailable.' }, { status: 503, headers: noStore })
  }
  if (!rateLimit.allowed) {
    return NextResponse.json(
      { code: 'rate_limited', error: 'Too many quote requests. Try again shortly.' },
      { status: 429, headers: { ...noStore, 'Retry-After': String(rateLimit.retryAfterSeconds) } },
    )
  }

  try {
    const quote = await requestJugaadService<NSEQuote>('v1/quote', { symbol })
    if (!isNSEQuote(quote) || quote.symbol !== symbol) {
      throw new JugaadServiceError('The NSE service returned an invalid quote.', 502, 'invalid_response')
    }
    return NextResponse.json(quote, { headers: noStore })
  } catch (error) {
    if (error instanceof JugaadServiceError) {
      return NextResponse.json({ code: error.code, error: error.message }, { status: error.status, headers: noStore })
    }
    console.error('[jugaad-quote] request failed:', error)
    return NextResponse.json({ code: 'service_unavailable', error: 'The NSE quote is temporarily unavailable.' }, { status: 502, headers: noStore })
  }
}
