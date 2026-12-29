'use client'

import { motion } from 'framer-motion'
import { BadgeCheck, Database, Eye, SlidersHorizontal } from 'lucide-react'

const principles = [
  { icon: Database, title: 'Show the inputs', text: 'A useful comparison starts with its source prices, fees, and assumptions—not a disconnected headline number.' },
  { icon: Eye, title: 'Make uncertainty visible', text: 'Data freshness, liquidity, and transfer availability matter. Treat estimates as a snapshot, not a promise.' },
  { icon: SlidersHorizontal, title: 'Account for your situation', text: 'Your exchange tier, balance, network, and order size can all affect the costs you actually face.' },
  { icon: BadgeCheck, title: 'Keep decisions informed', text: 'Use market information as one input. Review account permissions and order details before taking action.' },
]

export function WhyChooseUs() {
  return (
    <section id="why-us" aria-labelledby="why-us-title" className="scroll-mt-20 px-4 py-20 sm:px-6 sm:py-28">
      <div className="mx-auto max-w-7xl">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="mb-10 max-w-2xl"
        >
          <p className="mb-3 font-mono text-[11px] uppercase tracking-[0.14em] text-brand-strong">How we think about the product</p>
          <h2 id="why-us-title" className="text-balance text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            Clarity over certainty.
          </h2>
          <p className="mt-4 text-base leading-relaxed text-muted-foreground">
            No latency records, return figures, or uptime promises here. Trading conditions vary; the useful thing is seeing the assumptions and knowing what still needs to be checked.
          </p>
        </motion.div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {principles.map(({ icon: Icon, title, text }, index) => (
            <motion.article
              key={title}
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.4, delay: index * 0.06 }}
              className="border-t border-border py-5 sm:pr-4"
            >
              <Icon className="mb-4 size-5 text-brand-strong" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-foreground">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{text}</p>
            </motion.article>
          ))}
        </div>
      </div>
    </section>
  )
}
