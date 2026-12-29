'use client'

import { useEffect, useRef, useState } from 'react'
import useSWR from 'swr'
import { Activity, AlertTriangle, Loader, RefreshCw, TrendingDown, TrendingUp } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { UPSTOX_OPTION_UNDERLYINGS, type UpstoxOptionSymbol } from '@/lib/upstox-instruments'
import type { UpstoxOptionChain } from '@/lib/upstox-option-chain'

type UpstoxStatus = { connected: boolean; source: 'oauth' | 'environment' | null }
type ApiError = Error & { code?: string }

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: 'no-store' })
  const result: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const record = typeof result === 'object' && result !== null ? result as Record<string, unknown> : null
    const error = new Error(typeof record?.error === 'string' ? record.error : 'Unable to load Upstox data.') as ApiError
    if (typeof record?.code === 'string') error.code = record.code
    throw error
  }
  return result as T
}

function number(value: number | null | undefined, digits = 0) {
  if (value == null || !Number.isFinite(value)) return '—'
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(value)
}

function signedNumber(value: number | null | undefined) {
  if (value == null || !Number.isFinite(value)) return '—'
  return `${value > 0 ? '+' : ''}${number(value)}`
}

function supportedSymbol(value: string): value is UpstoxOptionSymbol {
  return Object.hasOwn(UPSTOX_OPTION_UNDERLYINGS, value)
}

