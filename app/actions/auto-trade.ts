'use server'

import { db } from '@/lib/db'
import { autoTradePlans, autoTradeLogs, user, walletTransactions } from '@/lib/db/schema'
import { eq, desc, and, sql } from 'drizzle-orm'
import { auth } from '@/lib/auth'
import { headers } from 'next/headers'
import { readAvailableBalance } from '@/lib/wallet-ledger'
import { creditAutoTradeIncomeCommission } from '@/lib/referral-income'

// ─── helpers ──────────────────────────────────────────────────────────────────

async function getAdminSession() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) throw new Error('Unauthorized')
  const [u] = await db.select().from(user).where(eq(user.id, session.user.id)).limit(1)
  if (!u || u.role !== 'admin') throw new Error('Admin only')
  return session
}

async function getAnySession() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) throw new Error('Unauthorized')
  return session
}

// Daily rate: 10% monthly → ~0.3226% per day  (10/31 for avg month)
// More precisely:  (1.10)^(1/30) - 1  ≈ 0.3195%/day  (compound)
// We use simple daily = grossPct / 30  for transparency
function dailyGrossRate(grossPct: number) {
  return grossPct / 30 / 100 // decimal  e.g. 0.003333 for 10%/30
}

// Generate daily log rows from startDate up to today (or endDate if set)
function generateDailyLogs(
  planId: number,
  userId: string,
  principal: number,
  grossPct: number,
  feePct: number,
  netPct: number,
  startDate: string,
  endDate?: string | null,
) {
  const start = new Date(startDate)
  const cap = endDate ? new Date(endDate) : new Date()
  cap.setHours(0, 0, 0, 0)
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const end = cap < today ? cap : today

  const dailyRate = dailyGrossRate(grossPct)
  const feeShare = feePct / grossPct // fraction of gross that is fee
  const rows: typeof autoTradeLogs.$inferInsert[] = []
  let running = 0

  const d = new Date(start)
  while (d <= end) {
    const dateStr = d.toISOString().split('T')[0]
    const gross = parseFloat((principal * dailyRate).toFixed(8))
    const fee = parseFloat((gross * feeShare).toFixed(8))
    const net = parseFloat((gross - fee).toFixed(8))
    running = parseFloat((running + net).toFixed(8))

    rows.push({
      planId,
      userId,
      tradeDate: dateStr,
      dailyGross: String(gross),
      dailyFee: String(fee),
      dailyNet: String(net),
      runningTotal: String(running),
      status: 'completed',
    })

    d.setDate(d.getDate() + 1)
  }

  return rows
}

// ─── Admin actions ─────────────────────────────────────────────────────────────

export async function createAutoTradePlan(
  targetUserId: string,
  principal: number,
  startDate: string,
  note?: string,
) {
  const session = await getAdminSession()
  if (!Number.isFinite(principal) || principal <= 0 || principal > 1_000_000 || Math.abs(principal * 100 - Math.round(principal * 100)) > 1e-7) {
    throw new Error('Invalid plan principal')
  }
  const parsedStartDate = new Date(`${startDate}T00:00:00Z`)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || Number.isNaN(parsedStartDate.getTime()) || parsedStartDate.toISOString().slice(0, 10) !== startDate) {
    throw new Error('Invalid start date')
  }

  return db.transaction(async (tx) => {
    const [target] = await tx.select({ id: user.id }).from(user)
      .where(eq(user.id, targetUserId)).for('update').limit(1)
    if (!target) throw new Error('Trader not found')

    const existing = await tx.select({ id: autoTradePlans.id }).from(autoTradePlans)
      .where(and(eq(autoTradePlans.userId, targetUserId), eq(autoTradePlans.status, 'active')))
      .limit(1)
    if (existing.length) throw new Error('Trader already has an active auto-trade plan')

    const GROSS = 10, FEE = 2, NET = 8
    const [plan] = await tx.insert(autoTradePlans).values({
      userId: targetUserId,
      createdBy: session.user.id,
      principal: principal.toFixed(2),
      grossReturnPct: String(GROSS),
      feePct: String(FEE),
      netReturnPct: String(NET),
      status: 'active',
      startDate,
      note: note ?? null,
    }).returning()

    const rows = generateDailyLogs(plan.id, targetUserId, principal, GROSS, FEE, NET, startDate)
    if (rows.length) {
      const insertedLogs = await tx.insert(autoTradeLogs).values(rows).returning({ id: autoTradeLogs.id })
      for (const log of insertedLogs) {
        await creditAutoTradeIncomeCommission(tx, targetUserId, plan.id, log.id)
      }
    }

    return plan
  })
}

