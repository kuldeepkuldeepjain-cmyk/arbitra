import 'server-only'

import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { cookies, headers } from 'next/headers'
import { auth } from '@/lib/auth'

export const UPSTOX_TOKEN_COOKIE = 'upstox_market_session'
export const UPSTOX_STATE_COOKIE = 'upstox_oauth_state'

export type UpstoxTokenSession = {
  userId: string
  accessToken: string
  expiresAt: number
}

type OAuthStatePayload = {
  userId: string
  state: string
  expiresAt: number
}

function deriveKey(purpose: string) {
  const secret = process.env.BETTER_AUTH_SECRET
  if (!secret || secret.length < 32) throw new Error('Authentication secret is unavailable')
  return createHash('sha256').update(`algobot:${purpose}:v1:${secret}`).digest()
}

function safeEqual(left: string, right: string) {
  const leftBuffer = Buffer.from(left)
  const rightBuffer = Buffer.from(right)
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer)
}

export function getUpstoxConfig() {
  const clientId = process.env.UPSTOX_CLIENT_ID
  const clientSecret = process.env.UPSTOX_CLIENT_SECRET
  const redirectUri = process.env.UPSTOX_REDIRECT_URI
  if (!clientId || !clientSecret || !redirectUri) return null

  let callback: URL
  try {
    callback = new URL(redirectUri)
  } catch {
    return null
  }
  const isLocalHttp = callback.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(callback.hostname)
  if ((!isLocalHttp && callback.protocol !== 'https:') || callback.username || callback.password || callback.hash) return null

  return { clientId, clientSecret, redirectUri }
}

export async function getSignedInUserId() {
  const session = await auth.api.getSession({ headers: await headers() })
  return session?.user?.id ?? null
}

export function createOAuthState(userId: string) {
  const payload: OAuthStatePayload = {
    userId,
    state: randomBytes(32).toString('base64url'),
    expiresAt: Date.now() + 10 * 60 * 1000,
  }
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url')
  const signature = createHmac('sha256', deriveKey('upstox-oauth-state')).update(encoded).digest('base64url')
  return { state: payload.state, cookieValue: `${encoded}.${signature}` }
}

export function verifyOAuthState(cookieValue: string | undefined, state: string | null, userId: string) {
  if (!cookieValue || !state) return false
  const separator = cookieValue.lastIndexOf('.')
  if (separator < 1) return false
  const encoded = cookieValue.slice(0, separator)
  const signature = cookieValue.slice(separator + 1)
  const expected = createHmac('sha256', deriveKey('upstox-oauth-state')).update(encoded).digest('base64url')
  if (!safeEqual(signature, expected)) return false

  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as OAuthStatePayload
    return payload.userId === userId && payload.state === state && payload.expiresAt > Date.now()
  } catch {
    return false
  }
}

export function nextUpstoxExpiry(now = new Date()) {
  const indiaOffsetMs = 330 * 60 * 1000
  const indiaNow = new Date(now.getTime() + indiaOffsetMs)
  const expiryInIndia = new Date(indiaNow)
  expiryInIndia.setUTCHours(3, 30, 0, 0)
  if (expiryInIndia.getTime() <= indiaNow.getTime()) expiryInIndia.setUTCDate(expiryInIndia.getUTCDate() + 1)
  return new Date(expiryInIndia.getTime() - indiaOffsetMs)
}

export function encryptUpstoxSession(session: UpstoxTokenSession) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', deriveKey('upstox-token-cookie'), iv)
  const ciphertext = Buffer.concat([
    cipher.update(JSON.stringify(session), 'utf8'),
    cipher.final(),
  ])
  return [iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), ciphertext.toString('base64url')].join('.')
}

export function decryptUpstoxSession(value: string | undefined): UpstoxTokenSession | null {
  if (!value) return null
  const [ivEncoded, tagEncoded, ciphertextEncoded, extra] = value.split('.')
  if (!ivEncoded || !tagEncoded || !ciphertextEncoded || extra !== undefined) return null

  try {
    const decipher = createDecipheriv('aes-256-gcm', deriveKey('upstox-token-cookie'), Buffer.from(ivEncoded, 'base64url'))
    decipher.setAuthTag(Buffer.from(tagEncoded, 'base64url'))
    const plaintext = Buffer.concat([
      decipher.update(Buffer.from(ciphertextEncoded, 'base64url')),
      decipher.final(),
    ]).toString('utf8')
    const session = JSON.parse(plaintext) as UpstoxTokenSession
    if (
      typeof session.userId !== 'string' ||
      typeof session.accessToken !== 'string' ||
      !session.accessToken ||
      typeof session.expiresAt !== 'number' ||
      session.expiresAt <= Date.now()
    ) return null
    return session
  } catch {
    return null
  }
}

export type UpstoxConnectionState = {
  source: 'oauth' | 'environment' | null
  expiresAt: number | null
}

export async function getUpstoxConnectionState(userId: string): Promise<UpstoxConnectionState> {
  const cookieStore = await cookies()
  const session = decryptUpstoxSession(cookieStore.get(UPSTOX_TOKEN_COOKIE)?.value)
  if (session?.userId === userId) return { source: 'oauth', expiresAt: session.expiresAt }

  return process.env.JWT_2?.trim()
    ? { source: 'environment', expiresAt: null }
    : { source: null, expiresAt: null }
}

export async function getUpstoxAccessToken(userId: string) {
  const cookieStore = await cookies()
  const session = decryptUpstoxSession(cookieStore.get(UPSTOX_TOKEN_COOKIE)?.value)
  if (session?.userId === userId) return session.accessToken

  const serverToken = process.env.JWT_2?.trim()
  return serverToken && serverToken.length <= 8192 ? serverToken : null
}

export function upstoxCookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    secure: true,
    sameSite: 'lax' as const,
    path: '/',
    maxAge,
  }
}
