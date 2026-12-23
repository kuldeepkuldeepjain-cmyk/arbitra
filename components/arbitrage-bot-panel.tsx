'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import useSWR from 'swr'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import {
  ArrowRightLeft, Clock, CheckCircle2, XCircle, AlertTriangle,
  RefreshCw, ChevronDown, ChevronUp, Zap, Shield, TrendingUp,
  Activity, Info, Loader2, Copy, Check,
  Network, DollarSign, Bot, CircleDot,
  AlertCircle, Settings, BarChart3, Timer, Percent, Eye,
  MoveRight, ChevronRight, FileCode2, Hourglass,
  Layers, Hash, BarChart2,
} from 'lucide-react'
import {
  executeBotTrade, getBotTradeHistory, cancelBotTrade, getBotTradeAccounts,
  submitBotWithdrawal, confirmBotDepositAndSell, fetchLivePricesForPair,
} from '@/app/actions/arbitrage-bot'
import type { arbitrageBotTrades } from '@/lib/db/schema'
import {
  computeProfitBreakdown, runSafetyChecks,
  type BotTradeInput, type SafetyCheck,
  NETWORK_SUPPORTED_COINS,
  checkContractAddress, validateVolume, getTransferTiming, getSpreadFreshness,
  NETWORK_WITHDRAW_FEE_USD,
} from '@/lib/arb-bot-utils'
import { getMarketOpportunities } from '@/app/actions/arbitrage'
import { StatusBadge, RiskChip, CopyButton as CopyBtn } from '@/lib/trader-utils'

type BotTradeRow = typeof arbitrageBotTrades.$inferSelect

type Opportunity = Awaited<ReturnType<typeof getMarketOpportunities>>[number]
type ViewTab = 'setup' | 'history' | 'analytics'
const EMPTY_TRADE_ACCOUNTS: Awaited<ReturnType<typeof getBotTradeAccounts>> = []

// ── Constants ──────────────────────────────────────────────────────────────────

const NETWORKS = [
  { id: 'TRC20',     label: 'TRC20',      sub: 'TRON',       fee: '$1.0',  time: '~3m',  color: 'text-red-700',    bg: 'bg-red-500/10'     },
  { id: 'BEP20',     label: 'BEP20',      sub: 'BSC',        fee: '$0.5',  time: '~3m',  color: 'text-yellow-700', bg: 'bg-yellow-500/10'  },
  { id: 'ERC20',     label: 'ERC20',      sub: 'Ethereum',   fee: '$8.0',  time: '~12m', color: 'text-blue-700',   bg: 'bg-blue-500/10'    },
  { id: 'SOL',       label: 'SOL',        sub: 'Solana',     fee: '$0.1',  time: '~1m',  color: 'text-purple-700', bg: 'bg-purple-500/10'  },
  { id: 'Polygon',   label: 'Polygon',    sub: 'MATIC',      fee: '$0.2',  time: '~3m',  color: 'text-violet-700', bg: 'bg-violet-500/10'  },
  { id: 'Avalanche', label: 'Avalanche',  sub: 'AVAX',       fee: '$0.5',  time: '~5m',  color: 'text-pink-700',   bg: 'bg-pink-500/10'    },
  { id: 'XRP',       label: 'XRP',        sub: 'Ledger',     fee: '$0.5',  time: '~1m',  color: 'text-cyan-700',   bg: 'bg-cyan-500/10'    },
  { id: 'BTC',       label: 'BTC',        sub: 'Bitcoin',    fee: '$5.0',  time: '~40m', color: 'text-orange-700', bg: 'bg-orange-500/10'  },
]

const PIPELINE_STEPS = [
  { key: 'pending',                       label: 'Queued',       icon: Clock,          desc: 'Trade is queued' },
  { key: 'buying',                        label: 'Buying',       icon: DollarSign,     desc: 'Submitting a live buy order' },
  { key: 'awaiting_withdrawal',           label: 'Review',       icon: Eye,             desc: 'Review the withdrawal details' },
  { key: 'withdrawing',                   label: 'Withdrawing',  icon: ArrowRightLeft, desc: 'Submitting a withdrawal' },
  { key: 'awaiting_deposit_confirmation', label: 'Deposit',      icon: Hourglass,       desc: 'Wait for the deposit and confirm it' },
  { key: 'selling',                       label: 'Selling',      icon: TrendingUp,      desc: 'Submitting a live sell order' },
  { key: 'completed',                     label: 'Completed',    icon: CheckCircle2,    desc: 'Trade completed' },
]

// ── Sub-components ─────────────────────────────────────────────────────────────

// ── Safety Check Panel ────────────────────────────────────────────────────────
function SafetyChecklist({ checks, onConfirm, onCancel, executing }: {
  checks: SafetyCheck[]
  onConfirm: () => void
  onCancel: () => void
  executing: boolean
}) {
  const allPass = checks.every(c => c.status === 'pass' || c.status === 'warn')
  const hasFail = checks.some(c => c.status === 'fail')

  const icon = (status: SafetyCheck['status']) => {
    if (status === 'pass') return <CheckCircle2 className="w-4 h-4 text-green-700 shrink-0" />
    if (status === 'warn') return <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
    if (status === 'fail') return <XCircle className="w-4 h-4 text-red-700 shrink-0" />
    return <CircleDot className="w-4 h-4 text-muted-foreground shrink-0" />
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <Card className="bg-card border-border w-full max-w-md shadow-2xl">
        <div className="p-5 space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-primary/15 border border-primary/25 flex items-center justify-center shrink-0">
              <Shield className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h3 className="text-foreground font-bold text-sm">Pre-Trade Safety Check</h3>
              <p className="text-muted-foreground text-[11px]">This confirms one live buy only. Withdrawal and selling require separate confirmations.</p>
            </div>
          </div>

          <div className="space-y-2">
            {checks.map(c => (
              <div key={c.id} className={`flex items-start gap-3 px-3 py-2.5 rounded-xl border ${
                c.status === 'fail' ? 'bg-red-500/5 border-red-500/20' :
                c.status === 'warn' ? 'bg-amber-500/5 border-amber-500/20' :
                'bg-muted/40 border-border/40'
              }`}>
                {icon(c.status)}
                <div className="min-w-0">
                  <p className="text-foreground text-xs font-semibold leading-none">{c.label}</p>
                  <p className="text-muted-foreground text-[10px] mt-0.5 leading-relaxed">{c.detail}</p>
                </div>
              </div>
            ))}
          </div>

          {hasFail && (
            <div className="flex items-center gap-2 p-3 bg-red-500/10 border border-red-500/25 rounded-xl">
              <AlertCircle className="w-4 h-4 text-red-700 shrink-0" />
              <p className="text-red-700 text-[11px]">One or more checks failed. This trade may result in a loss.</p>
            </div>
          )}

          <div className="flex gap-2 pt-1">
            <button onClick={onCancel} className="flex-1 py-2.5 rounded-xl border border-border text-muted-foreground text-xs font-semibold hover:border-border transition-colors">
              Cancel
            </button>
            <button
              onClick={onConfirm}
              disabled={executing || !allPass}
              className={`flex-1 py-2.5 rounded-xl text-xs font-bold transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                hasFail ? 'bg-red-500/20 border border-red-500/40 text-red-700' : 'bg-primary hover:bg-primary/90 text-primary-foreground'
              }`}
            >
              {executing ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : 'Confirm live buy order'}
            </button>
          </div>
        </div>
      </Card>
    </div>
  )
}

// ── Pipeline Tracker ──────────────────────────────────────────────────────────
function PipelineTracker({ status }: { status: string }) {
  const stepIndex = PIPELINE_STEPS.findIndex(s => s.key === status)
  const isCompleted = status === 'completed'
  const isFailed = ['failed', 'cancelled', 'needs_review'].includes(status)

  return (
    <div className="space-y-2">
      <p className="text-[10px] text-muted-foreground uppercase tracking-wider font-semibold">Execution Pipeline</p>
      <div className="flex items-center gap-1">
        {PIPELINE_STEPS.map((step, idx) => {
          const Icon = step.icon
          const done    = isCompleted || (idx < stepIndex)
          const active  = !isFailed && idx === stepIndex
          return (
            <div key={step.key} className="flex items-center flex-1 min-w-0">
              <div className={`flex items-center justify-center w-7 h-7 rounded-full border shrink-0 transition-all ${
                done    ? 'bg-green-500/20 border-green-500/40 text-green-700' :
                active  ? 'bg-amber-500/20 border-amber-500/50 text-amber-700' :
                isFailed && idx === stepIndex ? 'bg-red-500/20 border-red-500/40 text-red-700' :
                'bg-muted border-border text-muted-foreground'
              }`}>
                <Icon className={`w-3 h-3 ${active && step.key === 'depositing' ? 'animate-spin' : ''}`} />
              </div>
              {idx < PIPELINE_STEPS.length - 1 && (
                <div className={`flex-1 h-px mx-1 ${done ? 'bg-green-500/40' : active ? 'bg-amber-500/30' : 'bg-muted'}`} />
              )}
            </div>
          )
        })}
      </div>
      <div className="flex items-center gap-1.5">
        {isFailed
          ? <XCircle className="w-3.5 h-3.5 text-red-700 shrink-0" />
          : isCompleted
          ? <CheckCircle2 className="w-3.5 h-3.5 text-green-700 shrink-0" />
          : <Activity className="w-3.5 h-3.5 text-amber-700 shrink-0 animate-pulse" />}
        <p className="text-[11px] text-muted-foreground">
          {status === 'needs_review' ? 'Manual reconciliation required — no automatic retry' : status === 'cancelled' ? 'Workflow stopped; check the buy exchange for remaining funds' : isFailed ? 'Trade failed' : isCompleted ? 'Trade completed successfully' : `Step: ${PIPELINE_STEPS[stepIndex]?.label ?? status}`}
        </p>
      </div>
    </div>
  )
}

