'use client'

import { useEffect, useRef, useState } from 'react'
import useSWR from 'swr'
import { LoaderCircle, RefreshCw, WifiOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'

type TickerEntry = {
  symbol: string
  price: number
  changePercent: number
}

type ApiResponse = {
  ok: boolean
  data: TickerEntry[]
  source: 'binance' | 'cache' | 'error'
  updatedAt: number
}

const fetcher = (url: string): Promise<ApiResponse> => fetch(url).then(res => res.json())

function formatPrice(price: number) {
  const decimals = price < 1 ? 4 : price < 100 ? 2 : 2
  return price.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
}

function LiveMarketPrice({ price }: { price: number }) {
  const previousPrice = useRef(price)
  const [movement, setMovement] = useState<'up' | 'down' | null>(null)

  useEffect(() => {
    if (price === previousPrice.current) return

    setMovement(price > previousPrice.current ? 'up' : 'down')
    previousPrice.current = price
    const timeout = window.setTimeout(() => setMovement(null), 850)
    return () => window.clearTimeout(timeout)
  }, [price])

  return <span data-price-movement={movement ?? undefined}>${formatPrice(price)}</span>
}

/** Live market ticker fed by Binance's public 24hr ticker API, polled every 5s. */
export function MarketTicker({ variant }: { variant: 'desktop' | 'mobile' | 'overview' }) {
  const { data, error, isLoading, isValidating, mutate } = useSWR<ApiResponse>('/api/market-ticker', fetcher, {
    refreshInterval: 5000,
    revalidateOnFocus: false,
    dedupingInterval: 4000,
  })

  const entries = data?.data ?? []
  const advancingCount = entries.filter(entry => entry.changePercent > 0).length
  const decliningCount = entries.filter(entry => entry.changePercent < 0).length
  const unchangedCount = entries.length - advancingCount - decliningCount
  const averageChange = entries.length
    ? entries.reduce((total, entry) => total + entry.changePercent, 0) / entries.length
    : 0
  const isStale = data?.source === 'cache' || !!error
  const isDown = (Boolean(error) && entries.length === 0) || (data != null && !data.ok && entries.length === 0)
  const updatedAt = data?.updatedAt ? new Date(data.updatedAt) : null
  const updatedAtLabel = updatedAt?.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })

  if (variant === 'overview' && isDown) {
    return (
      <section aria-labelledby="market-pulse-title" className="trader-terminal-panel overflow-hidden rounded-2xl border border-border bg-card shadow-lg shadow-black/10">
        <div className="flex flex-col gap-3 border-b border-border bg-card/70 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">Market snapshot</p>
            <h2 id="market-pulse-title" className="mt-1 text-lg font-semibold tracking-tight text-foreground">Live market pulse</h2>
          </div>
          <span className="inline-flex items-center gap-2 self-start rounded-full border border-border bg-background/70 px-2.5 py-1 text-xs font-medium text-muted-foreground sm:self-auto">
            <WifiOff aria-hidden="true" className="size-3" />Feed unavailable
          </span>
        </div>
        <div className="flex flex-col gap-4 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5 sm:py-5">
          <div role="status" className="flex min-w-0 items-start gap-3">
            <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full border border-border bg-background/70 text-muted-foreground">
              <WifiOff className="size-4" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-foreground">Market quotes are temporarily unavailable</p>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">The rest of your dashboard is still available.</p>
            </div>
          </div>
          <Button type="button" variant="outline" size="sm" className="w-full shrink-0 sm:w-auto" onClick={() => void mutate()} disabled={isValidating}>
            {isValidating
              ? <LoaderCircle data-icon="inline-start" aria-hidden="true" className="motion-safe:animate-spin" />
              : <RefreshCw data-icon="inline-start" aria-hidden="true" />}
            {isValidating ? 'Retrying…' : 'Retry quotes'}
          </Button>
        </div>
      </section>
    )
  }

  if (variant === 'overview' && (isLoading || entries.length === 0)) {
    return (
      <section aria-labelledby="market-pulse-title" aria-busy="true" className="trader-terminal-panel overflow-hidden rounded-2xl border border-border bg-card shadow-lg shadow-black/10">
        <div className="flex flex-col gap-3 border-b border-border bg-card/70 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">Market snapshot</p>
            <h2 id="market-pulse-title" className="mt-1 text-lg font-semibold tracking-tight text-foreground">Live market pulse</h2>
          </div>
          <span className="inline-flex items-center gap-2 self-start rounded-full border border-border bg-background/70 px-2.5 py-1 text-xs font-medium text-muted-foreground sm:self-auto">
            <LoaderCircle aria-hidden="true" className="size-3 motion-safe:animate-spin" />Connecting
          </span>
        </div>
        <div aria-hidden="true" className="grid grid-cols-2 gap-px bg-border sm:grid-cols-3 xl:grid-cols-5">
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="min-w-0 bg-card px-4 py-4 sm:px-5 sm:py-5">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="mt-3 h-5 w-28" />
              <Skeleton className="mt-2 h-3 w-16" />
            </div>
          ))}
          <div className="col-span-2 min-w-0 bg-card px-4 py-4 sm:col-span-1 sm:px-5 sm:py-5">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="mt-3 h-5 w-20" />
            <Skeleton className="mt-2 h-3 w-32" />
            <Skeleton className="mt-4 h-2 w-full rounded-full" />
          </div>
        </div>
        <p role="status" className="sr-only">Connecting to live USDT spot prices.</p>
      </section>
    )
  }

  if (isDown) {
    return (
      <div className={variant === 'desktop' ? 'hidden lg:flex items-center gap-2 text-muted-foreground text-xs mx-6' : 'flex items-center gap-2 text-muted-foreground text-[10px] px-3 py-1.5'}>
        <WifiOff className="w-3 h-3" />
        <span>Live prices unavailable</span>
      </div>
    )
  }

  if (isLoading || entries.length === 0) {
    const skeletonCount = variant === 'desktop' ? 4 : 8
    return (
      <div
        role="status"
        aria-busy="true"
        className={variant === 'desktop' ? 'hidden lg:flex items-center gap-4 flex-1 mx-6 justify-center' : 'flex min-w-max items-center gap-3 px-3 py-1.5'}
      >
        <span className="sr-only">Loading live market prices.</span>
        {Array.from({ length: skeletonCount }, (_, index) => (
          <div key={index} aria-hidden="true" className="flex shrink-0 items-center gap-1.5 rounded-md border border-border/70 bg-card/70 px-2 py-1">
            <Skeleton className="h-3 w-8 rounded-sm" />
            <Skeleton className="h-3 w-14 rounded-sm" />
            <Skeleton className="h-3 w-10 rounded-sm" />
          </div>
        ))}
      </div>
    )
  }

  if (variant === 'overview') {
    return (
      <section aria-labelledby="market-pulse-title" className="trader-terminal-panel overflow-hidden rounded-2xl border border-border bg-card shadow-lg shadow-black/10">
        <div className="flex flex-col gap-3 border-b border-border bg-card/70 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">Market snapshot</p>
            <h2 id="market-pulse-title" className="mt-1 text-lg font-semibold tracking-tight text-foreground">Live market pulse</h2>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-2 rounded-full border border-border bg-background/70 px-2.5 py-1 font-medium text-foreground">
              <span aria-hidden="true" className={`size-1.5 rounded-full ${isStale ? 'bg-muted-foreground' : 'market-live-indicator bg-trading-positive'}`} />
              {isStale ? 'Cached quotes' : 'Live quotes'}
            </span>
            <span className="rounded-full border border-border bg-background/70 px-2.5 py-1">USDT spot · 24h change</span>
            {updatedAtLabel && <time className="rounded-full border border-border bg-background/70 px-2.5 py-1" dateTime={updatedAt?.toISOString()}>Updated {updatedAtLabel}</time>}
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-px bg-border sm:grid-cols-3 xl:grid-cols-5">
          {entries.slice(0, 4).map((entry) => (
            <div key={entry.symbol} className="min-w-0 bg-card px-4 py-4 sm:px-5 sm:py-5">
              <dt className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">{entry.symbol}/USDT</dt>
              <dd className="mt-2 truncate font-mono text-lg font-semibold tabular-nums text-foreground sm:text-xl"><LiveMarketPrice price={entry.price} /></dd>
              <dd className={`mt-1.5 font-mono text-xs font-semibold tabular-nums ${entry.changePercent >= 0 ? 'text-trading-positive' : 'text-trading-negative'}`}>
                {entry.changePercent >= 0 ? '+' : ''}{entry.changePercent.toFixed(2)}% <span className="font-sans font-normal text-muted-foreground">24h</span>
              </dd>
            </div>
          ))}
          <div className="col-span-2 min-w-0 bg-card px-4 py-4 sm:col-span-1 sm:px-5 sm:py-5">
            <dt className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">Basket breadth</dt>
            <dd className={`mt-2 font-mono text-lg font-semibold tabular-nums sm:text-xl ${averageChange >= 0 ? 'text-trading-positive' : 'text-trading-negative'}`}>
              {averageChange >= 0 ? '+' : ''}{averageChange.toFixed(2)}%
            </dd>
            <dd className="mt-1 text-xs text-muted-foreground">Equal-weight 24h average</dd>
            <dd className="mt-3">
              <div
                aria-label={`${advancingCount} advancing, ${decliningCount} declining, ${unchangedCount} unchanged across ${entries.length} tracked assets`}
                className="flex h-2 overflow-hidden rounded-full bg-muted"
                role="img"
              >
                <span className="h-full bg-trading-positive transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${entries.length ? (advancingCount / entries.length) * 100 : 0}%` }} />
                <span className="h-full bg-trading-negative transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${entries.length ? (decliningCount / entries.length) * 100 : 0}%` }} />
              </div>
              <span className="mt-1.5 block text-[11px] font-medium text-muted-foreground">
                {advancingCount} up · {decliningCount} down · {entries.length} tracked
              </span>
            </dd>
          </div>
        </dl>
      </section>
    )
  }

  if (variant === 'desktop') {
    return (
      <div className="hidden lg:flex items-center gap-4 overflow-hidden flex-1 mx-6 justify-center">
        {entries.slice(0, 4).map(t => (
          <div key={t.symbol} className="flex shrink-0 items-center gap-1.5 rounded-md border border-border/70 bg-card/70 px-2 py-1">
            <span className="text-xs font-semibold text-muted-foreground">{t.symbol}</span>
            <span className="font-mono text-xs font-medium tabular-nums text-foreground">${formatPrice(t.price)}</span>
            <span className={`font-mono text-[10px] font-bold tabular-nums ${t.changePercent >= 0 ? 'text-trading-positive' : 'text-trading-negative'}`}>
              {t.changePercent >= 0 ? '+' : ''}{t.changePercent.toFixed(2)}%
            </span>
          </div>
        ))}
        {isStale && <span className="text-muted-foreground text-[10px] shrink-0">(cached)</span>}
      </div>
    )
  }

  return (
    <div className="flex items-center gap-4 min-w-max px-3 py-1.5">
      {entries.map(t => (
        <div key={t.symbol} className="flex shrink-0 items-center gap-1.5 rounded-md border border-border/70 bg-card/70 px-2 py-1">
          <span className="text-[10px] font-semibold text-muted-foreground">{t.symbol}</span>
          <span className="font-mono text-[10px] tabular-nums text-foreground">${formatPrice(t.price)}</span>
          <span className={`font-mono text-[9px] font-bold tabular-nums ${t.changePercent >= 0 ? 'text-trading-positive' : 'text-trading-negative'}`}>
            {t.changePercent >= 0 ? '+' : ''}{t.changePercent.toFixed(2)}%
          </span>
        </div>
      ))}
      {isStale && <span className="text-muted-foreground text-[9px] shrink-0">(cached)</span>}
    </div>
  )
}
