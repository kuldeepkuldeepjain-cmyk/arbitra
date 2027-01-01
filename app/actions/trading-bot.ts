'use server'

import { db } from '@/lib/db'
import { tradingBots, dcaOrders, exchangeAccounts } from '@/lib/db/schema'
import { eq, desc, and, sql, inArray } from 'drizzle-orm'
import { auth } from '@/lib/auth'
import { headers } from 'next/headers'
import type { DcaConfig } from '@/lib/trading-bot-constants'
import { fetchLiveTickerPrice, placeTradeOrder } from '@/app/actions/exchanges'

async function requireSession() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) throw new Error('Unauthorized')
  return session.user
}

// ─── Create a new bot ──────────────────────────────────────────────────────────
export async function createTradingBot(input: {
  name: string
  strategy: 'dca'
  marketType: 'spot' | 'futures'
  exchange: string
  exchangeAccountId: number | null
  symbol: string
  baseCurrency: string
  quoteCurrency: string
  config: DcaConfig
}) {
  const currentUser = await requireSession()

  // Validate DCA config
  const { config } = input
  if (config.baseOrderSize < 5) throw new Error('Base order size must be at least $5')
  if (config.safetyOrderSize < 5) throw new Error('Safety order size must be at least $5')
  if (config.maxSafetyOrders < 1 || config.maxSafetyOrders > 10) throw new Error('Max safety orders must be 1–10')
  if (config.priceDeviationPct < 0.5 || config.priceDeviationPct > 20) throw new Error('Price deviation must be 0.5%–20%')
  if (config.takeProfitPct < 0.1 || config.takeProfitPct > 50) throw new Error('Take profit must be 0.1%–50%')
  if (input.marketType === 'futures') {
    const lev = config.leverage ?? 1
    if (lev < 1 || lev > 10) throw new Error('Leverage must be 1–10x')
  }

  // Verify exchange account belongs to user if provided
  if (input.exchangeAccountId) {
    const [acct] = await db
      .select({ id: exchangeAccounts.id })
      .from(exchangeAccounts)
      .where(and(
        eq(exchangeAccounts.id, input.exchangeAccountId),
        eq(exchangeAccounts.userId, currentUser.id),
      ))
      .limit(1)
    if (!acct) throw new Error('Exchange account not found')
  }

  const [bot] = await db.insert(tradingBots).values({
    userId: currentUser.id,
    name: input.name,
    strategy: input.strategy,
    marketType: input.marketType,
    exchange: input.exchange,
    exchangeAccountId: input.exchangeAccountId,
    symbol: input.symbol,
    baseCurrency: input.baseCurrency,
    quoteCurrency: input.quoteCurrency,
    status: 'stopped',
    config: input.config as Record<string, unknown>,
  }).returning()

  return bot
}

// ─── Get all bots for current user ─────────────────────────────────────────────
export async function getMyBots() {
  const currentUser = await requireSession()

  const bots = await db
    .select({
      bot: tradingBots,
      exchangeLabel: exchangeAccounts.label,
      exchangeApiKey: exchangeAccounts.apiKey,
    })
    .from(tradingBots)
    .leftJoin(exchangeAccounts, eq(tradingBots.exchangeAccountId, exchangeAccounts.id))
    .where(eq(tradingBots.userId, currentUser.id))
    .orderBy(desc(tradingBots.createdAt))

  return bots.map(r => ({
    ...r.bot,
    exchangeLabel: r.exchangeLabel,
    hasApiKey: !!r.exchangeApiKey,
  }))
}

// ─── Get orders for a bot ──────────────────────────────────────────────────────
export async function getBotOrders(botId: number) {
  const currentUser = await requireSession()

  // Verify ownership
  const [bot] = await db.select({ userId: tradingBots.userId })
    .from(tradingBots)
    .where(eq(tradingBots.id, botId))
    .limit(1)
  if (!bot || bot.userId !== currentUser.id) throw new Error('Bot not found')

  return db
    .select()
    .from(dcaOrders)
    .where(eq(dcaOrders.botId, botId))
    .orderBy(desc(dcaOrders.createdAt))
    .limit(50)
}

