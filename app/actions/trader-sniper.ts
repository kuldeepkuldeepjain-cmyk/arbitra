'use server'

import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { arbitrageBotTrades, arbitrageConfig, exchangeAccounts } from '@/lib/db/schema'
import { and, desc, eq, inArray } from 'drizzle-orm'
import { headers } from 'next/headers'
import { fetchPricesViaCcxt } from '@/lib/services/ccxt-fetcher'
import { detectArbitrageOpportunities } from '@/lib/services/exchanges'
import { EXCHANGE_TAKER_FEE, NETWORK_TRANSFER_MINS } from '@/lib/arb-bot-utils'
import { executeBotTrade, getBotTradeAccounts } from '@/app/actions/arbitrage-bot'
import { randomUUID } from 'node:crypto'
import { isPaperOnlyRuntime } from '@/lib/runtime-mode'

export interface TraderSniperConfig {
  enabled: boolean
  autoScan: boolean
  autoBuyEnabled: boolean
  autoBuyBuyAccountId: number | null
  autoBuySellAccountId: number | null
  scanIntervalSeconds: 15 | 30 | 60
  tradeAmountUsd: number
  minNetProfitPct: number
  minNetProfitUsd: number
  maxTransferMin: number
  preferredCoins: string[]
  preferredNetworks: string[]
}

const DEFAULT_CONFIG: TraderSniperConfig = {
  enabled: false,
  autoScan: false,
  autoBuyEnabled: false,
  autoBuyBuyAccountId: null,
  autoBuySellAccountId: null,
  scanIntervalSeconds: 30,
  tradeAmountUsd: 250,
  minNetProfitPct: 0.35,
  minNetProfitUsd: 1.5,
  maxTransferMin: 20,
  preferredCoins: ['BTC', 'ETH', 'SOL', 'BNB', 'XRP'],
  preferredNetworks: ['TRC20', 'BEP20', 'SOL'],
}

const ALLOWED_COINS = new Set(['BTC', 'ETH', 'BNB', 'SOL', 'XRP', 'DOGE', 'ADA', 'AVAX', 'LTC', 'LINK', 'ARB', 'OP', 'SUI', 'APT', 'AAVE', 'CRV', 'UNI', 'ATOM', 'DOT', 'NEAR', 'FET', 'RENDER', 'TAO', 'SHIB', 'PEPE', 'FLOKI', 'BONK', 'MATIC', 'JUP', 'PYTH', 'TON', 'INJ', 'FIL', 'ICP'])
const ALLOWED_NETWORKS = new Set(['TRC20', 'BEP20', 'ERC20', 'SOL', 'Polygon', 'Avalanche', 'BTC', 'XRP', 'ADA'])
const CATEGORIES: Record<string, 'major' | 'alt' | 'meme' | 'defi' | 'ai' | 'l2'> = {
  BTC: 'major', ETH: 'major', BNB: 'major', SOL: 'major', XRP: 'major', DOGE: 'major', ADA: 'major', AVAX: 'major', LTC: 'major', LINK: 'major',
  ARB: 'l2', OP: 'l2', SUI: 'l2', APT: 'l2', AAVE: 'defi', CRV: 'defi', UNI: 'defi', ATOM: 'defi', DOT: 'defi', NEAR: 'alt',
  FET: 'ai', RENDER: 'ai', TAO: 'ai', SHIB: 'meme', PEPE: 'meme', FLOKI: 'meme', BONK: 'meme', MATIC: 'l2', JUP: 'alt', PYTH: 'alt', TON: 'alt', INJ: 'alt', FIL: 'alt', ICP: 'alt',
}
const ALLOWED_COIN_LIST = new Set(ALLOWED_COINS)

async function getUserId() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user?.id) throw new Error('Unauthorized')
  return session.user.id
}

function userConfigKey(userId: string) {
  return `trader_sniper_v1_${userId}`
}

function parseStoredConfig(value: unknown): TraderSniperConfig {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { ...DEFAULT_CONFIG }
  return { ...DEFAULT_CONFIG, ...(value as Partial<TraderSniperConfig>) }
}

export async function getTraderSniperConfig(): Promise<TraderSniperConfig> {
  const userId = await getUserId()
  const [row] = await db.select({ configValue: arbitrageConfig.configValue })
    .from(arbitrageConfig)
    .where(eq(arbitrageConfig.configKey, userConfigKey(userId)))
    .limit(1)
  return row ? parseStoredConfig(row.configValue) : { ...DEFAULT_CONFIG }
}

