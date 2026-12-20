import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { decryptUpstoxSession, getSignedInUserId, UPSTOX_TOKEN_COOKIE } from '@/lib/upstox-session'

export const dynamic = 'force-dynamic'

export async function GET() {
  const userId = await getSignedInUserId()
  if (!userId) return NextResponse.json({ connected: false }, { status: 401 })

  const cookieStore = await cookies()
  const stored = decryptUpstoxSession(cookieStore.get(UPSTOX_TOKEN_COOKIE)?.value)
  const session = stored?.userId === userId ? stored : null
  return NextResponse.json({
    connected: Boolean(session),
    expiresAt: session ? new Date(session.expiresAt).toISOString() : null,
  }, { headers: { 'Cache-Control': 'private, no-store, max-age=0' } })
}
