import { NextResponse } from 'next/server'
import { getSignedInUserId } from '@/lib/upstox-session'
import { UPSTOX_OPTION_UNDERLYINGS, type UpstoxOptionSymbol } from '@/lib/upstox-instruments'
import { JugaadServiceError, requestJugaadService } from '@/lib/jugaad-data-service'
import type { UpstoxOptionChain } from '@/lib/upstox-option-chain'

export const dynamic = 'force-dynamic'

const noStore = { 'Cache-Control': 'private, no-store, max-age=0' }

export async function GET(request: Request) {
  const userId = await getSignedInUserId()
  if (!userId) return NextResponse.json({ code: 'unauthorized', error: 'Sign in to view market data.' }, { status: 401, headers: noStore })

  const { searchParams } = new URL(request.url)
  const symbol = searchParams.get('symbol')
  const expiry = searchParams.get('expiry')
  if (!symbol || !Object.hasOwn(UPSTOX_OPTION_UNDERLYINGS, symbol)) {
    return NextResponse.json({ code: 'unsupported_symbol', error: 'Choose a supported NSE index.' }, { status: 400, headers: noStore })
  }
  if (expiry !== null && (!/^\d{4}-\d{2}-\d{2}$/.test(expiry) || Number.isNaN(Date.parse(`${expiry}T00:00:00Z`)))) {
    return NextResponse.json({ code: 'invalid_expiry', error: 'Choose an expiry in YYYY-MM-DD format.' }, { status: 400, headers: noStore })
  }

  try {
    const chain = await requestJugaadService<UpstoxOptionChain>('v1/options', {
      symbol: symbol as UpstoxOptionSymbol,
      ...(expiry ? { expiry } : {}),
    })
    return NextResponse.json(chain, { headers: noStore })
  } catch (error) {
    if (error instanceof JugaadServiceError) {
      return NextResponse.json({ code: error.code, error: error.message }, { status: error.status, headers: noStore })
    }
    console.error('[jugaad-option-chain] request failed:', error)
    return NextResponse.json({ code: 'service_unavailable', error: 'NSE option-chain data is temporarily unavailable.' }, { status: 502, headers: noStore })
  }
}
