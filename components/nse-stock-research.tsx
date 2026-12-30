'use client'

import useSWRMutation from 'swr/mutation'
import { Activity, AlertTriangle, Brain, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'

type Technicals = {
  candlesAvailable: number
  lastDailyClose: number | null
  sma20: number | null
  sma50: number | null
  sma200: number | null
  ema20: number | null
  ema50: number | null
  rsi14: number | null
  macd: number | null
  macdSignal: number | null
  macdHistogram: number | null
  atr14: number | null
  atr14Percent: number | null
  support20: number | null
  resistance20: number | null
  averageVolume20: number | null
  latestVolume: number | null
  relativeVolume20: number | null
  return1MonthPercent: number | null
  return3MonthPercent: number | null
  return6MonthPercent: number | null
  return1YearPercent: number | null
  high52Week: number | null
  low52Week: number | null
  lastCandleAt: string | null
}

type ResearchPayload = {
  symbol: string
  isin: string
  quote: { lastPrice: number | null; netChange: number | null; percentChange: number | null; volume: number | null } | null
  technicals: Technicals
  fundamentals: {
    profile: unknown
    keyRatios: unknown
    quarterlyIncomeStatement: unknown
    balanceSheet: unknown
    cashFlow: unknown
    shareHoldings: unknown
  }
  availableSections: string[]
  fetchedAt: string
  analysis: string | null
  analysisError: string | null
}

type DisplayEntry = { label: string; value: string | number }

function formatNumber(value: number | null | undefined, digits = 2) {
  if (value === null || value === undefined || !Number.isFinite(value)) return 'Unavailable'
  return value.toLocaleString('en-IN', { maximumFractionDigits: digits, minimumFractionDigits: digits })
}

function formatLabel(value: string) {
  return value.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim()
}

function collectEntries(value: unknown, path = '', depth = 0): DisplayEntry[] {
  if (depth > 3 || value === null || value === undefined) return []
  if (typeof value === 'number' && Number.isFinite(value)) return [{ label: formatLabel(path || 'Value'), value }]
  if (typeof value === 'string' && value.trim()) {
    return [{ label: formatLabel(path || 'Value'), value: value.length > 130 ? `${value.slice(0, 127)}…` : value }]
  }
  if (Array.isArray(value)) {
    return value.slice(0, 6).flatMap((entry, index) => collectEntries(entry, path ? `${path} · ${index + 1}` : `Period ${index + 1}`, depth + 1)).slice(0, 20)
  }
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>
    const name = [record.label, record.name, record.metric, record.period, record.fiscal_year].find(entry => typeof entry === 'string')
    const valueKey = ['value', 'amount', 'current_value', 'reported_value'].find(key => record[key] !== undefined)
    if (name && valueKey) return collectEntries(record[valueKey], String(name), depth + 1)
    return Object.entries(record).flatMap(([key, entry]) => collectEntries(entry, path ? `${path} · ${key}` : key, depth + 1)).slice(0, 20)
  }
  return []
}

function DataSection({ title, value }: { title: string; value: unknown }) {
  const entries = collectEntries(value)
  return (
    <details className="rounded-lg border border-border bg-background p-3">
      <summary className="cursor-pointer text-sm font-semibold text-foreground">{title}</summary>
      {entries.length ? (
        <dl className="mt-3 grid gap-2 sm:grid-cols-2">
          {entries.map((entry, index) => (
            <div key={`${entry.label}-${index}`} className="min-w-0 rounded-md bg-muted/50 px-2.5 py-2">
              <dt className="truncate text-xs text-muted-foreground">{entry.label}</dt>
              <dd className="mt-1 break-words text-sm font-medium text-foreground">{typeof entry.value === 'number' ? formatNumber(entry.value) : entry.value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="mt-2 text-sm text-muted-foreground">Provider data is unavailable for this section.</p>
      )}
    </details>
  )
}

async function requestStockResearch(url: string, { arg }: { arg: { symbol: string } }): Promise<ResearchPayload> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(arg),
    cache: 'no-store',
  })
  const payload: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const record = typeof payload === 'object' && payload !== null ? payload as Record<string, unknown> : null
    throw new Error(typeof record?.error === 'string' ? record.error : 'Stock research is temporarily unavailable.')
  }
  return payload as ResearchPayload
}

