'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { authClient } from '@/lib/auth-client'
import {
  LogOut, TrendingUp, Globe, Bell, Shield, Eye,
  BarChart3, Zap, Lock, ChevronRight, User, Star,
} from 'lucide-react'
import Link from 'next/link'
import { BASE_PRICES } from '@/lib/constants/prices'

interface ViewerDashboardProps {
  user: {
    id: string
    name: string | null
    email: string
    country: string | null
    tradingExperienceLevel: string | null
    createdAt: string
  }
}

interface LiveTicker {
  pair: string
  symbol: string
  buyEx: string
  sellEx: string
  buyPrice: number
  sellPrice: number
  spread: number
  profit: number
  risk: 'Low' | 'Medium'
}

const TICKER_SEEDS: Array<{ symbol: string; buyEx: string; sellEx: string }> = [
  { symbol: 'BTC', buyEx: 'Binance',  sellEx: 'Kraken'  },
  { symbol: 'ETH', buyEx: 'Coinbase', sellEx: 'OKX'     },
  { symbol: 'SOL', buyEx: 'Bybit',    sellEx: 'Binance'  },
  { symbol: 'XRP', buyEx: 'KuCoin',   sellEx: 'Bitget'   },
  { symbol: 'BNB', buyEx: 'Gate.io',  sellEx: 'Bybit'    },
]

function buildTickers(): LiveTicker[] {
  return TICKER_SEEDS.map(({ symbol, buyEx, sellEx }) => {
    const base = BASE_PRICES[symbol] ?? 1
    const spread = 0.35 + Math.random() * 0.75
    const buyPrice = base * (1 - spread / 200)
    const sellPrice = base * (1 + spread / 200)
    const netSpread = spread - 0.15
    return {
      pair: `${symbol}/USDT`, symbol, buyEx, sellEx,
      buyPrice, sellPrice,
      spread: parseFloat(netSpread.toFixed(3)),
      profit: parseFloat(((netSpread / 100) * 1000).toFixed(2)),
      risk: netSpread > 0.7 ? 'Medium' : 'Low',
    }
  })
}

const UPGRADE_PERKS = [
  { icon: BarChart3, title: 'Real-time Alerts',   desc: 'Telegram, WhatsApp & email notifications for every opportunity.' },
  { icon: Zap,       title: 'API Trading',         desc: 'Connect exchange keys and execute trades automatically.' },
  { icon: Globe,     title: 'All 12+ Exchanges',   desc: 'Unlock full cross-exchange scanning beyond preview data.' },
  { icon: Star,      title: 'AI Scoring',          desc: 'Every opportunity scored by our AI with confidence rating.' },
]

const RISK_COLOR: Record<string, string> = {
  Low:    'text-green-700 bg-green-400/10',
  Medium: 'text-amber-700 bg-amber-400/10',
  High:   'text-red-700   bg-red-400/10',
}

/** Ticking live counter for the opportunities stat card */
function LiveOpportunityStats() {
  const [opps, setOpps] = useState(2847)
  const [spread, setSpread] = useState(0.74)
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
    setOpps(2847 + Math.floor(Math.random() * 20) - 10)
    const t = setInterval(() => {
      setOpps(prev => {
        const delta = Math.floor(Math.random() * 5) - 2
        return Math.max(2787, Math.min(2907, prev + delta))
      })
      setSpread(prev => {
        const delta = (Math.random() - 0.5) * 0.02
        return parseFloat(Math.max(0.55, Math.min(0.95, prev + delta)).toFixed(2))
      })
    }, 4200)
    return () => clearInterval(t)
  }, [])

  const stats = [
    { label: 'Live Opportunities',  value: mounted ? opps.toLocaleString() : '2,847', icon: TrendingUp, color: 'var(--brand-strong)' },
    { label: 'Exchanges Monitored', value: '12+', icon: Globe, color: 'var(--brand-primary)' },
    { label: 'Avg Spread',          value: mounted ? `${spread}%` : '0.74%', icon: BarChart3, color: 'var(--muted-foreground)' },
    { label: 'Alerts Available',    value: 'Locked', icon: Bell, color: 'var(--muted-foreground)' },
  ]

  return (
    <section aria-label="Sample market overview" className="mb-8">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold text-foreground">Market overview</h2>
        <p className="text-xs font-medium text-muted-foreground">Illustrative preview figures</p>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
      {stats.map((stat) => (
        <div key={stat.label} className="rounded-xl border border-border bg-muted p-4">
          <div className="flex items-center gap-2 mb-2">
            <stat.icon className="w-4 h-4" style={{ color: stat.color }} />
            <span className="text-xs text-muted-foreground">{stat.label}</span>
          </div>
          <p className="text-xl font-bold text-foreground">{stat.value}</p>
        </div>
      ))}
      </div>
    </section>
  )
}

