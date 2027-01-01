'use server'

import { db } from '@/lib/db'
import { exchangeAccounts, tradeOrders } from '@/lib/db/schema'
import { eq, and, desc } from 'drizzle-orm'
import { auth } from '@/lib/auth'
import { headers } from 'next/headers'
import { assertExchangeEnabled, SUPPORTED_EXCHANGES } from '@/lib/exchange-constants'
import { isPaperOnlyRuntime } from '@/lib/runtime-mode'

// ccxt is loaded dynamically to avoid bundling the entire library
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type CCXTExchange = any

const PAPER_SIMULATOR_CREDENTIAL = 'paper-simulator-no-credentials'

function isPaperSimulatorAccount(account: { apiKey: string; apiSecret: string }) {
  return account.apiKey === PAPER_SIMULATOR_CREDENTIAL && account.apiSecret === PAPER_SIMULATOR_CREDENTIAL
}

async function fetchPublicTickerPrice(exchangeId: string, symbol: string): Promise<number> {
  assertExchangeEnabled(exchangeId)
  const ccxt = await getCCXT()
  const ExchangeClass = (ccxt as CCXTExchange)[exchangeId]
  if (!ExchangeClass) throw new Error('Unsupported exchange for public market data')
  const exchange = new ExchangeClass({ enableRateLimit: true })
  const ticker = await exchange.fetchTicker(symbol)
  const price = Number(ticker.last ?? ticker.close ?? ticker.bid ?? 0)
  if (!Number.isFinite(price) || price <= 0) throw new Error(`No public price available for ${symbol}`)
  return price
}

async function getUserId(): Promise<string> {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user?.id) throw new Error('Not authenticated')
  return session.user.id
}

async function getCCXT(): Promise<typeof import('ccxt')> {
  return (await import('ccxt')) as unknown as typeof import('ccxt')
}

function buildCCXTInstance(ccxt: CCXTExchange, exchangeId: string, apiKey: string, apiSecret: string, passphrase?: string | null): CCXTExchange {
  assertExchangeEnabled(exchangeId)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const ExchangeClass = (ccxt as any)[exchangeId]
  if (!ExchangeClass) throw new Error(`Exchange "${exchangeId}" is not supported by ccxt`)
  return new ExchangeClass({
    apiKey,
    secret: apiSecret,
    ...(passphrase ? { password: passphrase } : {}),
    enableRateLimit: true,
  })
}

// ─── Save Exchange API Keys ────────────────────────────────────────────────
export async function saveExchangeAccount(data: {
  exchangeId: string   // ccxt exchange id e.g. 'binance'
  label: string
  apiKey: string
  apiSecret: string
  passphrase?: string
  tradeMode: 'read_only' | 'live'
}) {
  const userId = await getUserId()
  if (isPaperOnlyRuntime()) {
    throw new Error('Exchange API credentials cannot be saved in a paper-only environment. Use the built-in simulator.')
  }
  if (!data || typeof data.exchangeId !== 'string' || typeof data.apiKey !== 'string' || typeof data.apiSecret !== 'string' || typeof data.label !== 'string') {
    throw new Error('Invalid exchange account details')
  }
  if (data.tradeMode !== 'read_only' && data.tradeMode !== 'live') throw new Error('Invalid trade mode')
  if (data.label.length > 80 || data.apiKey.length > 512 || data.apiSecret.length > 512 || (data.passphrase?.length ?? 0) > 512) {
    throw new Error('Exchange account details exceed the allowed length')
  }
  const info = SUPPORTED_EXCHANGES[data.exchangeId]
  if (!info) throw new Error('Unsupported exchange')
  const apiKey = data.apiKey.trim()
  const apiSecret = data.apiSecret.trim()
  const passphrase = data.passphrase?.trim() || null
  if (apiKey.length < 8 || apiSecret.length < 8) throw new Error('API key and secret must be at least 8 characters.')
  if (info.hasPassphrase && !passphrase) throw new Error(`${info.name} requires a passphrase.`)

  const [row] = await db.insert(exchangeAccounts).values({
    userId,
    exchange: data.exchangeId,
    label: data.label.trim() || info.name,
    apiKey,
    apiSecret,
    passphrase,
    tradeMode: data.tradeMode,
    isActive: true,
  }).returning()

  return { id: row.id }
}

