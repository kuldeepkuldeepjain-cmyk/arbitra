import Link from 'next/link'
import { ArrowDown, ArrowRight, ArrowUpRight, CircleDashed, GitCompareArrows, ShieldCheck } from 'lucide-react'

const costRows = [
  { label: 'Gross price difference', value: '—' },
  { label: 'Trading + transfer costs', value: '—' },
]

export function Hero() {
  return (
    <section aria-labelledby="hero-title" className="landing-hero px-4 pb-14 pt-24 sm:px-6 sm:pb-20 sm:pt-28 lg:pb-24 lg:pt-32">
      <div className="mx-auto grid w-full max-w-7xl items-center gap-12 lg:grid-cols-[minmax(0,0.95fr)_minmax(28rem,1.05fr)] lg:gap-16">
        <div className="hero-copy flex flex-col items-start">
          <p className="mb-6 inline-flex items-center gap-2 rounded-full border border-border bg-card/80 px-3.5 py-2 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground shadow-sm">
            <span className="size-2 rounded-full bg-brand-primary" aria-hidden="true" />
            Crypto arbitrage workspace
          </p>
          <h1 id="hero-title" className="max-w-2xl text-balance text-5xl font-semibold leading-[1.04] tracking-[-0.055em] text-foreground sm:text-6xl lg:text-7xl">
            A spread isn&apos;t a trade.
            <span className="mt-1 block text-brand-primary">Know what survives fees.</span>
          </h1>
          <p className="mt-6 max-w-xl text-pretty text-base leading-relaxed text-muted-foreground sm:text-lg">
            Compare quotes across connected exchanges, account for trading and transfer costs, then review the setup before placing an order.
          </p>
          <div className="mt-8 flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:items-center">
            <Link href="/sign-up" className="group inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-brand-primary px-5 text-sm font-semibold text-primary-foreground shadow-lg shadow-brand-primary/20 transition-all hover:-translate-y-0.5 hover:bg-brand-primary/90 hover:shadow-xl hover:shadow-brand-primary/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hero-accent focus-visible:ring-offset-2 focus-visible:ring-offset-background">
              Create your workspace
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </Link>
            <a href="#how-it-works" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg border border-border bg-card/80 px-5 text-sm font-semibold text-foreground transition-colors hover:border-brand-primary/50 hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary">
              How it works
              <ArrowUpRight className="size-4" aria-hidden="true" />
            </a>
          </div>
          <p className="mt-5 flex items-center gap-2 text-xs leading-relaxed text-muted-foreground">
            <ShieldCheck className="size-4 shrink-0 text-brand-primary" aria-hidden="true" />
            No simulated quotes in this preview. Check order details and permissions before taking action.
          </p>
        </div>

        <div className="hero-preview overflow-hidden rounded-2xl border border-hero-line bg-hero-surface text-hero-foreground shadow-2xl shadow-brand-primary/15 ring-1 ring-hero-line">
          <div className="flex items-center justify-between gap-4 border-b border-hero-line px-4 py-3 sm:px-5">
            <div className="flex min-w-0 items-center gap-2.5">
              <GitCompareArrows className="size-4 shrink-0 text-hero-accent" aria-hidden="true" />
              <h2 className="truncate font-mono text-xs font-medium uppercase tracking-[0.12em] text-hero-foreground sm:text-sm">Net spread workup</h2>
            </div>
            <span className="shrink-0 rounded border border-hero-line px-2 py-1 font-mono text-[10px] uppercase tracking-wide text-hero-muted">Waiting for data</span>
          </div>

          <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-stretch gap-2 border-b border-hero-line px-4 py-5 sm:gap-3 sm:px-5 sm:py-6">
            <div className="flex min-h-24 flex-col justify-between rounded-lg border border-hero-line bg-hero-background p-3 sm:p-4">
              <p className="font-mono text-[10px] uppercase tracking-wide text-hero-muted">Buy venue</p>
              <div>
                <p className="text-sm font-semibold text-hero-foreground">Quote unavailable</p>
                <p className="mt-1 font-mono text-xs text-hero-muted">Price —</p>
              </div>
            </div>
            <ArrowRight className="mt-10 size-4 text-hero-muted" aria-hidden="true" />
            <div className="flex min-h-24 flex-col justify-between rounded-lg border border-hero-line bg-hero-background p-3 sm:p-4">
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
              <div className="flex items-center justify-between gap-4 bg-hero-background px-3 py-3 sm:px-4">
                <span className="text-sm font-semibold text-hero-foreground">Net opportunity</span>
                <span className="font-mono text-sm font-semibold text-hero-accent">—</span>
              </div>
            </div>

            <div className="mt-4 flex items-start gap-3 rounded-lg border border-hero-line bg-hero-background p-3.5" role="status">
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
