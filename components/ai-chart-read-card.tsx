'use client'

import { useEffect, useState } from 'react'
import { Bot, Check, Compass, Copy, Crosshair, Eye, Gauge, Layers, Loader, Sparkles, TrendingUp, type LucideIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import type { AnalysisTimeframe, TechnicalTradeSignal } from '@/lib/technical-analysis'
import { TradeLevelsLadder } from '@/components/trade-levels-ladder'

export type ConfluenceSummary = { score: number; label: string; tone: 'bullish' | 'bearish' | 'mixed' }

export type AnalysisFocus = 'balanced' | 'momentum' | 'levels' | 'risk'
export type AnalysisDepth = 'quick' | 'deep'
export type AnalysisOptions = { focus: AnalysisFocus; depth: AnalysisDepth }

export type AiReport = {
  text: string
  tradeSignal: TechnicalTradeSignal
  confluence: ConfluenceSummary | null
  generatedAt: string
  symbol: string
  timeframe: AnalysisTimeframe
  currency: string
  latestClose: number | null
  source: 'ai' | 'live-market-fallback'
  focus: AnalysisFocus
  depth: AnalysisDepth
  optionsContextIncluded?: boolean
  warning?: string
}

const ANALYSIS_FOCUSES: { value: AnalysisFocus; label: string; description: string }[] = [
  { value: 'balanced', label: 'Balanced', description: 'A complete read across all supplied evidence' },
  { value: 'momentum', label: 'Momentum', description: 'Trend, moving averages, RSI, and volume' },
  { value: 'levels', label: 'Structure', description: 'Support, resistance, and chart structure' },
  { value: 'risk', label: 'Risk & invalidation', description: 'Volatility, uncertainty, and what breaks the read' },
]

const SECTION_META: Record<string, { icon: LucideIcon; hint: string }> = {
  'Directional read': { icon: Compass, hint: 'Which way the evidence leans' },
  'Signal confluence': { icon: Gauge, hint: 'Where indicators agree and disagree' },
  'Options positioning': { icon: Layers, hint: 'Open interest, expiry context, and option Greeks' },
  'Trend & momentum': { icon: TrendingUp, hint: 'Direction and strength of the move' },
  'Key levels': { icon: Layers, hint: 'Prices the chart is reacting to' },
  'Conditional scenario': { icon: Crosshair, hint: 'If-then plan, never an order' },
  'What would change the read': { icon: Eye, hint: 'Signs to watch for a shift' },
}

const PROGRESS_STEPS = [
  'Reading the latest candles',
  'Scoring signal confluence',
  'Mapping structure and key levels',
  'Writing your report',
]

const toneChip = {
  bullish: 'border-primary/25 bg-primary/10 text-primary',
  bearish: 'border-destructive/25 bg-destructive/10 text-destructive',
  mixed: 'border-border bg-muted text-muted-foreground',
} as const

type ReportSection = { title: string | null; lines: string[] }

function parseReport(text: string): ReportSection[] {
  const sections: ReportSection[] = []
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    if (!line) continue
    if (line.startsWith('## ')) {
      sections.push({ title: line.slice(3), lines: [] })
      continue
    }
    if (!sections.length) sections.push({ title: null, lines: [] })
    sections[sections.length - 1].lines.push(line)
  }
  return sections
}

function renderInlineMarkdown(text: string) {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g).filter(Boolean).map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={index} className="font-semibold text-foreground">{part.slice(2, -2)}</strong>
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return <code key={index} className="rounded bg-muted px-1 py-0.5 font-mono text-xs text-foreground">{part.slice(1, -1)}</code>
    }
    if (part.startsWith('*') && part.endsWith('*')) {
      return <em key={index}>{part.slice(1, -1)}</em>
    }
    return <span key={index}>{part}</span>
  })
}

function ReportText({ text }: { text: string }) {
  const sections = parseReport(text)
  return (
    <div className="grid gap-2 text-sm leading-relaxed sm:grid-cols-2">
      {sections.map((section, sectionIndex) => {
        const meta = section.title ? SECTION_META[section.title] : undefined
        const Icon = meta?.icon
        const highlighted = section.title === 'Conditional scenario'
        const content = (
          <div className="flex flex-col gap-1.5 px-3 pb-3 text-[13px] leading-relaxed text-muted-foreground">
            {section.lines.map((line, index) => {
              if (line.startsWith('- ') || line.startsWith('* ')) {
                return (
                  <p key={index} className="flex gap-2">
                    <span aria-hidden="true" className="mt-2 size-1 shrink-0 rounded-full bg-primary" />
                    <span>{renderInlineMarkdown(line.slice(2))}</span>
                  </p>
                )
              }
              return <p key={index}>{renderInlineMarkdown(line)}</p>
            })}
          </div>
        )
        const className = cn(
          'min-w-0 rounded-lg border bg-card',
          highlighted ? 'border-primary/30' : 'border-border',
          sectionIndex === 0 && 'sm:col-span-2',
        )

        if (!section.title) return <section key={`intro-${sectionIndex}`} className={className}>{content}</section>

        return (
          <details key={`${section.title}-${sectionIndex}`} open={sectionIndex === 0} className={className}>
            <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
              {Icon && <Icon className="size-4 shrink-0 text-primary" aria-hidden="true" />}
              <span className="min-w-0 flex-1 truncate text-sm font-semibold tracking-tight text-foreground">{section.title}</span>
              {meta && <span className="hidden truncate text-[11px] text-muted-foreground md:block">{meta.hint}</span>}
              <span aria-hidden="true" className="text-muted-foreground">+</span>
            </summary>
            {content}
          </details>
        )
      })}
    </div>
  )
}

