'use client'

import { motion } from 'framer-motion'
import { Activity, CircleDollarSign, Clock3 } from 'lucide-react'

const realities = [
  {
    icon: CircleDollarSign,
    title: 'Fees change the math',
    text: 'Trading, withdrawal, and network costs all affect what remains after a price difference. Some costs depend on your account and route.',
  },
  {
    icon: Clock3,
    title: 'Quotes have a shelf life',
    text: 'A displayed price may move before an order completes. Check timestamps and refresh data before making a decision.',
  },
  {
    icon: Activity,
    title: 'Liquidity matters',
    text: 'The best quoted price may not be available for the full order size. Order-book depth and slippage can change the outcome.',
  },
]

export function TradingRealities() {
  return (
    <section aria-labelledby="trading-realities-title" className="border-y border-border bg-muted/30 px-4 py-20 sm:px-6 sm:py-24">
      <div className="mx-auto max-w-7xl">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="mb-10 max-w-2xl"
        >
          <p className="mb-3 font-mono text-[11px] uppercase tracking-[0.14em] text-brand-strong">A more grounded view</p>
          <h2 id="trading-realities-title" className="text-balance text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            What a headline spread leaves out.
          </h2>
          <p className="mt-4 text-base leading-relaxed text-muted-foreground">
            Cross-exchange trading has operational risks that a single percentage cannot capture. Build the full picture before deciding whether to proceed.
          </p>
        </motion.div>

        <div className="grid gap-4 md:grid-cols-3">
          {realities.map(({ icon: Icon, title, text }, index) => (
            <motion.article
              key={title}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.4, delay: index * 0.07 }}
              className="rounded-xl border border-border bg-card p-5 sm:p-6"
            >
              <Icon className="mb-5 size-5 text-brand-strong" aria-hidden="true" />
              <h3 className="text-base font-semibold text-foreground">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{text}</p>
            </motion.article>
          ))}
        </div>
      </div>
    </section>
  )
}
