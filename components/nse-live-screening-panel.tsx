'use client'

import { useState } from 'react'
import useSWR from 'swr'
import { Activity, AlertTriangle, RefreshCw, TrendingDown, TrendingUp } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { NSEStockResearch } from '@/components/nse-stock-research'
import { NSEQuoteLookup } from '@/components/nse-quote-lookup'

type ScreenedStock = {
  symbol: string
  lastPrice: number | null
  change: number | null
  percentChange: number | null
  volume: number | null
  value: number | null
}

type NSEScreening = {
  gainers: ScreenedStock[]
  losers: ScreenedStock[]
  mostActiveValue: ScreenedStock[]
  mostActiveVolume: ScreenedStock[]
  fetchedAt: string
}

function isScreenedStock(value: unknown): value is ScreenedStock {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const record = value as Record<string, unknown>
  return typeof record.symbol === 'string' && ['lastPrice', 'change', 'percentChange', 'volume', 'value'].every((key) => {
    const field = record[key]
    return field === null || (typeof field === 'number' && Number.isFinite(field))
  })
}

function isNSEScreening(value: unknown): value is NSEScreening {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const record = value as Record<string, unknown>
  return typeof record.fetchedAt === 'string' && ['gainers', 'losers', 'mostActiveValue', 'mostActiveVolume'].every((key) => {
    const entries = record[key]
    return Array.isArray(entries) && entries.every(isScreenedStock)
  })
}

async function fetchNSEScreening(url: string): Promise<NSEScreening> {
  const response = await fetch(url, { cache: 'no-store' })
  const payload: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const record = typeof payload === 'object' && payload !== null ? payload as Record<string, unknown> : null
    throw new Error(typeof record?.error === 'string' ? record.error : 'NSE screening data is temporarily unavailable.')
  }
  if (!isNSEScreening(payload)) throw new Error('The NSE service returned an invalid screening response.')
  return payload
}

function formatNumber(value: number | null, digits = 2) {
  if (value === null || !Number.isFinite(value)) return '—'
  return value.toLocaleString('en-IN', { maximumFractionDigits: digits, minimumFractionDigits: digits })
}

