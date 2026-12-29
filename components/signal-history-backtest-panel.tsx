'use client'

import { useEffect, useState } from 'react'
import useSWR from 'swr'
import { Activity, Loader, Play, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import type { BacktestResult } from '@/lib/backtest'
import type { AnalysisTimeframe } from '@/lib/technical-analysis'

type SignalHistoryRow = {
  id: number
  symbol: string
  timeframe: string
  direction: 'Long' | 'Short' | 'No clear setup'
  analysisSource: string
  entry: number | null
  stopLoss: number | null
  targets: [number, number, number] | null
  reason: string
  confluenceScore: number | null
  confluenceLabel: string | null
  generatedAt: string
}

type SignalHistoryResponse = { signals: SignalHistoryRow[] }
type BacktestResponse = { result: BacktestResult; source?: string; warning?: string }

async function fetchSignals(url: string): Promise<SignalHistoryResponse> {
  const response = await fetch(url, { cache: 'no-store' })
  const payload: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const message = typeof payload === 'object' && payload !== null && 'error' in payload && typeof payload.error === 'string'
      ? payload.error
      : 'Unable to load signal history.'
    throw new Error(message)
  }
  if (typeof payload !== 'object' || payload === null || !('signals' in payload) || !Array.isArray(payload.signals)) {
    throw new Error('The signal history service returned an unreadable response.')
  }
  return payload as SignalHistoryResponse
}

function formatPrice(value: number | null) {
  return value === null ? '—' : new Intl.NumberFormat('en-US', { maximumFractionDigits: 8 }).format(value)
}

function formatPercent(value: number) {
  return `${value > 0 ? '+' : ''}${value.toFixed(2)}%`
}

function directionStyle(direction: SignalHistoryRow['direction']) {
  if (direction === 'Long') return 'border-primary/25 bg-primary/10 text-primary'
  if (direction === 'Short') return 'border-destructive/25 bg-destructive/10 text-destructive'
  return 'border-border bg-muted text-muted-foreground'
}

