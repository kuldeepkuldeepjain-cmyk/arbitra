export const UPSTOX_INDEX_UNIVERSES = {
  'NIFTY 50': { instrumentKey: 'NSE_INDEX|Nifty 50', label: 'NIFTY 50' },
  'BANK NIFTY': { instrumentKey: 'NSE_INDEX|Nifty Bank', label: 'BANK NIFTY' },
  'NIFTY FINANCIAL SERVICES': { instrumentKey: 'NSE_INDEX|Nifty Fin Service', label: 'NIFTY FINANCIAL SERVICES' },
  'NIFTY NEXT 50': { instrumentKey: 'NSE_INDEX|Nifty Next 50', label: 'NIFTY NEXT 50' },
  'NIFTY 100': { instrumentKey: 'NSE_INDEX|Nifty 100', label: 'NIFTY 100' },
  'NIFTY 200': { instrumentKey: 'NSE_INDEX|Nifty 200', label: 'NIFTY 200' },
  'NIFTY 500': { instrumentKey: 'NSE_INDEX|Nifty 500', label: 'NIFTY 500' },
} as const

export type UpstoxIndexUniverse = keyof typeof UPSTOX_INDEX_UNIVERSES

export const UPSTOX_OPTION_UNDERLYINGS = {
  NIFTY50: UPSTOX_INDEX_UNIVERSES['NIFTY 50'],
  BANKNIFTY: UPSTOX_INDEX_UNIVERSES['BANK NIFTY'],
  FINNIFTY: UPSTOX_INDEX_UNIVERSES['NIFTY FINANCIAL SERVICES'],
} as const

export type UpstoxOptionSymbol = keyof typeof UPSTOX_OPTION_UNDERLYINGS