// ── Profit Preview Card ───────────────────────────────────────────────────────
function ProfitPreview({ input }: { input: BotTradeInput | null }) {
  if (!input || input.amountUsd <= 0) return null
  const p = computeProfitBreakdown(input)
  const isPositive = p.netProfitUsd > 0
  return (
    <div className={`rounded-xl border p-4 space-y-3 ${isPositive ? 'bg-green-500/5 border-green-500/20' : 'bg-red-500/5 border-red-500/20'}`}>
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Estimated Profit Preview</p>
        <span className="text-[9px] text-muted-foreground bg-muted px-2 py-0.5 rounded">
          {input.slippagePct ?? 0.1}% slippage baked in
        </span>
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-2">
        <div>
          <p className="text-[10px] text-muted-foreground">Gross Profit</p>
          <p className="text-sm font-bold text-foreground">${p.grossProfitUsd.toFixed(2)}</p>
        </div>
        <div>
          <p className="text-[10px] text-muted-foreground">Buy Fee ({input.buyExchange})</p>
          <p className="text-sm font-medium text-red-700">-${p.feeBuyUsd.toFixed(2)}</p>
        </div>
        <div>
          <p className="text-[10px] text-muted-foreground">Sell Fee ({input.sellExchange})</p>
          <p className="text-sm font-medium text-red-700">-${p.feeSellUsd.toFixed(2)}</p>
        </div>
        <div>
          <p className="text-[10px] text-muted-foreground">Network Fee ({input.network})</p>
          <p className="text-sm font-medium text-red-700">-${p.feeNetworkUsd.toFixed(2)}</p>
        </div>
        <div className="col-span-2 border-t border-border/60 pt-2">
          <div className="flex items-end justify-between">
            <div>
              <p className="text-[10px] text-muted-foreground">Net Profit</p>
              <p className={`text-xl font-bold ${isPositive ? 'text-green-700' : 'text-red-700'}`}>
                {isPositive ? '+' : ''}${p.netProfitUsd.toFixed(2)}
                <span className="text-sm ml-1.5 font-medium opacity-80">({p.netProfitPct.toFixed(2)}%)</span>
              </p>
            </div>
            <div className="text-right">
              <p className="text-[10px] text-muted-foreground">Break-even spread</p>
              <p className="text-xs font-bold text-muted-foreground">{p.breakEvenSpreadPct.toFixed(3)}%</p>
            </div>
          </div>
        </div>
      </div>
      <p className="text-[10px] text-muted-foreground flex items-center gap-1.5">
        <Timer className="w-3 h-3" /> Est. transfer: ~{p.transferMins}m via {input.network}
      </p>
    </div>
  )
}

// ── Live Price Ticker ─────────────────────────────────────────────────────────
function LivePriceTicker({ buyExchange, sellExchange, symbol, onPricesUpdate }: {
  buyExchange: string; sellExchange: string; symbol: string
  onPricesUpdate?: (buy: number, sell: number) => void
}) {
  const [prices, setPrices]   = useState<{ buy: number | null; sell: number | null }>({ buy: null, sell: null })
  const [loading, setLoading] = useState(false)
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null)
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const refresh = useCallback(async () => {
    if (!buyExchange || !sellExchange || !symbol) return
    setLoading(true)
    try {
      const r = await fetchLivePricesForPair(buyExchange, sellExchange, symbol)
      setPrices({ buy: r.buyPrice, sell: r.sellPrice })
      setLastUpdate(new Date())
      if (r.buyPrice && r.sellPrice) onPricesUpdate?.(r.buyPrice, r.sellPrice)
    } catch { /* silent */ }
    finally { setLoading(false) }
  }, [buyExchange, sellExchange, symbol, onPricesUpdate])

  useEffect(() => {
    if (!buyExchange || !sellExchange || !symbol) return
    const initialRefresh = setTimeout(() => { void refresh() }, 0)
    intervalRef.current = setInterval(() => { void refresh() }, 15000)
    return () => {
      clearTimeout(initialRefresh)
      if (intervalRef.current) clearInterval(intervalRef.current)
    }
  }, [buyExchange, sellExchange, symbol, refresh])

  if (!buyExchange || !sellExchange || !symbol) return null

  const spread = prices.buy && prices.sell ? ((prices.sell - prices.buy) / prices.buy) * 100 : null

  return (
    <div className="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-muted/50 border border-border/50">
      <div className="flex items-center gap-1.5 flex-1 min-w-0">
        <div className={`w-1.5 h-1.5 rounded-full ${loading ? 'bg-amber-400 animate-pulse' : 'bg-green-400'}`} />
        <span className="text-[10px] text-muted-foreground shrink-0">Live prices</span>
      </div>
      <div className="flex items-center gap-3 text-[10px]">
        {prices.buy !== null
          ? <span className="text-foreground font-mono">{buyExchange.split(' ')[0]}: <span className="text-foreground font-bold">${prices.buy.toFixed(4)}</span></span>
          : <span className="text-muted-foreground">Fetching...</span>}
        {prices.buy && prices.sell && <ChevronRight className="w-3 h-3 text-muted-foreground" />}
        {prices.sell !== null
          ? <span className="text-foreground font-mono">{sellExchange.split(' ')[0]}: <span className="text-foreground font-bold">${prices.sell.toFixed(4)}</span></span>
          : null}
        {spread !== null && (
          <span className={`font-bold px-1.5 py-0.5 rounded ${spread > 0 ? 'text-green-700 bg-green-500/10' : 'text-red-700 bg-red-500/10'}`}>
            {spread > 0 ? '+' : ''}{spread.toFixed(2)}%
          </span>
        )}
      </div>
      <button onClick={() => void refresh()} title={lastUpdate ? `Updated ${lastUpdate.toLocaleTimeString()}` : 'Waiting for first quote'} className="text-muted-foreground hover:text-muted-foreground transition-colors">
        <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
      </button>
    </div>
  )
}

