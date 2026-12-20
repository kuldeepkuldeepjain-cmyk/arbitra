'use client'

import { useMemo, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  Check,
  ChevronDown,
  CircleHelp,
  Clock3,
  Database,
  LockKeyhole,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  WifiOff,
} from 'lucide-react'

const strategyOptions = [
  { name: 'EMA Momentum', detail: 'EMA 9 / 20 / 50 · VWAP · RSI · relative volume', group: 'Trend' },
  { name: 'VWAP Breakout', detail: 'Breakout, breakdown, reclaim, rejection', group: 'Intraday' },
  { name: 'Opening Range Breakout', detail: 'First 15-minute range · retest · volume expansion', group: 'Intraday' },
  { name: 'Supertrend + RSI', detail: 'Trend confirmation · ATR-based stop framework', group: 'Trend' },
  { name: 'Smart Money Concepts', detail: 'BOS · CHoCH · liquidity sweep · FVG · order blocks', group: 'Structure' },
  { name: 'Volume Explosion', detail: 'Relative volume thresholds · price-volume confirmation', group: 'Momentum' },
  { name: 'Multi-timeframe', detail: '5m entry · 15m / 30m confirmation · 1h / daily bias', group: 'Confluence' },
]

const universes = ['NIFTY 50', 'BANK NIFTY', 'NIFTY FINANCIAL SERVICES', 'NIFTY NEXT 50', 'NIFTY 100', 'NIFTY 200', 'NIFTY 500', 'NSE F&O']

