'use client'

import { useState } from 'react'
import Link from 'next/link'
import {
  CheckCircle2,
  XCircle,
  Zap,
  Bot,
  TrendingUp,
  ShieldCheck,
  Bell,
  BarChart3,
  Globe,
  Lock,
  Sparkles,
  ArrowRight,
} from 'lucide-react'

const FREE_FEATURES = [
  { label: 'View top 5 arbitrage opportunities', included: true },
  { label: 'Live market ticker (15 coins)', included: true },
  { label: 'Basic portfolio tracking', included: true },
  { label: 'Community access', included: true },
  { label: 'Full arbitrage opportunity list (100+)', included: false },
  { label: 'Automated bot trading', included: false },
  { label: 'Multi-exchange price scanner', included: false },
  { label: 'Real-time profit alerts', included: false },
  { label: 'AI trade recommendations', included: false },
  { label: 'Priority opportunity detection', included: false },
]

const INR_PLANS = [
  { name: '1 Month', price: '₹25,000', detail: 'Flexible starter access' },
  { name: '3 Months', price: '₹50,000', detail: 'Quarterly momentum' },
  { name: '6 Months', price: '₹85,000', detail: 'Best for consistent use', popular: true },
  { name: '1 Year', price: '₹1,25,000', detail: 'Maximum long-term value' },
]

const BOT_FEATURES = [
  { icon: TrendingUp,  label: 'Full arbitrage opportunity list', sub: '100+ live opportunities across 12 exchanges' },
  { icon: Bot,         label: 'Automated bot trading',          sub: '24/7 trading bot with custom strategy settings' },
  { icon: Globe,       label: 'Multi-exchange scanner',         sub: 'Binance, OKX, Bybit, KuCoin, Gate.io & 8 more' },
  { icon: Bell,        label: 'Real-time profit alerts',        sub: 'Instant SMS & email alerts on hot opportunities' },
  { icon: BarChart3,   label: 'AI trade recommendations',       sub: 'GPT-powered entry/exit signals per coin' },
  { icon: ShieldCheck, label: 'Priority opportunity detection', sub: 'First access before free users see the data' },
  { icon: Zap,         label: 'Advanced filters & analytics',   sub: 'Filter by exchange, risk, volume, spread & more' },
  { icon: Sparkles,    label: 'Lifetime access — one payment',  sub: 'No monthly fees, no subscriptions, ever' },
]