export async function createPaperSimulatorAccount() {
  const userId = await getUserId()
  if (!isPaperOnlyRuntime()) {
    throw new Error('The paper simulator is available only in non-production environments.')
  }

  const [existing] = await db.select({ id: exchangeAccounts.id })
    .from(exchangeAccounts)
    .where(and(
      eq(exchangeAccounts.userId, userId),
      eq(exchangeAccounts.exchange, 'binance'),
      eq(exchangeAccounts.apiKey, PAPER_SIMULATOR_CREDENTIAL),
      eq(exchangeAccounts.apiSecret, PAPER_SIMULATOR_CREDENTIAL),
      eq(exchangeAccounts.isActive, true),
    ))
    .limit(1)
  if (existing) return existing

  const [account] = await db.insert(exchangeAccounts).values({
    userId,
    exchange: 'binance',
    label: 'Paper Trading Simulator',
    apiKey: PAPER_SIMULATOR_CREDENTIAL,
    apiSecret: PAPER_SIMULATOR_CREDENTIAL,
    tradeMode: 'read_only',
    isActive: true,
  }).returning({ id: exchangeAccounts.id })

  return account
}

export async function getTradingEnvironment() {
  return { paperOnly: isPaperOnlyRuntime() }
}

// ─── Test / Validate API Connection ────────────────────────────────────────
export async function testExchangeConnection(accountId: number): Promise<{ ok: boolean; message: string; balances?: Record<string, number> }> {
  const userId = await getUserId()

  const [acc] = await db
    .select()
    .from(exchangeAccounts)
    .where(and(eq(exchangeAccounts.id, accountId), eq(exchangeAccounts.userId, userId)))
    .limit(1)

  if (!acc) throw new Error('Exchange account not found')

  if (isPaperSimulatorAccount(acc)) {
    await db.update(exchangeAccounts)
      .set({ testStatus: 'ok', lastTestedAt: new Date() })
      .where(eq(exchangeAccounts.id, accountId))
    return { ok: true, message: 'Paper simulator ready; no private exchange connection was made.', balances: { USDT: 10000 } }
  }
  if (isPaperOnlyRuntime()) {
    return { ok: false, message: 'Private exchange connections are disabled in this paper-only environment.' }
  }

  try {
    const ccxt = await getCCXT()
    const exchange = buildCCXTInstance(ccxt, acc.exchange, acc.apiKey, acc.apiSecret, acc.passphrase)
    const rawBalances = await exchange.fetchBalance()

    // Filter to non-zero balances
    const balances: Record<string, number> = {}
    const total = rawBalances.total as Record<string, number>
    for (const [coin, amount] of Object.entries(total)) {
      if (amount && (amount as number) > 0) balances[coin] = amount as number
    }

    await db.update(exchangeAccounts)
      .set({ testStatus: 'ok', lastTestedAt: new Date() })
      .where(eq(exchangeAccounts.id, accountId))

    return { ok: true, message: 'Connection successful', balances }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err)
    await db.update(exchangeAccounts)
      .set({ testStatus: msg.slice(0, 255), lastTestedAt: new Date() })
      .where(eq(exchangeAccounts.id, accountId))
    return { ok: false, message: msg }
  }
}

// ─── Get All Connected Accounts ─────────────────────────────────────────────
export async function getExchangeAccounts() {
  const userId = await getUserId()
  const accounts = await db
    .select({
      id: exchangeAccounts.id,
      exchange: exchangeAccounts.exchange,
      label: exchangeAccounts.label,
      tradeMode: exchangeAccounts.tradeMode,
      isActive: exchangeAccounts.isActive,
      testStatus: exchangeAccounts.testStatus,
      lastTestedAt: exchangeAccounts.lastTestedAt,
      createdAt: exchangeAccounts.createdAt,
      apiKey: exchangeAccounts.apiKey,
      apiSecret: exchangeAccounts.apiSecret,
    })
    .from(exchangeAccounts)
    .where(and(eq(exchangeAccounts.userId, userId), eq(exchangeAccounts.isActive, true)))
    .orderBy(desc(exchangeAccounts.createdAt))

  return accounts.map(({ apiKey, apiSecret, ...account }) => ({
    ...account,
    apiKeyHint: apiKey ? `${apiKey.slice(0, 4)}••••${apiKey.slice(-4)}` : null,
    hasApiKey: Boolean(apiKey),
    isPaperSimulator: isPaperSimulatorAccount({ apiKey, apiSecret }),
    tradeMode: isPaperOnlyRuntime() ? 'paper' : account.tradeMode,
  }))
}

// ─── Delete Exchange Account ─────────────────────────────────────────────────
export async function deleteExchangeAccount(accountId: number) {
  const userId = await getUserId()
  await db
    .update(exchangeAccounts)
    .set({ isActive: false })
    .where(and(eq(exchangeAccounts.id, accountId), eq(exchangeAccounts.userId, userId)))
}

