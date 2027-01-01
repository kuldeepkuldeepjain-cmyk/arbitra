'use server'

import { db } from '@/lib/db'
import { walletTransactions, walletBalances, withdrawals, fundRequests, user, referralCommissions, referralIncomeCommissions, autoTradeLogs } from '@/lib/db/schema'
import { eq, desc, sum, sql, and, gte } from 'drizzle-orm'
import { auth } from '@/lib/auth'
import { headers } from 'next/headers'
import { readAvailableBalance } from '@/lib/wallet-ledger'

async function persistWalletSnapshot(userId: string, values: {
  available?: number
  totalDeposited?: number
  totalProfit?: number
  totalReferral?: number
  totalWithdrawn?: number
  pendingWithdrawal?: number
}) {
  const snapshot = Object.fromEntries(
    Object.entries(values).map(([key, value]) => [key, value === undefined ? undefined : value.toFixed(2)])
  )
  await db.insert(walletBalances).values({
    userId,
    ...snapshot,
    updatedAt: new Date(),
  }).onConflictDoUpdate({
    target: walletBalances.userId,
    set: { ...snapshot, updatedAt: new Date() },
  })
}

// ─── helpers ──────────────────────────────────────────────────────────────────

async function getSession() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) throw new Error('Unauthorized')
  return session
}

async function requireAdmin() {
  const session = await getSession()
  const [u] = await db.select().from(user).where(eq(user.id, session.user.id)).limit(1)
  if (!u || u.role !== 'admin') throw new Error('Admin only')
  return session
}

async function computeWalletBalance(userId: string): Promise<number> {
  const available = await readAvailableBalance(db, userId)
  await persistWalletSnapshot(userId, { available })
  return available
}

// ─── Trader: get FAST wallet balance only ────────────────────────────────────
// Quick balance fetch - only calls computeWalletBalance, no full breakdown
export async function getWalletBalanceFast() {
  const session = await getSession()
  const userId = session.user.id
  const available = await computeWalletBalance(userId)
  return { available }
}

// ─── Trader: get full wallet summary ──────────────────────────────────────────

