export const GINI_LANGUAGE_OPTIONS = [
  { code: 'en', label: 'English', locale: 'en-US', instruction: 'Answer in clear, natural English. Understand Hindi, Hinglish, and mixed Hindi-English input, but keep the reply in English.' },
  { code: 'hi', label: 'हिन्दी', locale: 'hi-IN', instruction: 'हिंदी को देवनागरी लिपि में उत्तर दें। रोमन लिपि में लिखी हिंदी (Hinglish) और Hindi-English मिश्रित सवाल भी समझें, लेकिन जवाब देवनागरी हिंदी में रखें।' },
  { code: 'hinglish', label: 'Hinglish (Hindi + English)', locale: 'hi-IN', instruction: 'Reply in natural Hinglish, mixing Hindi and English as a fluent Indian speaker would. Write Hindi words in Latin/English script (Romanized Hindi), preserve familiar English product and market terms, and do not switch to Devanagari unless the user asks.' },
  { code: 'hi-en', label: 'हिन्दी + English (side by side)', locale: 'hi-IN', instruction: 'Write every answer as two clearly separated, complete versions: first a natural Hindi version in Devanagari under the heading "हिन्दी", then its accurate English equivalent under the heading "English". Preserve the same key details, numbers, market names, sources, and timestamps in both sections. Do not mix scripts or languages within either section, and never omit one of the two sections, even for a brief answer.' },
  { code: 'es', label: 'Español', locale: 'es-ES', instruction: 'Responde en español.' },
  { code: 'fr', label: 'Français', locale: 'fr-FR', instruction: 'Répondez en français.' },
  { code: 'de', label: 'Deutsch', locale: 'de-DE', instruction: 'Antworte auf Deutsch.' },
  { code: 'pt', label: 'Português', locale: 'pt-BR', instruction: 'Responda em português.' },
  { code: 'it', label: 'Italiano', locale: 'it-IT', instruction: 'Rispondi in italiano.' },
  { code: 'ja', label: '日本語', locale: 'ja-JP', instruction: '日本語で回答してください。' },
  { code: 'ko', label: '한국어', locale: 'ko-KR', instruction: '한국어로 답변해 주세요.' },
  { code: 'zh', label: '中文', locale: 'zh-CN', instruction: '请用中文回答。' },
  { code: 'ar', label: 'العربية', locale: 'ar-SA', instruction: 'أجب باللغة العربية.' },
  { code: 'bn', label: 'বাংলা', locale: 'bn-IN', instruction: 'বাংলায় উত্তর দিন।' },
  { code: 'id', label: 'Bahasa Indonesia', locale: 'id-ID', instruction: 'Jawab dalam bahasa Indonesia.' },
  { code: 'ru', label: 'Русский', locale: 'ru-RU', instruction: 'Отвечайте на русском языке.' },
  { code: 'tr', label: 'Türkçe', locale: 'tr-TR', instruction: 'Türkçe yanıt verin.' },
  { code: 'nl', label: 'Nederlands', locale: 'nl-NL', instruction: 'Antwoord in het Nederlands.' },
  { code: 'th', label: 'ไทย', locale: 'th-TH', instruction: 'ตอบเป็นภาษาไทย' },
  { code: 'vi', label: 'Tiếng Việt', locale: 'vi-VN', instruction: 'Hãy trả lời bằng tiếng Việt.' },
  { code: 'fil', label: 'Filipino', locale: 'fil-PH', instruction: 'Sumagot sa Filipino.' },
  { code: 'ur', label: 'اردو', locale: 'ur-PK', instruction: 'اردو میں جواب دیں۔' },
  { code: 'ta', label: 'தமிழ்', locale: 'ta-IN', instruction: 'தமிழில் பதிலளிக்கவும்.' },
  { code: 'te', label: 'తెలుగు', locale: 'te-IN', instruction: 'తెలుగులో సమాధానం ఇవ్వండి.' },
  { code: 'mr', label: 'मराठी', locale: 'mr-IN', instruction: 'मराठीत उत्तर द्या.' },
  { code: 'gu', label: 'ગુજરાતી', locale: 'gu-IN', instruction: 'ગુજરાતીમાં જવાબ આપો.' },
  { code: 'pa', label: 'ਪੰਜਾਬੀ', locale: 'pa-IN', instruction: 'ਪੰਜਾਬੀ ਵਿੱਚ ਜਵਾਬ ਦਿਓ।' },
  { code: 'uk', label: 'Українська', locale: 'uk-UA', instruction: 'Відповідайте українською мовою.' },
  { code: 'pl', label: 'Polski', locale: 'pl-PL', instruction: 'Odpowiadaj po polsku.' },
  { code: 'sv', label: 'Svenska', locale: 'sv-SE', instruction: 'Svara på svenska.' },
  { code: 'da', label: 'Dansk', locale: 'da-DK', instruction: 'Svar på dansk.' },
  { code: 'no', label: 'Norsk', locale: 'nb-NO', instruction: 'Svar på norsk.' },
  { code: 'el', label: 'Ελληνικά', locale: 'el-GR', instruction: 'Απαντήστε στα ελληνικά.' },
  { code: 'he', label: 'עברית', locale: 'he-IL', instruction: 'ענה בעברית.' },
  { code: 'ms', label: 'Bahasa Melayu', locale: 'ms-MY', instruction: 'Jawab dalam bahasa Melayu.' },
  { code: 'sw', label: 'Kiswahili', locale: 'sw-KE', instruction: 'Jibu kwa Kiswahili.' },
  { code: 'cs', label: 'Čeština', locale: 'cs-CZ', instruction: 'Odpovídejte česky.' },
  { code: 'fi', label: 'Suomi', locale: 'fi-FI', instruction: 'Vastaa suomeksi.' },
  { code: 'ro', label: 'Română', locale: 'ro-RO', instruction: 'Răspunde în română.' },
  { code: 'hu', label: 'Magyar', locale: 'hu-HU', instruction: 'Válaszolj magyarul.' },
] as const

