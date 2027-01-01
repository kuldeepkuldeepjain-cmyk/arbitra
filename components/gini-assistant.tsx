'use client'

import { useEffect, useRef, useState } from 'react'
import {
  Languages,
  LoaderCircle,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Sparkles,
  Volume2,
  VolumeX,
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
import {
  getGiniSpeechLocale,
  GINI_LANGUAGE_OPTIONS,
  type GiniLanguage,
} from '@/lib/gini-languages'

type Language = GiniLanguage
type ChatMessage = { id: string; role: 'user' | 'assistant'; content: string }
type SpeechRecognitionAlternativeLike = { transcript: string }
type SpeechRecognitionResultLike = {
  readonly isFinal: boolean
  readonly length: number
  readonly [index: number]: SpeechRecognitionAlternativeLike
}
type SpeechRecognitionEventLike = { readonly results: ArrayLike<SpeechRecognitionResultLike> }
type SpeechRecognitionErrorLike = { readonly error: string }
type BrowserSpeechRecognition = {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: ((event: SpeechRecognitionEventLike) => void) | null
  onerror: ((event: SpeechRecognitionErrorLike) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
  abort(): void
}
type SpeechRecognitionConstructor = new () => BrowserSpeechRecognition
type SpeechRecognitionWindow = Window & {
  SpeechRecognition?: SpeechRecognitionConstructor
  webkitSpeechRecognition?: SpeechRecognitionConstructor
}

const QUICK_PROMPTS = [
  {
    label: 'Ask me anything',
    prompt: 'Show me the kinds of things you can help with, including general knowledge, learning, writing, math, coding, public markets, and this dashboard. Explain how you handle facts that need live verification.',
  },
  {
    label: 'Read the markets',
    prompt: 'Use your read-only market tools to summarize current conditions for Bitcoin, Ether, Gold, and NIFTY 50. Include source and timestamps, and do not give a trade instruction.',
  },
  { label: 'Tour the dashboard', prompt: 'Give me a quick tour of this trader dashboard and explain where to start.' },
  { label: 'Explain this section', prompt: 'Explain how to use the section I am viewing right now, step by step.' },
  { label: 'Trade safely', prompt: 'What should I double-check before I place a trade on this platform?' },
  { label: 'Understand arbitrage', prompt: 'Explain how to evaluate an arbitrage opportunity and the risks to check.' },
  { label: 'Connect an exchange', prompt: 'How do I connect an exchange account and what should I check first?' },
]

const GREETING: Record<Language, string> = {
  auto: 'Hi, I’m Gini. Aap English, हिंदी, Hinglish, or any supported language mein pooch sakte hain—I’ll reply in your language and style.',
  en: 'Hi, I’m Gini. Ask me how any part of this trading dashboard works, and I’ll guide you one step at a time.',
  hi: 'नमस्ते, मैं Gini हूँ। ट्रेडिंग डैशबोर्ड के किसी भी हिस्से के बारे में हिंदी या Hinglish में पूछें—मैं आसान चरणों में मार्गदर्शन दूँगी।',
  hinglish: 'Hi, main Gini hoon. Aap dashboard ya market ke baare mein Hinglish, Hindi, ya English mein pooch sakte hain—main aapki language style mein jawab dungi.',
  'hi-en': 'हिन्दी\nनमस्ते, मैं Gini हूँ। डैशबोर्ड या बाज़ार के बारे में पूछें—मैं जवाब हिंदी और English दोनों में दूँगी।\n\nEnglish\nHi, I’m Gini. Ask me about your dashboard or the markets, and I’ll answer in both Hindi and English.',
  es: 'Hola, soy Gini. Pregúntame sobre cualquier parte de este panel de trading y te guiaré paso a paso.',
  fr: 'Bonjour, je suis Gini. Posez-moi vos questions sur ce tableau de bord de trading et je vous guiderai étape par étape.',
  de: 'Hallo, ich bin Gini. Fragen Sie mich zu diesem Trading-Dashboard – ich führe Sie Schritt für Schritt.',
  pt: 'Olá, sou Gini. Pergunte-me sobre qualquer parte deste painel de trading e vou orientar você passo a passo.',
  it: 'Ciao, sono Gini. Chiedimi qualsiasi cosa su questa dashboard di trading e ti guiderò passo dopo passo.',
  ja: 'こんにちは、Giniです。この取引ダッシュボードの使い方について、順を追ってご案内します。',
  ko: '안녕하세요, Gini입니다. 이 트레이딩 대시보드의 각 기능을 단계별로 안내해 드릴게요.',
  zh: '你好，我是 Gini。你可以询问交易仪表板的任何功能，我会一步步为你介绍。',
  ar: 'مرحبًا، أنا Gini. اسألني عن أي جزء من لوحة التداول وسأرشدك خطوة بخطوة.',
  bn: 'নমস্কার, আমি Gini। এই ট্রেডিং ড্যাশবোর্ডের যেকোনো অংশ সম্পর্কে জিজ্ঞাসা করুন, আমি ধাপে ধাপে সাহায্য করব।',
  id: 'Halo, saya Gini. Tanyakan apa saja tentang dasbor trading ini, dan saya akan memandu Anda langkah demi langkah.',
  ru: 'Привет, я Gini. Спросите о любой части этой торговой панели — я объясню всё по шагам.',
  tr: 'Merhaba, ben Gini. Bu işlem panosunun herhangi bir bölümü hakkında soru sorun; size adım adım yardımcı olayım.',
  nl: 'Hallo, ik ben Gini. Stel me vragen over dit tradingdashboard en ik begeleid je stap voor stap.',
  th: 'สวัสดี ฉันคือ Gini ถามฉันเกี่ยวกับส่วนต่าง ๆ ของแดชบอร์ดการเทรดนี้ได้ แล้วฉันจะแนะนำทีละขั้นตอน',
  vi: 'Xin chào, tôi là Gini. Hãy hỏi tôi về bất kỳ phần nào của bảng điều khiển giao dịch này; tôi sẽ hướng dẫn bạn từng bước.',
  fil: 'Kumusta, ako si Gini. Magtanong tungkol sa alinmang bahagi ng trading dashboard na ito at gagabayan kita nang paisa-isa.',
  ur: 'السلام علیکم، میں Gini ہوں۔ اس ٹریڈنگ ڈیش بورڈ کے کسی بھی حصے کے بارے میں پوچھیں، میں مرحلہ وار رہنمائی کروں گی۔',
  ta: 'வணக்கம், நான் Gini. இந்த வர்த்தக டாஷ்போர்டின் எந்தப் பகுதியைப் பற்றியும் கேளுங்கள்; படிப்படியாக வழிகாட்டுகிறேன்.',
  te: 'నమస్కారం, నేను Gini. ఈ ట్రేడింగ్ డ్యాష్‌బోర్డ్‌లోని ఏ భాగం గురించైనా అడగండి; దశలవారీగా మార్గనిర్దేశం చేస్తాను.',
  mr: 'नमस्कार, मी Gini. या ट्रेडिंग डॅशबोर्डच्या कोणत्याही भागाबद्दल विचारा; मी तुम्हाला टप्प्याटप्प्याने मार्गदर्शन करेन.',
  gu: 'નમસ્તે, હું Gini છું. આ ટ્રેડિંગ ડેશબોર્ડના કોઈપણ ભાગ વિશે પૂછો; હું તમને પગલું-દર-પગલું માર્ગદર્શન આપીશ.',
  pa: 'ਸਤ ਸ੍ਰੀ ਅਕਾਲ, ਮੈਂ Gini ਹਾਂ। ਇਸ ਟ੍ਰੇਡਿੰਗ ਡੈਸ਼ਬੋਰਡ ਦੇ ਕਿਸੇ ਵੀ ਹਿੱਸੇ ਬਾਰੇ ਪੁੱਛੋ, ਮੈਂ ਤੁਹਾਨੂੰ ਕਦਮ-ਦਰ-ਕਦਮ ਦੱਸਾਂਗੀ।',
  uk: 'Вітаю, я Gini. Запитайте мене про будь-яку частину цієї торгової панелі, і я проведу вас крок за кроком.',
  pl: 'Cześć, jestem Gini. Zapytaj mnie o dowolną część tego panelu tradingowego, a przeprowadzę Cię przez nią krok po kroku.',
  sv: 'Hej, jag är Gini. Fråga mig om vilken del som helst av den här tradingpanelen, så guidar jag dig steg för steg.',
  da: 'Hej, jeg er Gini. Spørg mig om enhver del af dette trading-dashboard, så guider jeg dig trin for trin.',
  no: 'Hei, jeg er Gini. Spør meg om hvilken som helst del av dette trading-dashbordet, så guider jeg deg trinn for trinn.',
  el: 'Γεια σας, είμαι η Gini. Ρωτήστε με για οποιοδήποτε μέρος αυτού του πίνακα συναλλαγών και θα σας καθοδηγήσω βήμα προς βήμα.',
  he: 'שלום, אני Gini. שאלו אותי על כל חלק בלוח המסחר הזה, ואדריך אתכם צעד אחר צעד.',
  ms: 'Helo, saya Gini. Tanya saya tentang mana-mana bahagian papan pemuka dagangan ini, dan saya akan membimbing anda langkah demi langkah.',
  sw: 'Habari, mimi ni Gini. Niulize kuhusu sehemu yoyote ya dashibodi hii ya biashara, nami nitakuongoza hatua kwa hatua.',
  cs: 'Ahoj, jsem Gini. Zeptejte se mě na kteroukoli část tohoto obchodního přehledu a provedu vás krok za krokem.',
  fi: 'Hei, olen Gini. Kysy mistä tahansa tämän kaupankäyntinäkymän osasta, niin opastan sinua vaihe vaiheelta.',
  ro: 'Salut, sunt Gini. Întreabă-mă despre orice parte a acestui tablou de tranzacționare și te voi ghida pas cu pas.',
  hu: 'Szia, Gini vagyok. Kérdezz erről a kereskedési felületről, és lépésről lépésre végigvezetlek.',
}

export function GiniAssistant({ activeSection }: { activeSection: string }) {
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState('')
  const [language, setLanguage] = useState<Language>('auto')
  const [streaming, setStreaming] = useState(false)
  const [listening, setListening] = useState(false)
  const [voiceReplies, setVoiceReplies] = useState(false)
  const [speaking, setSpeaking] = useState(false)
  const [speechNotice, setSpeechNotice] = useState('')
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const abortRef = useRef<AbortController | null>(null)
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null)
  const recognizedTranscriptRef = useRef('')
  const submitRecognizedSpeechRef = useRef(false)
  const voiceRepliesRef = useRef(false)

  useEffect(() => {
    if (open) inputRef.current?.focus()
  }, [open])

  useEffect(() => {
    if (!open) return
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      abortRef.current?.abort()
      submitRecognizedSpeechRef.current = false
      recognitionRef.current?.abort()
      recognitionRef.current = null
      setListening(false)
      if ('speechSynthesis' in window) window.speechSynthesis.cancel()
      setSpeaking(false)
      setOpen(false)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [open])

  useEffect(() => () => {
    submitRecognizedSpeechRef.current = false
    recognitionRef.current?.abort()
    recognitionRef.current = null
    if ('speechSynthesis' in window) window.speechSynthesis.cancel()
  }, [])

  function stopSpeechOutput() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel()
    }
    setSpeaking(false)
  }

  function stopListening(submitRecognizedSpeech: boolean) {
    const recognition = recognitionRef.current
    if (!recognition) return

    submitRecognizedSpeechRef.current = submitRecognizedSpeech
    try {
      if (submitRecognizedSpeech) recognition.stop()
      else {
        recognition.abort()
        recognitionRef.current = null
        setListening(false)
      }
    } catch {
      recognitionRef.current = null
      submitRecognizedSpeechRef.current = false
      setListening(false)
    }
  }

  function toggleVoiceReplies() {
    if (!voiceRepliesRef.current) {
      if (typeof window === 'undefined' || !('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
        setSpeechNotice('Voice playback is not available in this browser. You can still read Gini’s replies.')
        return
      }
      voiceRepliesRef.current = true
      setVoiceReplies(true)
      setSpeechNotice('Voice replies are on. Tap the microphone to ask Gini by voice.')
      return
    }

    voiceRepliesRef.current = false
    setVoiceReplies(false)
    stopSpeechOutput()
    setSpeechNotice('Voice replies are off.')
  }

  function speakReply(text: string, replyLanguage: Language) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') return

    const speakableText = text
      .replace(/```[\s\S]*?```/g, ' code block omitted ')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/[#*_`]/g, '')
      .trim()
    if (!speakableText) return

    const requestedLocale = getGiniSpeechLocale(replyLanguage, speakableText, navigator.language || 'en-US')
    const speech = new SpeechSynthesisUtterance(speakableText)
    speech.lang = requestedLocale
    const voices = window.speechSynthesis.getVoices()
    const voice = voices.find(item => item.lang.toLowerCase() === requestedLocale.toLowerCase())
      ?? voices.find(item => item.lang.toLowerCase().startsWith(requestedLocale.split('-')[0].toLowerCase()))
    if (voice) speech.voice = voice
    speech.onstart = () => setSpeaking(true)
    speech.onend = () => setSpeaking(false)
    speech.onerror = () => setSpeaking(false)

    window.speechSynthesis.cancel()
    setSpeaking(true)
    window.speechSynthesis.speak(speech)
  }

  function startListening() {
    if (streaming) return
    setSpeechNotice('')

    const speechWindow = window as SpeechRecognitionWindow
    const SpeechRecognitionApi = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition
    if (!SpeechRecognitionApi) {
      setSpeechNotice('Voice input is not available in this browser. Try a browser with speech recognition or type your question.')
      return
    }

    stopSpeechOutput()
    recognizedTranscriptRef.current = ''
    submitRecognizedSpeechRef.current = true
    const recognition = new SpeechRecognitionApi()
    recognition.lang = getGiniSpeechLocale(language, '', navigator.language || 'en-US')
    recognition.continuous = false
    recognition.interimResults = true
    recognition.onresult = event => {
      let finalTranscript = ''
      let interimTranscript = ''
      for (let index = 0; index < event.results.length; index += 1) {
        const result = event.results[index]
        const transcript = result?.[0]?.transcript.trim()
        if (!transcript) continue
        if (result.isFinal) finalTranscript += `${transcript} `
        else interimTranscript += `${transcript} `
      }
      recognizedTranscriptRef.current = finalTranscript.trim()
      setInput([finalTranscript.trim(), interimTranscript.trim()].filter(Boolean).join(' '))
    }
    recognition.onerror = event => {
      submitRecognizedSpeechRef.current = false
      const message = event.error === 'not-allowed' || event.error === 'service-not-allowed'
        ? 'Microphone access was blocked. Allow microphone access in your browser settings, then try again.'
        : event.error === 'no-speech'
          ? 'No speech was detected. Tap the microphone and try again.'
          : 'Voice input stopped. Check your microphone and try again.'
      setSpeechNotice(message)
    }
    recognition.onend = () => {
      if (recognitionRef.current !== recognition) return
      recognitionRef.current = null
      setListening(false)
      const transcript = recognizedTranscriptRef.current.trim()
      const shouldSubmit = submitRecognizedSpeechRef.current
      submitRecognizedSpeechRef.current = false
      if (transcript) setInput(transcript)
      if (shouldSubmit && transcript) void sendMessage(transcript)
      else if (shouldSubmit) setSpeechNotice('No speech was detected. Tap the microphone and try again.')
    }

    recognitionRef.current = recognition
    try {
      recognition.start()
      setListening(true)
      setSpeechNotice('Listening. Speak your question; Gini will send it when you finish.')
    } catch {
      recognitionRef.current = null
      submitRecognizedSpeechRef.current = false
      setListening(false)
      setSpeechNotice('Could not start voice input. Check your microphone permission and try again.')
    }
  }

  async function sendMessage(value: string) {
    const text = value.trim()
    if (!text || streaming || text.length > 1500) return

    stopListening(false)
    stopSpeechOutput()
    setSpeechNotice('')
    const replyLanguage = language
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
    let streamedAssistantText = ''
    let responseCompleted = false
    let timedOut = false
    const timeoutId = window.setTimeout(() => {
      timedOut = true
      controller.abort()
    }, 75_000)

    try {
      const response = await fetch('/api/trader/gini', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({ messages: history, activeSection, language: replyLanguage }),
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
          streamedAssistantText += decoded
          setMessages(current => current.map(message =>
            message.id === assistantId ? { ...message, content: message.content + decoded } : message,
          ))
        }
      }

      const remaining = decoder.decode()
      if (remaining) {
        streamedAssistantText += remaining
        setMessages(current => current.map(message =>
          message.id === assistantId ? { ...message, content: message.content + remaining } : message,
        ))
      }
      responseCompleted = Boolean(streamedAssistantText.trim())
      if (!responseCompleted) {
        setMessages(current => current.map(message =>
          message.id === assistantId
            ? { ...message, content: 'Gini could not generate a reply just now. Please try again.' }
            : message,
        ))
      }
    } catch (error) {
      const stopped = error instanceof Error && error.name === 'AbortError'
      const message = timedOut
        ? 'Gini took too long to respond. Please try again.'
        : stopped
          ? 'Response paused.'
          : error instanceof Error && error.message !== 'Failed to fetch'
            ? error.message
            : 'Gini could not finish that response. Please try again.'
      setMessages(current => current.map(item =>
        item.id === assistantId
          ? { ...item, content: item.content ? `${item.content}\n\n${message}` : message }
          : item,
      ))
    } finally {
      window.clearTimeout(timeoutId)
      setStreaming(false)
      abortRef.current = null
      if (responseCompleted && voiceRepliesRef.current) {
        speakReply(streamedAssistantText, replyLanguage)
      }
    }
  }

  function closeAssistant() {
    abortRef.current?.abort()
    stopListening(false)
    stopSpeechOutput()
    setOpen(false)
  }

  function clearConversation() {
    abortRef.current?.abort()
    stopListening(false)
    stopSpeechOutput()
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
          aria-label="Gini AI copilot and read-only market guide"
          aria-modal="false"
          className="gini-panel-enter flex h-[min(42rem,calc(100dvh-6rem))] w-[min(28rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-3xl border border-primary/25 bg-card shadow-2xl shadow-primary/10 ring-1 ring-border/70"
          role="dialog"
        >
          <header className="relative flex h-32 shrink-0 items-end overflow-hidden border-b border-border/70 px-4 pb-4 pt-3">
            <div aria-label="A cinematic 3D blue genie in a futuristic observatory" className="gini-artwork absolute inset-0" role="img" />
            <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-r from-background/95 via-background/70 to-background/10" />
            <div className="relative z-10 flex w-full items-end gap-3">
              <div className="flex min-w-0 flex-1 items-end gap-3">
                <div className="relative flex size-11 shrink-0 items-center justify-center rounded-xl border border-primary/35 bg-background/70 text-primary shadow-lg shadow-primary/15 backdrop-blur-md">
                  <Sparkles aria-hidden="true" />
                  <Sparkles aria-hidden="true" className="gini-magic-spark absolute -right-2 -top-2 size-4" />
                  <span className="gini-online-indicator absolute -right-1 -top-1 size-3 rounded-full border-2 border-background bg-primary" />
                </div>
                <div className="min-w-0 pb-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-xl font-semibold leading-none tracking-tight text-foreground">Gini</h2>
                    <span className="rounded-lg border border-primary/25 bg-background/75 px-2 py-1 text-sm font-medium text-primary">AI copilot</span>
                  </div>
                  <p className="mt-1 truncate text-sm text-muted-foreground">Ask anything · {activeSection}</p>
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
              Voice &amp; reply language
            </span>
            <label className="sr-only" htmlFor="gini-language">Choose Gini voice and reply language</label>
            <select
              className="rounded-lg border border-border/80 bg-background px-3 py-2 text-sm text-foreground outline-none hover:border-primary/40 focus-visible:ring-2 focus-visible:ring-primary/50"
              id="gini-language"
              onChange={event => setLanguage(event.target.value as Language)}
              value={language}
            >
              <option value="auto">Auto detect</option>
              {GINI_LANGUAGE_OPTIONS.map(option => (
                <option key={option.code} value={option.code}>{option.label}</option>
              ))}
            </select>
          </div>
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border/70 px-4 py-2">
            <Button
              aria-pressed={voiceReplies}
              onClick={toggleVoiceReplies}
              size="sm"
              title={voiceReplies ? 'Turn off Gini voice replies' : 'Turn on Gini voice replies'}
              type="button"
              variant={voiceReplies ? 'secondary' : 'outline'}
            >
              {voiceReplies
                ? <Volume2 aria-hidden="true" data-icon="inline-start" />
                : <VolumeX aria-hidden="true" data-icon="inline-start" />}
              Voice replies {voiceReplies ? 'on' : 'off'}
            </Button>
            <span className="text-sm text-muted-foreground">Voice input support varies by browser and language</span>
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
                            <Bubble className="gini-answer-bubble" variant="secondary">
                              <BubbleContent>
                                <p dir="auto" className="whitespace-pre-wrap text-sm leading-relaxed">{GREETING[language]}</p>
                                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Ask about anything—from learning, writing, math, or coding to public markets and this dashboard. I’ll do my best, and I’ll say when live facts can’t be verified. I can’t place trades or move funds.</p>
                              </BubbleContent>
                            </Bubble>
                          </MessageContent>
                        </Message>
                      </MessageScrollerItem>
                      <MessageScrollerItem messageId="gini-suggestions">
                        <div className="grid grid-cols-2 gap-2 pl-10">
                          <p className="col-span-2 text-sm font-semibold text-muted-foreground">Start with a quick question</p>
                          {QUICK_PROMPTS.map(item => (
                            <Button
                              className="h-auto min-h-12 w-full justify-start whitespace-normal rounded-xl border-border bg-card px-2.5 py-2 text-left text-sm leading-relaxed text-foreground hover:border-primary/40 hover:bg-primary/5"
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
                            <Bubble
                              align={message.role === 'user' ? 'end' : 'start'}
                              className={message.role === 'assistant' ? 'gini-answer-bubble' : 'gini-question-bubble'}
                              variant={message.role === 'user' ? 'default' : 'secondary'}
                            >
                              <BubbleContent>
                                <p dir="auto" className="whitespace-pre-wrap text-sm leading-relaxed">{message.content}</p>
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
            {(speechNotice || listening || speaking) && (
              <p aria-live="polite" className="mb-2 px-1 text-sm leading-relaxed text-muted-foreground" role="status">
                {speechNotice || (listening
                  ? 'Listening. Speak your question; Gini will send it when you finish.'
                  : 'Gini is speaking. Turn off voice replies to stop playback.')}
              </p>
            )}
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
                placeholder={language === 'hi' ? 'Gini से कुछ भी पूछें…' : language === 'hinglish' ? 'Gini, kuch bhi poochho…' : language === 'hi-en' ? 'Ask anything in Hindi or English…' : 'Ask Gini anything…'}
                ref={inputRef}
                rows={1}
                value={input}
              />
              <Button
                aria-label={listening ? 'Stop listening and send recognized question' : 'Ask Gini by voice'}
                aria-pressed={listening}
                className="size-11 shrink-0 rounded-xl"
                disabled={streaming}
                onClick={() => listening ? stopListening(true) : startListening()}
                title={listening ? 'Finish voice question' : 'Ask Gini by voice'}
                type="button"
                variant={listening ? 'secondary' : 'outline'}
              >
                {listening ? <MicOff aria-hidden="true" /> : <Mic aria-hidden="true" />}
              </Button>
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
          aria-label={open ? 'Close Gini AI copilot' : 'Open Gini AI copilot'}
          className="gini-launcher relative size-16 rounded-full border border-primary/50 bg-background p-0 text-primary-foreground shadow-xl shadow-primary/25"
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
