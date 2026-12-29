import 'server-only'

import { UPSTOX_OPTION_UNDERLYINGS, type UpstoxOptionSymbol } from '@/lib/upstox-instruments'
import { getUpstoxAccessToken } from '@/lib/upstox-session'

export type OptionSide = {
  ltp: number | null
  oi: number | null
  oiChange: number | null
  iv: number | null
  delta: number | null
  bid: number | null
  ask: number | null
  volume: number | null
}

export type OptionChainRow = {
  strike: number
  call: OptionSide | null
  put: OptionSide | null
}

export type OptionChainSignal = {
  bias: 'Conditional CE bias' | 'Conditional PE bias' | 'No clear setup'
  explanation: string
  trigger: string
  invalidation: string
}

export type UpstoxOptionChain = {
  symbol: UpstoxOptionSymbol
  label: string
  expiry: string
  availableExpiries: string[]
  spot: number
  putCallRatio: number | null
  totalCallOi: number
  totalPutOi: number
  callOiChange: number | null
  putOiChange: number | null
  callOiWall: number | null
  putOiWall: number | null
  maxPain: number | null
  atmStrike: number
  rows: OptionChainRow[]
  signal: OptionChainSignal
  fetchedAt: string
}

export class OptionChainError extends Error {
  status: number
  code: string

  constructor(code: string, message: string, status: number) {
    super(message)
    this.name = 'OptionChainError'
    this.code = code
    this.status = status
  }
}

type UnknownRecord = Record<string, unknown>

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function finiteNumber(value: unknown): number | null {
  const parsed = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : Number.NaN
  return Number.isFinite(parsed) ? parsed : null
}

function indiaDateString() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]))
  return `${values.year}-${values.month}-${values.day}`
}

function parseSide(value: unknown): OptionSide | null {
  if (!isRecord(value)) return null
  const market = isRecord(value.market_data) ? value.market_data : {}
  const greeks = isRecord(value.option_greeks) ? value.option_greeks : {}
  const oi = finiteNumber(market.oi)
  const previousOi = finiteNumber(market.prev_oi)
  return {
    ltp: finiteNumber(market.ltp),
    oi,
    oiChange: oi !== null && previousOi !== null ? oi - previousOi : null,
    iv: finiteNumber(greeks.iv),
    delta: finiteNumber(greeks.delta),
    bid: finiteNumber(market.bid_price),
    ask: finiteNumber(market.ask_price),
    volume: finiteNumber(market.volume),
  }
}

function parseRows(value: unknown): { rows: OptionChainRow[]; spot: number } {
  if (!Array.isArray(value)) throw new OptionChainError('chain_unavailable', 'The provider returned an unreadable option chain.', 502)
  const rows: OptionChainRow[] = []
  let spot: number | null = null

  for (const item of value) {
    if (!isRecord(item)) continue
    const strike = finiteNumber(item.strike_price)
    const currentSpot = finiteNumber(item.underlying_spot_price)
    if (spot === null && currentSpot !== null && currentSpot > 0) spot = currentSpot
    if (strike === null || strike <= 0) continue
    rows.push({
      strike,
      call: parseSide(item.call_options),
      put: parseSide(item.put_options),
    })
  }

  rows.sort((left, right) => left.strike - right.strike)
  if (!rows.length || spot === null) {
    throw new OptionChainError('chain_unavailable', 'The provider did not return usable option-chain rows.', 502)
  }
  return { rows, spot }
}

function sideTotal(rows: OptionChainRow[], side: 'call' | 'put') {
  return rows.reduce((sum, row) => sum + (row[side]?.oi ?? 0), 0)
}

function sideChange(rows: OptionChainRow[], side: 'call' | 'put') {
  const values = rows.map(row => row[side]?.oiChange).filter((value): value is number => value !== null && value !== undefined)
  return values.length ? values.reduce((sum, value) => sum + value, 0) : null
}

function calculateMaxPain(rows: OptionChainRow[]) {
  let best: { strike: number; payout: number } | null = null
  for (const candidate of rows) {
    const payout = rows.reduce((sum, row) => {
      const callOi = row.call?.oi ?? 0
      const putOi = row.put?.oi ?? 0
      return sum + callOi * Math.max(0, candidate.strike - row.strike) + putOi * Math.max(0, row.strike - candidate.strike)
    }, 0)
    if (best === null || payout < best.payout) best = { strike: candidate.strike, payout }
  }
  return best?.strike ?? null
}

function maxOiStrike(rows: OptionChainRow[], side: 'call' | 'put') {
  return rows.reduce<OptionChainRow | null>((best, row) => {
    if (row[side]?.oi == null || row[side]!.oi === 0) return best
    return best === null || (row[side]?.oi ?? 0) > (best[side]?.oi ?? 0) ? row : best
  }, null)?.strike ?? null
}