export async function updateAutoTradePlanStatus(
  planId: number,
  status: 'active' | 'paused' | 'completed',
) {
  await getAdminSession()
  if (!Number.isSafeInteger(planId) || planId <= 0) throw new Error('Invalid auto-trade plan')
  if (!['active', 'paused', 'completed'].includes(status)) throw new Error('Invalid plan status')

  await db.transaction(async (tx) => {
    const [plan] = await tx.select().from(autoTradePlans)
      .where(eq(autoTradePlans.id, planId)).for('update').limit(1)
    if (!plan) throw new Error('Auto-trade plan not found')

    await tx.select({ id: user.id }).from(user)
      .where(eq(user.id, plan.userId)).for('update').limit(1)
    if (status === 'active') {
      const [otherActivePlan] = await tx.select({ id: autoTradePlans.id }).from(autoTradePlans)
        .where(and(
          eq(autoTradePlans.userId, plan.userId),
          eq(autoTradePlans.status, 'active'),
          sql`${autoTradePlans.id} <> ${planId}`,
        ))
        .limit(1)
      if (otherActivePlan) throw new Error('Trader already has an active auto-trade plan')
    }

    await tx.update(autoTradePlans).set({ status, updatedAt: new Date() })
      .where(eq(autoTradePlans.id, planId))
  })
  return { success: true }
}

export async function getAllAutoTradePlans() {
  await getAdminSession()

  // Fetch plans + users in parallel
  const [plans, users] = await Promise.all([
    db.select().from(autoTradePlans).orderBy(desc(autoTradePlans.createdAt)),
    db.select({ id: user.id, name: user.name, email: user.email }).from(user),
  ])
  const userMap = Object.fromEntries(users.map(u => [u.id, u]))

  // Sync today's log for all active plans in parallel
  const activePlans = plans.filter(p => p.status === 'active')
  await Promise.all(activePlans.map(plan => syncTodayLog(plan)))

  return plans.map(p => ({
    ...p,
    user: userMap[p.userId] ?? { id: p.userId, name: null, email: p.userId },
  }))
}

async function syncTodayLog(plan: typeof autoTradePlans.$inferSelect) {
  const today = new Date().toISOString().split('T')[0]

  await db.transaction(async (tx) => {
    const [lockedPlan] = await tx.select().from(autoTradePlans)
      .where(eq(autoTradePlans.id, plan.id)).for('update').limit(1)
    if (!lockedPlan || lockedPlan.status !== 'active') return

    const [last] = await tx.select({ runningTotal: autoTradeLogs.runningTotal })
      .from(autoTradeLogs)
      .where(eq(autoTradeLogs.planId, lockedPlan.id))
      .orderBy(desc(autoTradeLogs.tradeDate))
      .limit(1)

    const principal = Number(lockedPlan.principal)
    const grossPct = Number(lockedPlan.grossReturnPct)
    const feePct = Number(lockedPlan.feePct)
    const gross = Number((principal * dailyGrossRate(grossPct)).toFixed(8))
    const fee = Number((gross * (feePct / grossPct)).toFixed(8))
    const net = Number((gross - fee).toFixed(8))
    const running = Number(((last ? Number(last.runningTotal) : 0) + net).toFixed(8))

    const [log] = await tx.insert(autoTradeLogs).values({
      planId: lockedPlan.id,
      userId: lockedPlan.userId,
      tradeDate: today,
      dailyGross: String(gross),
      dailyFee: String(fee),
      dailyNet: String(net),
      runningTotal: String(running),
      status: 'completed',
    }).onConflictDoNothing().returning({ id: autoTradeLogs.id })

    if (log && net > 0) {
      await creditAutoTradeIncomeCommission(tx, lockedPlan.userId, lockedPlan.id, log.id)
    }
  })
}

