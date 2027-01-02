'use client'

import { useEffect, useMemo, useState } from 'react'
import useSWR from 'swr'
import { Activity, ArrowDownRight, ArrowUpRight, BrainCircuit, Check, Copy, Loader, MessageCircle, MessageSquareText, Play, Sparkles } from 'lucide-react'
import { Button, buttonVariants } from '@/components/ui/button'
import { TechnicalCandlestickChart } from '@/components/technical-candlestick-chart'
import { ALIGNMENT_TIMEFRAMES, loadAlignment, loadChart } from '@/components/market-confluence-panel'
import { analyzeSmartMoney } from '@/lib/smc-analysis'
import { computeConfluence } from '@/lib/market-confluence'
import type { AnalysisDepth, AnalysisFocus, AnalysisOptions, AiReport } from '@/components/ai-chart-read-card'
import type { AnalysisTimeframe, TechnicalAnalysisSnapshot, TechnicalAsset } from '@/lib/technical-analysis'

type ChartIndicatorSettings = {
  volume: boolean
  sma20: boolean
  sma50: boolean
  ema20: boolean
  bollinger: boolean
}

const focusOptions: { value: AnalysisFocus; label: string; description: string }[] = [
  { value: 'balanced', label: 'Balanced', description: 'Full evidence review' },
  { value: 'momentum', label: 'Momentum', description: 'Trend and participation' },
  { value: 'levels', label: 'Structure', description: 'Key levels and price action' },
  { value: 'risk', label: 'Risk', description: 'Volatility and invalidation' },
]

const indicatorOptions: { key: keyof ChartIndicatorSettings; label: string; detail: string }[] = [
  { key: 'volume', label: 'Volume', detail: 'Activity per candle' },
  { key: 'sma20', label: 'SMA 20', detail: 'Short trend' },
  { key: 'sma50', label: 'SMA 50', detail: 'Base trend' },
  { key: 'ema20', label: 'EMA 20', detail: 'Responsive average' },
  { key: 'bollinger', label: 'Bollinger bands', detail: 'Price range' },
]

function formatCurrency(value: number, currency: string) {
  return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value)
}

function pulseTone(tone: 'bullish' | 'bearish' | 'mixed') {
  if (tone === 'bullish') return 'border-primary/25 bg-primary/10 text-primary'
  if (tone === 'bearish') return 'border-secondary/30 bg-secondary/10 text-secondary'
  return 'border-border bg-muted text-muted-foreground'
}

