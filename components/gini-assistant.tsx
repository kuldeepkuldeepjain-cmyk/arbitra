'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Check,
  Copy,
  Languages,
  LoaderCircle,
  Pencil,
  Mic,
  MicOff,
  RefreshCw,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { Streamdown } from 'streamdown'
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
type ChatMessage = { id: string; role: 'user' | 'assistant'; content: string; failed?: boolean; error?: string }
type GiniStreamEvent =
  | { type: 'text'; text: string }
  | { type: 'status'; status: string }
  | { type: 'error'; message: string }
  | { type: 'done' }
const MAX_MESSAGE_LENGTH = 4000
const LENGTH_WARNING_THRESHOLD = 3600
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
  { label: 'Explain a topic', prompt: 'Explain a useful topic I can learn today, then show how you would answer a follow-up in more depth.' },
  { label: 'Help me write', prompt: 'Help me write a clear, professional message. First ask what it is for, then draft it.' },
  { label: 'Solve a problem', prompt: 'Walk me through how you solve an everyday problem step by step, using a concrete example.' },
  { label: 'Teach me code', prompt: 'Teach me one practical coding concept with a short example and a common mistake to avoid.' },
  { label: 'Read the markets', prompt: 'Use your read-only market tools to summarize current conditions for Bitcoin, Ether, Gold, and NIFTY 50. Include source and timestamps, and do not give a trade instruction.' },
  { label: 'Explain this section', prompt: 'Explain how to use the dashboard section I am viewing right now, step by step.' },
]

