import type { Confluence, ConfluenceFactor } from '@/lib/market-confluence'
import type { SmartMoneyAnalysis } from '@/lib/smc-analysis'
import type { AnalysisTimeframe } from '@/lib/technical-analysis'

export type SignalGrade = 'STRONG BUY' | 'BUY' | 'SELL' | 'STRONG SELL' | 'WAIT / NO TRADE'
export type SignalFactorState = 'favorable' | 'mixed' | 'against' | 'unavailable'

export type SignalQualityFactor = {
  key: 'higher-timeframe' | 'structure' | 'momentum' | 'volume' | 'liquidity' | 'levels' | 'volatility'
  label: string
  points: number
  weight: number
  state: SignalFactorState
  detail: string
}

export type SignalQualityAssessment = {
  grade: SignalGrade
  direction: 'Bullish' | 'Bearish' | 'Neutral'
  score: number
  factors: SignalQualityFactor[]
  alignedTimeframes: number
  conflictingTimeframes: number
  availableTimeframes: number
  entry: number | null
  stopLoss: number | null
  targets: [number, number, number] | null
  entryZone: { lower: number; upper: number } | null
  riskReward: number | null
  reasons: string[]
}

export type ConfluenceFrames = Partial<Record<AnalysisTimeframe, Confluence>>

const clamp = (value: number, minimum: number, maximum: number) => Math.min(maximum, Math.max(minimum, value))
const factor = (items: ConfluenceFactor[], key: ConfluenceFactor['key']) => items.find(item => item.key === key)

function stateFor(alignment: number | null): SignalFactorState {
  if (alignment === null) return 'unavailable'
  if (alignment >= 0.65) return 'favorable'
  if (alignment <= 0.35) return 'against'
  return 'mixed'
}

function directedAgreement(score: number | null, direction: 1 | -1) {
  return score === null ? null : clamp((1 + score * direction) / 2, 0, 1)
}

function scoreFactor(
  key: SignalQualityFactor['key'],
  label: string,
  weight: number,
  alignment: number | null,
  detail: string,
): SignalQualityFactor {
  const safeAlignment = alignment === null ? 0 : clamp(alignment, 0, 1)
  return {
    key,
    label,
    weight,
    points: Math.round(weight * safeAlignment),
    state: stateFor(alignment),
    detail,
  }
}

