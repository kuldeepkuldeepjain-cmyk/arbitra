import { NextResponse } from 'next/server'
import { getSignedInUserId, getUpstoxConnectionState } from '@/lib/upstox-session'

export const dynamic = 'force-dynamic'

export async function GET() {
  const userId = await getSignedInUserId()
  if (!userId) return NextResponse.json({ connected: false }, { status: 401 })

  const connection = await getUpstoxConnectionState(userId)
  return NextResponse.json({
    connected: connection.source !== null,
    source: connection.source,
    expiresAt: connection.expiresAt ? new Date(connection.expiresAt).toISOString() : null,
  }, { headers: { 'Cache-Control': 'private, no-store, max-age=0' } })
}
