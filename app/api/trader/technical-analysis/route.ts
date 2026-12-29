import { generateText, gateway } from 'ai'
import { NextResponse } from 'next/server'
import { headers } from 'next/headers'
import { db } from '@/lib/db'
import { technicalSignalHistory } from '@/lib/db/schema'
import { auth } from '@/lib/auth'
import { analyzeSmartMoney } from '@/lib/smc-analysis'
import { computeConfluence } from '@/lib/market-confluence'
import {
  getAnalysisAsset,
  getChartMarketData,
  type ChartMarketData,
  getTechnicalAnalysisSnapshot,
  isAnalysisTimeframe,
} from '@/lib/technical-analysis'
import { UPSTOX_OPTION_UNDERLYINGS, type UpstoxOptionSymbol } from '@/lib/upstox-instruments'
import { getUpstoxOptionChain, OptionChainError } from '@/lib/upstox-option-chain'

export const dynamic = 'force-dynamic'

const ANALYSIS_FOCUS_INSTRUCTIONS = {
  balanced: 'Use a balanced lens across all supplied evidence. Prioritize the strongest chart facts and clearly note conflicting signals.',
  momentum: 'Prioritize trend and momentum: interpret the supplied moving averages, candle returns, RSI estimate, and relative volume. Keep structure and key levels in context, and do not infer momentum from unavailable values.',
  levels: 'Prioritize supplied support, resistance, swing structure, sweeps, and fair-value gaps. Explain which levels are confirmed by the supplied candles and what observable behavior would weaken that interpretation.',
  risk: 'Prioritize volatility, uncertainty, invalidation, and what could make the interpretation unreliable. Explain ATR and volatility only from supplied facts; do not invent position sizes, probabilities, or personalized risk advice.',
} as const

async function requireTrader(): Promise<string | NextResponse> {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const role = (session.user as unknown as { role?: string }).role
  if (role !== 'trader') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  return session.user.id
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
  const confluence = computeConfluence(candles, analyzeSmartMoney(candles))

  return [
    `## Directional read`,
    `Live ${market.symbol} ${market.timeframe} candle analysis (updated ${market.updatedAt}).`,
    `Directional bias: ${bias}. Latest close: ${price(latest.close)}; SMA20: ${price(sma20)}; SMA50: ${sma50Text}.`,
    ...(confluence.sufficient
      ? [
          `## Signal confluence`,
          `${confluence.label} (score ${confluence.score}): ${confluence.bullishCount} bullish, ${confluence.neutralCount} neutral, and ${confluence.bearishCount} bearish factors.`,
          ...confluence.factors.map(factor => `- ${factor.label}: ${factor.reading}. ${factor.detail}`),
        ]
      : []),
    `## Trend & momentum`,
    `Recent ${Math.min(5, closes.length - 1)}-candle momentum: ${momentumPercent >= 0 ? '+' : ''}${momentumPercent.toFixed(2)}%; RSI14 estimate: ${rsi.toFixed(1)}.`,
    `## Key levels`,
    `Recent support: ${price(support)}; resistance: ${price(resistance)}.`,
    `## What would change the read`,
    bullish || bearish
      ? `The close, moving averages, and short-term momentum align with a ${bias.toLowerCase()} bias; a move back through the 20-period average would weaken that read.`
      : 'Trend and short-term momentum are mixed, so the available candles do not establish a clear directional setup.',
    'These levels are calculated from the latest fetched chart candles. This is informational analysis, not personalized financial advice or a trade instruction.',
  ].join('\n')
}

export async function GET(request: Request) {
  try {
    const access = await requireTrader()
    if (typeof access !== 'string') return access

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
    const isRateLimited = error instanceof Error && /returned 429/.test(error.message)
    return NextResponse.json(
      { error: isRateLimited ? 'The market data provider is temporarily rate-limiting requests. Wait briefly, then retry.' : 'Unable to load market data right now.' },
      { status: isRateLimited ? 503 : 502, headers: isRateLimited ? { 'Retry-After': '30' } : undefined },
    )
  }
}

