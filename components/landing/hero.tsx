'use client'

import dynamic from 'next/dynamic'
import { motion, useMotionValue, animate } from 'framer-motion'
import { useEffect, useState } from 'react'
import { ArrowRight, Play, TrendingUp, Zap, Globe, Clock } from 'lucide-react'
import Link from 'next/link'
import { AlgoBotLogo } from '@/components/logo'

function AnimatedCounter({ from, to, suffix = '' }: { from: number; to: number; suffix?: string }) {
  const count = useMotionValue(from)
  const [display, setDisplay] = useState(from)

  useEffect(() => {
    const controls = animate(count, to, {
      duration: 2,
      delay: 0.5,
      ease: 'easeOut',
      onUpdate: (v) => setDisplay(Math.round(v)),
    })
    return controls.stop
  }, [count, to])

  return <span>{display.toLocaleString()}{suffix}</span>
}

/** Slowly ticks up/down to simulate a live number. Base increments every ~4s by ±1-3. */
function LiveTickingCounter({ base, suffix = '' }: { base: number; suffix?: string }) {
  const [value, setValue] = useState(base)
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
    // Immediately randomise slightly so different users see different numbers
    setValue(base + Math.floor(Math.random() * 20) - 10)
    const interval = setInterval(() => {
      setValue(prev => {
        const delta = Math.floor(Math.random() * 5) - 2 // -2 to +2
        const next = prev + delta
        // Keep within ±60 of base
        return Math.max(base - 60, Math.min(base + 60, next))
      })
    }, 3800)
    return () => clearInterval(interval)
  }, [base])

  if (!mounted) return <span>{base.toLocaleString()}{suffix}</span>
  return <span>{value.toLocaleString()}{suffix}</span>
}

const stats = [
  { icon: Globe,     label: 'Venues Connected',      value: 12,    suffix: '+',  live: false },
  { icon: TrendingUp,label: 'Signals Scored Today',    value: 2847,  suffix: '',   live: true  },
  { icon: Zap,       label: 'Instruments Watched',    value: 38400, suffix: '+',  live: false },
  { icon: Clock,     label: 'Signal Latency',         value: 47,    suffix: 'ms', live: false },
]

// Exchange logos as text badges
const exchanges = ['Binance', 'Coinbase', 'Kraken', 'Bybit', 'KuCoin', 'Huobi', 'OKX', 'Gate.io']

function FloatingExchangeBadge({ name, index }: { name: string; index: number }) {
  const angle = (index / exchanges.length) * 2 * Math.PI
  const radius = 200
  const cx = 50 + Math.cos(angle) * 35
  const cy = 50 + Math.sin(angle) * 35

  return (
    <motion.div
      className="absolute"
      style={{ left: `${cx}%`, top: `${cy}%`, transform: 'translate(-50%, -50%)' }}
      animate={{ y: [0, -8, 0] }}
      transition={{ duration: 3 + index * 0.4, repeat: Infinity, ease: 'easeInOut', delay: index * 0.3 }}
    >
      <div className="px-3 py-1.5 rounded-full text-xs font-medium border border-border/10 bg-card/80 backdrop-blur-sm text-muted-foreground shadow-lg whitespace-nowrap">
        {name}
      </div>
    </motion.div>
  )
}