export function Pricing() {
  const [hovered, setHovered] = useState<'free' | 'bot' | null>(null)

  return (
    <section id="pricing" className="relative overflow-hidden bg-background py-24">

      <div className="relative max-w-6xl mx-auto px-4 sm:px-6">
        {/* Header */}
        <div className="text-center mb-16">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-brand-primary/30 bg-accent px-4 py-1.5 text-xs font-semibold uppercase tracking-widest text-brand-strong">
            <Zap className="w-3 h-3" />
            Simple Pricing
          </div>
          <h2 className="mb-4 text-balance text-4xl font-bold text-foreground sm:text-5xl">
            Choose Your AlgoBot Plan.{' '}
            <span className="text-brand-strong">Trade With Clarity.</span>
          </h2>
          <p className="mx-auto max-w-xl text-lg text-muted-foreground">
            Start free, then choose the access period that fits your trading workflow. Paid AlgoBot activation is available in INR with clear, one-time plan pricing.
          </p>
        </div>

        <div className="mx-auto mb-10 grid max-w-3xl grid-cols-3 overflow-hidden rounded-2xl border border-border bg-muted">
          {[['4', 'activation plans'], ['1', 'simple payment'], ['0', 'auto-renewals']].map(([value, label], index) => <div key={label} className={`px-3 py-4 text-center ${index > 0 ? 'border-l border-border' : ''}`}><p className="text-2xl font-black text-foreground">{value}</p><p className="mt-1 text-[9px] font-bold uppercase tracking-[0.16em] text-muted-foreground">{label}</p></div>)}
        </div>

        {/* Cards */}
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[0.78fr_1.22fr]">

          {/* Free Plan */}
          <div
            onMouseEnter={() => setHovered('free')}
            onMouseLeave={() => setHovered(null)}
            className={`relative rounded-2xl border bg-card p-8 transition-all duration-300 hover:-translate-y-1 ${hovered === 'free' ? 'border-brand-primary/45' : 'border-border'}`}
          >
            <div className="mb-6">
              <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground">Viewer</p>
              <div className="flex items-end gap-2 mb-1">
                <span className="text-5xl font-bold text-foreground">$0</span>
                <span className="pb-2 text-sm text-muted-foreground">forever</span>
              </div>
              <p className="text-sm text-muted-foreground">Great for exploring arbitrage concepts and getting started.</p>
            </div>

            <Link
              href="/sign-up"
              className="mb-8 flex w-full items-center justify-center rounded-xl border border-border bg-muted py-3 text-sm font-semibold text-foreground transition-colors hover:border-brand-primary/40 hover:bg-accent"
            >
              Get Started Free
            </Link>

            <ul className="space-y-3">
              {FREE_FEATURES.map((f) => (
                <li key={f.label} className="flex items-start gap-3">
                  {f.included
                    ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-strong" />
                    : <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground/50" />
                  }
                  <span className={`text-sm ${f.included ? 'text-foreground' : 'text-muted-foreground'}`}>
                    {f.label}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          {/* Bot Plan */}
          <div
            onMouseEnter={() => setHovered('bot')}
            onMouseLeave={() => setHovered(null)}
            className={`relative rounded-2xl border bg-card p-8 transition-all duration-300 hover:-translate-y-1 ${hovered === 'bot' ? 'border-brand-primary/60 shadow-lg shadow-brand-primary/10' : 'border-brand-primary/30 shadow-sm'}`}
          >
            {/* Most Popular badge */}
            <div className="absolute -top-3.5 left-1/2 -translate-x-1/2">
              <div
                className="flex items-center gap-1.5 rounded-full bg-brand-primary px-4 py-1 text-xs font-bold uppercase tracking-widest text-primary-foreground"
              >
                <Sparkles className="w-3 h-3" />
                Best Value
              </div>
            </div>

            <div className="mb-6">
              <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-brand-strong">AlgoBot Trading Plans</p>
              <div className="grid grid-cols-2 gap-2 mb-4">
                {INR_PLANS.map((plan) => (
                  <div key={plan.name} className={`relative rounded-xl border p-3 ${plan.popular ? 'border-brand-primary/50 bg-accent' : 'border-border bg-muted'}`}>
                    {plan.popular && <span className="absolute -top-2 right-2 rounded-full bg-brand-primary px-2 py-0.5 text-[9px] font-bold uppercase text-primary-foreground">Popular</span>}
                    <p className="text-xs font-semibold text-foreground">{plan.name}</p>
                    <p className="mt-1 text-2xl font-black text-brand-strong">{plan.price}</p>
                    <p className="mt-0.5 text-[10px] text-muted-foreground">{plan.detail}</p>
                  </div>
                ))}
              </div>
              <p className="text-sm leading-relaxed text-muted-foreground">Full AlgoBot access with strategy automation, risk controls, market scanning, and execution workflows. No hidden recurring charges.</p>
            </div>

            <Link
              href="/sign-up"
              className="group mb-8 flex w-full items-center justify-center gap-2 rounded-xl bg-brand-primary py-3.5 text-sm font-bold text-primary-foreground transition-colors duration-200 hover:bg-brand-primary/90"
            >
              Unlock Everything Now
              <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
            </Link>

            {/* Feature grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {BOT_FEATURES.map((f) => (
                <div
                  key={f.label}
                  className="flex items-start gap-3 rounded-xl border border-border bg-muted p-3"
                >
                  <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-accent">
                    <f.icon className="h-3.5 w-3.5 text-brand-strong" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-foreground leading-tight">{f.label}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{f.sub}</p>
                  </div>
                </div>
              ))}
            </div>

            {/* Bottom reassurance */}
            <div
              className="mt-6 flex items-center justify-center gap-2 rounded-xl border border-border bg-muted py-3"
            >
              <Lock className="h-3.5 w-3.5 text-brand-strong" />
              <span className="text-xs font-medium text-muted-foreground">
                Secure INR payment &nbsp;·&nbsp; Admin-reviewed activation &nbsp;·&nbsp; No hidden renewals
              </span>
            </div>
          </div>
        </div>

        {/* Bottom comparison note */}
        <p className="mt-10 text-center text-xs text-muted-foreground">
          * Paid AlgoBot activation plans are billed in INR. Payment and activation are reviewed through the secure dashboard workflow.
        </p>
      </div>
    </section>
  )
}
