import { and, desc, eq } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { headers } from 'next/headers'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { technicalSignalHistory } from '@/lib/db/schema'
import { getAnalysisAsset, isAnalysisTimeframe } from '@/lib/technical-analysis'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  try {
    const session = await auth.api.getSession({ headers: await headers() })
    if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if ((session.user as unknown as { role?: string }).role !== 'trader') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const { searchParams } = new URL(request.url)
    const symbol = searchParams.get('symbol')
    const timeframe = searchParams.get('timeframe')
    if ((symbol || timeframe) && (!symbol || !getAnalysisAsset(symbol) || !isAnalysisTimeframe(timeframe))) {
      return NextResponse.json({ error: 'Choose a supported symbol and timeframe.' }, { status: 400 })
    }

    const filters = [eq(technicalSignalHistory.userId, session.user.id)]
    if (symbol && timeframe) {
      filters.push(eq(technicalSignalHistory.symbol, symbol), eq(technicalSignalHistory.timeframe, timeframe))
    }

    const rows = await db
      .select()
      .from(technicalSignalHistory)
      .where(and(...filters))
      .orderBy(desc(technicalSignalHistory.createdAt))
      .limit(50)

    return NextResponse.json({
      signals: rows.map(row => ({
        ...row,
        entry: row.entry === null ? null : Number(row.entry),
        stopLoss: row.stopLoss === null ? null : Number(row.stopLoss),
      })),
    }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    console.error('[technical-signals] history read failed:', error)
    return NextResponse.json({ error: 'Unable to load signal history right now.' }, { status: 503 })
  }
}