// ─── Fetch Live Balances ─────────────────────────────────────────────────────
export async function fetchExchangeBalance(accountId: number): Promise<Record<string, number>> {
  const userId = await getUserId()

  const [acc] = await db
    .select()
    .from(exchangeAccounts)
    .where(and(eq(exchangeAccounts.id, accountId), eq(exchangeAccounts.userId, userId)))
    .limit(1)

  if (!acc) throw new Error('Exchange account not found')
  if (isPaperSimulatorAccount(acc)) return { USDT: 10000 }
  if (isPaperOnlyRuntime()) {
    throw new Error('Private exchange balances are disabled in this paper-only environment.')
  }

  const ccxt = await getCCXT()
  const exchange = buildCCXTInstance(ccxt, acc.exchange, acc.apiKey, acc.apiSecret, acc.passphrase)
  const raw = await exchange.fetchBalance()
  const total = raw.total as Record<string, number>
  const result: Record<string, number> = {}
  for (const [coin, amount] of Object.entries(total)) {
    if (amount && (amount as number) > 0) result[coin] = amount as number
  }
  return result
}

async function verifyPortfolioAccount(account: {
  exchange: string
  apiKey: string
  apiSecret: string
  passphrase: string | null
}) {
  try {
    const ccxt = await getCCXT()
    const exchange = buildCCXTInstance(ccxt, account.exchange, account.apiKey, account.apiSecret, account.passphrase)
    const balance = await exchange.fetchBalance()
    const totals = (balance.total ?? {}) as Record<string, number>
    const holdings = Object.entries(totals).filter(([, amount]) => Number.isFinite(Number(amount)) && Number(amount) > 0)
    let valueUsdt = 0
    let pricedAssetCount = 0
    let unpricedAssetCount = 0

    for (let index = 0; index < holdings.length; index += 4) {
      const batch = holdings.slice(index, index + 4)
      const quotes = await Promise.all(batch.map(async ([asset, amount]) => {
        const normalizedAsset = asset.toUpperCase()
        if (normalizedAsset === 'USDT' || normalizedAsset === 'USD') {
          return { value: Number(amount), priced: true }
        }
        if (!/^[A-Z0-9]{2,20}$/.test(normalizedAsset)) return { value: 0, priced: false }

        try {
          const ticker = await exchange.fetchTicker(`${normalizedAsset}/USDT`)
          const price = Number(ticker.last ?? ticker.close)
          const isStale = Number.isFinite(ticker.timestamp) && Date.now() - Number(ticker.timestamp) > 120_000
          if (!Number.isFinite(price) || price <= 0 || isStale) return { value: 0, priced: false }
          return { value: Number(amount) * price, priced: true }
        } catch {
          return { value: 0, priced: false }
        }
      }))

      for (const quote of quotes) {
        if (quote.priced) {
          valueUsdt += quote.value
          pricedAssetCount += 1
        } else {
          unpricedAssetCount += 1
        }
      }
    }

    return { ok: true as const, valueUsdt, pricedAssetCount, unpricedAssetCount }
  } catch {
    return { ok: false as const, valueUsdt: 0, pricedAssetCount: 0, unpricedAssetCount: 0 }
  }
}

export type VerifiedPortfolioMetrics = {
  totalValueUsdt: number | null
  accountCount: number
  verifiedAccountCount: number
  failedAccountCount: number
  pricedAssetCount: number
  unpricedAssetCount: number
  asOf: string | null
  status: 'no_accounts' | 'unavailable' | 'failed' | 'partial' | 'verified'
}

