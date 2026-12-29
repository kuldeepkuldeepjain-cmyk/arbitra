'use client'

import { useState } from 'react'
import useSWR from 'swr'
import { motion } from 'framer-motion'
import { ArrowDownRight, CircleDashed, GitCompareArrows, ShieldCheck } from 'lucide-react'

type MarketQuote = {
  symbol: string
  price: number
  bidPrice: number
  askPrice: number
  changePercent: number
}

type MarketResponse = {
  ok: boolean
  data: MarketQuote[]
  source: 'binance' | 'cache' | 'error'
  updatedAt: number
}

const fetcher = async (url: string): Promise<MarketResponse> => {
  const response = await fetch(url)
  const result = await response.json() as MarketResponse
  if (!response.ok || !result.ok) throw new Error('Market quotes are unavailable')
  return result
}

function formatPrice(price: number) {
  return price.toLocaleString('en-US', {
    minimumFractionDigits: price < 1 ? 4 : 2,
    maximumFractionDigits: price < 1 ? 6 : 2,
  })
}

export function LiveMarket() {
  const [selectedSymbol, setSelectedSymbol] = useState('BTC')
  const { data, error, isLoading } = useSWR<MarketResponse>('/api/market-ticker', fetcher, {
    refreshInterval: 10_000,
    revalidateOnFocus: true,
    dedupingInterval: 8_000,
  })

  const entries = data?.data ?? []
  const quote = entries.find(entry => entry.symbol === selectedSymbol) ?? entries[0]
  const isStale = data?.source === 'cache' || Boolean(error && quote)
  const isUnavailable = !quote && !isLoading
  const quoteSpread = quote ? quote.askPrice - quote.bidPrice : null
  const spreadBps = quote && quoteSpread !== null
    ? quoteSpread / ((quote.askPrice + quote.bidPrice) / 2) * 10_000
    : null
  const updatedLabel = data?.updatedAt
    ? new Date(data.updatedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' })
    : null

  const fields = [
    { name: 'Best ask', detail: 'Current Binance spot buy reference', value: quote ? `$${formatPrice(quote.askPrice)}` : '—' },
    { name: 'Best bid', detail: 'Current Binance spot sell reference', value: quote ? `$${formatPrice(quote.bidPrice)}` : '—' },
    { name: 'Bid / ask spread', detail: 'Quote difference only · not arbitrage profit', value: quote && spreadBps !== null ? `$${formatPrice(quoteSpread!)} · ${spreadBps.toFixed(2)} bps` : '—' },
    { name: '24-hour change', detail: 'Binance spot market movement', value: quote ? `${quote.changePercent >= 0 ? '+' : ''}${quote.changePercent.toFixed(2)}%` : '—' },
  ]

  return (
    <section id="markets" aria-labelledby="market-preview-title" className="relative scroll-mt-20 px-4 py-20 sm:px-6 sm:py-28">
      <div className="mx-auto max-w-7xl">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="mb-10 max-w-2xl"
        >
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
            <CircleDashed className="size-3.5" aria-hidden="true" />
            {isLoading && !quote ? 'Connecting to Binance spot' : isUnavailable ? 'Live quotes unavailable' : isStale ? 'Last received quote · refresh delayed' : 'Live Binance spot quotes'}
          </div>
          <h2 id="market-preview-title" className="text-balance text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            A comparison is only as good as its inputs.
          </h2>
          <p className="mt-4 max-w-xl text-base leading-relaxed text-muted-foreground">
            Current best bid and ask quotes from Binance spot, refreshed every 10 seconds. Account-specific fees, transfer costs, and cross-exchange prices are not included.
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.55, delay: 0.08 }}
          className="overflow-hidden rounded-2xl border border-border bg-card shadow-xl"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border px-5 py-4 sm:px-6">
            <div className="flex items-center gap-3">
              <div className="flex size-9 items-center justify-center rounded-lg border border-brand-primary/20 bg-brand-primary/10 text-brand-strong">
                <GitCompareArrows className="size-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-sm font-semibold text-foreground">Live spot reference</p>
                <p className="font-mono text-[11px] text-muted-foreground">{quote?.symbol ?? selectedSymbol} / USDT · Binance</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <label htmlFor="market-symbol" className="sr-only">Select market symbol</label>
              <select
                id="market-symbol"
                value={selectedSymbol}
                onChange={event => setSelectedSymbol(event.target.value)}
                disabled={entries.length === 0}
                className="rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                {entries.map(entry => <option key={entry.symbol} value={entry.symbol}>{entry.symbol} / USDT</option>)}
                {entries.length === 0 && <option value={selectedSymbol}>{selectedSymbol} / USDT</option>}
              </select>
              <span className="inline-flex items-center gap-2 rounded-full border border-border px-3 py-1.5 text-xs text-muted-foreground" aria-live="polite">
                <span className={`size-1.5 rounded-full ${isUnavailable ? 'bg-destructive' : isStale ? 'bg-muted-foreground' : 'bg-brand-primary'}`} aria-hidden="true" />
                {isUnavailable ? 'Unavailable' : isLoading && !quote ? 'Loading' : isStale ? 'Stale' : 'Live'}
              </span>
            </div>
          </div>

          <div className="grid gap-0 lg:grid-cols-[1.2fr_0.8fr]">
            <div className="p-5 sm:p-6">
              <div className="mb-3 hidden grid-cols-[1.1fr_0.9fr_0.9fr] gap-4 px-3 font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground sm:grid">
                <span>Market input</span>
                <span>Current value</span>
                <span>Quote details</span>
              </div>
              <div className="overflow-hidden rounded-xl border border-border">
                {fields.map((field, index) => (
                  <div key={field.name} className={`grid gap-2 px-3 py-3.5 sm:grid-cols-[1.1fr_0.9fr_0.9fr] sm:items-center sm:gap-4 sm:px-4 ${index < fields.length - 1 ? 'border-b border-border' : 'bg-muted/50'}`}>
                    <div>
                      <p className="text-sm font-medium text-foreground">{field.name}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground sm:hidden">{field.detail}</p>
                    </div>
                    <span className="font-mono text-sm text-foreground">{field.value}</span>
                    <span className="hidden text-xs text-muted-foreground sm:block">{field.detail}</span>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-xs text-muted-foreground" aria-live="polite">
                {updatedLabel ? `${isStale ? 'Last quote received' : 'Quote updated'} at ${updatedLabel}${isStale ? ' · cached data' : ''}` : error ? 'Unable to load current quotes. Please try again shortly.' : 'Waiting for the first market update.'}
              </p>
            </div>

            <aside className="border-t border-border bg-muted/30 p-5 sm:p-6 lg:border-l lg:border-t-0" aria-label="Quote context">
              <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <ShieldCheck className="size-4 text-brand-strong" aria-hidden="true" />
                Quote context
              </div>
              <ul className="mt-4 flex flex-col gap-3 text-sm leading-relaxed text-muted-foreground">
                <li className="flex gap-2.5"><ArrowDownRight className="mt-0.5 size-4 shrink-0 text-brand-strong" aria-hidden="true" /><span>Bid and ask are top-of-book spot references, not guaranteed fills.</span></li>
                <li className="flex gap-2.5"><ArrowDownRight className="mt-0.5 size-4 shrink-0 text-brand-strong" aria-hidden="true" /><span>Fees, liquidity depth, and network transfer costs vary by account.</span></li>
                <li className="flex gap-2.5"><ArrowDownRight className="mt-0.5 size-4 shrink-0 text-brand-strong" aria-hidden="true" /><span>Compare separate exchanges and recheck prices before any order.</span></li>
              </ul>
              <p className="mt-5 border-t border-border pt-4 text-xs leading-relaxed text-muted-foreground">
                The displayed bid/ask spread is within one market only. It is not a net-spread calculation or a promise of profit.
              </p>
            </aside>
          </div>
        </motion.div>
      </div>
    </section>
  )
}