export async function getWalletSummary() {
  const session = await getSession()
  const userId = session.user.id

  // All queries fire in parallel for speed
  const results = await Promise.all([
    db.select({ total: sum(fundRequests.amount) }).from(fundRequests)
      .where(and(eq(fundRequests.userId, userId), eq(fundRequests.status, 'confirmed'))),
    db.select({ total: sum(fundRequests.amount) }).from(fundRequests)
      .where(sql`"userId" = ${userId} AND status = 'pending'`),
    db.select({ total: sum(autoTradeLogs.dailyNet) }).from(autoTradeLogs)
      .where(eq(autoTradeLogs.userId, userId)),
    db.select({ total: sum(referralCommissions.amount) }).from(referralCommissions)
      .where(and(eq(referralCommissions.userId, userId), eq(referralCommissions.status, 'paid'))),
    db.select({ total: sum(referralCommissions.amount) }).from(referralCommissions)
      .where(and(eq(referralCommissions.userId, userId), eq(referralCommissions.status, 'pending'))),
    db.select({ total: sum(referralIncomeCommissions.amount) }).from(referralIncomeCommissions)
      .where(and(eq(referralIncomeCommissions.userId, userId), eq(referralIncomeCommissions.status, 'paid'))),
    db.select({ total: sum(referralIncomeCommissions.amount) }).from(referralIncomeCommissions)
      .where(and(eq(referralIncomeCommissions.userId, userId), eq(referralIncomeCommissions.status, 'pending'))),
    db.select({ total: sum(withdrawals.amount) }).from(withdrawals)
      .where(sql`"userId" = ${userId} AND status = 'approved'`),
    db.select({ total: sum(withdrawals.amount) }).from(withdrawals)
      .where(sql`"userId" = ${userId} AND status = 'pending'`),
    db.select().from(user).where(eq(user.id, userId)).limit(1),
    db.select({ total: sum(walletTransactions.amount) }).from(walletTransactions)
      .where(sql`"userId" = ${userId} AND type = 'auto_trade_principal' AND status = 'completed'`),
    db.select().from(fundRequests).where(eq(fundRequests.userId, userId))
      .orderBy(desc(fundRequests.createdAt)).limit(10),
    db.select().from(withdrawals).where(eq(withdrawals.userId, userId))
      .orderBy(desc(withdrawals.createdAt)).limit(10),
    db.select({ createdAt: withdrawals.createdAt }).from(withdrawals)
      .where(sql`"userId" = ${userId} AND status IN ('pending','approved')`)
      .orderBy(desc(withdrawals.createdAt)).limit(1),
  ])

  const [
    depRes, pendDepRes, profitRes, commRes, pendingCommRes,
    incomeCommRes, pendingIncomeCommRes, withApproved, withPending,
    uRows, shiftRes, recentDeposits, recentWithdrawals, lastWithdrawalRows,
  ] = results

  const totalDeposited    = parseFloat(String(depRes[0]?.total      ?? '0')) || 0
  const pendingDeposit    = parseFloat(String(pendDepRes[0]?.total   ?? '0')) || 0
  const tradeProfits      = parseFloat(String(profitRes[0]?.total    ?? '0')) || 0
  const referralEarnings  = (parseFloat(String(commRes[0]?.total ?? '0')) || 0) + (parseFloat(String(incomeCommRes[0]?.total ?? '0')) || 0)
  const pendingReferral   = (parseFloat(String(pendingCommRes[0]?.total ?? '0')) || 0) + (parseFloat(String(pendingIncomeCommRes[0]?.total ?? '0')) || 0)
  const totalWithdrawn    = parseFloat(String(withApproved[0]?.total ?? '0')) || 0
  const pendingWithdrawal = parseFloat(String(withPending[0]?.total  ?? '0')) || 0
  const u                 = uRows[0]
  const activationDebit   = u?.isActivated ? 100 : 0
  const autoTradeShifted  = Math.abs(parseFloat(String(shiftRes[0]?.total ?? '0')) || 0)

  const available = Math.max(
    0,
    parseFloat((totalDeposited + tradeProfits + referralEarnings - totalWithdrawn - pendingWithdrawal - activationDebit - autoTradeShifted).toFixed(2))
  )

  const lastWithdrawal = lastWithdrawalRows[0]

  const lastWithdrawalAt = lastWithdrawal?.createdAt ?? null
  const nextWithdrawalAvailable = lastWithdrawalAt
    ? new Date(new Date(lastWithdrawalAt).getTime() + 7 * 24 * 60 * 60 * 1000)
    : null
  const canWithdrawNow = !nextWithdrawalAvailable || new Date() >= nextWithdrawalAvailable

  await persistWalletSnapshot(userId, {
    available,
    totalDeposited,
    totalProfit: tradeProfits,
    totalReferral: referralEarnings,
    totalWithdrawn,
    pendingWithdrawal,
  })

  return {
    available,
    totalDeposited,
    pendingDeposit,
    tradeProfits,
    referralEarnings,
    pendingReferral,
    totalWithdrawn,
    pendingWithdrawal,
    activationDebit,
    autoTradeShifted,
    isActivated: u?.isActivated ?? false,
    lastWithdrawalAt,
    nextWithdrawalAvailable,
    canWithdrawNow,
    recentDeposits,
    recentWithdrawals,
  }
}

// ��── Trader: request withdrawal ───────────────────────────────────────────────

// ─── Check if withdrawal is available (fast check without inserting) ──────────

export async function checkWithdrawalAvailable() {
  const session = await getSession()
  const userId = session.user.id
  
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
  const [recentWithdrawal] = await db
    .select({ createdAt: withdrawals.createdAt })
    .from(withdrawals)
    .where(and(
      eq(withdrawals.userId, userId),
      sql`status IN ('pending','approved')`,
      gte(withdrawals.createdAt, sevenDaysAgo),
    ))
    .orderBy(desc(withdrawals.createdAt))
    .limit(1)

  if (!recentWithdrawal) return { available: true }
  
  const nextAvailable = new Date(new Date(recentWithdrawal.createdAt).getTime() + 7 * 24 * 60 * 60 * 1000)
  const daysLeft = Math.ceil((nextAvailable.getTime() - Date.now()) / (1000 * 60 * 60 * 24))
  return { 
    available: false,
    nextAvailableDate: nextAvailable,
    daysLeft,
    message: `Withdrawals are weekly. Next withdrawal in ${daysLeft} day${daysLeft !== 1 ? 's' : ''}`,
  }
}

function validateWithdrawalInput(
  amount: number,
  network: string,
  walletAddress: string,
  txHash?: string,
) {
  if (!Number.isFinite(amount) || amount < 100 || amount > 1_000_000 || Math.abs(amount * 100 - Math.round(amount * 100)) > 1e-7) {
    throw new Error('Withdrawal amount must be between $100 and $1,000,000 with at most two decimal places')
  }
  if (!['TRC20', 'BEP20', 'ERC20'].includes(network)) throw new Error('Unsupported withdrawal network')
  if (typeof walletAddress !== 'string' || walletAddress.trim().length < 20 || walletAddress.length > 512) {
    throw new Error('Invalid wallet address')
  }
  if (txHash !== undefined && (!txHash.trim() || txHash.length > 256)) {
    throw new Error('Transaction Hash ID is required')
  }
}

