'use client'

import { Activity } from 'lucide-react'
import { NSELiveScreeningPanel } from '@/components/nse-live-screening-panel'

export function StockScreener() {
  return (
    <div className="flex flex-col gap-5 sm:gap-6">
      <header className="rounded-2xl border border-border bg-card p-5 sm:p-7">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-primary">
              <Activity className="size-3.5" aria-hidden="true" /> Live NSE market data
            </div>
            <h1 className="text-balance text-2xl font-bold tracking-tight text-foreground sm:text-3xl">Stock Screener</h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
              Screen live NSE market leaders, compare price and activity, then open a technical and fundamental research brief grounded in Upstox data.
            </p>
          </div>
          <span className="inline-flex w-fit items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-xs font-medium text-muted-foreground">
            <span className="size-2 rounded-full bg-primary" aria-hidden="true" /> Auto-refresh · 30 sec
          </span>
        </div>
      </header>

      <NSELiveScreeningPanel />
    </div>
  )
}
