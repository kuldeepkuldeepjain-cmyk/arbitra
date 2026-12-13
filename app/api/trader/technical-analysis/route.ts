import { generateText, gateway } from 'ai'
import { NextResponse } from 'next/server'
import { headers } from 'next/headers'
import { auth } from '@/lib/auth'
import { getTechnicalAnalysisSnapshot } from '@/lib/technical-analysis'

export const dynamic = 'force-dynamic'

async function requireTrader() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const role = (session.user as unknown as { role?: string }).role
  if (role !== 'trader') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  return null
}

export async function GET() {
  try {
    const accessError = await requireTrader()
    if (accessError) return accessError

    const snapshot = await getTechnicalAnalysisSnapshot()
    return NextResponse.json(snapshot, {
      headers: { 'Cache-Control': 'private, no-store' },
    })
  } catch (error) {
    console.error('[technical-analysis] market data error:', error)
    return NextResponse.json({ error: 'Unable to load market data right now.' }, { status: 502 })
  }
}

export async function POST() {
  try {
    const accessError = await requireTrader()
    if (accessError) return accessError

    const snapshot = await getTechnicalAnalysisSnapshot()
    const { text } = await generateText({
      model: gateway('openai/gpt-5.6-luna'),
      system: [
        'You are a cautious technical market analyst. Explain indicators in clear, plain language for an individual trader.',
        'Analyze only the supplied Bitcoin, Ether, and Gold futures data. Do not invent prices, events, indicators, or certainty.',
        'Do not give personalized financial advice or tell the reader to buy or sell. Describe conditional scenarios and risks.',
        'Write exactly three short sections titled BITCOIN, ETHER, and GOLD. For each, cover trend, momentum, and nearby support/resistance in concise bullets.',
        'End with one sentence noting that technical indicators are uncertain and this is not financial advice. Do not use markdown bold or tables.',
      ].join(' '),
      prompt: `Market snapshot (all values are calculated from daily candles; source: ${snapshot.source}; window: ${snapshot.timeframe}; retrieved: ${snapshot.updatedAt}):\n${JSON.stringify(snapshot.assets)}`,
      temperature: 0.2,
      maxOutputTokens: 700,
      abortSignal: AbortSignal.timeout(45_000),
    })

    if (!text.trim()) {
      return NextResponse.json({ error: 'The analysis service returned an empty report.' }, { status: 502 })
    }

    return NextResponse.json({ analysis: text, snapshot, generatedAt: new Date().toISOString() }, {
      headers: { 'Cache-Control': 'private, no-store' },
    })
  } catch (error) {
    console.error('[technical-analysis] AI generation error:', error)
    return NextResponse.json({ error: 'Unable to generate technical analysis right now.' }, { status: 503 })
  }
}