async function ensureWeeklyWithdrawalAvailable(query: Pick<typeof db, 'select'>, userId: string) {
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
  const [recentWithdrawal] = await query
    .select({ createdAt: withdrawals.createdAt })
    .from(withdrawals)
    .where(and(
      eq(withdrawals.userId, userId),
      sql`status IN ('pending', 'approved')`,
      gte(withdrawals.createdAt, sevenDaysAgo),
    ))
    .orderBy(desc(withdrawals.createdAt))
    .limit(1)

  if (recentWithdrawal) throw new Error('Withdrawals are weekly. A recent withdrawal is already pending or approved.')
}

export async function requestWithdrawal(
  amount: number,
  network: 'TRC20' | 'BEP20' | 'ERC20',
  walletAddress: string,
  txHash: string,
) {
  const session = await getSession()
  const userId = session.user.id
  validateWithdrawalInput(amount, network, walletAddress, txHash)

  return db.transaction(async (tx) => {
    await tx.select({ id: user.id }).from(user).where(eq(user.id, userId)).for('update').limit(1)
    const available = await readAvailableBalance(tx, userId)
    if (amount > available) throw new Error(`Insufficient balance. Available: USDT ${available.toFixed(2)}`)
    await ensureWeeklyWithdrawalAvailable(tx, userId)

    const [row] = await tx.insert(withdrawals).values({
      userId,
      amount: amount.toFixed(2),
      network,
      walletAddress: walletAddress.trim(),
      txHash: txHash.trim(),
      status: 'pending',
    }).returning()
    return row
  })
}

// ─── Fast withdrawal (streamlined for quick submission) ──────────────────────

export async function requestWithdrawalQuick(
  amount: number,
  network: 'TRC20' | 'BEP20' | 'ERC20',
  walletAddress: string,
) {
  const session = await getSession()
  const userId = session.user.id
  validateWithdrawalInput(amount, network, walletAddress)

  return db.transaction(async (tx) => {
    await tx.select({ id: user.id }).from(user).where(eq(user.id, userId)).for('update').limit(1)
    const available = await readAvailableBalance(tx, userId)
    if (amount > available) throw new Error('Insufficient balance')
    await ensureWeeklyWithdrawalAvailable(tx, userId)

    const [row] = await tx.insert(withdrawals).values({
      userId,
      amount: amount.toFixed(2),
      network,
      walletAddress: walletAddress.trim(),
      txHash: '',
      status: 'pending',
    }).returning()
    return row
  })
}

// ─── Trader: cancel pending withdrawal ────────────────────────────────────────

export async function cancelWithdrawal(withdrawalId: number) {
  const session = await getSession()
  if (!Number.isSafeInteger(withdrawalId) || withdrawalId <= 0) throw new Error('Invalid withdrawal')

  const [cancelled] = await db.update(withdrawals)
    .set({ status: 'cancelled', updatedAt: new Date() })
    .where(and(
      eq(withdrawals.id, withdrawalId),
      eq(withdrawals.userId, session.user.id),
      eq(withdrawals.status, 'pending'),
    ))
    .returning({ id: withdrawals.id })
  if (!cancelled) throw new Error('Withdrawal is not pending or does not belong to this account')
  return { success: true }
}

// ─── Admin: get all trader wallet balances ────────────────────────────────────

