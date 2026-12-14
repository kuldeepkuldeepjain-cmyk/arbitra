import { generateText, gateway } from 'ai'
import { NextResponse } from 'next/server'
import { headers } from 'next/headers'
import { auth } from '@/lib/auth'
import { analyzeSmartMoney } from '@/lib/smc-analysis'
import {
  getAnalysisAsset,
  getChartMarketData,
  type ChartMarketData,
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

function buildLiveMarketAnalysis(market: ChartMarketData) {
  const candles = market.candles
  const closes = candles.map(candle => candle.close)
  const latest = candles[candles.length - 1]
  const average = (period: number) => {
    const values = closes.slice(-period)
    return values.reduce((sum, value) => sum + value, 0) / values.length
  }
  const sma20 = average(Math.min(20, closes.length))
  const sma50 = closes.length >= 50 ? average(50) : null
  const priorClose = closes[Math.max(0, closes.length - 6)]
  const momentumPercent = priorClose ? ((latest.close - priorClose) / priorClose) * 100 : 0
  const recent = closes.slice(-15)
  let gains = 0
  let losses = 0
  for (let index = 1; index < recent.length; index += 1) {
    const change = recent[index] - recent[index - 1]
    if (change > 0) gains += change
    else losses -= change
  }
  const averageGain = gains / Math.max(1, recent.length - 1)
  const averageLoss = losses / Math.max(1, recent.length - 1)
  const rsi = averageLoss === 0 ? (averageGain === 0 ? 50 : 100) : 100 - 100 / (1 + averageGain / averageLoss)
  const last20 = candles.slice(-20)
  const support = Math.min(...last20.map(candle => candle.low))
  const resistance = Math.max(...last20.map(candle => candle.high))
  const bullish = sma50 !== null && latest.close > sma20 && sma20 >= sma50 && momentumPercent > 0
  const bearish = sma50 !== null && latest.close < sma20 && sma20 <= sma50 && momentumPercent < 0
  const bias = bullish ? 'Bullish' : bearish ? 'Bearish' : 'Neutral / mixed'
  const price = new Intl.NumberFormat('en-US', { maximumFractionDigits: 4 }).format
  const sma50Text = sma50 === null ? 'not enough candles' : price(sma50)

  return [
    `Live ${market.symbol} ${market.timeframe} candle analysis (updated ${market.updatedAt}).`,
    `Directional bias: ${bias}. Latest close: ${price(latest.close)}; SMA20: ${price(sma20)}; SMA50: ${sma50Text}.`,
    `Recent ${Math.min(5, closes.length - 1)}-candle momentum: ${momentumPercent >= 0 ? '+' : ''}${momentumPercent.toFixed(2)}%; RSI14 estimate: ${rsi.toFixed(1)}.`,
    `Recent support: ${price(support)}; resistance: ${price(resistance)}.`,
    bullish || bearish
      ? `The close, moving averages, and short-term momentum align with a ${bias.toLowerCase()} bias; a move back through the 20-period average would weaken that read.`
      : 'Trend and short-term momentum are mixed, so the available candles do not establish a clear directional setup.',
    'These levels are calculated from the latest fetched chart candles. This is informational analysis, not personalized financial advice or a trade instruction.',
  ].join('\n')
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
    const smartMoney = analyzeSmartMoney(candles)
    const sma = (period: number) => closes.length >= period
      ? closes.slice(-period).reduce((sum, close) => sum + close, 0) / period
      : null
    const first = candles[0]
    const marketFacts = {
      source: 'Yahoo Finance',
      symbol: market.symbol,
      asset: market.name,
      instrument: market.instrument,
      providerSymbol: market.providerSymbol,
      timeframe: market.timeframe,
      candlesAvailable: candles.length,
      latestCandle: latest,
      periodChangePercent: ((latest.close - first.open) / first.open) * 100,
      sma20: sma(20),
      sma50: sma(50),
      support20: Math.min(...recent.map(candle => candle.low)),
      resistance20: Math.max(...recent.map(candle => candle.high)),
      smartMoney,
      recentCandles: candles.slice(-40),
      updatedAt: market.updatedAt,
    }
    let analysis: string
    let source: 'ai' | 'live-market-fallback' = 'ai'
    try {
      const result = await generateText({
        model: gateway('openai/gpt-5.6-luna'),
        system: [
          'You are a cautious technical analyst. Interpret only the supplied market candles and calculated facts for the selected asset and timeframe.',
          'Never invent prices, indicators, events, or certainty. Use the supplied price levels exactly when referencing them.',
          'Give a compact report with: directional bias, trend and momentum, nearby support and resistance, and a conditional entry/stop/T1/T2/T3 scenario only if the supplied SMC analysis confirms one.',
          'Use the supplied smartMoney entry, stopLoss, and targets exactly; never invent or recalculate these levels. If smartMoney.entry, stopLoss, or targets are null, state that there is no confirmed SMC entry and the trader should wait for structure plus a valid untouched fair value gap.',
          'Explain the structure break, liquidity sweep/FVG context, entry condition, and invalidation risk. Do not tell the reader to buy or sell; this is not personalized financial advice and does not execute trades.',
          'If signals conflict, explicitly say there is no clear setup. Use concise bullets and end with a short uncertainty disclaimer.',
        ].join(' '),
        prompt: `Analyze this ${market.timeframe} chart snapshot. These are verified server-calculated values; candles are Unix timestamps and OHLCV.\n${JSON.stringify(marketFacts)}`,
        temperature: 0.2,
        maxOutputTokens: 500,
        abortSignal: AbortSignal.timeout(45_000),
      })
      if (!result.text.trim()) throw new Error('The analysis service returned an empty report.')
      analysis = result.text
    } catch (error) {
      console.error('[technical-analysis] AI generation failed; returning live market analysis:', error)
      analysis = buildLiveMarketAnalysis(market)
      source = 'live-market-fallback'
    }

    return NextResponse.json({
      analysis,
      market,
      generatedAt: new Date().toISOString(),
      source,
      warning: source === 'live-market-fallback'
        ? 'AI generation is temporarily unavailable. This report is calculated from the latest fetched chart candles.'
        : undefined,
    }, {
      headers: { 'Cache-Control': 'private, no-store' },
    })
  } catch (error) {
    console.error('[technical-analysis] AI generation error:', error)
    return NextResponse.json({ error: 'Unable to generate technical analysis right now.' }, { status: 503 })
  }
}
