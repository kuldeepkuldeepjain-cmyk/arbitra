import { Minus } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { TechnicalTradeSignal } from '@/lib/technical-analysis'

export function formatPrice(value: number, currency: string) {
  return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value)
}

type LevelKind = 'target' | 'entry' | 'stop' | 'now'

type LevelRow = { key: string; label: string; price: number; kind: LevelKind; note?: string }

const kindText: Record<LevelKind, string> = {
  target: 'text-primary',
  entry: 'text-foreground',
  stop: 'text-destructive',
  now: 'text-muted-foreground',
}

const kindDot: Record<LevelKind, string> = {
  target: 'bg-primary',
  entry: 'bg-foreground',
  stop: 'bg-destructive',
  now: 'border-2 border-muted-foreground bg-card',
}

function distanceText(price: number, entry: number) {
  if (!entry) return null
  const percent = ((price - entry) / entry) * 100
  return `${percent >= 0 ? '+' : ''}${percent.toFixed(2)}%`
}

export function TradeLevelsLadder({
  signal,
  currency,
  latestClose,
}: {
  signal: TechnicalTradeSignal
  currency: string
  latestClose: number | null
}) {
  const { direction, entry, entryZone, stopLoss, targets, reason } = signal

  if (entry === null || stopLoss === null || !targets) {
    return (
      <section aria-label="Chart signal levels" className="flex items-start gap-3 rounded-xl border border-border bg-card p-4">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <Minus className="size-4" aria-hidden="true" />
        </span>
        <div>
          <h3 className="text-sm font-semibold text-foreground">No confirmed setup on this chart</h3>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{reason}</p>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            Levels only appear when chart structure and a fair-value gap line up. Waiting is a valid outcome.
          </p>
        </div>
      </section>
    )
  }

  const risk = Math.abs(entry - stopLoss)
  const rewardRatios = targets.map(target => (risk > 0 ? Math.abs(target - entry) / risk : null))

  const rows: LevelRow[] = [
    ...targets.map((target, index) => ({ key: `t${index + 1}`, label: `Target ${index + 1}`, price: target, kind: 'target' as const })),
    {
      key: 'entry',
      label: 'Entry',
      price: entry,
      kind: 'entry' as const,
      note: entryZone ? `Zone ${formatPrice(entryZone.lower, currency)} – ${formatPrice(entryZone.upper, currency)}` : undefined,
    },
    { key: 'stop', label: 'Stop loss', price: stopLoss, kind: 'stop' as const, note: 'Idea is invalid beyond this level' },
    ...(latestClose !== null ? [{ key: 'now', label: 'Latest price', price: latestClose, kind: 'now' as const }] : []),
  ].sort((a, b) => b.price - a.price)

  const isLong = direction === 'Long'

  return (
    <section aria-label="Chart signal levels" className="rounded-xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-foreground">Price level map</h3>
          <p className="mt-1 text-xs text-muted-foreground">
            {isLong ? 'Long scenario: price must hold above the stop and reach for targets.' : 'Short scenario: price must stay below the stop and fall toward targets.'}
          </p>
        </div>
        <span
          className={cn(
            'rounded-full border px-2.5 py-1 text-xs font-semibold',
            isLong ? 'border-primary/25 bg-primary/10 text-primary' : 'border-destructive/25 bg-destructive/10 text-destructive',
          )}
        >
          {direction} scenario
        </span>
      </div>

      <ol aria-label="Price levels from highest to lowest" className="mt-4 flex flex-col">
        {rows.map((row, index) => {
          const distance = row.kind === 'entry' ? null : distanceText(row.price, entry)
          return (
            <li key={row.key} className="relative flex items-center gap-3 py-2">
              {index < rows.length - 1 && <span aria-hidden="true" className="absolute left-[5px] top-1/2 h-full w-px bg-border" />}
              <span aria-hidden="true" className={cn('relative z-10 size-[11px] shrink-0 rounded-full', kindDot[row.kind])} />
              <div className="flex min-w-0 flex-1 items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className={cn('text-sm font-semibold', kindText[row.kind])}>{row.label}</p>
                  {row.note && <p className="text-[11px] leading-snug text-muted-foreground">{row.note}</p>}
                </div>
                <div className="flex shrink-0 items-baseline gap-2">
                  <span className="font-mono text-sm font-semibold text-foreground">{formatPrice(row.price, currency)}</span>
                  {distance && <span className="w-16 text-right font-mono text-[11px] text-muted-foreground">{distance}</span>}
                </div>
              </div>
            </li>
          )
        })}
      </ol>

      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3">
        <span className="text-xs font-medium text-muted-foreground">Reward for each 1 unit risked</span>
        {rewardRatios.map((ratio, index) => (
          <span key={`rr-${index + 1}`} className="rounded-full border border-border bg-background px-2.5 py-0.5 font-mono text-xs font-semibold text-foreground">
            T{index + 1} {ratio === null ? '—' : `${ratio.toFixed(1)}R`}
          </span>
        ))}
      </div>
      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
        Conditional chart scenario only. No order is placed, and levels can change as new candles arrive.
      </p>
    </section>
  )
}
