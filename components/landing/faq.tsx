'use client'

import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Plus, Minus } from 'lucide-react'

const faqs = [
  {
    q: 'What is crypto arbitrage?',
    a: 'Crypto arbitrage attempts to benefit from price differences between exchanges. Fees, transfer times, liquidity, slippage, and changing market conditions can erase the apparent difference, so a spread alone does not establish that a trade is profitable.',
  },
  {
    q: 'How does this platform work?',
    a: 'AlgoBot provides a workspace for reviewing market comparisons and trade-related information. Data availability depends on the exchanges and account connections enabled for your account. Always check the source and freshness of information before acting.',
  },
  {
    q: 'Which exchanges are supported?',
    a: 'Available exchanges and account features can change. Check the exchange connection options shown in your account before relying on a particular venue or market.',
  },
  {
    q: 'Does this platform execute trades automatically?',
    a: 'Trading and automation options depend on the features enabled for your account. Review the permissions and order details shown in the product before enabling an action. Withdrawals and other sensitive steps should only be completed through their explicit confirmation flows.',
  },
  {
    q: 'How should I think about fees?',
    a: 'Trading fees, withdrawal costs, network fees, and slippage can all affect a comparison. The actual amount depends on your account, order size, route, and current market conditions; verify those costs with the relevant exchange.',
  },
  {
    q: 'Are displayed comparisons guaranteed to be accurate?',
    a: 'No. Quotes and liquidity can change, and displayed information may not reflect the price or quantity available when an order is placed. Refresh and verify market data and all order details before acting.',
  },
]

export function FAQ() {
  const [open, setOpen] = useState<number | null>(0)

  return (
    <section id="faq" className="scroll-mt-20 py-28 relative">
      <div className="absolute inset-x-0 top-0 h-px bg-border" />

      <div className="max-w-3xl mx-auto px-6">
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="text-center mb-12"
        >
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-brand-primary/30 bg-accent px-3 py-1.5 text-xs font-medium text-brand-strong">
            Frequently Asked Questions
          </div>
          <h2 className="text-4xl md:text-5xl font-bold text-foreground mb-4 text-balance">
            Got Questions?
          </h2>
          <p className="text-muted-foreground text-lg">
            Straight answers about market data, costs, and risk.
          </p>
        </motion.div>

        <div className="flex flex-col gap-3">
          {faqs.map((faq, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 10 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.4, delay: i * 0.06 }}
              className={`rounded-2xl border transition-all duration-300 overflow-hidden ${
                open === i
                  ? 'border-brand-primary/20 bg-card'
                  : 'border-border bg-card/40 hover:border-border'
              }`}
            >
              <button
                className="w-full flex items-center justify-between px-6 py-5 text-left"
                onClick={() => setOpen(open === i ? null : i)}
                aria-expanded={open === i}
              >
                <span className="text-sm font-medium text-foreground pr-4">{faq.q}</span>
                <span className="flex-shrink-0 w-6 h-6 rounded-full border border-border/10 flex items-center justify-center">
                  {open === i
                    ? <Minus className="w-3.5 h-3.5 text-brand-strong" />
                    : <Plus className="w-3.5 h-3.5 text-muted-foreground" />
                  }
                </span>
              </button>
              <AnimatePresence initial={false}>
                {open === i && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.3 }}
                  >
                    <p className="px-6 pb-5 text-sm text-muted-foreground leading-relaxed">{faq.a}</p>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  )
}