export async function getVerifiedPortfolioMetrics(): Promise<VerifiedPortfolioMetrics> {
  const userId = await getUserId()
  if (isPaperOnlyRuntime()) {
    return {
      totalValueUsdt: null,
      accountCount: 0,
      verifiedAccountCount: 0,
      failedAccountCount: 0,
      pricedAssetCount: 0,
      unpricedAssetCount: 0,
      asOf: null,
      status: 'unavailable',
    }
  }

  const accounts = await db
    .select({
      exchange: exchangeAccounts.exchange,
      apiKey: exchangeAccounts.apiKey,
      apiSecret: exchangeAccounts.apiSecret,
      passphrase: exchangeAccounts.passphrase,
    })
    .from(exchangeAccounts)
    .where(and(eq(exchangeAccounts.userId, userId), eq(exchangeAccounts.isActive, true)))

  const connectedAccounts = accounts.filter(account => !isPaperSimulatorAccount(account))
  if (connectedAccounts.length === 0) {
    return {
      totalValueUsdt: null,
      accountCount: 0,
      verifiedAccountCount: 0,
      failedAccountCount: 0,
      pricedAssetCount: 0,
      unpricedAssetCount: 0,
      asOf: null,
      status: 'no_accounts',
    }
  }

  const accountResults: Awaited<ReturnType<typeof verifyPortfolioAccount>>[] = []
  for (let index = 0; index < connectedAccounts.length; index += 3) {
    const batch = connectedAccounts.slice(index, index + 3)
    accountResults.push(...await Promise.all(batch.map(verifyPortfolioAccount)))
  }

  const verified = accountResults.filter(result => result.ok)
  const failedAccountCount = accountResults.length - verified.length
  const pricedAssetCount = verified.reduce((sum, result) => sum + result.pricedAssetCount, 0)
  const unpricedAssetCount = verified.reduce((sum, result) => sum + result.unpricedAssetCount, 0)
  const isPartial = failedAccountCount > 0 || unpricedAssetCount > 0

  return {
    totalValueUsdt: verified.length ? verified.reduce((sum, result) => sum + result.valueUsdt, 0) : null,
    accountCount: connectedAccounts.length,
    verifiedAccountCount: verified.length,
    failedAccountCount,
    pricedAssetCount,
    unpricedAssetCount,
    asOf: verified.length ? new Date().toISOString() : null,
    status: verified.length === 0 ? 'failed' : isPartial ? 'partial' : 'verified',
  }
}

// ─── Fetch Live Market Price ────────────────────────────────────────────────
export async function fetchLiveTickerPrice(accountId: number, symbol: string): Promise<number> {
  const userId = await getUserId()
  const [acc] = await db.select().from(exchangeAccounts).where(and(eq(exchangeAccounts.id, accountId), eq(exchangeAccounts.userId, userId))).limit(1)
  if (!acc) throw new Error('Exchange account not found')
  return fetchPublicTickerPrice(acc.exchange, symbol)
}

// ─── Place Order ─────────────────────────────────────────────────────────────
export async function placeTradeOrder(data: {
  accountId: number
  symbol: string      // e.g. 'BTC/USDT'
  side: 'buy' | 'sell'
  orderType: 'market' | 'limit'
  amount: number
  price?: number      // required for limit orders
}): Promise<{ ok: boolean; orderId?: string; message: string }> {
  const userId = await getUserId()
  if (!Number.isInteger(data.accountId) || data.accountId <= 0) throw new Error('Invalid exchange account')
  if (!Number.isFinite(data.amount) || data.amount <= 0 || data.amount > 999999999999) throw new Error('Order amount must be a valid positive number')
  if (!data.symbol || data.symbol.length > 32 || !/^[A-Z0-9]{2,12}\/[A-Z0-9]{2,12}$/.test(data.symbol)) {
    throw new Error('Invalid trading pair')
  }
  if (data.side !== 'buy' && data.side !== 'sell') throw new Error('Invalid order side')
  if (data.orderType !== 'market' && data.orderType !== 'limit') throw new Error('Invalid order type')
  if (data.orderType === 'limit' && (!Number.isFinite(data.price) || Number(data.price) <= 0 || Number(data.price) > 999999999999)) {
    throw new Error('Limit orders require a valid positive price')
  }

  const [acc] = await db
    .select()
    .from(exchangeAccounts)
    .where(and(eq(exchangeAccounts.id, data.accountId), eq(exchangeAccounts.userId, userId)))
    .limit(1)

  if (!acc) throw new Error('Exchange account not found')

  const isPaper = isPaperOnlyRuntime() || acc.tradeMode !== 'live'

  // Always log to trade_orders
  const orderRow = await db.insert(tradeOrders).values({
    userId,
    exchangeAccountId: acc.id,
    symbol: data.symbol,
    side: data.side,
    orderType: data.orderType,
    amount: String(data.amount),
    price: data.price ? String(data.price) : null,
    exchange: acc.exchange,
    tradeMode: isPaper ? 'paper' : 'live',
    status: 'pending',
  }).returning()

  if (isPaper) {
    let fillPrice = data.price
    if (data.orderType === 'market') {
      try {
        fillPrice = await fetchPublicTickerPrice(acc.exchange, data.symbol)
      } catch {
        await db.update(tradeOrders).set({ status: 'failed', note: 'Public market price unavailable for paper fill.' })
          .where(eq(tradeOrders.id, orderRow[0].id))
        return { ok: false, message: 'Could not get a public market price. No exchange order was sent.' }
      }
    }
    if (!fillPrice || !Number.isFinite(fillPrice) || fillPrice <= 0) {
      await db.update(tradeOrders).set({ status: 'failed', note: 'Invalid paper fill price.' })
        .where(eq(tradeOrders.id, orderRow[0].id))
      return { ok: false, message: 'No valid fill price was available. No exchange order was sent.' }
    }
    const cost = data.amount * fillPrice
    await db.update(tradeOrders).set({
      status: 'closed',
      filled: String(data.amount),
      price: String(fillPrice),
      cost: String(cost),
      fee: String(cost * 0.001),
      note: 'Paper trade — simulated fill',
    }).where(eq(tradeOrders.id, orderRow[0].id))

    return { ok: true, orderId: `PAPER-${orderRow[0].id}`, message: 'Paper trade executed (simulated)' }
  }

  // Live trade via ccxt
  try {
    const ccxt = await getCCXT()
    const exchange = buildCCXTInstance(ccxt, acc.exchange, acc.apiKey, acc.apiSecret, acc.passphrase)

    const order = data.orderType === 'limit'
      ? await exchange.createLimitOrder(data.symbol, data.side, data.amount, data.price)
      : await exchange.createMarketOrder(data.symbol, data.side, data.amount)

    await db.update(tradeOrders).set({
      externalOrderId: String(order.id),
      status: order.status ?? 'open',
      filled: String(order.filled ?? 0),
      cost: String(order.cost ?? 0),
      fee: String(order.fee?.cost ?? 0),
    }).where(eq(tradeOrders.id, orderRow[0].id))

    return { ok: true, orderId: String(order.id), message: `Live order placed: ${order.id}` }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err)
    await db.update(tradeOrders).set({ status: 'failed', note: msg }).where(eq(tradeOrders.id, orderRow[0].id))
    return { ok: false, message: msg }
  }
}

