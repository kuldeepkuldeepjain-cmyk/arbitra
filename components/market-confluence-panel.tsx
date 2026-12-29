'use client'

import { useMemo } from 'react'
import useSWR from 'swr'
import { Gauge, Layers, Loader } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import { analyzeSmartMoney } from '@/lib/smc-analysis'
import { computeConfluence, type Confluence, type ConfluenceTone } from '@/lib/market-confluence'
import type { AnalysisTimeframe, ChartMarketData } from '@/lib/technical-analysis'

export const ALIGNMENT_TIMEFRAMES: { value: AnalysisTimeframe; label: string }[] = [
  { value: '1m', label: '1m' },
  { value: '3m', label: '3m' },
  { value: '5m', label: '5m' },
  { value: '15m', label: '15m' },
  { value: '30m', label: '30m' },
  { value: '1h', label: '1h' },
  { value: '4h', label: '4h' },
  { value: '1d', label: 'Daily' },
  { value: '1w', label: 'Weekly' },
]

export async function loadChart(url: string): Promise<ChartMarketData> {
  const response = await fetch(url, { cache: 'no-store' })
  const result: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const message = typeof result === 'object' && result !== null && 'error' in result && typeof result.error === 'string'
      ? result.error
      : 'Unable to load chart data.'
    throw new Error(message)
  }
  if (typeof result !== 'object' || result === null || !('candles' in result) || !Array.isArray(result.candles)) {
    throw new Error('The market data service returned an unreadable chart.')
  }
  return result as ChartMarketData
}

type AlignmentData = {
  frames: Partial<Record<AnalysisTimeframe, Confluence>>
  failed: AnalysisTimeframe[]
}

export async function loadAlignment([, symbol]: readonly [string, string]): Promise<AlignmentData> {
  const settled = await Promise.allSettled(
    ALIGNMENT_TIMEFRAMES.map(item => loadChart(`/api/trader/technical-analysis?symbol=${encodeURIComponent(symbol)}&timeframe=${item.value}`)),
  )
  const frames: Partial<Record<AnalysisTimeframe, Confluence>> = {}
  const failed: AnalysisTimeframe[] = []
  settled.forEach((result, index) => {
    const timeframe = ALIGNMENT_TIMEFRAMES[index].value
    if (result.status !== 'fulfilled') {
      failed.push(timeframe)
      return
    }
    frames[timeframe] = computeConfluence(result.value.candles, analyzeSmartMoney(result.value.candles))
  })
  return { frames, failed }
}

const toneText: Record<ConfluenceTone, string> = {
  bullish: 'text-primary',
  bearish: 'text-destructive',
  mixed: 'text-muted-foreground',
}

const toneChip: Record<ConfluenceTone, string> = {
  bullish: 'border-primary/25 bg-primary/10 text-primary',
  bearish: 'border-destructive/25 bg-destructive/10 text-destructive',
  mixed: 'border-border bg-muted text-muted-foreground',
}

function toneForScore(score: number): ConfluenceTone {
  return score >= 0.25 ? 'bullish' : score <= -0.25 ? 'bearish' : 'mixed'
}

function CenteredBar({ value, className }: { value: number; className?: string }) {
  const percent = Math.min(100, Math.abs(value) * 50)
  return (
    <div className={cn('relative h-1.5 overflow-hidden rounded-full bg-muted', className)} aria-hidden="true">
      <span className="absolute inset-y-0 left-1/2 w-px bg-border" />
      <span
        className={cn('absolute inset-y-0 rounded-full', value >= 0 ? 'left-1/2 bg-primary' : 'right-1/2 bg-destructive')}
        style={{ width: `${percent}%` }}
      />
    </div>
  )
}

function percentText(value: number | null) {
  return value === null ? '—' : `${value.toFixed(2)}%`
}