function getFollowUpSuggestions(reply: string) {
  if (/```|\b(code|coding|function|component|class|script|programming|typescript|javascript|python)\b/i.test(reply)) {
    return [
      { label: 'Walk me through the code', prompt: 'Walk me through the code in your answer step by step.' },
      { label: 'Show another example', prompt: 'Show me another practical example of this.' },
      { label: 'Common mistakes', prompt: 'What common mistakes should I watch out for?' },
    ]
  }

  if (/\b(market|price|nifty|bitcoin|crypto|trend|volatility|indicator|gold|silver|asset)\b/i.test(reply)) {
    return [
      { label: 'Explain the indicators', prompt: 'Explain the market indicators you mentioned in simpler terms.' },
      { label: 'Summarize key risks', prompt: 'Summarize the key risks and uncertainties in that market overview.' },
      { label: 'What could change?', prompt: 'What new information could change this market picture?' },
    ]
  }

  return [
    { label: 'Explain more simply', prompt: 'Can you explain that in simpler terms?' },
    { label: 'Show an example', prompt: 'Can you give me a concrete example?' },
    { label: 'What next?', prompt: 'What are some useful next steps?' },
  ]
}

const GREETING: Record<Language, string> = {
  auto: 'Hi, I’m AlgoBot Gini. How may I assist you today?',
  en: 'Hi, I’m AlgoBot Gini. How may I assist you today?',
  hi: 'नमस्ते, मैं Gini हूँ। कुछ भी पूछें—पढ़ाई, लेखन, कोडिंग, रोज़मर्रा के सवाल, बाज़ार, या यह डैशबोर्ड।',
  hinglish: 'Hi, main Gini hoon. Kuch bhi poochho—learning, writing, coding, daily questions, markets, ya yeh dashboard.',
  'hi-en': 'हिन्दी\nनमस्ते, मैं Gini हूँ। कोई भी सवाल पूछें—मैं हिंदी और English दोनों में जवाब दूँगी।\n\nEnglish\nHi, I’m Gini. Ask me anything, and I’ll answer in both Hindi and English.',
  es: 'Hola, soy Gini. Pregúntame lo que quieras: aprendizaje, escritura, código, preguntas cotidianas, mercados o este panel.',
  fr: 'Bonjour, je suis Gini. Posez-moi n’importe quelle question : apprentissage, rédaction, code, vie quotidienne, marchés ou ce tableau de bord.',
  de: 'Hallo, ich bin Gini. Fragen Sie mich alles: Lernen, Schreiben, Code, Alltagsfragen, Märkte oder dieses Dashboard.',
  pt: 'Olá, sou Gini. Pergunte o que quiser: aprendizado, escrita, código, perguntas do dia a dia, mercados ou este painel.',
  it: 'Ciao, sono Gini. Chiedimi qualsiasi cosa: studio, scrittura, codice, domande quotidiane, mercati o questa dashboard.',
  ja: 'こんにちは、Giniです。学習、文章、コード、日常の質問、市場、このダッシュボードなど、何でも聞いてください。',
  ko: '안녕하세요, Gini입니다. 학습, 글쓰기, 코딩, 일상 질문, 시장, 이 대시보드 등 무엇이든 물어보세요.',
  zh: '你好，我是 Gini。学习、写作、编程、日常问题、市场或这个仪表板，什么都可以问。',
  ar: 'مرحبًا، أنا Gini. اسألني أي شيء: التعلم أو الكتابة أو البرمجة أو الأسئلة اليومية أو الأسواق أو لوحة التحكم.',
  bn: 'নমস্কার, আমি Gini। শেখা, লেখা, কোডিং, দৈনন্দিন প্রশ্ন, বাজার বা এই ড্যাশবোর্ড—যেকোনো কিছু জিজ্ঞাসা করুন।',
  id: 'Halo, saya Gini. Tanyakan apa saja: belajar, menulis, kode, pertanyaan sehari-hari, pasar, atau dasbor ini.',
  ru: 'Привет, я Gini. Спросите что угодно: учёба, тексты, код, бытовые вопросы, рынки или эта панель.',
  tr: 'Merhaba, ben Gini. Öğrenme, yazma, kod, günlük sorular, piyasalar veya bu panel hakkında her şeyi sorabilirsiniz.',
  nl: 'Hallo, ik ben Gini. Vraag me alles: leren, schrijven, code, alledaagse vragen, markten of dit dashboard.',
  th: 'สวัสดี ฉันคือ Gini ถามฉันได้ทุกเรื่อง ทั้งการเรียนรู้ การเขียน โค้ด คำถามทั่วไป ตลาด หรือแดชบอร์ดนี้',
  vi: 'Xin chào, tôi là Gini. Hãy hỏi tôi bất cứ điều gì: học tập, viết, lập trình, câu hỏi hằng ngày, thị trường hoặc bảng điều khiển này.',
  fil: 'Kumusta, ako si Gini. Magtanong ng kahit ano: pag-aaral, pagsulat, code, araw-araw na tanong, merkado, o dashboard na ito.',
  ur: 'السلام علیکم، میں Gini ہوں۔ سیکھنے، لکھنے، کوڈنگ، روزمرہ سوالات، مارکیٹ یا اس ڈیش بورڈ کے بارے میں کچھ بھی پوچھیں۔',
  ta: 'வணக்கம், நான் Gini. கற்றல், எழுத்து, குறியீடு, அன்றாட கேள்விகள், சந்தை அல்லது இந்த டாஷ்போர்டு—எதையும் கேளுங்கள்.',
  te: 'నమస్కారం, నేను Gini. నేర్చుకోవడం, రాయడం, కోడింగ్, రోజువారీ ప్రశ్నలు, మార్కెట్లు లేదా ఈ డ్యాష్‌బోర్డ్—ఏదైనా అడగండి.',
  mr: 'नमस्कार, मी Gini. शिकणे, लेखन, कोडिंग, रोजचे प्रश्न, बाजार किंवा हा डॅशबोर्ड—काहीही विचारा.',
  gu: 'નમસ્તે, હું Gini છું. શીખવું, લખાણ, કોડિંગ, રોજિંદા પ્રશ્નો, બજાર અથવા આ ડેશબોર્ડ—કંઈ પણ પૂછો.',
  pa: 'ਸਤ ਸ੍ਰੀ ਅਕਾਲ, ਮੈਂ Gini ਹਾਂ। ਸਿੱਖਣ, ਲਿਖਣ, ਕੋਡਿੰਗ, ਰੋਜ਼ਾਨਾ ਸਵਾਲ, ਮਾਰਕੀਟ ਜਾਂ ਇਸ ਡੈਸ਼ਬੋਰਡ ਬਾਰੇ ਕੁਝ ਵੀ ਪੁੱਛੋ।',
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
  const [undoEdit, setUndoEdit] = useState<{ messageId: string; messages: ChatMessage[] } | null>(null)
  const [input, setInput] = useState('')
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null)
  const [language, setLanguage] = useState<Language>('auto')
  const [streaming, setStreaming] = useState(false)
  const [activity, setActivity] = useState('')
  const [listening, setListening] = useState(false)
  const [voiceReplies, setVoiceReplies] = useState(false)
  const [speaking, setSpeaking] = useState(false)
  const [speechNotice, setSpeechNotice] = useState('')
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const abortRef = useRef<AbortController | null>(null)
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null)
  const recognizedTranscriptRef = useRef('')
  const submitRecognizedSpeechRef = useRef(false)
  const voiceRepliesRef = useRef(false)
  const speechRequestRef = useRef<AbortController | null>(null)
  const speechAudioRef = useRef<HTMLAudioElement | null>(null)
  const speechObjectUrlRef = useRef<string | null>(null)
  const copyResetRef = useRef<number | null>(null)
  const stopSpeechOutput = useCallback(() => {
    speechRequestRef.current?.abort()
    speechRequestRef.current = null
    if (speechAudioRef.current) {
      speechAudioRef.current.onended = null
      speechAudioRef.current.onerror = null
      speechAudioRef.current.pause()
      speechAudioRef.current = null
    }
    if (speechObjectUrlRef.current) URL.revokeObjectURL(speechObjectUrlRef.current)
    speechObjectUrlRef.current = null
    if ('speechSynthesis' in window) window.speechSynthesis.cancel()
    setSpeaking(false)
  }, [])

  useEffect(() => {
    if (open) inputRef.current?.focus()
  }, [open])

  useEffect(() => {
    const textarea = inputRef.current
    if (!textarea) return
    textarea.style.height = 'auto'
    textarea.style.height = `${Math.min(textarea.scrollHeight, 160)}px`
  }, [input])

  useEffect(() => () => {
    if (copyResetRef.current) window.clearTimeout(copyResetRef.current)
  }, [])

  useEffect(() => {
    if (!open) return
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      abortRef.current?.abort()
      submitRecognizedSpeechRef.current = false
      recognitionRef.current?.abort()
      recognitionRef.current = null
      setListening(false)
      stopSpeechOutput()
      setOpen(false)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [open, stopSpeechOutput])

  useEffect(() => () => {
    submitRecognizedSpeechRef.current = false
    recognitionRef.current?.abort()
    recognitionRef.current = null
    speechRequestRef.current?.abort()
    if (speechAudioRef.current) {
      speechAudioRef.current.onended = null
      speechAudioRef.current.onerror = null
      speechAudioRef.current.pause()
    }
    if (speechObjectUrlRef.current) URL.revokeObjectURL(speechObjectUrlRef.current)
    if ('speechSynthesis' in window) window.speechSynthesis.cancel()
  }, [])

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
      voiceRepliesRef.current = true
      setVoiceReplies(true)
      setSpeechNotice('Voice replies are on. Gini is greeting you in a natural male voice.')
      if (messages.length === 0) void speakReply(GREETING[language], language)
      return
    }

    voiceRepliesRef.current = false
    setVoiceReplies(false)
    stopSpeechOutput()
    setSpeechNotice('Voice replies are off.')
  }

  function speakWithBrowserVoice(text: string, replyLanguage: Language) {
    if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') return false

    const requestedLocale = getGiniSpeechLocale(replyLanguage, text, navigator.language || 'en-US')
    const voices = window.speechSynthesis.getVoices()
    const matchingVoices = voices.filter(voice =>
      voice.lang.toLowerCase().startsWith(requestedLocale.split('-')[0].toLowerCase()),
    )
    const maleVoice = matchingVoices.find(voice =>
      /\b(male|david|daniel|guy|alex|fred|ralph|tom|james|mark)\b/i.test(voice.name),
    )
    const speech = new SpeechSynthesisUtterance(text)
    speech.lang = requestedLocale
    speech.rate = 0.96
    speech.pitch = 0.96
    speech.volume = 1
    speech.voice = maleVoice
      ?? matchingVoices.find(voice => voice.lang.toLowerCase() === requestedLocale.toLowerCase())
      ?? matchingVoices[0]
      ?? null
    speech.onstart = () => setSpeaking(true)
    speech.onend = () => setSpeaking(false)
    speech.onerror = () => setSpeaking(false)
    window.speechSynthesis.cancel()
    window.speechSynthesis.speak(speech)
    return true
  }

  async function speakReply(text: string, replyLanguage: Language) {
    const speakableText = text
      .replace(/```[\s\S]*?```/g, ' code block omitted ')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/[#*_`]/g, '')
      .trim()
    if (!speakableText) return

    stopSpeechOutput()
    const controller = new AbortController()
    speechRequestRef.current = controller
    setSpeechNotice('Preparing Gini’s natural male voice…')
    setSpeaking(true)

    try {
      const response = await fetch('/api/trader/gini', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({ mode: 'speech', text: speakableText, language: replyLanguage }),
      })
      if (!response.ok) throw new Error('Speech generation failed')

      const audioBlob = await response.blob()
      if (controller.signal.aborted) return
      const audioUrl = URL.createObjectURL(audioBlob)
      speechObjectUrlRef.current = audioUrl
      const audio = new Audio(audioUrl)
      speechAudioRef.current = audio
      const releaseAudio = () => {
        if (speechObjectUrlRef.current === audioUrl) {
          URL.revokeObjectURL(audioUrl)
          speechObjectUrlRef.current = null
        }
        if (speechAudioRef.current === audio) speechAudioRef.current = null
      }
      audio.onended = () => {
        setSpeaking(false)
        setSpeechNotice('')
        releaseAudio()
      }
      audio.onerror = () => {
        setSpeaking(false)
        setSpeechNotice('Gini’s voice could not finish playing. Please try again.')
        releaseAudio()
      }
      await audio.play()
      if (controller.signal.aborted) return
      setSpeechNotice('')
    } catch {
      if (controller.signal.aborted) return
      speechAudioRef.current?.pause()
      speechAudioRef.current = null
      if (speechObjectUrlRef.current) URL.revokeObjectURL(speechObjectUrlRef.current)
      speechObjectUrlRef.current = null
      if (speakWithBrowserVoice(speakableText, replyLanguage)) {
        setSpeechNotice('High-quality voice is unavailable right now; using the best matching voice on your device.')
      } else {
        setSpeaking(false)
        setSpeechNotice('Voice playback is unavailable in this browser. You can still read Gini’s reply.')
      }
    } finally {
      if (speechRequestRef.current === controller) speechRequestRef.current = null
    }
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

  async function streamAssistantReply(history: ChatMessage[], assistantId: string, replyLanguage: Language) {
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
        let errorMessage = 'Gini could not answer just now.'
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
      let buffered = ''
      let serverError: string | null = null

      const appendText = (text: string) => {
        if (!text) return
        streamedAssistantText += text
        setActivity('')
        setMessages(current => current.map(message =>
          message.id === assistantId ? { ...message, content: message.content + text } : message,
        ))
      }
      const handleLine = (line: string) => {
        const trimmed = line.trim()
        if (!trimmed) return
        let event: GiniStreamEvent
        try {
          event = JSON.parse(trimmed) as GiniStreamEvent
        } catch {
          appendText(line)
          return
        }
        if (event.type === 'text') appendText(event.text)
        else if (event.type === 'status') setActivity(event.status)
        else if (event.type === 'error') serverError = event.message
      }

      while (true) {
        const { done, value: chunk } = await reader.read()
        if (done) break
        buffered += decoder.decode(chunk, { stream: true })
        const lines = buffered.split('\n')
        buffered = lines.pop() ?? ''
        for (const line of lines) handleLine(line)
      }
      buffered += decoder.decode()
      if (buffered) handleLine(buffered)

      if (serverError) throw new Error(serverError)
      responseCompleted = Boolean(streamedAssistantText.trim())
      if (!responseCompleted) {
        throw new Error('Gini could not generate a reply just now.')
      }
    } catch (error) {
      const stopped = error instanceof Error && error.name === 'AbortError'
      const errorText = timedOut
        ? 'Gini took too long to respond.'
        : stopped
          ? 'Response paused.'
          : error instanceof Error && error.message !== 'Failed to fetch'
            ? error.message
            : 'Gini could not finish that response.'
      setMessages(current => current.map(item =>
        item.id === assistantId
          ? { ...item, failed: !stopped, error: stopped ? undefined : errorText }
          : item,
      ))
    } finally {
      window.clearTimeout(timeoutId)
      setStreaming(false)
      setActivity('')
      abortRef.current = null
      if (responseCompleted && voiceRepliesRef.current) {
        speakReply(streamedAssistantText, replyLanguage)
      }
    }
  }

  async function sendMessage(value: string) {
    const text = value.trim()
    if (!text || streaming || text.length > MAX_MESSAGE_LENGTH) return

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
      ...messages.filter(message => message.content.trim()).slice(-11),
      userMessage,
    ]

    setUndoEdit(null)
    setMessages(current => [
      ...current.filter(message => message.content.trim()),
      userMessage,
      { id: assistantId, role: 'assistant', content: '' },
    ])
    setInput('')
    await streamAssistantReply(history, assistantId, replyLanguage)
  }

  function editMessage(message: ChatMessage) {
    if (streaming || message.role !== 'user') return
    stopListening(false)
    stopSpeechOutput()
    setSpeechNotice('')
    setEditingMessageId(message.id)
    setInput(message.content)
    inputRef.current?.focus()
  }

  async function resendEditedMessage() {
    const text = input.trim()
    if (!text || streaming || text.length > MAX_MESSAGE_LENGTH || !editingMessageId) return

    const index = messages.findIndex(message => message.id === editingMessageId)
    const originalMessage = messages[index]
    if (index < 0 || originalMessage?.role !== 'user') {
      setEditingMessageId(null)
      return
    }

    stopListening(false)
    stopSpeechOutput()
    setSpeechNotice('')
    const replyLanguage = language
    const editedMessage = { ...originalMessage, content: text, failed: undefined, error: undefined }
    const assistantMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'assistant',
      content: '',
    }
    const history = [
      ...messages.slice(0, index).filter(message => message.content.trim()).slice(-11),
      editedMessage,
    ]

    setUndoEdit({ messageId: originalMessage.id, messages })
    setMessages(current => [
      ...current.slice(0, index),
      editedMessage,
      assistantMessage,
    ])
    setInput('')
    setEditingMessageId(null)
    await streamAssistantReply(history, assistantMessage.id, replyLanguage)
  }

  function undoEditedMessage() {
    if (!undoEdit || streaming) return

    stopListening(false)
    stopSpeechOutput()
    setSpeechNotice('')
    setActivity('')
    setMessages(undoEdit.messages)
    setInput('')
    setEditingMessageId(null)
    setUndoEdit(null)
  }

  async function regenerateResponse(assistantId: string) {
    if (streaming) return
    const index = messages.findIndex(message => message.id === assistantId)
    if (index <= 0) return
    const precedingUserMessage = messages[index - 1]
    if (precedingUserMessage?.role !== 'user') return

    stopListening(false)
    stopSpeechOutput()
    setSpeechNotice('')
    setUndoEdit(null)
    const replyLanguage = language
    const history = messages.slice(0, index).filter(message => message.content.trim()).slice(-12)

    setMessages(current => current.map(message =>
      message.id === assistantId ? { id: assistantId, role: 'assistant', content: '' } : message,
    ))
    await streamAssistantReply(history, assistantId, replyLanguage)
  }

  async function copyMessage(messageId: string, content: string) {
    if (!content.trim()) return
    try {
      await navigator.clipboard.writeText(content)
      setCopiedMessageId(messageId)
      if (copyResetRef.current) window.clearTimeout(copyResetRef.current)
      copyResetRef.current = window.setTimeout(() => setCopiedMessageId(null), 2000)
    } catch {
      setSpeechNotice('Could not copy. Select and copy the text manually.')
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
    setUndoEdit(null)
    setInput('')
    setEditingMessageId(null)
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
      if (editingMessageId) void resendEditedMessage()
      else void sendMessage(input)
    }
  }

  return (
    <div className="gini-assistant-root fixed bottom-4 right-4 z-[60] flex flex-col items-end gap-3" data-open={open ? 'true' : 'false'}>
      {open && (
        <section
          aria-label="Gini general AI assistant"
          aria-modal="false"
          className="gini-panel-enter flex h-[min(42rem,calc(100dvh-6rem))] w-[min(28rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-3xl border border-primary/25 bg-card shadow-2xl shadow-primary/10 ring-1 ring-border/70"
          role="dialog"
        >
          <header className="relative flex h-32 shrink-0 items-end overflow-hidden border-b border-border/70 px-4 pb-4 pt-3">
            <div aria-label="A cinematic 3D blue genie in a futuristic observatory" className="gini-artwork absolute inset-0" role="img" />
            <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-r from-background/95 via-background/70 to-background/10" />
            <div aria-hidden="true" className="gini-hologram-grid absolute inset-0" />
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
              title={voiceReplies ? 'Turn off Gini’s male voice replies' : 'Turn on Gini’s male voice replies'}
              type="button"
              variant={voiceReplies ? 'secondary' : 'outline'}
            >
              {voiceReplies
                ? <Volume2 aria-hidden="true" data-icon="inline-start" />
                : <VolumeX aria-hidden="true" data-icon="inline-start" />}
              Male voice {voiceReplies ? 'on' : 'off'}
            </Button>
            <span className="gini-voice-support text-sm text-muted-foreground">Voice input support varies by browser and language</span>
          </div>

          <MessageScrollerProvider autoScroll>
            <MessageScroller className="min-h-0 flex-1">
              <MessageScrollerViewport aria-label="Conversation with Gini" role="log">
                <MessageScrollerContent className="gap-3 px-3 py-3 sm:gap-4 sm:px-4 sm:py-4">
                  {messages.length === 0 ? (
                    <>
                      <MessageScrollerItem className="gini-message-arrive" messageId="gini-welcome">
                        <Message align="start">
                          <MessageAvatar className="size-8 border border-primary/20 bg-primary/10 text-primary">
                            <Sparkles aria-hidden="true" />
                          </MessageAvatar>
                          <MessageContent>
                            <Bubble className="gini-answer-bubble" variant="secondary">
                              <BubbleContent>
                                <p dir="auto" className="whitespace-pre-wrap text-sm leading-relaxed">{GREETING[language]}</p>
                                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Ask about anything—from learning, writing, math, or coding to public markets and this dashboard. I’ll do my best, and I’ll say when live facts can’t be verified. I can’t place trades or move funds.</p>
                                <div className="mt-3 flex">
                                  <Button
                                    aria-label="Hear Gini’s welcome message in a male voice"
                                    onClick={() => void speakReply(GREETING[language], language)}
                                    size="sm"
                                    type="button"
                                    variant="outline"
                                  >
                                    <Volume2 aria-hidden="true" data-icon="inline-start" />
                                    Hear welcome
                                  </Button>
                                </div>
                              </BubbleContent>
                            </Bubble>
                          </MessageContent>
                        </Message>
                      </MessageScrollerItem>
                      <MessageScrollerItem className="gini-message-arrive gini-message-delay" messageId="gini-suggestions">
                        <div className="pl-8 sm:pl-10">
                          <p className="mb-2 text-sm font-semibold text-muted-foreground">Start with a quick question</p>
                          <div aria-label="Quick prompts" className="flex gap-2 overflow-x-auto pb-1 sm:grid sm:grid-cols-2 sm:overflow-visible sm:pb-0" role="group">
                            {QUICK_PROMPTS.map(item => (
                              <Button
                                className="h-11 w-max shrink-0 justify-start whitespace-nowrap rounded-xl border-border bg-card px-3 text-left text-sm leading-relaxed text-foreground hover:border-primary/40 hover:bg-primary/5 sm:h-auto sm:min-h-12 sm:w-full sm:shrink sm:whitespace-normal"
                                key={item.label}
                                onClick={() => void sendMessage(item.prompt)}
                                type="button"
                                variant="outline"
                              >
                                {item.label}
                              </Button>
                            ))}
                          </div>
                        </div>
                      </MessageScrollerItem>
                    </>
                  ) : (
                    messages.map((message, index) => {
                      const isAssistant = message.role === 'assistant'
                      const isLastMessage = index === messages.length - 1
                      const canRegenerate = isAssistant && !streaming && index > 0 && messages[index - 1]?.role === 'user'
                      return (
                        <MessageScrollerItem
                          className="gini-message-arrive"
                          key={message.id}
                          messageId={message.id}
                          scrollAnchor={message.role === 'user'}
                        >
                          <Message align={message.role === 'user' ? 'end' : 'start'}>
                            <MessageAvatar className={isAssistant ? 'size-8 border border-primary/20 bg-primary/10 text-primary' : 'size-8 border border-border bg-muted text-muted-foreground'}>
                              {isAssistant
                                ? <Sparkles aria-hidden="true" />
                                : <span aria-hidden="true" className="text-sm font-semibold">Y</span>}
                            </MessageAvatar>
                            <MessageContent>
                              <Bubble
                                align={message.role === 'user' ? 'end' : 'start'}
                                className={isAssistant ? 'gini-answer-bubble' : 'gini-question-bubble'}
                                variant={message.role === 'user' ? 'default' : 'secondary'}
                              >
                                <BubbleContent>
                                  {message.content
                                    ? (isAssistant
                                      ? <Streamdown className="gini-markdown text-sm leading-relaxed [&_:is(p,li)]:my-0" parseIncompleteMarkdown>{message.content}</Streamdown>
                                      : <p dir="auto" className="whitespace-pre-wrap text-sm leading-relaxed">{message.content}</p>)
                                    : null}
                                  {message.error && (
                                    <div className={message.content ? 'mt-2 flex items-center gap-2' : 'flex items-center gap-2'}>
                                      <p className="text-sm leading-relaxed text-destructive">{message.error}</p>
                                      <Button
                                        className="h-7 shrink-0 gap-1 px-2 text-xs"
                                        onClick={() => void regenerateResponse(message.id)}
                                        size="sm"
                                        type="button"
                                        variant="outline"
                                      >
                                        <RefreshCw aria-hidden="true" className="size-3.5" />
                                        Retry
                                      </Button>
                                    </div>
                                  )}
                                </BubbleContent>
                              </Bubble>
                              {!isAssistant && !streaming && (
                                <div className="flex justify-end gap-1 pl-1">
                                  {undoEdit?.messageId === message.id && (
                                    <Button
                                      aria-label="Undo edit and restore previous conversation"
                                      className="h-7 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
                                      onClick={undoEditedMessage}
                                      size="sm"
                                      title="Undo edit"
                                      type="button"
                                      variant="ghost"
                                    >
                                      <RotateCcw aria-hidden="true" data-icon="inline-start" />
                                      Undo
                                    </Button>
                                  )}
                                  <Button
                                    aria-label="Edit your message"
                                    className="h-7 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
                                    onClick={() => editMessage(message)}
                                    size="sm"
                                    title="Edit and resend this message"
                                    type="button"
                                    variant="ghost"
                                  >
                                    <Pencil aria-hidden="true" data-icon="inline-start" />
                                    Edit
                                  </Button>
                                </div>
                              )}
                              {isAssistant && message.content && !message.error && (
                                <div className="flex items-center gap-0.5 pl-1">
                                  <Button
                                    aria-label={copiedMessageId === message.id ? 'Copied' : 'Copy reply'}
                                    className="size-7 text-muted-foreground hover:text-foreground"
                                    onClick={() => void copyMessage(message.id, message.content)}
                                    size="icon"
                                    title="Copy reply"
                                    type="button"
                                    variant="ghost"
                                  >
                                    {copiedMessageId === message.id
                                      ? <Check aria-hidden="true" className="size-3.5" />
                                      : <Copy aria-hidden="true" className="size-3.5" />}
                                  </Button>
                                  {voiceReplies && (
                                    <Button
                                      aria-label="Read this reply aloud"
                                      className="size-7 text-muted-foreground hover:text-foreground"
                                      onClick={() => speakReply(message.content, language)}
                                      size="icon"
                                      title="Read aloud"
                                      type="button"
                                      variant="ghost"
                                    >
                                      <Volume2 aria-hidden="true" className="size-3.5" />
                                    </Button>
                                  )}
                                  {canRegenerate && isLastMessage && (
                                    <Button
                                      aria-label="Regenerate this reply"
                                      className="size-7 text-muted-foreground hover:text-foreground"
                                      onClick={() => void regenerateResponse(message.id)}
                                      size="icon"
                                      title="Regenerate reply"
                                      type="button"
                                      variant="ghost"
                                    >
                                      <RefreshCw aria-hidden="true" className="size-3.5" />
                                    </Button>
                                  )}
                                </div>
                              )}
                              {isAssistant && isLastMessage && !streaming && message.content && !message.error && (
                                <div aria-label="Suggested follow-up questions" className="mt-1 flex flex-wrap gap-2 pl-1">
                                  {getFollowUpSuggestions(message.content).map(suggestion => (
                                    <Button
                                      className="h-auto min-h-8 rounded-full border-primary/20 bg-background/70 px-3 py-1 text-left text-xs leading-relaxed text-muted-foreground hover:border-primary/45 hover:bg-primary/5 hover:text-foreground"
                                      key={suggestion.label}
                                      onClick={() => void sendMessage(suggestion.prompt)}
                                      type="button"
                                      variant="outline"
                                    >
                                      {suggestion.label}
                                    </Button>
                                  ))}
                                </div>
                              )}
                            </MessageContent>
                          </Message>
                        </MessageScrollerItem>
                      )
                    })
                  )}

                  {streaming && messages.at(-1)?.role === 'assistant' && (!messages.at(-1)?.content || activity) && (
                    <MessageScrollerItem className="gini-message-arrive" messageId="gini-thinking">
                      <Message align="start">
                        <MessageAvatar className="size-8 border border-primary/20 bg-primary/10 text-primary">
                          <Sparkles aria-hidden="true" />
                        </MessageAvatar>
                        <MessageContent>
                          <Marker className="px-1" role="status">
                            <MarkerIcon><LoaderCircle className="animate-spin motion-reduce:animate-none" /></MarkerIcon>
                            <MarkerContent>{activity || 'Gini is thinking…'}</MarkerContent>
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
              <div className="mb-2 flex items-center justify-between gap-3">
                <p aria-live="polite" className="px-1 text-sm leading-relaxed text-muted-foreground" role="status">
                  {speechNotice || (listening
                    ? 'Listening. Speak your question; Gini will send it when you finish.'
                    : 'Gini is speaking in a natural male voice.')}
                </p>
                {(listening || speaking) && (
                  <span aria-hidden="true" className="gini-audio-wave">
                    <span /><span /><span /><span /><span />
                  </span>
                )}
                {speaking && (
                  <Button
                    className="shrink-0"
                    onClick={stopSpeechOutput}
                    size="sm"
                    type="button"
                    variant="ghost"
                  >
                    <Square aria-hidden="true" data-icon="inline-start" />
                    Stop voice
                  </Button>
                )}
              </div>
            )}
            {editingMessageId && (
              <div aria-live="polite" className="mb-2 flex items-center justify-between gap-3 rounded-lg border border-primary/20 bg-primary/5 px-3 py-2">
                <p className="text-sm font-medium text-foreground">Editing your message</p>
                <Button
                  className="h-7 gap-1 px-2 text-xs"
                  onClick={() => {
                    setEditingMessageId(null)
                    setInput('')
                  }}
                  size="sm"
                  type="button"
                  variant="ghost"
                >
                  <X aria-hidden="true" data-icon="inline-start" />
                  Cancel
                </Button>
              </div>
            )}
            <form
              className="flex items-end gap-2"
              onSubmit={event => {
                event.preventDefault()
                if (streaming) return
                if (editingMessageId) void resendEditedMessage()
                else void sendMessage(input)
              }}
            >
              <div className="relative flex min-w-0 flex-1 flex-col">
                <label className="sr-only" htmlFor="gini-message">Message Gini</label>
                <textarea
                  aria-label="Message Gini"
                  className="max-h-40 min-h-11 w-full resize-none rounded-xl border border-border bg-muted px-3 py-2.5 text-sm leading-relaxed text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-primary/50 focus:ring-2 focus:ring-primary/15"
                  disabled={streaming}
                  id="gini-message"
                  maxLength={MAX_MESSAGE_LENGTH}
                  onChange={event => setInput(event.target.value)}
                  onKeyDown={handleInputKeyDown}
                  placeholder={editingMessageId ? 'Edit your message…' : language === 'hi' ? 'Gini से कुछ भी पूछें…' : language === 'hinglish' ? 'Gini, kuch bhi poochho…' : language === 'hi-en' ? 'Ask anything in Hindi or English…' : 'Ask Gini anything…'}
                  ref={inputRef}
                  rows={1}
                  value={input}
                />
                {input.length >= LENGTH_WARNING_THRESHOLD && (
                  <span
                    aria-live="polite"
                    className={`pointer-events-none absolute bottom-1.5 right-2 text-sm ${input.length >= MAX_MESSAGE_LENGTH ? 'text-destructive' : 'text-muted-foreground'}`}
                  >
                    {input.length}/{MAX_MESSAGE_LENGTH}
                  </span>
                )}
              </div>
              <Button
                aria-label={listening ? 'Stop listening and send recognized question' : 'Ask Gini by voice'}
                aria-pressed={listening}
                className={`gini-voice-button size-11 shrink-0 rounded-xl ${listening ? 'gini-voice-active' : ''}`}
                disabled={streaming || Boolean(editingMessageId)}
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
                  className="size-11 shrink-0 rounded-xl"
                  onClick={() => abortRef.current?.abort()}
                  title="Stop response"
                  type="button"
                  variant="outline"
                >
                  <Square aria-hidden="true" className="size-4 fill-current" />
                </Button>
              ) : (
                <Button
                  aria-label={editingMessageId ? 'Resend edited message to Gini' : 'Send message to Gini'}
                  className="gini-send-button size-11 rounded-xl"
                  disabled={!input.trim()}
                  title={editingMessageId ? 'Resend edited message' : 'Send message'}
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

      <div className="gini-launcher-wrap relative">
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
