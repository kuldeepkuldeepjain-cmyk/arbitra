'use client'

import { useState } from 'react'
import { Check, ExternalLink, Link2, Save } from 'lucide-react'
import { updateExchangeSignupLink } from '@/app/actions/exchange-signup-links'

type ExchangeSignupLink = {
  id: number
  slug: string
  name: string
  signupUrl: string | null
  isEnabled: boolean
  sortOrder: number
  updatedAt: Date
}

export function AdminExchangeSignupLinks({ initialLinks }: { initialLinks: ExchangeSignupLink[] }) {
  const [links, setLinks] = useState(initialLinks)
  const [savingSlug, setSavingSlug] = useState<string | null>(null)
  const [notice, setNotice] = useState<{ slug: string; message: string; error: boolean } | null>(null)

  const saveLink = async (link: ExchangeSignupLink) => {
    setSavingSlug(link.slug)
    setNotice(null)
    try {
      await updateExchangeSignupLink({ slug: link.slug, signupUrl: link.signupUrl ?? '', isEnabled: link.isEnabled })
      setNotice({ slug: link.slug, message: 'Saved', error: false })
    } catch (error) {
      setNotice({ slug: link.slug, message: error instanceof Error ? error.message : 'Unable to save this link.', error: true })
    } finally {
      setSavingSlug(null)
    }
  }

  return (
    <section className="flex flex-col gap-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-sm font-semibold text-brand-strong"><Link2 aria-hidden="true" className="size-4" /> Signup link settings</div>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted-foreground">Set the destination for each exchange. Disabled exchanges and blank URLs won&apos;t show an active signup button to traders.</p>
        </div>
      </div>

      <div className="flex flex-col gap-3">
        {links.map((link) => (
          <article key={link.slug} className="rounded-2xl border border-border bg-card p-4 sm:p-5">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
              <div className="flex min-w-0 items-center gap-3 lg:w-48 lg:shrink-0">
                <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-xs font-black text-primary">{link.name.slice(0, 2).toUpperCase()}</span>
                <div className="min-w-0">
                  <h3 className="truncate font-bold text-foreground">{link.name}</h3>
                  <p className="truncate text-xs text-muted-foreground">{link.slug}</p>
                </div>
              </div>

              <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-xs font-semibold text-muted-foreground">
                Signup URL
                <input
                  type="url"
                  inputMode="url"
                  maxLength={2048}
                  placeholder="https://exchange.example/signup"
                  value={link.signupUrl ?? ''}
                  onChange={(event) => setLinks((current) => current.map((item) => item.slug === link.slug ? { ...item, signupUrl: event.target.value } : item))}
                  className="h-11 w-full rounded-lg border border-input bg-background px-3 text-sm font-normal text-foreground outline-none transition placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
                />
              </label>

              <div className="flex items-center justify-between gap-3 lg:justify-end">
                <label className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-foreground">
                  <input
                    type="checkbox"
                    checked={link.isEnabled}
                    onChange={(event) => setLinks((current) => current.map((item) => item.slug === link.slug ? { ...item, isEnabled: event.target.checked } : item))}
                    className="size-4 accent-primary"
                  />
                  Visible
                </label>
                <button type="button" onClick={() => void saveLink(link)} disabled={savingSlug !== null} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60">
                  {notice?.slug === link.slug && !notice.error ? <Check aria-hidden="true" className="size-4" /> : <Save aria-hidden="true" className="size-4" />}
                  {savingSlug === link.slug ? 'Saving…' : 'Save'}
                </button>
              </div>
            </div>
            {notice?.slug === link.slug && <p role={notice.error ? 'alert' : 'status'} className={`mt-3 text-xs ${notice.error ? 'text-destructive' : 'text-emerald-700'}`}>{notice.message}</p>}
            {link.signupUrl && <a href={link.signupUrl} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">Open current URL <ExternalLink aria-hidden="true" className="size-3.5" /><span className="sr-only">(opens in a new tab)</span></a>}
          </article>
        ))}
      </div>
    </section>
  )
}