export async function scanTraderSniperOpportunities(symbols: string[]) {
  const userId = await getUserId()
  if (!Array.isArray(symbols) || symbols.length === 0 || symbols.length > 20 || !symbols.every(symbol => typeof symbol === 'string' && ALLOWED_COIN_LIST.has(symbol))) {
    throw new Error('Select up to 20 supported coins before scanning.')
  }

  const accounts = await db.select({ exchange: exchangeAccounts.exchange })
    .from(exchangeAccounts)
    .where(and(eq(exchangeAccounts.userId, userId), eq(exchangeAccounts.isActive, true)))
    .orderBy(desc(exchangeAccounts.createdAt))
    .limit(20)
  const exchangeIds = [...new Set(accounts.map(account => account.exchange).filter(exchange => /^[a-z0-9]+$/.test(exchange)))].slice(0, 6)
  if (exchangeIds.length < 2) return []

  const prices = await fetchPricesViaCcxt(symbols, {}, { publicOnly: true, exchangeIds })
  const freshPrices = prices.filter(price => price.source === 'ccxt-public' && Date.now() - price.timestamp <= 15_000)
  const raw = detectArbitrageOpportunities(freshPrices, 0.1)

  return raw.slice(0, 40).map((opp, index) => {
    const buyExchange = opp.buyExchange
    const sellExchange = opp.sellExchange
    const buyFee = EXCHANGE_TAKER_FEE[buyExchange] ?? 0.2
    const sellFee = EXCHANGE_TAKER_FEE[sellExchange] ?? 0.2
    const spread = opp.profitPercentage
    const estimatedAfterTradeFees = Math.max(0, spread - buyFee - sellFee)
    return {
      id: `sniper-${opp.symbol}-${buyExchange}-${sellExchange}-${Date.now()}-${index}`,
      symbol: opp.symbol,
      category: CATEGORIES[opp.symbol] ?? 'alt',
      buyExchange,
      sellExchange,
      buyPrice: opp.buyPrice,
      sellPrice: opp.sellPrice,
      spread,
      netProfit: estimatedAfterTradeFees,
      volume24h: 0,
      liquidity: 'Medium' as const,
      risk: spread > 2 ? 'High' as const : spread > 0.8 ? 'Medium' as const : 'Low' as const,
      detectedAt: new Date().toISOString(),
    }
  })
}