export function evaluateSignalQuality({
  selected,
  frames,
  smartMoney,
}: {
  selected: Confluence | null
  frames: ConfluenceFrames
  smartMoney: SmartMoneyAnalysis | null
}): SignalQualityAssessment {
  const direction = smartMoney?.bias === 'Bullish' ? 'Bullish' : smartMoney?.bias === 'Bearish' ? 'Bearish' : 'Neutral'
  const sign = direction === 'Bullish' ? 1 : direction === 'Bearish' ? -1 : null
  const timeframeKeys: AnalysisTimeframe[] = ['1m', '3m', '5m', '15m', '30m', '1h', '4h', '1d', '1w']
  const available = timeframeKeys.flatMap(key => {
    const score = frames[key]?.sufficient ? frames[key]?.score : null
    return typeof score === 'number' ? [{ key, score }] : []
  })
  const alignedTimeframes = sign === null ? 0 : available.filter(frame => frame.score * sign >= 15).length
  const conflictingTimeframes = sign === null ? 0 : available.filter(frame => frame.score * sign <= -15).length
  const timeframeAlignment = available.length
    ? available.reduce((total, frame) => total + (directedAgreement(frame.score / 100, sign ?? 1) ?? 0.5), 0) / available.length
    : null

  const higherTimeframeTrend = frames['4h']?.sufficient ? factor(frames['4h'].factors, 'trend') : undefined
  const higherTrendAlignment = directedAgreement(higherTimeframeTrend?.score ?? null, sign ?? 1)
  const higherTimeframeAlignment = higherTrendAlignment === null
    ? null
    : timeframeAlignment === null
      ? higherTrendAlignment
      : higherTrendAlignment * 0.6 + timeframeAlignment * 0.4

  const structureFactor = frames['1h']?.sufficient ? factor(frames['1h'].factors, 'structure') : undefined
  const structureAlignment = directedAgreement(structureFactor?.score ?? null, sign ?? 1)
  const momentumFactor = selected?.sufficient ? factor(selected.factors, 'momentum') : undefined
  const momentumAlignment = directedAgreement(momentumFactor?.score ?? null, sign ?? 1)
  const volumeFactor = selected?.sufficient ? factor(selected.factors, 'volume') : undefined
  const volumeAlignment = directedAgreement(volumeFactor?.score ?? null, sign ?? 1)

  const structureMatches = sign !== null && smartMoney?.bias !== 'Neutral' && smartMoney?.entryGap !== null
  const hasSweepConfluence = sign === 1
    ? smartMoney?.liquiditySweeps.some(sweep => sweep.side === 'Sell-side')
    : sign === -1
      ? smartMoney?.liquiditySweeps.some(sweep => sweep.side === 'Buy-side')
      : false
  const liquidityAlignment = smartMoney
    ? structureMatches
      ? hasSweepConfluence ? 1 : 0.85
      : smartMoney.bias === 'Neutral' ? 0.25 : sign === (smartMoney.bias === 'Bullish' ? 1 : -1) ? 0.5 : 0
    : null

  const rangePosition = selected?.sufficient ? selected.rangePosition : null
  const levelsAlignment = rangePosition === null || sign === null
    ? null
    : sign === 1
      ? 1 - rangePosition
      : rangePosition
  const volatilityAlignment = selected?.volatility === 'High'
    ? 0.35
    : selected?.volatility === 'Normal'
      ? 0.8
      : selected?.volatility === 'Low'
        ? 0.9
        : null

  const factors: SignalQualityFactor[] = [
    scoreFactor('higher-timeframe', 'Higher-timeframe trend', 20, higherTimeframeAlignment,
      higherTimeframeAlignment === null
        ? 'The 4-hour trend or timeframe comparison is not available.'
        : `${alignedTimeframes} of ${available.length} available timeframes lean with this structure; conflicts are shown separately.`),
    scoreFactor('structure', 'Market structure', 20, structureAlignment,
      structureFactor?.detail ?? 'The 1-hour structure read is unavailable.'),
    scoreFactor('momentum', 'Momentum', 15, momentumAlignment,
      momentumFactor?.detail ?? 'Selected-timeframe momentum is unavailable.'),
    scoreFactor('volume', 'Volume confirmation', 15, volumeAlignment,
      volumeFactor?.detail ?? 'Selected-timeframe volume is unavailable; no volume confirmation is assumed.'),
    scoreFactor('liquidity', 'Liquidity / SMC', 15, liquidityAlignment,
      smartMoney?.setupReason ?? 'Smart-money structure is unavailable.'),
    scoreFactor('levels', 'Support / resistance', 10, levelsAlignment,
      rangePosition === null
        ? 'Recent range position is unavailable.'
        : `Price is ${Math.round(rangePosition * 100)}% through the selected timeframe’s recent range.`),
    scoreFactor('volatility', 'Volatility & risk', 5, volatilityAlignment,
      selected?.volatility
        ? `${selected.volatility} volatility; elevated volatility reduces this factor’s contribution.`
        : 'ATR-based volatility comparison is unavailable.'),
  ]

  const score = factors.reduce((total, item) => total + item.points, 0)
  const hasValidSetup = direction !== 'Neutral'
    && smartMoney !== null
    && smartMoney.entry !== null
    && smartMoney.stopLoss !== null
    && smartMoney.targets !== null
  const enoughTimeframes = Boolean(frames['4h']?.sufficient && frames['1h']?.sufficient)
  const grade: SignalGrade = !hasValidSetup || !enoughTimeframes || score < 75
    ? 'WAIT / NO TRADE'
    : direction === 'Bullish'
      ? score >= 85 ? 'STRONG BUY' : 'BUY'
      : score >= 85 ? 'STRONG SELL' : 'SELL'

  const reasons = factors
    .filter(item => item.state === 'favorable')
    .map(item => `${item.label}: ${item.detail}`)
  const conflicts = factors
    .filter(item => item.state === 'against')
    .map(item => `${item.label}: ${item.detail}`)
  if (!hasValidSetup) reasons.unshift(smartMoney?.setupReason ?? 'No confirmed directional setup with defined entry, stop, and targets.')
  if (!enoughTimeframes) reasons.unshift('A 4-hour trend and 1-hour structure confirmation are both required; missing timeframes remain unavailable, not inferred.')
  if (available.length && conflictingTimeframes) {
    reasons.push(`${conflictingTimeframes} available timeframe${conflictingTimeframes === 1 ? '' : 's'} conflict with the directional structure.`)
  }
  reasons.push(...conflicts)
  if (score < 75) reasons.push('The weighted confluence score is below the 75-point minimum for a directional grade.')

  const entry = grade === 'WAIT / NO TRADE' ? null : smartMoney?.entry ?? null
  const stopLoss = entry === null ? null : smartMoney?.stopLoss ?? null
  const targets = entry === null ? null : smartMoney?.targets ?? null
  const risk = entry !== null && stopLoss !== null ? Math.abs(entry - stopLoss) : 0
  const riskReward = risk > 0 && entry !== null && targets !== null
    ? Math.abs(targets[0] - entry) / risk
    : null

  return {
    grade,
    direction,
    score,
    factors,
    alignedTimeframes,
    conflictingTimeframes,
    availableTimeframes: available.length,
    entry,
    stopLoss,
    targets,
    entryZone: entry === null || !smartMoney?.entryGap ? null : { lower: smartMoney.entryGap.lower, upper: smartMoney.entryGap.upper },
    riskReward,
    reasons,
  }
}
