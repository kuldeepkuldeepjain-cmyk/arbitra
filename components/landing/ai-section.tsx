'use client'

import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Sparkles, Send, Bot, User } from 'lucide-react'

const PROMPTS = [
  'Find BTC opportunities',
  'Compare exchange fees',
  'Explain transfer costs',
  'View advanced chart sample',
]

const RESPONSES: Record<string, string> = {
  'Find BTC opportunities':
    'Compare the buy and sell prices, then check fees and liquidity. The best opportunity is the one with a positive net spread after costs—not just the highest headline spread.',
  'Compare exchange fees':
    'Check both trading and withdrawal fees. A lower trading fee can be offset by transfer costs, so compare the full round-trip cost before choosing an exchange.',
  'Explain transfer costs':
    'Include the network fee, exchange withdrawal fee, and possible slippage. These costs reduce the net spread, so confirm them before acting.',
  'View advanced chart sample':
    `Illustrative example only — all figures are synthetic, not live market data.\nDEMO/USD · 1d (daily)\nStructure: Price 103 is above SMA20 (101) but below SMA50 (105), so the trend read is mixed.\nMomentum and activity: RSI14 is 54 and the five-bar move is +1.2%, while relative volume is 0.8× the prior 20-bar average. Momentum is modestly positive, but activity is below its recent baseline.\nRange: ATR14 is 2.4 points (about 2.3% of price). The recent 20-bar low/high is 96/108; these are historical reference points, not guaranteed boundaries.\nSynthesis: Short-term momentum has improved, but price remains below SMA50 and volume is subdued. The evidence is mixed, not confirmation of a sustained direction.\nWhat could change the read: A later close beyond the recent range would strengthen a range-break interpretation; a move back through the opposite boundary would weaken it. This is an educational example, not a trade instruction.`,
}

interface Message {
  role: 'user' | 'ai'
  text: string
}

export function AISection() {
  const [messages, setMessages] = useState<Message[]>([
    { role: 'ai', text: 'Choose a question to see a short sample analysis.' },
  ])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)

  function send(prompt: string) {
    if (!prompt.trim() || loading) return
    const userMsg: Message = { role: 'user', text: prompt }
    setMessages((prev) => [...prev, userMsg])
    setInput('')
    setLoading(true)

    const key = Object.keys(RESPONSES).find((item) => item.toLowerCase() === prompt.trim().toLowerCase())
    const reply = key
      ? RESPONSES[key]
      : 'This preview uses sample answers. Choose one of the suggested questions to see a concise example.'

    setTimeout(() => {
      setMessages((prev) => [...prev, { role: 'ai', text: reply }])
      setLoading(false)
    }, 900)
  }

  return (
    <section id="ai" aria-labelledby="ai-analysis-title" className="scroll-mt-20 py-20 sm:py-24">
      <div className="mx-auto max-w-6xl px-6">
        <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-14">
          {/* Left: copy */}
          <motion.div
            initial={{ opacity: 0, x: -30 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
          >
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3 py-1.5 text-xs font-medium text-primary">
              <Sparkles className="size-3.5" aria-hidden="true" />
              Interactive preview
            </div>
            <h2 id="ai-analysis-title" className="mb-4 text-balance text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
              Market analysis, made simple.
            </h2>
            <p className="mb-7 max-w-xl text-base leading-relaxed text-muted-foreground">
              Ask a focused question. Get a clear explanation of spreads, fees, and the details that shape an opportunity.
            </p>

            <p className="mb-3 text-sm font-medium text-foreground">Start with a question</p>
            <div className="flex flex-col gap-2">
              {PROMPTS.map((p) => (
                <button
                  key={p}
                  onClick={() => send(p)}
                  disabled={loading}
                  className="group flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 text-left text-sm text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <span className="size-1.5 rounded-full bg-primary transition-transform group-hover:scale-125" />
                  {p}
                </button>
              ))}
            </div>
          </motion.div>

          {/* Right: chat UI */}
          <motion.div
            initial={{ opacity: 0, x: 30 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="overflow-hidden rounded-2xl border border-border bg-card shadow-lg shadow-black/10"
          >
            {/* Chat header */}
            <div className="flex items-center gap-3 border-b border-border px-5 py-4">
              <div className="flex size-9 items-center justify-center rounded-xl border border-primary/20 bg-primary/10">
                <Sparkles className="size-4 text-primary" aria-hidden="true" />
              </div>
              <div>
                <p className="text-sm font-semibold text-foreground">AlgoBot</p>
                <p className="text-xs text-muted-foreground">Sample analysis</p>
              </div>
            </div>

            {/* Messages */}
            <div className="flex h-72 flex-col gap-4 overflow-y-auto p-5" role="log" aria-live="polite" aria-label="AI analysis conversation">
              <AnimatePresence initial={false}>
                {messages.map((m, i) => (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.3 }}
                    className={`flex gap-3 ${m.role === 'user' ? 'flex-row-reverse' : ''}`}
                  >
                    <div
                      className={`flex size-7 shrink-0 items-center justify-center rounded-full ${
                        m.role === 'ai'
                          ? 'border border-primary/20 bg-primary/10 text-primary'
                          : 'border border-border bg-muted text-foreground'
                      }`}
                    >
                      {m.role === 'ai'
                        ? <Bot className="size-3.5" aria-hidden="true" />
                        : <User className="size-3.5" aria-hidden="true" />
                      }
                    </div>
                    <div
                      className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                        m.role === 'ai'
                          ? 'rounded-tl-sm bg-muted text-foreground'
                          : 'rounded-tr-sm border border-primary/20 bg-primary/10 text-foreground'
                      } whitespace-pre-line`}
                    >
                      {m.text}
                    </div>
                  </motion.div>
                ))}
                {loading && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="flex gap-3 items-center"
                  >
                    <div className="flex size-7 items-center justify-center rounded-full border border-primary/20 bg-primary/10 text-primary">
                      <Bot className="size-3.5" aria-hidden="true" />
                    </div>
                    <div className="flex gap-1 rounded-2xl bg-muted px-4 py-3" role="status" aria-label="Preparing sample answer">
                      {[0, 1, 2].map((i) => (
                        <motion.span
                          key={i}
                          className="size-1.5 rounded-full bg-primary"
                          animate={{ scale: [1, 1.4, 1], opacity: [0.4, 1, 0.4] }}
                          transition={{ duration: 0.8, repeat: Infinity, delay: i * 0.15 }}
                        />
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Input */}
            <div className="border-t border-border p-4">
              <form
                onSubmit={(e) => { e.preventDefault(); send(input) }}
                className="flex items-center gap-3"
              >
                <label htmlFor="ai-demo-prompt" className="sr-only">Ask a question about market analysis</label>
                <input
                  id="ai-demo-prompt"
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Ask a question..."
                  className="min-w-0 flex-1 rounded-xl border border-border bg-background px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
                <button
                  type="submit"
                  aria-label="Send question"
                  disabled={!input.trim() || loading}
                  className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Send className="size-4" aria-hidden="true" />
                </button>
              </form>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  )
}
