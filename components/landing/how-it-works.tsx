'use client'

import { motion } from 'framer-motion'
import { UserPlus, KeyRound, ScanSearch, ClipboardList } from 'lucide-react'

const steps = [
  {
    icon: UserPlus,
    step: '01',
    title: 'Create an account',
    desc: 'Set up your account and review the available workspace features.',
    accent: 'var(--brand-primary)',
  },
  {
    icon: KeyRound,
    step: '02',
    title: 'Review connections',
    desc: 'Connect only the supported exchange accounts you need, with permissions you understand.',
    accent: 'var(--brand-primary)',
  },
  {
    icon: ScanSearch,
    step: '03',
    title: 'Compare the details',
    desc: 'Review available quotes alongside fees, liquidity, and transfer considerations.',
    accent: 'var(--brand-primary)',
  },
  {
    icon: ClipboardList,
    step: '04',
    title: 'Verify before acting',
    desc: 'Recheck current market conditions, account permissions, and order details before confirming any trade.',
    accent: 'var(--brand-primary)',
  },
]

export function HowItWorks() {
  return (
    <section id="how-it-works" className="scroll-mt-20 py-28 relative overflow-hidden">
      <div className="max-w-7xl mx-auto px-6 relative z-10">
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="text-center mb-16"
        >
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-brand-primary/30 bg-accent px-3 py-1.5 text-xs font-medium text-brand-strong">
            A clear review process
          </div>
          <h2 className="text-4xl md:text-5xl font-bold text-foreground mb-4 text-balance">
            How AlgoBot Works
          </h2>
          <p className="text-muted-foreground text-lg max-w-xl mx-auto">
            A typical flow from account setup to a careful review of a potential trade.
          </p>
        </motion.div>

        {/* Desktop: horizontal flow */}
        <div className="hidden lg:flex items-start gap-0">
          {steps.map((s, i) => (
            <motion.div
              key={s.step}
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: i * 0.1 }}
              className="flex-1 relative"
            >
              {/* Connector line */}
              {i < steps.length - 1 && (
                <div className="absolute top-5 left-[calc(50%+24px)] right-0 h-px bg-gradient-to-r from-border to-transparent" />
              )}
              <div className="flex flex-col items-center text-center px-2">
                {/* Icon */}
                <div
                  className="w-12 h-12 rounded-2xl flex items-center justify-center mb-3 relative z-10"
                  style={{ backgroundColor: `${s.accent}15`, border: `1px solid ${s.accent}30`, boxShadow: `0 0 20px ${s.accent}15` }}
                >
                  <s.icon className="w-5 h-5" style={{ color: s.accent }} />
                </div>
                <span className="text-xs font-bold mb-1" style={{ color: s.accent }}>{s.step}</span>
                <h3 className="text-sm font-semibold text-foreground mb-2">{s.title}</h3>
                <p className="text-xs text-muted-foreground leading-relaxed">{s.desc}</p>
              </div>
            </motion.div>
          ))}
        </div>

        {/* Mobile: vertical list */}
        <div className="lg:hidden flex flex-col gap-0">
          {steps.map((s, i) => (
            <motion.div
              key={s.step}
              initial={{ opacity: 0, x: -20 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: i * 0.08 }}
              className="flex gap-5 relative"
            >
              {/* Vertical line */}
              {i < steps.length - 1 && (
                <div className="absolute left-[23px] top-12 bottom-0 w-px bg-muted" />
              )}
              <div
                className="w-11 h-11 rounded-2xl flex-shrink-0 flex items-center justify-center mt-0.5"
                style={{ backgroundColor: `${s.accent}15`, border: `1px solid ${s.accent}30` }}
              >
                <s.icon className="w-5 h-5" style={{ color: s.accent }} />
              </div>
              <div className="pb-8">
                <span className="text-xs font-bold" style={{ color: s.accent }}>{s.step}</span>
                <h3 className="text-sm font-semibold text-foreground mt-0.5 mb-1">{s.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{s.desc}</p>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  )
}