export function ViewerDashboard({ user }: ViewerDashboardProps) {
  const router = useRouter()
  const [signingOut, setSigningOut] = useState(false)
  const [tickers, setTickers] = useState<LiveTicker[]>([])
  const [pulse, setPulse] = useState<number>(-1)

  useEffect(() => {
    setTickers(buildTickers())
    const interval = setInterval(() => {
      const idx = Math.floor(Math.random() * TICKER_SEEDS.length)
      setPulse(idx)
      setTickers(prev => prev.map((t, i) => {
        if (i !== idx) return t
        const drift = (Math.random() - 0.5) * 0.0004
        const newBuy = t.buyPrice * (1 + drift)
        const newSpread = Math.max(0.1, t.spread + (Math.random() - 0.5) * 0.015)
        const newSell = newBuy * (1 + newSpread / 100)
        return {
          ...t,
          buyPrice: newBuy, sellPrice: newSell, spread: newSpread,
          profit: parseFloat(((newSpread / 100) * 1000).toFixed(2)),
        }
      }))
      setTimeout(() => setPulse(-1), 600)
    }, 2200)
    return () => clearInterval(interval)
  }, [])

  async function handleSignOut() {
    setSigningOut(true)
    await authClient.signOut()
    router.push('/')
  }

  const joinedDate = new Date(user.createdAt).toLocaleDateString('en-US', {
    year: 'numeric', month: 'long', day: 'numeric',
  })

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Header */}
      <header className="border-b border-border bg-card/80 backdrop-blur-xl sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-brand-primary/15 border border-brand-primary/30 flex items-center justify-center">
              <TrendingUp className="w-4 h-4 text-brand-strong" />
            </div>
            <span className="font-bold text-foreground text-sm">ArbitrageIQ</span>
            <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-brand-primary/10 text-brand-strong border border-brand-primary/20 ml-1">
              Viewer
            </span>
          </Link>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <User className="w-4 h-4" />
              <span className="hidden sm:inline">{user.name ?? user.email}</span>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              disabled={signingOut}
              className="flex min-h-10 items-center gap-2 rounded-xl border border-border/15 bg-muted px-3 text-sm font-semibold text-foreground transition-colors hover:border-brand-primary/50 hover:bg-brand-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary disabled:cursor-not-allowed disabled:opacity-60"
            >
              <LogOut className="size-4" />
              <span>{signingOut ? 'Signing out…' : 'Sign out'}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
        {/* Welcome banner */}
        <div className="mb-8 p-6 rounded-2xl border border-brand-primary/20 bg-brand-primary/[0.04] relative overflow-hidden">
          <div className="absolute top-0 right-0 w-64 h-64 bg-brand-primary/5 blur-[80px] pointer-events-none" />
          <div className="relative flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-foreground mb-1">
                Welcome, {user.name?.split(' ')[0] ?? 'Trader'}
              </h1>
              <p className="text-sm text-muted-foreground">
                You have a free Viewer account. Explore live arbitrage data below, then upgrade to trade.
              </p>
              <p className="text-xs text-muted-foreground/60 mt-1">Member since {joinedDate}</p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Link
                href="/opportunities"
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-border/20 bg-muted px-4 text-sm font-semibold text-foreground transition-colors hover:border-border/40 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
              >
                Explore opportunities
                <ChevronRight className="size-4" />
              </Link>
              <Link
                href="/sign-up"
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand-primary px-4 text-sm font-bold text-primary-foreground transition-colors hover:bg-brand-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                Upgrade to Trader
                <ChevronRight className="size-4" />
              </Link>
            </div>
          </div>
        </div>

        {/* Stats row */}
        <LiveOpportunityStats />

        <div className="grid lg:grid-cols-3 gap-6">
          {/* Live market preview */}
          <div className="lg:col-span-2">
            <div className="rounded-2xl border border-border bg-card/60 overflow-hidden">
              <div className="flex items-center justify-between px-5 py-4 border-b border-border">
                <div className="flex items-center gap-2">
                  <Eye className="w-4 h-4 text-brand-strong" />
                  <h2 className="text-base font-bold text-foreground">Market opportunity preview</h2>
                  <span className="rounded-full border border-brand-primary/30 bg-brand-primary/10 px-2 py-1 text-xs font-semibold text-brand-strong">Sample data</span>
                </div>
                <span className="text-xs font-medium text-muted-foreground">3 sample routes</span>
              </div>

              <div className="divide-y divide-border">
                {(tickers.length ? tickers : TICKER_SEEDS.map(s => ({ pair: `${s.symbol}/USDT`, symbol: s.symbol, buyEx: s.buyEx, sellEx: s.sellEx, buyPrice: 0, sellPrice: 0, spread: 0, profit: 0, risk: 'Low' as const }))).slice(0, 3).map((row, i) => (
                  <div
                    key={row.pair}
                    className={`flex items-center gap-3 px-5 py-4 transition-colors duration-300 ${pulse === i ? 'bg-brand-primary/5' : ''}`}
                  >
                    <div className="w-8 h-8 rounded-lg bg-muted border border-border flex items-center justify-center text-xs font-bold text-foreground flex-shrink-0">
                      {row.symbol.slice(0, 2)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-foreground">{row.pair}</p>
                      <p className="text-xs text-muted-foreground truncate">{row.buyEx} → {row.sellEx}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-bold text-emerald-700">
                        {row.profit > 0 ? `+$${row.profit.toFixed(2)}` : '—'}<span className="text-[10px] text-muted-foreground ml-1">/1k</span>
                      </p>
                      <p className="text-xs text-muted-foreground">{row.spread > 0 ? `${row.spread.toFixed(3)}%` : '—'} net</p>
                    </div>
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${RISK_COLOR[row.risk]}`}>
                      {row.risk}
                    </span>
                  </div>
                ))}
              </div>

              {/* Locked overlay */}
              <div className="px-5 py-4 border-t border-border bg-background/40 text-center">
                <p className="text-xs text-muted-foreground mb-2">
                  <Lock className="w-3 h-3 inline mr-1 mb-0.5" />
                  This is a limited sample. Upgrade to unlock the full opportunity list.
                </p>
                <Link
                  href="/sign-up"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-strong hover:underline"
                >
                  Get full access <ChevronRight className="w-3 h-3" />
                </Link>
              </div>
            </div>
          </div>

          {/* Upgrade panel + profile */}
          <div className="flex flex-col gap-5">
            {/* Account info */}
            <div className="rounded-2xl border border-border bg-card/60 p-5">
              <h3 className="text-sm font-semibold text-foreground mb-3 flex items-center gap-2">
                <Shield className="w-4 h-4 text-muted-foreground" />
                Account
              </h3>
              <div className="flex flex-col gap-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Plan</span>
                  <span className="text-foreground font-medium">Free Viewer</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Email</span>
                  <span className="text-foreground truncate max-w-[140px]">{user.email}</span>
                </div>
                {user.country && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Country</span>
                    <span className="text-foreground">{user.country}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Experience</span>
                  <span className="text-foreground capitalize">{user.tradingExperienceLevel ?? 'Beginner'}</span>
                </div>
              </div>
            </div>

            {/* Upgrade perks */}
            <div className="rounded-2xl border border-brand-primary/35 bg-brand-primary/[0.06] p-5 shadow-lg shadow-brand-primary/10">
              <h3 className="text-sm font-semibold text-foreground mb-4">Unlock with Trader Account</h3>
              <div className="flex flex-col gap-3 mb-5">
                {UPGRADE_PERKS.map((perk) => (
                  <div key={perk.title} className="flex items-start gap-3">
                    <div className="w-7 h-7 rounded-lg bg-brand-primary/10 border border-brand-primary/20 flex items-center justify-center flex-shrink-0 mt-0.5">
                      <perk.icon className="w-3.5 h-3.5 text-brand-strong" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-foreground">{perk.title}</p>
                      <p className="text-xs text-muted-foreground">{perk.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
              <Link
                href="/sign-up"
                  className="flex min-h-11 w-full items-center justify-center rounded-xl bg-brand-primary px-4 py-3 text-sm font-bold text-primary-foreground transition-colors hover:bg-brand-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                Upgrade Account
              </Link>
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
