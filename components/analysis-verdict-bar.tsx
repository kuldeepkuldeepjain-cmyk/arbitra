'use client'

import { useMemo } from 'react'
import useSWR from 'swr'
import { ArrowDownRight, ArrowUpRight, Loader } from 'lucide-react'
import { cn } from '@/lib/utils'
import { analyzeSmartMoney } from '@/lib/smc-analysis'
import { computeConfluence, type Confluence, type ConfluenceTone } from '@/lib/market-confluence'
import type { AnalysisTimeframe, ChartMarketData } from '@/lib/technical-analysis'
import { ALIGNMENT_TIMEFRAMES, loadAlignment, loadChart } from '@/components/market-confluence-panel'
import { formatPrice } from '@/components/trade-levels-ladder'

const toneText: Record<ConfluenceTone, string> = {
  bullish: 'text-primary',
  bearish: 'text-destructive',
  mixed: 'text-muted-foreground',
}

const toneDot: Record<ConfluenceTone, string> = {
  bullish: 'bg-primary',
  bearish: 'bg-destructive',
  mixed: 'bg-muted-foreground',
}

function timeframeName(timeframe: AnalysisTimeframe) {
  return timeframe === '1d' ? 'daily' : timeframe
}

function Tile({ label, children, footer }: { label: string; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5 rounded-lg border border-border bg-background p-3">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      {children}
      {footer && <div className="text-[11px] leading-snug text-muted-foreground">{footer}</div>}
    </div>
  )
}

export function AnalysisVerdictBar({ symbol, timeframe }: { symbol: string; timeframe: AnalysisTimeframe }) {
  const chartUrl = `/api/trader/technical-analysis?symbol=${encodeURIComponent(symbol)}&timeframe=${timeframe}`
  const { data, error, isLoading } = useSWR<ChartMarketData>(chartUrl, loadChart, { refreshInterval: 20_000, dedupingInterval: 4000 })
  const { data: alignment } = useSWR(['alignment', symbol] as const, loadAlignment, { refreshInterval: 120_000, dedupingInterval: 30_000 })

  const confluence = useMemo(
    () => (data ? computeConfluence(data.candles, analyzeSmartMoney(data.candles)) : null),
    [data],
  )

  const alignmentSummary = useMemo(() => {
    if (!alignment) return null
    const entries = ALIGNMENT_TIMEFRAMES.flatMap(item => {
      const frame = alignment.frames[item.value]
      return frame?.sufficient ? [frame as Confluence] : []
    })
    if (!entries.length) return null
    return {
      total: entries.length,
      bullish: entries.filter(entry => entry.tone === 'bullish').length,
      bearish: entries.filter(entry => entry.tone === 'bearish').length,
    }
  }, [alignment])

  if (error && !data) return null

  if (isLoading && !data) {
    return (
      <div role="status" className="flex min-h-32 items-center justify-center gap-2 rounded-xl border border-border bg-card text-sm text-muted-foreground">
        <Loader className="size-4 animate-spin text-primary" aria-hidden="true" />
        Reading {symbol} signals…
      </div>
    )
  }

  if (!data || !confluence) return null

  const latest = data.candles[data.candles.length - 1]
  const reference = data.candles.length > 20 ? data.candles[data.candles.length - 21] : data.candles[0]
  const price = data.livePrice || latest?.close || 0
  const changePercent = reference && reference.close ? ((price - reference.close) / reference.close) * 100 : null
  const up = changePercent !== null && changePercent >= 0

  const agreementText = alignmentSummary
    ? alignmentSummary.bullish === alignmentSummary.total
      ? 'every timeframe agrees on a bullish lean'
      : alignmentSummary.bearish === alignmentSummary.total
        ? 'every timeframe agrees on a bearish lean'
        : alignmentSummary.bullish > alignmentSummary.bearish
          ? `${alignmentSummary.bullish} of ${alignmentSummary.total} timeframes lean bullish`
          : alignmentSummary.bearish > alignmentSummary.bullish
            ? `${alignmentSummary.bearish} of ${alignmentSummary.total} timeframes lean bearish`
            : 'the timeframes disagree'
    : null

  const verdict = !confluence.sufficient
    ? 'There are not enough candles yet to compare signals on this timeframe.'
    : confluence.tone === 'mixed'
      ? `Signals are mixed on the ${timeframeName(timeframe)} chart, so there is no clear directional edge${agreementText ? `; ${agreementText}` : ''}.`
      : `Signals ${confluence.label.toLowerCase().includes('strong') ? 'strongly ' : ''}lean ${confluence.tone} on the ${timeframeName(timeframe)} chart${agreementText ? `, and ${agreementText}` : ''}.`

  return (
    <section aria-label={`${data.name} summary`} className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:p-5">
      <div className="flex flex-col gap-1">
        <p className="text-xs font-semibold uppercase tracking-wide text-primary">At a glance · {data.name}</p>
        <p className="text-pretty text-base font-semibold leading-snug text-foreground sm:text-lg">{verdict}</p>
      </div>

      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Tile
          label="Latest price"
          footer={changePercent !== null ? `${up ? 'Up' : 'Down'} over the last 20 candles` : undefined}
        >
          <p className="truncate font-mono text-lg font-bold tracking-tight text-foreground">{formatPrice(price, data.currency)}</p>
          {changePercent !== null && (
            <p className={cn('flex items-center gap-1 font-mono text-xs font-semibold', up ? 'text-primary' : 'text-destructive')}>
              {up ? <ArrowUpRight className="size-3.5" aria-hidden="true" /> : <ArrowDownRight className="size-3.5" aria-hidden="true" />}
              {up ? '+' : ''}{changePercent.toFixed(2)}%
            </p>
          )}
        </Tile>

        <Tile label="Signal confluence" footer="How many indicators agree">
          {confluence.sufficient ? (
            <>
              <p className={cn('text-sm font-semibold', toneText[confluence.tone])}>{confluence.label}</p>
              <p className="font-mono text-xs font-semibold text-foreground">
                Score {confluence.score > 0 ? '+' : ''}{confluence.score}
              </p>
            </>
          ) : (
            <p className="text-sm font-semibold text-muted-foreground">Building history</p>
          )}
        </Tile>

        <Tile label="Timeframes" footer={agreementText ? agreementText.charAt(0).toUpperCase() + agreementText.slice(1) : 'Comparing timeframes…'}>
          <ul className="flex flex-wrap gap-1.5" aria-label="Signal lean by timeframe">
            {ALIGNMENT_TIMEFRAMES.map(item => {
              const frame = alignment?.frames[item.value]
              const tone: ConfluenceTone | null = frame?.sufficient ? frame.tone : null
              return (
                <li key={item.value} className="flex items-center gap-1 rounded-full border border-border bg-card px-2 py-0.5 text-[11px] font-medium text-foreground">
                  <span aria-hidden="true" className={cn('size-1.5 rounded-full', tone ? toneDot[tone] : 'bg-border')} />
                  {item.label}
                  <span className="sr-only">{tone ? ` ${tone}` : ' unavailable'}</span>
                </li>
              )
            })}
          </ul>
        </Tile>

        <Tile label="Risk level" footer={confluence.atrPercent !== null ? `Typical candle moves ${confluence.atrPercent.toFixed(2)}%` : 'Volatility needs more history'}>
          <p className="text-sm font-semibold text-foreground">{confluence.volatility ? `${confluence.volatility} volatility` : 'Building history'}</p>
        </Tile>
      </div>
    </section>
  )
}
