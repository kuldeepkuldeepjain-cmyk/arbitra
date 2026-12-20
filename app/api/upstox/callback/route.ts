import { NextResponse } from 'next/server'
import {
  createOAuthState,
  encryptUpstoxSession,
  getSignedInUserId,
  getUpstoxConfig,
  nextUpstoxExpiry,
  UPSTOX_STATE_COOKIE,
  UPSTOX_TOKEN_COOKIE,
  upstoxCookieOptions,
  verifyOAuthState,
} from '@/lib/upstox-session'
import { cookies } from 'next/headers'

export const dynamic = 'force-dynamic'

function redirectToScreener(request: Request, result: string) {
  const destination = new URL('/trader', request.url)
  destination.searchParams.set('tab', 'algo-bot-screener')
  destination.searchParams.set('upstox', result)
  return NextResponse.redirect(destination)
}

export async function GET(request: Request) {
  const requestUrl = new URL(request.url)
  const state = requestUrl.searchParams.get('state')
  const code = requestUrl.searchParams.get('code')
  const cookieStore = await cookies()
  const stateCookie = cookieStore.get(UPSTOX_STATE_COOKIE)?.value
  const userId = await getSignedInUserId()

  if (!userId || !verifyOAuthState(stateCookie, state, userId)) {
    const response = redirectToScreener(request, 'state-error')
    response.cookies.set(UPSTOX_STATE_COOKIE, '', upstoxCookieOptions(0))
    return response
  }

  if (requestUrl.searchParams.has('error') || !code || code.length > 2048) {
    const response = redirectToScreener(request, requestUrl.searchParams.has('error') ? 'cancelled' : 'error')
    response.cookies.set(UPSTOX_STATE_COOKIE, '', upstoxCookieOptions(0))
    return response
  }

  const config = getUpstoxConfig()
  if (!config) {
    const response = redirectToScreener(request, 'not-configured')
    response.cookies.set(UPSTOX_STATE_COOKIE, '', upstoxCookieOptions(0))
    return response
  }

  try {
    const form = new URLSearchParams({
      code,
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri: config.redirectUri,
      grant_type: 'authorization_code',
    })
    const tokenResponse = await fetch('https://api.upstox.com/v2/login/authorization/token', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form,
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    })
    const tokenData = await tokenResponse.json().catch(() => null) as { access_token?: unknown } | null
    if (!tokenResponse.ok || typeof tokenData?.access_token !== 'string' || tokenData.access_token.length < 20 || tokenData.access_token.length > 8192) {
      const response = redirectToScreener(request, 'error')
      response.cookies.set(UPSTOX_STATE_COOKIE, '', upstoxCookieOptions(0))
      return response
    }

    const expiresAt = nextUpstoxExpiry()
    const age = Math.max(1, Math.floor((expiresAt.getTime() - Date.now()) / 1000))
    const response = redirectToScreener(request, 'connected')
    response.cookies.set(UPSTOX_TOKEN_COOKIE, encryptUpstoxSession({
      userId,
      accessToken: tokenData.access_token,
      expiresAt: expiresAt.getTime(),
    }), upstoxCookieOptions(age))
    response.cookies.set(UPSTOX_STATE_COOKIE, '', upstoxCookieOptions(0))
    return response
  } catch {
    const response = redirectToScreener(request, 'error')
    response.cookies.set(UPSTOX_STATE_COOKIE, '', upstoxCookieOptions(0))
    return response
  }
}
