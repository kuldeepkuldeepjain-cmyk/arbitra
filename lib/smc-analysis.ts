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
  entryGap: { direction: 'Bullish' | 'Bearish'; lower: number; upper: number; time: number } | null
  entry: number | null
  stopLoss: number | null
  targets: [number, number, number] | null
  latestPrice: number
  setupReason: string
}

const PIVOT_RADIUS = 2
const LOOKBACK = 120
const SWEEP_SCAN_CANDLES = 30
const MAX_DISPLAYED_SWEEPS = 5
const GAP_LOOKBACK = 40
const ATR_PERIOD = 14
const STOP_BUFFER_ATR = 0.1

function findLatestSwings(candles: MarketCandle[], endIndex: number) {
  const pivotStart = Math.max(PIVOT_RADIUS, endIndex - LOOKBACK)
  const pivotEnd = endIndex - PIVOT_RADIUS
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

  return { swingHigh, swingLow }
}

function averageTrueRange(candles: MarketCandle[]) {
  const start = Math.max(1, candles.length - ATR_PERIOD)
  const ranges: number[] = []
  for (let index = start; index < candles.length; index += 1) {
    const candle = candles[index]
    const previousClose = candles[index - 1].close
    ranges.push(Math.max(
      candle.high - candle.low,
      Math.abs(candle.high - previousClose),
      Math.abs(candle.low - previousClose),
    ))
  }
  return ranges.length ? ranges.reduce((sum, range) => sum + range, 0) / ranges.length : 0
}

export function analyzeSmartMoney(candles: MarketCandle[]): SmartMoneyAnalysis | null {
  if (candles.length < PIVOT_RADIUS * 2 + 4) return null

  const latestIndex = candles.length - 1
  const latest = candles[latestIndex]
  const { swingHigh, swingLow } = findLatestSwings(candles, latestIndex)
  const bullishBreak = Boolean(swingHigh && latest.close > swingHigh.price)
  const bearishBreak = Boolean(swingLow && latest.close < swingLow.price)
  const bias: SmartMoneyAnalysis['bias'] = bullishBreak ? 'Bullish' : bearishBreak ? 'Bearish' : 'Neutral'
  const structure: SmartMoneyAnalysis['structure'] = bullishBreak ? 'Bullish break' : bearishBreak ? 'Bearish break' : 'Range'
  const liquiditySweeps: LiquiditySweep[] = []
  const sweepStart = Math.max(PIVOT_RADIUS + 1, latestIndex - SWEEP_SCAN_CANDLES + 1)

  for (let candleIndex = sweepStart; candleIndex <= latestIndex; candleIndex += 1) {
    const { swingHigh: priorSwingHigh, swingLow: priorSwingLow } = findLatestSwings(candles, candleIndex - 1)
    const candle = candles[candleIndex]
    if (priorSwingHigh && candle.high > priorSwingHigh.price && candle.close < priorSwingHigh.price) {
      liquiditySweeps.push({ side: 'Buy-side', level: priorSwingHigh.price, wick: candle.high, time: candle.time })
    }
    if (priorSwingLow && candle.low < priorSwingLow.price && candle.close > priorSwingLow.price) {
      liquiditySweeps.push({ side: 'Sell-side', level: priorSwingLow.price, wick: candle.low, time: candle.time })
    }
  }

  let fairValueGap: SmartMoneyAnalysis['fairValueGap'] = null
  let entryGap: SmartMoneyAnalysis['entryGap'] = null
  let entry: number | null = null
  const gapStart = Math.max(2, candles.length - GAP_LOOKBACK)
  for (let index = gapStart; index <= latestIndex; index += 1) {
    const first = candles[index - 2]
    const third = candles[index]
    const direction = third.low > first.high
      ? 'Bullish'
      : third.high < first.low
        ? 'Bearish'
        : null
    if (!direction) continue

    const lower = direction === 'Bullish' ? first.high : third.high
    const upper = direction === 'Bullish' ? third.low : first.low
    fairValueGap = { direction, lower, upper, time: third.time }

    const alignedWithStructure = direction === bias
    const formedAfterSwing = direction === 'Bullish'
      ? swingHigh !== null && third.time > swingHigh.time
      : swingLow !== null && third.time > swingLow.time
    const midpoint = (lower + upper) / 2
    const candlesAfterGap = candles.slice(index + 1)
    const midpointUntouched = direction === 'Bullish'
      ? candlesAfterGap.every(candle => candle.low > midpoint) && latest.close > midpoint
      : candlesAfterGap.every(candle => candle.high < midpoint) && latest.close < midpoint
    const opposingSwing = direction === 'Bullish' ? swingLow?.price : swingHigh?.price
    const stopOnCorrectSide = opposingSwing !== undefined && opposingSwing !== null
      && (direction === 'Bullish' ? opposingSwing < midpoint : opposingSwing > midpoint)

    if (alignedWithStructure && formedAfterSwing && midpointUntouched && stopOnCorrectSide) {
      entryGap = { direction, lower, upper, time: third.time }
      entry = midpoint
    }
  }

  const atr = averageTrueRange(candles)
  const structuralStop = bias === 'Bullish'
    ? swingLow?.price
    : bias === 'Bearish'
      ? swingHigh?.price
      : null
  const stopLoss = entry !== null && structuralStop !== undefined && structuralStop !== null
    ? bias === 'Bullish'
      ? structuralStop - atr * STOP_BUFFER_ATR
      : structuralStop + atr * STOP_BUFFER_ATR
    : null
  const risk = entry !== null && stopLoss !== null ? Math.abs(entry - stopLoss) : 0
  const targets: [number, number, number] | null = risk > 0 && entry !== null
    ? bias === 'Bullish'
      ? [entry + risk, entry + risk * 2, entry + risk * 3]
      : [entry - risk, entry - risk * 2, entry - risk * 3]
    : null

  const setupReason = bias === 'Neutral'
    ? 'Wait for a candle close beyond a confirmed swing high or swing low. No directional structure break is confirmed.'
    : entryGap && stopLoss !== null
      ? `A ${bias.toLowerCase()} structure break is confirmed and an aligned, unmitigated fair value gap is available. Entry is the gap midpoint; the stop is placed beyond the opposing swing with a ${STOP_BUFFER_ATR} ATR buffer. Targets are projected at 1R, 2R, and 3R.`
      : `A ${bias.toLowerCase()} structure break is present, but there is no untouched, aligned fair value gap midpoint available for a conservative entry. Wait for a new setup; no entry, stop, or targets are issued.`

  return {
    bias,
    structure,
    swingHigh,
    swingLow,
    liquiditySweeps: liquiditySweeps.slice(-MAX_DISPLAYED_SWEEPS),
    fairValueGap,
    entryGap,
    entry,
    stopLoss,
    targets,
    latestPrice: latest.close,
    setupReason,
  }
}
