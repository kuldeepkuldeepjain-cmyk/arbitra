import { NextResponse } from 'next/server'
import { getSignedInUserId } from '@/lib/upstox-session'
import { JugaadServiceError, requestJugaadService } from '@/lib/jugaad-data-service'

export const dynamic = 'force-dynamic'

const noStore = { 'Cache-Control': 'private, no-store, max-age=0' }

type NSEScreening = {
  gainers: Array<{ symbol: string; lastPrice: number | null; change: number | null; percentChange: number | null; volume: number | null; value: number | null }>
  losers: Array<{ symbol: string; lastPrice: number | null; change: number | null; percentChange: number | null; volume: number | null; value: number | null }>
  mostActiveValue: Array<{ symbol: string; lastPrice: number | null; change: number | null; percentChange: number | null; volume: number | null; value: number | null }>
  mostActiveVolume: Array<{ symbol: string; lastPrice: number | null; change: number | null; percentChange: number | null; volume: number | null; value: number | null }>
  fetchedAt: string
}

export async function GET() {
  const userId = await getSignedInUserId()
  if (!userId) return NextResponse.json({ code: 'unauthorized', error: 'Sign in to view market data.' }, { status: 401, headers: noStore })

  try {
    const screening = await requestJugaadService<NSEScreening>('v1/screening')
    return NextResponse.json(screening, { headers: noStore })
  } catch (error) {
    if (error instanceof JugaadServiceError) {
      return NextResponse.json({ code: error.code, error: error.message }, { status: error.status, headers: noStore })
    }
    console.error('[jugaad-screening] request failed:', error)
    return NextResponse.json({ code: 'service_unavailable', error: 'NSE screening data is temporarily unavailable.' }, { status: 502, headers: noStore })
  }
}
