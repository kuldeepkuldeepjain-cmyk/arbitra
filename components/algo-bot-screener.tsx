'use client'

import { useMemo, useState } from 'react'
import useSWR from 'swr'
import { NSELiveScreeningPanel } from '@/components/nse-live-screening-panel'
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  Check,
  CircleHelp,
  Database,
  LockKeyhole,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Wifi,
  WifiOff,
  RefreshCw,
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

type UpstoxConnection = { connected: boolean; source: 'oauth' | 'environment' | null; expiresAt: string | null }
type MarketQuote = {
  instrumentKey: string
  symbol: string
  lastPrice: number
  netChange: number | null
  percentChange: number | null
  volume: number | null
  ohlc: { open: number | null; high: number | null; low: number | null; close: number | null }
  fetchedAt: string
}

async function fetchUpstoxJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: 'no-store' })
  if (!response.ok) {
    if (response.status === 429) throw new Error('Upstox request limit reached. Try again shortly.')
    if (response.status === 401) throw new Error('Upstox rejected the token. Update JWT_2 in project Vars or connect a personal account.')
    throw new Error('Upstox market data is temporarily unavailable.')
  }
  return response.json() as Promise<T>
}

export function AlgoBotScreener() {
  const [selectedStrategies, setSelectedStrategies] = useState<string[]>(['EMA Momentum', 'VWAP Breakout', 'Opening Range Breakout'])
  const [universe, setUniverse] = useState(universes[0])
  const [timeframe, setTimeframe] = useState('5 minutes')
  const [riskPercent, setRiskPercent] = useState('0.5')
  const [capital, setCapital] = useState('')
  const [entry, setEntry] = useState('')
  const [stop, setStop] = useState('')
  const [query, setQuery] = useState('')
  const [isDisconnecting, setIsDisconnecting] = useState(false)
  const [connectionActionError, setConnectionActionError] = useState('')
  const { data: connection, error: connectionError, mutate: refreshConnection, isLoading: checkingConnection } = useSWR<UpstoxConnection>('/api/upstox/status', fetchUpstoxJson, { revalidateOnFocus: true })
  const quoteKey = connection?.connected && universe !== 'NSE F&O'
    ? `/api/upstox/quotes?universe=${encodeURIComponent(universe)}`
    : null
  const { data: quote, error: quoteError, mutate: refreshQuote, isLoading: loadingQuote } = useSWR<MarketQuote>(quoteKey, fetchUpstoxJson, {
    refreshInterval: 60_000,
    revalidateOnFocus: true,
  })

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

  async function disconnectUpstox() {
    setIsDisconnecting(true)
    setConnectionActionError('')
    try {
      const response = await fetch('/api/upstox/disconnect', { method: 'POST' })
      if (!response.ok) throw new Error('disconnect failed')
      await refreshConnection()
    } catch {
      setConnectionActionError('Unable to disconnect Upstox right now.')
    } finally {
      setIsDisconnecting(false)
    }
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
              Live NSE screening via Jugaad Data, optional Upstox index quotes, transparent risk context, and no orders sent.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-2 text-xs font-medium text-muted-foreground">{connection?.connected ? <Wifi className="size-3.5" aria-hidden="true" /> : <WifiOff className="size-3.5" aria-hidden="true" />} {connection?.source === 'environment' ? 'JWT_2 token configured' : connection?.connected ? 'Upstox connected' : checkingConnection ? 'Checking market feed' : 'Market feed unavailable'}</span>
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-2 text-xs font-medium text-muted-foreground"><LockKeyhole className="size-3.5" aria-hidden="true" /> Execution disabled</span>
          </div>
        </div>
      </header>

      <section aria-label="Market data status" className="flex flex-col gap-3 rounded-xl border border-amber-500/25 bg-amber-500/5 p-4 sm:flex-row sm:items-start">
        <AlertTriangle className="mt-0.5 size-4 shrink-0 text-secondary" aria-hidden="true" />
        <div>
          <h2 className="text-sm font-semibold text-foreground">{connection?.connected ? 'Upstox market data is connected' : 'Connect Upstox to load live NSE index quotes'}</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            {connection?.source === 'environment'
              ? 'Quotes use the server-side JWT_2 access token. Update it in project Vars when Upstox expires it; the token is never sent to the browser.'
              : connection?.connected
                ? 'The screener requests read-only index quotes from your Upstox account every 60 seconds. This feed does not generate strategy signals, and no broker orders are sent.'
                : 'Quotes appear only after a server token is configured or you authorize this app with Upstox. No sample prices or simulated market signals are shown.'}
          </p>
          {connectionError && <p className="mt-1 text-sm text-destructive">Unable to verify the Upstox connection. Reload this page to retry.</p>}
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
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Choose an index universe for the live quote. The timeframe is reserved for future scans; no strategy signals are generated yet.</p>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <label className="flex flex-col gap-1 text-[11px] font-medium text-muted-foreground">Universe
              <select value={universe} onChange={(event) => setUniverse(event.target.value)} className="h-10 min-w-0 rounded-lg border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                {universes.map((item) => <option key={item} disabled={item === 'NSE F&O'}>{item === 'NSE F&O' ? 'NSE F&O — instrument list required' : item}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-[11px] font-medium text-muted-foreground">Entry timeframe
              <select value={timeframe} onChange={(event) => setTimeframe(event.target.value)} className="h-10 min-w-0 rounded-lg border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                {['5 minutes', '15 minutes', '30 minutes', '1 hour', 'Daily'].map((item) => <option key={item}>{item}</option>)}
              </select>
            </label>
          </div>
        </div>
        <div className="flex flex-col gap-4 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-foreground"><Database className="size-4 text-primary" aria-hidden="true" /> {universe} · Upstox live quote</div>
            <button type="button" onClick={() => void refreshQuote()} disabled={!connection?.connected || loadingQuote} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border bg-background px-3 text-sm font-medium text-foreground transition-colors hover:border-primary/40 disabled:cursor-not-allowed disabled:opacity-50"><RefreshCw className={`size-4 ${loadingQuote ? 'animate-spin' : ''}`} aria-hidden="true" /> Refresh quote</button>
          </div>
          {quote && (
            <div aria-live="polite" className="rounded-xl border border-border bg-background p-4">
              <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
                <div><p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Last traded price</p><p className="mt-1 font-mono text-3xl font-semibold tracking-tight text-foreground">₹{quote.lastPrice.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</p></div>
                <p className={`font-mono text-sm font-medium ${quote.netChange !== null && quote.netChange < 0 ? 'text-destructive' : 'text-primary'}`}>{quote.netChange === null ? '—' : `${quote.netChange > 0 ? '+' : ''}${quote.netChange.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`} {quote.percentChange === null ? '' : `(${quote.percentChange > 0 ? '+' : ''}${quote.percentChange.toFixed(2)}%)`}</p>
              </div>
              <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-border pt-4 sm:grid-cols-4">
                {[
                  ['Open', quote.ohlc.open],
                  ['Day high', quote.ohlc.high],
                  ['Day low', quote.ohlc.low],
                  ['Volume', quote.volume],
                ].map(([label, value]) => <div key={label as string}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 font-mono text-sm text-foreground">{typeof value === 'number' ? value.toLocaleString('en-IN', { maximumFractionDigits: 2 }) : '—'}</dd></div>)}
              </dl>
              <p className="mt-4 text-xs text-muted-foreground">Fetched {new Date(quote.fetchedAt).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' })} IST · snapshots refresh every 60 seconds</p>
            </div>
          )}
          {!quote && !quoteError && <p role="status" className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">{connection?.connected ? (loadingQuote ? 'Loading the latest Upstox quote…' : 'No quote is available for this index right now.') : 'Connect Upstox to request a live quote. No sample prices are displayed.'}</p>}
          {quoteError && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">{quoteError.message}</p>}
          <p className="text-xs leading-relaxed text-muted-foreground">Read-only market snapshot only. Strategy settings and the selected timeframe do not generate trading signals. No orders are submitted.</p>
        </div>
      </section>

      <NSELiveScreeningPanel />

      <div className="grid gap-4 lg:grid-cols-2">
        <section aria-labelledby="broker-title" className="rounded-xl border border-border bg-card p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div><div className="flex items-center gap-2"><LockKeyhole className="size-4 text-primary" aria-hidden="true" /><h2 id="broker-title" className="font-semibold text-foreground">Upstox market data</h2></div><p className="mt-1 text-sm text-muted-foreground">OAuth connection · quotes only</p></div>
            <span className="rounded-md border border-border bg-background px-2.5 py-1 text-xs font-medium text-muted-foreground">{checkingConnection ? 'Checking' : connection?.source === 'environment' ? 'JWT_2 token' : connection?.connected ? 'OAuth connected' : 'Not connected'}</span>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">Quotes use a per-user OAuth token when connected, otherwise the server-only <code>JWT_2</code> environment token. Tokens are never sent to the browser. This connection is read-only and cannot place, change, or cancel orders.</p>
          {connection?.expiresAt && <p className="mt-2 text-xs text-muted-foreground">Session expires {new Date(connection.expiresAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })} IST</p>}
          {connection?.source === 'environment' && <p className="mt-2 text-xs text-muted-foreground">Disconnecting personal OAuth leaves the shared JWT_2 token available for market quotes.</p>}
          {connectionActionError && <p role="alert" className="mt-2 text-sm text-destructive">{connectionActionError}</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            {connection?.source === 'oauth' && !quoteError ? <button type="button" onClick={() => void disconnectUpstox()} disabled={isDisconnecting} className="inline-flex min-h-10 items-center justify-center rounded-lg border border-border bg-background px-4 text-sm font-medium text-foreground transition-colors hover:border-primary/40 disabled:opacity-50">{isDisconnecting ? 'Disconnecting…' : 'Disconnect personal OAuth'}</button> : <a href="/api/upstox/connect" className="inline-flex min-h-10 items-center justify-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90">{quoteError ? 'Reconnect Upstox' : connection?.source === 'environment' ? 'Use personal account' : 'Connect Upstox'}</a>}
          </div>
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
