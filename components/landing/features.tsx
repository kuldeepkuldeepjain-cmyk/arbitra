'use client'

import { motion } from 'framer-motion'
import {
  Brain, Radio, Building2, ArrowDownUp, ArrowUpDown, Network,
  BarChart2, Calculator, ShieldAlert, Trophy, LineChart, Briefcase,
  Send, MessageSquare, Mail, Code2, Wifi, Moon,
} from 'lucide-react'

const features = [
  { icon: Brain, title: 'AI Opportunity Scanner', desc: 'Strategy-aware scoring ranks setups by expected edge, risk, liquidity, and execution quality in real time.', accent: 'var(--brand-primary)' },
  { icon: Radio, title: 'Real-Time Price Monitoring', desc: 'WebSocket feeds from 12+ exchanges with sub-50ms latency for always-accurate data.', accent: 'var(--brand-primary)' },
  { icon: Building2, title: 'Multi Exchange Support', desc: 'Connect Binance, Coinbase, Kraken, Bybit, KuCoin, Huobi and more from one dashboard.', accent: 'var(--brand-primary)' },
  { icon: ArrowDownUp, title: 'Withdrawal Status', desc: 'Live withdrawal availability per coin per exchange so you never miss a window.', accent: 'var(--brand-primary)' },
  { icon: ArrowUpDown, title: 'Deposit Status', desc: 'Real-time deposit confirmations and estimated credit times for every network.', accent: 'var(--brand-primary)' },
  { icon: Network, title: 'Network Comparison', desc: 'Compare transfer costs and times across ERC-20, BEP-20, TRC-20, Solana and more.', accent: 'var(--brand-primary)' },
  { icon: BarChart2, title: 'Spread Analytics', desc: 'Historical spread charts with trend lines help you time your entries perfectly.', accent: 'var(--brand-primary)' },
  { icon: Calculator, title: 'Fee Estimator', desc: 'Automatically factors taker fees, network gas, and slippage into every calculation.', accent: 'var(--brand-primary)' },
  { icon: ShieldAlert, title: 'Risk Score', desc: 'Per-opportunity risk score based on liquidity depth, volatility, and exchange health.', accent: 'var(--brand-primary)' },
  { icon: Trophy, title: 'Opportunity Ranking', desc: 'Sorted by estimated net spread so the best opportunities always surface first.', accent: 'var(--brand-primary)' },
  { icon: LineChart, title: 'Historical Charts', desc: 'Price history across all connected exchanges on a single synchronized chart.', accent: 'var(--brand-primary)' },
  { icon: Briefcase, title: 'Portfolio Tracking', desc: 'Track your paper trades and real positions with P&L, ROI, and cost basis.', accent: 'var(--brand-primary)' },
  { icon: Send, title: 'Telegram Alerts', desc: 'Instant bot alerts the moment a qualifying opportunity appears on your watchlist.', accent: 'var(--brand-primary)' },
  { icon: MessageSquare, title: 'WhatsApp Alerts', desc: 'Reach you on WhatsApp Business API when high-score opportunities are detected.', accent: 'var(--brand-primary)' },
  { icon: Mail, title: 'Email Notifications', desc: 'Daily digests and real-time alerts straight to your inbox with full opportunity details.', accent: 'var(--brand-primary)' },
  { icon: Code2, title: 'API Integration', desc: 'Programmatic REST and WebSocket APIs to connect AlgoBot signals and execution workflows to your own systems.', accent: 'var(--brand-primary)' },
  { icon: Wifi, title: 'WebSocket Engine', desc: 'Persistent WebSocket connections ensure zero-latency streaming to your browser.', accent: 'var(--brand-primary)' },
  { icon: Moon, title: 'Clear Trading Interface', desc: 'A bright, high-contrast workspace that keeps market data easy to scan.', accent: 'var(--brand-primary)' },
]

export function Features() {
  return (
    <section id="features" className="py-28 relative">
      <div className="absolute inset-x-0 top-0 h-px bg-border" />

      <div className="max-w-7xl mx-auto px-6">
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="text-center mb-16"
        >
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-brand-primary/30 bg-accent px-3 py-1.5 text-xs font-medium text-brand-strong">
            18 Built for Algo Trading
          </div>
          <h2 className="text-4xl md:text-5xl font-bold text-foreground mb-4 text-balance">
            Everything You Need to Automate Smarter
          </h2>
          <p className="text-muted-foreground text-lg max-w-2xl mx-auto">
            A complete algorithmic trading toolkit — from strategy automation and signal validation to risk controls, execution, and performance analytics.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {features.map((f, i) => (
            <motion.div
              key={f.title}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: (i % 6) * 0.06 }}
              whileHover={{ y: -4, transition: { duration: 0.2 } }}
              className="group p-6 rounded-2xl border border-border bg-card/60 hover:bg-card hover:border-border transition-all cursor-default"
            >
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center mb-4"
                style={{ backgroundColor: `color-mix(in srgb, ${f.accent} 12%, transparent)`, border: `1px solid color-mix(in srgb, ${f.accent} 25%, transparent)` }}
              >
                <f.icon className="w-5 h-5" style={{ color: f.accent }} />
              </div>
              <h3 className="text-sm font-semibold text-foreground mb-2">{f.title}</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">{f.desc}</p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  )
}