function GeneratingState() {
  const [step, setStep] = useState(0)

  useEffect(() => {
    const id = setInterval(() => setStep(current => Math.min(current + 1, PROGRESS_STEPS.length - 1)), 3500)
    return () => clearInterval(id)
  }, [])

  return (
    <div role="status" aria-live="polite" className="flex flex-col gap-4 rounded-xl border border-border bg-background p-5">
      <div className="flex items-center gap-2.5">
        <Loader className="size-4 animate-spin text-primary" aria-hidden="true" />
        <p className="text-sm font-semibold text-foreground">{PROGRESS_STEPS[step]}…</p>
      </div>
      <ol className="flex flex-col gap-2">
        {PROGRESS_STEPS.map((label, index) => (
          <li key={label} className="flex items-center gap-2.5 text-xs">
            <span
              className={cn(
                'flex size-4 shrink-0 items-center justify-center rounded-full border',
                index < step ? 'border-primary bg-primary text-primary-foreground' : index === step ? 'border-primary text-primary' : 'border-border text-transparent',
              )}
            >
              {index < step ? <Check className="size-2.5" aria-hidden="true" /> : <span className={cn('size-1.5 rounded-full', index === step ? 'bg-primary' : 'bg-transparent')} />}
            </span>
            <span className={index <= step ? 'text-foreground' : 'text-muted-foreground'}>{label}</span>
          </li>
        ))}
      </ol>
    </div>
  )
}

function EmptyState({ symbol }: { symbol: string }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-dashed border-border bg-background px-3 py-3">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
        <Sparkles className="size-4" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-foreground">Ready to read the market</p>
        <p className="text-xs leading-relaxed text-muted-foreground">
          Generate a contextual report for {symbol} and the selected timeframe. It explains the evidence and never places trades.
        </p>
      </div>
      <div className="hidden items-center gap-1.5 text-[11px] text-muted-foreground xl:flex" aria-label="Analysis includes">
        {['Structure', 'Confluence', 'Risk'].map(item => <span key={item} className="rounded-full border border-border px-2 py-1">{item}</span>)}
      </div>
    </div>
  )
}

