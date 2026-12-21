'use client'

import { useEffect, useRef, useState } from 'react'
import useSWR from 'swr'
import { Activity, AlertTriangle, BarChart3, Bot, Loader, RefreshCw, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import type { AnalysisTimeframe, ChartMarketData, TechnicalAnalysisSnapshot, TechnicalAsset, TechnicalTradeSignal } from '@/lib/technical-analysis'
import { TechnicalCandlestickChart } from '@/components/technical-candlestick-chart'
import { MarketConfluencePanel } from '@/components/market-confluence-panel'

type ConfluenceSummary = { score: number; label: string; tone: 'bullish' | 'bearish' | 'mixed' }

type AnalysisResult = {
  analysis: string
  market: ChartMarketData
  tradeSignal: TechnicalTradeSignal
  confluence?: ConfluenceSummary | null
  generatedAt: string
  source?: 'ai' | 'live-market-fallback'
  warning?: string
}

type Report = {
  text: string
  tradeSignal: TechnicalTradeSignal
  confluence: ConfluenceSummary | null
  generatedAt: string
  symbol: string
  timeframe: AnalysisTimeframe
  currency: string
  source: 'ai' | 'live-market-fallback'
  warning?: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

async function fetchSnapshot(url: string): Promise<TechnicalAnalysisSnapshot> {
  const response = await fetch(url)
  const result: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const message = isRecord(result) && typeof result.error === 'string' ? result.error : 'Unable to load market data.'
    throw new Error(message)
  }
  if (!isRecord(result) || !Array.isArray(result.assets)) {
    throw new Error('The market data service returned an unreadable response.')
  }
  return result as unknown as TechnicalAnalysisSnapshot
}

function formatCurrency(value: number, currency: string) {
  return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value)
}

function signedPercent(value: number) {
  return `${value >= 0 ? '+' : ''}${value.toFixed(2)}%`
}

function trendStyle(trend: TechnicalAsset['trend']) {
  if (trend === 'Bullish') return 'border-primary/25 bg-primary/10 text-primary'
  if (trend === 'Bearish') return 'border-destructive/25 bg-destructive/10 text-destructive'
  return 'border-secondary/25 bg-secondary/10 text-secondary'
}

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
    <div className="flex flex-col gap-3 text-sm leading-relaxed">
      {sections.map((section, sectionIndex) => (
        <section
          key={`${section.title ?? 'intro'}-${sectionIndex}`}
          className={`rounded-lg border bg-card p-3.5 ${section.title === 'Conditional scenario' ? 'border-primary/25' : 'border-border'}`}
        >
          {section.title && <h3 className="mb-2 text-sm font-semibold tracking-tight text-foreground">{section.title}</h3>}
          <div className="flex flex-col gap-2">
            {section.lines.map((line, index) => {
              if (line.startsWith('- ') || line.startsWith('* ')) {
                return (
                  <p key={index} className="flex gap-2 pl-1 text-muted-foreground">
                    <span aria-hidden="true" className="text-primary">•</span>
                    <span>{renderInlineMarkdown(line.slice(2))}</span>
                  </p>
                )
              }
              return <p key={index} className="text-muted-foreground">{renderInlineMarkdown(line)}</p>
            })}
          </div>
        </section>
      ))}
    </div>
  )
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-lg border border-border bg-background p-3">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="truncate font-mono text-sm font-semibold text-foreground">{value}</span>
    </div>
  )
}

