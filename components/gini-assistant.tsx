'use client'

import { useEffect, useRef, useState } from 'react'
import {
  Languages,
  LoaderCircle,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Bubble, BubbleContent } from '@/components/ui/bubble'
import {
  Message,
  MessageAvatar,
  MessageContent,
} from '@/components/ui/message'
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from '@/components/ui/message-scroller'
import { Marker, MarkerContent, MarkerIcon } from '@/components/ui/marker'

type Language = 'auto' | 'en' | 'hi'
type ChatMessage = { id: string; role: 'user' | 'assistant'; content: string }

const QUICK_PROMPTS = [
  { label: 'Tour the dashboard', prompt: 'Give me a quick tour of this trader dashboard and explain where to start.' },
  { label: 'Explain this section', prompt: 'Explain how to use the section I am viewing right now, step by step.' },
  { label: 'Trade safely', prompt: 'What should I double-check before I place a trade on this platform?' },
  { label: 'Understand arbitrage', prompt: 'Explain how to evaluate an arbitrage opportunity and the risks to check.' },
  { label: 'Connect an exchange', prompt: 'How do I connect an exchange account and what should I check first?' },
]

const GREETING: Record<Language, string> = {
  auto: 'Hi, I’m Gini. Ask me how any part of this trading dashboard works, and I’ll guide you one step at a time.',
  en: 'Hi, I’m Gini. Ask me how any part of this trading dashboard works, and I’ll guide you one step at a time.',
  hi: 'नमस्ते, मैं Gini हूँ। ट्रेडिंग डैशबोर्ड के किसी भी हिस्से के बारे में पूछें—मैं आपको आसान चरणों में मार्गदर्शन दूँगी।',
}