// ─── Start bot (simulate first base order) ────────────────────────────────────
export async function startBot(botId: number) {
  const currentUser = await requireSession()
  if (!Number.isSafeInteger(botId) || botId <= 0) throw new Error('Invalid bot')

  const { bot, previousStatus } = await db.transaction(async (tx) => {
    const [existing] = await tx.select().from(tradingBots)
      .where(and(eq(tradingBots.id, botId), eq(tradingBots.userId, currentUser.id)))
      .for('update')
      .limit(1)
    if (!existing) throw new Error('Bot not found')
    if (!['stopped', 'paused'].includes(existing.status)) {
      throw new Error(existing.status === 'starting' ? 'Bot start is already being reconciled' : 'Bot must be stopped or paused before starting')
    }
    if (!existing.exchangeAccountId) throw new Error('Connect a live exchange account before starting this bot')

    const [claimed] = await tx.update(tradingBots).set({ status: 'starting', updatedAt: new Date() })
      .where(and(
        eq(tradingBots.id, botId),
        eq(tradingBots.userId, currentUser.id),
        eq(tradingBots.status, existing.status),
      ))
      .returning()
    if (!claimed) throw new Error('Bot could not be claimed for start')
    return { bot: claimed, previousStatus: existing.status }
  })

  const cfg = bot.config as DcaConfig
  let price: number
  let qty: number
  try {
    price = await fetchLiveTickerPrice(bot.exchangeAccountId!, bot.symbol)
    if (!Number.isFinite(cfg.baseOrderSize) || cfg.baseOrderSize < 5) throw new Error('Bot base order size is invalid')
    qty = cfg.baseOrderSize / price
    if (!Number.isFinite(qty) || qty <= 0) throw new Error('Bot base order quantity is invalid')
  } catch (error) {
    await db.update(tradingBots).set({ status: previousStatus, updatedAt: new Date() })
      .where(and(eq(tradingBots.id, botId), eq(tradingBots.userId, currentUser.id), eq(tradingBots.status, 'starting')))
    throw error
  }

  const placed = await placeTradeOrder({
    accountId: bot.exchangeAccountId!,
    symbol: bot.symbol,
    side: 'buy',
    orderType: 'market',
    amount: qty,
  })
  if (!placed.ok) throw new Error(placed.message)

  await db.transaction(async (tx) => {
    await tx.insert(dcaOrders).values({
      botId,
      userId: currentUser.id,
      orderType: 'buy',
      marketType: bot.marketType,
      symbol: bot.symbol,
      qty: String(qty.toFixed(8)),
      price: String(price),
      total: String(cfg.baseOrderSize.toFixed(2)),
      triggerCondition: 'base_order',
      exchangeOrderId: placed.orderId ?? null,
      status: 'filled',
      filledAt: new Date(),
    })

    const [activated] = await tx.update(tradingBots).set({
      status: 'active',
      totalInvested: String(cfg.baseOrderSize.toFixed(2)),
      totalOrders: 1,
      avgBuyPrice: String(price.toFixed(8)),
      currentPrice: String(price.toFixed(8)),
      startedAt: new Date(),
      updatedAt: new Date(),
    }).where(and(
      eq(tradingBots.id, botId),
      eq(tradingBots.userId, currentUser.id),
      eq(tradingBots.status, 'starting'),
    )).returning({ id: tradingBots.id })
    if (!activated) throw new Error('The exchange order was sent, but the bot state needs reconciliation before another start')
  })

  return { success: true, price }
}

