'use client'

import { useState, type FormEvent } from 'react'
import useSWR from 'swr'
import { Activity, BookOpen, Calculator, ChartNoAxesCombined, Clock3, Gauge, LoaderCircle, RefreshCw, Trash2, Waves } from 'lucide-react'
import {
  cancelPriceAlert,
  createPriceAlert,
  createTradeJournalEntry,
  deleteTradeJournalEntry,
  getTradeJournalEntries,
  getPublicOrderBook,
  refreshPriceAlerts,
  runPublicMarketBacktest,
} from '@/app/actions/advanced-trading'
import { ADVANCED_TRADING_MARKETS } from '@/lib/advanced-trading'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

const TOOLS = [
  { key: 'alerts', label: 'Price alerts', icon: Activity },
  { key: 'journal', label: 'Trade journal', icon: BookOpen },
  { key: 'depth', label: 'Order book', icon: Waves },
  { key: 'sizing', label: 'Position sizing', icon: Calculator },
  { key: 'backtest', label: 'Backtesting', icon: ChartNoAxesCombined },
] as const

type ToolKey = (typeof TOOLS)[number]['key']
type JournalEntry = Awaited<ReturnType<typeof getTradeJournalEntries>>[number]
type BacktestTimeframe = '1h' | '4h' | '1d'
type BacktestResult = Awaited<ReturnType<typeof runPublicMarketBacktest>>
type OrderBook = Awaited<ReturnType<typeof getPublicOrderBook>>

function formatPrice(value: number | string | null | undefined) {
  const parsed = Number(value)
  if (!Number.isFinite(parsed)) return '—'
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: Math.abs(parsed) >= 1000 ? 2 : 6 }).format(parsed)
}

function formatTimestamp(value: string | Date | null | undefined) {
  if (!value) return '—'
  const date = value instanceof Date ? value : new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
}

function ToolHeading({ eyebrow, title, description }: { eyebrow: string; title: string; description: string }) {
  return (
    <div className="flex flex-col gap-1">
      <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-primary">{eyebrow}</p>
      <h2 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">{title}</h2>
      <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">{description}</p>
    </div>
  )
}

function MarketSelect({ id, value, onChange }: { id: string; value: string; onChange: (value: string) => void }) {
  return (
    <select id={id} value={value} onChange={event => onChange(event.target.value)} className="flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground shadow-sm outline-none transition focus-visible:ring-2 focus-visible:ring-ring">
      {ADVANCED_TRADING_MARKETS.map(market => <option key={market} value={market}>{market}</option>)}
    </select>
  )
}

export function AdvancedTradingTools({ userId }: { userId: string }) {
  const [activeTool, setActiveTool] = useState<ToolKey>('alerts')

  return (
    <section className="analysis-terminal overflow-hidden rounded-2xl border border-border bg-background shadow-xl shadow-brand-strong/10" aria-labelledby="advanced-tools-title">
      <header className="flex flex-col gap-5 border-b border-border px-4 py-5 sm:px-6 lg:flex-row lg:items-end lg:justify-between lg:px-8">
        <div className="flex items-start gap-3">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-primary/25 bg-primary/10 text-primary">
            <Gauge aria-hidden="true" className="size-5" />
          </div>
          <div>
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-primary">Trader toolkit</p>
            <h1 id="advanced-tools-title" className="mt-1 text-balance text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">Advanced trading tools</h1>
            <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted-foreground">Read-only market analysis, risk planning, and a private record of your decisions.</p>
          </div>
        </div>
        <div className="flex items-center gap-2 self-start rounded-lg border border-border bg-card px-3 py-2 text-xs text-muted-foreground lg:self-auto">
          <span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
          No tool here submits an order
        </div>
      </header>
      <nav aria-label="Advanced trading tools" className="overflow-x-auto border-b border-border bg-card/70">
        <div className="flex min-w-max gap-1 px-3 py-2 sm:px-5 lg:px-7">
          {TOOLS.map(tool => {
            const selected = activeTool === tool.key
            return (
              <button key={tool.key} type="button" aria-pressed={selected} onClick={() => setActiveTool(tool.key)} className={`flex min-h-10 items-center gap-2 rounded-lg px-3 text-xs font-semibold transition sm:px-4 sm:text-sm ${selected ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:bg-muted hover:text-foreground'}`}>
                <tool.icon aria-hidden="true" className="size-4" />{tool.label}
              </button>
            )
          })}
        </div>
      </nav>
      <div className="p-4 sm:p-6 lg:p-8">
        {activeTool === 'alerts' && <PriceAlertsPanel userId={userId} />}
        {activeTool === 'journal' && <TradeJournalPanel userId={userId} />}
        {activeTool === 'depth' && <OrderBookPanel userId={userId} />}
        {activeTool === 'sizing' && <PositionSizingPanel />}
        {activeTool === 'backtest' && <BacktestPanel />}
      </div>
    </section>
  )
}

