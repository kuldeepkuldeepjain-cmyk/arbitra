'use client'

import { useState, type FormEvent } from 'react'
import useSWR from 'swr'
import { Activity, RefreshCw, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'

type NSEQuote = {
  symbol: string
  companyName: string | null
  lastPrice: number | null
  change: number | null
  percentChange: number | null
  open: number | null
  high: number | null
  low: number | null
  previousClose: number | null
  vwap: number | null
  volume: number | null
  value: number | null
  fetchedAt: string
}

const numericFields = ['lastPrice', 'change', 'percentChange', 'open', 'high', 'low', 'previousClose', 'vwap', 'volume', 'value'] as const

function isNSEQuote(value: unknown): value is NSEQuote {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const record = value as Record<string, unknown>
  return typeof record.symbol === 'string' &&
    (record.companyName === null || typeof record.companyName === 'string') &&
    typeof record.fetchedAt === 'string' && Number.isFinite(Date.parse(record.fetchedAt)) &&
    numericFields.every(field => record[field] === null || (typeof record[field] === 'number' && Number.isFinite(record[field] as number)))
}

async function fetchNSEQuote(url: string): Promise<NSEQuote> {
  const response = await fetch(url, { cache: 'no-store' })
  const payload: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const record = typeof payload === 'object' && payload !== null ? payload as Record<string, unknown> : null
    throw new Error(typeof record?.error === 'string' ? record.error : 'The NSE quote is temporarily unavailable.')
  }
  if (!isNSEQuote(payload)) throw new Error('The NSE service returned an invalid quote.')
  return payload
}

function formatNumber(value: number | null, digits = 2) {
  if (value === null || !Number.isFinite(value)) return '—'
  return value.toLocaleString('en-IN', { maximumFractionDigits: digits, minimumFractionDigits: digits })
}

function QuoteMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1 border-t border-border pt-2.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-mono text-sm font-medium text-foreground">{value}</dd>
    </div>
  )
}

export function NSEQuoteLookup({ onAnalyze }: { onAnalyze: (symbol: string) => void }) {
  const [draftSymbol, setDraftSymbol] = useState('')
  const [symbol, setSymbol] = useState('')
  const [validationError, setValidationError] = useState<string | null>(null)
  const quoteKey = symbol ? `/api/nse/quote?symbol=${encodeURIComponent(symbol)}` : null
  const { data, error, isLoading, isValidating, mutate } = useSWR<NSEQuote>(quoteKey, fetchNSEQuote, {
    refreshInterval: 30_000,
    revalidateOnFocus: true,
  })

  function submitSymbol(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const normalized = draftSymbol.trim().toUpperCase()
    if (!/^[A-Z0-9][A-Z0-9&.-]{0,24}$/.test(normalized)) {
      setValidationError('Enter a valid NSE equity symbol.')
      return
    }
    setValidationError(null)
    if (normalized === symbol) void mutate()
    else setSymbol(normalized)
  }

  return (
    <section aria-labelledby="quote-lookup-title" className="flex flex-col gap-3 rounded-lg border border-border bg-background p-3 sm:p-4">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Search className="size-4 text-primary" aria-hidden="true" />
            <h3 id="quote-lookup-title" className="text-sm font-semibold text-foreground">Live symbol lookup</h3>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Look up any NSE-listed equity outside the current top-ranked lists using Jugaad Data.</p>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"><Activity className="size-3.5 text-primary" aria-hidden="true" /> Refreshes every 30 sec</span>
      </div>

      <form onSubmit={submitSymbol} className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <label htmlFor="nse-symbol-lookup" className="flex flex-1 flex-col gap-1 text-xs font-medium text-muted-foreground">
          NSE symbol
          <input
            id="nse-symbol-lookup"
            value={draftSymbol}
            onChange={event => setDraftSymbol(event.target.value)}
            maxLength={25}
            autoComplete="off"
            placeholder="e.g. RELIANCE"
            aria-describedby={validationError ? 'nse-symbol-error' : 'nse-symbol-hint'}
            className="h-9 rounded-md border border-input bg-card px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </label>
        <Button type="submit" size="sm" disabled={!draftSymbol.trim() || isLoading || isValidating}>
          <Search data-icon="inline-start" aria-hidden="true" />
          {isLoading || isValidating ? 'Loading quote…' : 'Get live quote'}
        </Button>
      </form>
      {validationError ? <p id="nse-symbol-error" role="alert" className="text-xs text-destructive">{validationError}</p> : <p id="nse-symbol-hint" className="text-xs text-muted-foreground">Quote results are informational and may be delayed by the exchange.</p>}
      {error && <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">{error.message}</p>}
      {isLoading && <p role="status" className="text-sm text-muted-foreground">Fetching the latest exchange quote…</p>}

      {data && (
        <section aria-label={`Live NSE quote for ${data.symbol}`} className="flex flex-col gap-3 rounded-md border border-border bg-card p-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="font-semibold text-foreground">{data.companyName || data.symbol}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">{data.symbol} · quote fetched {new Date(data.fetchedAt).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' })} IST</p>
            </div>
            <div className="flex items-center gap-2">
              <span className={`font-mono text-sm font-semibold ${data.percentChange !== null && data.percentChange < 0 ? 'text-destructive' : 'text-primary'}`}>
                {data.percentChange === null ? '—' : `${data.percentChange > 0 ? '+' : ''}${formatNumber(data.percentChange)}%`}
              </span>
              <Button type="button" variant="outline" size="sm" onClick={() => void mutate()} disabled={isValidating} aria-label={`Refresh ${data.symbol} quote`}>
                <RefreshCw className={isValidating ? 'animate-spin' : ''} aria-hidden="true" />
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => onAnalyze(data.symbol)}>Research</Button>
            </div>
          </div>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4 xl:grid-cols-7">
            <QuoteMetric label="Last price" value={data.lastPrice === null ? '—' : `₹${formatNumber(data.lastPrice)}`} />
            <QuoteMetric label="Day change" value={data.change === null ? '—' : `₹${formatNumber(data.change)}`} />
            <QuoteMetric label="Open" value={data.open === null ? '—' : `₹${formatNumber(data.open)}`} />
            <QuoteMetric label="Day high" value={data.high === null ? '—' : `₹${formatNumber(data.high)}`} />
            <QuoteMetric label="Day low" value={data.low === null ? '—' : `₹${formatNumber(data.low)}`} />
            <QuoteMetric label="Volume" value={formatNumber(data.volume, 0)} />
            <QuoteMetric label="Turnover" value={data.value === null ? '—' : `₹${formatNumber(data.value, 0)}`} />
          </dl>
        </section>
      )}
    </section>
  )
}