function AssetCard({ asset }: { asset: TechnicalAsset }) {
  return (
    <Card className="border-border bg-card">
      <CardHeader className="gap-3 p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-mono text-xs font-semibold tracking-wide text-primary">{asset.symbol}</p>
            <CardTitle className="mt-1 text-lg font-semibold text-foreground">{asset.name}</CardTitle>
            <CardDescription className="mt-1 text-xs">{asset.instrument}</CardDescription>
          </div>
          <span className={`shrink-0 rounded-full border px-2.5 py-1 text-xs font-semibold ${trendStyle(asset.trend)}`}>
            {asset.trend} trend
          </span>
        </div>
        <div className="flex flex-wrap items-end justify-between gap-2 border-t border-border pt-3">
          <div>
            <p className="text-xs text-muted-foreground">Latest price</p>
            <p className="mt-1 font-mono text-2xl font-bold tracking-tight text-foreground">{formatCurrency(asset.price, asset.currency)}</p>
          </div>
          <span className={`font-mono text-sm font-semibold ${asset.dailyChangePercent >= 0 ? 'text-primary' : 'text-destructive'}`}>
            {signedPercent(asset.dailyChangePercent)} today
          </span>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 px-4 pb-4 pt-0 sm:px-5 sm:pb-5">
        <div className="grid grid-cols-2 gap-2">
          <Metric label="20-day average price" value={formatCurrency(asset.sma20, asset.currency)} />
          <Metric label="50-day average price" value={formatCurrency(asset.sma50, asset.currency)} />
          <Metric label="Momentum reading · MACD" value={asset.macd.toFixed(2)} />
          <Metric label="Momentum baseline" value={asset.macdSignal.toFixed(2)} />
        </div>
        <div className="rounded-lg border border-border bg-background p-3" aria-label={`RSI 14 is ${asset.rsi14.toFixed(1)}, ${asset.rsiSignal}`}>
          <div className="mb-2 flex items-center justify-between gap-2 text-xs">
            <span className="font-medium text-muted-foreground">Buying vs selling · RSI 14</span>
            <span className="font-mono font-semibold text-foreground">{asset.rsi14.toFixed(1)} · {asset.rsiSignal}</span>
          </div>
          <div
            className="h-1.5 overflow-hidden rounded-full bg-muted"
            role="progressbar"
            aria-label={`${asset.name} RSI`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(asset.rsi14)}
          >
            <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${Math.min(100, Math.max(0, asset.rsi14))}%` }} />
          </div>
          <div className="mt-1.5 flex justify-between text-[10px] text-muted-foreground">
            <span>0</span><span>30 oversold</span><span>70 overbought</span><span>100</span>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Metric label="Recent support" value={formatCurrency(asset.support20d, asset.currency)} />
          <Metric label="Recent resistance" value={formatCurrency(asset.resistance20d, asset.currency)} />
        </div>
        <div className="rounded-lg border border-primary/20 bg-primary/5 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold text-foreground">Entry, stop & targets</p>
            <span className="rounded-full border border-border bg-background px-2.5 py-1 text-xs font-medium text-muted-foreground">
              {asset.tradePlan.bias}
            </span>
          </div>
          {asset.tradePlan.entry !== null && asset.tradePlan.stopLoss !== null && asset.tradePlan.targets ? (
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
              <Metric label="Entry point" value={formatCurrency(asset.tradePlan.entry, asset.currency)} />
              <Metric label="Stop loss · SL" value={formatCurrency(asset.tradePlan.stopLoss, asset.currency)} />
              {asset.tradePlan.targets.map((target, index) => (
                <Metric key={`target-${index + 1}`} label={`Target · T${index + 1}`} value={formatCurrency(target, asset.currency)} />
              ))}
            </div>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">No entry, stop, or targets suggested until the indicators align.</p>
          )}
          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
            <span className="font-semibold text-foreground">Technical reason:</span> {asset.tradePlan.reason}
          </p>
        </div>
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Activity className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
              Momentum direction: <span className="font-medium text-foreground">{asset.macdDirection}</span>
        </p>
      </CardContent>
    </Card>
  )
}

function GoldSilverRatio({ assets }: { assets: TechnicalAsset[] }) {
  const gold = assets.find(asset => asset.symbol === 'GOLD')
  const silver = assets.find(asset => asset.symbol === 'SILVER')
  if (!gold || !silver || silver.price <= 0) return null

  const ratio = gold.price / silver.price
  const goldLeads = gold.dailyChangePercent - silver.dailyChangePercent
  const relative = Math.abs(goldLeads) < 0.05
    ? 'Gold and silver moved about equally today.'
    : goldLeads > 0
      ? `Gold outperformed silver by ${goldLeads.toFixed(2)} points today, nudging the ratio higher.`
      : `Silver outperformed gold by ${Math.abs(goldLeads).toFixed(2)} points today, nudging the ratio lower.`

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="max-w-xl">
        <p className="text-sm font-semibold text-foreground">Gold / silver ratio</p>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          Troy ounces of silver needed to match one ounce of gold. {relative} The ratio describes relative pricing, not a trade signal.
        </p>
      </div>
      <p className="font-mono text-3xl font-bold tracking-tight text-foreground">{ratio.toFixed(1)}</p>
    </div>
  )
}

export function TechnicalAnalysisTab({ marketMode = 'global' }: { marketMode?: 'global' | 'india' }) {
  const { data, error, isLoading, isValidating, mutate } = useSWR<TechnicalAnalysisSnapshot>(
    '/api/trader/technical-analysis',
    fetchSnapshot,
    { refreshInterval: 120_000, revalidateOnFocus: true },
  )
  const [report, setReport] = useState<Report | null>(null)
  const [analysisError, setAnalysisError] = useState<string | null>(null)
  const [generating, setGenerating] = useState(false)
  const [symbol, setSymbol] = useState(marketMode === 'india' ? 'NIFTY50' : 'BTC')
  const [timeframe, setTimeframe] = useState<AnalysisTimeframe>('1h')
  const selectedChart = useRef({ symbol, timeframe })

  useEffect(() => {
    selectedChart.current = { symbol, timeframe }
  }, [symbol, timeframe])

  async function generateReport() {
    const requestedSymbol = symbol
    const requestedTimeframe = timeframe
    setGenerating(true)
    setAnalysisError(null)
    try {
      const response = await fetch('/api/trader/technical-analysis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ symbol: requestedSymbol, timeframe: requestedTimeframe }),
        signal: AbortSignal.timeout(65_000),
      })
      const result: unknown = await response.json().catch(() => null)
      if (!response.ok) {
        const message = isRecord(result) && typeof result.error === 'string'
          ? result.error
          : 'The analysis service returned an error. Please try again.'
        throw new Error(message)
      }
      if (
        !isRecord(result) ||
        typeof result.analysis !== 'string' ||
        !isRecord(result.market) ||
        typeof result.market.symbol !== 'string' ||
        typeof result.market.timeframe !== 'string' ||
        typeof result.market.currency !== 'string' ||
        !isRecord(result.tradeSignal) ||
        typeof result.generatedAt !== 'string'
      ) {
        throw new Error('The analysis service returned an incomplete report. Please try again.')
      }
      if (selectedChart.current.symbol !== requestedSymbol || selectedChart.current.timeframe !== requestedTimeframe) return
      const analysisResult = result as unknown as AnalysisResult
      setReport({
        text: analysisResult.analysis,
        tradeSignal: analysisResult.tradeSignal,
        confluence: analysisResult.confluence ?? null,
        generatedAt: analysisResult.generatedAt,
        symbol: analysisResult.market.symbol,
        timeframe: analysisResult.market.timeframe,
        currency: analysisResult.market.currency,
        source: analysisResult.source ?? 'ai',
        warning: analysisResult.warning,
      })
    } catch (cause) {
      const message = cause instanceof DOMException && cause.name === 'TimeoutError'
        ? 'Analysis took too long to respond. Please retry.'
        : cause instanceof Error && cause.message
          ? cause.message
          : 'Unable to generate analysis right now.'
      setAnalysisError(message)
    } finally {
      setGenerating(false)
    }
  }

  const marketError = error instanceof Error ? error.message : 'Unable to load market data.'

  return (
    <section aria-labelledby="technical-analysis-title" className="flex flex-col gap-5 sm:gap-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-2xl">
          <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-primary">
            <BarChart3 className="size-3.5" aria-hidden="true" />
            {marketMode === 'india' ? 'NSE · BSE market intelligence' : 'Crypto and metals intelligence'}
          </div>
          <h1 id="technical-analysis-title" className="text-balance text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            {marketMode === 'india' ? 'Indian Market Analysis' : 'Analysis with AI'}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            {marketMode === 'india'
              ? 'Explore Indian index and NSE share charts with live candle-based indicators and on-demand AI context. Market data availability and delays depend on the provider.'
              : 'Read live crypto, gold, and silver price action in one workspace: chart structure, signal confluence across timeframes, and key levels. Generate a cautious AI interpretation when you need more context.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {data && <span className="text-xs text-muted-foreground">Updated {new Date(data.updatedAt).toLocaleTimeString()}</span>}
          <Button type="button" variant="outline" size="sm" onClick={() => void mutate()} disabled={isValidating}>
            {isValidating ? <Loader data-icon="inline-start" className="animate-spin" /> : <RefreshCw data-icon="inline-start" />}
            Refresh
          </Button>
        </div>
      </header>

      {error && (
        <div role="alert" className="flex items-start gap-3 rounded-xl border border-destructive/25 bg-destructive/10 p-4 text-sm text-destructive">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <div className="flex-1">{marketError}</div>
          <button type="button" className="font-semibold underline underline-offset-4" onClick={() => void mutate()}>
            Retry
          </button>
        </div>
      )}

      {marketMode === 'india' && (
        <section aria-label="Indian market instruments" className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 sm:p-5">
          <div>
            <h2 className="text-sm font-semibold text-foreground">Index & share watchlist</h2>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Select an instrument to load its chart and generate an AI report. This curated list is not a real-time ranking or recommendation.</p>
          </div>
          <div className="flex flex-col gap-3">
            <div>
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">Indices</p>
              <div className="flex flex-wrap gap-2">
                {[
                  ['NIFTY50', 'NIFTY 50'], ['BANKNIFTY', 'BANK NIFTY'],
                  ['FINNIFTY', 'NIFTY Financial Services'], ['SENSEX', 'SENSEX'],
                ].map(([value, label]) => (
                  <Button key={value} type="button" size="sm" variant={symbol === value ? 'default' : 'outline'} onClick={() => { setSymbol(value); setReport(null); setAnalysisError(null) }}>{label}</Button>
                ))}
              </div>
            </div>
            <div>
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">NSE shares to analyze</p>
              <div className="flex flex-wrap gap-2">
                {[
                  ['RELIANCE', 'Reliance'], ['HDFCBANK', 'HDFC Bank'], ['ICICIBANK', 'ICICI Bank'],
                  ['INFY', 'Infosys'], ['TCS', 'TCS'], ['BHARTIARTL', 'Bharti Airtel'], ['SBIN', 'SBI'], ['LT', 'L&T'],
                ].map(([value, label]) => (
                  <Button key={value} type="button" size="sm" variant={symbol === value ? 'default' : 'outline'} onClick={() => { setSymbol(value); setReport(null); setAnalysisError(null) }}>{label}</Button>
                ))}
              </div>
            </div>
          </div>
          <p className="rounded-lg border border-border bg-background p-3 text-xs leading-relaxed text-muted-foreground">
            Index charts are available; NSE index options-chain charts and option Greeks are not supplied by this data source and are intentionally not represented as live data here.
          </p>
        </section>
      )}

      <TechnicalCandlestickChart
        symbol={symbol}
        timeframe={timeframe}
        onSymbolChange={nextSymbol => { setSymbol(nextSymbol); setReport(null); setAnalysisError(null) }}
        onTimeframeChange={nextTimeframe => { setTimeframe(nextTimeframe); setReport(null); setAnalysisError(null) }}
        signal={report && report.symbol === symbol && report.timeframe === timeframe ? report.tradeSignal : null}
      />

      <MarketConfluencePanel
        symbol={symbol}
        timeframe={timeframe}
        onTimeframeChange={nextTimeframe => { setTimeframe(nextTimeframe); setReport(null); setAnalysisError(null) }}
      />

      <Card className="border-border bg-card">
        <CardHeader className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg font-semibold text-foreground">
              <Bot className="size-5 text-primary" aria-hidden="true" />
              AI chart read
            </CardTitle>
            <CardDescription className="mt-1 leading-relaxed">
              On-demand interpretation of {symbol} candles, structure, momentum, and key levels on the selected {timeframe === '1d' ? 'daily' : timeframe} timeframe.
            </CardDescription>
          </div>
          <Button type="button" onClick={generateReport} disabled={generating} className="shrink-0">
            {generating ? <Loader data-icon="inline-start" className="animate-spin" /> : <Sparkles data-icon="inline-start" />}
            {generating ? 'Analyzing…' : report ? 'Refresh AI read' : 'Generate AI analysis'}
          </Button>
        </CardHeader>
        <CardContent className="px-4 pb-4 pt-0 sm:px-5 sm:pb-5">
          {analysisError && (
            <p role="alert" className="mb-3 rounded-lg border border-destructive/25 bg-destructive/10 p-3 text-sm text-destructive">
              {analysisError}
            </p>
          )}
          {report ? (
            <div aria-live="polite" className="rounded-xl border border-border bg-background p-4">
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <p className="text-xs text-muted-foreground">
                  {report.symbol} · {report.timeframe === '1d' ? 'Daily' : report.timeframe} · Generated {new Date(report.generatedAt).toLocaleString()} · {report.source === 'ai' ? 'AI report' : 'Live-candle report'}
                </p>
                {report.confluence && (
                  <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${report.confluence.tone === 'bullish' ? 'border-primary/25 bg-primary/10 text-primary' : report.confluence.tone === 'bearish' ? 'border-destructive/25 bg-destructive/10 text-destructive' : 'border-border bg-muted text-muted-foreground'}`}>
                    {report.confluence.label} · {report.confluence.score > 0 ? '+' : ''}{report.confluence.score}
                  </span>
                )}
              </div>
              {report.warning && <p role="status" className="mb-3 rounded-lg border border-primary/20 bg-primary/5 p-3 text-sm text-muted-foreground">{report.warning}</p>}
                <section aria-label="Chart signal levels" className="mb-4 rounded-xl border border-border bg-card p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-foreground">Chart signal map</h3>
                      <p className="mt-1 text-xs text-muted-foreground">{report.source === 'ai' ? 'Levels are calculated from the analyzed candles and explained in the AI read.' : 'AI is unavailable; levels are derived from the latest candle structure.'}</p>

                  </div>
                  <span className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${report.tradeSignal.direction === 'Long' ? 'border-primary/25 bg-primary/10 text-primary' : report.tradeSignal.direction === 'Short' ? 'border-destructive/25 bg-destructive/10 text-destructive' : 'border-border bg-muted text-muted-foreground'}`}>
                    {report.tradeSignal.direction === 'No clear setup' ? 'No signal' : `${report.tradeSignal.direction} scenario`}
                  </span>
                </div>
                {report.tradeSignal.entry !== null && report.tradeSignal.stopLoss !== null && report.tradeSignal.targets ? (
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
                    <Metric label="Entry zone" value={report.tradeSignal.entryZone ? `${formatCurrency(report.tradeSignal.entryZone.lower, report.currency)} – ${formatCurrency(report.tradeSignal.entryZone.upper, report.currency)}` : formatCurrency(report.tradeSignal.entry, report.currency)} />
                    <Metric label="Stop · SL" value={formatCurrency(report.tradeSignal.stopLoss, report.currency)} />
                    {report.tradeSignal.targets.map((target, index) => <Metric key={`ai-target-${index + 1}`} label={`Target · T${index + 1}`} value={formatCurrency(target, report.currency)} />)}
                  </div>
                ) : (
                  <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{report.tradeSignal.reason}</p>
                )}
                <p className="mt-3 text-xs leading-relaxed text-muted-foreground">Conditional chart scenario only. No order is placed; levels can change as new candles arrive.</p>
              </section>
              <ReportText text={report.text} />
            </div>
          ) : (
            <div className="flex min-h-28 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-background px-4 py-6 text-center">
              <Sparkles className="size-5 text-primary" aria-hidden="true" />
              <p className="text-sm font-medium text-foreground">Ready to read the market</p>
              <p className="max-w-lg text-xs leading-relaxed text-muted-foreground">
                Generate an on-demand AI read for the selected chart and timeframe. It does not execute trades.
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      <details className="rounded-xl border border-border bg-card px-4 py-3 sm:px-5">
        <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 text-sm font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
          <span>Daily market overview <span className="ml-1 text-xs font-normal text-muted-foreground">· cross-market context</span></span>
          {data && <span className="text-xs font-normal text-muted-foreground">Updated {new Date(data.updatedAt).toLocaleTimeString()}</span>}
        </summary>
        <section aria-labelledby="daily-overview-title" className="mt-4 flex flex-col gap-3">
          <header className="flex flex-col gap-1 border-b border-border pb-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 id="daily-overview-title" className="text-lg font-semibold tracking-tight text-foreground">Daily market overview</h2>
              <p className="text-sm text-muted-foreground">Cross-asset context from daily candles, separate from the selected chart timeframe.</p>
            </div>
          </header>
        {isLoading && !data ? (
          <div role="status" className="flex min-h-48 items-center justify-center gap-3 rounded-xl border border-border bg-card text-sm text-muted-foreground">
            <Loader className="size-4 animate-spin text-primary" aria-hidden="true" />
            Loading daily market data…
          </div>
        ) : data ? (
          <>
            <GoldSilverRatio assets={data.assets} />
            <div className="grid gap-3 lg:grid-cols-3">
              {data.assets.map(asset => <AssetCard key={asset.symbol} asset={asset} />)}
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Source: {data.source} · {data.timeframe}. Gold and silver are represented by COMEX futures (GC=F, SI=F), not spot prices; NIFTY 50 and BANK NIFTY use NSE index symbols. Provider quotes may be delayed.
            </p>
          </>
        ) : null}
        </section>
      </details>

      <p className="text-xs leading-relaxed text-muted-foreground">
        Technical indicators are informational estimates, not a guarantee of future performance or personalized financial advice.
      </p>
    </section>
  )
}
