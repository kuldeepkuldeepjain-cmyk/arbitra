import { auth } from '@/lib/auth'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { TraderClient } from '@/components/trader-client'
import { db } from '@/lib/db'
import { activationFees, user as userTable } from '@/lib/db/schema'
import { and, desc, eq } from 'drizzle-orm'
import { isActivationCurrentlyActive } from '@/lib/activation-expiry'
import { isPaperOnlyRuntime } from '@/lib/runtime-mode'

export const metadata = {
  title: 'Trader Dashboard - Arbitrage IQ',
  description: 'Review market signals, manage alerts and a trade journal, analyze order-book depth, size positions, and backtest strategies in one trader workspace.'
}

export default async function TraderPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const [{ tab }, session] = await Promise.all([
    searchParams,
    auth.api.getSession({ headers: await headers() }),
  ])

  if (!session?.user) redirect('/sign-in')

  const role = (session.user as unknown as { role?: string }).role ?? 'viewer'
  if (role === 'admin') redirect('/admin')
  if (role === 'protrader') redirect('/protrader')
  if (role === 'viewer') redirect('/opportunities')

  // Fetch fresh isActivated + createdAt directly from DB — the session object
  // does not include custom fields like isActivated so we always query the DB here.
  const [dbUser] = await db
    .select({ isActivated: userTable.isActivated, activationPaidAt: userTable.activationPaidAt, createdAt: userTable.createdAt })
    .from(userTable)
    .where(eq(userTable.id, session.user.id))
    .limit(1)
  const [latestConfirmedFee] = await db
    .select({ amount: activationFees.amount, reviewedAt: activationFees.reviewedAt, createdAt: activationFees.createdAt })
    .from(activationFees)
    .where(and(eq(activationFees.userId, session.user.id), eq(activationFees.status, 'confirmed')))
    .orderBy(desc(activationFees.createdAt))
    .limit(1)
  const activationStartedAt = dbUser?.activationPaidAt ?? latestConfirmedFee?.reviewedAt ?? latestConfirmedFee?.createdAt
  const isActivated = isActivationCurrentlyActive(dbUser?.isActivated ?? false, activationStartedAt, latestConfirmedFee?.amount)

  return (
    <TraderClient
      user={{
        id: session.user.id,
        name: session.user.name,
        email: session.user.email,
      }}
      isActivated={isActivated}
      createdAt={(dbUser?.createdAt ?? new Date()).toISOString()}
      paperOnly={isPaperOnlyRuntime()}
      initialScreener={tab === 'algo-bot-screener'}
    />
  )
}