// ─── Simulate a safety order (price dip triggers DCA buy) ─────────────────────
export async function triggerSafetyOrder(botId: number) {
  const currentUser = await requireSession()
  if (!Number.isSafeInteger(botId) || botId <= 0) throw new Error('Invalid bot')

  return db.transaction(async (tx) => {
    const [bot] = await tx.select().from(tradingBots)
      .where(and(eq(tradingBots.id, botId), eq(tradingBots.userId, currentUser.id)))
      .for('update')
      .limit(1)
    if (!bot) throw new Error('Bot not found')
    if (bot.status !== 'active') throw new Error('Bot must be active to trigger safety orders')

    const cfg = bot.config as DcaConfig
    const [safetyOrdersFilled] = await tx.select({ count: sql<number>`count(*)` })
      .from(dcaOrders)
      .where(and(
        eq(dcaOrders.botId, botId),
        eq(dcaOrders.orderType, 'buy'),
        eq(dcaOrders.status, 'filled'),
      ))

    const filledCount = Number(safetyOrdersFilled?.count ?? 0)
    const safetyOrderIndex = filledCount - 1
    if (safetyOrderIndex < 0) throw new Error('The bot has no filled base order')
    if (safetyOrderIndex >= cfg.maxSafetyOrders) {
      throw new Error(`Maximum safety orders (${cfg.maxSafetyOrders}) already reached`)
    }

    const currentPrice = Number(bot.currentPrice)
    const dropPct = cfg.priceDeviationPct * (safetyOrderIndex + 1)
    const newPrice = currentPrice * (1 - dropPct / 100)
    const volumeMultiplier = Math.pow(cfg.safetyOrderVolumePct ?? 1, safetyOrderIndex)
    const orderSize = cfg.safetyOrderSize * volumeMultiplier
    const qty = orderSize / newPrice
    if (!Number.isFinite(newPrice) || newPrice <= 0 || !Number.isFinite(qty) || qty <= 0) {
      throw new Error('Safety order configuration produced an invalid price or quantity')
    }

    await tx.insert(dcaOrders).values({
      botId,
      userId: currentUser.id,
      orderType: 'buy',
      marketType: bot.marketType,
      symbol: bot.symbol,
      qty: String(qty.toFixed(8)),
      price: String(newPrice.toFixed(8)),
      total: String(orderSize.toFixed(2)),
      triggerCondition: `safety_order_${safetyOrderIndex + 1}_at_-${dropPct.toFixed(1)}%`,
      status: 'filled',
      filledAt: new Date(),
    })

    const totalInvested = Number(bot.totalInvested) + orderSize
    const totalQty = (Number(bot.totalInvested) / Number(bot.avgBuyPrice)) + qty
    const newAvgPrice = totalInvested / totalQty
    const [updated] = await tx.update(tradingBots).set({
      totalInvested: String(totalInvested.toFixed(2)),
      totalOrders: bot.totalOrders + 1,
      avgBuyPrice: String(newAvgPrice.toFixed(8)),
      currentPrice: String(newPrice.toFixed(8)),
      unrealizedPnl: String(((newPrice - newAvgPrice) * totalQty).toFixed(2)),
      updatedAt: new Date(),
    }).where(and(
      eq(tradingBots.id, botId),
      eq(tradingBots.userId, currentUser.id),
      eq(tradingBots.status, 'active'),
    )).returning({ id: tradingBots.id })
    if (!updated) throw new Error('Bot state changed before the safety order could be recorded')

    return { success: true, newPrice, orderSize, safetyOrderIndex: safetyOrderIndex + 1 }
  })
}

// ─── Simulate take-profit ──────────────────────────────────────────────────────
export async function simulateTakeProfit(botId: number) {
  const currentUser = await requireSession()
  if (!Number.isSafeInteger(botId) || botId <= 0) throw new Error('Invalid bot')

  return db.transaction(async (tx) => {
    const [bot] = await tx.select().from(tradingBots)
      .where(and(eq(tradingBots.id, botId), eq(tradingBots.userId, currentUser.id)))
      .for('update')
      .limit(1)
    if (!bot) throw new Error('Bot not found')
    if (bot.status !== 'active') throw new Error('Bot must be active')

    const cfg = bot.config as DcaConfig
    const avgPrice = Number(bot.avgBuyPrice)
    const totalInvested = Number(bot.totalInvested)
    if (!Number.isFinite(avgPrice) || avgPrice <= 0 || !Number.isFinite(totalInvested) || totalInvested <= 0) {
      throw new Error('Bot has no valid open position')
    }
    const takeProfitPrice = avgPrice * (1 + cfg.takeProfitPct / 100)
    const totalQty = totalInvested / avgPrice
    const saleTotal = totalQty * takeProfitPrice
    const profit = saleTotal - totalInvested

    await tx.insert(dcaOrders).values({
      botId,
      userId: currentUser.id,
      orderType: 'take_profit',
      marketType: bot.marketType,
      symbol: bot.symbol,
      qty: String(totalQty.toFixed(8)),
      price: String(takeProfitPrice.toFixed(8)),
      total: String(saleTotal.toFixed(2)),
      triggerCondition: `take_profit_at_+${cfg.takeProfitPct}%`,
      status: 'filled',
      filledAt: new Date(),
    })

    const [stopped] = await tx.update(tradingBots).set({
      status: 'stopped',
      totalOrders: bot.totalOrders + 1,
      currentPrice: String(takeProfitPrice.toFixed(8)),
      realizedPnl: String((Number(bot.realizedPnl) + profit).toFixed(2)),
      unrealizedPnl: '0',
      totalInvested: '0',
      avgBuyPrice: '0',
      stoppedAt: new Date(),
      updatedAt: new Date(),
    }).where(and(
      eq(tradingBots.id, botId),
      eq(tradingBots.userId, currentUser.id),
      eq(tradingBots.status, 'active'),
    )).returning({ id: tradingBots.id })
    if (!stopped) throw new Error('Bot state changed before take profit was recorded')

    return { success: true, profit, takeProfitPrice }
  })
}

