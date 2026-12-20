import { NextResponse } from 'next/server'
import { getSignedInUserId, UPSTOX_STATE_COOKIE, UPSTOX_TOKEN_COOKIE, upstoxCookieOptions } from '@/lib/upstox-session'

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  const userId = await getSignedInUserId()
  if (!userId) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  if (request.headers.get('origin') !== new URL(request.url).origin) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 })
  }

  const response = NextResponse.json({ disconnected: true }, {
    headers: { 'Cache-Control': 'private, no-store, max-age=0' },
  })
  response.cookies.set(UPSTOX_TOKEN_COOKIE, '', upstoxCookieOptions(0))
  response.cookies.set(UPSTOX_STATE_COOKIE, '', upstoxCookieOptions(0))
  return response
}
