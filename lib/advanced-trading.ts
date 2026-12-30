export const ADVANCED_TRADING_MARKETS = [
  'BTC/USDT',
  'ETH/USDT',
  'SOL/USDT',
  'BNB/USDT',
  'XRP/USDT',
  'DOGE/USDT',
  'ADA/USDT',
  'AVAX/USDT',
] as const

export type AdvancedTradingMarket = (typeof ADVANCED_TRADING_MARKETS)[number]

export function isAdvancedTradingMarket(value: unknown): value is AdvancedTradingMarket {
  return typeof value === 'string' && ADVANCED_TRADING_MARKETS.includes(value as AdvancedTradingMarket)
}

export function toBinanceMarketSymbol(symbol: AdvancedTradingMarket) {
  return symbol.replace('/', '')
}