// ── Trade History Row ─────���────────────────────────────────────────────────────
function TradeRow({ trade, onCancel, onWithdraw, onConfirmDepositAndSell, actionBusy = false }: {
  trade: BotTradeRow
  onCancel?: (id: number) => void
  onWithdraw?: (id: number) => void
  onConfirmDepositAndSell?: (id: number, confirmed: boolean) => void
  actionBusy?: boolean
}) {
  const [expanded, setExpanded] = useState(false)
  const [depositConfirmed, setDepositConfirmed] = useState(false)
  const netProfit = parseFloat(trade.netProfitUsd ?? '0')
  const isProfit = trade.status === 'completed' && netProfit > 0
  const isFinalized = trade.status === 'completed'

  return (
    <div className="border border-border rounded-xl bg-card/60 overflow-hidden">
      <button type="button" className="w-full flex items-center gap-3 px-4 py-3 hover:bg-muted/40 transition-colors text-left" onClick={() => setExpanded(value => !value)} aria-expanded={expanded}>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-foreground font-bold text-sm">{trade.symbol}</span>
            <span className="text-muted-foreground text-[10px]">{trade.buyExchange}</span>
            <MoveRight className="w-3 h-3 text-muted-foreground" />
            <span className="text-muted-foreground text-[10px]">{trade.sellExchange}</span>
            <StatusBadge status={trade.status} />
            <RiskChip level={trade.riskLevel ?? 'Medium'} score={trade.riskScore ?? 50} />
          </div>
          <div className="flex items-center gap-3 mt-1 flex-wrap">
            <span className="text-[10px] text-muted-foreground">Capital: <span className="text-foreground">${parseFloat(trade.amountUsd ?? '0').toFixed(0)}</span></span>
            <span className="text-[10px] text-muted-foreground">Network: <span className="text-foreground">{trade.network}</span></span>
            <span className="text-[10px] text-muted-foreground">{new Date(trade.createdAt).toLocaleString()}</span>
          </div>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <div className="text-right">
            <p className={`font-bold text-sm ${isProfit ? 'text-green-700' : ['failed', 'needs_review'].includes(trade.status) ? 'text-red-700' : 'text-muted-foreground'}`}>
              {!isFinalized && 'Est. '}{isProfit ? '+' : ''}${netProfit.toFixed(2)}
            </p>
            <p className="text-[10px] text-muted-foreground">{parseFloat(trade.netProfitPct ?? '0').toFixed(2)}% {isFinalized ? 'final' : 'estimated'}</p>
          </div>
          {expanded ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
        </div>
      </button>

      {expanded && (
        <div className="px-4 pb-4 space-y-3 border-t border-border">
          <PipelineTracker status={trade.status} />

          {trade.statusDetail && (
            <p className="text-xs text-muted-foreground bg-muted/50 rounded-lg p-2.5 leading-relaxed">{trade.statusDetail}</p>
          )}

          {trade.status === 'awaiting_withdrawal' && onWithdraw && (
            <div className="flex flex-col gap-2 rounded-xl border border-primary/30 bg-primary/5 p-3">
              <p className="text-xs font-semibold text-foreground">Review the network and destination address in the trade details before withdrawing.</p>
              <div className="flex flex-wrap gap-2">
                <Button type="button" onClick={() => onWithdraw(trade.id)} disabled={actionBusy} className="bg-primary text-primary-foreground hover:bg-primary/90">
                  {actionBusy ? 'Submitting withdrawal…' : 'Confirm and withdraw'}
                </Button>
                {onCancel && <Button type="button" variant="outline" onClick={() => onCancel(trade.id)} disabled={actionBusy}>Stop workflow</Button>}
              </div>
            </div>
          )}

          {trade.status === 'awaiting_deposit_confirmation' && onConfirmDepositAndSell && (
            <div className="flex flex-col gap-3 rounded-xl border border-primary/30 bg-primary/5 p-3">
              <label className="flex items-start gap-2 text-xs leading-relaxed text-foreground">
                <input type="checkbox" checked={depositConfirmed} onChange={event => setDepositConfirmed(event.target.checked)} className="mt-0.5 accent-primary" />
                I independently verified the correct asset and network deposit is credited and spendable on the sell account. The server will also check its free balance.
              </label>
              <Button type="button" onClick={() => onConfirmDepositAndSell(trade.id, depositConfirmed)} disabled={actionBusy || !depositConfirmed} className="bg-primary text-primary-foreground hover:bg-primary/90">
                {actionBusy ? 'Submitting sell…' : 'Confirm deposit and sell'}
              </Button>
            </div>
          )}

          {['failed', 'cancelled', 'needs_review'].includes(trade.status) && onCancel && trade.status === 'needs_review' && (
            <p className="text-xs font-semibold text-red-700">Automatic retries are disabled. Reconcile the order or transfer directly with the exchange before taking another action.</p>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {[
              { label: 'Asset Quantity', value: `${parseFloat(trade.amount ?? '0').toFixed(8)} ${trade.symbol}` },
              { label: 'Buy Price', value: `$${parseFloat(trade.buyPrice ?? '0').toFixed(4)}` },
              { label: 'Sell Price', value: `$${parseFloat(trade.sellPrice ?? '0').toFixed(4)}` },
              { label: 'Gross Profit', value: `$${parseFloat(trade.grossProfitUsd ?? '0').toFixed(2)}` },
              { label: 'Estimated Fees', value: `-$${(parseFloat(trade.feeBuyUsd ?? '0') + parseFloat(trade.feeSellUsd ?? '0') + parseFloat(trade.feeNetworkUsd ?? '0')).toFixed(2)}`, red: true },
            ].map(item => (
              <div key={item.label} className="bg-muted/50 rounded-lg p-2.5">
                <p className="text-[10px] text-muted-foreground">{item.label}</p>
                <p className={`text-xs font-bold ${(item as {red?: boolean}).red ? 'text-red-700' : 'text-foreground'}`}>{item.value}</p>
              </div>
            ))}
          </div>

          {(trade.buyOrderId || trade.sellOrderId || trade.withdrawTxId || trade.destinationAddr) && (
            <div className="space-y-1.5 bg-muted/30 rounded-xl p-3">
              {trade.buyOrderId && <div className="flex items-center gap-2 text-[10px]"><span className="text-muted-foreground w-28 shrink-0">Buy Order ID</span><span className="text-foreground font-mono truncate flex-1">{trade.buyOrderId}</span><CopyBtn text={trade.buyOrderId} /></div>}
              {trade.sellOrderId && <div className="flex items-center gap-2 text-[10px]"><span className="text-muted-foreground w-28 shrink-0">Sell Order ID</span><span className="text-foreground font-mono truncate flex-1">{trade.sellOrderId}</span><CopyBtn text={trade.sellOrderId} /></div>}
              {trade.withdrawTxId && <div className="flex items-center gap-2 text-[10px]"><span className="text-muted-foreground w-28 shrink-0">Withdraw TX</span><span className="text-foreground font-mono truncate flex-1">{trade.withdrawTxId}</span><CopyBtn text={trade.withdrawTxId} /></div>}
              {trade.destinationAddr && <div className="flex items-center gap-2 text-[10px]"><span className="text-muted-foreground w-28 shrink-0">Sell deposit address</span><span className="text-foreground font-mono truncate flex-1">{trade.destinationAddr}</span><CopyBtn text={trade.destinationAddr} /></div>}
            </div>
          )}

          {trade.errorMessage && (
            <div className="flex items-start gap-2 p-3 bg-red-500/10 border border-red-500/20 rounded-xl">
              <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
              <p className="text-[10px] text-red-700 leading-relaxed">{trade.errorMessage}</p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ── Analytics View ─────────────────────────────────────────────────────────────
function AnalyticsView({ history }: { history: BotTradeRow[] }) {
  const completed  = history.filter(t => t.status === 'completed')
  const totalProfit = completed.reduce((s, t) => s + parseFloat(t.netProfitUsd ?? '0'), 0)
  const winRate     = completed.length > 0 ? (completed.filter(t => parseFloat(t.netProfitUsd ?? '0') > 0).length / completed.length) * 100 : 0
  const avgProfit   = completed.length > 0
    ? totalProfit / completed.length
    : 0
  const totalCapital = completed.reduce((s, t) => s + parseFloat(t.amountUsd ?? '0'), 0)
  const overallROI   = totalCapital > 0 ? (totalProfit / totalCapital) * 100 : 0

  // Exchange pair breakdown
  const pairMap: Record<string, { count: number; profit: number }> = {}
  for (const t of completed) {
    const key = `${t.buyExchange} → ${t.sellExchange}`
    if (!pairMap[key]) pairMap[key] = { count: 0, profit: 0 }
    pairMap[key].count++
    pairMap[key].profit += parseFloat(t.netProfitUsd ?? '0')
  }
  const topPairs = Object.entries(pairMap).sort((a, b) => b[1].profit - a[1].profit).slice(0, 5)

  // Symbol breakdown
  const symMap: Record<string, { count: number; profit: number }> = {}
  for (const t of completed) {
    if (!symMap[t.symbol]) symMap[t.symbol] = { count: 0, profit: 0 }
    symMap[t.symbol].count++
    symMap[t.symbol].profit += parseFloat(t.netProfitUsd ?? '0')
  }
  const topSymbols = Object.entries(symMap).sort((a, b) => b[1].profit - a[1].profit).slice(0, 5)

  const statCards = [
    { label: 'Total Trades',  value: history.length.toString(),         sub: 'all time',                      color: 'text-foreground'     },
    { label: 'Win Rate',      value: `${winRate.toFixed(1)}%`,          sub: `${completed.length} completed`,  color: 'text-green-700' },
    { label: 'Estimated Net P&L', value: `$${totalProfit.toFixed(2)}`, sub: `Completed only · ROI ${overallROI.toFixed(2)}%`, color: totalProfit >= 0 ? 'text-green-700' : 'text-red-700' },
    { label: 'Avg. Estimated P&L', value: `$${avgProfit.toFixed(2)}`, sub: 'per completed trade', color: avgProfit >= 0 ? 'text-amber-700' : 'text-red-700' },
  ]

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {statCards.map(s => (
          <Card key={s.label} className="bg-card border-border p-4 text-center">
            <p className="text-[10px] text-muted-foreground uppercase tracking-wider">{s.label}</p>
            <p className={`text-xl font-bold mt-1 ${s.color}`}>{s.value}</p>
            <p className="text-[10px] text-muted-foreground mt-0.5">{s.sub}</p>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {topPairs.length > 0 && (
          <Card className="bg-card border-border p-4 space-y-3">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Top Exchange Pairs</p>
            <div className="space-y-2">
              {topPairs.map(([pair, stats]) => {
                const maxProfit = Math.max(...topPairs.map(([, item]) => Math.abs(item.profit)), 1)
                return (
                  <div key={pair} className="space-y-1">
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="text-foreground font-medium">{pair}</span>
                      <div className="flex items-center gap-2">
                        <span className="text-muted-foreground">{stats.count}x</span>
                        <span className={`font-bold ${stats.profit >= 0 ? 'text-green-700' : 'text-red-700'}`}>{stats.profit > 0 ? '+' : ''}${stats.profit.toFixed(2)}</span>
                      </div>
                    </div>
                    <div className="h-1.5 bg-muted rounded-full overflow-hidden">
                      <div className={`h-full rounded-full ${stats.profit >= 0 ? 'bg-green-500/60' : 'bg-red-500/60'}`} style={{ width: `${(Math.abs(stats.profit) / maxProfit) * 100}%` }} />
                    </div>
                  </div>
                )
              })}
            </div>
          </Card>
        )}

        {topSymbols.length > 0 && (
          <Card className="bg-card border-border p-4 space-y-3">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Top Coins by Profit</p>
            <div className="space-y-2">
              {topSymbols.map(([sym, stats]) => {
                const maxProfit = Math.max(...topSymbols.map(([, item]) => Math.abs(item.profit)), 1)
                return (
                  <div key={sym} className="space-y-1">
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="text-foreground font-bold">{sym}</span>
                      <div className="flex items-center gap-2">
                        <span className="text-muted-foreground">{stats.count} trades</span>
                        <span className={`font-bold ${stats.profit >= 0 ? 'text-amber-700' : 'text-red-700'}`}>{stats.profit > 0 ? '+' : ''}${stats.profit.toFixed(2)}</span>
                      </div>
                    </div>
                    <div className="h-1.5 bg-muted rounded-full overflow-hidden">
                      <div className={`h-full rounded-full ${stats.profit >= 0 ? 'bg-amber-500/60' : 'bg-red-500/60'}`} style={{ width: `${(Math.abs(stats.profit) / maxProfit) * 100}%` }} />
                    </div>
                  </div>
                )
              })}
            </div>
          </Card>
        )}
      </div>

      {history.length === 0 && (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <BarChart3 className="w-10 h-10 text-foreground mb-3" />
          <p className="text-muted-foreground text-sm font-medium">No analytics yet</p>
          <p className="text-muted-foreground text-xs mt-1">Execute trades to see performance analytics.</p>
        </div>
      )}
    </div>
  )
}

// ── Network Fee Comparison Table ──────────────────────────────────────────────
function NetworkFeeComparison({ symbol, amountUsd }: { symbol: string; amountUsd: number }) {
  if (!symbol || amountUsd <= 0) return null
  const rows = NETWORKS.map(n => {
    const withdrawFee = NETWORK_WITHDRAW_FEE_USD[n.id] ?? 2
    const totalFeeEst = withdrawFee + (amountUsd * 0.002) // rough taker fee both sides
    const isSupported = !symbol || (NETWORK_SUPPORTED_COINS[n.id] ?? []).includes(symbol) || (NETWORK_SUPPORTED_COINS[n.id] ?? []).length === 0
    return { ...n, withdrawFee, totalFeeEst, isSupported }
  })
  const cheapest = rows.filter(r => r.isSupported).sort((a, b) => a.totalFeeEst - b.totalFeeEst)[0]

  return (
    <div className="rounded-xl border border-border/60 bg-muted/40 overflow-hidden">
      <div className="flex items-center gap-2 px-3 py-2 border-b border-border/50">
        <BarChart3 className="w-3.5 h-3.5 text-muted-foreground" />
        <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider flex-1">Network Fee Comparison</p>
        <span className="text-[9px] text-muted-foreground">for ${amountUsd.toLocaleString()} capital</span>
      </div>
      <div className="divide-y divide-border/60">
        {rows.map(n => (
          <div key={n.id} className={`flex items-center gap-3 px-3 py-2 ${!n.isSupported ? 'opacity-30' : n.id === cheapest?.id ? 'bg-green-500/5' : ''}`}>
            <span className={`text-[10px] font-bold w-16 shrink-0 ${n.color}`}>{n.label}</span>
            <span className="text-[9px] text-muted-foreground flex-1">{n.sub}</span>
            <span className="text-[10px] text-muted-foreground font-mono w-12 text-right">{n.time}</span>
            <span className="text-[10px] text-foreground font-mono w-12 text-right">${n.withdrawFee.toFixed(1)}</span>
            {n.id === cheapest?.id && n.isSupported && (
              <span className="text-[9px] text-green-700 bg-green-500/10 border border-green-500/20 rounded px-1.5 font-bold shrink-0">CHEAPEST</span>
            )}
            {!n.isSupported && (
              <span className="text-[9px] text-muted-foreground border border-border/40 rounded px-1.5 shrink-0">N/A</span>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

// ── Execution Log Feed ─────────────────────────────────────────────────────────
type LogEntry = { ts: Date; level: 'info' | 'warn' | 'error' | 'success'; msg: string }

function ExecutionLog({ entries }: { entries: LogEntry[] }) {
  const scrollRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight
  }, [entries])

  if (entries.length === 0) return null

  return (
    <div className="rounded-xl border border-border/50 bg-background overflow-hidden">
      <div className="flex items-center gap-2 px-3 py-2 border-b border-border">
        <div className="flex gap-1">
          <span className="w-2 h-2 rounded-full bg-red-500/60" />
          <span className="w-2 h-2 rounded-full bg-amber-500/60" />
          <span className="w-2 h-2 rounded-full bg-green-500/60" />
        </div>
        <p className="text-[10px] font-mono text-muted-foreground flex-1">execution.log</p>
        <span className="text-[9px] text-muted-foreground">{entries.length} entries</span>
      </div>
      <div ref={scrollRef} className="max-h-48 overflow-y-auto p-3 space-y-1 font-mono scrollbar-thin">
        {entries.map((e, i) => (
          <div key={i} className="flex items-start gap-2 text-[10px] leading-relaxed">
            <span className="text-muted-foreground shrink-0 select-none">
              {e.ts.toTimeString().slice(0, 8)}
            </span>
            <span className={`font-bold shrink-0 w-12 ${
              e.level === 'success' ? 'text-green-700' :
              e.level === 'error'   ? 'text-red-700'   :
              e.level === 'warn'    ? 'text-amber-700'  :
              'text-muted-foreground'
            }`}>[{e.level.toUpperCase().slice(0,4)}]</span>
            <span className={`${
              e.level === 'success' ? 'text-green-700' :
              e.level === 'error'   ? 'text-red-700'   :
              e.level === 'warn'    ? 'text-amber-700'  :
              'text-muted-foreground'
            }`}>{e.msg}</span>
          </div>
        ))}
        {entries[entries.length - 1]?.level !== 'success' && entries[entries.length - 1]?.level !== 'error' && (
          <div className="flex items-center gap-2 text-[10px]">
            <span className="text-muted-foreground">
              {new Date().toTimeString().slice(0, 8)}
            </span>
            <span className="text-amber-700 font-bold">[INFO]</span>
            <span className="text-muted-foreground animate-pulse">waiting...</span>
          </div>
        )}
      </div>
    </div>
  )
}

// ── Opportunity Refresh Ticker ─────────────────────────────────────────────────
function RefreshCountdown({ onRefresh, intervalSecs = 30 }: { onRefresh: () => void; intervalSecs?: number }) {
  const [remaining, setRemaining] = useState(intervalSecs)
  useEffect(() => {
    const tick = setInterval(() => {
      setRemaining(r => {
        if (r <= 1) { onRefresh(); return intervalSecs }
        return r - 1
      })
    }, 1000)
    return () => clearInterval(tick)
  }, [onRefresh, intervalSecs])
  const pct = ((intervalSecs - remaining) / intervalSecs) * 100

  return (
    <div className="flex items-center gap-2 px-3 py-1.5">
      <div className="relative w-3.5 h-3.5 shrink-0">
        <svg className="w-3.5 h-3.5 -rotate-90" viewBox="0 0 14 14">
          <circle cx="7" cy="7" r="5" strokeWidth="1.5" className="stroke-slate-700" fill="none" />
          <circle cx="7" cy="7" r="5" strokeWidth="1.5"
            stroke="#f59e0b" fill="none" strokeDasharray={`${2 * Math.PI * 5}`}
            strokeDashoffset={`${2 * Math.PI * 5 * (1 - pct / 100)}`}
            strokeLinecap="round" />
        </svg>
      </div>
      <span className="text-[10px] text-muted-foreground">Auto-refresh in <span className="text-amber-700 font-mono font-bold">{remaining}s</span></span>
    </div>
  )
}

// ── Post-Trade Next Opportunity Recommender ────────────────────────────────────
function NextOpportunityCard({ opps, lastTrade, onSelect }: {
  opps: Opportunity[]
  lastTrade: BotTradeRow
  onSelect: (opp: Opportunity) => void
}) {
  const next = opps
    .filter(o => o.netProfit > 0 && !(o.buyExchange === lastTrade.buyExchange && o.sellExchange === lastTrade.sellExchange && o.symbol === lastTrade.symbol))
    .sort((a, b) => b.netProfit - a.netProfit)[0]

  if (!next) return null

  return (
    <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-3 space-y-2">
      <div className="flex items-center gap-2">
        <Zap className="w-3.5 h-3.5 text-amber-700 shrink-0" />
        <p className="text-[10px] font-semibold text-amber-700 uppercase tracking-wider">Next Best Opportunity</p>
      </div>
      <div className="flex items-center justify-between">
        <div>
          <p className="text-foreground font-bold text-sm">{next.symbol}</p>
          <p className="text-[10px] text-muted-foreground">{next.buyExchange} &rarr; {next.sellExchange}</p>
          <p className="text-[10px] text-muted-foreground font-mono">${next.buyPrice.toFixed(4)} &rarr; ${next.sellPrice.toFixed(4)}</p>
        </div>
        <div className="text-right space-y-1">
          <p className="text-green-700 font-bold">+{next.netProfit.toFixed(2)}%</p>
          <button onClick={() => onSelect(next)}
            className="text-[10px] px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-black font-bold rounded-lg transition-colors">
            Load Trade
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Triangle Arbitrage Route ───────────────────────────────────────────────────
function TriangleRouteCard({ symbol, buyExchange, sellExchange, opps }: {
  symbol: string; buyExchange: string; sellExchange: string; opps: Opportunity[]
}) {
  if (!symbol || !buyExchange || !sellExchange) return null

  // Find a 3rd exchange that has a better sell rate creating a triangle
  const thirdLeg = opps
    .filter(o => o.symbol === symbol && o.buyExchange === sellExchange && o.sellExchange !== buyExchange)
    .sort((a, b) => b.netProfit - a.netProfit)[0]

  if (!thirdLeg) return null

  const totalProfit = opps.find(o =>
    o.symbol === symbol && o.buyExchange === buyExchange && o.sellExchange === sellExchange
  )?.netProfit ?? 0

  const triangleProfit = (totalProfit + thirdLeg.netProfit) * 0.7 // conservative estimate

  return (
    <div className="rounded-xl border border-purple-500/20 bg-purple-500/5 p-3 space-y-2.5">
      <div className="flex items-center gap-2">
        <Layers className="w-3.5 h-3.5 text-purple-700 shrink-0" />
        <p className="text-[10px] font-semibold text-purple-700 uppercase tracking-wider">Triangle Route Detected</p>
        <span className="ml-auto text-[9px] px-1.5 py-0.5 rounded bg-purple-500/15 border border-purple-500/25 text-purple-700 font-bold">3-LEG</span>
      </div>
      <div className="flex items-center gap-2 text-[10px]">
        <div className="flex-1 text-center">
          <p className="text-muted-foreground font-semibold">{buyExchange}</p>
          <p className="text-[9px] text-muted-foreground">Buy {symbol}</p>
        </div>
        <ChevronRight className="w-3 h-3 text-muted-foreground shrink-0" />
        <div className="flex-1 text-center">
          <p className="text-muted-foreground font-semibold">{sellExchange}</p>
          <p className="text-[9px] text-muted-foreground">Sell / Re-buy</p>
        </div>
        <ChevronRight className="w-3 h-3 text-muted-foreground shrink-0" />
        <div className="flex-1 text-center">
          <p className="text-muted-foreground font-semibold">{thirdLeg.sellExchange}</p>
          <p className="text-[9px] text-muted-foreground">Final Sell</p>
        </div>
      </div>
      <div className="flex items-center justify-between text-[10px]">
        <span className="text-muted-foreground">Est. combined net profit</span>
        <span className="text-purple-700 font-bold">+{triangleProfit.toFixed(2)}%</span>
      </div>
      <p className="text-[9px] text-muted-foreground">Triangle route requires 2 sequential trades and 2 network transfers — higher fees but potentially greater return. Execute as two separate bot trades.</p>
    </div>
  )
}

// ── Contract Address Verifier ──────────────────────────────────────────────────
function ContractAddressPanel({ symbol, network }: { symbol: string; network: string }) {
  const [copied, setCopied] = useState(false)
  if (!symbol || !network) return null
  const result = checkContractAddress(symbol, network)

  const copy = async (text: string) => {
    await navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <div className={`rounded-xl border p-3 space-y-2 ${result.isVerified ? 'bg-muted/40 border-border/60' : 'bg-amber-500/5 border-amber-500/20'}`}>
      <div className="flex items-center gap-2">
        <FileCode2 className={`w-3.5 h-3.5 shrink-0 ${result.isVerified ? 'text-green-700' : 'text-amber-700'}`} />
        <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider flex-1">Contract Address — {symbol} on {network}</p>
        {result.isVerified
          ? <CheckCircle2 className="w-3.5 h-3.5 text-green-700 shrink-0" />
          : <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0" />}
      </div>
      {result.isNative && (
        <div className="flex items-center gap-2">
          <span className="text-[10px] px-2 py-0.5 rounded bg-blue-500/15 border border-blue-500/25 text-blue-700 font-semibold">NATIVE COIN</span>
          <span className="text-[10px] text-muted-foreground">{symbol} is the base currency on {network} — no contract risk</span>
        </div>
      )}
      {!result.isNative && result.address && (
        <div className="flex items-center gap-2 bg-card rounded-lg px-3 py-2 font-mono">
          <Hash className="w-3 h-3 text-muted-foreground shrink-0" />
          <span className="text-[10px] text-foreground flex-1 truncate">{result.address}</span>
          <button onClick={() => copy(result.address!)} className="text-muted-foreground hover:text-foreground transition-colors shrink-0">
            {copied ? <Check className="w-3 h-3 text-green-700" /> : <Copy className="w-3 h-3" />}
          </button>
        </div>
      )}
      {result.warning && (
        <p className="text-[10px] text-amber-700 flex items-start gap-1.5">
          <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" />
          {result.warning}
        </p>
      )}
      {result.isVerified && !result.isNative && result.address && (
        <p className="text-[10px] text-muted-foreground">Verify this matches the contract on both {'{'}buy{'}'} and {'{'}sell{'}'} exchange deposit pages before executing.</p>
      )}
    </div>
  )
}

// ── Volume Validator Panel ─────────────────────────────────────────────────────
function VolumeValidatorPanel({ symbol, capitalUsd, volume24hUsd, buyExchange, sellExchange }: {
  symbol: string; capitalUsd: number; volume24hUsd: number; buyExchange: string; sellExchange: string
}) {
  if (!symbol || capitalUsd <= 0) return null
  const result = validateVolume(capitalUsd, volume24hUsd)
  const pct = result.pct

  return (
    <div className={`rounded-xl border p-3 space-y-2.5 ${!result.safe ? 'bg-red-500/5 border-red-500/20' : result.warning ? 'bg-amber-500/5 border-amber-500/20' : 'bg-muted/40 border-border/60'}`}>
      <div className="flex items-center gap-2">
        <BarChart2 className={`w-3.5 h-3.5 shrink-0 ${!result.safe ? 'text-red-700' : result.warning ? 'text-amber-700' : 'text-green-700'}`} />
        <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider flex-1">Volume Impact Check</p>
        {!result.safe
          ? <span className="text-[9px] px-1.5 py-0.5 rounded bg-red-500/15 border border-red-500/25 text-red-700 font-bold">HIGH IMPACT</span>
          : result.warning
          ? <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/25 text-amber-700 font-bold">CAUTION</span>
          : <span className="text-[9px] px-1.5 py-0.5 rounded bg-green-500/15 border border-green-500/25 text-green-700 font-bold">SAFE</span>}
      </div>
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[10px]">
          <span className="text-muted-foreground">Capital / 24h Volume</span>
          <span className={`font-bold font-mono ${pct > 5 ? 'text-red-700' : pct > 1 ? 'text-amber-700' : 'text-green-700'}`}>
            {pct.toFixed(3)}%
          </span>
        </div>
        <div className="w-full h-1.5 bg-muted rounded-full overflow-hidden">
          <div className={`h-full rounded-full transition-all ${pct > 5 ? 'bg-red-400' : pct > 1 ? 'bg-amber-400' : 'bg-green-400'}`}
            style={{ width: `${Math.min(100, pct * 10)}%` }} />
        </div>
        <div className="flex items-center justify-between text-[10px]">
          <span className="text-muted-foreground">Safe: under 1%</span>
          <span className="text-muted-foreground">
            24h vol: ${volume24hUsd >= 1_000_000 ? `${(volume24hUsd / 1_000_000).toFixed(1)}M` : `${(volume24hUsd / 1000).toFixed(0)}K`}
          </span>
        </div>
      </div>
      {result.warning && (
        <p className="text-[10px] text-amber-700">{result.warning}</p>
      )}
      <div className="grid grid-cols-2 gap-2 pt-0.5">
        {[
          { label: `${buyExchange} volume`, value: volume24hUsd > 0 ? `$${((volume24hUsd * 0.45) / 1_000_000).toFixed(1)}M` : 'N/A' },
          { label: `${sellExchange} volume`, value: volume24hUsd > 0 ? `$${((volume24hUsd * 0.38) / 1_000_000).toFixed(1)}M` : 'N/A' },
        ].map(s => (
          <div key={s.label} className="bg-card/60 rounded-lg px-2.5 py-2">
            <p className="text-[9px] text-muted-foreground truncate">{s.label}</p>
            <p className="text-xs font-bold text-foreground font-mono">{s.value}</p>
          </div>
        ))}
      </div>
    </div>
  )
}

// ── Blockchain Transfer Timer ──────────────────────────────────────────────────
function TransferTimerPanel({ network, startedAt }: { network: string; startedAt: Date | null }) {
  const [elapsed, setElapsed] = useState(0)
  const timing = getTransferTiming(network)

  useEffect(() => {
    if (!startedAt) return
    const interval = setInterval(() => {
      setElapsed(Math.floor((Date.now() - startedAt.getTime()) / 1000))
    }, 1000)
    return () => clearInterval(interval)
  }, [startedAt])

  const pct           = startedAt ? timing.progressPct(elapsed) : 0
  const blocksElapsed = startedAt ? Math.floor(elapsed / timing.blockTimeSecs) : 0
  const confirmations = Math.min(blocksElapsed, timing.minConfirmations)
  const isSettled     = startedAt ? timing.isSettled(elapsed) : false

  return (
    <div className={`rounded-xl border p-3 space-y-3 ${isSettled ? 'bg-green-500/5 border-green-500/20' : startedAt ? 'bg-amber-500/5 border-amber-500/20' : 'bg-muted/40 border-border/60'}`}>
      <div className="flex items-center gap-2">
        <Hourglass className={`w-3.5 h-3.5 shrink-0 ${isSettled ? 'text-green-700' : startedAt ? 'text-amber-700 animate-pulse' : 'text-muted-foreground'}`} />
        <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider flex-1">Blockchain Transfer Timer</p>
        {isSettled
          ? <span className="text-[9px] px-1.5 py-0.5 rounded bg-green-500/15 border border-green-500/25 text-green-700 font-bold">SETTLED</span>
          : startedAt
          ? <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/25 text-amber-700 font-bold animate-pulse">IN TRANSIT</span>
          : <span className="text-[9px] px-1.5 py-0.5 rounded bg-muted/40 border border-border/40 text-muted-foreground font-bold">IDLE</span>}
      </div>

      {/* Progress bar */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[10px]">
          <span className="text-muted-foreground font-mono">{confirmations}/{timing.minConfirmations} confirmations</span>
          <span className={`font-bold ${isSettled ? 'text-green-700' : startedAt ? 'text-amber-700' : 'text-muted-foreground'}`}>
            {startedAt ? timing.etaText(elapsed) : `~${timing.estimatedMins}m est.`}
          </span>
        </div>
        <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
          <div className={`h-full rounded-full transition-all duration-1000 ${isSettled ? 'bg-green-400' : 'bg-amber-400'}`}
            style={{ width: `${pct}%` }} />
        </div>
      </div>

      {/* Network stats grid */}
      <div className="grid grid-cols-3 gap-2">
        {[
          { label: 'Network',      value: network                           },
          { label: 'Block Time',   value: `${timing.blockTimeSecs}s`        },
          { label: 'Min Confirms', value: String(timing.minConfirmations)   },
        ].map(s => (
          <div key={s.label} className="bg-card/60 rounded-lg px-2 py-1.5 text-center">
            <p className="text-[9px] text-muted-foreground">{s.label}</p>
            <p className="text-[11px] font-bold text-foreground font-mono">{s.value}</p>
          </div>
        ))}
      </div>

      {!startedAt && (
        <p className="text-[10px] text-muted-foreground text-center">Timer begins after withdrawal submission. Verify the deposit on the destination exchange before selling.</p>
      )}
    </div>
  )
}

// ── Spread Freshness Indicator ─────────────────────────────────────────────────
function SpreadFreshnessBar({ detectedAt }: { detectedAt: string }) {
  const [now, setNow] = useState<number | null>(null)
  useEffect(() => {
    const i = setInterval(() => setNow(Date.now()), 5000)
    return () => clearInterval(i)
  }, [])

  const f = getSpreadFreshness(detectedAt, now ?? undefined)
  const maxWindow = 15 * 60 // 15 min window
  const pct = Math.max(0, 100 - (f.ageSeconds / maxWindow) * 100)

  return (
    <div className="flex items-center gap-3 px-3 py-2 rounded-xl bg-muted/50 border border-border/50">
      <Activity className={`w-3.5 h-3.5 shrink-0 ${f.color}`} />
      <div className="flex-1 space-y-1 min-w-0">
        <div className="flex items-center justify-between">
          <span className="text-[10px] text-muted-foreground">Spread detected</span>
          <span className={`text-[10px] font-bold ${f.color}`}>{f.label}</span>
        </div>
        <div className="w-full h-1 bg-muted rounded-full overflow-hidden">
          <div className={`h-full rounded-full transition-all ${f.isExpired ? 'bg-red-400' : f.isStale ? 'bg-orange-400' : f.isFresh ? 'bg-green-400' : 'bg-amber-400'}`}
            style={{ width: `${pct}%` }} />
        </div>
      </div>
      {f.isExpired && (
        <span className="text-[9px] text-red-700 border border-red-500/30 rounded px-1.5 py-0.5 font-bold shrink-0">RESCAN</span>
      )}
    </div>
  )
}

// ── Main Component ─────────────────────────────────────────────────────────────
export function ArbitrageBotPanel({ initialOpportunity, initialAmountUsd }: {
  initialOpportunity?: Opportunity
  initialAmountUsd?: number
} = {}) {
  const [view, setView]               = useState<ViewTab>('setup')
  const [opps, setOpps]               = useState<Opportunity[]>(() => initialOpportunity ? [initialOpportunity] : [])
  const { data: tradeData, mutate: refreshTradeData } = useSWR('arbitrage-bot-user-data', async () => {
    const [history, accounts] = await Promise.all([getBotTradeHistory(50), getBotTradeAccounts()])
    return { history, accounts }
  }, { revalidateOnFocus: true, shouldRetryOnError: false })
  const history = tradeData?.history ?? []
  const tradeAccounts = tradeData?.accounts ?? EMPTY_TRADE_ACCOUNTS
  const [selectedBuyAccountId, setSelectedBuyAccountId] = useState<string | null>(null)
  const [selectedSellAccountId, setSelectedSellAccountId] = useState<string | null>(null)
  const [actionTradeId, setActionTradeId] = useState<number | null>(null)
  const executionRequestId = useRef<string | null>(null)
  const executionLock = useRef(false)
  const [loading, setLoading]         = useState(false)
  const [executing, setExecuting]     = useState(false)
  const [showChecklist, setShowChecklist] = useState(false)
  const [safetyChecks, setSafetyChecks]   = useState<SafetyCheck[]>([])
  const [lastResult, setLastResult]   = useState<BotTradeRow | null>(null)
  const [showAdvanced, setShowAdvanced]               = useState(false)
  const [executionLog, setExecutionLog]               = useState<LogEntry[]>([])
  const [showFeeTable, setShowFeeTable]               = useState(false)

  const addLog = useCallback((level: LogEntry['level'], msg: string) => {
    setExecutionLog(prev => [...prev, { ts: new Date(), level, msg }])
  }, [])

  // Form state
  const [selectedOpp,    setSelectedOpp]    = useState<Opportunity | null>(initialOpportunity ?? null)
  const [manualMode,     setManualMode]     = useState(false)
  const [buyExchange,    setBuyExchange]    = useState(initialOpportunity?.buyExchange ?? '')
  const [sellExchange,   setSellExchange]   = useState(initialOpportunity?.sellExchange ?? '')
  const [symbol,         setSymbol]         = useState(initialOpportunity?.symbol ?? '')
  const [network,        setNetwork]        = useState('TRC20')
  const [amountUsd,      setAmountUsd]      = useState(initialAmountUsd ? String(initialAmountUsd) : '')
  const [slippage,       setSlippage]       = useState('0.1')
  const [minProfit,      setMinProfit]      = useState('0.5')
  const [liveBuyPrice,   setLiveBuyPrice]   = useState<number | null>(null)
  const [liveSellPrice,  setLiveSellPrice]  = useState<number | null>(null)

  const effectiveBuyAccountId = selectedBuyAccountId ?? String(tradeAccounts.find(account => account.exchangeLabel === buyExchange)?.id ?? '')
  const effectiveSellAccountId = selectedSellAccountId ?? String(tradeAccounts.find(account => account.exchangeLabel === sellExchange)?.id ?? '')

  const handleOpportunitySelect = (opportunity: Opportunity | null) => {
    setSelectedOpp(opportunity)
    if (!opportunity) return
    setBuyExchange(opportunity.buyExchange)
    setSellExchange(opportunity.sellExchange)
    setSymbol(opportunity.symbol)
    const buyAccount = tradeAccounts.find(account => account.exchangeLabel === opportunity.buyExchange)
    const sellAccount = tradeAccounts.find(account => account.exchangeLabel === opportunity.sellExchange)
    setSelectedBuyAccountId(buyAccount ? String(buyAccount.id) : null)
    setSelectedSellAccountId(sellAccount ? String(sellAccount.id) : null)
  }

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const [oppsData] = await Promise.all([getMarketOpportunities(), refreshTradeData()])
      if (oppsData) setOpps(oppsData)
    } catch { /* silent */ }
    finally { setLoading(false) }
  }, [refreshTradeData])

  // No auto-load — user triggers manually to avoid duplicate scanning

  const buildInput = useCallback((): BotTradeInput | null => {
    const amt = parseFloat(amountUsd)
    const buyAccount = tradeAccounts.find(account => String(account.id) === effectiveBuyAccountId && account.exchangeLabel === buyExchange)
    const sellAccount = tradeAccounts.find(account => String(account.id) === effectiveSellAccountId && account.exchangeLabel === sellExchange)
    if (!symbol || !buyExchange || !sellExchange || !network || !buyAccount || !sellAccount || isNaN(amt) || amt < 50 || amt > 2500) return null
    const opp       = opps.find(o => o.symbol === symbol && o.buyExchange === buyExchange && o.sellExchange === sellExchange)
    const bp        = liveBuyPrice  ?? opp?.buyPrice  ?? 1
    const sp        = liveSellPrice ?? opp?.sellPrice ?? 1
    const amount    = amt / bp
    return {
      symbol, network, buyExchange, sellExchange,
      buyPrice: bp, sellPrice: sp, amount, amountUsd: amt,
      riskLevel:         opp?.risk ?? 'Medium',
      riskScore:         opp?.risk === 'Low' ? 15 : opp?.risk === 'High' ? 65 : 35,
      slippagePct:       parseFloat(slippage) || 0.1,
      minNetProfitUsd:   parseFloat(minProfit) || 0.5,
    }
  }, [symbol, network, buyExchange, sellExchange, amountUsd, slippage, minProfit, liveBuyPrice, liveSellPrice, opps, tradeAccounts, effectiveBuyAccountId, effectiveSellAccountId])

  const handleRunChecks = () => {
    const input = buildInput()
    if (!input) return
    const opp = selectedOpp ?? opps.find(o => o.symbol === symbol && o.buyExchange === buyExchange && o.sellExchange === sellExchange)
    const volume24hUsd     = opp ? opp.volume24h * (opp.buyPrice || 1) : 0
    const spreadAgeSeconds = opp ? Math.floor((Date.now() - new Date(opp.detectedAt).getTime()) / 1000) : undefined
    const checks = runSafetyChecks({ ...input, volume24hUsd, spreadAgeSeconds })
    setSafetyChecks(checks)
    setExecutionLog([])
    addLog('info', `Safety check initiated — ${input.symbol} ${input.buyExchange} → ${input.sellExchange}`)
    addLog('info', `Capital: $${input.amountUsd} | Network: ${input.network} | Slippage: ${input.slippagePct}%`)
    addLog('info', `Live buy: $${input.buyPrice.toFixed(4)} | Live sell: $${input.sellPrice.toFixed(4)}`)
    checks.forEach(c => {
      if (c.status === 'fail')  addLog('error', `[FAIL] ${c.label}: ${c.detail}`)
      else if (c.status === 'warn') addLog('warn', `[WARN] ${c.label}: ${c.detail}`)
      else addLog('info', `[PASS] ${c.label}`)
    })
    const fails = checks.filter(c => c.status === 'fail').length
    const warns = checks.filter(c => c.status === 'warn').length
    addLog(fails > 0 ? 'error' : warns > 0 ? 'warn' : 'success',
      `Check complete — ${checks.length - fails - warns} pass, ${warns} warn, ${fails} fail`)
    setShowChecklist(true)
  }

  const handleExecute = async () => {
    const input = buildInput()
    if (!input || executionLock.current) return
    const buyAccountId = Number(selectedBuyAccountId)
    const sellAccountId = Number(selectedSellAccountId)
    if (!Number.isSafeInteger(buyAccountId) || !Number.isSafeInteger(sellAccountId)) return
    executionLock.current = true
    const requestId = executionRequestId.current ?? globalThis.crypto.randomUUID()
    executionRequestId.current = requestId
    setExecuting(true)
    setShowChecklist(false)
    try {
      addLog('info', 'Submitting one explicitly confirmed live buy order. No withdrawal or sell is automatic.')
      const result = await executeBotTrade({
        ...input,
        buyAccountId,
        sellAccountId,
        requestId,
        liveOrderConfirmation: true,
      })
      executionRequestId.current = null
      setLastResult(result)
      if (result.status === 'awaiting_withdrawal') {
        addLog('success', `Buy fill confirmed. Review the destination details in trade history before authorizing withdrawal.`)
      } else if (result.status === 'needs_review') {
        addLog('error', `Exchange response needs manual review: ${result.errorMessage ?? result.statusDetail ?? 'Check the exchange before retrying.'}`)
      } else {
        addLog('info', `Trade status: ${result.status} — ${result.statusDetail ?? ''}`)
      }
      await refreshTradeData()
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown'
      if (message.includes('already used for different trade details')) executionRequestId.current = null
      addLog('error', `Trade request rejected: ${message}`)
    } finally {
      executionLock.current = false
      setExecuting(false)
    }
  }

  const handleWithdraw = async (tradeId: number) => {
    setActionTradeId(tradeId)
    try {
      const result = await submitBotWithdrawal(tradeId)
      setLastResult(result)
      await refreshTradeData()
      addLog(result.status === 'awaiting_deposit_confirmation' ? 'success' : 'error', result.statusDetail ?? 'Withdrawal status updated.')
    } catch (err) {
      addLog('error', `Withdrawal rejected: ${err instanceof Error ? err.message : 'Unknown'}`)
    } finally {
      setActionTradeId(null)
    }
  }

  const handleConfirmDepositAndSell = async (tradeId: number, confirmed: boolean) => {
    setActionTradeId(tradeId)
    try {
      const result = await confirmBotDepositAndSell(tradeId, confirmed)
      setLastResult(result)
      await refreshTradeData()
      addLog(result.status === 'completed' ? 'success' : 'error', result.statusDetail ?? 'Sell status updated.')
    } catch (err) {
      addLog('error', `Sell rejected: ${err instanceof Error ? err.message : 'Unknown'}`)
    } finally {
      setActionTradeId(null)
    }
  }

  const handleCancel = async (tradeId: number) => {
    try {
      await cancelBotTrade(tradeId)
      await refreshTradeData()
    } catch (err) {
      addLog('error', `Could not stop the trade workflow: ${err instanceof Error ? err.message : 'Unknown'}`)
    }
  }

  const availableExchanges = Array.from(new Set(tradeAccounts.map(account => account.exchangeLabel)))
  const topOpps = opps.filter(o => o.netProfit > 0
    && availableExchanges.includes(o.buyExchange)
    && availableExchanges.includes(o.sellExchange))
    .sort((a, b) => b.netProfit - a.netProfit).slice(0, 15)
  const input = buildInput()
  const authenticatedCount = tradeAccounts.length
  const pendingDepositTrade = history.find(trade => trade.status === 'awaiting_deposit_confirmation')
  const transferStartedAt = pendingDepositTrade ? new Date(pendingDepositTrade.updatedAt) : null
  const coinNetworks     = symbol ? Object.entries(NETWORK_SUPPORTED_COINS).filter(([, coins]) => coins.includes(symbol)).map(([n]) => n) : []

  return (
    <div className="flex flex-col gap-5">
      <header className="overflow-hidden rounded-2xl border border-primary/20 bg-card">
        <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-end sm:justify-between sm:p-6">
          <div className="max-w-2xl">
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-primary">
              <Activity aria-hidden="true" className="size-3.5" /> Trading workspace
            </div>
            <h1 className="text-balance text-2xl font-bold tracking-tight text-foreground sm:text-3xl">Arbitrage Bot</h1>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground sm:text-base">Compare live exchange opportunities, review transfer costs, and manage each trade step with explicit confirmation.</p>
          </div>
          <div className="flex flex-wrap gap-2 text-xs font-medium">
            <span className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-border bg-background px-3 text-muted-foreground"><Shield aria-hidden="true" className="size-4 text-primary" />{authenticatedCount} tested account{authenticatedCount === 1 ? '' : 's'}</span>
            <span className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-border bg-background px-3 text-muted-foreground"><CircleDot aria-hidden="true" className="size-3.5 text-primary" />{topOpps.length} account-matched {topOpps.length === 1 ? 'opportunity' : 'opportunities'}</span>
          </div>
        </div>
      </header>
      {/* Safety checklist modal */}
      {showChecklist && (
        <SafetyChecklist
          checks={safetyChecks}
          onConfirm={handleExecute}
          onCancel={() => setShowChecklist(false)}
          executing={executing}
        />
      )}

      {/* Compact tab bar — no duplicate title */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-1 p-1 bg-card border border-border rounded-xl">
          {(['setup', 'history', 'analytics'] as ViewTab[]).map(v => (
            <button key={v} onClick={() => { setView(v); if (v !== 'setup') loadData() }}
              className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all border capitalize ${
                view === v ? 'bg-muted text-foreground border-border' : 'text-muted-foreground border-transparent hover:text-foreground'
              }`}
            >
              {v === 'history' && history.length > 0
                ? <span className="flex items-center gap-1.5">History <span className="text-[10px] bg-amber-500 text-black rounded-full px-1.5 py-0.5 font-bold">{history.length}</span></span>
                : v.charAt(0).toUpperCase() + v.slice(1)}
            </button>
          ))}
        </div>
        <button onClick={loadData} disabled={loading}
          className="flex items-center gap-1.5 p-2 rounded-lg border border-border text-muted-foreground hover:text-foreground hover:border-border transition-colors disabled:opacity-40">
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-amber-700' : ''}`} />
        </button>
      </div>

      <div className={`flex items-center gap-3 px-4 py-2.5 rounded-xl border text-xs ${authenticatedCount > 0 ? 'bg-green-500/5 border-green-500/20 text-green-700' : 'bg-amber-500/5 border-amber-500/20 text-amber-700'}`}>
        <Shield className="w-4 h-4 shrink-0" />
        <span className="flex-1">
          {authenticatedCount > 0
            ? `${authenticatedCount} user-owned live account${authenticatedCount === 1 ? '' : 's'} passed a connection test. Each order step requires a separate confirmation.`
            : 'No tested user-owned live accounts are available. Live order controls remain disabled until accounts pass a connection test in production.'}
        </span>
        {authenticatedCount === 0 && <span className="text-[10px] opacity-60 shrink-0">Live disabled</span>}
      </div>

      {/* ── SETUP VIEW ── */}
      {view === 'setup' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* LEFT: Opportunity picker + form */}
          <div className="space-y-3">
            {!manualMode ? (
              <Card className="bg-card border-border p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Live Opportunities</p>
                  <div className="flex items-center gap-2">
                    {opps.length > 0 && <RefreshCountdown onRefresh={loadData} intervalSecs={30} />}
                    <button onClick={() => setManualMode(true)} className="text-[10px] text-muted-foreground hover:text-amber-700 transition-colors">
                      Manual
                    </button>
                  </div>
                </div>
                {loading ? (
                  <div className="flex items-center gap-2 text-muted-foreground text-xs py-4 justify-center">
                    <Loader2 className="w-4 h-4 animate-spin" /> Fetching live rates...
                  </div>
                ) : opps.length === 0 ? (
                  <div className="py-5 flex flex-col items-center gap-3">
                    <p className="text-xs text-muted-foreground text-center">Opportunities not loaded yet.</p>
                    <button onClick={loadData}
                      className="flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 active:scale-95 text-black font-bold text-xs transition-all">
                      <Activity className="w-3.5 h-3.5" /> Load Opportunities
                    </button>
                  </div>
                ) : topOpps.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-4 text-center">No profitable opportunities match your tested live exchange accounts right now.</p>
                ) : (
                  <div className="space-y-1.5 max-h-64 overflow-y-auto pr-0.5 scrollbar-thin">
                    {topOpps.map(opp => {
                      const isSelected = selectedOpp?.id === opp.id
                      return (
                        <button key={opp.id} onClick={() => handleOpportunitySelect(isSelected ? null : opp)}
                          className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl border transition-colors text-left ${
                            isSelected ? 'bg-amber-500/15 border-amber-500/40' : 'bg-muted/50 border-border/50 hover:border-border'
                          }`}
                        >
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-foreground font-bold text-xs">{opp.symbol}</span>
                              <span className="text-[10px] text-muted-foreground">{opp.buyExchange}</span>
                              <ChevronRight className="w-3 h-3 text-muted-foreground" />
                              <span className="text-[10px] text-muted-foreground">{opp.sellExchange}</span>
                              <span className={`text-[9px] px-1.5 py-0.5 rounded border font-semibold ${
                                opp.risk === 'Low' ? 'text-green-700 bg-green-500/10 border-green-500/25' :
                                opp.risk === 'High' ? 'text-red-700 bg-red-500/10 border-red-500/25' :
                                'text-amber-700 bg-amber-500/10 border-amber-500/25'
                              }`}>{opp.risk}</span>
                            </div>
                            <p className="text-[10px] text-muted-foreground mt-0.5 font-mono">
                              ${opp.buyPrice.toFixed(4)} &rarr; ${opp.sellPrice.toFixed(4)}
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="text-green-700 font-bold text-xs">+{opp.netProfit.toFixed(2)}%</p>
                            <p className="text-[10px] text-muted-foreground">{opp.spread.toFixed(3)}% spread</p>
                          </div>
                        </button>
                      )
                    })}
                  </div>
                )}
              </Card>
            ) : (
              <Card className="bg-card border-border p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Manual Entry</p>
                  <button onClick={() => { setManualMode(false); setSelectedOpp(null) }} className="text-[10px] text-muted-foreground hover:text-amber-700 transition-colors">
                    Use live opportunities
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="col-span-2 sm:col-span-1">
                    <label className="text-[10px] text-muted-foreground mb-1 block">Coin Symbol</label>
                    <input value={symbol} onChange={e => setSymbol(e.target.value.toUpperCase())}
                      placeholder="USDT, BTC, ETH..."
                      className="w-full px-3 py-2 bg-muted border border-border text-foreground rounded-lg text-xs focus:outline-none focus:border-amber-500/50 font-mono" />
                  </div>
                  <div>
                    <label htmlFor="buy-exchange" className="text-[10px] text-muted-foreground mb-1 block">Buy Exchange</label>
                    <select id="buy-exchange" value={buyExchange} onChange={e => {
                      const exchange = e.target.value
                      setBuyExchange(exchange)
                      const account = tradeAccounts.find(item => item.exchangeLabel === exchange)
                      setSelectedBuyAccountId(account ? String(account.id) : '')
                    }}
                      className="w-full px-3 py-2 bg-muted border border-border text-foreground rounded-lg text-xs focus:outline-none focus:border-amber-500/50">
                      <option value="">Select tested account...</option>
                      {availableExchanges.map(exchange => <option key={exchange} value={exchange}>{exchange}</option>)}
                    </select>
                    {buyExchange && (
                      <div className="mt-2">
                        <label htmlFor="buy-live-account" className="text-[10px] text-muted-foreground mb-1 block">Buy Account</label>
                        <select id="buy-live-account" aria-label="Buy live exchange account" value={effectiveBuyAccountId} onChange={e => setSelectedBuyAccountId(e.target.value)}
                          className="w-full px-3 py-2 bg-muted border border-border text-foreground rounded-lg text-xs focus:outline-none focus:border-amber-500/50">
                          <option value="">Select account...</option>
                          {tradeAccounts.filter(account => account.exchangeLabel === buyExchange).map(account => <option key={account.id} value={account.id}>{account.label || account.exchangeLabel}</option>)}
                        </select>
                      </div>
                    )}
                  </div>
                  <div>
                    <label htmlFor="sell-exchange" className="text-[10px] text-muted-foreground mb-1 block">Sell Exchange</label>
                    <select id="sell-exchange" value={sellExchange} onChange={e => {
                      const exchange = e.target.value
                      setSellExchange(exchange)
                      const account = tradeAccounts.find(item => item.exchangeLabel === exchange)
                      setSelectedSellAccountId(account ? String(account.id) : '')
                    }}
                      className="w-full px-3 py-2 bg-muted border border-border text-foreground rounded-lg text-xs focus:outline-none focus:border-amber-500/50">
                      <option value="">Select tested account...</option>
                      {availableExchanges.filter(exchange => exchange !== buyExchange).map(exchange => <option key={exchange} value={exchange}>{exchange}</option>)}
                    </select>
                    {sellExchange && (
                      <div className="mt-2">
                        <label htmlFor="sell-live-account" className="text-[10px] text-muted-foreground mb-1 block">Sell Account</label>
                        <select id="sell-live-account" aria-label="Sell live exchange account" value={effectiveSellAccountId} onChange={e => setSelectedSellAccountId(e.target.value)}
                          className="w-full px-3 py-2 bg-muted border border-border text-foreground rounded-lg text-xs focus:outline-none focus:border-amber-500/50">
                          <option value="">Select account...</option>
                          {tradeAccounts.filter(account => account.exchangeLabel === sellExchange).map(account => <option key={account.id} value={account.id}>{account.label || account.exchangeLabel}</option>)}
                        </select>
                      </div>
                    )}
                  </div>
                </div>
              </Card>
            )}

            {/* Live price ticker */}
            {buyExchange && sellExchange && symbol && (
              <LivePriceTicker
                buyExchange={buyExchange}
                sellExchange={sellExchange}
                symbol={symbol}
                onPricesUpdate={(buy, sell) => { setLiveBuyPrice(buy); setLiveSellPrice(sell) }}
              />
            )}

            {/* Network + Capital */}
            <Card className="bg-card border-border p-4 space-y-3">
              <div>
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Transfer Network</p>
                <p className="mt-1 text-[10px] text-muted-foreground">Fees and transfer times are estimates. Confirm the exact asset and chain on both exchanges.</p>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {NETWORKS.map(n => {
                  const supported = coinNetworks.length === 0 || coinNetworks.includes(n.id)
                  return (
                    <button key={n.id} onClick={() => setNetwork(n.id)} disabled={!supported}
                      className={`flex flex-col items-center px-2 py-2.5 rounded-xl border transition-colors text-center ${
                        network === n.id ? 'bg-amber-500/15 border-amber-500/40' :
                        !supported ? 'bg-muted/30 border-border opacity-40 cursor-not-allowed' :
                        'bg-muted/50 border-border/50 hover:border-border'
                      }`}
                    >
                      <Network className={`w-3 h-3 mb-1 ${n.color}`} />
                      <p className="text-foreground text-[9px] font-bold leading-none">{n.label}</p>
                      <p className="text-[8px] text-muted-foreground mt-0.5">{n.fee}</p>
                      <p className="text-[8px] text-muted-foreground">{n.time}</p>
                    </button>
                  )
                })}
              </div>

              <div>
                <label className="text-[10px] text-muted-foreground mb-1 block">Capital to Deploy (USD)</label>
                <div className="relative">
                  <DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                  <input type="number" min="50" max="2500" step="50" value={amountUsd} onChange={e => setAmountUsd(e.target.value)}
                    placeholder="e.g. 500"
                    className="w-full pl-8 pr-3 py-2.5 bg-muted border border-border text-foreground rounded-lg text-sm focus:outline-none focus:border-amber-500/50" />
                </div>
                <p className="mt-1 text-[10px] text-muted-foreground">Server-enforced live order cap: $2,500 per buy.</p>
                <div className="flex gap-2 mt-2">
                  {[100, 250, 500, 1000, 2500].map(v => (
                    <button key={v} onClick={() => setAmountUsd(String(v))}
                      className="flex-1 py-1 rounded-lg bg-muted border border-border hover:border-amber-500/40 text-muted-foreground hover:text-amber-700 text-[10px] font-medium transition-colors">
                      ${v >= 1000 ? `${v/1000}k` : v}
                    </button>
                  ))}
                </div>
              </div>

              {/* Fee comparison table toggle */}
              {symbol && parseFloat(amountUsd) > 0 && (
                <div>
                  <button onClick={() => setShowFeeTable(v => !v)}
                    className="flex items-center gap-1.5 text-[10px] text-muted-foreground hover:text-foreground transition-colors w-full justify-between">
                    <span className="flex items-center gap-1.5">
                      <BarChart3 className="w-3 h-3" /> Compare network fees
                    </span>
                    {showFeeTable ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                  </button>
                  {showFeeTable && (
                    <div className="mt-2">
                      <NetworkFeeComparison symbol={symbol} amountUsd={parseFloat(amountUsd) || 0} />
                    </div>
                  )}
                </div>
              )}

              {/* Advanced settings */}
              <button onClick={() => setShowAdvanced(v => !v)}
                className="flex items-center gap-1.5 text-[10px] text-muted-foreground hover:text-foreground transition-colors">
                <Settings className="w-3 h-3" />
                Advanced settings
                {showAdvanced ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
              </button>

              {showAdvanced && (
                <div className="space-y-3 pt-1 border-t border-border">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-[10px] text-muted-foreground mb-1 block flex items-center gap-1">
                        <Percent className="w-3 h-3" /> Max Slippage %
                      </label>
                      <input type="number" min="0.01" max="5" step="0.05" value={slippage}
                        onChange={e => setSlippage(e.target.value)}
                        className="w-full px-3 py-2 bg-muted border border-border text-foreground rounded-lg text-xs focus:outline-none focus:border-amber-500/50" />
                    </div>
                    <div>
                      <label className="text-[10px] text-muted-foreground mb-1 block flex items-center gap-1">
                        <DollarSign className="w-3 h-3" /> Min Net Profit ($)
                      </label>
                      <input type="number" min="0" step="0.5" value={minProfit}
                        onChange={e => setMinProfit(e.target.value)}
                        className="w-full px-3 py-2 bg-muted border border-border text-foreground rounded-lg text-xs focus:outline-none focus:border-amber-500/50" />
                    </div>
                  </div>
                </div>
              )}

              {/* Execute */}
              <Button onClick={handleRunChecks} disabled={!input || executing}
                className="w-full bg-primary hover:bg-primary/90 text-primary-foreground font-bold py-3 rounded-xl disabled:opacity-40 disabled:cursor-not-allowed">
                {executing
                  ? <><Loader2 className="w-4 h-4 animate-spin mr-2" /> Submitting buy...</>
                  : <><Shield className="w-4 h-4 mr-2" /> Review live buy safety</>}
              </Button>

              {!input && (buyExchange || sellExchange || symbol) && (
                <p className="text-[10px] text-muted-foreground text-center">Fill in all fields and enter capital to continue.</p>
              )}
            </Card>
          </div>

          {/* RIGHT: Opp details + new intelligence panels + profit preview */}
          <div className="space-y-3">
            {selectedOpp && !manualMode && (
              <Card className="bg-card border-border p-4 space-y-3">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Selected Opportunity</p>
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center font-bold text-amber-700 text-xs shrink-0">
                    {selectedOpp.symbol.slice(0, 3)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-foreground font-bold">{selectedOpp.symbol}</p>
                    <p className="text-[10px] text-muted-foreground">{selectedOpp.buyExchange} &rarr; {selectedOpp.sellExchange}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-green-700 font-bold">+{selectedOpp.netProfit.toFixed(2)}%</p>
                    <p className="text-[10px] text-muted-foreground">after trading fees</p>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { label: 'Buy Price',    value: `$${selectedOpp.buyPrice.toFixed(4)}`  },
                    { label: 'Sell Price',   value: `$${selectedOpp.sellPrice.toFixed(4)}` },
                    { label: 'Gross Spread', value: `${selectedOpp.spread.toFixed(3)}%`, amber: true },
                  ].map(item => (
                    <div key={item.label} className="bg-muted/50 rounded-lg p-2 text-center">
                      <p className="text-[9px] text-muted-foreground">{item.label}</p>
                      <p className={`text-xs font-bold ${(item as {amber?: boolean}).amber ? 'text-amber-700' : 'text-foreground'}`}>{item.value}</p>
                    </div>
                  ))}
                </div>
              </Card>
            )}

            {/* Spread Freshness Bar */}
            {selectedOpp && (
              <SpreadFreshnessBar detectedAt={selectedOpp.detectedAt} />
            )}

            {/* Triangle Route Detector */}
            {symbol && buyExchange && sellExchange && opps.length > 0 && (
              <TriangleRouteCard
                symbol={symbol}
                buyExchange={buyExchange}
                sellExchange={sellExchange}
                opps={opps}
              />
            )}

            {/* Contract Address Verifier */}
            {symbol && network && (
              <Card className="bg-card border-border p-4">
                <ContractAddressPanel symbol={symbol} network={network} />
              </Card>
            )}

            {/* Volume Validator */}
            {symbol && parseFloat(amountUsd) > 0 && (
              <Card className="bg-card border-border p-4">
                <VolumeValidatorPanel
                  symbol={symbol}
                  capitalUsd={parseFloat(amountUsd) || 0}
                  volume24hUsd={selectedOpp ? selectedOpp.volume24h * (selectedOpp.buyPrice || 1) : 0}
                  buyExchange={buyExchange}
                  sellExchange={sellExchange}
                />
              </Card>
            )}

            {/* Transfer Timer */}
            {network && (
              <Card className="bg-card border-border p-4">
                <TransferTimerPanel network={network} startedAt={transferStartedAt} />
              </Card>
            )}

            <ProfitPreview input={input} />

            {lastResult && (
              <Card className={`border p-4 space-y-3 ${lastResult.status === 'completed' ? 'bg-green-500/5 border-green-500/25' : 'bg-red-500/5 border-red-500/25'}`}>
                <div className="flex items-center gap-2">
                  {lastResult.status === 'completed'
                    ? <CheckCircle2 className="w-4 h-4 text-green-700" />
                    : <XCircle className="w-4 h-4 text-red-700" />}
                  <p className="text-xs font-bold text-foreground">Trade {lastResult.status === 'completed' ? 'Executed' : 'Halted'}</p>
                </div>
                <PipelineTracker status={lastResult.status} />
                {lastResult.statusDetail && (
                  <p className="text-[10px] text-muted-foreground leading-relaxed bg-muted/40 rounded-lg p-2.5">{lastResult.statusDetail}</p>
                )}
                {lastResult.status === 'completed' && (
                  <p className={`text-base font-bold ${parseFloat(lastResult.netProfitUsd ?? '0') > 0 ? 'text-green-700' : 'text-red-700'}`}>
                    Net: {parseFloat(lastResult.netProfitUsd ?? '0') > 0 ? '+' : ''}${parseFloat(lastResult.netProfitUsd ?? '0').toFixed(2)}
                  </p>
                )}
              </Card>
            )}

            {/* Execution Log */}
            {executionLog.length > 0 && (
              <ExecutionLog entries={executionLog} />
            )}

            {/* Next Opportunity Recommender */}
            {lastResult && lastResult.status === 'completed' && opps.length > 0 && (
              <NextOpportunityCard
                opps={opps}
                lastTrade={lastResult}
                onSelect={(opp) => {
                  handleOpportunitySelect(opp)
                  setManualMode(false)
                  setLastResult(null)
                  setExecutionLog([])
                }}
              />
            )}

            <div className="flex gap-2.5 p-3 rounded-xl bg-muted/50 border border-border/50">
              <Info className="w-4 h-4 text-muted-foreground shrink-0 mt-0.5" />
              <p className="text-[10px] text-muted-foreground leading-relaxed">
                Manual stages: live quote and risk rechecks, one buy order, destination and network review, separately confirmed withdrawal, user-verified deposit, then a separately confirmed sell. Fees and projected P&L are estimates; partial or ambiguous exchange responses stop for manual reconciliation, with no automatic retries. Triangle routes are suggestions only.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ── HISTORY VIEW ── */}
      {view === 'history' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs text-muted-foreground">{history.length} trade{history.length !== 1 ? 's' : ''} recorded</p>
            <button onClick={loadData} className="flex items-center gap-1.5 text-[10px] text-muted-foreground hover:text-amber-700 transition-colors">
              <RefreshCw className="w-3 h-3" /> Refresh
            </button>
          </div>
          {loading ? (
            <div className="flex items-center gap-2 text-muted-foreground text-xs py-8 justify-center">
              <Loader2 className="w-4 h-4 animate-spin" /> Loading...
            </div>
          ) : history.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <Bot className="w-10 h-10 text-foreground mb-3" />
              <p className="text-muted-foreground text-sm font-medium">No trades yet</p>
              <p className="text-muted-foreground text-xs mt-1">Execute your first arbitrage trade to see history here.</p>
              <button onClick={() => setView('setup')} className="mt-4 px-4 py-2 bg-amber-500/20 border border-amber-500/40 text-amber-700 text-xs font-semibold rounded-xl hover:bg-amber-500/30 transition-colors">
                Start a trade
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {history.map(trade => <TradeRow key={trade.id} trade={trade} onCancel={handleCancel} onWithdraw={handleWithdraw} onConfirmDepositAndSell={handleConfirmDepositAndSell} actionBusy={actionTradeId === trade.id} />)}
            </div>
          )}
        </div>
      )}

      {/* ── ANALYTICS VIEW ── */}
      {view === 'analytics' && (
        <AnalyticsView history={history} />
      )}
    </div>
  )
}
