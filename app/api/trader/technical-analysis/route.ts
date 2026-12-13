import { generateText, gateway } from 'ai'
import { NextResponse } from 'next/server'
import { headers } from 'next/headers'
import { auth } from '@/lib/auth'
import {
  getAnalysisAsset,
  getChartMarketData,
  getTechnicalAnalysisSnapshot,
  isAnalysisTimeframe,
} from '@/lib/technical-analysis'

export const dynamic = 'force-dynamic'

async function requireTrader() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const role = (session.user as unknown as { role?: string }).role
  if (role !== 'trader') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  return null
}

export async function GET(request: Request) {
  try {
    const accessError = await requireTrader()
    if (accessError) return accessError

    const { searchParams } = new URL(request.url)
    const symbol = searchParams.get('symbol')
    const timeframe = searchParams.get('timeframe')

    if (symbol || timeframe) {
      if (typeof symbol !== 'string' || !getAnalysisAsset(symbol) || !isAnalysisTimeframe(timeframe)) {
        return NextResponse.json({ error: 'Choose a supported symbol and timeframe.' }, { status: 400 })
      }
      const chart = await getChartMarketData(symbol, timeframe)
      return NextResponse.json(chart, { headers: { 'Cache-Control': 'private, no-store' } })
    }

    const snapshot = await getTechnicalAnalysisSnapshot()
    return NextResponse.json(snapshot, {
      headers: { 'Cache-Control': 'private, no-store' },
    })
  } catch (error) {
    console.error('[technical-analysis] market data error:', error)
    return NextResponse.json({ error: 'Unable to load market data right now.' }, { status: 502 })
  }
}

export async function POST(request: Request) {
  try {
    const accessError = await requireTrader()
    if (accessError) return accessError

    const body = await request.json().catch(() => null) as { symbol?: unknown; timeframe?: unknown } | null
    const asset = getAnalysisAsset(body?.symbol)
    if (!asset || !isAnalysisTimeframe(body?.timeframe)) {
      return NextResponse.json({ error: 'Choose a supported symbol and timeframe.' }, { status: 400 })
    }

    const market = await getChartMarketData(asset.symbol, body.timeframe)
    const candles = market.candles
    const closes = candles.map(candle => candle.close)
    const latest = candles[candles.length - 1]
    const recent = candles.slice(-20)
    const sma = (period: number) => closes.length >= period
      ? closes.slice(-period).reduce((sum, close) => sum + close, 0) / period
      : null
    const first = candles[0]
    const marketFacts = {
      source: 'Yahoo Finance',
      symbol: market.symbol,
      asset: market.name,
      timeframe: market.timeframe,
      candlesAvailable: candles.length,
      latestCandle: latest,
      periodChangePercent: ((latest.close - first.open) / first.open) * 100,
      sma20: sma(20),
      sma50: sma(50),
      support20: Math.min(...recent.map(candle => candle.low)),
      resistance20: Math.max(...recent.map(candle => candle.high)),
      recentCandles: candles.slice(-40),
      updatedAt: market.updatedAt,
    }
    const { text } = await generateText({
      model: gateway('openai/gpt-5.6-luna'),
      system: [
        'You are a cautious technical analyst. Interpret only the supplied market candles and calculated facts for the selected asset and timeframe.',
        'Never invent prices, indicators, events, or certainty. Use the supplied price levels exactly when referencing them.',
        'Give a compact report with: directional bias (bullish, bearish, or neutral), trend and momentum, nearby support and resistance, and a conditional entry/stop/T1/T2/T3 scenario only if the data supports one.',
        'Explain the technical reason and the invalidation risk. Do not tell the reader to buy or sell; this is not personalized financial advice and does not execute trades.',
        'If signals conflict, explicitly say there is no clear setup. Use concise bullets and end with a short uncertainty disclaimer.',
      ].join(' '),
      prompt: `Analyze this ${market.timeframe} chart snapshot. These are verified server-calculated values; candles are Unix timestamps and OHLCV.\n${JSON.stringify(marketFacts)}`,
      temperature: 0.2,
      maxOutputTokens: 500,
      abortSignal: AbortSignal.timeout(45_000),
    })

    if (!text.trim()) {
      return NextResponse.json({ error: 'The analysis service returned an empty report.' }, { status: 502 })
    }

    return NextResponse.json({ analysis: text, market, generatedAt: new Date().toISOString() }, {
      headers: { 'Cache-Control': 'private, no-store' },
    })
  } catch (error) {
    console.error('[technical-analysis] AI generation error:', error)
    return NextResponse.json({ error: 'Unable to generate technical analysis right now.' }, { status: 503 })
  }
}