export type GiniLanguage = 'auto' | (typeof GINI_LANGUAGE_OPTIONS)[number]['code']

export function isGiniLanguage(value: unknown): value is GiniLanguage {
  return value === 'auto' || GINI_LANGUAGE_OPTIONS.some(option => option.code === value)
}

export function getGiniLanguageInstruction(language: GiniLanguage): string {
  if (language === 'auto') {
    return 'Detect the language and writing style in the latest user message, then reply in that same language and style. Support English, Hindi in Devanagari, Romanized Hindi (Hinglish), and code-switching between Hindi and English. For Romanized Hindi or mixed Hinglish, reply in natural Romanized Hinglish; for Devanagari Hindi, reply in Devanagari Hindi; for English, reply in English. Also support every other language offered in the language selector and preserve its script. Follow a clear language request from the user even if earlier messages used another language. Do not default to English or translate unnecessarily.'
  }

  return GINI_LANGUAGE_OPTIONS.find(option => option.code === language)?.instruction
    ?? GINI_LANGUAGE_OPTIONS[0].instruction
}

export function getGiniSpeechLocale(language: GiniLanguage, text: string, browserLocale: string): string {
  if (language !== 'auto') {
    return GINI_LANGUAGE_OPTIONS.find(option => option.code === language)?.locale
      ?? GINI_LANGUAGE_OPTIONS[0].locale
  }

  const browserLanguage = browserLocale.split('-')[0]?.toLowerCase()
  if (/[\u0900-\u097F]/.test(text)) return browserLanguage === 'mr' ? 'mr-IN' : 'hi-IN'
  if (/[\u0A00-\u0A7F]/.test(text)) return 'pa-IN'
  if (/[\u0A80-\u0AFF]/.test(text)) return 'gu-IN'
  if (/[\u0B80-\u0BFF]/.test(text)) return 'ta-IN'
  if (/[\u0C00-\u0C7F]/.test(text)) return 'te-IN'
  if (/[\u0980-\u09FF]/.test(text)) return 'bn-IN'
  if (/[\u0590-\u05FF]/.test(text)) return 'he-IL'
  if (/[\u0600-\u06FF]/.test(text)) return browserLanguage === 'ur' ? 'ur-PK' : 'ar-SA'

  const detectedLocale = [
    { expression: /[\u0370-\u03FF]/, locale: 'el-GR' },
    { expression: /[\uAC00-\uD7AF]/, locale: 'ko-KR' },
    { expression: /[\u3040-\u30FF]/, locale: 'ja-JP' },
    { expression: /[\u4E00-\u9FFF]/, locale: 'zh-CN' },
  ].find(languageRule => languageRule.expression.test(text))?.locale
  if (detectedLocale) return detectedLocale
  if (/[\u0400-\u04FF]/.test(text)) return browserLanguage === 'uk' ? 'uk-UA' : 'ru-RU'

  const romanizedHindiWords = text.toLowerCase().match(/\b(?:hai|hain|kya|kaise|kyun|mujhe|aap|mera|meri|mein|nahi|karna|karo|batao|chahiye|samjhao|ka|ki|ke|ho|hoga|hogi|wala|wali)\b/g) ?? []
  if (romanizedHindiWords.length >= 2) return 'hi-IN'

  const normalizedBrowserLanguage = browserLanguage === 'nb' ? 'no' : browserLanguage
  return GINI_LANGUAGE_OPTIONS.find(option => option.code === normalizedBrowserLanguage)?.locale
    ?? GINI_LANGUAGE_OPTIONS[0].locale
}
