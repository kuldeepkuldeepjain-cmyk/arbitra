import Link from 'next/link'
import { ArrowDown, ArrowRight, ArrowUpRight, CircleDashed, GitCompareArrows, ShieldCheck } from 'lucide-react'

const costRows = [
  { label: 'Gross price difference', value: '—' },
  { label: 'Trading + transfer costs', value: '—' },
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
            A spread isn&apos;t a trade.
            <span className="block text-brand-strong">Know what survives fees.</span>
          </h1>
          <p className="mt-6 max-w-xl text-pretty text-base leading-relaxed text-muted-foreground sm:text-lg">
            Compare quotes across connected exchanges, account for trading and transfer costs, then review the setup before placing an order.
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

        <div className="overflow-hidden rounded-xl border border-brand-primary/25 bg-hero-background text-hero-foreground shadow-2xl shadow-brand-primary/15">
          <div className="flex items-center justify-between gap-4 border-b border-hero-line px-4 py-3 sm:px-5">
            <div className="flex min-w-0 items-center gap-2.5">
              <GitCompareArrows className="size-4 shrink-0 text-hero-accent" aria-hidden="true" />
              <h2 className="truncate font-mono text-xs font-medium uppercase tracking-[0.12em] text-hero-foreground sm:text-sm">Net spread workup</h2>
            </div>
            <span className="shrink-0 rounded border border-hero-line px-2 py-1 font-mono text-[10px] uppercase tracking-wide text-hero-muted">Waiting for data</span>
          </div>

          <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-stretch gap-2 border-b border-hero-line px-4 py-5 sm:gap-3 sm:px-5 sm:py-6">
            <div className="flex min-h-24 flex-col justify-between rounded-lg border border-hero-line bg-hero-surface p-3 sm:p-4">
              <p className="font-mono text-[10px] uppercase tracking-wide text-hero-muted">Buy venue</p>
              <div>
                <p className="text-sm font-semibold text-hero-foreground">Quote unavailable</p>
                <p className="mt-1 font-mono text-xs text-hero-muted">Price —</p>
              </div>
            </div>
            <ArrowRight className="mt-10 size-4 text-hero-muted" aria-hidden="true" />
            <div className="flex min-h-24 flex-col justify-between rounded-lg border border-hero-line bg-hero-surface p-3 sm:p-4">
              <p className="font-mono text-[10px] uppercase tracking-wide text-hero-muted">Sell venue</p>
              <div>
                <p className="text-sm font-semibold text-hero-foreground">Quote unavailable</p>
                <p className="mt-1 font-mono text-xs text-hero-muted">Price —</p>
              </div>
            </div>
          </div>

          <div className="px-4 py-5 sm:px-5 sm:py-6">
            <div className="flex items-center justify-between gap-3">
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-hero-muted">What changes the decision</p>
              <span className="inline-flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wide text-hero-muted">
                <CircleDashed className="size-3.5 text-hero-accent" aria-hidden="true" />
                No account connected
              </span>
            </div>
            <div className="mt-3 overflow-hidden rounded-lg border border-hero-line">
              {costRows.map((row) => (
                <div key={row.label} className="flex items-center justify-between gap-4 border-b border-hero-line px-3 py-2.5 last:border-b-0 sm:px-4">
                  <span className="text-xs text-hero-muted">{row.label}</span>
                  <span className="font-mono text-xs text-hero-muted">{row.value}</span>
                </div>
              ))}
              <div className="flex items-center justify-between gap-4 bg-hero-surface px-3 py-3 sm:px-4">
                <span className="text-sm font-semibold text-hero-foreground">Net opportunity</span>
                <span className="font-mono text-sm font-semibold text-hero-accent">—</span>
              </div>
            </div>

            <div className="mt-4 flex items-start gap-3 rounded-lg border border-hero-line bg-hero-surface p-3.5" role="status">
              <ArrowDown className="mt-0.5 size-4 shrink-0 text-hero-accent" aria-hidden="true" />
              <p className="text-xs leading-relaxed text-hero-muted">Connect exchange accounts to compare live quotes. Costs and net spread stay blank until verified data is available.</p>
            </div>

            <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-hero-muted">Scan · Price · Costs · Review</p>
              <Link href="/sign-up" className="inline-flex min-h-10 items-center justify-center gap-2 rounded-md border border-hero-line px-3 text-xs font-medium text-hero-foreground transition-colors hover:border-hero-accent hover:text-hero-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hero-accent">
                Set up connections <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