// ─── Stop / pause bot ──────────────────────────────────────────────────────────
export async function stopBot(botId: number, action: 'pause' | 'stop') {
  const currentUser = await requireSession()
  if (!Number.isSafeInteger(botId) || botId <= 0) throw new Error('Invalid bot')
  if (action !== 'pause' && action !== 'stop') throw new Error('Invalid bot action')

  const [updated] = await db.update(tradingBots).set({
    status: action === 'pause' ? 'paused' : 'stopped',
    stoppedAt: action === 'stop' ? new Date() : undefined,
    updatedAt: new Date(),
  }).where(and(
    eq(tradingBots.id, botId),
    eq(tradingBots.userId, currentUser.id),
    inArray(tradingBots.status, ['active', 'paused', 'stopped', 'error']),
  )).returning({ id: tradingBots.id })

  if (!updated) {
    const [bot] = await db.select({ status: tradingBots.status }).from(tradingBots)
      .where(and(eq(tradingBots.id, botId), eq(tradingBots.userId, currentUser.id)))
      .limit(1)
    if (!bot) throw new Error('Bot not found')
    throw new Error(bot.status === 'starting' ? 'Cannot change bot state while an exchange order is being reconciled' : 'Bot state could not be changed')
  }

  return { success: true }
}

// ─── Delete bot ────────────────────────────────────────────────────────────────
export async function deleteBot(botId: number) {
  const currentUser = await requireSession()

  const [bot] = await db.select({ id: tradingBots.id, userId: tradingBots.userId, status: tradingBots.status })
    .from(tradingBots)
    .where(and(eq(tradingBots.id, botId), eq(tradingBots.userId, currentUser.id)))
    .limit(1)
  if (!bot) throw new Error('Bot not found')
  if (bot.status === 'active') throw new Error('Stop the bot before deleting')

  const [deleted] = await db.delete(tradingBots).where(and(
    eq(tradingBots.id, botId),
    eq(tradingBots.userId, currentUser.id),
    inArray(tradingBots.status, ['stopped', 'paused', 'error']),
  )).returning({ id: tradingBots.id })
  if (!deleted) throw new Error('Bot cannot be deleted while it is active or starting')
  return { success: true }
}

// ─── Update bot config (only when stopped/paused) ─────────────────────────────
export async function updateBotConfig(botId: number, config: Partial<DcaConfig>) {
  const currentUser = await requireSession()

  const [bot] = await db.select().from(tradingBots)
    .where(and(eq(tradingBots.id, botId), eq(tradingBots.userId, currentUser.id)))
    .limit(1)
  if (!bot) throw new Error('Bot not found')
  if (bot.status === 'active' || bot.status === 'starting') throw new Error('Pause or stop the bot before editing config')

  const merged = { ...(bot.config as DcaConfig), ...config }
  const [updated] = await db.update(tradingBots).set({
    config: merged as Record<string, unknown>,
    updatedAt: new Date(),
  }).where(and(
    eq(tradingBots.id, botId),
    eq(tradingBots.userId, currentUser.id),
    inArray(tradingBots.status, ['stopped', 'paused', 'error']),
  )).returning({ id: tradingBots.id })
  if (!updated) throw new Error('Bot state changed before the configuration could be saved')

  return { success: true }
}

// ─── Get exchange accounts for current user ────────────────────────────────────
export async function getMyExchangeAccountsForBot() {
  const currentUser = await requireSession()
  return db
    .select({
      id: exchangeAccounts.id,
      exchange: exchangeAccounts.exchange,
      label: exchangeAccounts.label,
      tradeMode: exchangeAccounts.tradeMode,
      testStatus: exchangeAccounts.testStatus,
    })
    .from(exchangeAccounts)
    .where(and(
      eq(exchangeAccounts.userId, currentUser.id),
      eq(exchangeAccounts.isActive, true),
    ))
    .orderBy(exchangeAccounts.createdAt)
}
