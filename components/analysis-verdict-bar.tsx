'use client'

import { useEffect, useMemo, useRef } from 'react'
import useSWR from 'swr'
import { ArrowDownRight, ArrowUpRight, Loader } from 'lucide-react'
import { cn } from '@/lib/utils'
import { analyzeSmartMoney } from '@/lib/smc-analysis'
import { computeConfluence, type Confluence, type ConfluenceTone } from '@/lib/market-confluence'
import { evaluateSignalQuality } from '@/lib/signal-quality'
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

export function AnalysisVerdictBar({
  symbol,
  timeframe,
  onSignal,
}: {
  symbol: string
  timeframe: AnalysisTimeframe
  onSignal?: (signal: { symbol: string; timeframe: AnalysisTimeframe; currency: string; direction: 'Bullish' | 'Bearish'; grade: string; entry: number }) => void
}) {
  const chartUrl = `/api/trader/technical-analysis?symbol=${encodeURIComponent(symbol)}&timeframe=${timeframe}`
  const { data, error, isLoading } = useSWR<ChartMarketData>(chartUrl, loadChart, { refreshInterval: 20_000, dedupingInterval: 4000 })
  const { data: alignment } = useSWR(['alignment', symbol] as const, loadAlignment, { refreshInterval: 120_000, dedupingInterval: 30_000 })

  const smartMoney = useMemo(() => (data ? analyzeSmartMoney(data.candles) : null), [data])
  const confluence = useMemo(
    () => (data ? computeConfluence(data.candles, smartMoney) : null),
    [data, smartMoney],
  )
  const signalQuality = useMemo(
    () => (confluence ? evaluateSignalQuality({ selected: confluence, frames: alignment?.frames ?? {}, smartMoney }) : null),
    [alignment, confluence, smartMoney],
  )
  const observedContext = useRef('')
  const previousSetupKey = useRef<string | null>(null)

  useEffect(() => {
    if (!data || data.symbol !== symbol || data.timeframe !== timeframe || !signalQuality) return
    const context = `${symbol}:${timeframe}`
    const actionable = signalQuality.entry !== null && (signalQuality.grade.includes('BUY') || signalQuality.grade.includes('SELL'))
    const setupKey = actionable ? `${signalQuality.direction}:${signalQuality.grade}` : null
    if (observedContext.current !== context) {
      observedContext.current = context
      previousSetupKey.current = setupKey
      return
    }
    if (setupKey && setupKey !== previousSetupKey.current) {
      onSignal?.({
        symbol,
        timeframe,
        currency: data.currency,
        direction: signalQuality.direction as 'Bullish' | 'Bearish',
        grade: signalQuality.grade,
        entry: signalQuality.entry as number,
      })
    }
    previousSetupKey.current = setupKey
  }, [data, onSignal, signalQuality, symbol, timeframe])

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
  const gradeTone = signalQuality?.grade.includes('BUY')
    ? 'text-primary'
    : signalQuality?.grade.includes('SELL')
      ? 'text-destructive'
      : 'text-muted-foreground'

  return (
    <section aria-label={`${data.name} summary`} className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:p-5">
      <div className="flex flex-col gap-1">
        <p className="text-xs font-semibold uppercase tracking-wide text-primary">At a glance · {data.name}</p>
        <p className="text-pretty text-base font-semibold leading-snug text-foreground sm:text-lg">{verdict}</p>
      </div>

      {signalQuality && (
        <section aria-label="Multi-timeframe signal quality" className="flex flex-col gap-4 rounded-xl border border-border bg-background p-4 sm:p-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Confluence assessment · {signalQuality.direction}</p>
              <h2 className={cn('mt-1 text-2xl font-bold tracking-tight', gradeTone)}>{signalQuality.grade}</h2>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Setup quality {signalQuality.score}/100 · confluence rating only, not a validated probability of profit.
              </p>
            </div>
            <div className="w-full sm:max-w-56">
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="text-muted-foreground">Weighted factor score</span>
                <span className="font-mono font-semibold text-foreground">{signalQuality.score}</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-muted" role="meter" aria-label="Signal confluence quality" aria-valuemin={0} aria-valuemax={100} aria-valuenow={signalQuality.score}>
                <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${signalQuality.score}%` }} />
              </div>
              <p className="mt-1.5 text-right text-[11px] text-muted-foreground">
                {signalQuality.alignedTimeframes}/{signalQuality.availableTimeframes} available frames align
                {signalQuality.conflictingTimeframes ? ` · ${signalQuality.conflictingTimeframes} conflict` : ''}
              </p>
            </div>
          </div>

          {signalQuality.reasons.length > 0 && (
            <ul aria-label="Signal reasoning" className="flex flex-col gap-1.5 rounded-lg border border-border bg-card p-3">
              {signalQuality.reasons.slice(0, 4).map((reason, index) => (
                <li key={`signal-reason-${index}`} className="flex gap-2 text-xs leading-relaxed text-muted-foreground">
                  <span aria-hidden="true" className="mt-1.5 size-1 shrink-0 rounded-full bg-primary" />
                  <span>{reason}</span>
                </li>
              ))}
            </ul>
          )}

          {signalQuality.entry !== null && signalQuality.stopLoss !== null && signalQuality.targets ? (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
              <Tile label="Conditional entry"><p className="font-mono text-sm font-semibold text-foreground">{formatPrice(signalQuality.entry, data.currency)}</p></Tile>
              <Tile label="Invalidation / stop"><p className="font-mono text-sm font-semibold text-destructive">{formatPrice(signalQuality.stopLoss, data.currency)}</p></Tile>
              {signalQuality.targets.map((target, index) => (
                <Tile key={`quality-target-${index + 1}`} label={`Target ${index + 1}`}><p className="font-mono text-sm font-semibold text-foreground">{formatPrice(target, data.currency)}</p></Tile>
              ))}
              {signalQuality.riskReward !== null && <Tile label="R:R to T1"><p className="font-mono text-sm font-semibold text-foreground">{signalQuality.riskReward.toFixed(2)}:1</p></Tile>}
            </div>
          ) : (
            <p className="rounded-lg border border-border bg-card p-3 text-sm leading-relaxed text-muted-foreground">
              No actionable setup is shown: the engine requires a defined structure-based entry, stop, targets, and confirmed higher-timeframe confluence.
            </p>
          )}

          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {signalQuality.factors.map(item => (
              <div key={item.key} className="rounded-lg border border-border bg-card p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-foreground">{item.label}</p>
                  <span className="font-mono text-xs font-semibold text-muted-foreground">{item.points}/{item.weight}</span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{item.detail}</p>
              </div>
            ))}
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Source: {data.source} · quote {new Date(data.marketTime * 1000).toLocaleString()}. The latest candle may still be forming; treat this read as provisional. This feed is OHLCV-only: order-book volume profile, true volume delta/CVD, open interest, funding rates, options Greeks, and validated backtests are unavailable and are not inferred.
          </p>
        </section>
      )}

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
