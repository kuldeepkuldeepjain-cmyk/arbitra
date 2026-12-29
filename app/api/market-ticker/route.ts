import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

// USDT spot pairs shared by the trader ticker and the landing-page quote panel.
const SYMBOLS = ['BTCUSDT', 'ETHUSDT', 'BNBUSDT', 'SOLUSDT', 'XRPUSDT', 'ADAUSDT', 'AVAXUSDT', 'DOGEUSDT', 'DOTUSDT', 'LINKUSDT']

export type TickerEntry = {
  symbol: string
  price: number
  bidPrice: number
  askPrice: number
  changePercent: number
}

type MarketSnapshot = {
  data: TickerEntry[]
  updatedAt: number
}

// Keep the last successful snapshot so transient API failures do not blank the ticker.
let lastGood: MarketSnapshot | null = null

// The US endpoint is Binance's public fallback for regions where the global host is blocked.
const ENDPOINTS = ['https://api.binance.com', 'https://api.binance.us']

async function fetchFromBinance(baseUrl: string, symbolsParam: string) {
  const [tickerResponse, bookResponse] = await Promise.all([
    fetch(`${baseUrl}/api/v3/ticker/24hr?symbols=${symbolsParam}`, {
      signal: AbortSignal.timeout(6000),
      headers: { Accept: 'application/json' },
    }),
    fetch(`${baseUrl}/api/v3/ticker/bookTicker?symbols=${symbolsParam}`, {
      signal: AbortSignal.timeout(6000),
      headers: { Accept: 'application/json' },
    }),
  ])

  if (!tickerResponse.ok) throw new Error(`${baseUrl} ticker responded ${tickerResponse.status}`)
  if (!bookResponse.ok) throw new Error(`${baseUrl} book quotes responded ${bookResponse.status}`)

  const [tickers, books] = await Promise.all([
    tickerResponse.json() as Promise<Array<{ symbol: string; lastPrice: string; priceChangePercent: string }>>,
    bookResponse.json() as Promise<Array<{ symbol: string; bidPrice: string; askPrice: string }>>,
  ])

  const booksBySymbol = new Map(books.map(book => [book.symbol, book]))
  const entries: TickerEntry[] = tickers.map(ticker => {
    const book = booksBySymbol.get(ticker.symbol)
    return {
      symbol: ticker.symbol.replace('USDT', ''),
      price: Number(ticker.lastPrice),
      bidPrice: Number(book?.bidPrice),
      askPrice: Number(book?.askPrice),
      changePercent: Number(ticker.priceChangePercent),
    }
  })

  if (
    entries.length !== SYMBOLS.length ||
    entries.some(entry =>
      ![entry.price, entry.bidPrice, entry.askPrice, entry.changePercent].every(Number.isFinite) ||
      entry.price <= 0 || entry.bidPrice <= 0 || entry.askPrice < entry.bidPrice
    )
  ) {
    throw new Error('Incomplete or invalid Binance quote response')
  }

  const order = SYMBOLS.map(symbol => symbol.replace('USDT', ''))
  entries.sort((a, b) => order.indexOf(a.symbol) - order.indexOf(b.symbol))
  return entries
}

export async function GET() {
  const symbolsParam = encodeURIComponent(JSON.stringify(SYMBOLS))
  let lastError: unknown = null

  for (const baseUrl of ENDPOINTS) {
    try {
      const data = await fetchFromBinance(baseUrl, symbolsParam)
      const snapshot = { data, updatedAt: Date.now() }
      lastGood = snapshot
      return NextResponse.json({ ok: true, ...snapshot, source: 'binance' })
    } catch (err) {
      lastError = err
    }
  }

  if (lastGood) {
    return NextResponse.json({ ok: true, ...lastGood, source: 'cache' })
  }

  return NextResponse.json(
    { ok: false, data: [], source: 'error', message: lastError instanceof Error ? lastError.message : 'Failed to fetch market data' },
    { status: 502 }
  )
}