export function Hero() {
  return (
    <section className="relative min-h-screen flex flex-col items-center justify-center overflow-hidden pt-16">

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 w-full min-w-0">
        <div className="mx-auto max-w-5xl text-center pb-12">
          {/* Badge */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-brand-primary/20 bg-brand-primary/5 text-brand-strong text-sm font-medium mb-8"
          >
            <span className="w-2 h-2 rounded-full bg-[#00FF99] animate-pulse" />
            AI-assisted market intelligence for disciplined execution
          </motion.div>

          {/* Headline */}
          <motion.h1
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.1 }}
            id="hero-title"
            className="text-5xl md:text-7xl font-extrabold text-foreground tracking-tight leading-[1.05] text-balance mb-6"
          >
            Build a more disciplined trading workflow.
            <span className="block text-brand-strong">
              Execute with clarity across every market.
            </span>
          </motion.h1>

          {/* Subheadline */}
          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="text-lg md:text-xl text-muted-foreground leading-relaxed max-w-2xl mx-auto mb-10"
          >
            AlgoBot brings live market data, configurable strategies, risk controls, and execution workflows into one professional workspace. Automate repeatable decisions while keeping visibility and control at every step.
          </motion.p>

          {/* CTAs */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.3 }}
            className="flex flex-col sm:flex-row items-center justify-center gap-4 mb-16"
          >
            <Link
              href="/sign-up"
              className="group flex items-center gap-2 rounded-xl bg-brand-primary px-7 py-3.5 text-sm font-semibold text-primary-foreground shadow-md shadow-brand-primary/20 transition-colors hover:bg-brand-primary/90"
            >
              Start Free
              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </Link>
            <a
              href="#markets"
              className="flex items-center gap-2 rounded-xl border border-border bg-card px-7 py-3.5 text-sm font-semibold text-foreground transition-colors hover:bg-muted"
            >
              View Live Demo
            </a>
            <a
              href="#how-it-works"
              className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              <span className="flex size-8 items-center justify-center rounded-full border border-border bg-card">
                <Play className="w-3 h-3 ml-0.5" />
              </span>
              Watch Platform Tour
            </a>
          </motion.div>

          {/* Live stats */}
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.4 }}
            className="grid grid-cols-2 md:grid-cols-4 gap-4 max-w-3xl mx-auto"
          >
            {stats.map((stat, i) => (
              <div
                key={stat.label}
                className="flex flex-col items-center gap-1 p-4 rounded-2xl border border-border bg-card/60 backdrop-blur-sm"
              >
                <stat.icon className="w-5 h-5 text-brand-strong mb-1" />
                <span className="text-2xl font-bold text-foreground">
                  {stat.live
                    ? <LiveTickingCounter base={stat.value} suffix={stat.suffix} />
                    : <AnimatedCounter from={0} to={stat.value} suffix={stat.suffix} />
                  }
                </span>
                <span className="text-xs text-muted-foreground text-center">{stat.label}</span>
              </div>
            ))}
          </motion.div>
        </div>

        <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7 }} className="relative z-10 mx-auto w-full max-w-6xl">
          <div className="relative overflow-hidden rounded-2xl border border-border bg-card shadow-xl shadow-brand-primary/10">
            <img src="/algobot-light-dashboard.png" alt="Light-mode AlgoBot trading dashboard with market charts and portfolio data" className="block h-auto w-full" />
            <div className="absolute bottom-[8%] left-[5%] flex flex-wrap gap-3">
              <Link href="/sign-up" className="group inline-flex items-center gap-2 rounded-xl bg-brand-primary px-5 py-3 text-sm font-bold text-primary-foreground shadow-[0_0_28px_rgba(0,212,255,0.4)] transition hover:bg-white"><span>Start Trading Now</span><ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" /></Link>
              <Link href="#markets" className="inline-flex items-center gap-2 rounded-xl border border-border/30 bg-background/75 px-5 py-3 text-sm font-bold text-foreground backdrop-blur-md transition hover:border-brand-primary hover:text-brand-strong"><TrendingUp className="h-4 w-4" /><span>View Strategies</span></Link>
            </div>
          </div>
        </motion.div>

        <motion.div initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.7, delay: 0.25 }} className="hidden">
          <div className="absolute -inset-5 rounded-[2rem] bg-brand-primary/15 blur-3xl" />
          <div className="relative overflow-hidden rounded-[1.5rem] border border-brand-primary/30 bg-background shadow-[0_0_80px_rgba(0,212,255,0.2)]">
            <img src="/algobot-light-dashboard.png" alt="Light-mode AlgoBot platform with market data, charts, and execution tools" className="block h-auto w-full object-cover" />
            <div className="absolute inset-x-4 bottom-4 flex flex-wrap items-center justify-center gap-2 rounded-xl border border-border/15 bg-background/90 p-2.5 backdrop-blur-md sm:justify-between">
              <span className="hidden px-2 text-[10px] font-bold uppercase tracking-[0.16em] text-brand-strong sm:inline">AI strategy platform</span>
              <div className="flex items-center gap-2">
                <Link href="/sign-up" className="inline-flex items-center gap-1.5 rounded-lg bg-brand-primary px-3 py-2 text-xs font-bold text-primary-foreground transition hover:bg-white"><span>Start Trading</span><ArrowRight className="h-3.5 w-3.5" /></Link>
                <Link href="#markets" className="inline-flex items-center gap-1.5 rounded-lg border border-border/20 px-3 py-2 text-xs font-bold text-foreground transition hover:border-brand-primary hover:text-brand-strong"><TrendingUp className="h-3.5 w-3.5" /><span>View Strategies</span></Link>
              </div>
            </div>
          </div>
        </motion.div>

        {/* Floating exchange badges */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 1, delay: 0.8 }}
          className="relative h-[180px] mt-12 hidden lg:block"
        >
          {exchanges.map((name, i) => (
            <FloatingExchangeBadge key={name} name={name} index={i} />
          ))}
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
            <div className="p-2 rounded-2xl bg-card/90 border border-brand-primary/20 shadow-[0_0_40px_rgba(0,212,255,0.25)]">
              <AlgoBotLogo size="md" variant="icon" />
            </div>
            {/* Connection ring */}
            <motion.div
              className="absolute inset-0 rounded-2xl border border-brand-primary/20"
              animate={{ scale: [1, 1.6, 1], opacity: [0.6, 0, 0.6] }}
              transition={{ duration: 2.5, repeat: Infinity }}
            />
          </div>
        </motion.div>
      </div>

      {/* Supported exchanges strip */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.6, delay: 1 }}
        className="relative z-10 w-full border-t border-border mt-8 py-4 overflow-hidden"
      >
        <div className="mb-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-center text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
          <span className="h-1.5 w-1.5 rounded-full bg-[#4ADE80]" />
          Built for transparent, controlled execution
        </div>
        <p className="text-center text-xs text-muted-foreground mb-3">Connect the markets you already trade</p>
        <div className="flex items-center justify-center gap-6 flex-wrap px-6">
          {exchanges.map((ex) => (
            <span key={ex} className="text-sm font-medium text-muted-foreground/60 hover:text-muted-foreground transition-colors">
              {ex}
            </span>
          ))}
        </div>
      </motion.div>
    </section>
  )
}