export function SignalHistoryBacktestPanel({
  symbol,
  timeframe,
  generatedAt,
}: {
  symbol: string
  timeframe: AnalysisTimeframe
  generatedAt: string | null
}) {
  const historyUrl = `/api/trader/signals?symbol=${encodeURIComponent(symbol)}&timeframe=${encodeURIComponent(timeframe)}`
  const { data, error, isLoading, isValidating, mutate } = useSWR(historyUrl, fetchSignals, {
    revalidateOnFocus: true,
    refreshInterval: 60_000,
  })
  const [backtest, setBacktest] = useState<BacktestResponse | null>(null)
  const [backtestError, setBacktestError] = useState<string | null>(null)
  const [runningBacktest, setRunningBacktest] = useState(false)

  useEffect(() => {
    if (generatedAt) void mutate()
  }, [generatedAt, mutate])

  async function runBacktest() {
    setRunningBacktest(true)
    setBacktestError(null)
    try {
      const response = await fetch('/api/trader/backtest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ symbol, timeframe }),
        signal: AbortSignal.timeout(30_000),
      })
      const payload: unknown = await response.json().catch(() => null)
      if (!response.ok) {
        const message = typeof payload === 'object' && payload !== null && 'error' in payload && typeof payload.error === 'string'
          ? payload.error
          : 'Unable to run this backtest.'
        throw new Error(message)
      }
      if (typeof payload !== 'object' || payload === null || !('result' in payload)) {
        throw new Error('The backtest service returned an unreadable result.')
      }
      setBacktest(payload as BacktestResponse)
    } catch (cause) {
      setBacktestError(cause instanceof Error ? cause.message : 'Unable to run this backtest.')
    } finally {
      setRunningBacktest(false)
    }
  }

  const signals = data?.signals ?? []
  const result = backtest?.result

  return (
    <section aria-label="Signal history and backtesting" className="grid gap-4 xl:grid-cols-2">
      <Card className="border-border bg-card">
        <CardHeader className="flex flex-row items-start justify-between gap-3 p-4 sm:p-5">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Activity className="size-4 text-primary" aria-hidden="true" />
              Signal history
            </CardTitle>
            <CardDescription className="mt-1">Saved analysis events for {symbol} · {timeframe}.</CardDescription>
          </div>
          <Button type="button" size="sm" variant="outline" onClick={() => void mutate()} disabled={isValidating} aria-label="Refresh signal history">
            {isValidating ? <Loader data-icon="inline-start" className="animate-spin" /> : <RefreshCw data-icon="inline-start" />}
            Refresh
          </Button>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 px-4 pb-4 pt-0 sm:px-5 sm:pb-5">
          {error && <p role="alert" className="rounded-lg border border-destructive/25 bg-destructive/10 p-3 text-sm text-destructive">{error.message}</p>}
          {isLoading && !data ? (
            <p role="status" className="py-6 text-center text-sm text-muted-foreground">Loading saved signals…</p>
          ) : signals.length ? (
            <ol className="flex max-h-96 flex-col gap-2 overflow-y-auto">
              {signals.map(signal => (
                <li key={signal.id} className="rounded-lg border border-border bg-background p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-foreground">{signal.symbol} · {signal.timeframe}</span>
                      <span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${directionStyle(signal.direction)}`}>
                        {signal.direction === 'No clear setup' ? 'Wait' : signal.direction}
                      </span>
                    </div>
                    <time className="text-xs text-muted-foreground" dateTime={signal.generatedAt}>{new Date(signal.generatedAt).toLocaleString()}</time>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs sm:grid-cols-5">
                    <span className="text-muted-foreground">Entry <strong className="font-mono text-foreground">{formatPrice(signal.entry)}</strong></span>
                    <span className="text-muted-foreground">Stop <strong className="font-mono text-foreground">{formatPrice(signal.stopLoss)}</strong></span>
                    <span className="text-muted-foreground">Targets <strong className="font-mono text-foreground">{signal.targets?.map(formatPrice).join(' / ') ?? '—'}</strong></span>
                    <span className="text-muted-foreground">Source <strong className="text-foreground">{signal.analysisSource === 'ai' ? 'AI' : 'Live'}</strong></span>
                    <span className="text-muted-foreground">Confluence <strong className="text-foreground">{signal.confluenceLabel ?? '—'}</strong></span>
                  </div>
                  <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-muted-foreground">{signal.reason}</p>
                </li>
              ))}
            </ol>
          ) : (
            <p className="rounded-lg border border-dashed border-border px-3 py-6 text-center text-sm text-muted-foreground">
              No saved signal for this chart yet. Generate an AI read to add its signal here.
            </p>
          )}
        </CardContent>
      </Card>

      <Card className="border-border bg-card">
        <CardHeader className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div>
            <CardTitle className="text-base">Historical backtest</CardTitle>
            <CardDescription className="mt-1">Test a fixed 20 / 50 SMA crossover on available {symbol} {timeframe} candles.</CardDescription>
          </div>
          <Button type="button" size="sm" onClick={() => void runBacktest()} disabled={runningBacktest} className="shrink-0">
            {runningBacktest ? <Loader data-icon="inline-start" className="animate-spin" /> : <Play data-icon="inline-start" />}
            {runningBacktest ? 'Testing…' : 'Run backtest'}
          </Button>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 px-4 pb-4 pt-0 sm:px-5 sm:pb-5">
          {backtestError && <p role="alert" className="rounded-lg border border-destructive/25 bg-destructive/10 p-3 text-sm text-destructive">{backtestError}</p>}
          {result ? (
            <>
              {backtest?.warning && <p role="status" className="rounded-lg border border-primary/20 bg-primary/5 p-3 text-xs leading-relaxed text-muted-foreground">{backtest.warning}</p>}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Metric label="Net return" value={formatPercent(result.netReturnPct)} positive={result.netReturnPct >= 0} />
                <Metric label="Win rate" value={`${result.winRatePct.toFixed(1)}%`} />
                <Metric label="Max drawdown" value={`${result.maxDrawdownPct.toFixed(2)}%`} />
                <Metric label="Trades" value={String(result.trades.length)} />
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {result.candleCount} candles · {new Date(result.periodStart * 1000).toLocaleDateString()}–{new Date(result.periodEnd * 1000).toLocaleDateString()}
                {result.profitFactor !== null ? ` · Profit factor ${result.profitFactor.toFixed(2)}` : ''}
                {backtest?.source ? ` · ${backtest.source}` : ''}
              </p>
              <p className="text-xs leading-relaxed text-muted-foreground">
                The latest fetched candle was excluded as potentially incomplete. Simulation uses next-candle open execution, 0.10% fees and 0.05% slippage per side, one position at a time, and no leverage. It excludes taxes, spread changes, funding, and provider data revisions; historical results are not a forecast.
              </p>
              {result.trades.length ? (
                <ol className="flex max-h-44 flex-col gap-1.5 overflow-y-auto">
                  {result.trades.slice(-8).reverse().map((trade, index) => (
                    <li key={`${trade.entryTime}-${index}`} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-md border border-border bg-background px-3 py-2 text-xs">
                      <span className="font-medium text-foreground">{trade.direction} · {new Date(trade.entryTime * 1000).toLocaleDateString()}</span>
                      <span className={trade.netReturnPct >= 0 ? 'font-mono text-primary' : 'font-mono text-destructive'}>{formatPercent(trade.netReturnPct)}</span>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-sm text-muted-foreground">No completed crossover trades occurred in the available candle set.</p>
              )}
            </>
          ) : (
            <div className="rounded-lg border border-dashed border-border p-3 text-xs leading-relaxed text-muted-foreground">
              Results use next-candle open execution, 0.10% fees and 0.05% slippage on each side, one position at a time, and no leverage. This simplified historical simulation is not a forecast; it excludes taxes, spread changes, funding, and provider data revisions.
            </div>
          )}
        </CardContent>
      </Card>
    </section>
  )
}

function Metric({ label, value, positive }: { label: string; value: string; positive?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-lg border border-border bg-background p-3">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className={`truncate font-mono text-sm font-semibold ${positive === undefined ? 'text-foreground' : positive ? 'text-primary' : 'text-destructive'}`}>{value}</span>
    </div>
  )
}