export function AlgoBotScreener() {
  const [selectedStrategies, setSelectedStrategies] = useState<string[]>(['EMA Momentum', 'VWAP Breakout', 'Opening Range Breakout'])
  const [universe, setUniverse] = useState(universes[0])
  const [timeframe, setTimeframe] = useState('5 minutes')
  const [riskPercent, setRiskPercent] = useState('0.5')
  const [capital, setCapital] = useState('')
  const [entry, setEntry] = useState('')
  const [stop, setStop] = useState('')
  const [query, setQuery] = useState('')

  const riskAmount = useMemo(() => {
    const capitalValue = Number(capital)
    const percentValue = Number(riskPercent)
    if (!Number.isFinite(capitalValue) || capitalValue <= 0 || !Number.isFinite(percentValue)) return null
    return capitalValue * percentValue / 100
  }, [capital, riskPercent])

  const suggestedQuantity = useMemo(() => {
    const entryValue = Number(entry)
    const stopValue = Number(stop)
    const distance = Math.abs(entryValue - stopValue)
    if (riskAmount === null || !Number.isFinite(distance) || distance <= 0) return null
    return Math.floor(riskAmount / distance)
  }, [entry, stop, riskAmount])

  const filteredStrategies = strategyOptions.filter((strategy) =>
    `${strategy.name} ${strategy.detail} ${strategy.group}`.toLowerCase().includes(query.toLowerCase()),
  )

  function toggleStrategy(name: string) {
    setSelectedStrategies((current) => current.includes(name)
      ? current.filter((strategy) => strategy !== name)
      : [...current, name])
  }

  return (
    <div className="flex flex-col gap-5 sm:gap-6">
      <header className="relative overflow-hidden rounded-2xl border border-border bg-card p-5 sm:p-7">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-primary">
              <Activity className="size-3.5" aria-hidden="true" /> Indian equities workspace
            </div>
            <h1 className="text-balance text-2xl font-bold tracking-tight text-foreground sm:text-3xl">ALGO BOT Screener</h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
              Intelligent Trading. Automated Execution. Smarter Risk Management.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-2 text-xs font-medium text-muted-foreground"><WifiOff className="size-3.5" aria-hidden="true" /> Market feed unavailable</span>
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-2 text-xs font-medium text-muted-foreground"><LockKeyhole className="size-3.5" aria-hidden="true" /> Execution disabled</span>
          </div>
        </div>
      </header>

      <section aria-label="Market data status" className="flex flex-col gap-3 rounded-xl border border-amber-500/25 bg-amber-500/5 p-4 sm:flex-row sm:items-start">
        <AlertTriangle className="mt-0.5 size-4 shrink-0 text-secondary" aria-hidden="true" />
        <div>
          <h2 className="text-sm font-semibold text-foreground">No verified NSE/BSE data source is connected</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            Scanner results are withheld until a licensed, fresh market feed and instrument master are configured. This workspace does not show sample quotes, generated signals, broker confirmations, or live financial figures.
          </p>
        </div>
      </section>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(19rem,0.85fr)]">
        <section aria-labelledby="strategy-title" className="rounded-xl border border-border bg-card">
          <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div>
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="size-4 text-primary" aria-hidden="true" />
                <h2 id="strategy-title" className="font-semibold text-foreground">Strategy configuration</h2>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Select the rule sets to include in a future verified scan.</p>
            </div>
            <span className="w-fit rounded-md border border-border bg-background px-2.5 py-1 text-xs text-muted-foreground">{selectedStrategies.length} selected</span>
          </div>
          <div className="flex flex-col gap-3 p-4 sm:p-5">
            <label className="relative block">
              <span className="sr-only">Search strategies</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find a strategy" className="h-10 w-full rounded-lg border border-input bg-background pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
            </label>
            <div className="grid gap-2 md:grid-cols-2">
              {filteredStrategies.map((strategy) => {
                const checked = selectedStrategies.includes(strategy.name)
                return (
                  <button key={strategy.name} type="button" aria-pressed={checked} onClick={() => toggleStrategy(strategy.name)} className={`flex min-h-20 items-start gap-3 rounded-lg border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${checked ? 'border-primary/40 bg-primary/5' : 'border-border bg-background hover:border-primary/25'}`}>
                    <span className={`mt-0.5 flex size-4 shrink-0 items-center justify-center rounded border ${checked ? 'border-primary bg-primary text-primary-foreground' : 'border-muted-foreground/50 text-transparent'}`} aria-hidden="true"><Check className="size-3" /></span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2"><span className="text-sm font-semibold text-foreground">{strategy.name}</span><span className="shrink-0 text-[10px] uppercase tracking-wide text-muted-foreground">{strategy.group}</span></span>
                      <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">{strategy.detail}</span>
                    </span>
                  </button>
                )
              })}
              {filteredStrategies.length === 0 && <p className="col-span-full rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">No strategies match that search.</p>}
            </div>
          </div>
        </section>

        <section aria-labelledby="risk-title" className="rounded-xl border border-border bg-card">
          <div className="border-b border-border p-4 sm:p-5">
            <div className="flex items-center gap-2"><ShieldCheck className="size-4 text-primary" aria-hidden="true" /><h2 id="risk-title" className="font-semibold text-foreground">Risk sizing worksheet</h2></div>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Illustrative calculation only; no orders are created.</p>
          </div>
          <div className="flex flex-col gap-4 p-4 sm:p-5">
            <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">Capital (INR)
              <input inputMode="decimal" type="number" min="0" value={capital} onChange={(event) => setCapital(event.target.value)} placeholder="Enter capital" className="h-10 rounded-lg border border-input bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
            </label>
            <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">Risk per trade
              <select value={riskPercent} onChange={(event) => setRiskPercent(event.target.value)} className="h-10 rounded-lg border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                {[0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map((value) => <option key={value} value={value}>{value}%</option>)}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">Entry price
                <input inputMode="decimal" type="number" min="0" value={entry} onChange={(event) => setEntry(event.target.value)} placeholder="Optional" className="h-10 min-w-0 rounded-lg border border-input bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
              </label>
              <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">Stop price
                <input inputMode="decimal" type="number" min="0" value={stop} onChange={(event) => setStop(event.target.value)} placeholder="Optional" className="h-10 min-w-0 rounded-lg border border-input bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
              </label>
            </div>
            <div className="rounded-lg border border-border bg-background p-3" aria-live="polite">
              <p className="text-xs text-muted-foreground">Maximum planned risk</p>
              <p className="mt-1 font-mono text-xl font-semibold text-foreground">{riskAmount === null ? '—' : `₹${riskAmount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`}</p>
              <p className="mt-1 text-xs text-muted-foreground">Indicative quantity: {suggestedQuantity === null ? 'enter capital, entry and a different stop' : `${suggestedQuantity.toLocaleString('en-IN')} units before lot-size, tick, margin and broker constraints`}</p>
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">Formula: planned risk ÷ absolute entry-to-stop distance. Exchange lot size, tick size, margin, fees and broker rules are not applied here.</p>
          </div>
        </section>
      </div>

      <section aria-labelledby="scan-title" className="rounded-xl border border-border bg-card">
        <div className="flex flex-col gap-4 border-b border-border p-4 sm:flex-row sm:items-end sm:justify-between sm:p-5">
          <div>
            <div className="flex items-center gap-2"><BarChart3 className="size-4 text-primary" aria-hidden="true" /><h2 id="scan-title" className="font-semibold text-foreground">Scanner workspace</h2></div>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Choose a market universe and timeframe. Results remain empty until verified data is available.</p>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <label className="flex flex-col gap-1 text-[11px] font-medium text-muted-foreground">Universe
              <select value={universe} onChange={(event) => setUniverse(event.target.value)} className="h-10 min-w-0 rounded-lg border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                {universes.map((item) => <option key={item}>{item}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-[11px] font-medium text-muted-foreground">Entry timeframe
              <select value={timeframe} onChange={(event) => setTimeframe(event.target.value)} className="h-10 min-w-0 rounded-lg border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                {['5 minutes', '15 minutes', '30 minutes', '1 hour', 'Daily'].map((item) => <option key={item}>{item}</option>)}
              </select>
            </label>
          </div>
        </div>
        <div className="flex flex-col items-center gap-3 px-5 py-10 text-center sm:py-14">
          <div className="flex size-12 items-center justify-center rounded-xl border border-border bg-background text-muted-foreground"><Database className="size-5" aria-hidden="true" /></div>
          <div className="max-w-lg">
            <h3 className="font-semibold text-foreground">Waiting for a verified market data connection</h3>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{universe} · {timeframe} · {selectedStrategies.length} strategies selected. No scan has run and no results are being simulated.</p>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-3 py-2 text-xs text-muted-foreground"><Clock3 className="size-3.5" aria-hidden="true" /> Signal time unavailable</div>
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section aria-labelledby="broker-title" className="rounded-xl border border-border bg-card p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div><div className="flex items-center gap-2"><LockKeyhole className="size-4 text-primary" aria-hidden="true" /><h2 id="broker-title" className="font-semibold text-foreground">Broker adapter roadmap</h2></div><p className="mt-1 text-sm text-muted-foreground">First planned adapter: Profit Mart</p></div>
            <span className="rounded-md border border-secondary/25 bg-secondary/10 px-2.5 py-1 text-xs font-medium text-secondary">Not connected</span>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">Broker identity, supported endpoints, authentication, data permissions, and current exchange requirements must be verified before credentials or integration flows are added.</p>
        </section>
        <section aria-labelledby="execution-title" className="rounded-xl border border-border bg-card p-4 sm:p-5">
          <div className="flex items-start gap-3"><CircleHelp className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" /><div><h2 id="execution-title" className="font-semibold text-foreground">Execution is not enabled</h2><p className="mt-1 text-sm leading-relaxed text-muted-foreground">Manual, approval-based and automated order modes are intentionally unavailable in this milestone. No broker order can be placed, changed or cancelled from this workspace.</p></div></div>
          <div className="mt-4 flex items-center gap-2 border-t border-border pt-4 text-xs text-muted-foreground"><ArrowUpRight className="size-3.5" aria-hidden="true" /> Future milestones require authenticated broker data, persistent execution controls and tested risk enforcement.</div>
        </section>
      </div>

      <p className="text-center text-xs leading-relaxed text-muted-foreground">Draft workspace settings are held in this page only; they are not saved to an account or sent to any broker.</p>
    </div>
  )
}
