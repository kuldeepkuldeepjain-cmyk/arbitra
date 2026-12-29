'use client'

import { motion } from 'framer-motion'
import { ArrowDownRight, CircleDashed, GitCompareArrows, ShieldCheck } from 'lucide-react'

const fields = [
  { name: 'Buy-side quote', detail: 'Best available ask', value: '—' },
  { name: 'Sell-side quote', detail: 'Best available bid', value: '—' },
  { name: 'Trading and transfer costs', detail: 'Fees vary by account and network', value: '—' },
  { name: 'Estimated net spread', detail: 'Only meaningful with current inputs', value: '—' },
]

export function LiveMarket() {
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
            Workspace preview · no live feed
          </div>
          <h2 id="market-preview-title" className="text-balance text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            A comparison is only as good as its inputs.
          </h2>
          <p className="mt-4 max-w-xl text-base leading-relaxed text-muted-foreground">
            See the parts of an opportunity together: quotes, fees, transfer costs, and the resulting estimate. This preview intentionally shows no fabricated prices or performance figures.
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
                <p className="text-sm font-semibold text-foreground">Opportunity workup</p>
                <p className="font-mono text-[11px] text-muted-foreground">BTC / USDT · comparison state</p>
              </div>
            </div>
            <span className="inline-flex items-center gap-2 rounded-full border border-border px-3 py-1.5 text-xs text-muted-foreground">
              <span className="size-1.5 rounded-full bg-muted-foreground/60" aria-hidden="true" />
              Awaiting exchange data
            </span>
          </div>

          <div className="grid gap-0 lg:grid-cols-[1.2fr_0.8fr]">
            <div className="p-5 sm:p-6">
              <div className="mb-3 hidden grid-cols-[1.1fr_0.9fr_0.9fr] gap-4 px-3 font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground sm:grid">
                <span>Comparison input</span>
                <span>Current value</span>
                <span>Source status</span>
              </div>
              <div className="overflow-hidden rounded-xl border border-border">
                {fields.map((field, index) => (
                  <div key={field.name} className={`grid gap-2 px-3 py-3.5 sm:grid-cols-[1.1fr_0.9fr_0.9fr] sm:items-center sm:gap-4 sm:px-4 ${index < fields.length - 1 ? 'border-b border-border' : 'bg-muted/50'}`}>
                    <div>
                      <p className="text-sm font-medium text-foreground">{field.name}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground sm:hidden">{field.detail}</p>
                    </div>
                    <span className="font-mono text-sm text-muted-foreground">{field.value}</span>
                    <span className="hidden text-xs text-muted-foreground sm:block">{field.detail}</span>
                  </div>
                ))}
              </div>
            </div>

            <aside className="border-t border-border bg-muted/30 p-5 sm:p-6 lg:border-l lg:border-t-0" aria-label="Data requirements">
              <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <ShieldCheck className="size-4 text-brand-strong" aria-hidden="true" />
                Before you act
              </div>
              <ul className="mt-4 flex flex-col gap-3 text-sm leading-relaxed text-muted-foreground">
                <li className="flex gap-2.5"><ArrowDownRight className="mt-0.5 size-4 shrink-0 text-brand-strong" aria-hidden="true" /><span>Confirm quote freshness and available liquidity.</span></li>
                <li className="flex gap-2.5"><ArrowDownRight className="mt-0.5 size-4 shrink-0 text-brand-strong" aria-hidden="true" /><span>Check fees, network availability, and transfer timing.</span></li>
                <li className="flex gap-2.5"><ArrowDownRight className="mt-0.5 size-4 shrink-0 text-brand-strong" aria-hidden="true" /><span>Recheck the market and order details before execution.</span></li>
              </ul>
              <p className="mt-5 border-t border-border pt-4 text-xs leading-relaxed text-muted-foreground">
                Market conditions can change between a quote and an order. An estimated spread is not guaranteed profit.
              </p>
            </aside>
          </div>
        </motion.div>
      </div>
    </section>
  )
}
