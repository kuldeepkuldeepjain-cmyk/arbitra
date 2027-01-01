import { db } from '@/lib/db'
import { autoTradeLogs, fundRequests, referralCommissions, referralIncomeCommissions, user, walletTransactions, withdrawals } from '@/lib/db/schema'
import { and, eq, sum } from 'drizzle-orm'

type BalanceReader = Pick<typeof db, 'select'>

export async function readAvailableBalance(query: BalanceReader, userId: string): Promise<number> {
  const results = await Promise.all([
    query.select({ total: sum(fundRequests.amount) }).from(fundRequests)
      .where(and(eq(fundRequests.userId, userId), eq(fundRequests.status, 'confirmed'))),
    query.select({ total: sum(autoTradeLogs.dailyNet) }).from(autoTradeLogs)
      .where(eq(autoTradeLogs.userId, userId)),
    query.select({ total: sum(referralCommissions.amount) }).from(referralCommissions)
      .where(and(eq(referralCommissions.userId, userId), eq(referralCommissions.status, 'paid'))),
    query.select({ total: sum(referralIncomeCommissions.amount) }).from(referralIncomeCommissions)
      .where(and(eq(referralIncomeCommissions.userId, userId), eq(referralIncomeCommissions.status, 'paid'))),
    query.select({ total: sum(withdrawals.amount) }).from(withdrawals)
      .where(and(eq(withdrawals.userId, userId), eq(withdrawals.status, 'approved'))),
    query.select({ total: sum(withdrawals.amount) }).from(withdrawals)
      .where(and(eq(withdrawals.userId, userId), eq(withdrawals.status, 'pending'))),
    query.select({ isActivated: user.isActivated }).from(user).where(eq(user.id, userId)).limit(1),
    query.select({ total: sum(walletTransactions.amount) }).from(walletTransactions)
      .where(and(eq(walletTransactions.userId, userId), eq(walletTransactions.type, 'auto_trade_principal'), eq(walletTransactions.status, 'completed'))),
  ])

  const [depositsResult, profitsResult, commissionsResult, incomeCommissionsResult, withdrawnResult, pendingResult, userRows, shiftedResult] = results
  const deposits = Number(depositsResult[0]?.total ?? 0)
  const profits = Number(profitsResult[0]?.total ?? 0)
  const commissions = Number(commissionsResult[0]?.total ?? 0)
  const incomeCommissions = Number(incomeCommissionsResult[0]?.total ?? 0)
  const withdrawn = Number(withdrawnResult[0]?.total ?? 0)
  const pendingWithdrawal = Number(pendingResult[0]?.total ?? 0)
  const activationDebit = userRows[0]?.isActivated ? 100 : 0
  const autoTradeShifted = Math.abs(Number(shiftedResult[0]?.total ?? 0))
  const available = deposits + profits + commissions + incomeCommissions - withdrawn - pendingWithdrawal - activationDebit - autoTradeShifted

  return Math.max(0, Number(available.toFixed(2)))
}
