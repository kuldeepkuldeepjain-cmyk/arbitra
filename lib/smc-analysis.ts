import type { MarketCandle } from '@/lib/technical-analysis'

export type LiquiditySweep = {
  side: 'Buy-side' | 'Sell-side'
  level: number
  wick: number
  time: number
}

export type SmartMoneyAnalysis = {
  bias: 'Bullish' | 'Bearish' | 'Neutral'
  structure: 'Bullish break' | 'Bearish break' | 'Range'
  swingHigh: { price: number; time: number } | null
  swingLow: { price: number; time: number } | null
  liquiditySweeps: LiquiditySweep[]
  fairValueGap: { direction: 'Bullish' | 'Bearish'; lower: number; upper: number; time: number } | null
  entry: number | null
  stopLoss: number | null
  targets: [number, number, number] | null
  latestPrice: number
}

const PIVOT_RADIUS = 2
const LOOKBACK = 120
const SWEEP_SCAN_CANDLES = 30
const MAX_DISPLAYED_SWEEPS = 5

export function analyzeSmartMoney(candles: MarketCandle[]): SmartMoneyAnalysis | null {
  if (candles.length < PIVOT_RADIUS * 2 + 4) return null

  const latestIndex = candles.length - 1
  const pivotStart = Math.max(PIVOT_RADIUS, latestIndex - LOOKBACK)
  const pivotEnd = latestIndex - PIVOT_RADIUS
  let swingHigh: SmartMoneyAnalysis['swingHigh'] = null
  let swingLow: SmartMoneyAnalysis['swingLow'] = null

  for (let index = pivotStart; index <= pivotEnd; index += 1) {
    const candle = candles[index]
    const neighbors = candles.slice(index - PIVOT_RADIUS, index + PIVOT_RADIUS + 1)
    if (neighbors.every((neighbor, neighborIndex) => neighborIndex === PIVOT_RADIUS || candle.high > neighbor.high)) {
      swingHigh = { price: candle.high, time: candle.time }
    }
    if (neighbors.every((neighbor, neighborIndex) => neighborIndex === PIVOT_RADIUS || candle.low < neighbor.low)) {
      swingLow = { price: candle.low, time: candle.time }
    }
  }

  const latest = candles[latestIndex]
  const bullishBreak = Boolean(swingHigh && latest.close > swingHigh.price)
  const bearishBreak = Boolean(swingLow && latest.close < swingLow.price)
  const bias: SmartMoneyAnalysis['bias'] = bullishBreak ? 'Bullish' : bearishBreak ? 'Bearish' : 'Neutral'
  const liquiditySweeps: LiquiditySweep[] = []
  const sweepStart = Math.max(PIVOT_RADIUS + 1, latestIndex - SWEEP_SCAN_CANDLES + 1)

  for (let candleIndex = sweepStart; candleIndex <= latestIndex; candleIndex += 1) {
    let priorSwingHigh: SmartMoneyAnalysis['swingHigh'] = null
    let priorSwingLow: SmartMoneyAnalysis['swingLow'] = null
    const pivotStart = Math.max(PIVOT_RADIUS, candleIndex - LOOKBACK)
    const pivotEnd = candleIndex - PIVOT_RADIUS

    for (let pivotIndex = pivotStart; pivotIndex <= pivotEnd; pivotIndex += 1) {
      const pivot = candles[pivotIndex]
      const neighbors = candles.slice(pivotIndex - PIVOT_RADIUS, pivotIndex + PIVOT_RADIUS + 1)
      if (neighbors.every((neighbor, neighborIndex) => neighborIndex === PIVOT_RADIUS || pivot.high > neighbor.high)) {
        priorSwingHigh = { price: pivot.high, time: pivot.time }
      }
      if (neighbors.every((neighbor, neighborIndex) => neighborIndex === PIVOT_RADIUS || pivot.low < neighbor.low)) {
        priorSwingLow = { price: pivot.low, time: pivot.time }
      }
    }

    const candle = candles[candleIndex]
    if (priorSwingHigh && candle.high > priorSwingHigh.price && candle.close < priorSwingHigh.price) {
      liquiditySweeps.push({ side: 'Buy-side', level: priorSwingHigh.price, wick: candle.high, time: candle.time })
    }
    if (priorSwingLow && candle.low < priorSwingLow.price && candle.close > priorSwingLow.price) {
      liquiditySweeps.push({ side: 'Sell-side', level: priorSwingLow.price, wick: candle.low, time: candle.time })
    }
  }

  const recentLiquiditySweeps = liquiditySweeps.slice(-MAX_DISPLAYED_SWEEPS)

  let fairValueGap: SmartMoneyAnalysis['fairValueGap'] = null
  const gapStart = Math.max(2, candles.length - 40)
  for (let index = gapStart; index < candles.length; index += 1) {
    const first = candles[index - 2]
    const third = candles[index]
    if (third.low > first.high) {
      fairValueGap = { direction: 'Bullish', lower: first.high, upper: third.low, time: third.time }
    } else if (third.high < first.low) {
      fairValueGap = { direction: 'Bearish', lower: third.high, upper: first.low, time: third.time }
    }
  }

  const entry = bias === 'Neutral' ? null : latest.close
  const structuralStop = bias === 'Bullish'
    ? swingLow?.price
    : bias === 'Bearish'
      ? swingHigh?.price
      : null
  const validStop = structuralStop !== undefined && structuralStop !== null && entry !== null
    ? bias === 'Bullish' ? structuralStop < entry : structuralStop > entry
    : false
  const stopLoss = validStop ? structuralStop as number : null
  const risk = entry !== null && stopLoss !== null ? Math.abs(entry - stopLoss) : 0
  const targets: [number, number, number] | null = risk > 0 && entry !== null
    ? bias === 'Bullish'
      ? [entry + risk, entry + risk * 2, entry + risk * 3]
      : [entry - risk, entry - risk * 2, entry - risk * 3]
    : null

  return {
    bias,
    structure: bullishBreak ? 'Bullish break' : bearishBreak ? 'Bearish break' : 'Range',
    swingHigh,
    swingLow,
    liquiditySweeps: recentLiquiditySweeps,
    fairValueGap,
    entry,
    stopLoss,
    targets,
    latestPrice: latest.close,
  }
}