export function NSEStockResearch({ symbol }: { symbol: string }) {
  const { trigger, data, error, isMutating } = useSWRMutation('/api/nse/research', requestStockResearch)
  const technicals = data?.technicals
  const technicalMetrics: Array<[string, number | null, string]> = technicals ? [
    ['RSI · 14D', technicals.rsi14, ''],
    ['SMA · 20D', technicals.sma20, '₹'],
    ['SMA · 50D', technicals.sma50, '₹'],
    ['SMA · 200D', technicals.sma200, '₹'],
    ['ATR · 14D', technicals.atr14, '₹'],
    ['ATR · %', technicals.atr14Percent, '%'],
    ['EMA · 20D', technicals.ema20, '₹'],
    ['EMA · 50D', technicals.ema50, '₹'],
    ['MACD histogram', technicals.macdHistogram, ''],
    ['Relative volume', technicals.relativeVolume20, '×'],
    ['1M return', technicals.return1MonthPercent, '%'],
    ['3M return', technicals.return3MonthPercent, '%'],
    ['6M return', technicals.return6MonthPercent, '%'],
    ['1Y return', technicals.return1YearPercent, '%'],
    ['52W high', technicals.high52Week, '₹'],
    ['52W low', technicals.low52Week, '₹'],
    ['20D support', technicals.support20, '₹'],
    ['20D resistance', technicals.resistance20, '₹'],
  ] : []
  const ratioEntries = collectEntries(data?.fundamentals.keyRatios)
  const preferredRatios = ratioEntries.filter(entry => /price.*earn|p.?e|price.*book|p.?b|roe|roce|debt|dividend|earnings.*share|eps|market.*cap|margin/i.test(entry.label)).slice(0, 4)

  return (
    <section aria-labelledby="stock-research-title" className="rounded-xl border border-border bg-card">
      <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Brain className="size-4 shrink-0 text-primary" aria-hidden="true" />
            <h3 id="stock-research-title" className="font-semibold text-foreground">Full stock research · {symbol}</h3>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Upstox market history and reported fundamentals, interpreted by Claude Opus 5.6. Run on demand.</p>
        </div>
        <Button type="button" size="sm" onClick={() => void trigger({ symbol })} disabled={isMutating}>
          <RefreshCw className={isMutating ? 'animate-spin' : ''} data-icon="inline-start" aria-hidden="true" />
          {isMutating ? 'Researching…' : data ? 'Refresh research' : 'Run full research'}
        </Button>
      </div>

      <div className="flex flex-col gap-4 p-4 sm:p-5">
        {error && (
          <div role="alert" className="flex gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{error.message}{error.message.toLowerCase().includes('connect upstox') ? ' Connect the account in the dashboard’s Exchanges area, then retry.' : ''}</span>
          </div>
        )}

        {isMutating && <p role="status" className="rounded-lg border border-dashed border-border px-3 py-5 text-center text-sm text-muted-foreground">Loading NSE equity data and generating the research brief…</p>}

        {data && (
          <>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
              <span className="font-medium text-foreground">{data.symbol}</span>
              <span>ISIN {data.isin}</span>
              {data.quote?.lastPrice !== null && data.quote?.lastPrice !== undefined && <span>Last ₹{formatNumber(data.quote.lastPrice)}</span>}
              {data.quote?.percentChange !== null && data.quote?.percentChange !== undefined && <span>Day {data.quote.percentChange > 0 ? '+' : ''}{formatNumber(data.quote.percentChange)}%</span>}
              <span>Updated {new Date(data.fetchedAt).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' })} IST</span>
            </div>

            <section aria-labelledby="technical-metrics-heading">
              <div className="mb-2 flex items-center gap-2">
                <Activity className="size-4 text-primary" aria-hidden="true" />
                <h4 id="technical-metrics-heading" className="text-sm font-semibold text-foreground">Technical snapshot</h4>
                <span className="text-xs text-muted-foreground">{technicals?.candlesAvailable ?? 0} daily candles</span>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                {technicalMetrics.map(([label, value, suffix]) => (
                  <div key={label} className="min-w-0 rounded-lg border border-border bg-background p-2.5">
                    <p className="text-xs text-muted-foreground">{label}</p>
                    <p className="mt-1 truncate font-mono text-sm font-semibold text-foreground">
                      {value === null ? '—' : `${suffix === '₹' ? '₹' : ''}${formatNumber(value)}${suffix === '₹' ? '' : suffix}`}
                    </p>
                  </div>
                ))}
              </div>
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">Indicators use daily candles. RSI is a 14-period estimate; support/resistance are observed 20-session extremes, not guaranteed levels. Values requiring more history remain unavailable.</p>
            </section>

            <section aria-labelledby="fundamentals-heading" className="flex flex-col gap-2">
              <h4 id="fundamentals-heading" className="text-sm font-semibold text-foreground">Fundamental data</h4>
              {preferredRatios.length > 0 && (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {preferredRatios.map((entry, index) => (
                    <div key={`${entry.label}-${index}`} className="min-w-0 rounded-lg border border-border bg-background p-2.5">
                      <p className="truncate text-xs text-muted-foreground">{entry.label}</p>
                      <p className="mt-1 truncate font-mono text-sm font-semibold text-foreground">{typeof entry.value === 'number' ? formatNumber(entry.value) : entry.value}</p>
                    </div>
                  ))}
                </div>
              )}
              <div className="grid gap-2 md:grid-cols-2">
                <DataSection title="Company profile" value={data.fundamentals.profile} />
                <DataSection title="Key ratios" value={data.fundamentals.keyRatios} />
                <DataSection title="Quarterly income statement" value={data.fundamentals.quarterlyIncomeStatement} />
                <DataSection title="Balance sheet" value={data.fundamentals.balanceSheet} />
                <DataSection title="Cash flow" value={data.fundamentals.cashFlow} />
                <DataSection title="Shareholding pattern" value={data.fundamentals.shareHoldings} />
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">Available from source: {data.availableSections.length ? data.availableSections.join(' · ') : 'none'}. Consolidated financial statement endpoints are used when supplied by Upstox; verify provider periods and reporting units before comparing companies.</p>
            </section>

            <section aria-labelledby="ai-research-heading" className="rounded-lg border border-primary/25 bg-primary/5 p-3 sm:p-4">
              <div className="flex items-center gap-2">
                <Brain className="size-4 text-primary" aria-hidden="true" />
                <h4 id="ai-research-heading" className="text-sm font-semibold text-foreground">AI research brief</h4>
              </div>
              {data.analysis ? (
                <pre className="mt-3 whitespace-pre-wrap break-words font-sans text-sm leading-relaxed text-foreground">{data.analysis}</pre>
              ) : (
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{data.analysisError ?? 'AI analysis is not available right now. The source data and technical indicators above remain available.'}</p>
              )}
            </section>

            <p className="text-xs leading-relaxed text-muted-foreground">Research is informational, based only on returned provider data, and is not a personalized financial recommendation. Market quotes may be delayed; financial data may be incomplete or stale.</p>
          </>
        )}
      </div>
    </section>
  )
}
