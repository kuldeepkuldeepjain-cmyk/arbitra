export const GINI_LANGUAGE_OPTIONS = [
  { code: 'en', label: 'English', locale: 'en-US', instruction: 'Answer in English.' },
  { code: 'hi', label: 'हिन्दी', locale: 'hi-IN', instruction: 'हिंदी में उत्तर दें।' },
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
] as const

export type GiniLanguage = 'auto' | (typeof GINI_LANGUAGE_OPTIONS)[number]['code']

export function isGiniLanguage(value: unknown): value is GiniLanguage {
  return value === 'auto' || GINI_LANGUAGE_OPTIONS.some(option => option.code === value)
}

export function getGiniLanguageInstruction(language: GiniLanguage): string {
  if (language === 'auto') {
    return 'Detect the language used in the latest user message and reply naturally in that same language. Support multilingual and mixed-language messages; do not switch to English unless the user does.'
  }

  return GINI_LANGUAGE_OPTIONS.find(option => option.code === language)?.instruction
    ?? GINI_LANGUAGE_OPTIONS[0].instruction
}

export function getGiniSpeechLocale(language: GiniLanguage, text: string, browserLocale: string): string {
  if (language !== 'auto') {
    return GINI_LANGUAGE_OPTIONS.find(option => option.code === language)?.locale
      ?? GINI_LANGUAGE_OPTIONS[0].locale
  }

  const detectedLocale = [
    { expression: /[\u0900-\u097F]/, locale: 'hi-IN' },
    { expression: /[\u0980-\u09FF]/, locale: 'bn-IN' },
    { expression: /[\u0600-\u06FF]/, locale: 'ar-SA' },
    { expression: /[\uAC00-\uD7AF]/, locale: 'ko-KR' },
    { expression: /[\u3040-\u30FF]/, locale: 'ja-JP' },
    { expression: /[\u4E00-\u9FFF]/, locale: 'zh-CN' },
    { expression: /[\u0400-\u04FF]/, locale: 'ru-RU' },
  ].find(languageRule => languageRule.expression.test(text))?.locale
  if (detectedLocale) return detectedLocale

  const browserLanguage = browserLocale.split('-')[0]?.toLowerCase()
  return GINI_LANGUAGE_OPTIONS.find(option => option.code === browserLanguage)?.locale
    ?? GINI_LANGUAGE_OPTIONS[0].locale
}