// ─── Trader: shift wallet balance to auto-trade ───────────────────────────────

export async function selfFundAutoTrade(amount: number) {
  const session = await getAnySession()
  const userId = session.user.id

  if (!Number.isFinite(amount) || amount < 100 || amount > 5000 || Math.abs(amount * 100 - Math.round(amount * 100)) > 1e-7) {
    throw new Error('Auto-trade amount must be $100–$5,000 with at most two decimal places')
  }

  return db.transaction(async (tx) => {
    const [account] = await tx.select({ id: user.id }).from(user)
      .where(eq(user.id, userId)).for('update').limit(1)
    if (!account) throw new Error('User not found')

    const [existing] = await tx.select({ id: autoTradePlans.id }).from(autoTradePlans)
      .where(and(eq(autoTradePlans.userId, userId), eq(autoTradePlans.status, 'active')))
      .limit(1)
    if (existing) throw new Error('You already have an active auto-trade plan. Complete or close it first.')

    const available = await readAvailableBalance(tx, userId)
    if (amount > available) throw new Error(`Insufficient wallet balance. Available: $${available.toFixed(2)}`)

    const GROSS = 10, FEE = 2, NET = 8
    const startDate = new Date().toISOString().split('T')[0]
    const [plan] = await tx.insert(autoTradePlans).values({
      userId,
      createdBy: userId,
      principal: amount.toFixed(2),
      grossReturnPct: String(GROSS),
      feePct: String(FEE),
      netReturnPct: String(NET),
      status: 'active',
      startDate,
      note: `Self-funded from wallet balance on ${startDate}`,
    }).returning()

    const rows = generateDailyLogs(plan.id, userId, amount, GROSS, FEE, NET, startDate)
    let generatedProfit = 0
    if (rows.length) {
      generatedProfit = rows.reduce((total, row) => total + Number(row.dailyNet), 0)
      const insertedLogs = await tx.insert(autoTradeLogs).values(rows).returning({ id: autoTradeLogs.id })
      for (const log of insertedLogs) {
        await creditAutoTradeIncomeCommission(tx, userId, plan.id, log.id)
      }
    }

    await tx.insert(walletTransactions).values({
      userId,
      type: 'auto_trade_principal',
      amount: String(-amount),
      balanceAfter: Math.max(0, available + generatedProfit - amount).toFixed(2),
      refId: String(plan.id),
      refTable: 'auto_trade_plans',
      description: `Shifted $${amount.toFixed(2)} to Auto-Trade Plan #${plan.id}`,
      status: 'completed',
    })

    return plan
  })
}

// ─── Trader actions ────────────────────────────────────────────────────────────

export async function getMyAutoTradePlan() {
  const session = await getAnySession()

  const [plan] = await db.select().from(autoTradePlans)
    .where(eq(autoTradePlans.userId, session.user.id))
    .orderBy(desc(autoTradePlans.createdAt))
    .limit(1)

  if (!plan) return null

  // Sync today's log
  if (plan.status === 'active') await syncTodayLog(plan)

  const logs = await db.select().from(autoTradeLogs)
    .where(eq(autoTradeLogs.planId, plan.id))
    .orderBy(desc(autoTradeLogs.tradeDate))

  return { plan, logs }
}