export async function getAllTraderBalances() {
  await requireAdmin()

  const traders = await db
    .select({ id: user.id, name: user.name, email: user.email, isActivated: user.isActivated, createdAt: user.createdAt })
    .from(user)
    .where(sql`role IN ('trader', 'protrader')`)

  const results = await Promise.all(
    traders.map(async (t) => {
      // All 5 balance queries fire in parallel for each trader
      const [depRes, profitRes, commRes, incomeCommRes, withRes, pendRes, shiftRes] = await Promise.all([
        db.select({ total: sum(fundRequests.amount) }).from(fundRequests)
          .where(sql`"userId" = ${t.id} AND status = 'confirmed'`),
        db.select({ total: sum(autoTradeLogs.dailyNet) }).from(autoTradeLogs)
          .where(eq(autoTradeLogs.userId, t.id)),
        db.select({ total: sum(referralCommissions.amount) }).from(referralCommissions)
          .where(and(eq(referralCommissions.userId, t.id), eq(referralCommissions.status, 'paid'))),
        db.select({ total: sum(referralIncomeCommissions.amount) }).from(referralIncomeCommissions)
          .where(and(eq(referralIncomeCommissions.userId, t.id), eq(referralIncomeCommissions.status, 'paid'))),
        db.select({ total: sum(walletTransactions.amount) }).from(walletTransactions)
          .where(sql`"userId" = ${t.id} AND type = 'auto_trade_principal' AND status = 'completed'`),
        db.select({ total: sum(withdrawals.amount) }).from(withdrawals)
          .where(sql`"userId" = ${t.id} AND status = 'approved'`),
        db.select({ total: sum(withdrawals.amount) }).from(withdrawals)
          .where(sql`"userId" = ${t.id} AND status = 'pending'`),
      ])

      const totalDeposited = parseFloat(String(depRes[0]?.total ?? '0')) || 0
      const tradeProfits = parseFloat(String(profitRes[0]?.total ?? '0')) || 0
      const referralEarnings = (parseFloat(String(commRes[0]?.total ?? '0')) || 0) + (parseFloat(String(incomeCommRes[0]?.total ?? '0')) || 0)
      const totalWithdrawn = parseFloat(String(withRes[0]?.total ?? '0')) || 0
      const pendingWithdrawal = parseFloat(String(pendRes[0]?.total ?? '0')) || 0
      const autoTradeShifted = Math.abs(parseFloat(String(shiftRes[0]?.total ?? '0')) || 0)

      const activationDebit = t.isActivated ? 100 : 0
      const available = Math.max(0, parseFloat(
        (totalDeposited + tradeProfits + referralEarnings - totalWithdrawn - pendingWithdrawal - activationDebit - autoTradeShifted).toFixed(2)
      ))

      return {
        ...t,
        totalDeposited,
        tradeProfits,
        referralEarnings,
        totalWithdrawn,
        pendingWithdrawal,
        activationDebit,
        available,
      }
    })
  )

  return results
}

// ─── Admin: get all withdrawals ───────────────────────────────────────────────

export async function getAllWithdrawals() {
  await requireAdmin()
  const rows = await db
    .select({
      id: withdrawals.id,
      userId: withdrawals.userId,
      amount: withdrawals.amount,
      network: withdrawals.network,
      walletAddress: withdrawals.walletAddress,
      status: withdrawals.status,
      txHash: withdrawals.txHash,
      note: withdrawals.note,
      createdAt: withdrawals.createdAt,
      reviewedAt: withdrawals.reviewedAt,
      trader: { name: user.name, email: user.email },
    })
    .from(withdrawals)
    .leftJoin(user, eq(withdrawals.userId, user.id))
    .orderBy(desc(withdrawals.createdAt))
  return rows
}

// ─── Admin: approve or reject withdrawal ─���───────────────────────────────────

export async function reviewWithdrawal(
  withdrawalId: number,
  action: 'approved' | 'rejected',
  txHash?: string,
  note?: string,
) {
  const session = await requireAdmin()
  if (!Number.isSafeInteger(withdrawalId) || withdrawalId <= 0) throw new Error('Invalid withdrawal')
  if (action !== 'approved' && action !== 'rejected') throw new Error('Invalid review action')

  await db.transaction(async (tx) => {
    const [row] = await tx.select().from(withdrawals)
      .where(eq(withdrawals.id, withdrawalId))
      .for('update')
      .limit(1)
    if (!row) throw new Error('Not found')
    if (row.status !== 'pending') throw new Error('Already reviewed')

    await tx.select({ id: user.id }).from(user).where(eq(user.id, row.userId)).for('update').limit(1)
    const [updated] = await tx.update(withdrawals).set({
      status: action,
      reviewedBy: session.user.id,
      reviewedAt: new Date(),
      txHash: txHash?.trim() ?? undefined,
      note: note?.trim() ?? undefined,
      updatedAt: new Date(),
    }).where(and(eq(withdrawals.id, withdrawalId), eq(withdrawals.status, 'pending'))).returning({ id: withdrawals.id })
    if (!updated) throw new Error('Withdrawal is no longer pending')

    if (action === 'approved') {
      const balanceAfter = await readAvailableBalance(tx, row.userId)
      await tx.insert(walletTransactions).values({
        userId: row.userId,
        type: 'withdrawal',
        amount: String(-Math.abs(Number(row.amount))),
        balanceAfter: balanceAfter.toFixed(2),
        refId: String(row.id),
        refTable: 'withdrawals',
        description: `Approved ${row.network} withdrawal`,
        status: 'completed',
      })
    }
  })

  return { success: true }
}