export function GiniAssistant({ activeSection }: { activeSection: string }) {
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState('')
  const [language, setLanguage] = useState<Language>('auto')
  const [streaming, setStreaming] = useState(false)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    if (open) inputRef.current?.focus()
  }, [open])

  useEffect(() => {
    if (!open) return
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        abortRef.current?.abort()
        setOpen(false)
      }
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [open])

  async function sendMessage(value: string) {
    const text = value.trim()
    if (!text || streaming || text.length > 1500) return

    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content: text,
    }
    const assistantId = crypto.randomUUID()
    const history = [
      ...messages.filter(message => message.content.trim()).slice(-15),
      userMessage,
    ]

    setMessages(current => [
      ...current.filter(message => message.content.trim()),
      userMessage,
      { id: assistantId, role: 'assistant', content: '' },
    ])
    setInput('')
    setStreaming(true)

    const controller = new AbortController()
    abortRef.current = controller

    try {
      const response = await fetch('/api/trader/gini', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({ messages: history, activeSection, language }),
      })

      if (!response.ok || !response.body) {
        let errorMessage = 'Gini could not answer just now. Please try again.'
        try {
          const payload = await response.json() as { error?: string }
          if (payload.error) errorMessage = payload.error
        } catch {
          // Keep the safe, user-facing message when the response is not JSON.
        }
        throw new Error(errorMessage)
      }

      const reader = response.body.getReader()
      const decoder = new TextDecoder()

      while (true) {
        const { done, value: chunk } = await reader.read()
        if (done) break
        const decoded = decoder.decode(chunk, { stream: true })
        if (decoded) {
          setMessages(current => current.map(message =>
            message.id === assistantId ? { ...message, content: message.content + decoded } : message,
          ))
        }
      }

      const remaining = decoder.decode()
      if (remaining) {
        setMessages(current => current.map(message =>
          message.id === assistantId ? { ...message, content: message.content + remaining } : message,
        ))
      }
    } catch (error) {
      const stopped = error instanceof Error && error.name === 'AbortError'
      const message = stopped
        ? 'Response paused.'
        : error instanceof Error
          ? error.message
          : 'Gini could not answer just now. Please try again.'
      setMessages(current => current.map(item =>
        item.id === assistantId
          ? { ...item, content: item.content || message }
          : item,
      ))
    } finally {
      setStreaming(false)
      abortRef.current = null
    }
  }

  function closeAssistant() {
    abortRef.current?.abort()
    setOpen(false)
  }

  function clearConversation() {
    abortRef.current?.abort()
    setMessages([])
    setStreaming(false)
  }

  function handleInputKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (
      event.key === 'Enter' &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing &&
      event.keyCode !== 229
    ) {
      event.preventDefault()
      void sendMessage(input)
    }
  }

  return (
    <div className="fixed bottom-4 right-4 z-[60] flex flex-col items-end gap-3">
      {open && (
        <section
          aria-label="Gini trading dashboard guide"
          aria-modal="false"
          className="gini-panel-enter flex h-[min(42rem,calc(100dvh-6rem))] w-[min(28rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-primary/30 bg-background shadow-2xl shadow-black/50 ring-1 ring-primary/15"
          role="dialog"
        >
          <header className="relative flex h-36 shrink-0 items-end overflow-hidden border-b border-primary/20 px-4 pb-4 pt-3">
            <div aria-label="A glowing blue genie in a futuristic control room" className="gini-artwork absolute inset-0" role="img" />
            <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-r from-background/95 via-background/55 to-transparent" />
            <div className="relative z-10 flex w-full items-end gap-3">
              <div className="flex min-w-0 flex-1 items-end gap-3">
                <div className="relative flex size-11 shrink-0 items-center justify-center rounded-2xl border border-primary/45 bg-background/50 text-primary shadow-lg shadow-primary/20 backdrop-blur-md">
                  <Sparkles aria-hidden="true" />
                  <span className="gini-online-indicator absolute -right-1 -top-1 size-3 rounded-full border-2 border-background bg-primary" />
                </div>
                <div className="min-w-0 pb-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-bold leading-none text-foreground">Gini</h2>
                    <span className="rounded-full border border-primary/30 bg-background/55 px-2 py-0.5 text-sm font-medium text-primary backdrop-blur-sm">Live AI guide</span>
                  </div>
                  <p className="mt-1 truncate text-sm text-foreground/80">{activeSection} · Ask in your language</p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1 rounded-xl border border-border/70 bg-background/55 p-1 backdrop-blur-md">
                {messages.length > 0 && (
                  <Button
                    aria-label="Clear conversation"
                    disabled={streaming}
                    onClick={clearConversation}
                    size="icon"
                    title="Clear conversation"
                    type="button"
                    variant="ghost"
                  >
                    <RotateCcw aria-hidden="true" />
                  </Button>
                )}
                <Button
                  aria-label="Close Gini"
                  onClick={closeAssistant}
                  size="icon"
                  title="Close Gini"
                  type="button"
                  variant="ghost"
                >
                  <X aria-hidden="true" />
                </Button>
              </div>
            </div>
          </header>

          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border/70 px-4 py-2">
            <span className="flex items-center gap-2 text-sm text-muted-foreground">
              <Languages aria-hidden="true" />
              Reply language
            </span>
            <label className="sr-only" htmlFor="gini-language">Choose Gini reply language</label>
            <select
              className="rounded-lg border border-border bg-muted px-2.5 py-1.5 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
              id="gini-language"
              onChange={event => setLanguage(event.target.value as Language)}
              value={language}
            >
              <option value="auto">Auto detect</option>
              <option value="en">English</option>
              <option value="hi">हिन्दी</option>
            </select>
          </div>

          <MessageScrollerProvider autoScroll>
            <MessageScroller className="min-h-0 flex-1">
              <MessageScrollerViewport aria-label="Conversation with Gini" role="log">
                <MessageScrollerContent className="gap-4 px-4 py-4">
                  {messages.length === 0 ? (
                    <>
                      <MessageScrollerItem messageId="gini-welcome">
                        <Message align="start">
                          <MessageAvatar className="size-8 border border-primary/20 bg-primary/10 text-primary">
                            <Sparkles aria-hidden="true" />
                          </MessageAvatar>
                          <MessageContent>
                            <Bubble variant="secondary">
                              <BubbleContent>
                                <p className="whitespace-pre-wrap text-sm leading-relaxed">{GREETING[language]}</p>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Ask about any dashboard feature. Answers are generated live—not canned FAQs.</p>
                              </BubbleContent>
                            </Bubble>
                          </MessageContent>
                        </Message>
                      </MessageScrollerItem>
                      <MessageScrollerItem messageId="gini-suggestions">
                        <div className="flex flex-col gap-2 pl-10">
                          <p className="text-sm font-semibold text-muted-foreground">Try asking Gini</p>
                          {QUICK_PROMPTS.map(item => (
                            <Button
                              className="h-auto w-full justify-start whitespace-normal rounded-xl border-border bg-card px-3 py-2.5 text-left text-sm leading-relaxed text-foreground hover:border-primary/40 hover:bg-primary/5"
                              key={item.label}
                              onClick={() => void sendMessage(item.prompt)}
                              type="button"
                              variant="outline"
                            >
                              {item.label}
                            </Button>
                          ))}
                        </div>
                      </MessageScrollerItem>
                    </>
                  ) : (
                    messages.map(message => (
                      <MessageScrollerItem
                        key={message.id}
                        messageId={message.id}
                        scrollAnchor={message.role === 'user'}
                      >
                        <Message align={message.role === 'user' ? 'end' : 'start'}>
                          <MessageAvatar className={message.role === 'assistant' ? 'size-8 border border-primary/20 bg-primary/10 text-primary' : 'size-8 border border-border bg-muted text-muted-foreground'}>
                            {message.role === 'assistant'
                              ? <Sparkles aria-hidden="true" />
                              : <span aria-hidden="true" className="text-sm font-semibold">Y</span>}
                          </MessageAvatar>
                          <MessageContent>
                            <Bubble align={message.role === 'user' ? 'end' : 'start'} variant={message.role === 'user' ? 'tinted' : 'secondary'}>
                              <BubbleContent>
                                <p className="whitespace-pre-wrap text-sm leading-relaxed">{message.content}</p>
                              </BubbleContent>
                            </Bubble>
                          </MessageContent>
                        </Message>
                      </MessageScrollerItem>
                    ))
                  )}

                  {streaming && messages.at(-1)?.role === 'assistant' && !messages.at(-1)?.content && (
                    <MessageScrollerItem messageId="gini-thinking">
                      <Message align="start">
                        <MessageAvatar className="size-8 border border-primary/20 bg-primary/10 text-primary">
                          <Sparkles aria-hidden="true" />
                        </MessageAvatar>
                        <MessageContent>
                          <Marker className="px-1" role="status">
                            <MarkerIcon><LoaderCircle className="animate-spin motion-reduce:animate-none" /></MarkerIcon>
                            <MarkerContent>Gini is thinking…</MarkerContent>
                          </Marker>
                        </MessageContent>
                      </Message>
                    </MessageScrollerItem>
                  )}
                </MessageScrollerContent>
              </MessageScrollerViewport>
              <MessageScrollerButton />
            </MessageScroller>
          </MessageScrollerProvider>

          <footer className="shrink-0 border-t border-border bg-card/80 px-3 py-3 backdrop-blur-xl">
            <form
              className="flex items-end gap-2"
              onSubmit={event => {
                event.preventDefault()
                if (streaming) return
                void sendMessage(input)
              }}
            >
              <label className="sr-only" htmlFor="gini-message">Message Gini</label>
              <textarea
                aria-label="Message Gini"
                className="max-h-28 min-h-11 flex-1 resize-none rounded-xl border border-border bg-muted px-3 py-2.5 text-sm leading-relaxed text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-primary/50 focus:ring-2 focus:ring-primary/15"
                disabled={streaming}
                id="gini-message"
                maxLength={1500}
                onChange={event => setInput(event.target.value)}
                onKeyDown={handleInputKeyDown}
                placeholder={language === 'hi' ? 'Gini से कुछ भी पूछें…' : 'Ask Gini about your dashboard…'}
                ref={inputRef}
                rows={1}
                value={input}
              />
              {streaming ? (
                <Button
                  aria-label="Stop Gini response"
                  className="size-11 rounded-xl"
                  onClick={() => abortRef.current?.abort()}
                  title="Stop response"
                  type="button"
                  variant="outline"
                >
                  <X aria-hidden="true" />
                </Button>
              ) : (
                <Button
                  aria-label="Send message to Gini"
                  className="size-11 rounded-xl"
                  disabled={!input.trim()}
                  title="Send message"
                  type="submit"
                >
                  <Send aria-hidden="true" />
                </Button>
              )}
            </form>
            <p className="mt-2 px-1 text-sm leading-relaxed text-muted-foreground">
              Guidance only. Gini cannot execute trades or move funds. Verify details before acting.
            </p>
          </footer>
        </section>
      )}

      <div className="relative">
        {!open && (
          <span aria-hidden="true" className="absolute inset-0 rounded-full border border-primary/40 animate-ping motion-reduce:animate-none" />
        )}
        <Button
          aria-expanded={open}
          aria-label={open ? 'Close Gini trading guide' : 'Open Gini trading guide'}
          className="gini-launcher relative size-16 rounded-full border border-primary/50 bg-background p-0 text-primary-foreground shadow-xl shadow-primary/25 hover:scale-105"
          onClick={() => open ? closeAssistant() : setOpen(true)}
          type="button"
        >
          {open ? (
            <X aria-hidden="true" />
          ) : (
            <>
              <span aria-hidden="true" className="gini-launcher-art absolute inset-1 rounded-full" />
              <span aria-hidden="true" className="absolute -right-1 -top-1 rounded-full border-2 border-background bg-card px-1.5 py-0.5 text-sm font-bold leading-none text-primary">G</span>
            </>
          )}
        </Button>
      </div>
    </div>
  )
}
