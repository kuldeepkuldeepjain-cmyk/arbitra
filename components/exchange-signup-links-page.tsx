import Link from 'next/link'
import { ArrowLeft, ArrowUpRight, ExternalLink, Rocket } from 'lucide-react'
import { getExchangeSignupLinks } from '@/app/actions/exchange-signup-links'

export async function ExchangeSignupLinksPage() {
  const exchanges = await getExchangeSignupLinks()

  return (
    <main className="exchange-signup-theme min-h-screen">
      <header className="exchange-signup-header">
        <div className="mx-auto flex h-20 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/" aria-label="ArbiHunt home" className="inline-flex size-11 items-center justify-center rounded-xl text-[var(--exchange-ink)] transition hover:bg-black/10">
            <ArrowLeft aria-hidden="true" className="size-6" />
          </Link>
          <Link href="/" className="flex items-center gap-2 text-xl font-black tracking-tight text-[var(--exchange-ink)] sm:text-2xl">
            <Rocket aria-hidden="true" className="size-7" />
            ArbiHunt
          </Link>
          <span aria-hidden="true" className="size-11" />
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 pb-16 pt-8 sm:px-6 sm:pt-10">
        <div className="mb-7 max-w-3xl">
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-[var(--exchange-accent)]">Trading venues</p>
          <h1 className="text-balance text-3xl font-extrabold tracking-tight text-[var(--exchange-ink)] sm:text-4xl">Exchange signup links</h1>
          <p className="mt-3 text-base leading-relaxed text-[var(--exchange-muted)] sm:text-lg">An arbitrage route needs an account on both venues. These are the exchanges ArbiHunt tracks, in one place.</p>
        </div>

        <ul className="flex flex-col gap-3" aria-label="Exchange signup links">
          {exchanges.map((exchange) => (
            <li key={exchange.slug} className="exchange-signup-row">
              <div className="flex min-w-0 items-center gap-4">
                <span aria-hidden="true" className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-[var(--exchange-tile)] text-base font-black tracking-tight text-[var(--exchange-accent)] sm:size-16 sm:text-lg">
                  {exchange.name.slice(0, 2).toUpperCase()}
                </span>
                <span className="truncate text-lg font-bold text-[var(--exchange-ink)] sm:text-xl">{exchange.name}</span>
              </div>
              {exchange.signupUrl ? (
                <a href={exchange.signupUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl px-2 text-sm font-bold text-[var(--exchange-accent)] transition hover:bg-black/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--exchange-accent)] sm:gap-2.5 sm:px-3 sm:text-base">
                  Sign up
                  <ExternalLink aria-hidden="true" className="size-4 sm:size-5" />
                  <span className="sr-only">at {exchange.name} (opens in a new tab)</span>
                </a>
              ) : (
                <span className="shrink-0 px-2 text-xs font-semibold text-[var(--exchange-muted)] sm:px-3">Link coming soon</span>
              )}
            </li>
          ))}
          {exchanges.length === 0 && <li className="exchange-signup-row justify-center text-sm text-[var(--exchange-muted)]">No signup links are currently available.</li>}
        </ul>

        <Link href="/" className="mt-8 inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--exchange-line)] px-4 text-sm font-semibold text-[var(--exchange-ink)] transition hover:bg-[var(--exchange-surface)]">
          <ArrowUpRight aria-hidden="true" className="size-4 rotate-[-135deg]" />
          Back to dashboard
        </Link>
      </div>
    </main>
  )
}
