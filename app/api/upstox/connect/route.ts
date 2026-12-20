import { NextResponse } from 'next/server'
import { createOAuthState, getSignedInUserId, getUpstoxConfig, UPSTOX_STATE_COOKIE, upstoxCookieOptions } from '@/lib/upstox-session'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const userId = await getSignedInUserId()
  if (!userId) return NextResponse.redirect(new URL('/sign-in', request.url))

  const config = getUpstoxConfig()
  if (!config) return NextResponse.redirect(new URL('/trader?tab=algo-bot-screener&upstox=not-configured', request.url))

  const { state, cookieValue } = createOAuthState(userId)
  const authorizationUrl = new URL('https://api.upstox.com/v2/login/authorization/dialog')
  authorizationUrl.search = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    response_type: 'code',
    state,
  }).toString()

  const response = NextResponse.redirect(authorizationUrl)
  response.cookies.set(UPSTOX_STATE_COOKIE, cookieValue, upstoxCookieOptions(10 * 60))
  return response
}
