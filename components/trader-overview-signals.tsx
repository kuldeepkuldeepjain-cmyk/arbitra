'use client'

import { ArrowRight, ArrowUpRight, Search, TrendingUp } from 'lucide-react'
import { Button } from '@/components/ui/button'

type OverviewOpportunity = {
  id: string
  symbol: string
  buyExchange: string
  sellExchange: string
  netProfit: number
  risk: 'Low' | 'Medium' | 'High'
}

type TraderOverviewSignalsProps = {
  opportunities: OverviewOpportunity[]
  hasScanned: boolean
  isLoading: boolean
  lastUpdated: Date | null
  onScan: () => void
  onOpenMarkets: () => void
}

export function TraderOverviewSignals({
  opportunities,
  hasScanned,
  isLoading,
  lastUpdated,
  onScan,
  onOpenMarkets,
}: TraderOverviewSignalsProps) {
  const topSignals = [...opportunities]
    .sort((first, second) => second.netProfit - first.netProfit)
    .slice(0, 3)

  return (
    <section aria-labelledby="overview-signals-title" className="trader-terminal-panel trader-overview-enter overflow-hidden rounded-xl border border-border bg-card shadow-lg shadow-black/10" style={{ animationDelay: '160ms' }}>
      <div className="flex flex-col gap-3 border-b border-border bg-secondary/30 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-secondary text-primary">
            <TrendingUp aria-hidden="true" className="size-4" />
          </span>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">Market snapshot</p>
            <h2 id="overview-signals-title" className="mt-1 text-base font-semibold text-foreground">Top opportunities</h2>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {hasScanned && lastUpdated && (
            <span className="inline-flex items-center gap-2 rounded-full border border-border bg-background/70 px-2.5 py-1 text-xs text-muted-foreground">
              <span className="size-1.5 rounded-full bg-trading-positive" />Updated {lastUpdated.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
            </span>
          )}
          <Button type="button" variant="ghost" size="sm" onClick={onOpenMarkets} className="shrink-0">
            All markets <ArrowUpRight data-icon="inline-end" />
          </Button>
        </div>
      </div>

      {!hasScanned && !isLoading && (
        <div className="flex flex-col gap-4 px-4 py-6 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="max-w-xl">
            <p className="text-sm font-medium text-foreground">No scan has been run yet</p>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
              Start a manual scan to compare current exchange spreads. Estimates are indicative and can change before execution.
            </p>
          </div>
          <Button type="button" onClick={onScan} className="min-h-10 shrink-0">
            <Search data-icon="inline-start" />Scan markets
          </Button>
        </div>
      )}

      {isLoading && (
        <div role="status" className="flex items-center gap-3 px-4 py-7 text-sm text-muted-foreground sm:px-6">
          <span className="size-4 animate-spin rounded-full border-2 border-primary/25 border-t-primary" />
          Loading the latest scan…
        </div>
      )}

      {hasScanned && !isLoading && topSignals.length === 0 && (
        <div className="flex flex-col gap-3 px-4 py-6 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div>
            <p className="text-sm font-medium text-foreground">No matching opportunities in this scan</p>
            <p className="mt-1 text-sm text-muted-foreground">Market conditions change quickly. Refresh to check again.</p>
          </div>
          <Button type="button" variant="outline" onClick={onScan} className="min-h-10 shrink-0">
            <Search data-icon="inline-start" />Run another scan
          </Button>
        </div>
      )}

      {topSignals.length > 0 && !isLoading && (
        <>
          <div className="divide-y divide-border">
            {topSignals.map((signal, index) => (
              <button
                key={signal.id}
                type="button"
                onClick={onOpenMarkets}
                style={{ animationDelay: `${index * 70}ms` }}
                className="trader-signal-row-enter group flex w-full flex-col gap-3 px-4 py-4 text-left transition-[background-color,transform,box-shadow] hover:-translate-y-px hover:bg-secondary/50 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:flex-row sm:items-center sm:px-6"
                aria-label={`Review ${signal.symbol} opportunity, estimated net profit ${signal.netProfit.toFixed(2)} percent`}
              >
                <span className="flex min-w-0 flex-1 items-center gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-background font-mono text-xs font-bold text-foreground">
                    {signal.symbol.replace(/USDT$/, '').slice(0, 4)}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-foreground">{signal.symbol}</span>
                    <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                      {signal.buyExchange} <ArrowRight aria-hidden="true" className="mx-1 inline size-3" /> {signal.sellExchange}
                    </span>
                  </span>
                </span>
                <span className="flex items-center justify-between gap-4 sm:justify-end">
                  <span className="text-left sm:text-right">
                    <span className="block font-mono text-sm font-semibold text-primary">+{signal.netProfit.toFixed(2)}%</span>
                    <span className="mt-1 inline-flex items-center gap-1.5 rounded-full border border-border bg-background/70 px-2 py-0.5 text-[10px] text-muted-foreground">
                      <span className={`size-1.5 rounded-full ${signal.risk === 'Low' ? 'bg-trading-positive' : signal.risk === 'Medium' ? 'bg-trading-warning' : 'bg-trading-negative'}`} />
                      Est. net · {signal.risk.toLowerCase()} risk
                    </span>
                  </span>
                  <ArrowUpRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground transition group-hover:text-primary" />
                </span>
              </button>
            ))}
          </div>
          <p className="border-t border-border px-4 py-3 text-xs leading-relaxed text-muted-foreground sm:px-6">
            Estimates exclude execution uncertainty. Review liquidity, fees, and live prices before any manual order.
          </p>
        </>
      )}
    </section>
  )
}
