'use server'

import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { arbitrageBotTrades, arbitrageConfig, exchangeAccounts } from '@/lib/db/schema'
import { headers } from 'next/headers'
import { and, desc, eq, inArray, sql } from 'drizzle-orm'
import { computeProfitBreakdown, checkContractAddress, NETWORK_SUPPORTED_COINS, NETWORK_TRANSFER_MINS, type BotTradeInput } from '@/lib/arb-bot-utils'
import { isPaperOnlyRuntime } from '@/lib/runtime-mode'
import { assertExchangeEnabled } from '@/lib/exchange-constants'

const DISPLAY_TO_CCXT: Record<string, string> = {
  Binance: 'binance', OKX: 'okx', Bybit: 'bybit', Kraken: 'kraken', Coinbase: 'coinbase',
  HTX: 'htx', Bitfinex: 'bitfinex', 'Gate.io': 'gate', Gemini: 'gemini', 'Crypto.com': 'cryptocom',
  Bitget: 'bitget', MEXC: 'mexc', Phemex: 'phemex', Poloniex: 'poloniex', BingX: 'bingx', LBank: 'lbank',
  Upbit: 'upbit', CoinDCX: 'coindcx', WazirX: 'wazirx',
}
const CCXT_TO_DISPLAY = Object.fromEntries(Object.entries(DISPLAY_TO_CCXT).map(([label, id]) => [id, label]))
const TRADE_AMOUNT_MIN_USD = 50
const TRADE_AMOUNT_MAX_USD = 2500
const MAX_SLIPPAGE_PCT = 5

type BotTradeRow = typeof arbitrageBotTrades.$inferSelect
type ExchangeAccountRow = typeof exchangeAccounts.$inferSelect
type ManualBotTradeInput = BotTradeInput & {
  buyAccountId: number
  sellAccountId: number
  requestId: string
  liveOrderConfirmation: boolean
  autoBuyExecution?: boolean
}
type TradeAccountOption = {
  id: number
  exchange: string
  exchangeLabel: string
  label: string | null
  testStatus: string | null
}

function validateSavedAutoBuyConfig(value: unknown, input: ManualBotTradeInput, symbol: string) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Automatic live buying is no longer enabled in Sniper settings.')
  }
  const config = value as Record<string, unknown>
  const minProfitPct = config.minNetProfitPct
  const minProfitUsd = config.minNetProfitUsd
  const maxTransferMin = config.maxTransferMin
  const transferMins = NETWORK_TRANSFER_MINS[input.network] ?? Number.POSITIVE_INFINITY
  if (
    config.enabled !== true || config.autoScan !== true || config.autoBuyEnabled !== true ||
    config.autoBuyBuyAccountId !== input.buyAccountId || config.autoBuySellAccountId !== input.sellAccountId ||
    typeof config.tradeAmountUsd !== 'number' || config.tradeAmountUsd !== input.amountUsd ||
    typeof minProfitUsd !== 'number' || minProfitUsd !== input.minNetProfitUsd ||
    typeof minProfitPct !== 'number' || !Number.isFinite(minProfitPct) || minProfitPct < 0 || minProfitPct > 10 ||
    typeof maxTransferMin !== 'number' || !Number.isFinite(maxTransferMin) || transferMins > maxTransferMin ||
    !Array.isArray(config.preferredCoins) || !config.preferredCoins.includes(symbol) ||
    !Array.isArray(config.preferredNetworks) || !config.preferredNetworks.includes(input.network)
  ) {
    throw new Error('Automatic buy settings changed or the signal is no longer eligible. No order was submitted.')
  }
  return minProfitPct
}

async function getUserId() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user?.id) throw new Error('Unauthorized')
  return session.user.id
}

