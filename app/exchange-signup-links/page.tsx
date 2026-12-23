import type { Metadata } from 'next'
import { ExchangeSignupLinksPage } from '@/components/exchange-signup-links-page'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Exchange Signup Links | ArbiHunt',
  description: 'Find the exchange signup links for the venues ArbiHunt tracks.',
}

export default function ExchangeSignupLinksRoute() {
  return <ExchangeSignupLinksPage />
}
