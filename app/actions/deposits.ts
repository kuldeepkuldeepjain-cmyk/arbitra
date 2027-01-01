'use server'

import { db } from '@/lib/db'
import { depositAddresses, fundRequests, walletTransactions, user } from '@/lib/db/schema'
import { auth } from '@/lib/auth'
import { headers } from 'next/headers'
import { and, eq, desc, ne, sql } from 'drizzle-orm'
import { readAvailableBalance } from '@/lib/wallet-ledger'

type Network = 'TRC20' | 'BEP20' | 'ERC20'
const SUPPORTED_DEPOSIT_NETWORKS: Network[] = ['TRC20', 'BEP20', 'ERC20']

function normalizeDepositTxHash(network: Network, value: unknown) {
  if (!SUPPORTED_DEPOSIT_NETWORKS.includes(network)) throw new Error('Unsupported deposit network')
  if (typeof value !== 'string') throw new Error('Transaction hash is required')

  const normalized = value.trim().replace(/^0x/i, '').toLowerCase()
  if (!/^[a-f0-9]{64}$/.test(normalized)) throw new Error('Enter a valid 64-character transaction hash')
  return normalized
}

function validateDepositAmount(amount: number) {
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000 || Math.abs(amount * 100 - Math.round(amount * 100)) > 1e-7) {
    throw new Error('Deposit amount must be between $0.01 and $1,000,000 with at most two decimal places')
  }
}

async function getSession() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) throw new Error('Not authenticated')
  return session
}

async function requireAdmin() {
  const session = await getSession()
  const u = session.user as unknown as { role?: string }
  if (u.role !== 'admin') throw new Error('Admin access required')
  return session
}

// ─── Admin: Deposit Address Management ───────────────────────────────────────

export async function getDepositAddresses() {
  await getSession()
  return db
    .select()
    .from(depositAddresses)
    .where(eq(depositAddresses.isActive, true))
    .orderBy(depositAddresses.network)
}

export async function getAllDepositAddresses() {
  await requireAdmin()
  return db
    .select()
    .from(depositAddresses)
    .orderBy(desc(depositAddresses.createdAt))
}

export async function upsertDepositAddress(
  network: Network,
  address: string,
  label?: string
) {
  const session = await requireAdmin()

  // Deactivate existing active address for this network
  await db
    .update(depositAddresses)
    .set({ isActive: false, updatedAt: new Date() })
    .where(eq(depositAddresses.network, network))

  // Insert new one
  const [row] = await db
    .insert(depositAddresses)
    .values({
      network,
      address: address.trim(),
      label: label?.trim() || null,
      isActive: true,
      createdBy: session.user.id,
      createdAt: new Date(),
      updatedAt: new Date(),
    })
    .returning()

  return row
}

export async function deleteDepositAddress(id: number) {
  await requireAdmin()
  await db
    .update(depositAddresses)
    .set({ isActive: false, updatedAt: new Date() })
    .where(eq(depositAddresses.id, id))
}

// ─── Trader: Fund Request Management ─────────────────────────────────────────

export async function submitFundRequest(
  network: Network,
  amount: number,
  txHash?: string,
  screenshotUrl?: string
) {
  const session = await getSession()
  const u = session.user as unknown as { role?: string }
  if (u.role !== 'trader' && u.role !== 'protrader') throw new Error('Trader access required')

  validateDepositAmount(amount)
  const normalizedTxHash = normalizeDepositTxHash(network, txHash)

  const [row] = await db
    .insert(fundRequests)
    .values({
      userId: session.user.id,
      network,
      amount: amount.toString(),
      txHash: normalizedTxHash,
      screenshotUrl: screenshotUrl?.trim() ?? '',
      status: 'pending',
    })
    .returning()

  return row
}

// ─── Fast deposit submission (minimal validation) ───────────────────────────