function parseThreshold(value: string): number | null {
  if (!value.trim()) return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

function ScreeningList({ title, items, variant }: { title: string; items: ScreenedStock[]; variant: 'positive' | 'negative' | 'neutral' }) {
  const changeTone = variant === 'positive' ? 'text-primary' : variant === 'negative' ? 'text-destructive' : 'text-foreground'
  const Icon = variant === 'positive' ? TrendingUp : variant === 'negative' ? TrendingDown : Activity

  return (
    <section aria-label={title} className="rounded-lg border border-border bg-background p-4">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
        <Icon className="size-4 text-primary" aria-hidden="true" />{title}
      </h3>
      {items.length ? (
        <ul className="mt-3 flex flex-col gap-2">
          {items.slice(0, 5).map((item) => (
            <li key={item.symbol} className="flex items-center justify-between gap-3 border-t border-border pt-2.5 first:border-0 first:pt-0">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-foreground">{item.symbol}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {item.lastPrice === null ? 'Price unavailable' : `₹${formatNumber(item.lastPrice)}`}
                  {item.volume !== null ? ` · Vol ${formatNumber(item.volume, 0)}` : ''}
                </p>
              </div>
              <p className={`shrink-0 text-right font-mono text-xs ${changeTone}`}>
                {item.percentChange === null ? '—' : `${item.percentChange > 0 ? '+' : ''}${formatNumber(item.percentChange)}%`}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-xs leading-relaxed text-muted-foreground">No live entries are available for this list.</p>
      )}
    </section>
  )
}

type RankingGroup = 'gainers' | 'losers' | 'mostActiveValue' | 'mostActiveVolume'
type MarketRow = ScreenedStock & { groups: string[]; rankKeys: RankingGroup[] }
type SortField = 'percentChange' | 'change' | 'volume' | 'value'
type IntradayIdea = {
  symbol: string
  entry: number
  stopLoss: number
  target: number
  riskPercent: number
  dayChangePercent: number | null
  momentumPercent: number
  relativeVolume20: number
  vwap: number
  latestCandleAt: string
}
type IntradayScan = { ideas: IntradayIdea[]; scannedAt: string; scannedCount: number }

export function NSELiveScreeningPanel() {
  const { data, error, isLoading, isValidating, mutate } = useSWR<NSEScreening>(
    '/api/nse/screening',
    fetchNSEScreening,
    { refreshInterval: 30_000, revalidateOnFocus: true },
  )
  const [query, setQuery] = useState('')
  const [group, setGroup] = useState<'all' | RankingGroup>('all')
  const [sortField, setSortField] = useState<SortField>('percentChange')
  const [minimumMove, setMinimumMove] = useState('')
  const [maximumMove, setMaximumMove] = useState('')
  const [minimumPrice, setMinimumPrice] = useState('')
  const [maximumPrice, setMaximumPrice] = useState('')
  const [minimumVolume, setMinimumVolume] = useState('')
  const [minimumTurnover, setMinimumTurnover] = useState('')
  const [selectedSymbol, setSelectedSymbol] = useState<string | null>(null)
  const [intradayScan, setIntradayScan] = useState<IntradayScan | null>(null)
  const [intradayError, setIntradayError] = useState<string | null>(null)
  const [isScanningIntraday, setIsScanningIntraday] = useState(false)

  async function scanIntradaySetups() {
    setIsScanningIntraday(true)
    setIntradayError(null)
    setIntradayScan(null)
    try {
      const response = await fetch('/api/nse/intraday-suggestions', { method: 'POST', cache: 'no-store' })
      const payload: unknown = await response.json().catch(() => null)
      if (!response.ok) {
        const record = typeof payload === 'object' && payload !== null ? payload as Record<string, unknown> : null
        throw new Error(typeof record?.error === 'string' ? record.error : 'The intraday scan is temporarily unavailable.')
      }
      const record = typeof payload === 'object' && payload !== null ? payload as Record<string, unknown> : null
      if (!record || !Array.isArray(record.ideas) || typeof record.scannedAt !== 'string' || typeof record.scannedCount !== 'number') {
        throw new Error('The intraday scan returned an invalid response.')
      }
      setIntradayScan(payload as IntradayScan)
    } catch (error) {
      setIntradayError(error instanceof Error ? error.message : 'The intraday scan is temporarily unavailable.')
    } finally {
      setIsScanningIntraday(false)
    }
  }

  const lists = data ? [
    { title: 'Top gainers', items: data.gainers, variant: 'positive' as const },
    { title: 'Top losers', items: data.losers, variant: 'negative' as const },
    { title: 'Most active by value', items: data.mostActiveValue, variant: 'neutral' as const },
    { title: 'Most active by volume', items: data.mostActiveVolume, variant: 'neutral' as const },
  ] : []

  const groupedStocks: Array<{ key: RankingGroup; label: string; items: ScreenedStock[] }> = data ? [
    { key: 'gainers', label: 'Gainer', items: data.gainers },
    { key: 'losers', label: 'Loser', items: data.losers },
    { key: 'mostActiveValue', label: 'Active by value', items: data.mostActiveValue },
    { key: 'mostActiveVolume', label: 'Active by volume', items: data.mostActiveVolume },
  ] : []
  const rowsBySymbol = new Map<string, MarketRow>()
  for (const entry of groupedStocks) {
    for (const stock of entry.items) {
      const existing = rowsBySymbol.get(stock.symbol)
      if (existing) {
        if (!existing.groups.includes(entry.label)) existing.groups.push(entry.label)
        if (!existing.rankKeys.includes(entry.key)) existing.rankKeys.push(entry.key)
      } else {
        rowsBySymbol.set(stock.symbol, { ...stock, groups: [entry.label], rankKeys: [entry.key] })
      }
    }
  }

  const minimumMoveValue = parseThreshold(minimumMove)
  const maximumMoveValue = parseThreshold(maximumMove)
  const minimumPriceValue = parseThreshold(minimumPrice)
  const maximumPriceValue = parseThreshold(maximumPrice)
  const minimumVolumeValue = parseThreshold(minimumVolume)
  const minimumTurnoverValue = parseThreshold(minimumTurnover)
  const filteredStocks = Array.from(rowsBySymbol.values())
    .filter(stock => group === 'all' || stock.rankKeys.includes(group))
    .filter(stock => stock.symbol.toLowerCase().includes(query.trim().toLowerCase()))
    .filter(stock => minimumMoveValue === null || (stock.percentChange !== null && stock.percentChange >= minimumMoveValue))
    .filter(stock => maximumMoveValue === null || (stock.percentChange !== null && stock.percentChange <= maximumMoveValue))
    .filter(stock => minimumPriceValue === null || (stock.lastPrice !== null && stock.lastPrice >= minimumPriceValue))
    .filter(stock => maximumPriceValue === null || (stock.lastPrice !== null && stock.lastPrice <= maximumPriceValue))
    .filter(stock => minimumVolumeValue === null || (stock.volume !== null && stock.volume >= minimumVolumeValue))
    .filter(stock => minimumTurnoverValue === null || (stock.value !== null && stock.value >= minimumTurnoverValue))
    .sort((left, right) => (right[sortField] ?? Number.NEGATIVE_INFINITY) - (left[sortField] ?? Number.NEGATIVE_INFINITY))

  return (
    <div className="flex flex-col gap-4">
      <section aria-labelledby="nse-screening-title" className="rounded-xl border border-border bg-card">
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div>
            <div className="flex items-center gap-2">
              <Activity className="size-4 text-primary" aria-hidden="true" />
              <h2 id="nse-screening-title" className="font-semibold text-foreground">Live NSE stock lists</h2>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Exchange-provided gainers, losers, and activity lists via Jugaad Data. The filters below refine these rankings; they are not a full-universe scan or generated strategy signals.</p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={() => void mutate()} disabled={isValidating}>
            <RefreshCw className={isValidating ? 'animate-spin' : ''} data-icon="inline-start" aria-hidden="true" />
            Refresh screen
          </Button>
        </div>

        <div className="flex flex-col gap-3 p-4 sm:p-5">
          <NSEQuoteLookup onAnalyze={setSelectedSymbol} />
          {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">{error.message}</p>}
          {isLoading && !data ? (
            <p role="status" className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">Loading the latest NSE market lists…</p>
          ) : data ? (
            <>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {lists.map((list) => <ScreeningList key={list.title} {...list} />)}
              </div>
              <section aria-labelledby="intraday-ideas-title" className="flex flex-col gap-3 rounded-lg border border-primary/25 bg-primary/5 p-3 sm:p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <Activity className="size-4 text-primary" aria-hidden="true" />
                      <h3 id="intraday-ideas-title" className="text-sm font-semibold text-foreground">Intraday momentum watch</h3>
                    </div>
                    <p className="mt-1 max-w-3xl text-xs leading-relaxed text-muted-foreground">On-demand scan of today&apos;s NSE gainers and liquid names. Candidates need fresh 5-minute candles, aligned EMAs, price above VWAP, at least 0.15% 15-minute momentum, and 1.25× relative volume, with modeled entry-to-stop risk between 0.25% and 1.5%.</p>
                  </div>
                  <Button type="button" variant="outline" size="sm" onClick={() => void scanIntradaySetups()} disabled={isScanningIntraday}>
                    <RefreshCw className={isScanningIntraday ? 'animate-spin' : ''} data-icon="inline-start" aria-hidden="true" />
                    {isScanningIntraday ? 'Scanning…' : intradayScan ? 'Refresh scan' : 'Scan intraday setups'}
                  </Button>
                </div>
                {intradayError && (
                  <div role="alert" className="flex gap-2 rounded-md border border-destructive/30 bg-destructive/5 p-2.5 text-xs text-destructive">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    <span>{intradayError}{intradayError.toLowerCase().includes('connect upstox') || intradayError.toLowerCase().includes('reconnect upstox') ? ' Connect or reconnect Upstox in the dashboard, then retry.' : ''}</span>
                  </div>
                )}
                {isScanningIntraday && <p role="status" className="text-xs text-muted-foreground">Checking fresh intraday candles and calculating risk levels…</p>}
                {intradayScan && intradayScan.ideas.length > 0 && (
                  <ul className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
                    {intradayScan.ideas.map(idea => (
                      <li key={idea.symbol} className="rounded-md border border-border bg-card p-3">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="font-semibold text-foreground">{idea.symbol}</p>
                            <p className="mt-0.5 text-xs text-muted-foreground">Long watch · day {idea.dayChangePercent === null ? '—' : `+${formatNumber(idea.dayChangePercent)}%`}</p>
                          </div>
                          <span className="rounded-full bg-primary/10 px-2 py-1 text-xs font-medium text-primary">1.5R plan</span>
                        </div>
                        <dl className="mt-3 grid grid-cols-3 gap-2">
                          <div><dt className="text-xs text-muted-foreground">Entry</dt><dd className="mt-0.5 font-mono text-xs font-medium text-foreground">₹{formatNumber(idea.entry)}</dd></div>
                          <div><dt className="text-xs text-muted-foreground">Stop</dt><dd className="mt-0.5 font-mono text-xs font-medium text-destructive">₹{formatNumber(idea.stopLoss)}</dd></div>
                          <div><dt className="text-xs text-muted-foreground">Target</dt><dd className="mt-0.5 font-mono text-xs font-medium text-primary">₹{formatNumber(idea.target)}</dd></div>
                        </dl>
                        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">15m momentum +{formatNumber(idea.momentumPercent)}% · RVOL {formatNumber(idea.relativeVolume20)}× · {formatNumber(idea.riskPercent)}% modeled risk</p>
                      </li>
                    ))}
                  </ul>
                )}
                {intradayScan && intradayScan.ideas.length === 0 && !isScanningIntraday && (
                  <p role="status" className="rounded-md border border-dashed border-border bg-card/50 px-3 py-4 text-center text-sm text-muted-foreground">No fresh candidates met the scan rules. Nothing is suggested when intraday data is stale or the trend and risk checks do not align.</p>
                )}
                {intradayScan && <p className="text-xs leading-relaxed text-muted-foreground">Scanned {intradayScan.scannedCount} names · {new Date(intradayScan.scannedAt).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' })} IST. Stop uses the lower of the recent 30-minute low or 0.8× 5-minute ATR; target is 1.5R. Levels are estimates, not guaranteed execution prices or personalized financial advice.</p>}
              </section>
              <section aria-labelledby="advanced-screener-title" className="flex flex-col gap-3 rounded-lg border border-border bg-background p-3 sm:p-4">
                <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
                  <div>
                    <h3 id="advanced-screener-title" className="text-sm font-semibold text-foreground">Advanced market screen</h3>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Filter and sort today’s live-ranked names; choose a stock to load historical technicals and company fundamentals.</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span aria-live="polite" className="text-xs text-muted-foreground">{filteredStocks.length} matches</span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setQuery('')
                        setGroup('all')
                        setSortField('percentChange')
                        setMinimumMove('')
                        setMaximumMove('')
                        setMinimumPrice('')
                        setMaximumPrice('')
                        setMinimumVolume('')
                        setMinimumTurnover('')
                      }}
                    >
                      Clear filters
                    </Button>
                  </div>
                </div>

                <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
                  <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                    Search symbol
                    <input value={query} onChange={event => setQuery(event.target.value)} placeholder="e.g. INFY" className="h-9 rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring" />
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                    Ranking group
                    <select value={group} onChange={event => setGroup(event.target.value as 'all' | RankingGroup)} className="h-9 rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      <option value="all">All live lists</option>
                      <option value="gainers">Top gainers</option>
                      <option value="losers">Top losers</option>
                      <option value="mostActiveValue">Active by value</option>
                      <option value="mostActiveVolume">Active by volume</option>
                    </select>
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                    Sort by
                    <select value={sortField} onChange={event => setSortField(event.target.value as SortField)} className="h-9 rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      <option value="percentChange">Day change %</option>
                      <option value="change">Day change ₹</option>
                      <option value="volume">Volume</option>
                      <option value="value">Turnover</option>
                    </select>
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                    Minimum day change (%)
                    <input type="number" step="0.1" value={minimumMove} onChange={event => setMinimumMove(event.target.value)} placeholder="No minimum" className="h-9 rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring" />
                  </label>
                </div>

                <details open className="rounded-md border border-border bg-card/50 p-3">
                  <summary className="cursor-pointer text-sm font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    Price, movement, and liquidity filters
                  </summary>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                    <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                      Maximum day change (%)
                      <input type="number" step="0.1" value={maximumMove} onChange={event => setMaximumMove(event.target.value)} placeholder="No maximum" className="h-9 rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring" />
                    </label>
                    <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                      Minimum price (₹)
                      <input type="number" min="0" step="any" value={minimumPrice} onChange={event => setMinimumPrice(event.target.value)} placeholder="No minimum" className="h-9 rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring" />
                    </label>
                    <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                      Maximum price (₹)
                      <input type="number" min="0" step="any" value={maximumPrice} onChange={event => setMaximumPrice(event.target.value)} placeholder="No maximum" className="h-9 rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring" />
                    </label>
                    <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                      Minimum volume (shares)
                      <input type="number" min="0" step="1" value={minimumVolume} onChange={event => setMinimumVolume(event.target.value)} placeholder="No minimum" className="h-9 rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring" />
                    </label>
                    <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                      Minimum turnover (₹)
                      <input type="number" min="0" step="any" value={minimumTurnover} onChange={event => setMinimumTurnover(event.target.value)} placeholder="No minimum" className="h-9 rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring" />
                    </label>
                  </div>
                </details>

                <div className="overflow-x-auto rounded-md border border-border">
                  <table className="w-full min-w-[680px] text-left text-sm">
                    <thead className="bg-muted/60 text-xs text-muted-foreground">
                      <tr>
                        <th scope="col" className="px-3 py-2.5 font-medium">Stock</th>
                        <th scope="col" className="px-3 py-2.5 font-medium">LTP</th>
                        <th scope="col" className="px-3 py-2.5 font-medium">Day change</th>
                        <th scope="col" className="px-3 py-2.5 font-medium">Volume</th>
                        <th scope="col" className="px-3 py-2.5 font-medium">Turnover</th>
                        <th scope="col" className="px-3 py-2.5 text-right font-medium">Research</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {filteredStocks.map(stock => (
                        <tr key={stock.symbol} className="bg-card">
                          <th scope="row" className="px-3 py-2.5 font-medium text-foreground">
                            <span className="block">{stock.symbol}</span>
                            <span className="mt-0.5 block max-w-56 truncate text-xs font-normal text-muted-foreground">{stock.groups.join(' · ')}</span>
                          </th>
                          <td className="px-3 py-2.5 font-mono text-xs text-foreground">{stock.lastPrice === null ? '—' : `₹${formatNumber(stock.lastPrice)}`}</td>
                          <td className={`px-3 py-2.5 font-mono text-xs ${stock.percentChange !== null && stock.percentChange < 0 ? 'text-destructive' : 'text-primary'}`}>
                            {stock.percentChange === null ? '—' : `${stock.percentChange > 0 ? '+' : ''}${formatNumber(stock.percentChange)}%`}
                          </td>
                          <td className="px-3 py-2.5 font-mono text-xs text-foreground">{formatNumber(stock.volume, 0)}</td>
                          <td className="px-3 py-2.5 font-mono text-xs text-foreground">{stock.value === null ? '—' : `₹${formatNumber(stock.value, 0)}`}</td>
                          <td className="px-3 py-2.5 text-right">
                            <Button type="button" variant="outline" size="sm" onClick={() => setSelectedSymbol(stock.symbol)} aria-label={`Research ${stock.symbol}`}>Analyze</Button>
                          </td>
                        </tr>
                      ))}
                      {!filteredStocks.length && <tr><td colSpan={6} className="px-3 py-8 text-center text-sm text-muted-foreground">No stocks match these filters in the current live lists.</td></tr>}
                    </tbody>
                  </table>
                </div>
              </section>
              <p className="text-xs text-muted-foreground">Source: NSE via Jugaad Data · fetched {new Date(data.fetchedAt).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' })} IST · rankings refresh every 30 seconds.</p>
            </>
          ) : !error ? (
            <p role="status" className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">Waiting for the live NSE feed…</p>
          ) : null}
        </div>
      </section>

      {selectedSymbol && <NSEStockResearch key={selectedSymbol} symbol={selectedSymbol} />}
    </div>
  )
}
