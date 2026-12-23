'use server'

import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { exchangeSignupLinks, user } from '@/lib/db/schema'
import { asc, eq } from 'drizzle-orm'
import { headers } from 'next/headers'

async function requireAdmin() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) throw new Error('Unauthorized')
  const [account] = await db.select({ role: user.role }).from(user).where(eq(user.id, session.user.id)).limit(1)
  if (account?.role !== 'admin') throw new Error('Forbidden')
}

export async function getExchangeSignupLinks() {
  return db.select({ slug: exchangeSignupLinks.slug, name: exchangeSignupLinks.name, signupUrl: exchangeSignupLinks.signupUrl })
    .from(exchangeSignupLinks)
    .where(eq(exchangeSignupLinks.isEnabled, true))
    .orderBy(asc(exchangeSignupLinks.sortOrder), asc(exchangeSignupLinks.name))
}

export async function getAllExchangeSignupLinks() {
  await requireAdmin()
  return db.select().from(exchangeSignupLinks).orderBy(asc(exchangeSignupLinks.sortOrder), asc(exchangeSignupLinks.name))
}

export async function updateExchangeSignupLink(input: { slug: string; signupUrl: string; isEnabled: boolean }) {
  await requireAdmin()

  if (typeof input.slug !== 'string' || !/^[a-z0-9-]{2,40}$/.test(input.slug)) throw new Error('Invalid exchange')
  if (typeof input.signupUrl !== 'string' || input.signupUrl.length > 2048) throw new Error('Signup URL is too long')
  if (typeof input.isEnabled !== 'boolean') throw new Error('Invalid enabled state')

  const signupUrl = input.signupUrl.trim()
  if (signupUrl) {
    let parsed: URL
    try {
      parsed = new URL(signupUrl)
    } catch {
      throw new Error('Enter a valid signup URL')
    }
    if (!['https:', 'http:'].includes(parsed.protocol) || !parsed.hostname || parsed.username || parsed.password) {
      throw new Error('Signup links must use a valid HTTP or HTTPS URL')
    }
  }

  const [updated] = await db.update(exchangeSignupLinks)
    .set({ signupUrl: signupUrl || null, isEnabled: input.isEnabled, updatedAt: new Date() })
    .where(eq(exchangeSignupLinks.slug, input.slug))
    .returning({ slug: exchangeSignupLinks.slug })

  if (!updated) throw new Error('Exchange not found')
  return { success: true }
}