export function IndiaOptionChainPanel({
  symbol,
  onExpiryChange,
  onSignal,
}: {
  symbol: string
  onExpiryChange: (expiry: string | null) => void
  onSignal?: (signal: { symbol: string; expiry: string; bias: 'Conditional CE bias' | 'Conditional PE bias'; explanation: string }) => void
}) {
  const supported = supportedSymbol(symbol)
  const [expirySelection, setExpirySelection] = useState<{ symbol: string; expiry: string } | null>(null)
  const selectedExpiry = expirySelection?.symbol === symbol ? expirySelection.expiry : null
  const { data: status, error: statusError, isLoading: checkingStatus } = useSWR<UpstoxStatus>(
    '/api/upstox/status',
    fetchJson,
    { revalidateOnFocus: true },
  )
  const chainUrl = supported && status?.connected
    ? `/api/upstox/option-chain?symbol=${encodeURIComponent(symbol)}${selectedExpiry ? `&expiry=${encodeURIComponent(selectedExpiry)}` : ''}`
    : null
  const { data, error, isLoading, isValidating, mutate } = useSWR<UpstoxOptionChain>(
    chainUrl,
    fetchJson,
    { refreshInterval: 60_000, revalidateOnFocus: true },
  )

  useEffect(() => {
    onExpiryChange(data?.expiry ?? selectedExpiry)
  }, [data?.expiry, onExpiryChange, selectedExpiry])

  const previousSignal = useRef<{ context: string; bias: string } | null>(null)
  useEffect(() => {
    if (!data) return
    const context = `${symbol}:${data.expiry}`
    const previous = previousSignal.current
    previousSignal.current = { context, bias: data.signal.bias }
    if (
      previous?.context === context &&
      previous.bias !== data.signal.bias &&
      data.signal.bias !== 'No clear setup'
    ) {
      onSignal?.({
        symbol,
        expiry: data.expiry,
        bias: data.signal.bias,
        explanation: data.signal.explanation,
      })
    }
  }, [data, onSignal, symbol])

  if (!supported) {
    return (
      <div className="rounded-lg border border-border bg-background p-4">
        <div className="flex items-start gap-3">
          <Activity className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
          <div>
            <h3 className="text-sm font-semibold text-foreground">Index option chain</h3>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Live chain and options-bias analysis are available for NIFTY 50, BANK NIFTY, and NIFTY FINANCIAL SERVICES. Select one of those indices above.</p>
          </div>
        </div>
      </div>
    )
  }

  if (!status?.connected) {
    return (
      <div className="flex flex-col gap-3 rounded-lg border border-border bg-background p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-secondary" aria-hidden="true" />
          <div>
            <h3 className="text-sm font-semibold text-foreground">Connect Upstox for live options data</h3>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">No sample chain is shown. Authorize Upstox or configure the server-side market token to load real expiry, open interest, and Greeks.</p>
            {statusError && <p role="status" className="mt-1 text-xs text-destructive">Connection status could not be verified. Refresh to retry.</p>}
          </div>
        </div>
        <a href="/api/upstox/connect" className="inline-flex h-9 shrink-0 items-center justify-center rounded-md border border-input bg-background px-3 text-sm font-medium text-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          {checkingStatus ? 'Checking…' : 'Connect Upstox'}
        </a>
      </div>
    )
  }

  const atmIndex = data?.rows.findIndex(row => row.strike === data.atmStrike) ?? -1
  const visibleRows = data && atmIndex >= 0 ? data.rows.slice(Math.max(0, atmIndex - 5), atmIndex + 6) : []
  const expiries = data?.availableExpiries ?? []
  const bullish = data?.signal.bias === 'Conditional CE bias'
  const bearish = data?.signal.bias === 'Conditional PE bias'
  const signalTone = bullish ? 'border-primary/25 bg-primary/10 text-primary' : bearish ? 'border-destructive/25 bg-destructive/10 text-destructive' : 'border-border bg-muted text-muted-foreground'

  return (
    <section aria-labelledby="option-chain-title" className="flex flex-col gap-4 rounded-xl border border-border bg-background p-4 sm:p-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Activity className="size-4 text-primary" aria-hidden="true" />
            <h3 id="option-chain-title" className="text-sm font-semibold text-foreground">NSE option chain & signal</h3>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Read-only Upstox market data. The options bias is a transparent filter, not an order or a prediction.</p>
        </div>
        <div className="flex items-center gap-2">
          <label htmlFor="option-expiry" className="text-xs font-medium text-muted-foreground">Expiry</label>
          <select
            id="option-expiry"
            value={selectedExpiry ?? data?.expiry ?? ''}
            onChange={event => setExpirySelection({ symbol, expiry: event.target.value })}
            disabled={!expiries.length || isValidating}
            className="h-9 max-w-44 rounded-md border border-input bg-card px-2 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {expiries.map(expiry => <option key={expiry} value={expiry}>{expiry}</option>)}
          </select>
          <Button type="button" variant="outline" size="icon-sm" aria-label="Refresh option chain" onClick={() => void mutate()} disabled={isValidating}>
            {isValidating ? <Loader className="animate-spin" /> : <RefreshCw />}
          </Button>
        </div>
      </header>

      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/25 bg-destructive/10 p-3 text-xs text-destructive">
          <span>{error.message}</span>
          <Button type="button" variant="outline" size="sm" onClick={() => void mutate()}>Retry</Button>
        </div>
      )}

      {isLoading && !data ? (
        <div role="status" className="flex min-h-32 items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader className="size-4 animate-spin text-primary" aria-hidden="true" />
          Loading live option chain…
        </div>
      ) : data ? (
        <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded-lg border border-border bg-card p-3"><p className="text-xs text-muted-foreground">Underlying spot</p><p className="mt-1 font-mono text-sm font-semibold text-foreground">₹{number(data.spot, 2)}</p></div>
            <div className="rounded-lg border border-border bg-card p-3"><p className="text-xs text-muted-foreground">Put / call OI</p><p className="mt-1 font-mono text-sm font-semibold text-foreground">{number(data.putCallRatio, 2)}</p></div>
            <div className="rounded-lg border border-border bg-card p-3"><p className="text-xs text-muted-foreground">Put OI support</p><p className="mt-1 font-mono text-sm font-semibold text-foreground">{number(data.putOiWall)}</p></div>
            <div className="rounded-lg border border-border bg-card p-3"><p className="text-xs text-muted-foreground">Call OI resistance</p><p className="mt-1 font-mono text-sm font-semibold text-foreground">{number(data.callOiWall)}</p></div>
          </div>

          <div className={`flex flex-col gap-2 rounded-lg border p-3 ${signalTone}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-2 text-sm font-semibold">
                {bullish ? <TrendingUp className="size-4" aria-hidden="true" /> : bearish ? <TrendingDown className="size-4" aria-hidden="true" /> : <Activity className="size-4" aria-hidden="true" />}
                {data.signal.bias}
              </p>
              <span className="text-[11px] text-muted-foreground">Max pain estimate {number(data.maxPain)}</span>
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">{data.signal.explanation}</p>
            <div className="grid gap-1 text-xs text-muted-foreground sm:grid-cols-2">
              <p><span className="font-medium text-foreground">Confirmation:</span> {data.signal.trigger}</p>
              <p><span className="font-medium text-foreground">Invalidation:</span> {data.signal.invalidation}</p>
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
              <span>Call OI change: <span className="font-mono text-foreground">{signedNumber(data.callOiChange)}</span></span>
              <span>Put OI change: <span className="font-mono text-foreground">{signedNumber(data.putOiChange)}</span></span>
            </div>
          </div>

          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full min-w-[900px] border-collapse text-right text-xs tabular-nums">
              <caption className="sr-only">Near-the-money option chain for {data.label}, expiry {data.expiry}. ATM strike is highlighted.</caption>
              <thead className="bg-muted/70 text-[10px] uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th scope="col" className="px-3 py-2 text-right">Call OI</th>
                  <th scope="col" className="px-3 py-2 text-right">Call ΔOI</th>
                  <th scope="col" className="px-3 py-2 text-right">Call LTP</th>
                  <th scope="col" className="px-3 py-2 text-right">Call IV / Δ</th>
                  <th scope="col" className="bg-card px-3 py-2 text-center">Strike</th>
                  <th scope="col" className="px-3 py-2 text-right">Put LTP</th>
                  <th scope="col" className="px-3 py-2 text-right">Put IV / Δ</th>
                  <th scope="col" className="px-3 py-2 text-right">Put ΔOI</th>
                  <th scope="col" className="px-3 py-2 text-right">Put OI</th>
                </tr>
              </thead>
              <tbody>
                {visibleRows.map(row => (
                  <tr key={row.strike} className={`border-t border-border ${row.strike === data.atmStrike ? 'bg-primary/5' : 'bg-card'}`}>
                    <td className="px-3 py-2.5 text-muted-foreground">{number(row.call?.oi)}</td>
                    <td className={`px-3 py-2.5 ${((row.call?.oiChange ?? 0) >= 0) ? 'text-primary' : 'text-destructive'}`}>{signedNumber(row.call?.oiChange)}</td>
                    <td className="px-3 py-2.5 text-foreground">{number(row.call?.ltp, 2)}</td>
                    <td className="px-3 py-2.5 text-muted-foreground">{number(row.call?.iv, 1)}% / {number(row.call?.delta, 2)}</td>
                    <th scope="row" className={`bg-card px-3 py-2.5 text-center font-mono font-semibold ${row.strike === data.atmStrike ? 'text-primary' : 'text-foreground'}`}>{number(row.strike)}</th>
                    <td className="px-3 py-2.5 text-foreground">{number(row.put?.ltp, 2)}</td>
                    <td className="px-3 py-2.5 text-muted-foreground">{number(row.put?.iv, 1)}% / {number(row.put?.delta, 2)}</td>
                    <td className={`px-3 py-2.5 ${((row.put?.oiChange ?? 0) >= 0) ? 'text-primary' : 'text-destructive'}`}>{signedNumber(row.put?.oiChange)}</td>
                    <td className="px-3 py-2.5 text-muted-foreground">{number(row.put?.oi)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-[11px] leading-relaxed text-muted-foreground">
            {data.label} · {data.expiry} · updated {new Date(data.fetchedAt).toLocaleTimeString('en-IN')} · Values are from Upstox and may be delayed. OI changes and max pain are descriptive estimates; they do not identify who opened positions or guarantee support/resistance.
          </p>
        </>
      ) : status?.connected && !error ? (
        <div role="status" className="flex min-h-28 items-center justify-center text-sm text-muted-foreground">Waiting for live options data…</div>
      ) : null}
    </section>
  )
}
