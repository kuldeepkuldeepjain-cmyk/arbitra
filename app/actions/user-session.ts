'use server'

import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { user } from '@/lib/db/schema'
import { eq } from 'drizzle-orm'
import { headers } from 'next/headers'

function readLocationPart(value: string | null): string | null {
  if (!value) return null
  try {
    const decoded = decodeURIComponent(value).replace(/[\u0000-\u001f\u007f]/g, '').trim()
    return decoded.length > 0 && decoded.length <= 100 ? decoded : null
  } catch {
    return null
  }
}

function getVercelLoginLocation(requestHeaders: Headers): string | null {
  const city = readLocationPart(requestHeaders.get('x-vercel-ip-city'))
  const region = readLocationPart(requestHeaders.get('x-vercel-ip-country-region'))
  const country = readLocationPart(requestHeaders.get('x-vercel-ip-country'))
  const location = [city, region, country].filter(Boolean).join(', ')
  return location || null
}

export async function recordUserLogin() {
  try {
    const requestHeaders = await headers()
    const session = await auth.api.getSession({ headers: requestHeaders })
    if (!session?.user?.id) return { success: false }

    const location = getVercelLoginLocation(requestHeaders)
    const now = new Date()
    await db
      .update(user)
      .set({
        ...(location ? { lastLoginLocation: location } : {}),
        lastLoginAt: now,
        updatedAt: now,
      })
      .where(eq(user.id, session.user.id))

    return { success: true }
  } catch (err) {
    console.error('[v0] recordUserLogin error:', err)
    return { success: false }
  }
}

export async function getUserLoginLocation() {
  try {
    const session = await auth.api.getSession({ headers: await headers() })
    if (!session?.user?.id) return null

    const [result] = await db
      .select({ location: user.lastLoginLocation, timestamp: user.lastLoginAt })
      .from(user)
      .where(eq(user.id, session.user.id))
      .limit(1)

    return result ?? null
  } catch (err) {
    console.error('[v0] getUserLoginLocation error:', err)
    return null
  }
}