export async function saveTraderSniperConfig(input: Partial<TraderSniperConfig>): Promise<TraderSniperConfig> {
  const userId = await getUserId()
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Invalid sniper configuration.')

  const [currentRow] = await db.select({ configValue: arbitrageConfig.configValue })
    .from(arbitrageConfig)
    .where(eq(arbitrageConfig.configKey, userConfigKey(userId)))
    .limit(1)
  const current = parseStoredConfig(currentRow?.configValue)
  const next = { ...current }

  if ('enabled' in input) {
    if (typeof input.enabled !== 'boolean') throw new Error('Enabled must be true or false.')
    next.enabled = input.enabled
  }
  if ('autoScan' in input) {
    if (typeof input.autoScan !== 'boolean') throw new Error('Auto-scan must be true or false.')
    next.autoScan = input.autoScan
  }
  if ('autoBuyEnabled' in input) {
    if (typeof input.autoBuyEnabled !== 'boolean') throw new Error('Automatic live buys must be true or false.')
    next.autoBuyEnabled = input.autoBuyEnabled
  }
  if ('autoBuyBuyAccountId' in input) {
    const accountId = input.autoBuyBuyAccountId
    if (accountId !== undefined && accountId !== null && (!Number.isSafeInteger(accountId) || accountId <= 0)) throw new Error('Choose a valid live buy account.')
    next.autoBuyBuyAccountId = accountId ?? null
  }
  if ('autoBuySellAccountId' in input) {
    const accountId = input.autoBuySellAccountId
    if (accountId !== undefined && accountId !== null && (!Number.isSafeInteger(accountId) || accountId <= 0)) throw new Error('Choose a valid live sell account.')
    next.autoBuySellAccountId = accountId ?? null
  }
  if ('scanIntervalSeconds' in input) {
    if (![15, 30, 60].includes(Number(input.scanIntervalSeconds))) throw new Error('Choose a scan interval of 15, 30, or 60 seconds.')
    next.scanIntervalSeconds = Number(input.scanIntervalSeconds) as TraderSniperConfig['scanIntervalSeconds']
  }
  if ('tradeAmountUsd' in input) {
    if (typeof input.tradeAmountUsd !== 'number' || !Number.isFinite(input.tradeAmountUsd) || input.tradeAmountUsd < 50 || input.tradeAmountUsd > 2500) throw new Error('Trade size must be between $50 and $2,500.')
    next.tradeAmountUsd = input.tradeAmountUsd
  }
  if ('minNetProfitPct' in input) {
    if (typeof input.minNetProfitPct !== 'number' || !Number.isFinite(input.minNetProfitPct) || input.minNetProfitPct < 0 || input.minNetProfitPct > 10) throw new Error('Minimum profit percent must be between 0 and 10.')
    next.minNetProfitPct = input.minNetProfitPct
  }
  if ('minNetProfitUsd' in input) {
    if (typeof input.minNetProfitUsd !== 'number' || !Number.isFinite(input.minNetProfitUsd) || input.minNetProfitUsd < 0 || input.minNetProfitUsd > 500) throw new Error('Minimum profit must be between $0 and $500.')
    next.minNetProfitUsd = input.minNetProfitUsd
  }
  if ('maxTransferMin' in input) {
    if (typeof input.maxTransferMin !== 'number' || !Number.isFinite(input.maxTransferMin) || input.maxTransferMin < 1 || input.maxTransferMin > 120) throw new Error('Maximum transfer time must be between 1 and 120 minutes.')
    next.maxTransferMin = input.maxTransferMin
  }
  if ('preferredCoins' in input) {
    if (!Array.isArray(input.preferredCoins) || input.preferredCoins.length === 0 || input.preferredCoins.length > 20 || !input.preferredCoins.every(coin => typeof coin === 'string' && ALLOWED_COINS.has(coin))) throw new Error('One or more selected coins are not supported.')
    next.preferredCoins = [...new Set(input.preferredCoins)]
  }
  if ('preferredNetworks' in input) {
    if (!Array.isArray(input.preferredNetworks) || input.preferredNetworks.length === 0 || input.preferredNetworks.length > ALLOWED_NETWORKS.size || !input.preferredNetworks.every(network => typeof network === 'string' && ALLOWED_NETWORKS.has(network))) throw new Error('One or more selected networks are not supported.')
    next.preferredNetworks = [...new Set(input.preferredNetworks)]
  }

  if (next.autoBuyEnabled) {
    if (!next.enabled || !next.autoScan) throw new Error('Turn on the bot and dashboard auto-scan before enabling automatic live buys.')
    if (!next.autoBuyBuyAccountId || !next.autoBuySellAccountId || next.autoBuyBuyAccountId === next.autoBuySellAccountId) {
      throw new Error('Choose two different tested live exchange accounts before enabling automatic live buys.')
    }
    const selectedAccounts = await db.select({ id: exchangeAccounts.id, exchange: exchangeAccounts.exchange, tradeMode: exchangeAccounts.tradeMode, testStatus: exchangeAccounts.testStatus })
      .from(exchangeAccounts)
      .where(and(eq(exchangeAccounts.userId, userId), eq(exchangeAccounts.isActive, true)))
    const buyAccount = selectedAccounts.find(account => account.id === next.autoBuyBuyAccountId)
    const sellAccount = selectedAccounts.find(account => account.id === next.autoBuySellAccountId)
    if (!buyAccount || !sellAccount || buyAccount.tradeMode !== 'live' || sellAccount.tradeMode !== 'live' || buyAccount.testStatus !== 'ok' || sellAccount.testStatus !== 'ok') {
      throw new Error('Both selected accounts must be active, tested, and configured for live trading.')
    }
    if (buyAccount.exchange === sellAccount.exchange) throw new Error('Choose accounts on two different exchanges.')
  }

  await db.insert(arbitrageConfig).values({
    configKey: userConfigKey(userId),
    configValue: next,
    updatedBy: userId,
    updatedAt: new Date(),
  }).onConflictDoUpdate({
    target: arbitrageConfig.configKey,
    set: { configValue: next, updatedBy: userId, updatedAt: new Date() },
  })

  return next
}

