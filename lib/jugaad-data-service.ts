import 'server-only'

export class JugaadServiceError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
  ) {
    super(message)
    this.name = 'JugaadServiceError'
  }
}

function getServiceBaseUrl() {
  const bindingUrl = process.env.JUGAAD_SERVICE_BINDING_URL?.trim()
  const rawUrl = bindingUrl || process.env.JUGAAD_SERVICE_URL?.trim()
  const token = process.env.JUGAAD_SERVICE_TOKEN?.trim()
  if (!rawUrl || !token || token.length < 32) {
    throw new JugaadServiceError('The NSE data service is not configured.', 503, 'service_not_configured')
  }

  let baseUrl: URL
  try {
    baseUrl = new URL(rawUrl)
  } catch {
    throw new JugaadServiceError('The NSE data service is not configured correctly.', 503, 'service_not_configured')
  }

  const localHttp = process.env.NODE_ENV !== 'production' && baseUrl.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(baseUrl.hostname)
  const bindingHttp = Boolean(bindingUrl) && baseUrl.protocol === 'http:'
  if ((!localHttp && !bindingHttp && baseUrl.protocol !== 'https:') || baseUrl.username || baseUrl.password || baseUrl.search || baseUrl.hash) {
    throw new JugaadServiceError('The NSE data service URL is not valid.', 503, 'service_not_configured')
  }

  return { baseUrl, token }
}

export async function requestJugaadService<T>(path: string, params?: Record<string, string>) {
  const { baseUrl, token } = getServiceBaseUrl()
  const url = new URL(path.replace(/^\/+/, ''), `${baseUrl.toString().replace(/\/?$/, '/')}`)
  for (const [key, value] of Object.entries(params ?? {})) url.searchParams.set(key, value)

  let response: Response
  try {
    response = await fetch(url, {
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(15_000),
    })
  } catch {
    throw new JugaadServiceError('The NSE data service is temporarily unreachable.', 502, 'service_unavailable')
  }

  const payload: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const record = typeof payload === 'object' && payload !== null ? payload as Record<string, unknown> : null
    const message = typeof record?.detail === 'string' ? record.detail : 'NSE market data is temporarily unavailable.'
    const status = response.status === 400 ? 400 : response.status === 503 ? 503 : response.status === 429 ? 429 : 502
    const code = response.status === 400 ? 'invalid_request' : response.status === 503 ? 'service_not_configured' : response.status === 429 ? 'rate_limited' : 'service_unavailable'
    throw new JugaadServiceError(message, status, code)
  }

  if (payload === null || typeof payload !== 'object') {
    throw new JugaadServiceError('The NSE data service returned an invalid response.', 502, 'invalid_response')
  }
  return payload as T
}
