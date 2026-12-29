import type { AnalysisTimeframe, MarketCandle } from '@/lib/technical-analysis'

export type BacktestTrade = {
  direction: 'Long' | 'Short'
  entryTime: number
  exitTime: number
  entryPrice: number
  exitPrice: number
  netReturnPct: number
  exitReason: 'Opposite crossover' | 'End of history'
}

export type BacktestResult = {
  symbol: string
  timeframe: AnalysisTimeframe
  strategy: string
  candleCount: number
  periodStart: number
  periodEnd: number
  trades: BacktestTrade[]
  netReturnPct: number
  winRatePct: number
  maxDrawdownPct: number
  profitFactor: number | null
  feePctPerSide: number
  slippagePctPerSide: number
}

const FAST_PERIOD = 20
const SLOW_PERIOD = 50
const FEE_PCT_PER_SIDE = 0.1
const SLIPPAGE_PCT_PER_SIDE = 0.05

function averageAt(values: number[], index: number, period: number) {
  let total = 0
  for (let cursor = index - period + 1; cursor <= index; cursor += 1) total += values[cursor]
  return total / period
}

function executablePrice(price: number, direction: 'Long' | 'Short', side: 'entry' | 'exit') {
  const entrySide = side === 'entry'
  const movesAgainstTrader = direction === 'Long' ? entrySide : !entrySide
  return price * (movesAgainstTrader ? 1 + SLIPPAGE_PCT_PER_SIDE / 100 : 1 - SLIPPAGE_PCT_PER_SIDE / 100)
}

export function runSmaCrossoverBacktest({
  symbol,
  timeframe,
  candles,
}: {
  symbol: string
  timeframe: AnalysisTimeframe
  candles: MarketCandle[]
}): BacktestResult {
  const closes = candles.map(candle => candle.close)
  const trades: BacktestTrade[] = []
  type Position = { direction: 'Long' | 'Short'; entryTime: number; entryPrice: number }
  let position: Position | null = null
  let netReturnPct = 0
  let peakEquity = 100
  let maxDrawdownPct = 0
  let grossWins = 0
  let grossLosses = 0

  const closePosition = (price: number, time: number, exitReason: BacktestTrade['exitReason']) => {
    if (!position) return
    const exitPrice = executablePrice(price, position.direction, 'exit')
    const grossReturn = (position.direction === 'Long' ? 1 : -1) * (exitPrice - position.entryPrice) / position.entryPrice * 100
    const tradeNetReturn = grossReturn - FEE_PCT_PER_SIDE * 2
    trades.push({
      direction: position.direction,
      entryTime: position.entryTime,
      exitTime: time,
      entryPrice: position.entryPrice,
      exitPrice,
      netReturnPct: tradeNetReturn,
      exitReason,
    })
    netReturnPct += tradeNetReturn
    if (tradeNetReturn > 0) grossWins += tradeNetReturn
    else if (tradeNetReturn < 0) grossLosses += Math.abs(tradeNetReturn)
    const equity = Math.max(0, 100 + netReturnPct)
    peakEquity = Math.max(peakEquity, equity)
    if (peakEquity > 0) maxDrawdownPct = Math.max(maxDrawdownPct, (peakEquity - equity) / peakEquity * 100)
    position = null
  }

  for (let index = SLOW_PERIOD; index < candles.length - 1; index += 1) {
    const previousFast = averageAt(closes, index - 1, FAST_PERIOD)
    const previousSlow = averageAt(closes, index - 1, SLOW_PERIOD)
    const currentFast = averageAt(closes, index, FAST_PERIOD)
    const currentSlow = averageAt(closes, index, SLOW_PERIOD)
    const crossedUp = previousFast <= previousSlow && currentFast > currentSlow
    const crossedDown = previousFast >= previousSlow && currentFast < currentSlow
    if (!crossedUp && !crossedDown) continue

    const nextCandle = candles[index + 1]
    const nextDirection = crossedUp ? 'Long' : 'Short'
    const currentPosition = position as Position | null
    if (currentPosition?.direction !== nextDirection) {
      closePosition(nextCandle.open, nextCandle.time, 'Opposite crossover')
      position = {
        direction: nextDirection,
        entryTime: nextCandle.time,
        entryPrice: executablePrice(nextCandle.open, nextDirection, 'entry'),
      }
    }
  }

  if (position) {
    const finalCandle = candles[candles.length - 1]
    closePosition(finalCandle.close, finalCandle.time, 'End of history')
  }

  const wins = trades.filter(trade => trade.netReturnPct > 0).length
  return {
    symbol,
    timeframe,
    strategy: '20 / 50 candle SMA crossover · long and short',
    candleCount: candles.length,
    periodStart: candles[0].time,
    periodEnd: candles[candles.length - 1].time,
    trades,
    netReturnPct,
    winRatePct: trades.length ? wins / trades.length * 100 : 0,
    maxDrawdownPct,
    profitFactor: grossLosses > 0 ? grossWins / grossLosses : grossWins > 0 ? null : 0,
    feePctPerSide: FEE_PCT_PER_SIDE,
    slippagePctPerSide: SLIPPAGE_PCT_PER_SIDE,
  }
}