const AUTO_BUY_NETWORK_BY_COIN: Record<string, string> = {
  BTC: 'BTC', ETH: 'ERC20', BNB: 'BEP20', SOL: 'SOL', XRP: 'XRP', ADA: 'ADA',
  AVAX: 'Avalanche', MATIC: 'Polygon',
}

export async function runTraderSniperAutoBuy() {
  const config = await getTraderSniperConfig()
  if (!config.enabled || !config.autoScan || config.autoBuyEnabled !== true) return null
  if (isPaperOnlyRuntime()) throw new Error('Automatic live buys are unavailable while the project is in paper-only mode.')
  if (!Number.isSafeInteger(config.autoBuyBuyAccountId) || !Number.isSafeInteger(config.autoBuySellAccountId) || !config.autoBuyBuyAccountId || !config.autoBuySellAccountId || config.autoBuyBuyAccountId === config.autoBuySellAccountId) {
    throw new Error('Select two tested live accounts in Sniper settings before automatic buying.')
  }

  const accounts = await getBotTradeAccounts()
  const buyAccount = accounts.find(account => account.id === config.autoBuyBuyAccountId)
  const sellAccount = accounts.find(account => account.id === config.autoBuySellAccountId)
  if (!buyAccount || !sellAccount || buyAccount.exchange === sellAccount.exchange) {
    throw new Error('The selected live accounts are no longer available. Pause automatic buying and review Sniper settings.')
  }

  const session = await auth.api.getSession({ headers: await headers() })
  const userId = session?.user?.id
  if (!userId) throw new Error('Unauthorized')
  const unresolved = await db.select({ id: arbitrageBotTrades.id })
    .from(arbitrageBotTrades)
    .where(and(
      eq(arbitrageBotTrades.userId, userId),
      inArray(arbitrageBotTrades.status, ['buying', 'awaiting_withdrawal', 'withdrawing', 'awaiting_deposit_confirmation', 'selling', 'needs_review']),
    ))
    .limit(1)
  if (unresolved.length > 0) return null

  const [recentTrade] = await db.select({ startedAt: arbitrageBotTrades.startedAt })
    .from(arbitrageBotTrades)
    .where(eq(arbitrageBotTrades.userId, userId))
    .orderBy(desc(arbitrageBotTrades.startedAt))
    .limit(1)
  if (recentTrade?.startedAt && Date.now() - recentTrade.startedAt.getTime() < 5 * 60 * 1000) return null

  const opportunities = await scanTraderSniperOpportunities(config.preferredCoins)
  const candidate = opportunities
    .filter(opp => opp.buyExchange.toLowerCase() === buyAccount.exchangeLabel.toLowerCase() && opp.sellExchange.toLowerCase() === sellAccount.exchangeLabel.toLowerCase())
    .filter(opp => opp.netProfit >= config.minNetProfitPct && config.tradeAmountUsd * opp.netProfit / 100 >= config.minNetProfitUsd)
    .map(opp => ({ opportunity: opp, network: AUTO_BUY_NETWORK_BY_COIN[opp.symbol] ?? config.preferredNetworks[0] }))
    .filter(item => config.preferredNetworks.includes(item.network) && (NETWORK_TRANSFER_MINS[item.network] ?? 5) <= config.maxTransferMin)
    .sort((a, b) => b.opportunity.netProfit - a.opportunity.netProfit)[0]
  if (!candidate) return null

  const { opportunity, network } = candidate
  return executeBotTrade({
    symbol: opportunity.symbol,
    network,
    buyExchange: opportunity.buyExchange,
    sellExchange: opportunity.sellExchange,
    buyAccountId: buyAccount.id,
    sellAccountId: sellAccount.id,
    buyPrice: opportunity.buyPrice,
    sellPrice: opportunity.sellPrice,
    amount: config.tradeAmountUsd / opportunity.buyPrice,
    amountUsd: config.tradeAmountUsd,
    riskLevel: opportunity.risk,
    riskScore: Math.min(100, Math.max(0, Math.round(opportunity.netProfit * 20))),
    slippagePct: 0.1,
    minNetProfitUsd: config.minNetProfitUsd,
    requestId: randomUUID(),
    liveOrderConfirmation: true,
  })
}