function getCcxtId(exchange: string) {
  return DISPLAY_TO_CCXT[exchange] ?? exchange.toLowerCase()
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function createExchange(exchangeId: string, account?: ExchangeAccountRow): Promise<any> {
  assertExchangeEnabled(exchangeId)
  const ccxt = await import('ccxt')
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const ccxtModule = ccxt as any
  const ExchangeClass = ccxtModule[exchangeId] ?? ccxtModule.default?.[exchangeId]
  if (!ExchangeClass) throw new Error(`Exchange ${exchangeId} is not supported by CCXT.`)
  return new ExchangeClass({
    ...(account ? { apiKey: account.apiKey, secret: account.apiSecret, password: account.passphrase ?? undefined } : {}),
    options: { defaultType: 'spot' },
    enableRateLimit: true,
  })
}

async function requireLiveAccount(userId: string, accountId: number, expectedExchange?: string) {
  if (isPaperOnlyRuntime()) throw new Error('Live exchange actions are disabled outside the production environment.')
  if (!Number.isSafeInteger(accountId) || accountId <= 0) throw new Error('Select a valid live exchange account.')
  const [account] = await db.select().from(exchangeAccounts).where(and(
    eq(exchangeAccounts.id, accountId),
    eq(exchangeAccounts.userId, userId),
    eq(exchangeAccounts.isActive, true),
  )).limit(1)
  if (!account) throw new Error('The selected exchange account is unavailable for this user.')
  if (account.tradeMode !== 'live' || account.testStatus !== 'ok') {
    throw new Error('Both exchange accounts must be configured for live trading and pass a successful connection test.')
  }
  if (!account.apiKey || !account.apiSecret || account.apiKey === 'paper-simulator-no-credentials') {
    throw new Error('The selected account does not contain live exchange credentials.')
  }
  if (expectedExchange && account.exchange !== getCcxtId(expectedExchange)) {
    throw new Error('The selected exchange account does not match the chosen exchange.')
  }
  return account
}

async function fetchPrice(exchangeId: string, symbol: string, side: 'ask' | 'bid') {
  const exchange = await createExchange(exchangeId)
  const pair = `${symbol}/USDT`
  const market = await exchange.loadMarkets().then((markets: Record<string, { active?: boolean }>) => markets[pair])
  if (!market || market.active === false) throw new Error(`${pair} is not an active spot market on ${exchangeId}.`)
  const ticker = await exchange.fetchTicker(pair)
  if (ticker.timestamp && Date.now() - ticker.timestamp > 15_000) throw new Error(`The ${exchangeId} market quote is stale.`)
  const price = Number(ticker[side])
  if (!Number.isFinite(price) || price <= 0) throw new Error(`A fresh ${side} quote is unavailable for ${pair} on ${exchangeId}.`)
  return price
}

async function fetchDepositAddress(account: ExchangeAccountRow, symbol: string, network: string) {
  const exchange = await createExchange(account.exchange, account)
  if (typeof exchange.fetchDepositAddress !== 'function') throw new Error(`${account.exchange} does not support deposit-address lookup through CCXT.`)
  const address = await exchange.fetchDepositAddress(symbol, { network })
  if (!address?.address) throw new Error(`No ${symbol} deposit address was returned for ${network} on ${account.exchange}.`)
  if (address.tag || address.memo || address.addressTag) {
    throw new Error('This deposit requires a memo or tag, which this workflow does not support. No order was placed.')
  }
  return String(address.address)
}

async function updateTrade(userId: string, tradeId: number, values: Partial<typeof arbitrageBotTrades.$inferInsert>) {
  const [updated] = await db.update(arbitrageBotTrades).set({ ...values, updatedAt: new Date() }).where(and(
    eq(arbitrageBotTrades.id, tradeId),
    eq(arbitrageBotTrades.userId, userId),
  )).returning()
  if (!updated) throw new Error('Trade record not found for this user.')
  return updated
}

async function getTrade(userId: string, tradeId: number) {
  if (!Number.isSafeInteger(tradeId) || tradeId <= 0) throw new Error('Invalid trade reference.')
  const [trade] = await db.select().from(arbitrageBotTrades).where(and(
    eq(arbitrageBotTrades.id, tradeId),
    eq(arbitrageBotTrades.userId, userId),
  )).limit(1)
  if (!trade) throw new Error('Trade record not found for this user.')
  return trade
}

export async function getBotTradeAccounts(): Promise<TradeAccountOption[]> {
  const userId = await getUserId()
  if (isPaperOnlyRuntime()) return []
  const rows = await db.select({
    id: exchangeAccounts.id,
    exchange: exchangeAccounts.exchange,
    label: exchangeAccounts.label,
    testStatus: exchangeAccounts.testStatus,
  }).from(exchangeAccounts).where(and(
    eq(exchangeAccounts.userId, userId),
    eq(exchangeAccounts.isActive, true),
    eq(exchangeAccounts.tradeMode, 'live'),
    eq(exchangeAccounts.testStatus, 'ok'),
  )).orderBy(desc(exchangeAccounts.createdAt))
  return rows.filter(account => account.exchange !== 'kucoin').map(account => ({
    ...account,
    exchangeLabel: CCXT_TO_DISPLAY[account.exchange] ?? account.exchange,
  }))
}

export async function executeBotTrade(input: ManualBotTradeInput): Promise<BotTradeRow> {
  const userId = await getUserId()
  if (!input || input.liveOrderConfirmation !== true) throw new Error('Explicit live-buy confirmation is required.')
  if (input.autoBuyExecution !== undefined && typeof input.autoBuyExecution !== 'boolean') throw new Error('Invalid automatic-buy execution marker.')
  if (typeof input.requestId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.requestId)) {
    throw new Error('A valid one-time request ID is required.')
  }
  if (typeof input.symbol !== 'string' || !/^[A-Z0-9]{2,12}$/i.test(input.symbol.trim())) throw new Error('Enter a valid coin symbol.')
  if (typeof input.buyExchange !== 'string' || input.buyExchange.length > 80 || typeof input.sellExchange !== 'string' || input.sellExchange.length > 80) {
    throw new Error('Select valid buy and sell exchanges.')
  }
  if (typeof input.network !== 'string' || input.network.length > 32) throw new Error('Select a supported transfer network.')
  const symbol = input.symbol.trim().toUpperCase()
  if (symbol === 'USDT') throw new Error('USDT cannot be traded against itself in this workflow.')
  if (!Number.isFinite(input.amountUsd) || input.amountUsd < TRADE_AMOUNT_MIN_USD || input.amountUsd > TRADE_AMOUNT_MAX_USD) {
    throw new Error(`Live trade capital must be between $${TRADE_AMOUNT_MIN_USD} and $${TRADE_AMOUNT_MAX_USD}.`)
  }
  if (!Number.isFinite(input.slippagePct ?? 0.1) || (input.slippagePct ?? 0.1) <= 0 || (input.slippagePct ?? 0.1) > MAX_SLIPPAGE_PCT) {
    throw new Error(`Slippage must be greater than 0 and no more than ${MAX_SLIPPAGE_PCT}%.`)
  }
  const supportedCoins = NETWORK_SUPPORTED_COINS[input.network] ?? []
  if (!supportedCoins.includes(symbol)) throw new Error(`${symbol} is not supported on ${input.network} in this workflow.`)
  if (!checkContractAddress(symbol, input.network).isVerified) throw new Error(`The ${symbol} contract is not verified for ${input.network}.`)
  if (!Number.isFinite(input.minNetProfitUsd ?? 0.5) || (input.minNetProfitUsd ?? 0.5) < 0) throw new Error('Minimum net profit must be a non-negative number.')
  if (!['Low', 'Medium', 'High', 'Critical'].includes(input.riskLevel)) throw new Error('Invalid risk level.')
  if (!Number.isInteger(input.riskScore) || input.riskScore < 0 || input.riskScore > 100) throw new Error('Invalid risk score.')

  const existing = await db.select().from(arbitrageBotTrades).where(and(
    eq(arbitrageBotTrades.userId, userId),
    eq(arbitrageBotTrades.requestId, input.requestId),
  )).limit(1)
  if (existing[0]) {
    const previous = existing[0]
    if (previous.symbol !== symbol || previous.network !== input.network || previous.buyExchange !== input.buyExchange || previous.sellExchange !== input.sellExchange || previous.buyAccountId !== input.buyAccountId || previous.sellAccountId !== input.sellAccountId || Number(previous.amountUsd) !== Number(input.amountUsd) || Number(previous.minNetProfitUsd) !== Number(input.minNetProfitUsd ?? 0.5) || Number(previous.maxSlippagePct) !== Number(input.slippagePct ?? 0.1) || previous.riskLevel !== input.riskLevel || previous.riskScore !== input.riskScore) {
      throw new Error('This request ID was already used for different trade details. Refresh the form before submitting a new order.')
    }
    return previous
  }

  let autoBuyMinProfitPct: number | null = null
  if (input.autoBuyExecution) {
    const [configRow] = await db.select({ configValue: arbitrageConfig.configValue }).from(arbitrageConfig)
      .where(eq(arbitrageConfig.configKey, `trader_sniper_v1_${userId}`)).limit(1)
    autoBuyMinProfitPct = validateSavedAutoBuyConfig(configRow?.configValue, input, symbol)
  }

  const [buyAccount, sellAccount] = await Promise.all([
    requireLiveAccount(userId, input.buyAccountId, input.buyExchange),
    requireLiveAccount(userId, input.sellAccountId, input.sellExchange),
  ])
  if (buyAccount.id === sellAccount.id) throw new Error('Buy and sell must use two distinct exchange accounts.')
  if (buyAccount.exchange === sellAccount.exchange) throw new Error('Buy and sell must use different exchanges.')

  const [buyPrice, sellPrice, destinationAddr] = await Promise.all([
    fetchPrice(buyAccount.exchange, symbol, 'ask'),
    fetchPrice(sellAccount.exchange, symbol, 'bid'),
    fetchDepositAddress(sellAccount, symbol, input.network),
  ])
  const amount = input.amountUsd / buyPrice
  const liveInput = { ...input, symbol, buyPrice, sellPrice, amount }
  const profit = computeProfitBreakdown(liveInput)
  const minProfit = input.minNetProfitUsd ?? 0.5
  if (profit.netProfitUsd < minProfit) {
    throw new Error(`Live quotes estimate net profit at $${profit.netProfitUsd.toFixed(2)}, below the $${minProfit.toFixed(2)} minimum. No buy order was submitted.`)
  }
  if (autoBuyMinProfitPct !== null && profit.netProfitPct < autoBuyMinProfitPct) {
    throw new Error(`Fresh live quotes estimate ${profit.netProfitPct.toFixed(3)}% net profit, below the configured ${autoBuyMinProfitPct.toFixed(3)}% minimum. No buy order was submitted.`)
  }
  const buyExchange = await createExchange(buyAccount.exchange, buyAccount)
  await buyExchange.loadMarkets()
  const buyBalance = await buyExchange.fetchBalance()
  const freeUsdt = Number(buyBalance?.free?.USDT ?? buyBalance?.USDT?.free ?? 0)
  if (!Number.isFinite(freeUsdt) || freeUsdt < input.amountUsd) {
    throw new Error(`The buy account has ${Number.isFinite(freeUsdt) ? freeUsdt.toFixed(2) : '0.00'} free USDT; $${input.amountUsd.toFixed(2)} is required. No buy order was submitted.`)
  }
  const pair = `${symbol}/USDT`
  const preciseAmount = Number(buyExchange.amountToPrecision(pair, amount))
  if (!Number.isFinite(preciseAmount) || preciseAmount <= 0) throw new Error('The exchange rejected the requested trade amount precision. No buy order was submitted.')

  const tradeSourceLabel = input.autoBuyExecution ? 'Sniper auto-buy' : 'Live buy'
  const values = {
    userId,
    symbol,
    network: input.network,
    buyExchange: input.buyExchange,
    sellExchange: input.sellExchange,
    buyAccountId: buyAccount.id,
    sellAccountId: sellAccount.id,
    buyPrice: buyPrice.toFixed(8),
    sellPrice: sellPrice.toFixed(8),
    amount: amount.toFixed(8),
    amountUsd: input.amountUsd.toFixed(2),
    grossProfitUsd: profit.grossProfitUsd.toFixed(4),
    feeBuyUsd: profit.feeBuyUsd.toFixed(4),
    feeSellUsd: profit.feeSellUsd.toFixed(4),
    feeNetworkUsd: profit.feeNetworkUsd.toFixed(4),
    netProfitUsd: profit.netProfitUsd.toFixed(4),
    netProfitPct: profit.netProfitPct.toFixed(4),
    riskLevel: input.riskLevel,
    riskScore: input.riskScore,
    minNetProfitUsd: minProfit.toFixed(4),
    maxSlippagePct: (input.slippagePct ?? 0.1).toFixed(4),
    status: 'buying',
    statusDetail: `${tradeSourceLabel} submitting one live market buy. Withdrawal and selling require separate confirmations.`,
    destinationAddr,
    requestId: input.requestId,
    startedAt: new Date(),
  }
  const reservation = await db.transaction(async tx => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${userId}, 0))`)
    const [sameRequest] = await tx.select().from(arbitrageBotTrades).where(and(
      eq(arbitrageBotTrades.userId, userId),
      eq(arbitrageBotTrades.requestId, input.requestId),
    )).limit(1)
    if (sameRequest) return { created: false as const, trade: sameRequest }

    if (input.autoBuyExecution) {
      const [configRow] = await tx.select({ configValue: arbitrageConfig.configValue }).from(arbitrageConfig)
        .where(eq(arbitrageConfig.configKey, `trader_sniper_v1_${userId}`)).limit(1)
      const latestMinProfitPct = validateSavedAutoBuyConfig(configRow?.configValue, input, symbol)
      if (latestMinProfitPct !== autoBuyMinProfitPct) {
        throw new Error('The automatic-buy profit settings changed during validation. Run a fresh scan before buying.')
      }
      const currentAccounts = await tx.select({
        id: exchangeAccounts.id,
        exchange: exchangeAccounts.exchange,
      }).from(exchangeAccounts).where(and(
        eq(exchangeAccounts.userId, userId),
        inArray(exchangeAccounts.id, [buyAccount.id, sellAccount.id]),
        eq(exchangeAccounts.isActive, true),
        eq(exchangeAccounts.tradeMode, 'live'),
        eq(exchangeAccounts.testStatus, 'ok'),
      ))
      const currentBuy = currentAccounts.find(account => account.id === buyAccount.id)
      const currentSell = currentAccounts.find(account => account.id === sellAccount.id)
      if (!currentBuy || !currentSell || currentBuy.exchange !== buyAccount.exchange || currentSell.exchange !== sellAccount.exchange) {
        throw new Error('A selected live account changed during validation. No order was submitted.')
      }
    }

    const [activeTrade] = await tx.select({ id: arbitrageBotTrades.id }).from(arbitrageBotTrades).where(and(
      eq(arbitrageBotTrades.userId, userId),
      inArray(arbitrageBotTrades.status, ['buying', 'awaiting_withdrawal', 'withdrawing', 'awaiting_deposit_confirmation', 'selling', 'needs_review']),
    )).limit(1)
    if (activeTrade) throw new Error('An unresolved live trade already exists. Review or complete it before starting another buy.')

    const [trade] = await tx.insert(arbitrageBotTrades).values(values).onConflictDoNothing({
      target: [arbitrageBotTrades.userId, arbitrageBotTrades.requestId],
    }).returning()
    if (!trade) throw new Error('Could not reserve the trade request. No order was submitted.')
    return { created: true as const, trade }
  })
  if (!reservation.created) {
    const duplicate = reservation.trade
    if (duplicate.symbol !== symbol || duplicate.network !== input.network || duplicate.buyExchange !== input.buyExchange || duplicate.sellExchange !== input.sellExchange || duplicate.buyAccountId !== input.buyAccountId || duplicate.sellAccountId !== input.sellAccountId || Number(duplicate.amountUsd) !== Number(input.amountUsd) || Number(duplicate.minNetProfitUsd) !== Number(input.minNetProfitUsd ?? 0.5) || Number(duplicate.maxSlippagePct) !== Number(input.slippagePct ?? 0.1) || duplicate.riskLevel !== input.riskLevel || duplicate.riskScore !== input.riskScore) {
      throw new Error('This request ID was already used for different trade details. Refresh the form before submitting a new order.')
    }
    return duplicate
  }
  const created = reservation.trade

  try {
    const order = await buyExchange.createMarketBuyOrder(pair, preciseAmount)
    const filled = Number(order.filled)
    const average = Number(order.average ?? order.price)
    if (!order.id || !Number.isFinite(filled) || filled <= 0 || !Number.isFinite(average) || average <= 0) {
      return updateTrade(userId, created.id, {
        status: 'needs_review',
        buyOrderId: order.id ? String(order.id) : null,
        statusDetail: `${tradeSourceLabel} response did not confirm a complete buy fill. Inspect the exchange order before taking any further action.`,
        errorMessage: 'Ambiguous or incomplete exchange buy response; automatic retries are disabled.',
      })
    }
    if (order.status !== 'closed' || filled + 1e-10 < preciseAmount) {
      return updateTrade(userId, created.id, {
        status: 'needs_review',
        buyOrderId: String(order.id),
        buyPrice: average.toFixed(8),
        amount: filled.toFixed(8),
        statusDetail: `${tradeSourceLabel} order was partial or is not confirmed closed. Inspect it on the exchange before continuing.`,
        errorMessage: 'Partial or unsettled buy order; automatic retries are disabled.',
      })
    }
    const adverseSlippagePct = ((average - buyPrice) / buyPrice) * 100
    const actualCost = Number(order.cost ?? average * filled)
    if (adverseSlippagePct > (input.slippagePct ?? 0.1) || actualCost > input.amountUsd * (1 + (input.slippagePct ?? 0.1) / 100)) {
      return updateTrade(userId, created.id, {
        status: 'needs_review',
        buyOrderId: String(order.id),
        buyPrice: average.toFixed(8),
        amount: filled.toFixed(8),
        statusDetail: `${tradeSourceLabel} fill exceeded the approved slippage or capital tolerance. No withdrawal was submitted; manage the purchased asset on the buy exchange.`,
        errorMessage: `Observed buy slippage was ${adverseSlippagePct.toFixed(3)}%. Automatic continuation is disabled.`,
      })
    }
    return updateTrade(userId, created.id, {
      status: 'awaiting_withdrawal',
      buyOrderId: String(order.id),
      buyPrice: average.toFixed(8),
      amount: filled.toFixed(8),
      statusDetail: `${tradeSourceLabel} fill confirmed (${filled.toFixed(8)} ${symbol}). Review the destination address and network, then explicitly authorize withdrawal. No withdrawal or sell has occurred.`,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown exchange error'
    return updateTrade(userId, created.id, {
      status: 'needs_review',
      statusDetail: `${tradeSourceLabel} request may have reached the exchange. Inspect the exchange directly before retrying; automatic retries are disabled.`,
      errorMessage: message.slice(0, 1000),
    })
  }
}

export async function submitBotWithdrawal(tradeId: number): Promise<BotTradeRow> {
  const userId = await getUserId()
  if (isPaperOnlyRuntime()) throw new Error('Live withdrawals are disabled outside the production environment.')
  const trade = await getTrade(userId, tradeId)
  if (trade.status !== 'awaiting_withdrawal') throw new Error('This trade is not ready for a withdrawal.')
  if (!trade.destinationAddr) throw new Error('The destination address is missing. No withdrawal was submitted.')
  const [buyAccount, sellAccount] = await Promise.all([
    requireLiveAccount(userId, trade.buyAccountId, trade.buyExchange),
    requireLiveAccount(userId, trade.sellAccountId, trade.sellExchange),
  ])
  const exchange = await createExchange(buyAccount.exchange, buyAccount)
  await exchange.loadMarkets()
  const [balance, liveSellPrice] = await Promise.all([
    exchange.fetchBalance(),
    fetchPrice(sellAccount.exchange, trade.symbol, 'bid'),
  ])
  const freeAsset = Number(balance?.free?.[trade.symbol] ?? balance?.[trade.symbol]?.free ?? 0)
  if (!Number.isFinite(freeAsset) || freeAsset + 1e-10 < Number(trade.amount)) {
    throw new Error(`The buy account has ${Number.isFinite(freeAsset) ? freeAsset : 0} free ${trade.symbol}; ${trade.amount} is required. No withdrawal was submitted.`)
  }
  const maxSlippagePct = Number(trade.maxSlippagePct)
  const referenceSellPrice = Number(trade.sellPrice)
  const adverseSellSlippagePct = ((referenceSellPrice - liveSellPrice) / referenceSellPrice) * 100
  if (!Number.isFinite(maxSlippagePct) || !Number.isFinite(adverseSellSlippagePct) || adverseSellSlippagePct > maxSlippagePct) {
    throw new Error(`The current sell quote exceeds the approved ${maxSlippagePct}% slippage limit. No withdrawal was submitted.`)
  }
  const minProfit = Number(trade.minNetProfitUsd)
  const currentProfit = computeProfitBreakdown({
    symbol: trade.symbol,
    network: trade.network,
    buyExchange: trade.buyExchange,
    sellExchange: trade.sellExchange,
    buyPrice: Number(trade.buyPrice),
    sellPrice: liveSellPrice,
    amount: Number(trade.amount),
    amountUsd: Number(trade.amountUsd),
    riskLevel: trade.riskLevel ?? 'Medium',
    riskScore: trade.riskScore ?? 50,
    slippagePct: maxSlippagePct,
    minNetProfitUsd: minProfit,
  })
  if (currentProfit.netProfitUsd < minProfit) {
    throw new Error(`The current quote is below the stored $${minProfit.toFixed(2)} minimum net profit. No withdrawal was submitted.`)
  }
  const amount = Number(trade.amount)
  const preciseAmount = Number(exchange.currencyToPrecision(trade.symbol, amount))
  if (!Number.isFinite(preciseAmount) || preciseAmount <= 0) throw new Error('The exchange rejected the withdrawal amount precision. No withdrawal was submitted.')
  const [claimed] = await db.update(arbitrageBotTrades).set({
    status: 'withdrawing',
    statusDetail: `Submitting ${trade.amount} ${trade.symbol} to the previously reviewed address on ${trade.network}.`,
    updatedAt: new Date(),
  }).where(and(
    eq(arbitrageBotTrades.id, trade.id),
    eq(arbitrageBotTrades.userId, userId),
    eq(arbitrageBotTrades.status, 'awaiting_withdrawal'),
  )).returning()
  if (!claimed) throw new Error('This withdrawal was already started or the trade state changed.')

  try {
    const result = await exchange.withdraw(trade.symbol, preciseAmount, trade.destinationAddr, undefined, { network: trade.network })
    const txId = result?.id ?? result?.txid
    const sentAmount = Number(result?.amount ?? preciseAmount)
    if (!Number.isFinite(sentAmount) || sentAmount <= 0 || sentAmount > preciseAmount + 1e-10) {
      return updateTrade(userId, trade.id, {
        status: 'needs_review',
        statusDetail: 'The withdrawal response has an unexpected amount. Inspect the exchange directly before continuing.',
        errorMessage: 'Ambiguous withdrawal amount; automatic retries are disabled.',
      })
    }
    if (!txId) {
      return updateTrade(userId, trade.id, {
        status: 'needs_review',
        statusDetail: 'The withdrawal response did not include a transaction reference. Check the exchange directly before taking further action.',
        errorMessage: 'Ambiguous withdrawal response; automatic retries are disabled.',
      })
    }
    return updateTrade(userId, trade.id, {
      status: 'awaiting_deposit_confirmation',
      amount: sentAmount.toFixed(8),
      withdrawTxId: String(txId),
      statusDetail: `Withdrawal submitted (TX ${String(txId)}). Verify the full ${trade.symbol} deposit is credited and spendable on ${trade.sellExchange}; selling is not automatic.`,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown exchange error'
    return updateTrade(userId, trade.id, {
      status: 'needs_review',
      statusDetail: 'The withdrawal request may have reached the exchange. Inspect its withdrawal history before retrying; automatic retries are disabled.',
      errorMessage: message.slice(0, 1000),
    })
  }
}

export async function confirmBotDepositAndSell(tradeId: number, confirmed: boolean): Promise<BotTradeRow> {
  const userId = await getUserId()
  if (isPaperOnlyRuntime()) throw new Error('Live sell orders are disabled outside the production environment.')
  if (confirmed !== true) throw new Error('Explicit confirmation of the credited deposit is required.')
  const trade = await getTrade(userId, tradeId)
  if (trade.status !== 'awaiting_deposit_confirmation') throw new Error('This trade is not waiting for deposit confirmation.')
  const account = await requireLiveAccount(userId, trade.sellAccountId, trade.sellExchange)
  const exchange = await createExchange(account.exchange, account)
  await exchange.loadMarkets()
  const [balance, liveSellPrice] = await Promise.all([
    exchange.fetchBalance(),
    fetchPrice(account.exchange, trade.symbol, 'bid'),
  ])
  const freeBalance = Number(balance?.free?.[trade.symbol] ?? balance?.[trade.symbol]?.free ?? 0)
  const amount = Number(trade.amount)
  if (!Number.isFinite(freeBalance) || freeBalance + 1e-10 < amount) {
    throw new Error(`The sell account has ${Number.isFinite(freeBalance) ? freeBalance : 0} free ${trade.symbol}; ${amount} is required. No sell order was submitted.`)
  }
  const maxSlippagePct = Number(trade.maxSlippagePct)
  const referenceSellPrice = Number(trade.sellPrice)
  const adverseSellSlippagePct = ((referenceSellPrice - liveSellPrice) / referenceSellPrice) * 100
  if (!Number.isFinite(maxSlippagePct) || !Number.isFinite(adverseSellSlippagePct) || adverseSellSlippagePct > maxSlippagePct) {
    throw new Error(`The current sell quote exceeds the approved ${maxSlippagePct}% slippage limit. No sell order was submitted.`)
  }
  const minProfit = Number(trade.minNetProfitUsd)
  const currentProfit = computeProfitBreakdown({
    symbol: trade.symbol,
    network: trade.network,
    buyExchange: trade.buyExchange,
    sellExchange: trade.sellExchange,
    buyPrice: Number(trade.buyPrice),
    sellPrice: liveSellPrice,
    amount,
    amountUsd: Number(trade.amountUsd),
    riskLevel: trade.riskLevel ?? 'Medium',
    riskScore: trade.riskScore ?? 50,
    slippagePct: maxSlippagePct,
    minNetProfitUsd: minProfit,
  })
  if (currentProfit.netProfitUsd < minProfit) {
    throw new Error(`The current quote is below the stored $${minProfit.toFixed(2)} minimum net profit. No sell order was submitted.`)
  }
  const pair = `${trade.symbol}/USDT`
  const preciseAmount = Number(exchange.amountToPrecision(pair, amount))
  if (!Number.isFinite(preciseAmount) || preciseAmount <= 0) throw new Error('The exchange rejected the sell amount precision. No sell order was submitted.')

  const [claimed] = await db.update(arbitrageBotTrades).set({
    status: 'selling',
    sellPrice: liveSellPrice.toFixed(8),
    depositConfirmedAt: new Date(),
    statusDetail: 'The user confirmed the credited deposit. The server verified free balance, refreshed the sell quote, and rechecked the stored risk limits before submitting one live market sell.',
    updatedAt: new Date(),
  }).where(and(
    eq(arbitrageBotTrades.id, trade.id),
    eq(arbitrageBotTrades.userId, userId),
    eq(arbitrageBotTrades.status, 'awaiting_deposit_confirmation'),
  )).returning()
  if (!claimed) throw new Error('This sell was already started or the trade state changed.')

  try {
    const order = await exchange.createMarketSellOrder(pair, preciseAmount)
    const filled = Number(order.filled)
    const average = Number(order.average ?? order.price)
    if (!order.id || !Number.isFinite(filled) || filled <= 0 || !Number.isFinite(average) || average <= 0) {
      return updateTrade(userId, trade.id, {
        status: 'needs_review',
        sellOrderId: order.id ? String(order.id) : null,
        statusDetail: 'The exchange response did not confirm a sell fill. Inspect the exchange order before taking any further action.',
        errorMessage: 'Ambiguous sell response; automatic retries are disabled.',
      })
    }
    const buyPrice = Number(trade.buyPrice)
    const grossProfit = (average - buyPrice) * filled
    const feeBuyUsd = Number(trade.feeBuyUsd ?? 0)
    const feeSellUsd = Number(trade.feeSellUsd ?? 0)
    const feeNetworkUsd = Number(trade.feeNetworkUsd ?? 0)
    const netProfit = grossProfit - feeBuyUsd - feeSellUsd - feeNetworkUsd
    const netProfitPct = Number(trade.amountUsd) > 0 ? netProfit / Number(trade.amountUsd) * 100 : 0
    const fullyClosed = order.status === 'closed' && filled + 1e-10 >= preciseAmount
    return updateTrade(userId, trade.id, {
      status: fullyClosed ? 'completed' : 'needs_review',
      sellOrderId: String(order.id),
      sellPrice: average.toFixed(8),
      amount: filled.toFixed(8),
      grossProfitUsd: grossProfit.toFixed(4),
      netProfitUsd: netProfit.toFixed(4),
      netProfitPct: netProfitPct.toFixed(4),
      completedAt: fullyClosed ? new Date() : null,
      statusDetail: fullyClosed
        ? `Sell fill confirmed at $${average.toFixed(8)}. Realized P&L is estimated from reported fills; exchange fees and network charges may differ.`
        : 'The sell order was partial or remains open. Inspect the exchange and manage any remainder manually; automatic retries are disabled.',
      errorMessage: fullyClosed ? null : 'Partial or unsettled sell order; automatic retries are disabled.',
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown exchange error'
    return updateTrade(userId, trade.id, {
      status: 'needs_review',
      statusDetail: 'The sell request may have reached the exchange. Inspect the exchange order before retrying; automatic retries are disabled.',
      errorMessage: message.slice(0, 1000),
    })
  }
}

export async function getBotTradeHistory(limit = 50): Promise<BotTradeRow[]> {
  const userId = await getUserId()
  const safeLimit = Number.isInteger(limit) ? Math.max(1, Math.min(limit, 100)) : 50
  return db.select().from(arbitrageBotTrades)
    .where(eq(arbitrageBotTrades.userId, userId))
    .orderBy(desc(arbitrageBotTrades.createdAt))
    .limit(safeLimit)
}

export async function cancelBotTrade(tradeId: number): Promise<void> {
  const userId = await getUserId()
  const trade = await getTrade(userId, tradeId)
  if (!['pending', 'awaiting_withdrawal'].includes(trade.status)) throw new Error('This trade can no longer be cancelled from the app.')
  const [cancelled] = await db.update(arbitrageBotTrades).set({
    status: 'cancelled',
    statusDetail: trade.status === 'awaiting_withdrawal'
      ? 'Workflow stopped before withdrawal. The purchased asset remains on the buy exchange; manage it there manually.'
      : 'Trade cancelled before any exchange order was submitted.',
    updatedAt: new Date(),
  }).where(and(
    eq(arbitrageBotTrades.id, trade.id),
    eq(arbitrageBotTrades.userId, userId),
    eq(arbitrageBotTrades.status, trade.status),
  )).returning({ id: arbitrageBotTrades.id })
  if (!cancelled) throw new Error('The trade state changed before cancellation.')
}

export async function fetchLivePricesForPair(
  buyExchange: string, sellExchange: string, symbol: string,
): Promise<{ buyPrice: number | null; sellPrice: number | null }> {
  await getUserId()
  const normalizedSymbol = typeof symbol === 'string' ? symbol.trim().toUpperCase() : ''
  if (!/^[A-Z0-9]{2,12}$/.test(normalizedSymbol) || normalizedSymbol === 'USDT') return { buyPrice: null, sellPrice: null }
  const [buyPrice, sellPrice] = await Promise.all([
    fetchPrice(getCcxtId(buyExchange), normalizedSymbol, 'ask').catch(() => null),
    fetchPrice(getCcxtId(sellExchange), normalizedSymbol, 'bid').catch(() => null),
  ])
  return { buyPrice, sellPrice }
}
