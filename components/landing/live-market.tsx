'use client'

import { useState, useCallback } from 'react'
import { motion } from 'framer-motion'
import { Search, CircleDashed, TrendingUp, ChevronLeft, ChevronRight } from 'lucide-react'

interface StrategyRun {
  id: number
  strategy: string
  market: string
  timeframe: string
  allocation: number
  returnPct: number
  profit: number
  drawdown: number
  status: 'Running' | 'Monitoring' | 'Paused'
}

const STRATEGIES = ['Trend Momentum', 'Mean Reversion', 'Breakout Alpha', 'Volatility Guard', 'Multi-Factor Core', 'Grid Adaptive', 'Statistical Edge', 'Momentum Shield']
const MARKETS = ['BTC/USDT', 'ETH/USDT', 'SOL/USDT', 'BNB/USDT', 'NIFTY 50', 'GOLD/USD']
const TIMEFRAMES = ['5m', '15m', '1h', '4h', '1D']

function generateRow(id: number): StrategyRun {
  const returnPct = 0.18 + (id % 7) * 0.21
  return {
    id,
    strategy: STRATEGIES[id % STRATEGIES.length],
    market: MARKETS[id % MARKETS.length],
    timeframe: TIMEFRAMES[id % TIMEFRAMES.length],
    allocation: 1000 + (id % 5) * 750,
    returnPct,
    profit: returnPct / 100 * (1000 + (id % 5) * 750),
    drawdown: 0.12 + (id % 6) * 0.19,
    status: id % 5 === 0 ? 'Monitoring' : 'Running',
  }
}

function buildData(): StrategyRun[] {
  return Array.from({ length: 24 }, (_, i) => generateRow(i))
}

function SpreadBadge({ value }: { value: number }) {
  const color = value >= 0.8 ? 'var(--brand-strong)' : 'var(--muted-foreground)'
  return (
    <span
      className="text-sm font-bold"
      style={{ color }}
    >
      {value.toFixed(2)}%
    </span>
  )
}

const PAGE_SIZE = 8
const EXAMPLE_DATA = buildData()

