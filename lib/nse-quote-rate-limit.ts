import 'server-only'

import { db } from '@/lib/db'
import { apiRateLimits } from '@/lib/db/schema'
import { lt, sql } from 'drizzle-orm'

const WINDOW_MS = 60_000
const RETENTION_MS = 24 * 60 * 60 * 1000
const USER_LIMIT = 30
const GLOBAL_LIMIT = 600

type Bucket = { key: string; limit: number }
type RateLimitResult = { allowed: boolean; retryAfterSeconds: number }

export async function consumeNseQuoteBudget(userId: string): Promise<RateLimitResult> {
  return db.transaction(async (tx) => {
    const now = new Date()
    await tx.delete(apiRateLimits).where(lt(apiRateLimits.windowStartedAt, new Date(now.getTime() - RETENTION_MS)))

    const userBucket: Bucket = { key: `nse-quote:user:${userId}`, limit: USER_LIMIT }
    const globalBucket: Bucket = { key: 'nse-quote:global', limit: GLOBAL_LIMIT }

    const increment = async (bucket: Bucket) => {
      const [row] = await tx.insert(apiRateLimits).values({
        key: bucket.key,
        windowStartedAt: now,
        requestCount: 1,
      }).onConflictDoUpdate({
        target: apiRateLimits.key,
        set: {
          windowStartedAt: sql`CASE WHEN ${apiRateLimits.windowStartedAt} <= NOW() - INTERVAL '60 seconds' THEN NOW() ELSE ${apiRateLimits.windowStartedAt} END`,
          requestCount: sql`CASE WHEN ${apiRateLimits.windowStartedAt} <= NOW() - INTERVAL '60 seconds' THEN 1 ELSE ${apiRateLimits.requestCount} + 1 END`,
          updatedAt: sql`NOW()`,
        },
      }).returning({ requestCount: apiRateLimits.requestCount, windowStartedAt: apiRateLimits.windowStartedAt })

      return {
        allowed: row.requestCount <= bucket.limit,
        retryAfterSeconds: Math.max(1, Math.ceil((row.windowStartedAt.getTime() + WINDOW_MS - now.getTime()) / 1000)),
      }
    }

    const userResult = await increment(userBucket)
    if (!userResult.allowed) return userResult

    const globalResult = await increment(globalBucket)
    if (!globalResult.allowed) return globalResult

    return { allowed: true, retryAfterSeconds: 0 }
  })
}
