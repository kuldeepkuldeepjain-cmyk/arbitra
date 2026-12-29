'use client'

import { motion } from 'framer-motion'
import { Bell, BarChart2, Building2, Calculator, ShieldAlert, ShieldCheck } from 'lucide-react'

const features = [
  { icon: Building2, title: 'Compare exchange prices', desc: 'Review available prices side by side. Quotes can change quickly and should be checked again before acting.', accent: 'var(--brand-primary)' },
  { icon: Calculator, title: 'Look beyond the headline spread', desc: 'Trading fees, transfer costs, and slippage can change whether a price difference is worthwhile.', accent: 'var(--brand-primary)' },
  { icon: ShieldAlert, title: 'Keep risk in view', desc: 'Consider liquidity, market movement, and exchange availability alongside any estimated spread.', accent: 'var(--brand-primary)' },
  { icon: BarChart2, title: 'Review the details', desc: 'Use a structured workspace to examine the inputs behind a comparison instead of relying on a single percentage.', accent: 'var(--brand-primary)' },
  { icon: Bell, title: 'Follow the workflow', desc: 'Keep track of opportunities and important trade steps from one place, based on the tools enabled in your account.', accent: 'var(--brand-primary)' },
  { icon: ShieldCheck, title: 'Stay in control', desc: 'Check account permissions and order details carefully. Market analysis is not a guarantee of execution or profit.', accent: 'var(--brand-primary)' },
]

export function Features() {
  return (
    <section id="features" className="scroll-mt-20 py-28 relative">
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
            A practical view of the market
          </div>
          <h2 className="text-4xl md:text-5xl font-bold text-foreground mb-4 text-balance">
            Make the costs visible before you act
          </h2>
          <p className="text-muted-foreground text-lg max-w-2xl mx-auto">
            Arbitrage decisions depend on more than two prices. AlgoBot brings the relevant comparison points together so you can assess the assumptions and risks for yourself.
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