export function LiveMarket() {
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(0)

  const filtered = EXAMPLE_DATA.filter((r) =>
    r.strategy.toLowerCase().includes(query.toLowerCase()) ||
    r.market.toLowerCase().includes(query.toLowerCase()) ||
    r.status.toLowerCase().includes(query.toLowerCase())
  )

  const totalPages = Math.ceil(filtered.length / PAGE_SIZE)
  const pageData = filtered.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE)

  const handleSearch = useCallback((v: string) => {
    setQuery(v)
    setPage(0)
  }, [])

  return (
    <section id="markets" className="py-28 relative">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 relative z-10">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="text-center mb-12"
        >
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-brand-primary/20 bg-brand-primary/5 text-brand-strong text-xs font-medium mb-4">
            <CircleDashed className="size-3.5" aria-hidden="true" />
            Illustrative demo data
          </div>
          <h2 className="text-4xl md:text-5xl font-bold text-foreground mb-4 text-balance">
            Example Strategy Monitor
          </h2>
          <p className="text-muted-foreground text-lg max-w-xl mx-auto">
            Sample strategy rows with simulated allocation, returns, and drawdown. These figures are for interface demonstration only—not live account data or investment performance.
          </p>
        </motion.div>

        {/* Table card */}
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.7, delay: 0.1 }}
          className="overflow-hidden rounded-2xl border border-border bg-card shadow-xl"
        >
          {/* Toolbar */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-5 border-b border-border">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-brand-strong" />
              <span className="text-sm font-semibold text-foreground">AlgoBot Strategy Monitor</span>
              <span className="text-xs text-muted-foreground ml-2">{filtered.length} sample rows</span>
            </div>
            <div className="flex items-center gap-3 w-full sm:w-auto">
              <div className="relative flex-1 sm:flex-none">
                <label className="sr-only" htmlFor="strategy-search">Search strategy or market</label>
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" aria-hidden="true" />
                <input
                  id="strategy-search"
                  type="text"
                  placeholder="Search strategy or market..."
                  value={query}
                  onChange={(e) => handleSearch(e.target.value)}
                  className="w-full sm:w-64 pl-8 pr-4 py-2 text-sm rounded-lg bg-muted border border-border text-foreground placeholder-muted-foreground focus:outline-none focus:border-brand-primary/40 transition-colors"
                />
              </div>
              <div className="flex items-center gap-1.5 text-xs text-brand-strong">
                <CircleDashed className="size-3.5" aria-hidden="true" />
                Demo
              </div>
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border">
                  {['Strategy', 'Market', 'Timeframe', 'Allocation', 'Return', 'Profit', 'Drawdown', 'Example state', 'Data'].map((h) => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-medium text-muted-foreground whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {pageData.length === 0 && (
                  <tr>
                    <td colSpan={9} className="px-4 py-12 text-center text-sm text-muted-foreground">
                      No strategies match “{query}”. Try another strategy, market, or status.
                    </td>
                  </tr>
                )}
                {pageData.map((row) => (
                  <motion.tr key={row.id} className="border-b border-border transition-colors hover:bg-muted">
                    <td className="px-4 py-3 font-bold text-foreground whitespace-nowrap">{row.strategy}</td>
                    <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">{row.market}</td>
                    <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">{row.timeframe}</td>
                    <td className="px-4 py-3 text-foreground whitespace-nowrap font-mono text-xs">{row.allocation.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USDT</td>
                    <td className="px-4 py-3 whitespace-nowrap"><SpreadBadge value={row.returnPct} /></td>
                    <td className="px-4 py-3 whitespace-nowrap"><span className="font-bold text-sm text-brand-strong">+{row.profit.toFixed(2)} USDT</span></td>
                    <td className="px-4 py-3 whitespace-nowrap"><span className="text-xs text-muted-foreground">{row.drawdown.toFixed(2)}%</span></td>
                    <td className="px-4 py-3 whitespace-nowrap"><span className="rounded-full bg-brand-primary/10 px-2 py-1 text-xs font-semibold text-brand-strong">{row.status}</span></td>
                    <td className="px-4 py-3 text-muted-foreground whitespace-nowrap text-xs">Sample</td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="flex items-center justify-between p-4 border-t border-border">
            <span className="text-xs text-muted-foreground" aria-live="polite">
              {filtered.length === 0
                ? 'No matching strategies'
                : `Showing ${page * PAGE_SIZE + 1}–${Math.min((page + 1) * PAGE_SIZE, filtered.length)} of ${filtered.length}`}
            </span>
            <div className="flex items-center gap-2">
              <button
                disabled={page === 0}
                onClick={() => setPage((p) => p - 1)}
                className="p-1.5 rounded-lg border border-border text-muted-foreground hover:text-foreground hover:border-border/20 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              {Array.from({ length: Math.min(totalPages, 6) }, (_, i) => (
                <button
                  key={i}
                  onClick={() => setPage(i)}
                  className={`w-7 h-7 text-xs rounded-lg transition-all ${
                    page === i
                      ? 'bg-brand-primary text-primary-foreground font-bold'
                      : 'text-muted-foreground hover:text-foreground border border-border hover:border-border/20'
                  }`}
                >
                  {i + 1}
                </button>
              ))}
              <button
                disabled={page >= totalPages - 1}
                onClick={() => setPage((p) => p + 1)}
                className="p-1.5 rounded-lg border border-border text-muted-foreground hover:text-foreground hover:border-border/20 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </motion.div>

        <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
          {[['18,420 USDT', 'Demo total P&L'], ['+4.82%', 'Demo basket return'], ['1.24%', 'Demo drawdown'], ['8', 'Example strategies']].map(([value, label]) => <div key={label} className="rounded-xl border border-border bg-card/70 p-4"><p className="text-xl font-black text-foreground">{value}</p><p className="mt-1 text-[10px] uppercase tracking-wide text-muted-foreground">{label}</p></div>)}
        </div>

        {/* Disclaimer */}
        <p className="text-center text-xs text-muted-foreground/60 mt-6 max-w-2xl mx-auto">
          Illustrative strategy metrics are simulated examples for demonstration and are not promises of future returns. Algorithmic trading involves significant risk; users are responsible for their own trading decisions.
        </p>
      </div>
    </section>
  )
}
