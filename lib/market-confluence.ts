import type { SmartMoneyAnalysis } from '@/lib/smc-analysis'
import type { MarketCandle } from '@/lib/technical-analysis'

export type ConfluenceTone = 'bullish' | 'bearish' | 'mixed'
export type FactorKey = 'trend' | 'momentum' | 'rsi' | 'structure' | 'volume'

export type ConfluenceFactor = {
  key: FactorKey
  label: string
  reading: string
  detail: string
  /** -1 (fully bearish) to 1 (fully bullish); null when the factor cannot be calculated. */
  score: number | null
  weight: number
}

export type Confluence = {
  sufficient: boolean
  /** -100 (bearish alignment) to 100 (bullish alignment). */
  score: number
  label: 'Strong bullish alignment' | 'Leaning bullish' | 'Mixed signals' | 'Leaning bearish' | 'Strong bearish alignment' | 'Building history'
  tone: ConfluenceTone
  factors: ConfluenceFactor[]
  bullishCount: number
  bearishCount: number
  neutralCount: number
  rsi: number | null
  atrPercent: number | null
  volatility: 'Low' | 'Normal' | 'High' | null
  support: number
  resistance: number
  /** 0 at the 20-candle low, 1 at the 20-candle high. */
  rangePosition: number | null
  distanceToSupportPercent: number | null
  distanceToResistancePercent: number | null
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
const average = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length

function ema(values: number[], period: number): Array<number | null> {
  const output: Array<number | null> = Array(values.length).fill(null)
  if (values.length < period) return output
  output[period - 1] = average(values.slice(0, period))
  const multiplier = 2 / (period + 1)
  for (let index = period; index < values.length; index += 1) {
    output[index] = values[index] * multiplier + (output[index - 1] as number) * (1 - multiplier)
  }
  return output
}

function rsi14(closes: number[]) {
  if (closes.length < 15) return null
  const window = closes.slice(-15)
  let gains = 0
  let losses = 0
  for (let index = 1; index < window.length; index += 1) {
    const change = window[index] - window[index - 1]
    if (change > 0) gains += change
    else losses -= change
  }
  if (losses === 0) return gains === 0 ? 50 : 100
  return 100 - 100 / (1 + gains / losses)
}

function macdState(closes: number[]) {
  const fast = ema(closes, 12)
  const slow = ema(closes, 26)
  const line: number[] = []
  for (let index = 0; index < closes.length; index += 1) {
    if (fast[index] !== null && slow[index] !== null) line.push((fast[index] as number) - (slow[index] as number))
  }
  const signal = ema(line, 9)
  const histogram: number[] = []
  for (let index = 0; index < line.length; index += 1) {
    if (signal[index] !== null) histogram.push(line[index] - (signal[index] as number))
  }
  if (histogram.length < 2) return null
  return {
    histogram: histogram[histogram.length - 1],
    previousHistogram: histogram[histogram.length - 2],
  }
}

function trueRanges(candles: MarketCandle[]) {
  return candles.slice(1).map((candle, index) => Math.max(
    candle.high - candle.low,
    Math.abs(candle.high - candles[index].close),
    Math.abs(candle.low - candles[index].close),
  ))
}

function toneFor(score: number): ConfluenceTone {
  if (score >= 15) return 'bullish'
  if (score <= -15) return 'bearish'
  return 'mixed'
}

function labelFor(score: number): Confluence['label'] {
  if (score >= 45) return 'Strong bullish alignment'
  if (score >= 15) return 'Leaning bullish'
  if (score <= -45) return 'Strong bearish alignment'
  if (score <= -15) return 'Leaning bearish'
  return 'Mixed signals'
}

export function computeConfluence(candles: MarketCandle[], smartMoney: SmartMoneyAnalysis | null): Confluence {
  const recent = candles.slice(-20)
  const support = recent.length ? Math.min(...recent.map(candle => candle.low)) : 0
  const resistance = recent.length ? Math.max(...recent.map(candle => candle.high)) : 0

  if (candles.length < 30) {
    return {
      sufficient: false, score: 0, label: 'Building history', tone: 'mixed', factors: [],
      bullishCount: 0, bearishCount: 0, neutralCount: 0, rsi: null, atrPercent: null, volatility: null,
      support, resistance, rangePosition: null, distanceToSupportPercent: null, distanceToResistancePercent: null,
    }
  }

  const closes = candles.map(candle => candle.close)
  const latest = candles[candles.length - 1]
  const price = latest.close
  const sma20 = average(closes.slice(-20))
  const sma50 = closes.length >= 50 ? average(closes.slice(-50)) : null
  const rsi = rsi14(closes)
  const macd = macdState(closes)

  let trend: ConfluenceFactor
  if (sma50 !== null && price > sma20 && sma20 > sma50) {
    trend = { key: 'trend', label: 'Trend', reading: 'Upward', detail: 'Price is above the 20- and 50-candle averages, and the 20 is above the 50.', score: 1, weight: 2 }
  } else if (sma50 !== null && price < sma20 && sma20 < sma50) {
    trend = { key: 'trend', label: 'Trend', reading: 'Downward', detail: 'Price is below the 20- and 50-candle averages, and the 20 is below the 50.', score: -1, weight: 2 }
  } else if (sma50 === null) {
    trend = { key: 'trend', label: 'Trend', reading: price > sma20 ? 'Slightly upward' : 'Slightly downward', detail: 'Only the 20-candle average is available yet; price is on one side of it.', score: price > sma20 ? 0.4 : -0.4, weight: 2 }
  } else {
    trend = { key: 'trend', label: 'Trend', reading: 'Mixed averages', detail: 'Price and the 20- and 50-candle averages do not line up in one direction.', score: price > sma50 ? 0.25 : -0.25, weight: 2 }
  }

  let momentum: ConfluenceFactor
  if (!macd) {
    momentum = { key: 'momentum', label: 'Momentum', reading: 'Building history', detail: 'More candles are needed to calculate MACD.', score: null, weight: 2 }
  } else {
    const positive = macd.histogram >= 0
    const strengthening = Math.abs(macd.histogram) >= Math.abs(macd.previousHistogram)
    momentum = positive
      ? { key: 'momentum', label: 'Momentum', reading: strengthening ? 'Positive, building' : 'Positive, fading', detail: 'MACD is above its signal line' + (strengthening ? ' and the gap is widening.' : ' but the gap is narrowing.'), score: strengthening ? 1 : 0.4, weight: 2 }
      : { key: 'momentum', label: 'Momentum', reading: strengthening ? 'Negative, building' : 'Negative, fading', detail: 'MACD is below its signal line' + (strengthening ? ' and the gap is widening.' : ' but the gap is narrowing.'), score: strengthening ? -1 : -0.4, weight: 2 }
  }

  let rsiFactor: ConfluenceFactor
  if (rsi === null) {
    rsiFactor = { key: 'rsi', label: 'Buying vs selling', reading: 'Building history', detail: 'More candles are needed to calculate RSI.', score: null, weight: 1 }
  } else if (rsi >= 70) {
    rsiFactor = { key: 'rsi', label: 'Buying vs selling', reading: `Stretched high · ${rsi.toFixed(0)}`, detail: 'RSI is above 70. Buying has been strong, but high readings can persist or reverse.', score: 0.2, weight: 1 }
  } else if (rsi >= 50) {
    rsiFactor = { key: 'rsi', label: 'Buying vs selling', reading: `Buyers ahead · ${rsi.toFixed(0)}`, detail: 'RSI is above 50 without being stretched.', score: 0.6, weight: 1 }
  } else if (rsi > 30) {
    rsiFactor = { key: 'rsi', label: 'Buying vs selling', reading: `Sellers ahead · ${rsi.toFixed(0)}`, detail: 'RSI is below 50 without being stretched.', score: -0.6, weight: 1 }
  } else {
    rsiFactor = { key: 'rsi', label: 'Buying vs selling', reading: `Stretched low · ${rsi.toFixed(0)}`, detail: 'RSI is below 30. Selling has been strong, but low readings can persist or reverse.', score: -0.2, weight: 1 }
  }

  const structure: ConfluenceFactor = !smartMoney
    ? { key: 'structure', label: 'Structure', reading: 'Building history', detail: 'More candles are needed to find swing points.', score: null, weight: 2 }
    : smartMoney.structure === 'Bullish break'
      ? { key: 'structure', label: 'Structure', reading: 'Bullish break', detail: 'A candle closed above a confirmed swing high.', score: 1, weight: 2 }
      : smartMoney.structure === 'Bearish break'
        ? { key: 'structure', label: 'Structure', reading: 'Bearish break', detail: 'A candle closed below a confirmed swing low.', score: -1, weight: 2 }
        : { key: 'structure', label: 'Structure', reading: 'Range-bound', detail: 'No close beyond a confirmed swing high or low yet.', score: 0, weight: 2 }

  const priorVolumes = candles.slice(-21, -1).map(candle => candle.volume).filter(volume => volume > 0)
  const relativeVolume = priorVolumes.length === 20 && latest.volume > 0 ? latest.volume / average(priorVolumes) : null
  let volume: ConfluenceFactor
  if (relativeVolume === null) {
    volume = { key: 'volume', label: 'Participation', reading: 'Not available', detail: 'This instrument does not report enough volume for the selected timeframe.', score: null, weight: 1 }
  } else if (relativeVolume < 0.8) {
    volume = { key: 'volume', label: 'Participation', reading: `Quiet · ${relativeVolume.toFixed(1)}x`, detail: 'Volume is below its recent average, so the latest candle carries less weight.', score: 0, weight: 1 }
  } else {
    const direction = latest.close >= latest.open ? 1 : -1
    volume = {
      key: 'volume',
      label: 'Participation',
      reading: `${relativeVolume >= 1.2 ? 'Active' : 'Normal'} · ${relativeVolume.toFixed(1)}x`,
      detail: `Volume is ${relativeVolume.toFixed(1)}x its 20-candle average on a ${direction > 0 ? 'rising' : 'falling'} candle.`,
      score: direction * clamp((relativeVolume - 0.8) / 1.2, 0.2, 1),
      weight: 1,
    }
  }

  const factors = [trend, momentum, rsiFactor, structure, volume]
  const scored = factors.filter(factor => factor.score !== null)
  const totalWeight = scored.reduce((sum, factor) => sum + factor.weight, 0)
  const score = totalWeight
    ? Math.round((scored.reduce((sum, factor) => sum + (factor.score as number) * factor.weight, 0) / totalWeight) * 100)
    : 0

  const ranges = trueRanges(candles)
  const atr = ranges.length >= 14 ? average(ranges.slice(-14)) : null
  const longAverage = ranges.length >= 40 ? average(ranges.slice(-60)) : null
  const atrPercent = atr !== null && price > 0 ? (atr / price) * 100 : null
  const volatility = atr !== null && longAverage
    ? atr / longAverage > 1.3 ? 'High' : atr / longAverage < 0.75 ? 'Low' : 'Normal'
    : null

  const span = resistance - support
  return {
    sufficient: true,
    score,
    label: labelFor(score),
    tone: toneFor(score),
    factors,
    bullishCount: scored.filter(factor => (factor.score as number) >= 0.25).length,
    bearishCount: scored.filter(factor => (factor.score as number) <= -0.25).length,
    neutralCount: scored.filter(factor => Math.abs(factor.score as number) < 0.25).length,
    rsi,
    atrPercent,
    volatility,
    support,
    resistance,
    rangePosition: span > 0 ? clamp((price - support) / span, 0, 1) : null,
    distanceToSupportPercent: price > 0 ? ((price - support) / price) * 100 : null,
    distanceToResistancePercent: price > 0 ? ((resistance - price) / price) * 100 : null,
  }
}
