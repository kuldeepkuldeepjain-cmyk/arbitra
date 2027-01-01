import { db } from '@/lib/db'
import { sql } from 'drizzle-orm'

const INCOME_COMMISSION_RATES: Record<number, number> = { 1: 0.5, 2: 0.25, 3: 0.2 }
type CommissionTransaction = Pick<typeof db, 'execute'>

export async function creditAutoTradeIncomeCommission(
  tx: CommissionTransaction,
  earnerUserId: string,
  planId: number,
  logId: number,
) {
  const sourceResult = await tx.execute(sql`
    SELECT daily_net
    FROM auto_trade_logs
    WHERE id = ${logId}
      AND plan_id = ${planId}
      AND "userId" = ${earnerUserId}
      AND status = 'completed'
    FOR UPDATE
  `)
  const sourceRows = (sourceResult as unknown as { rows?: Record<string, unknown>[] }).rows ?? []
  const source = sourceRows[0]
  const incomeAmount = Number(source?.daily_net)
  if (!source || !Number.isFinite(incomeAmount) || incomeAmount <= 0) return

  const tableCheck = await tx.execute(sql`SELECT to_regclass('public.referral_income_commissions') AS relation`)
  const tableRows = (tableCheck as unknown as { rows?: Record<string, unknown>[] }).rows ?? []
  if (!tableRows[0]?.relation) return

  const existingResult = await tx.execute(sql`
    SELECT id
    FROM referral_income_commissions
    WHERE source_type = 'auto_trade'
      AND ref_id = ${String(logId)}
      AND "fromUserId" = ${earnerUserId}
    LIMIT 1
  `)
  const existingRows = (existingResult as unknown as { rows?: unknown[] }).rows ?? []
  if (existingRows.length) return

  const chainResult = await tx.execute(sql`
    WITH RECURSIVE chain AS (
      SELECT id, "referredBy", 1 AS level
      FROM "user" WHERE id = ${earnerUserId}
      UNION ALL
      SELECT u.id, u."referredBy", c.level + 1
      FROM "user" u JOIN chain c ON u.id = c."referredBy"
      WHERE c.level < 3
    )
    SELECT u.id, u."isActivated" AS "isActivated", chain.level
    FROM chain
    JOIN "user" u ON u.id = chain."referredBy"
    WHERE chain."referredBy" IS NOT NULL
    ORDER BY chain.level
  `)
  const chainRows = (chainResult as unknown as { rows?: Record<string, unknown>[] }).rows ?? []

  for (const row of chainRows) {
    const referrerId = String(row.id)
    const level = Number(row.level)
    const rate = INCOME_COMMISSION_RATES[level]
    if (!row.isActivated || !rate) continue

    const commissionAmount = (incomeAmount * rate) / 100
    await tx.execute(sql`
      INSERT INTO referral_income_commissions
        ("userId", "fromUserId", level, source_type, income_amount, commission_pct, amount, ref_id, status)
      VALUES
        (${referrerId}, ${earnerUserId}, ${level}, 'auto_trade',
         ${incomeAmount.toFixed(8)}, ${rate.toFixed(4)}, ${commissionAmount.toFixed(8)},
         ${String(logId)}, 'paid')
    `)
  }
}
