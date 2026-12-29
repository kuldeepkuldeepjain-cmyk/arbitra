import Link from 'next/link'
import { AlgoBotLogo } from '@/components/logo'

const productLinks = [
  { label: 'Features', href: '#features' },
  { label: 'Markets', href: '#markets' },
  { label: 'How it works', href: '#how-it-works' },
  { label: 'Questions', href: '#faq' },
]

export function Footer() {
  return (
    <footer className="border-t border-border px-4 pb-8 pt-12 sm:px-6 sm:pt-16">
      <div className="mx-auto max-w-7xl">
        <div className="flex flex-col gap-8 sm:flex-row sm:items-start sm:justify-between">
          <div className="max-w-sm">
            <Link href="/" className="inline-flex" aria-label="AlgoBot home">
              <AlgoBotLogo size="md" />
            </Link>
            <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
              A workspace for comparing market prices and the costs that can affect an arbitrage decision.
            </p>
          </div>
          <nav aria-label="Footer navigation">
            <p className="mb-3 text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">Explore</p>
            <ul className="flex flex-wrap gap-x-5 gap-y-3">
              {productLinks.map((link) => (
                <li key={link.href}>
                  <a href={link.href} className="text-sm text-muted-foreground transition-colors hover:text-foreground">
                    {link.label}
                  </a>
                </li>
              ))}
              <li><Link href="/sign-in" className="text-sm text-muted-foreground transition-colors hover:text-foreground">Sign in</Link></li>
              <li><Link href="/sign-up" className="text-sm text-muted-foreground transition-colors hover:text-foreground">Create account</Link></li>
            </ul>
          </nav>
        </div>

        <div className="mt-10 flex flex-col gap-3 border-t border-border pt-6 sm:flex-row sm:items-start sm:justify-between">
          <p className="text-xs text-muted-foreground">© {new Date().getFullYear()} AlgoBot</p>
          <p className="max-w-2xl text-xs leading-relaxed text-muted-foreground sm:text-right">
            Digital-asset trading involves risk. Prices, fees, liquidity, and transfer availability can change. An estimated spread is not a guarantee of profit; users are responsible for evaluating and confirming their own trading decisions.
          </p>
        </div>
      </div>
    </footer>
  )
}