export async function submitFundRequestQuick(
  network: Network,
  amount: number,
  txHash: string
) {
  const session = await getSession()
  const u = session.user as unknown as { role?: string }
  if (u.role !== 'trader' && u.role !== 'protrader') throw new Error('Trader access required')

  validateDepositAmount(amount)
  const normalizedTxHash = normalizeDepositTxHash(network, txHash)

  const [row] = await db
    .insert(fundRequests)
    .values({
      userId: session.user.id,
      network,
      amount: amount.toString(),
      txHash: normalizedTxHash,
      screenshotUrl: '',
      status: 'pending',
    })
    .returning()

  return row
}

export async function getMyFundRequests() {
  const session = await getSession()
  return db
    .select()
    .from(fundRequests)
    .where(eq(fundRequests.userId, session.user.id))
    .orderBy(desc(fundRequests.createdAt))
}

// ─── Admin: Review Fund Requests ─────────────────────────────────────────────

export async function getAllFundRequests() {
  await requireAdmin()
  return db
    .select({
      id: fundRequests.id,
      userId: fundRequests.userId,
      network: fundRequests.network,
      amount: fundRequests.amount,
      txHash: fundRequests.txHash,
      screenshotUrl: fundRequests.screenshotUrl,
      status: fundRequests.status,
      note: fundRequests.note,
      reviewedBy: fundRequests.reviewedBy,
      reviewedAt: fundRequests.reviewedAt,
      createdAt: fundRequests.createdAt,
      userName: user.name,
      userEmail: user.email,
    })
    .from(fundRequests)
    .leftJoin(user, eq(fundRequests.userId, user.id))
    .orderBy(desc(fundRequests.createdAt))
}

export async function reviewFundRequest(
  id: number,
  status: 'confirmed' | 'rejected',
  note?: string
) {
  const session = await requireAdmin()
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error('Invalid fund request')
  if (status !== 'confirmed' && status !== 'rejected') throw new Error('Invalid review status')

  return db.transaction(async (tx) => {
    const [fundRequest] = await tx.select().from(fundRequests)
      .where(eq(fundRequests.id, id)).for('update').limit(1)
    if (!fundRequest) throw new Error('Fund request not found')
    if (fundRequest.status !== 'pending') throw new Error('Fund request has already been reviewed')

    if (status === 'confirmed') {
      const normalizedNetwork = fundRequest.network.trim().toLowerCase()
      const normalizedTxHash = normalizeDepositTxHash(fundRequest.network as Network, fundRequest.txHash)
      const [duplicate] = await tx.select({ id: fundRequests.id }).from(fundRequests)
        .where(and(
          sql`lower(btrim(${fundRequests.network})) = ${normalizedNetwork}`,
          sql`regexp_replace(lower(btrim(${fundRequests.txHash})), '^0x', '') = ${normalizedTxHash}`,
          eq(fundRequests.status, 'confirmed'),
          ne(fundRequests.id, id),
        ))
        .limit(1)
      if (duplicate) throw new Error('This transaction hash has already been credited')
    }

    await tx.select({ id: user.id }).from(user)
      .where(eq(user.id, fundRequest.userId)).for('update').limit(1)
    const [updated] = await tx.update(fundRequests).set({
      status,
      note: note?.trim() || null,
      reviewedBy: session.user.id,
      reviewedAt: new Date(),
      updatedAt: new Date(),
    }).where(and(eq(fundRequests.id, id), eq(fundRequests.status, 'pending'))).returning()
    if (!updated) throw new Error('Fund request is no longer pending')

    if (status === 'confirmed') {
      const balanceAfter = await readAvailableBalance(tx, fundRequest.userId)
      await tx.insert(walletTransactions).values({
        userId: fundRequest.userId,
        type: 'deposit',
        amount: String(fundRequest.amount),
        balanceAfter: balanceAfter.toFixed(2),
        refId: String(fundRequest.id),
        refTable: 'fund_requests',
        description: `Confirmed ${fundRequest.network} deposit`,
        status: 'completed',
      })
    }

    return updated
  })
}