export function AiChartReadCard({
  symbol,
  timeframe,
  report,
  generating,
  error,
  onGenerate,
}: {
  symbol: string
  timeframe: AnalysisTimeframe
  report: AiReport | null
  generating: boolean
  error: string | null
  onGenerate: (options: AnalysisOptions) => void
}) {
  const [copied, setCopied] = useState(false)
  const [focus, setFocus] = useState<AnalysisFocus>('balanced')
  const [depth, setDepth] = useState<AnalysisDepth>('deep')

  useEffect(() => {
    if (!copied) return
    const id = setTimeout(() => setCopied(false), 2000)
    return () => clearTimeout(id)
  }, [copied])

  async function copyReport() {
    if (!report) return
    try {
      await navigator.clipboard.writeText(report.text)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  const timeframeLabel = timeframe === '1d' ? 'daily' : timeframe === '1w' ? 'weekly' : timeframe

  return (
    <Card className="border-border bg-card">
      <CardHeader className="flex flex-row items-center justify-between gap-3 px-4 py-3 sm:px-5">
        <div className="min-w-0">
          <CardTitle className="flex items-center gap-2 text-base font-semibold text-foreground">
            <Bot className="size-4 text-primary" aria-hidden="true" />
            AI chart read
          </CardTitle>
          <CardDescription className="mt-0.5 truncate text-xs">
            {symbol} · {timeframeLabel} · evidence-based market context
          </CardDescription>
        </div>
        <Button type="button" size="sm" onClick={() => onGenerate({ focus, depth })} disabled={generating} className="shrink-0">
          {generating ? <Loader data-icon="inline-start" className="animate-spin" /> : <Sparkles data-icon="inline-start" />}
          {generating ? 'Analyzing…' : report ? 'Refresh' : 'Analyze'}
        </Button>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 px-4 pb-4 pt-0 sm:px-5 sm:pb-5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-border bg-background px-3 py-2">
          <fieldset className="flex min-w-0 flex-wrap items-center gap-1.5">
            <legend className="sr-only">Analysis focus</legend>
            <span className="mr-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Focus</span>
            {ANALYSIS_FOCUSES.map(option => (
              <Button
                key={option.value}
                type="button"
                size="sm"
                className="h-7 px-2.5 text-xs"
                variant={focus === option.value ? 'default' : 'outline'}
                aria-pressed={focus === option.value}
                disabled={generating}
                onClick={() => setFocus(option.value)}
                title={option.description}
              >
                {option.label}
              </Button>
            ))}
          </fieldset>
          <span aria-hidden="true" className="hidden h-5 w-px bg-border sm:block" />
          <fieldset className="flex items-center gap-1.5">
            <legend className="sr-only">Report detail</legend>
            <span className="mr-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Detail</span>
            <Button type="button" size="sm" className="h-7 px-2.5 text-xs" variant={depth === 'quick' ? 'default' : 'outline'} aria-pressed={depth === 'quick'} disabled={generating} onClick={() => setDepth('quick')}>
              Quick
            </Button>
            <Button type="button" size="sm" className="h-7 px-2.5 text-xs" variant={depth === 'deep' ? 'default' : 'outline'} aria-pressed={depth === 'deep'} disabled={generating} onClick={() => setDepth('deep')}>
              Deep
            </Button>
          </fieldset>
          <span className="ml-auto hidden text-[11px] text-muted-foreground lg:block">
            {ANALYSIS_FOCUSES.find(option => option.value === focus)?.description}
          </span>
        </div>
        {error && (
          <div role="alert" className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/25 bg-destructive/10 p-3 text-sm text-destructive">
            <span>{error}</span>
            <Button type="button" variant="outline" size="sm" onClick={() => onGenerate({ focus, depth })} disabled={generating}>Try again</Button>
          </div>
        )}
        {generating ? (
          <GeneratingState />
        ) : report ? (
          <div className="flex flex-col gap-2.5 rounded-lg border border-border bg-background p-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-md border border-border bg-card px-2 py-1 font-mono text-xs font-semibold text-foreground">
                {report.symbol} · {report.timeframe === '1d' ? '1D' : report.timeframe === '1w' ? '1W' : report.timeframe}
              </span>
              <span className={cn(
                'rounded-md border px-2 py-1 text-xs font-semibold',
                report.tradeSignal.direction === 'Long' ? toneChip.bullish : report.tradeSignal.direction === 'Short' ? toneChip.bearish : toneChip.mixed,
              )}>
                {report.tradeSignal.direction === 'No clear setup' ? 'No clear setup' : `${report.tradeSignal.direction} scenario`}
              </span>
              {report.confluence && (
                <span className={cn('rounded-md border px-2 py-1 text-xs font-semibold', toneChip[report.confluence.tone])}>
                  Confluence {report.confluence.label} · {report.confluence.score > 0 ? '+' : ''}{report.confluence.score}
                </span>
              )}
              <span className="rounded-md border border-border bg-card px-2 py-1 text-xs text-muted-foreground">
                {ANALYSIS_FOCUSES.find(option => option.value === report.focus)?.label ?? 'Balanced'} · {report.depth === 'quick' ? 'Quick' : 'Deep'}
              </span>
              {report.optionsContextIncluded && <span className="rounded-md border border-primary/25 bg-primary/10 px-2 py-1 text-xs font-medium text-primary">Options context</span>}
              <span className="ml-auto text-[11px] text-muted-foreground">
                {report.source === 'ai' ? 'AI' : 'Live data'} · {new Date(report.generatedAt).toLocaleTimeString()}
              </span>
              <Button type="button" variant="outline" size="sm" className="h-7 px-2.5 text-xs" onClick={() => void copyReport()}>
                {copied ? <Check data-icon="inline-start" /> : <Copy data-icon="inline-start" />}
                {copied ? 'Copied' : 'Copy'}
              </Button>
            </div>
            {report.warning && (
              <p role="status" className="rounded-md border border-primary/20 bg-primary/5 px-2.5 py-2 text-xs leading-relaxed text-muted-foreground">
                {report.warning}
              </p>
            )}
            <details className="rounded-lg border border-border bg-card">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                <span className="font-semibold text-foreground">Price levels & risk map</span>
                <span className="truncate text-xs text-muted-foreground">{report.tradeSignal.reason}</span>
                <span aria-hidden="true" className="shrink-0 text-muted-foreground">+</span>
              </summary>
              <div className="border-t border-border p-2">
                <TradeLevelsLadder signal={report.tradeSignal} currency={report.currency} latestClose={report.latestClose} />
              </div>
            </details>
            <ReportText text={report.text} />
          </div>
        ) : (
          <EmptyState symbol={symbol} />
        )}
      </CardContent>
    </Card>
  )
}