export async function POST(request: Request) {
  try {
    const userId = await requireTrader()
    if (userId instanceof NextResponse) return userId

    const body = await request.json().catch(() => null) as { symbol?: unknown; timeframe?: unknown; focus?: unknown; depth?: unknown; optionExpiry?: unknown } | null
    const asset = getAnalysisAsset(body?.symbol)
    if (!asset || !isAnalysisTimeframe(body?.timeframe)) {
      return NextResponse.json({ error: 'Choose a supported symbol and timeframe.' }, { status: 400 })
    }
    const focus = body?.focus === undefined ? 'balanced' : body.focus
    const depth = body?.depth === undefined ? 'deep' : body.depth
    if (
      (focus !== 'balanced' && focus !== 'momentum' && focus !== 'levels' && focus !== 'risk') ||
      (depth !== 'quick' && depth !== 'deep')
    ) {
      return NextResponse.json({ error: 'Choose a supported analysis focus and report detail.' }, { status: 400 })
    }

    const optionExpiry = body?.optionExpiry === undefined || body.optionExpiry === null ? null : body.optionExpiry
    if (optionExpiry !== null && (typeof optionExpiry !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(optionExpiry))) {
      return NextResponse.json({ error: 'Choose a valid option expiry.' }, { status: 400 })
    }

    let optionWarning: string | null = null
    const optionChainPromise = optionExpiry && Object.hasOwn(UPSTOX_OPTION_UNDERLYINGS, asset.symbol)
      ? getUpstoxOptionChain(userId, asset.symbol as UpstoxOptionSymbol, optionExpiry).catch(error => {
          optionWarning = error instanceof OptionChainError
            ? error.message
            : 'Live option-chain context could not be loaded for this report.'
          return null
        })
      : Promise.resolve(null)

    let market: ChartMarketData
    try {
      market = await getChartMarketData(asset.symbol, body.timeframe)
    } catch (error) {
      console.error('[technical-analysis] selected chart unavailable:', error)
      const isRateLimited = error instanceof Error && /returned 429/.test(error.message)
      return NextResponse.json(
        { error: isRateLimited ? 'Market data is temporarily rate-limited. Wait briefly and try again.' : 'Market data is temporarily unavailable for this instrument and timeframe.' },
        { status: 503, headers: { 'Retry-After': '30' } },
      )
    }
    const optionChain = await optionChainPromise
    const candles = market.candles
    const closes = candles.map(candle => candle.close)
    const latest = candles[candles.length - 1]
    const recent = candles.slice(-20)
    const smartMoney = analyzeSmartMoney(candles)
    const sma = (period: number) => closes.length >= period
      ? closes.slice(-period).reduce((sum, close) => sum + close, 0) / period
      : null
    const first = candles[0]
    const changePercent = (period: number) => {
      if (candles.length <= period) return null
      const prior = candles[candles.length - period - 1].close
      return prior ? ((latest.close - prior) / prior) * 100 : null
    }
    const rsiWindow = closes.slice(-15)
    let gains = 0
    let losses = 0
    for (let index = 1; index < rsiWindow.length; index += 1) {
      const change = rsiWindow[index] - rsiWindow[index - 1]
      if (change > 0) gains += change
      else losses -= change
    }
    const averageGain = gains / Math.max(1, rsiWindow.length - 1)
    const averageLoss = losses / Math.max(1, rsiWindow.length - 1)
    const rsi14 = averageLoss === 0 ? (averageGain === 0 ? 50 : 100) : 100 - 100 / (1 + averageGain / averageLoss)
    const priorVolumes = candles.slice(-21, -1).map(candle => candle.volume).filter(volume => volume > 0)
    const averageVolume = priorVolumes.length ? priorVolumes.reduce((sum, volume) => sum + volume, 0) / priorVolumes.length : null
    const confluence = computeConfluence(candles, smartMoney)
    const marketFacts = {
      source: 'Yahoo Finance',
      symbol: market.symbol,
      asset: market.name,
      assetClass: market.category === 'metal'
        ? 'Precious metal (COMEX futures)'
        : market.category === 'index'
          ? 'Indian equity index'
          : market.category === 'equity'
            ? 'Indian listed equity'
            : 'Cryptocurrency',
      priceUnit: market.unit,
      instrument: market.instrument,
      providerSymbol: market.providerSymbol,
      confluence: confluence.sufficient
        ? {
            score: confluence.score,
            label: confluence.label,
            factors: confluence.factors.map(factor => ({ factor: factor.label, reading: factor.reading, score: factor.score })),
            atrPercent: confluence.atrPercent,
            volatilityVsRecent: confluence.volatility,
            rangePosition20: confluence.rangePosition,
          }
        : null,
      currency: market.currency,
      optionsPositioning: optionChain ? {
        provider: 'Upstox',
        expiry: optionChain.expiry,
        fetchedAt: optionChain.fetchedAt,
        underlyingSpot: optionChain.spot,
        putCallOpenInterestRatio: optionChain.putCallRatio,
        callOpenInterest: optionChain.totalCallOi,
        putOpenInterest: optionChain.totalPutOi,
        callOpenInterestChange: optionChain.callOiChange,
        putOpenInterestChange: optionChain.putOiChange,
        callOpenInterestWall: optionChain.callOiWall,
        putOpenInterestWall: optionChain.putOiWall,
        estimatedMaxPain: optionChain.maxPain,
        ruleBasedBias: optionChain.signal,
        nearAtmStrikes: optionChain.rows.slice(
          Math.max(0, optionChain.rows.findIndex(row => row.strike === optionChain?.atmStrike) - 3),
          optionChain.rows.findIndex(row => row.strike === optionChain?.atmStrike) + 4,
        ).map(row => ({ strike: row.strike, call: row.call, put: row.put })),
      } : null,
      timeframe: market.timeframe,
      candlesAvailable: candles.length,
      latestCandle: latest,
      periodChangePercent: ((latest.close - first.open) / first.open) * 100,
      momentum5CandlesPercent: changePercent(5),
      momentum20CandlesPercent: changePercent(20),
      sma20: sma(20),
      sma50: sma(50),
      rsi14Estimate: rsiWindow.length === 15 ? rsi14 : null,
      latestVolumeVsPrior20Average: priorVolumes.length === 20 && averageVolume && latest.volume > 0 ? latest.volume / averageVolume : null,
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
          'You are a cautious, evidence-led technical analyst. Interpret only the supplied chart candles and server-calculated facts for the selected asset and timeframe.',
          `Return a medium-detail Markdown report using exactly these headings and this order: ## Directional read, ## Signal confluence${optionChain ? ', ## Options positioning' : ''}, ## Trend & momentum, ## Key levels, ## Conditional scenario, ## What would change the read.`,
          depth === 'quick'
            ? 'Aim for 180–260 words total, with concise explanations under each required heading. Avoid repeating evidence and prioritize the most decision-relevant facts.'
            : 'Aim for 400–550 words total, with one short paragraph or two to four concise bullets per section. Avoid repeating evidence and prioritize what is useful for understanding this chart over generic indicator definitions.',
          ANALYSIS_FOCUS_INSTRUCTIONS[focus],
          'Do not assign numeric confidence scores or probabilities for future price movement. Separate supplied chart facts from interpretation, and state when evidence is insufficient.',
          'Under Signal confluence, quote the supplied confluence score and label exactly, name which factors agree and which disagree, and say what the ATR percent and volatility reading imply for position sizing risk in general terms. Do not recompute the score.',
          ...(optionChain ? [
            'Under Options positioning, describe only the supplied live option-chain facts: expiry, put/call open-interest ratio, call/put OI and OI changes, OI walls, max-pain estimate, and near-ATM premiums/Greeks when present. State that OI changes do not identify whether buyers or writers initiated positions, and that max pain/OI walls are estimates rather than guaranteed levels.',
            'Explain the rule-based CE/PE bias using its supplied confirmation and invalidation conditions, not as a buy/sell command, probability, personalized recommendation, or option-premium entry. Do not invent a premium stop, target, or Greeks. Mention the supplied chain timestamp and that quotes may be delayed.',
          ] : []),
          'For assetClass "Precious metal (COMEX futures)", note that prices are futures quoted per troy ounce and may differ from spot, and that contract rolls can create gaps. Do not cite interest rates, the dollar, inflation, central banks, or any macro catalyst unless it is supplied in the data.',
          'Under Directional read, state the bias and whether evidence is aligned, mixed, or insufficient, then briefly explain the strongest evidence and the main conflicting signal, if any. Under Trend & momentum, interpret SMA20/SMA50, the 5/20-candle returns, RSI14 estimate, and relative volume when available; explain what each materially contributes to this specific read, and distinguish observed facts from interpretation.',
          'Under Key levels, cite the supplied support20 and resistance20, plus only relevant exact SMC swing, sweep, or fair-value-gap levels. Briefly explain why a level matters in the supplied structure. Do not call a level a guarantee or imply it will hold.',
          'Under Conditional scenario, include entry, stop, and T1/T2/T3 only if supplied smartMoney entry, stopLoss, and targets are all present. Reproduce each value exactly; never invent, round, recalculate, or substitute levels. Explain the structure/gap condition required before the scenario is relevant and how the supplied stop defines invalidation. Otherwise state clearly that no confirmed SMC entry exists and name the missing confirmation without proposing a trade.',
          'Under What would change the read, give one or two observable conditions that would strengthen or weaken the current interpretation, using supplied levels/indicators only. Explicitly connect the condition to the bias; if signals conflict, say there is no clear setup.',
          'Never invent prices, indicators, catalysts, news, or certainty. Do not tell the reader to buy or sell. End with a brief note that this is chart-based information, not personalized financial advice, and that market data may be delayed.',
        ].join(' '),
        prompt: `Write a readable report for this ${market.symbol} ${market.timeframe} chart. Returns are measured in candles of the selected timeframe. Values are verified server-calculated chart facts; candle times are Unix timestamps and candles contain OHLCV. Treat null values as unavailable.\n${JSON.stringify(marketFacts)}`,
        temperature: 0.2,
        maxOutputTokens: depth === 'quick' ? 850 : 1500,
        abortSignal: AbortSignal.timeout(45_000),
      })
      if (!result.text.trim()) throw new Error('The analysis service returned an empty report.')
      analysis = result.text
    } catch (error) {
      console.error('[technical-analysis] AI generation failed; returning live market analysis:', error)
      analysis = buildLiveMarketAnalysis(market) + (optionChain
        ? `\n\n## Options positioning\nUpstox chain for ${optionChain.expiry} (fetched ${optionChain.fetchedAt}): put/call OI ratio ${optionChain.putCallRatio?.toFixed(2) ?? 'unavailable'}, estimated max pain ${optionChain.maxPain ?? 'unavailable'}, and rule-based reading: ${optionChain.signal.bias}. ${optionChain.signal.explanation} OI changes do not identify the initiating side; this is descriptive context, not a trade instruction.`
        : '')
      source = 'live-market-fallback'
    }

    const tradeSignal = smartMoney && smartMoney.entry !== null && smartMoney.stopLoss !== null && smartMoney.targets
      ? {
          direction: smartMoney.bias === 'Bullish' ? 'Long' as const : 'Short' as const,
          analysisSource: source,
          entry: smartMoney.entry,
          entryZone: smartMoney.entryGap ? { lower: smartMoney.entryGap.lower, upper: smartMoney.entryGap.upper } : null,
          stopLoss: smartMoney.stopLoss,
          targets: smartMoney.targets,
          reason: smartMoney.setupReason,
        }
      : {
          direction: 'No clear setup' as const,
          analysisSource: source,
          entry: null,
          entryZone: null,
          stopLoss: null,
          targets: null,
          reason: smartMoney?.setupReason ?? 'Not enough confirmed chart structure to define an entry, stop, or targets.',
        }

    const generatedAt = new Date().toISOString()
    let historySaved = true
    try {
      await db.insert(technicalSignalHistory).values({
        userId,
        symbol: market.symbol,
        timeframe: market.timeframe,
        direction: tradeSignal.direction,
        analysisSource: source,
        entry: tradeSignal.entry === null ? null : String(tradeSignal.entry),
        entryZone: tradeSignal.entryZone,
        stopLoss: tradeSignal.stopLoss === null ? null : String(tradeSignal.stopLoss),
        targets: tradeSignal.targets,
        reason: tradeSignal.reason,
        confluenceScore: confluence.sufficient ? confluence.score : null,
        confluenceLabel: confluence.sufficient ? confluence.label : null,
        generatedAt: new Date(generatedAt),
      })
    } catch (error) {
      historySaved = false
      console.error('[technical-analysis] signal history save failed:', error)
    }

    return NextResponse.json({
      analysis,
      market,
      tradeSignal,
      confluence: confluence.sufficient ? { score: confluence.score, label: confluence.label, tone: confluence.tone } : null,
      generatedAt,
      historySaved,
      source,
      optionsContextIncluded: optionChain !== null,
      focus,
      depth,
      warning: [
        market.isStale
          ? `The market data provider could not refresh this chart. Showing the last available candles from ${new Date(market.updatedAt).toLocaleString()}.`
          : null,
        source === 'live-market-fallback'
          ? 'AI generation is temporarily unavailable. This report is calculated from the latest fetched chart candles.'
          : null,
        optionWarning,
      ].filter((message): message is string => Boolean(message)).join(' ') || undefined,
    }, {
      headers: { 'Cache-Control': 'private, no-store' },
    })
  } catch (error) {
    console.error('[technical-analysis] AI generation error:', error)
    return NextResponse.json({ error: 'Unable to generate technical analysis right now.' }, { status: 503 })
  }
}