function AnalysisSwitch({
  label,
  detail,
  checked,
  onChange,
}: {
  label: string
  detail: string
  checked: boolean
  onChange: () => void
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={onChange}
      className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-2 py-2 text-left transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className="min-w-0">
        <span className="block text-sm font-medium text-foreground">{label}</span>
        <span className="block text-xs text-muted-foreground">{detail}</span>
      </span>
      <span className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${checked ? 'bg-primary' : 'bg-muted-foreground/40'}`} aria-hidden="true">
        <span className={`absolute top-0.5 size-4 rounded-full bg-card-foreground transition-transform ${checked ? 'translate-x-4' : 'translate-x-0.5'}`} />
      </span>
    </button>
  )
}

function TickerItem({ asset, selected, onSelect }: { asset: TechnicalAsset; selected: boolean; onSelect: () => void }) {
  const positive = asset.dailyChangePercent >= 0
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={`flex shrink-0 items-center gap-3 rounded-lg border px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${selected ? 'border-primary/40 bg-primary/10' : 'border-border bg-card hover:border-primary/25'}`}
    >
      <span className="min-w-0">
        <span className="block text-xs font-semibold text-foreground">{asset.symbol}</span>
        <span className="mt-0.5 block font-mono text-xs tabular-nums text-muted-foreground">{formatCurrency(asset.price, asset.currency)}</span>
      </span>
      <span className={`font-mono text-xs font-semibold tabular-nums ${positive ? 'text-primary' : 'text-secondary'}`}>
        {positive ? '+' : ''}{asset.dailyChangePercent.toFixed(2)}%
      </span>
    </button>
  )
}

export function AiTechnicalAnalysisWorkspace({
  symbol,
  timeframe,
  snapshot,
  report,
  generating,
  error,
  onSymbolChange,
  onTimeframeChange,
  onGenerate,
}: {
  symbol: string
  timeframe: AnalysisTimeframe
  snapshot?: TechnicalAnalysisSnapshot
  report: AiReport | null
  generating: boolean
  error: string | null
  onSymbolChange: (symbol: string) => void
  onTimeframeChange: (timeframe: AnalysisTimeframe) => void
  onGenerate: (options: AnalysisOptions) => void
}) {
  const [focus, setFocus] = useState<AnalysisFocus>('balanced')
  const [depth, setDepth] = useState<AnalysisDepth>('deep')
  const [indicators, setIndicators] = useState<ChartIndicatorSettings>({
    volume: true,
    sma20: true,
    sma50: true,
    ema20: false,
    bollinger: false,
  })
  const [shareCopyFeedback, setShareCopyFeedback] = useState<'copied' | 'failed' | null>(null)

  useEffect(() => {
    if (shareCopyFeedback === null) return
    const timeout = window.setTimeout(() => setShareCopyFeedback(null), 2200)
    return () => window.clearTimeout(timeout)
  }, [shareCopyFeedback])

  const chartUrl = `/api/trader/technical-analysis?symbol=${encodeURIComponent(symbol)}&timeframe=${timeframe}`
  const { data: chartData, isLoading: chartLoading } = useSWR(chartUrl, loadChart, {
    refreshInterval: 20_000,
    revalidateOnFocus: true,
    dedupingInterval: 4000,
  })
  const { data: alignment } = useSWR(['alignment', symbol] as const, loadAlignment, {
    refreshInterval: 120_000,
    dedupingInterval: 30_000,
  })

  const confluence = useMemo(
    () => chartData ? computeConfluence(chartData.candles, analyzeSmartMoney(chartData.candles)) : null,
    [chartData],
  )
  const asset = snapshot?.assets.find(item => item.symbol === symbol)
  const tradePlan = report?.tradeSignal ?? asset?.tradePlan
  const tradeDirection = tradePlan ? ('direction' in tradePlan ? tradePlan.direction : tradePlan.bias) : null
  const currency = chartData?.currency ?? asset?.currency ?? 'USD'
  const score = confluence?.sufficient ? confluence.score : 0
  const gaugePosition = `${Math.max(0, Math.min(100, (score + 100) / 2))}%`
  const priceFormat = (value: number | null | undefined) => value == null ? '—' : formatCurrency(value, currency)
  const tickerAssets = snapshot?.assets ?? []
  const shareableTargets = report?.tradeSignal.targets?.map((target, index) => ({ target, index })).filter(({ target }) => Number.isFinite(target)) ?? []
  const canShareSignal = Boolean(
    report &&
    report.symbol === symbol &&
    report.timeframe === timeframe &&
    report.tradeSignal.direction !== 'No clear setup' &&
    report.tradeSignal.entry !== null &&
    Number.isFinite(report.tradeSignal.entry) &&
    report.tradeSignal.stopLoss !== null &&
    Number.isFinite(report.tradeSignal.stopLoss) &&
    shareableTargets.length > 0,
  )
  const signalMessage = canShareSignal && report
    ? [
        'AI TRADE SCENARIO',
        `${report.symbol} · ${report.timeframe} · ${report.tradeSignal.direction.toUpperCase()}`,
        '',
        `Entry: ${priceFormat(report.tradeSignal.entry)}`,
        `Stop loss (SL): ${priceFormat(report.tradeSignal.stopLoss)}`,
        'Targets:',
        ...shareableTargets.map(({ target, index }) => `T${index + 1}: ${priceFormat(target)}`),
        '',
        `Setup context: ${report.tradeSignal.reason}`,
        '',
        'Informational only, not financial advice. Verify levels and risk before acting.',
      ].join('\n')
    : ''

  function toggleIndicator(key: keyof ChartIndicatorSettings) {
    setIndicators(current => ({ ...current, [key]: !current[key] }))
  }

  async function copySignalMessage() {
    if (!signalMessage) return
    try {
      await navigator.clipboard.writeText(signalMessage)
      setShareCopyFeedback('copied')
    } catch {
      setShareCopyFeedback('failed')
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <section aria-label="Market ticker" className="overflow-hidden rounded-xl border border-border bg-card p-2.5">
        <div className="mb-2 flex items-center justify-between gap-2 px-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Market watch</p>
          <p className="text-[11px] text-muted-foreground">Daily change · {snapshot?.timeframe ?? 'market snapshot'}</p>
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
          {tickerAssets.map(item => (
            <TickerItem key={item.symbol} asset={item} selected={item.symbol === symbol} onSelect={() => onSymbolChange(item.symbol)} />
          ))}
          {!tickerAssets.length && <span role="status" className="px-2 py-3 text-xs text-muted-foreground">Loading market watch…</span>}
        </div>
      </section>

      <section aria-label="Selected analysis context" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/20 bg-primary/[0.04] px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-primary/20 bg-primary/10 text-primary"><Activity className="size-4" aria-hidden="true" /></span>
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Selected market</p>
            <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <span className="font-mono text-sm font-bold tabular-nums text-foreground">{symbol}</span>
              <span className="font-mono text-sm font-semibold tabular-nums text-foreground">{priceFormat(asset?.price)}</span>
              {asset && <span className={`font-mono text-xs font-semibold tabular-nums ${asset.dailyChangePercent >= 0 ? 'text-primary' : 'text-secondary'}`}>{asset.dailyChangePercent >= 0 ? '+' : ''}{asset.dailyChangePercent.toFixed(2)}%</span>}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-md border border-border bg-background px-2.5 py-1 font-mono text-xs font-semibold tabular-nums text-foreground">{timeframe}</span>
          <span className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium ${report ? 'border-primary/25 bg-primary/10 text-primary' : 'border-border bg-background text-muted-foreground'}`}>
            <span className={`size-1.5 rounded-full ${report ? 'bg-primary' : chartLoading ? 'bg-muted-foreground animate-pulse' : 'bg-muted-foreground'}`} />
            {report ? `AI synthesis · ${new Date(report.generatedAt).toLocaleTimeString()}` : chartLoading ? 'Loading chart data' : 'Ready to synthesize'}
          </span>
        </div>
      </section>

      <section aria-labelledby="ai-brief-title" className="rounded-xl border border-primary/25 bg-card p-4 sm:p-5">
        <div className="flex flex-col items-stretch gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-primary/20 bg-primary/10 text-primary"><Sparkles className="size-4" aria-hidden="true" /></span>
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-primary">AI analysis</p>
              <h2 id="ai-brief-title" className="mt-0.5 text-base font-semibold text-foreground">{report ? `${symbol} market brief` : 'Build your market brief'}</h2>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                {report ? `${report.focus === 'levels' ? 'Structure' : report.focus === 'risk' ? 'Risk' : report.focus === 'momentum' ? 'Momentum' : 'Balanced'} review · ${report.depth === 'quick' ? 'Quick' : 'Deep'} · ${new Date(report.generatedAt).toLocaleString()}` : 'Synthesize price action, chart structure, and risk for the selected market.'}
              </p>
            </div>
          </div>
          <Button type="button" size="sm" onClick={() => onGenerate({ focus, depth })} disabled={generating} className="w-full shrink-0 sm:w-auto">
            {generating ? <Loader data-icon="inline-start" className="animate-spin" /> : <Sparkles data-icon="inline-start" />}
            {generating ? 'Analyzing…' : report ? 'Refresh brief' : 'Run AI analysis'}
          </Button>
        </div>

        {report ? (
          <div className="mt-4 grid gap-4 border-t border-border pt-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(320px,0.85fr)] xl:gap-6" aria-live="polite">
            <div className="flex min-w-0 flex-col gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${report.tradeSignal.direction === 'Long' ? 'border-primary/25 bg-primary/10 text-primary' : report.tradeSignal.direction === 'Short' ? 'border-destructive/25 bg-destructive/10 text-destructive' : 'border-border bg-muted text-muted-foreground'}`}>
                  {report.tradeSignal.direction === 'No clear setup' ? 'No clear setup' : `${report.tradeSignal.direction} scenario`}
                </span>
                <span className="rounded-full border border-border bg-background px-2.5 py-1 text-xs font-medium text-muted-foreground">{report.source === 'ai' ? 'AI-generated' : 'Live-data fallback'}</span>
                {report.confluence && <span className="rounded-full border border-border bg-background px-2.5 py-1 text-xs font-medium text-muted-foreground">{report.confluence.label} confluence · {report.confluence.score > 0 ? '+' : ''}{report.confluence.score}</span>}
              </div>
              <div className="flex flex-col gap-1">
                <h3 className="text-xs font-semibold text-foreground">Signal rationale</h3>
                <p className="text-sm leading-relaxed text-foreground xl:max-w-2xl xl:text-base xl:leading-7">{report.tradeSignal.reason}</p>
              </div>
              {report.warning && <p role="status" className="rounded-lg border border-secondary/25 bg-secondary/10 px-3 py-2.5 text-xs leading-relaxed text-foreground">{report.warning}</p>}
            </div>

            <section aria-label="Conditional price levels" className="min-w-0 rounded-lg border border-border bg-background p-3 sm:p-4">
              <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <h3 className="text-xs font-semibold text-foreground">Conditional price map</h3>
                <p className="text-[10px] leading-relaxed text-muted-foreground">Reference only · no orders placed</p>
              </div>
              {report.tradeSignal.entry !== null && report.tradeSignal.stopLoss !== null && report.tradeSignal.targets ? (
                <dl className="flex flex-col divide-y divide-border">
                  {[
                    ['Conditional entry', report.tradeSignal.entry],
                    ['Invalidation', report.tradeSignal.stopLoss],
                    ['Target 1', report.tradeSignal.targets[0]],
                  ].map(([label, value], index) => (
                    <div key={label} className="flex items-center justify-between gap-4 py-2.5 first:pt-1 last:pb-1 xl:py-3">
                      <dt className="text-xs leading-relaxed text-muted-foreground">{label}</dt>
                      <dd className={`min-w-0 truncate text-right font-mono text-sm font-semibold tabular-nums ${index === 1 ? 'text-destructive' : 'text-foreground'}`}>{priceFormat(typeof value === 'number' ? value : null)}</dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="text-xs leading-relaxed text-muted-foreground">No conditional price levels were produced for this read. Review the full synthesis before drawing conclusions.</p>
              )}
            </section>
            {canShareSignal && (
              <section aria-labelledby="share-signal-title" className="min-w-0 rounded-lg border border-border bg-background p-3 sm:p-4 xl:col-span-2">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h3 id="share-signal-title" className="text-xs font-semibold text-foreground">Share this setup</h3>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Send or copy the signal with its entry, stop loss, and targets.</p>
                  </div>
                  <div role="group" aria-label="Share signal" className="flex flex-wrap gap-2">
                    <a href={`https://wa.me/?text=${encodeURIComponent(signalMessage)}`} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
                      <MessageCircle data-icon="inline-start" aria-hidden="true" />WhatsApp
                    </a>
                    <a href={`sms:?body=${encodeURIComponent(signalMessage)}`} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
                      <MessageSquareText data-icon="inline-start" aria-hidden="true" />SMS
                    </a>
                    <Button type="button" variant="outline" size="sm" onClick={() => void copySignalMessage()}>
                      {shareCopyFeedback === 'copied' ? <Check data-icon="inline-start" aria-hidden="true" /> : <Copy data-icon="inline-start" aria-hidden="true" />}
                      {shareCopyFeedback === 'copied' ? 'Copied' : 'Copy message'}
                    </Button>
                  </div>
                </div>
                <pre className="mt-3 max-h-48 overflow-y-auto whitespace-pre-wrap break-words rounded-md border border-border bg-card p-3 font-sans text-xs leading-relaxed text-muted-foreground">{signalMessage}</pre>
                {shareCopyFeedback === 'copied' && <p role="status" className="mt-2 text-xs text-primary">Message copied to clipboard.</p>}
                {shareCopyFeedback === 'failed' && <p role="status" className="mt-2 text-xs text-muted-foreground">Clipboard access was unavailable. Select the message above to copy it.</p>}
              </section>
            )}
          </div>
        ) : (
          <div className="mt-4 flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="max-w-2xl text-xs leading-relaxed text-muted-foreground">
              {confluence?.sufficient ? `Chart signals currently lean ${confluence.tone}; this is technical confluence, not an AI recommendation. Run a synthesis for a contextual review.` : chartLoading ? 'Loading chart evidence. You can start a synthesis once the selected market context is ready.' : 'No AI report yet. Run a synthesis to review the available evidence; no orders are placed.'}
            </p>
            <span className="shrink-0 self-start rounded-full border border-border bg-background px-2.5 py-1 text-xs font-medium text-muted-foreground sm:self-auto">{chartLoading ? 'Chart loading' : 'No report yet'}</span>
          </div>
        )}
      </section>

      <div className="grid items-start gap-3 xl:grid-cols-[240px_minmax(0,1fr)] 2xl:grid-cols-[260px_minmax(0,1fr)_320px]">
        <aside aria-label="AI model and indicator configuration" className="flex flex-col gap-3">
          <section className="rounded-xl border border-border bg-card p-4">
            <div className="flex items-start gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-primary/20 bg-primary/10 text-primary"><BrainCircuit className="size-4" aria-hidden="true" /></span>
              <div>
                <h2 className="text-sm font-semibold text-foreground">Synthesis controls</h2>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Configure an evidence-first market review</p>
              </div>
            </div>
            <div className="mt-4 rounded-lg border border-border bg-background px-3 py-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Synthesis engine</p>
              <div className="mt-1.5 flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-foreground">Technical AI</span>
                <span className="rounded-full border border-primary/25 bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">Managed</span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Price action · trend · structure · risk</p>
            </div>

            <fieldset className="mt-4">
              <legend className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Analysis focus</legend>
              <div className="mt-2 flex flex-col gap-1">
                {focusOptions.map(option => (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={focus === option.value}
                    onClick={() => setFocus(option.value)}
                    disabled={generating}
                    className={`flex min-h-12 items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${focus === option.value ? 'border-primary/35 bg-primary/10' : 'border-transparent hover:bg-muted'}`}
                  >
                    <span className="min-w-0"><span className="block text-sm font-medium text-foreground">{option.label}</span><span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">{option.description}</span></span>
                    {focus === option.value && <Sparkles className="size-3.5 shrink-0 text-primary" aria-hidden="true" />}
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset className="mt-4">
              <legend className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Report depth</legend>
              <div className="mt-2 grid grid-cols-2 gap-1 rounded-lg border border-border bg-background p-1">
                {(['quick', 'deep'] as const).map(option => (
                  <button key={option} type="button" aria-pressed={depth === option} onClick={() => setDepth(option)} disabled={generating} className={`rounded-md px-2 py-2 text-xs font-semibold capitalize transition-colors ${depth === option ? 'bg-secondary text-secondary-foreground' : 'text-muted-foreground hover:text-foreground'}`}>
                    {option}
                  </button>
                ))}
              </div>
            </fieldset>
          </section>

          <section className="rounded-xl border border-border bg-card p-4">
            <div className="mb-2">
              <h2 className="text-sm font-semibold text-foreground">Chart indicators</h2>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Toggle overlays and volume panes.</p>
            </div>
            <div className="flex flex-col">
              {indicatorOptions.map(option => (
                <AnalysisSwitch key={option.key} label={option.label} detail={option.detail} checked={indicators[option.key]} onChange={() => toggleIndicator(option.key)} />
              ))}
            </div>
            <Button type="button" className="mt-4 w-full" onClick={() => onGenerate({ focus, depth })} disabled={generating}>
              {generating ? <Loader data-icon="inline-start" className="animate-spin" /> : <Play data-icon="inline-start" />}
              {generating ? 'Synthesizing…' : report ? 'Run synthesis again' : 'Run AI Synthesis'}
            </Button>
            {error && <p role="alert" className="mt-3 rounded-lg border border-secondary/30 bg-secondary/10 p-2.5 text-xs leading-relaxed text-foreground">{error}</p>}
          </section>
        </aside>

        <section aria-label="Technical analysis workspace" className="min-w-0">
          <TechnicalCandlestickChart
            symbol={symbol}
            timeframe={timeframe}
            onSymbolChange={onSymbolChange}
            onTimeframeChange={onTimeframeChange}
            signal={report && report.symbol === symbol && report.timeframe === timeframe ? report.tradeSignal : null}
            indicatorSettings={indicators}
            onIndicatorSettingsChange={setIndicators}
          />
        </section>

          <aside aria-label="AI market insights" className="grid grid-cols-1 gap-3 md:grid-cols-2 2xl:flex 2xl:flex-col xl:col-span-2 2xl:col-span-1">
            <section className="rounded-xl border border-border bg-card p-4 md:col-span-2 2xl:col-span-1">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Technical sentiment</p>
                <p className="mt-1 text-sm font-semibold text-foreground">{confluence?.sufficient ? confluence.label : chartLoading ? 'Reading chart…' : 'Building signal'}</p>
                <p className="mt-1 text-xs text-muted-foreground">Chart-derived confluence · not an AI recommendation</p>
              </div>
              <span className={`rounded-full border px-2.5 py-1 text-xs font-semibold capitalize ${pulseTone(confluence?.tone ?? 'mixed')}`}>
                {confluence?.tone ?? 'mixed'}
              </span>
            </div>
            <div className="mt-4 rounded-lg border border-border bg-background p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-muted-foreground">Trend gauge</span>
                <span className="font-mono text-xs font-semibold tabular-nums text-foreground">{confluence?.sufficient ? `${score > 0 ? '+' : ''}${score}` : '—'}</span>
              </div>
              <div className="relative h-2 rounded-full bg-muted" role="meter" aria-label="Technical trend gauge" aria-valuemin={-100} aria-valuemax={100} aria-valuenow={confluence?.sufficient ? score : 0}>
                <span className="absolute inset-y-0 left-1/3 w-1/3 bg-secondary/35" />
                <span className="absolute inset-y-0 left-0 w-1/3 rounded-l-full bg-secondary/75" />
                <span className="absolute inset-y-0 right-0 w-1/3 rounded-r-full bg-primary/75" />
                <span className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card bg-foreground shadow" style={{ left: gaugePosition }} />
              </div>
              <div className="mt-1.5 flex justify-between text-[10px] text-muted-foreground"><span>Bearish</span><span>Neutral</span><span>Bullish</span></div>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg bg-background px-2 py-2"><p className="font-mono text-sm font-semibold tabular-nums text-secondary">{confluence?.bearishCount ?? '—'}</p><p className="mt-0.5 text-[10px] text-muted-foreground">Bearish</p></div>
              <div className="rounded-lg bg-background px-2 py-2"><p className="font-mono text-sm font-semibold tabular-nums text-muted-foreground">{confluence?.neutralCount ?? '—'}</p><p className="mt-0.5 text-[10px] text-muted-foreground">Neutral</p></div>
              <div className="rounded-lg bg-background px-2 py-2"><p className="font-mono text-sm font-semibold tabular-nums text-primary">{confluence?.bullishCount ?? '—'}</p><p className="mt-0.5 text-[10px] text-muted-foreground">Bullish</p></div>
            </div>
          </section>

          <section className="rounded-xl border border-border bg-card p-4">
            <div className="flex items-center justify-between gap-2">
              <div><h2 className="text-sm font-semibold text-foreground">Signal evidence</h2><p className="mt-1 text-xs text-muted-foreground">Indicator alignment from the selected chart</p></div>
              {report && <span className="shrink-0 rounded-full border border-primary/25 bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">AI scenario included</span>}
            </div>
            <ul className="mt-3 flex flex-col gap-3">
              {confluence?.factors.filter(factor => factor.score !== null).slice(0, 4).map(factor => (
                <li key={factor.key} className="flex gap-2.5">
                  <span className={`mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full ${factor.score !== null && factor.score > 0 ? 'bg-primary/10 text-primary' : factor.score !== null && factor.score < 0 ? 'bg-secondary/10 text-secondary' : 'bg-muted text-muted-foreground'}`}>
                    {factor.score !== null && factor.score > 0 ? <ArrowUpRight className="size-3" aria-hidden="true" /> : factor.score !== null && factor.score < 0 ? <ArrowDownRight className="size-3" aria-hidden="true" /> : <Activity className="size-3" aria-hidden="true" />}
                  </span>
                  <span className="min-w-0"><span className="block text-xs font-semibold text-foreground">{factor.label} · {factor.reading}</span><span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">{factor.detail}</span></span>
                </li>
              ))}
              {!confluence?.sufficient && <li className="text-xs leading-relaxed text-muted-foreground">{chartLoading ? 'Loading selected chart signals.' : 'More candles are needed to build a reliable signal summary.'}</li>}
              {report?.tradeSignal.reason && <li className="rounded-lg border border-secondary/25 bg-secondary/5 p-2.5 text-xs leading-relaxed text-foreground"><span className="font-semibold">AI scenario:</span> {report.tradeSignal.reason}</li>}
            </ul>
          </section>

          <section className="rounded-xl border border-border bg-card p-4">
            <div className="flex items-center justify-between gap-2">
              <div><h2 className="text-sm font-semibold text-foreground">Multi-timeframe alignment</h2><p className="mt-1 text-xs text-muted-foreground">Compare chart signals across timeframes</p></div>
              <span className="rounded-md border border-border bg-background px-2 py-1 font-mono text-[10px] tabular-nums text-muted-foreground">{alignment ? `${Object.keys(alignment.frames).length} / 9` : '…'}</span>
            </div>
            <ul className="mt-3 flex max-h-64 flex-col gap-1 overflow-y-auto pr-1">
              {ALIGNMENT_TIMEFRAMES.map(item => {
                const entry = alignment?.frames[item.value]
                const scoreValue = entry?.sufficient ? entry.score : null
                const marker = scoreValue === null ? 50 : Math.max(0, Math.min(100, (scoreValue + 100) / 2))
                return (
                  <li key={item.value}>
                    <button type="button" onClick={() => onTimeframeChange(item.value)} aria-pressed={timeframe === item.value} className={`grid w-full grid-cols-[42px_minmax(0,1fr)_75px] items-center gap-2 rounded-md px-2 py-2 text-left transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${timeframe === item.value ? 'bg-muted' : ''}`}>
                      <span className="font-mono text-xs font-semibold tabular-nums text-foreground">{item.label}</span>
                      <span className="relative h-1.5 rounded-full bg-muted" aria-hidden="true"><span className="absolute inset-y-0 left-0 w-1/3 rounded-l-full bg-secondary/65" /><span className="absolute inset-y-0 right-0 w-1/3 rounded-r-full bg-primary/65" /><span className="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-card bg-foreground" style={{ left: `${marker}%` }} /></span>
                      <span className={`truncate text-right text-[10px] font-medium ${entry?.tone === 'bullish' ? 'text-primary' : entry?.tone === 'bearish' ? 'text-secondary' : 'text-muted-foreground'}`}>{entry?.sufficient ? entry.label.replace(' alignment', '') : alignment?.failed.includes(item.value) ? 'Unavailable' : 'Loading'}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        </aside>
      </div>

      <section aria-labelledby="trade-setup-heading" className="rounded-xl border border-border bg-card p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 id="trade-setup-heading" className="text-sm font-semibold text-foreground">Scenario levels</h2>
            <p className="mt-1 text-xs text-muted-foreground">Conditional reference levels · review invalidation and risk before acting</p>
          </div>
          {tradeDirection && <span className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${tradeDirection === 'Long' || tradeDirection === 'Long scenario' ? 'border-primary/25 bg-primary/10 text-primary' : tradeDirection === 'Short' || tradeDirection === 'Short scenario' ? 'border-secondary/30 bg-secondary/10 text-secondary' : 'border-border bg-muted text-muted-foreground'}`}>{tradeDirection}</span>}
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
          {[
            ['Entry', tradePlan?.entry],
            ['Stop loss', tradePlan?.stopLoss],
            ['Target 1', tradePlan?.targets?.[0]],
            ['Target 2', tradePlan?.targets?.[1]],
            ['Target 3', tradePlan?.targets?.[2]],
          ].map(([label, value], index) => (
            <div key={label} className="rounded-lg border border-border bg-background p-3">
              <p className="text-xs text-muted-foreground">{label}</p>
              <p className={`mt-1 font-mono text-sm font-semibold tabular-nums ${index === 1 ? 'text-secondary' : index > 1 ? 'text-primary' : 'text-foreground'}`}>{priceFormat(typeof value === 'number' ? value : null)}</p>
            </div>
          ))}
        </div>
        {!tradePlan && <p className="mt-3 text-xs text-muted-foreground">Run synthesis to review entry, invalidation, and target levels when the evidence supports a setup.</p>}
      </section>

      {report && (
        <details className="rounded-xl border border-border bg-card">
          <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 px-4 py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
            <span className="flex items-center gap-2 text-sm font-semibold text-foreground"><Sparkles className="size-4 text-primary" aria-hidden="true" />Full synthesis report</span>
            <span className="text-xs text-muted-foreground">{report.symbol} · {report.timeframe} · {new Date(report.generatedAt).toLocaleTimeString()}</span>
          </summary>
          <div className="border-t border-border px-4 py-4">
            {report.warning && <p role="status" className="mb-3 rounded-lg border border-secondary/25 bg-secondary/10 p-3 text-xs leading-relaxed text-foreground">{report.warning}</p>}
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">{report.text}</p>
          </div>
        </details>
      )}
      <p className="text-xs leading-relaxed text-muted-foreground">Indicators describe historical market data and can be delayed or incomplete. AI synthesis is informational, not personalized financial advice; always verify price and risk before acting.</p>
    </div>
  )
}
