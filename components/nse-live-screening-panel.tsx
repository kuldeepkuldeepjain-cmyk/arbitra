'use client'

import useSWR from 'swr'
import { Activity, RefreshCw, TrendingDown, TrendingUp } from 'lucide-react'
import { Button } from '@/components/ui/button'

type ScreenedStock = {
  symbol: string
  lastPrice: number | null
  change: number | null
  percentChange: number | null
  volume: number | null
  value: number | null
}

type NSEScreening = {
  gainers: ScreenedStock[]
  losers: ScreenedStock[]
  mostActiveValue: ScreenedStock[]
  mostActiveVolume: ScreenedStock[]
  fetchedAt: string
}

function isScreenedStock(value: unknown): value is ScreenedStock {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const record = value as Record<string, unknown>
  return typeof record.symbol === 'string' && ['lastPrice', 'change', 'percentChange', 'volume', 'value'].every((key) => {
    const field = record[key]
    return field === null || (typeof field === 'number' && Number.isFinite(field))
  })
}

function isNSEScreening(value: unknown): value is NSEScreening {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const record = value as Record<string, unknown>
  return typeof record.fetchedAt === 'string' && ['gainers', 'losers', 'mostActiveValue', 'mostActiveVolume'].every((key) => {
    const entries = record[key]
    return Array.isArray(entries) && entries.every(isScreenedStock)
  })
}

async function fetchNSEScreening(url: string): Promise<NSEScreening> {
  const response = await fetch(url, { cache: 'no-store' })
  const payload: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const record = typeof payload === 'object' && payload !== null ? payload as Record<string, unknown> : null
    throw new Error(typeof record?.error === 'string' ? record.error : 'NSE screening data is temporarily unavailable.')
  }
  if (!isNSEScreening(payload)) throw new Error('The NSE service returned an invalid screening response.')
  return payload
}

function formatNumber(value: number | null, digits = 2) {
  if (value === null || !Number.isFinite(value)) return '—'
  return value.toLocaleString('en-IN', { maximumFractionDigits: digits, minimumFractionDigits: digits })
}

function ScreeningList({ title, items, variant }: { title: string; items: ScreenedStock[]; variant: 'positive' | 'negative' | 'neutral' }) {
  const changeTone = variant === 'positive' ? 'text-primary' : variant === 'negative' ? 'text-destructive' : 'text-foreground'
  const Icon = variant === 'positive' ? TrendingUp : variant === 'negative' ? TrendingDown : Activity

  return (
    <section aria-label={title} className="rounded-lg border border-border bg-background p-4">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
        <Icon className="size-4 text-primary" aria-hidden="true" />{title}
      </h3>
      {items.length ? (
        <ul className="mt-3 flex flex-col gap-2">
          {items.slice(0, 5).map((item) => (
            <li key={item.symbol} className="flex items-center justify-between gap-3 border-t border-border pt-2.5 first:border-0 first:pt-0">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-foreground">{item.symbol}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {item.lastPrice === null ? 'Price unavailable' : `₹${formatNumber(item.lastPrice)}`}
                  {item.volume !== null ? ` · Vol ${formatNumber(item.volume, 0)}` : ''}
                </p>
              </div>
              <p className={`shrink-0 text-right font-mono text-xs ${changeTone}`}>
                {item.percentChange === null ? '—' : `${item.percentChange > 0 ? '+' : ''}${formatNumber(item.percentChange)}%`}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-xs leading-relaxed text-muted-foreground">No live entries are available for this list.</p>
      )}
    </section>
  )
}

export function NSELiveScreeningPanel() {
  const { data, error, isLoading, isValidating, mutate } = useSWR<NSEScreening>(
    '/api/nse/screening',
    fetchNSEScreening,
    { refreshInterval: 60_000, revalidateOnFocus: true },
  )

  const lists = data ? [
    { title: 'Top gainers', items: data.gainers, variant: 'positive' as const },
    { title: 'Top losers', items: data.losers, variant: 'negative' as const },
    { title: 'Most active by value', items: data.mostActiveValue, variant: 'neutral' as const },
    { title: 'Most active by volume', items: data.mostActiveVolume, variant: 'neutral' as const },
  ] : []

  return (
    <section aria-labelledby="nse-screening-title" className="rounded-xl border border-border bg-card">
      <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div>
          <div className="flex items-center gap-2">
            <Activity className="size-4 text-primary" aria-hidden="true" />
            <h2 id="nse-screening-title" className="font-semibold text-foreground">Live NSE market screen</h2>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Exchange-provided gainers, losers, and activity lists via Jugaad Data. These are market rankings, not generated strategy signals.</p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={() => void mutate()} disabled={isValidating}>
          <RefreshCw className={isValidating ? 'animate-spin' : ''} data-icon="inline-start" aria-hidden="true" />
          Refresh screen
        </Button>
      </div>

      <div className="flex flex-col gap-3 p-4 sm:p-5">
        {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">{error.message}</p>}
        {isLoading && !data ? (
          <p role="status" className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">Loading the latest NSE market lists…</p>
        ) : data ? (
          <>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {lists.map((list) => <ScreeningList key={list.title} {...list} />)}
            </div>
            <p className="text-xs text-muted-foreground">Source: NSE via Jugaad Data · fetched {new Date(data.fetchedAt).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' })} IST · refreshes every 60 seconds.</p>
          </>
        ) : !error ? (
          <p role="status" className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">Waiting for the live NSE feed…</p>
        ) : null}
      </div>
    </section>
  )
}