function getSignal(spot: number, pcr: number | null, maxPain: number | null): OptionChainSignal {
  if (pcr !== null && maxPain !== null && pcr >= 1.15 && spot > maxPain) {
    return {
      bias: 'Conditional CE bias',
      explanation: `Put/call open-interest ratio is ${pcr.toFixed(2)} and spot is above estimated max pain (${maxPain.toLocaleString('en-IN')}). This simple filter is directional context only; OI does not identify who initiated positions.`,
      trigger: `Look for underlying strength to hold above ${maxPain.toLocaleString('en-IN')} before considering any option setup.`,
      invalidation: `A sustained move back below ${maxPain.toLocaleString('en-IN')} weakens this bias.`,
    }
  }
  if (pcr !== null && maxPain !== null && pcr <= 0.85 && spot < maxPain) {
    return {
      bias: 'Conditional PE bias',
      explanation: `Put/call open-interest ratio is ${pcr.toFixed(2)} and spot is below estimated max pain (${maxPain.toLocaleString('en-IN')}). This simple filter is directional context only; OI does not identify who initiated positions.`,
      trigger: `Look for underlying weakness to remain below ${maxPain.toLocaleString('en-IN')} before considering any option setup.`,
      invalidation: `A sustained move back above ${maxPain.toLocaleString('en-IN')} weakens this bias.`,
    }
  }
  return {
    bias: 'No clear setup',
    explanation: pcr === null || maxPain === null
      ? 'Open-interest coverage is incomplete, so this chain does not support a directional options bias.'
      : `The open-interest ratio (${pcr.toFixed(2)}) and spot relative to estimated max pain (${maxPain.toLocaleString('en-IN')}) do not meet the directional filter.`,
    trigger: 'Wait for the underlying and option-chain evidence to align; this filter does not currently define a setup.',
    invalidation: 'No directional level is assigned while the filter remains mixed.',
  }
}

async function fetchData(endpoint: 'option/contract' | 'option/chain', instrumentKey: string, token: string, expiry?: string) {
  const url = new URL(`https://api.upstox.com/v2/${endpoint}`)
  url.searchParams.set('instrument_key', instrumentKey)
  if (expiry) url.searchParams.set('expiry_date', expiry)

  const response = await fetch(url, {
    headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
    cache: 'no-store',
    signal: AbortSignal.timeout(10_000),
  })
  if (response.status === 401 || response.status === 403) {
    throw new OptionChainError('upstox_session_expired', 'Upstox rejected the current session. Reconnect the account or refresh its server token.', 401)
  }
  if (response.status === 429) {
    throw new OptionChainError('rate_limited', 'Upstox is rate-limiting option-chain requests. Wait briefly and retry.', 429)
  }
  if (!response.ok) throw new OptionChainError('provider_unavailable', 'Upstox option-chain data is temporarily unavailable.', 502)

  const payload: unknown = await response.json().catch(() => null)
  if (!isRecord(payload) || payload.status !== 'success' || !Array.isArray(payload.data)) {
    throw new OptionChainError('provider_unavailable', 'Upstox returned an invalid option-chain response.', 502)
  }
  return payload.data as unknown[]
}

export async function getUpstoxOptionChain(userId: string, symbol: UpstoxOptionSymbol, requestedExpiry?: string | null): Promise<UpstoxOptionChain> {
  const token = await getUpstoxAccessToken(userId)
  if (!token) throw new OptionChainError('connect_required', 'Connect Upstox to load a live option chain.', 401)

  const underlying = UPSTOX_OPTION_UNDERLYINGS[symbol]
  let expiry: string
  let availableExpiries: string[]
  let rawRows: unknown[]

  if (requestedExpiry) {
    const [contracts, chainRows] = await Promise.all([
      fetchData('option/contract', underlying.instrumentKey, token),
      fetchData('option/chain', underlying.instrumentKey, token, requestedExpiry),
    ])
    const today = indiaDateString()
    availableExpiries = [...new Set(contracts.flatMap(contract => {
      if (!isRecord(contract) || typeof contract.expiry !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(contract.expiry)) return []
      return contract.expiry >= today ? [contract.expiry] : []
    }))].sort()
    if (!availableExpiries.includes(requestedExpiry)) {
      throw new OptionChainError('unsupported_expiry', 'Choose an active expiry from the available list.', 400)
    }
    expiry = requestedExpiry
    rawRows = chainRows
  } else {
    const contracts = await fetchData('option/contract', underlying.instrumentKey, token)
    const today = indiaDateString()
    availableExpiries = [...new Set(contracts.flatMap(contract => {
      if (!isRecord(contract) || typeof contract.expiry !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(contract.expiry)) return []
      return contract.expiry >= today ? [contract.expiry] : []
    }))].sort()

    if (!availableExpiries.length) throw new OptionChainError('no_expiries', 'No active option expiries are available for this index.', 404)
    expiry = availableExpiries[0]
    rawRows = await fetchData('option/chain', underlying.instrumentKey, token, expiry)
  }
  const { rows, spot } = parseRows(rawRows)
  const totalCallOi = sideTotal(rows, 'call')
  const totalPutOi = sideTotal(rows, 'put')
  const putCallRatio = totalCallOi > 0 ? totalPutOi / totalCallOi : null
  const maxPain = calculateMaxPain(rows)
  const atmStrike = rows.reduce((nearest, row) => Math.abs(row.strike - spot) < Math.abs(nearest - spot) ? row.strike : nearest, rows[0].strike)

  return {
    symbol,
    label: underlying.label,
    expiry,
    availableExpiries,
    spot,
    putCallRatio,
    totalCallOi,
    totalPutOi,
    callOiChange: sideChange(rows, 'call'),
    putOiChange: sideChange(rows, 'put'),
    callOiWall: maxOiStrike(rows, 'call'),
    putOiWall: maxOiStrike(rows, 'put'),
    maxPain,
    atmStrike,
    rows,
    signal: getSignal(spot, putCallRatio, maxPain),
    fetchedAt: new Date().toISOString(),
  }
}