export function MarketConfluencePanel({
  symbol,
  timeframe,
  onTimeframeChange,
}: {
  symbol: string
  timeframe: AnalysisTimeframe
  onTimeframeChange: (timeframe: AnalysisTimeframe) => void
}) {
  const chartUrl = `/api/trader/technical-analysis?symbol=${encodeURIComponent(symbol)}&timeframe=${timeframe}`
  const { data, error, isLoading, mutate } = useSWR<ChartMarketData>(chartUrl, loadChart, { refreshInterval: 20_000, dedupingInterval: 4000 })
  const { data: alignment, error: alignmentError, mutate: mutateAlignment } = useSWR(['alignment', symbol] as const, loadAlignment, { refreshInterval: 120_000, dedupingInterval: 30_000 })

  const confluence = useMemo(
    () => (data ? computeConfluence(data.candles, analyzeSmartMoney(data.candles)) : null),
    [data],
  )

  const alignmentSummary = useMemo(() => {
    if (!alignment) return null
    const entries = ALIGNMENT_TIMEFRAMES.flatMap(item => (alignment.frames[item.value]?.sufficient ? [alignment.frames[item.value] as Confluence] : []))
    if (!entries.length) return null
    return {
      total: entries.length,
      bullish: entries.filter(entry => entry.tone === 'bullish').length,
      bearish: entries.filter(entry => entry.tone === 'bearish').length,
    }
  }, [alignment])

  const alignmentDirection = alignmentSummary
    ? alignmentSummary.bullish === alignmentSummary.total
      ? 'All available timeframes lean bullish.'
      : alignmentSummary.bearish === alignmentSummary.total
        ? 'All available timeframes lean bearish.'
        : alignmentSummary.bullish > alignmentSummary.bearish
          ? `${alignmentSummary.bullish} of ${alignmentSummary.total} available timeframes lean bullish.`
          : alignmentSummary.bearish > alignmentSummary.bullish
            ? `${alignmentSummary.bearish} of ${alignmentSummary.total} available timeframes lean bearish.`
            : 'Available timeframes disagree.'
    : null
  const alignmentText = alignmentDirection
    ? alignment?.failed.length
      ? `${alignmentDirection} ${alignment.failed.length} timeframe${alignment.failed.length === 1 ? ' is' : 's are'} unavailable.`
      : alignmentDirection
    : alignment?.failed.length === ALIGNMENT_TIMEFRAMES.length
      ? 'Timeframe comparison is temporarily unavailable.'
      : alignmentError
        ? 'Timeframe comparison could not be loaded.'
        : alignment
          ? 'More candles are needed to compare timeframes.'
          : 'Comparing timeframes…'

  const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: data?.currency ?? 'USD', maximumFractionDigits: 2 })

  return (
    <div className="grid gap-4 lg:grid-cols-5">
      <Card className="border-border bg-card lg:col-span-3">
        <CardHeader className="gap-1 p-4 sm:p-5">
          <CardTitle className="flex items-center gap-2 text-lg font-semibold text-foreground">
            <Gauge className="size-5 text-primary" aria-hidden="true" />
            Signal confluence
          </CardTitle>
          <CardDescription className="leading-relaxed">
            How well trend, momentum, buying pressure, structure, and volume agree for {data?.name ?? symbol} on the selected timeframe.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4 px-4 pb-4 pt-0 sm:px-5 sm:pb-5">
          {data?.isStale && (
            <p role="status" className="rounded-lg border border-destructive/25 bg-destructive/10 p-3 text-sm text-destructive">
              Showing cached candles from {new Date(data.updatedAt).toLocaleString()} because the provider could not refresh this chart.
            </p>
          )}
          {error && data && !data.isStale && (
            <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/25 bg-destructive/10 p-3 text-sm text-destructive">
              <span>Could not refresh the latest chart data.</span>
              <Button type="button" variant="outline" size="sm" onClick={() => void mutate()}>Retry</Button>
            </div>
          )}
          {error && !data ? (
            <div role="alert" className="flex flex-col items-start gap-3 rounded-lg border border-destructive/25 bg-destructive/10 p-4 text-sm text-destructive">
              <p>{error instanceof Error ? error.message : 'Unable to load chart signals.'}</p>
              <Button type="button" variant="outline" size="sm" onClick={() => void mutate()}>Retry chart data</Button>
            </div>
          ) : isLoading && !confluence ? (
            <div role="status" className="flex min-h-40 items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader className="size-4 animate-spin text-primary" aria-hidden="true" />
              Calculating signals…
            </div>
          ) : confluence && confluence.sufficient ? (
            <>
              <div className="rounded-xl border border-border bg-background p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className={cn('text-base font-semibold', toneText[confluence.tone])}>{confluence.label}</p>
                  <span className="font-mono text-sm font-semibold text-foreground" aria-label={`Confluence score ${confluence.score} out of 100`}>
                    {confluence.score > 0 ? '+' : ''}{confluence.score}
                  </span>
                </div>
                <div
                  className="mt-3"
                  role="meter"
                  aria-label="Confluence score"
                  aria-valuemin={-100}
                  aria-valuemax={100}
                  aria-valuenow={confluence.score}
                >
                  <CenteredBar value={confluence.score / 100} className="h-2.5" />
                  <div className="mt-1.5 flex justify-between text-[10px] text-muted-foreground">
                    <span>Bearish</span><span>Mixed</span><span>Bullish</span>
                  </div>
                </div>
                <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                  {confluence.bullishCount} bullish · {confluence.neutralCount} neutral · {confluence.bearishCount} bearish factors. A high score means signals agree; it does not predict the next move.
                </p>
              </div>

              <ul className="flex flex-col gap-2">
                {confluence.factors.map(factor => {
                  const tone = factor.score === null ? 'mixed' : toneForScore(factor.score)
                  return (
                    <li key={factor.key} className="rounded-lg border border-border bg-background p-3">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-sm font-medium text-foreground">{factor.label}</span>
                        <span className={cn('rounded-full border px-2 py-0.5 text-xs font-semibold', toneChip[tone])}>{factor.reading}</span>
                      </div>
                      {factor.score !== null && <CenteredBar value={factor.score} className="mt-2.5" />}
                      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{factor.detail}</p>
                    </li>
                  )
                })}
              </ul>
            </>
          ) : (
            <p className="rounded-lg border border-border bg-background p-4 text-sm text-muted-foreground">
              More candles are needed before signals can be compared.
            </p>
          )}
        </CardContent>
      </Card>

      <div className="flex flex-col gap-4 lg:col-span-2">
        <Card className="border-border bg-card">
          <CardHeader className="gap-1 p-4 sm:p-5">
            <CardTitle className="flex items-center gap-2 text-lg font-semibold text-foreground">
              <Layers className="size-5 text-primary" aria-hidden="true" />
              Timeframe alignment
            </CardTitle>
            <CardDescription>{alignmentText}</CardDescription>
          </CardHeader>
          <CardContent className="px-4 pb-4 pt-0 sm:px-5 sm:pb-5">
            <ul className="flex flex-col gap-2">
              {ALIGNMENT_TIMEFRAMES.map(item => {
                const entry = alignment?.frames[item.value]
                const selected = item.value === timeframe
                return (
                  <li key={item.value}>
                    <button
                      type="button"
                      onClick={() => onTimeframeChange(item.value)}
                      aria-pressed={selected}
                      className={cn(
                        'flex w-full items-center gap-3 rounded-lg border bg-background p-3 text-left transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                        selected ? 'border-primary/40' : 'border-border',
                      )}
                    >
                      <span className="w-12 shrink-0 text-sm font-semibold text-foreground">{item.label}</span>
                      {entry?.sufficient ? (
                        <>
                          <CenteredBar value={entry.score / 100} className="flex-1" />
                          <span className={cn('w-28 shrink-0 text-right text-xs font-semibold', toneText[entry.tone])}>{entry.label}</span>
                        </>
                      ) : (
                        <span className="flex-1 text-xs text-muted-foreground">
                          {alignment?.failed.includes(item.value) ? 'Unavailable' : alignment ? 'More candles needed' : 'Loading…'}
                        </span>
                      )}
                    </button>
                  </li>
                )
              })}
            </ul>
            {(alignmentError || Boolean(alignment?.failed.length)) && (
              <div role="alert" className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/25 bg-destructive/10 p-3 text-sm text-destructive">
                <span>Timeframe data could not be loaded. Your selected chart remains available.</span>
                <Button type="button" variant="outline" size="sm" onClick={() => void mutateAlignment()}>Retry</Button>
              </div>
            )}
          </CardContent>
        </Card>

        {confluence?.sufficient && data && (
          <Card className="border-border bg-card">
            <CardHeader className="gap-1 p-4 sm:p-5">
              <CardTitle className="text-lg font-semibold text-foreground">Risk and range</CardTitle>
              <CardDescription>Volatility and where price sits in its recent 20-candle range.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 px-4 pb-4 pt-0 sm:px-5 sm:pb-5">
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-lg border border-border bg-background p-3">
                  <p className="text-xs text-muted-foreground">Typical candle move · ATR</p>
                  <p className="mt-1 font-mono text-sm font-semibold text-foreground">{percentText(confluence.atrPercent)}</p>
                </div>
                <div className="rounded-lg border border-border bg-background p-3">
                  <p className="text-xs text-muted-foreground">Volatility vs recent</p>
                  <p className="mt-1 text-sm font-semibold text-foreground">{confluence.volatility ?? 'Building history'}</p>
                </div>
              </div>
              {confluence.rangePosition !== null && (
                <div className="rounded-lg border border-border bg-background p-3">
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="font-medium text-muted-foreground">Position in 20-candle range</span>
                    <span className="font-mono font-semibold text-foreground">{Math.round(confluence.rangePosition * 100)}%</span>
                  </div>
                  <div className="relative h-1.5 rounded-full bg-muted" aria-hidden="true">
                    <span className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card bg-primary" style={{ left: `${confluence.rangePosition * 100}%` }} />
                  </div>
                  <div className="mt-2 flex justify-between font-mono text-[11px] text-muted-foreground">
                    <span>{currency.format(confluence.support)}</span>
                    <span>{currency.format(confluence.resistance)}</span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                    {percentText(confluence.distanceToSupportPercent)} above recent support · {percentText(confluence.distanceToResistancePercent)} below recent resistance.
                  </p>
                </div>
              )}
              {data.category === 'metal' && (
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {data.name} is priced from COMEX futures in {data.unit ?? 'USD'}. Futures can differ slightly from spot, and contract rolls can create small gaps.
                </p>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  )
}
