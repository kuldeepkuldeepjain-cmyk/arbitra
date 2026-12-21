'use client'

import Link from 'next/link'
import { ArrowRight, ArrowUpRight, CircleDashed, GitCompareArrows, ShieldCheck } from 'lucide-react'

const workflowSteps = [
  { number: '01', title: 'Choose a market', detail: 'Select a supported pair' },
  { number: '02', title: 'Compare venues', detail: 'Review available quotes' },
  { number: '03', title: 'Check the costs', detail: 'Account for fees and risk' },
]

export function Hero() {
  return (
    <section aria-labelledby="hero-title" className="landing-hero px-4 pb-12 pt-24 sm:px-6 sm:pb-16 sm:pt-28 lg:pt-32">
      <div className="mx-auto grid w-full max-w-7xl items-center gap-10 lg:grid-cols-[minmax(0,0.95fr)_minmax(28rem,1.05fr)] lg:gap-16">
        <div className="flex flex-col items-start">
          <p className="mb-6 inline-flex items-center gap-2 font-mono text-xs font-medium uppercase tracking-[0.14em] text-brand-strong">
            <span className="size-2 rounded-full bg-brand-primary" aria-hidden="true" />
            Crypto arbitrage workspace
          </p>
          <h1 id="hero-title" className="max-w-2xl text-balance text-4xl font-semibold leading-[1.08] tracking-[-0.045em] text-foreground sm:text-5xl lg:text-6xl">
            Find the spread.
            <span className="block text-brand-strong">Understand the trade.</span>
          </h1>
          <p className="mt-6 max-w-xl text-pretty text-base leading-relaxed text-muted-foreground sm:text-lg">
            Compare opportunities across connected exchanges, see the costs that matter, and keep execution under your control.
          </p>
          <div className="mt-8 flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:items-center">
            <Link href="/sign-up" className="group inline-flex min-h-12 items-center justify-center gap-2 rounded-md bg-brand-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-brand-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
              Create your workspace
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </Link>
            <a href="#how-it-works" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-md border border-border bg-card px-5 text-sm font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
              How it works
              <ArrowUpRight className="size-4" aria-hidden="true" />
            </a>
          </div>
          <p className="mt-5 flex items-center gap-2 text-xs leading-relaxed text-muted-foreground">
            <ShieldCheck className="size-4 shrink-0 text-brand-strong" aria-hidden="true" />
            No simulated quotes. Review every trade before execution.
          </p>
        </div>

        <div className="landing-hero-panel overflow-hidden rounded-xl border border-hero-line bg-hero-background text-hero-foreground shadow-xl">
          <div className="flex items-center justify-between gap-4 border-b border-hero-line px-4 py-3 sm:px-5">
            <div className="flex min-w-0 items-center gap-2.5">
              <GitCompareArrows className="size-4 shrink-0 text-hero-accent" aria-hidden="true" />
              <h2 className="truncate font-mono text-xs font-medium uppercase tracking-[0.12em] text-hero-foreground sm:text-sm">Opportunity review</h2>
            </div>
            <span className="shrink-0 rounded border border-hero-line px-2 py-1 font-mono text-[10px] uppercase tracking-wide text-hero-muted">Preview</span>
          </div>

          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 border-b border-hero-line px-4 py-5 sm:gap-3 sm:px-5 sm:py-6">
            <div className="min-w-0 rounded-lg border border-hero-line bg-hero-surface p-3 sm:p-4">
              <p className="font-mono text-[10px] uppercase tracking-wide text-hero-muted">Exchange A</p>
              <p className="mt-2 truncate text-sm font-semibold text-hero-foreground">Awaiting connection</p>
            </div>
            <ArrowRight className="size-4 text-hero-muted" aria-hidden="true" />
            <div className="min-w-0 rounded-lg border border-hero-line bg-hero-surface p-3 sm:p-4">
              <p className="font-mono text-[10px] uppercase tracking-wide text-hero-muted">Exchange B</p>
              <p className="mt-2 truncate text-sm font-semibold text-hero-foreground">Awaiting connection</p>
            </div>
          </div>

          <div className="px-4 py-5 sm:px-5 sm:py-6">
            <div className="flex items-start gap-3 rounded-lg border border-hero-line bg-hero-surface p-4" role="status">
              <CircleDashed className="mt-0.5 size-4 shrink-0 text-hero-accent" aria-hidden="true" />
              <div>
                <p className="text-sm font-medium text-hero-foreground">Connect an exchange to begin</p>
                <p className="mt-1 text-xs leading-relaxed text-hero-muted">Live quotes and spread calculations appear here only when verified account data is available.</p>
              </div>
            </div>

            <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-hero-muted">A clear path from scan to decision</p>
              <Link href="/sign-up" className="inline-flex min-h-10 items-center justify-center gap-2 rounded-md border border-hero-line px-3 text-xs font-medium text-hero-foreground transition-colors hover:border-hero-accent hover:text-hero-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hero-accent">
                Set up connections <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>

          <ol className="grid grid-cols-1 border-t border-hero-line sm:grid-cols-3">
            {workflowSteps.map((step, index) => (
              <li key={step.number} className={`flex items-start gap-3 px-4 py-3 sm:flex-col sm:gap-2 sm:px-5 sm:py-4 ${index > 0 ? 'border-t border-hero-line sm:border-l sm:border-t-0' : ''}`}>
                <span className="font-mono text-[10px] text-hero-accent">{step.number}</span>
                <div>
                  <p className="text-xs font-medium text-hero-foreground">{step.title}</p>
                  <p className="mt-1 text-[11px] leading-relaxed text-hero-muted">{step.detail}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  )
}
