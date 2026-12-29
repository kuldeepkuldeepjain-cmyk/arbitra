import { NextResponse } from 'next/server'
import { headers } from 'next/headers'
import { auth } from '@/lib/auth'
import { getChartMarketData, getAnalysisAsset, isAnalysisTimeframe } from '@/lib/technical-analysis'
import { runSmaCrossoverBacktest } from '@/lib/backtest'

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  try {
    const session = await auth.api.getSession({ headers: await headers() })
    if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if ((session.user as unknown as { role?: string }).role !== 'trader') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const body: unknown = await request.json().catch(() => null)
    if (typeof body !== 'object' || body === null || !('symbol' in body) || !('timeframe' in body)) {
      return NextResponse.json({ error: 'Choose a supported symbol and timeframe.' }, { status: 400 })
    }
    const { symbol, timeframe } = body as { symbol: unknown; timeframe: unknown }
    const asset = getAnalysisAsset(symbol)
    if (!asset || !isAnalysisTimeframe(timeframe)) {
      return NextResponse.json({ error: 'Choose a supported symbol and timeframe.' }, { status: 400 })
    }

    const market = await getChartMarketData(asset.symbol, timeframe)
    const completedCandles = market.candles.slice(0, -1)
    if (completedCandles.length < 52) {
      return NextResponse.json({ error: 'At least 52 completed historical candles are required for this strategy.' }, { status: 422 })
    }

    const result = runSmaCrossoverBacktest({
      symbol: asset.symbol,
      timeframe,
      candles: completedCandles,
    })
    return NextResponse.json({
      result,
      source: market.source,
      staleData: Boolean(market.isStale),
      warning: market.isStale ? 'The provider could not refresh this chart. Results use the last available cached candle set.' : undefined,
    }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    console.error('[technical-backtest] backtest failed:', error)
    const isRateLimited = error instanceof Error && /returned 429/.test(error.message)
    return NextResponse.json({
      error: isRateLimited ? 'The market data provider is temporarily rate-limiting requests. Please wait and retry.' : 'Unable to run this backtest with the available historical market data.',
    }, { status: isRateLimited ? 503 : 502, headers: isRateLimited ? { 'Retry-After': '30' } : undefined })
  }
}