function PriceAlertsPanel({ userId }: { userId: string }) {
  const { data, error, isLoading, isValidating, mutate } = useSWR(
    ['advanced-price-alerts', userId],
    () => refreshPriceAlerts(),
    { refreshInterval: 30_000, revalidateOnFocus: true, dedupingInterval: 10_000 },
  )
  const [symbol, setSymbol] = useState<string>(ADVANCED_TRADING_MARKETS[0])
  const [direction, setDirection] = useState<'above' | 'below'>('above')
  const [targetPrice, setTargetPrice] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const alerts = data?.alerts ?? []

  async function submitAlert(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setMessage('')
    try {
      await createPriceAlert({ symbol, direction, targetPrice: Number(targetPrice) })
      setTargetPrice('')
      setMessage('Alert saved. It will be checked while this workspace is open.')
      await mutate()
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : 'Could not save this alert.')
    } finally {
      setBusy(false)
    }
  }

  async function removeAlert(id: number) {
    setBusy(true)
    setMessage('')
    try {
      await cancelPriceAlert(id)
      await mutate()
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : 'Could not cancel this alert.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <ToolHeading eyebrow="Monitor" title="Price alerts" description="Set a target for a supported USDT market. Prices are checked against Binance public data every 30 seconds while this tool is open." />
      <div className="grid gap-5 xl:grid-cols-[minmax(260px,0.8fr)_minmax(0,1.4fr)]">
        <Card className="border-border bg-card">
          <CardHeader><CardTitle className="text-base">Create alert</CardTitle><CardDescription>Up to 20 active alerts per account.</CardDescription></CardHeader>
          <CardContent>
            <form onSubmit={submitAlert} className="flex flex-col gap-4">
              <div className="flex flex-col gap-2"><Label htmlFor="alert-market">Market</Label><MarketSelect id="alert-market" value={symbol} onChange={setSymbol} /></div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="alert-direction">Trigger when price is</Label>
                <select id="alert-direction" value={direction} onChange={event => setDirection(event.target.value as 'above' | 'below')} className="flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <option value="above">At or above</option><option value="below">At or below</option>
                </select>
              </div>
              <div className="flex flex-col gap-2"><Label htmlFor="alert-target">Target price (USDT)</Label><Input id="alert-target" type="number" inputMode="decimal" min="0.00000001" step="any" required value={targetPrice} onChange={event => setTargetPrice(event.target.value)} placeholder="e.g. 72,500" /></div>
              <Button type="submit" disabled={busy || !targetPrice}>
                {busy ? <LoaderCircle data-icon="inline-start" className="animate-spin" /> : <Activity data-icon="inline-start" />}Save price alert
              </Button>
              {message && <p role="status" className="text-xs leading-relaxed text-muted-foreground">{message}</p>}
            </form>
          </CardContent>
        </Card>

        <Card className="border-border bg-card">
          <CardHeader className="flex flex-row items-start justify-between gap-3">
            <div><CardTitle className="text-base">Your alerts</CardTitle><CardDescription>{data?.checkedAt ? `Last checked ${formatTimestamp(data.checkedAt)}` : 'Current conditions and recent triggers.'}</CardDescription></div>
            <Button type="button" variant="outline" size="sm" onClick={() => void mutate()} disabled={isValidating} aria-label="Check price alerts now">
              <RefreshCw data-icon="inline-start" className={isValidating ? 'animate-spin' : ''} />Check now
            </Button>
          </CardHeader>
          <CardContent>
            {isLoading && <p role="status" className="py-6 text-center text-sm text-muted-foreground">Loading your alerts…</p>}
            {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">Could not refresh alerts. {error.message}</p>}
            {!isLoading && !error && alerts.length === 0 && <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">No alerts yet. Add a target to start monitoring.</p>}
            {alerts.length > 0 && <ul className="flex flex-col divide-y divide-border">
              {alerts.map(alert => (
                <li key={alert.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-24 flex-1"><p className="font-mono text-sm font-semibold text-foreground">{alert.symbol}</p><p className="mt-1 text-xs text-muted-foreground">{alert.direction === 'above' ? 'At or above' : 'At or below'} {formatPrice(alert.targetPrice)}</p></div>
                  <div className="min-w-20 text-right"><p className="font-mono text-sm text-foreground">{data?.latestPrices[alert.symbol] == null ? '—' : formatPrice(data.latestPrices[alert.symbol])}</p><p className="mt-1 text-[10px] uppercase tracking-wide text-muted-foreground">{alert.status === 'triggered' ? `Triggered ${formatTimestamp(alert.triggeredAt)}` : alert.status === 'active' ? 'Monitoring' : 'Cancelled'}</p></div>
                  {alert.status === 'active' && <Button type="button" variant="ghost" size="icon" disabled={busy} onClick={() => void removeAlert(alert.id)} aria-label={`Cancel ${alert.symbol} price alert`}><Trash2 /></Button>}
                </li>
              ))}
            </ul>}
          </CardContent>
        </Card>
      </div>
      <p className="flex items-center gap-2 text-xs leading-relaxed text-muted-foreground"><Clock3 aria-hidden="true" className="size-3.5 shrink-0" />In-app checks pause when you leave this page. No email or background alert delivery is configured.</p>
    </div>
  )
}

function TradeJournalPanel({ userId }: { userId: string }) {
  const { data, error, isLoading, mutate } = useSWR(
    ['advanced-trade-journal', userId],
    () => getTradeJournalEntries(),
    { revalidateOnFocus: true },
  )
  const [symbol, setSymbol] = useState<string>(ADVANCED_TRADING_MARKETS[0])
  const [side, setSide] = useState<'long' | 'short'>('long')
  const [quantity, setQuantity] = useState('')
  const [entryPrice, setEntryPrice] = useState('')
  const [exitPrice, setExitPrice] = useState('')
  const [fees, setFees] = useState('0')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const entries = data ?? []

  async function submitEntry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setMessage('')
    try {
      await createTradeJournalEntry({ symbol, side, quantity: Number(quantity), entryPrice: Number(entryPrice), exitPrice: Number(exitPrice), fees: Number(fees || 0), note })
      setQuantity('')
      setEntryPrice('')
      setExitPrice('')
      setFees('0')
      setNote('')
      setMessage('Journal entry saved.')
      await mutate()
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : 'Could not save this entry.')
    } finally {
      setBusy(false)
    }
  }

  async function removeEntry(id: number) {
    setBusy(true)
    setMessage('')
    try {
      await deleteTradeJournalEntry(id)
      await mutate()
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : 'Could not delete this entry.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <ToolHeading eyebrow="Review" title="Trade journal" description="Record the setup, size, and outcome behind each decision. Entries are private to your account." />
      <div className="grid gap-5 xl:grid-cols-[minmax(280px,0.85fr)_minmax(0,1.45fr)]">
        <Card className="border-border bg-card">
          <CardHeader><CardTitle className="text-base">Log a completed trade</CardTitle><CardDescription>Capture entry, exit, fees, and decision notes.</CardDescription></CardHeader>
          <CardContent>
            <form onSubmit={submitEntry} className="flex flex-col gap-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-2"><Label htmlFor="journal-market">Market</Label><MarketSelect id="journal-market" value={symbol} onChange={setSymbol} /></div>
                <div className="flex flex-col gap-2"><Label htmlFor="journal-side">Direction</Label><select id="journal-side" value={side} onChange={event => setSide(event.target.value as 'long' | 'short')} className="flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"><option value="long">Long</option><option value="short">Short</option></select></div>
                <div className="flex flex-col gap-2"><Label htmlFor="journal-quantity">Quantity</Label><Input id="journal-quantity" type="number" min="0.00000001" step="any" required value={quantity} onChange={event => setQuantity(event.target.value)} /></div>
                <div className="flex flex-col gap-2"><Label htmlFor="journal-entry">Entry (USDT)</Label><Input id="journal-entry" type="number" min="0.00000001" step="any" required value={entryPrice} onChange={event => setEntryPrice(event.target.value)} /></div>
                <div className="flex flex-col gap-2"><Label htmlFor="journal-exit">Exit (USDT)</Label><Input id="journal-exit" type="number" min="0.00000001" step="any" required value={exitPrice} onChange={event => setExitPrice(event.target.value)} /></div>
                <div className="flex flex-col gap-2"><Label htmlFor="journal-fees">Fees (USDT)</Label><Input id="journal-fees" type="number" min="0" step="any" value={fees} onChange={event => setFees(event.target.value)} /></div>
              </div>
              <div className="flex flex-col gap-2"><Label htmlFor="journal-note">Setup notes</Label><textarea id="journal-note" maxLength={1000} rows={3} value={note} onChange={event => setNote(event.target.value)} placeholder="Thesis, invalidation, or execution notes…" className="w-full resize-y rounded-lg border border-input bg-background px-3 py-2 text-sm leading-relaxed text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring" /><span className="text-right text-[11px] text-muted-foreground">{note.length}/1,000</span></div>
              <Button type="submit" disabled={busy || !quantity || !entryPrice || !exitPrice}>{busy ? <LoaderCircle data-icon="inline-start" className="animate-spin" /> : <BookOpen data-icon="inline-start" />}Save journal entry</Button>
              {message && <p role="status" className="text-xs text-muted-foreground">{message}</p>}
            </form>
          </CardContent>
        </Card>
        <Card className="border-border bg-card">
          <CardHeader><CardTitle className="text-base">Recent entries</CardTitle><CardDescription>Showing up to 50 most recent journal records.</CardDescription></CardHeader>
          <CardContent>
            {isLoading && <p role="status" className="py-6 text-center text-sm text-muted-foreground">Loading your journal…</p>}
            {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">Could not load journal entries. {error.message}</p>}
            {!isLoading && !error && entries.length === 0 && <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">Your journal is empty. Save your first trade note to start a record.</p>}
            {entries.length > 0 && <ul className="flex flex-col divide-y divide-border">{entries.map(entry => <JournalRow key={entry.id} entry={entry} busy={busy} onDelete={removeEntry} />)}</ul>}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

function JournalRow({ entry, busy, onDelete }: { entry: JournalEntry; busy: boolean; onDelete: (id: number) => void }) {
  const pnl = (Number(entry.exitPrice) - Number(entry.entryPrice)) * Number(entry.quantity) * (entry.side === 'long' ? 1 : -1) - Number(entry.fees)
  return (
    <li className="flex flex-col gap-2 py-4 first:pt-0 last:pb-0">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2"><span className="font-mono text-sm font-semibold text-foreground">{entry.symbol}</span><span className="rounded-md border border-border bg-background px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{entry.side}</span><span className={`font-mono text-xs font-semibold ${pnl >= 0 ? 'text-primary' : 'text-destructive'}`}>{pnl >= 0 ? '+' : ''}{formatPrice(pnl)} USDT</span></div>
          <p className="mt-1 text-xs text-muted-foreground">{formatTimestamp(entry.tradedAt)} · {formatPrice(entry.quantity)} units · entry {formatPrice(entry.entryPrice)} · exit {formatPrice(entry.exitPrice)}</p>
        </div>
        <Button type="button" variant="ghost" size="icon" disabled={busy} onClick={() => onDelete(entry.id)} aria-label={`Delete ${entry.symbol} journal entry`}><Trash2 /></Button>
      </div>
      {entry.note && <p className="whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">{entry.note}</p>}
    </li>
  )
}

function OrderBookPanel({ userId }: { userId: string }) {
  const [symbol, setSymbol] = useState<string>(ADVANCED_TRADING_MARKETS[0])
  const { data, error, isLoading, isValidating, mutate } = useSWR<OrderBook>(
    ['advanced-order-book', userId, symbol],
    () => getPublicOrderBook(symbol),
    { refreshInterval: 15_000, revalidateOnFocus: true, dedupingInterval: 5_000 },
  )

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <ToolHeading eyebrow="Liquidity" title="Order-book analytics" description="Inspect public top-of-book depth and liquidity balance. This is a snapshot, not a prediction or execution signal." />
        <div className="flex items-end gap-2 sm:w-72"><div className="flex min-w-0 flex-1 flex-col gap-2"><Label htmlFor="depth-market">Market pair</Label><MarketSelect id="depth-market" value={symbol} onChange={setSymbol} /></div><Button type="button" variant="outline" size="icon" onClick={() => void mutate()} disabled={isValidating} aria-label="Refresh order book"><RefreshCw className={isValidating ? 'animate-spin' : ''} /></Button></div>
      </div>
      {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{error.message}</p>}
      {isLoading && <p role="status" className="py-10 text-center text-sm text-muted-foreground">Loading Binance public depth…</p>}
      {data && <OrderBookResults data={data} />}
      <p className="text-xs leading-relaxed text-muted-foreground">Public Binance data only. Displayed depth can change quickly and does not include hidden liquidity, fees, or other venues.</p>
    </div>
  )
}

function OrderBookResults({ data }: { data: OrderBook }) {
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><DepthMetric label="Best bid" value={`${formatPrice(data.bestBid)} USDT`} /><DepthMetric label="Best ask" value={`${formatPrice(data.bestAsk)} USDT`} /><DepthMetric label="Quoted spread" value={`${data.spreadPct.toFixed(4)}%`} /><DepthMetric label="Bid-side notional" value={`${formatPrice(data.bidNotional)} USDT`} /></div>
      <Card className="border-border bg-card">
        <CardHeader className="flex flex-row items-start justify-between gap-4"><div><CardTitle className="text-base">Depth balance · {data.symbol}</CardTitle><CardDescription>Top 10 levels each side, priced in USDT notional.</CardDescription></div><span className="shrink-0 font-mono text-[11px] text-muted-foreground">{formatTimestamp(data.updatedAt)}</span></CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-4 text-xs"><span className="font-mono text-primary">Bids {data.imbalancePct.toFixed(1)}%</span><span className="font-mono text-destructive">Asks {(100 - data.imbalancePct).toFixed(1)}%</span></div>
          <div className="flex h-2.5 overflow-hidden rounded-full bg-muted" aria-label={`Order book balance: bids ${data.imbalancePct.toFixed(1)} percent, asks ${(100 - data.imbalancePct).toFixed(1)} percent`} role="img"><div className="h-full bg-primary transition-[width]" style={{ width: `${Math.min(100, Math.max(0, data.imbalancePct))}%` }} /><div className="h-full bg-destructive/70 transition-[width]" style={{ width: `${Math.min(100, Math.max(0, 100 - data.imbalancePct))}%` }} /></div>
          <div className="grid gap-5 md:grid-cols-2"><DepthSide title="Bid levels" levels={data.bids} tone="bid" /><DepthSide title="Ask levels" levels={data.asks} tone="ask" /></div>
          <div className="grid gap-3 border-t border-border pt-4 sm:grid-cols-2"><p className="text-xs leading-relaxed text-muted-foreground">Largest bid wall: <span className="font-mono text-foreground">{formatPrice(data.largestBid.price)} · {formatPrice(data.largestBid.notional)} USDT</span></p><p className="text-xs leading-relaxed text-muted-foreground">Largest ask wall: <span className="font-mono text-foreground">{formatPrice(data.largestAsk.price)} · {formatPrice(data.largestAsk.notional)} USDT</span></p></div>
        </CardContent>
      </Card>
    </>
  )
}

function DepthMetric({ label, value }: { label: string; value: string }) {
  return <div className="rounded-xl border border-border bg-card px-4 py-3"><p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">{label}</p><p className="mt-2 font-mono text-sm font-semibold tabular-nums text-foreground">{value}</p></div>
}

type DepthLevel = { price: number; quantity: number; notional: number }

function DepthSide({ title, levels, tone }: { title: string; levels: DepthLevel[]; tone: 'bid' | 'ask' }) {
  const maxNotional = Math.max(...levels.map(level => level.notional), 1)
  const barColor = tone === 'bid' ? 'bg-primary/25' : 'bg-destructive/20'
  const textColor = tone === 'bid' ? 'text-primary' : 'text-destructive'
  return <div className="flex flex-col gap-2"><h3 className={`text-xs font-semibold uppercase tracking-wide ${textColor}`}>{title}</h3><ul className="flex flex-col gap-1.5">{levels.map((level, index) => <li key={`${level.price}-${index}`} className="relative grid grid-cols-[1fr_auto] items-center gap-3 overflow-hidden rounded-md px-2 py-1.5 font-mono text-[11px] tabular-nums"><span className={`absolute inset-y-0 right-0 ${barColor}`} style={{ width: `${Math.min(100, level.notional / maxNotional * 100)}%` }} aria-hidden="true" /><span className="relative text-foreground">{formatPrice(level.price)}</span><span className="relative text-muted-foreground">{formatPrice(level.quantity)}</span></li>)}</ul></div>
}

function PositionSizingPanel() {
  const [equity, setEquity] = useState('10000')
  const [riskPercent, setRiskPercent] = useState('1')
  const [direction, setDirection] = useState<'long' | 'short'>('long')
  const [entry, setEntry] = useState('')
  const [stop, setStop] = useState('')
  const [target, setTarget] = useState('')
  const balance = Number(equity)
  const riskPct = Number(riskPercent)
  const entryValue = Number(entry)
  const stopValue = Number(stop)
  const targetValue = Number(target)
  const fieldsValid = [balance, riskPct, entryValue, stopValue, targetValue].every(Number.isFinite) && balance > 0 && riskPct > 0 && riskPct <= 10 && entryValue > 0 && stopValue > 0 && targetValue > 0
  const levelsValid = direction === 'long' ? stopValue < entryValue && targetValue > entryValue : stopValue > entryValue && targetValue < entryValue
  const distance = Math.abs(entryValue - stopValue)
  const riskAmount = fieldsValid && distance > 0 ? balance * riskPct / 100 : 0
  const units = riskAmount > 0 ? riskAmount / distance : 0
  const notional = units * entryValue
  const targetProfit = units * Math.abs(targetValue - entryValue)
  const rewardRisk = riskAmount > 0 ? targetProfit / riskAmount : 0
  const resultValid = fieldsValid && levelsValid && distance > 0 && Number.isFinite(notional)

  return (
    <div className="flex flex-col gap-5">
      <ToolHeading eyebrow="Risk" title="Position sizing" description="Translate a defined stop distance into a position size. Estimates exclude fees, slippage, and leverage effects." />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(300px,0.9fr)]">
        <Card className="border-border bg-card"><CardHeader><CardTitle className="text-base">Define your risk</CardTitle><CardDescription>Risk is calculated from account equity and the entry-to-stop distance.</CardDescription></CardHeader><CardContent><div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-2"><Label htmlFor="size-equity">Account equity (USDT)</Label><Input id="size-equity" type="number" min="0.01" step="any" value={equity} onChange={event => setEquity(event.target.value)} /></div>
          <div className="flex flex-col gap-2"><Label htmlFor="size-risk">Risk per trade (%)</Label><Input id="size-risk" type="number" min="0.01" max="10" step="any" value={riskPercent} onChange={event => setRiskPercent(event.target.value)} /></div>
          <div className="flex flex-col gap-2"><Label htmlFor="size-direction">Direction</Label><select id="size-direction" value={direction} onChange={event => setDirection(event.target.value as 'long' | 'short')} className="flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"><option value="long">Long</option><option value="short">Short</option></select></div>
          <div className="flex flex-col gap-2"><Label htmlFor="size-entry">Entry price (USDT)</Label><Input id="size-entry" type="number" min="0.00000001" step="any" value={entry} onChange={event => setEntry(event.target.value)} placeholder="0.00" /></div>
          <div className="flex flex-col gap-2"><Label htmlFor="size-stop">Stop price (USDT)</Label><Input id="size-stop" type="number" min="0.00000001" step="any" value={stop} onChange={event => setStop(event.target.value)} placeholder="0.00" /></div>
          <div className="flex flex-col gap-2"><Label htmlFor="size-target">Target price (USDT)</Label><Input id="size-target" type="number" min="0.00000001" step="any" value={target} onChange={event => setTarget(event.target.value)} placeholder="0.00" /></div>
        </div></CardContent></Card>
        <Card className="border-primary/25 bg-primary/[0.04]"><CardHeader><CardTitle className="text-base">Sizing estimate</CardTitle><CardDescription>Based on the values entered. No exchange order is created.</CardDescription></CardHeader><CardContent>
          {!resultValid ? <p className="rounded-lg border border-dashed border-border bg-background/50 p-4 text-sm leading-relaxed text-muted-foreground">Enter valid values. For a long, the stop must be below entry and target above; for a short, the reverse applies. Risk is capped at 10% of equity per calculation.</p> : <div className="flex flex-col gap-4"><div className="rounded-xl border border-primary/25 bg-background p-4"><p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Estimated size</p><p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-primary">{formatPrice(units)} <span className="text-sm text-muted-foreground">units</span></p><p className="mt-1 font-mono text-xs text-muted-foreground">Approx. notional {formatPrice(notional)} USDT</p></div><div className="grid grid-cols-2 gap-3"><DepthMetric label="At-risk amount" value={`${formatPrice(riskAmount)} USDT`} /><DepthMetric label="Reward / risk" value={`${rewardRisk.toFixed(2)} : 1`} /><DepthMetric label="Target outcome" value={`${formatPrice(targetProfit)} USDT`} /><DepthMetric label="Stop distance" value={`${(distance / entryValue * 100).toFixed(2)}%`} /></div></div>}
          <p className="mt-4 text-xs leading-relaxed text-muted-foreground">This is a planning estimate, not financial advice. Fees, funding, slippage, and liquidation risk can materially change the outcome.</p>
        </CardContent></Card>
      </div>
    </div>
  )
}

function BacktestPanel() {
  const [symbol, setSymbol] = useState<string>(ADVANCED_TRADING_MARKETS[0])
  const [timeframe, setTimeframe] = useState<BacktestTimeframe>('4h')
  const [runKey, setRunKey] = useState<{ symbol: string; timeframe: BacktestTimeframe } | null>(null)
  const { data, error, isLoading, isValidating, mutate } = useSWR<BacktestResult>(
    runKey ? ['public-sma-backtest', runKey.symbol, runKey.timeframe] : null,
    ([, runSymbol, runTimeframe]) => runPublicMarketBacktest(String(runSymbol), runTimeframe as BacktestTimeframe),
    { revalidateOnFocus: false, dedupingInterval: 30_000 },
  )
  function submitBacktest() {
    if (runKey?.symbol === symbol && runKey.timeframe === timeframe) void mutate()
    else setRunKey({ symbol, timeframe })
  }

  return (
    <div className="flex flex-col gap-5">
      <ToolHeading eyebrow="Simulation" title="Strategy backtesting" description="Run a transparent 20/50 SMA crossover against recent public Binance candles with fixed fee and slippage assumptions." />
      <Card className="border-border bg-card"><CardHeader><CardTitle className="text-base">Historical test setup</CardTitle><CardDescription>Up to 500 candles. Long/short signals are evaluated on the next candle open.</CardDescription></CardHeader><CardContent><div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_180px_auto] sm:items-end">
        <div className="flex flex-col gap-2"><Label htmlFor="backtest-market">Market pair</Label><MarketSelect id="backtest-market" value={symbol} onChange={setSymbol} /></div>
        <div className="flex flex-col gap-2"><Label htmlFor="backtest-timeframe">Candle interval</Label><select id="backtest-timeframe" value={timeframe} onChange={event => setTimeframe(event.target.value as BacktestTimeframe)} className="flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"><option value="1h">1 hour</option><option value="4h">4 hours</option><option value="1d">1 day</option></select></div>
        <Button type="button" onClick={submitBacktest} disabled={isLoading || isValidating}>{isLoading || isValidating ? <LoaderCircle data-icon="inline-start" className="animate-spin" /> : <ChartNoAxesCombined data-icon="inline-start" />}Run backtest</Button>
      </div></CardContent></Card>
      {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{error.message}</p>}
      {isLoading && <p role="status" className="py-8 text-center text-sm text-muted-foreground">Loading public candle history and calculating results…</p>}
      {data && <BacktestResults data={data} />}
    </div>
  )
}

function BacktestResults({ data }: { data: BacktestResult }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><DepthMetric label="Net return" value={`${data.netReturnPct >= 0 ? '+' : ''}${data.netReturnPct.toFixed(2)}%`} /><DepthMetric label="Win rate" value={`${data.winRatePct.toFixed(1)}%`} /><DepthMetric label="Max drawdown" value={`${data.maxDrawdownPct.toFixed(2)}%`} /><DepthMetric label="Closed trades" value={String(data.trades.length)} /></div>
      <Card className="border-border bg-card"><CardHeader><CardTitle className="text-base">{data.symbol} · {data.timeframe} results</CardTitle><CardDescription>{data.strategy} · {data.candleCount} candles · {formatTimestamp(new Date(data.periodStart * 1000))} — {formatTimestamp(new Date(data.periodEnd * 1000))}</CardDescription></CardHeader><CardContent className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-x-5 gap-y-2 border-b border-border pb-4 text-xs text-muted-foreground"><span>Fee: {data.feePctPerSide}% per side</span><span>Slippage: {data.slippagePctPerSide}% per side</span><span>Profit factor: {data.profitFactor == null ? '∞' : data.profitFactor.toFixed(2)}</span></div>
        {data.trades.length === 0 ? <p className="py-5 text-center text-sm text-muted-foreground">No SMA crossovers occurred in this candle window.</p> : <div className="overflow-x-auto"><table className="w-full min-w-[620px] text-left text-xs"><thead className="text-[10px] uppercase tracking-wide text-muted-foreground"><tr><th className="px-2 py-2 font-semibold">Direction</th><th className="px-2 py-2 font-semibold">Entry</th><th className="px-2 py-2 font-semibold">Exit</th><th className="px-2 py-2 font-semibold">Net return</th><th className="px-2 py-2 font-semibold">Closed</th></tr></thead><tbody className="divide-y divide-border">{[...data.trades].reverse().slice(0, 12).map((trade, index) => <tr key={`${trade.entryTime}-${index}`}><td className="px-2 py-3 font-semibold text-foreground">{trade.direction}</td><td className="px-2 py-3 font-mono text-muted-foreground">{formatPrice(trade.entryPrice)}</td><td className="px-2 py-3 font-mono text-muted-foreground">{formatPrice(trade.exitPrice)}</td><td className={`px-2 py-3 font-mono font-semibold ${trade.netReturnPct >= 0 ? 'text-primary' : 'text-destructive'}`}>{trade.netReturnPct >= 0 ? '+' : ''}{trade.netReturnPct.toFixed(2)}%</td><td className="px-2 py-3 text-muted-foreground">{formatTimestamp(new Date(trade.exitTime * 1000))}</td></tr>)}</tbody></table></div>}
      </CardContent></Card>
      <p className="text-xs leading-relaxed text-muted-foreground">Historical simulation only; excludes funding, market impact, and latency. Past results are not predictive of future performance.</p>
    </div>
  )
}