// ─── Transfer Between Exchanges ──────────────────────────────────────────────
// Real transfers require withdraw from exchange A + deposit to exchange B.
// We record the intent and execute the withdrawal via ccxt.
export async function transferBetweenExchanges(data: {
  fromAccountId: number
  toAccountId: number
  coin: string        // e.g. 'USDT'
  network: string     // e.g. 'TRC20'
  amount: number
  toAddress?: string  // if not provided, fetches deposit address from destination exchange
}): Promise<{ ok: boolean; txId?: string; message: string }> {
  const userId = await getUserId()
  if (isPaperOnlyRuntime()) {
    return { ok: false, message: 'Exchange transfers are disabled in this paper-only environment.' }
  }

  const accounts = await db
    .select()
    .from(exchangeAccounts)
    .where(eq(exchangeAccounts.userId, userId))

  const fromAcc = accounts.find(a => a.id === data.fromAccountId)
  const toAcc = accounts.find(a => a.id === data.toAccountId)

  if (!fromAcc || !toAcc) throw new Error('One or both exchange accounts not found')
  if (fromAcc.tradeMode !== 'live' || toAcc.tradeMode !== 'live') {
    return { ok: false, message: 'Both accounts must be in live mode to transfer' }
  }

  try {
    const ccxt = await getCCXT()

    // Step 1: Get deposit address from destination exchange
    let toAddress = data.toAddress
    if (!toAddress) {
      const toExchange = buildCCXTInstance(ccxt, toAcc.exchange, toAcc.apiKey, toAcc.apiSecret, toAcc.passphrase)
      const depAddr = await toExchange.fetchDepositAddress(data.coin, { network: data.network })
      toAddress = depAddr.address
    }

    if (!toAddress) throw new Error('Could not determine destination deposit address')

    // Step 2: Withdraw from source exchange
    const fromExchange = buildCCXTInstance(ccxt, fromAcc.exchange, fromAcc.apiKey, fromAcc.apiSecret, fromAcc.passphrase)
    const withdrawal = await fromExchange.withdraw(data.coin, data.amount, toAddress, undefined, { network: data.network })

    return {
      ok: true,
      txId: withdrawal.id ? String(withdrawal.id) : undefined,
      message: `Withdrawal initiated. TX: ${withdrawal.id ?? 'pending'}`,
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err)
    return { ok: false, message: msg }
  }
}

// ─── Get Trade History ────────────────────────────────────────────────────────
export async function getTradeHistory(limit = 50) {
  const userId = await getUserId()
  return db
    .select()
    .from(tradeOrders)
    .where(eq(tradeOrders.userId, userId))
    .orderBy(desc(tradeOrders.createdAt))
    .limit(limit)
}
