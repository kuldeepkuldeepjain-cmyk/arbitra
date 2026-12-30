'use client'

import { useMemo, useState } from 'react'
import useSWR from 'swr'
import { useRouter } from 'next/navigation'
import { authClient } from '@/lib/auth-client'
import { getArbitrageOpportunities, getNotifications, scoreOpportunityWithAI } from '@/app/actions/arbitrage'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { AddFundsModal } from '@/components/add-funds-modal'
import { getRoleLabel, hasPermission, UserRole } from '@/lib/roles'
import {
  Activity, ArrowRight, ArrowUpRight, BarChart3, Bell, Bot, CheckCircle2, ChevronRight,
  CircleDollarSign, LogOut, Menu, Network, Plus, Search, Settings, Shield, Sparkles,
  TrendingUp, Wallet, X, Zap,
} from 'lucide-react'

type DashboardOpportunity = Awaited<ReturnType<typeof getArbitrageOpportunities>>[number]
type DashboardNotification = Awaited<ReturnType<typeof getNotifications>>[number]
type DashboardUser = { id: string; role: UserRole; name?: string | null }
const EMPTY_DASHBOARD_OPPORTUNITIES: DashboardOpportunity[] = []
const EMPTY_DASHBOARD_NOTIFICATIONS: DashboardNotification[] = []

const operations = [
  { label: 'Algo Bot Manager', description: 'Strategies, risk controls, execution logs', href: '/trader', icon: Bot },
  { label: 'Arbitrage Scanner', description: 'Spreads, fees, liquidity, net profit', href: '/opportunities', icon: Network },
  { label: 'Performance Analytics', description: 'Portfolio, drawdown, trade history', href: '/analytics', icon: BarChart3 },
]

export function DashboardClient({ user }: { user: DashboardUser }) {
  const userRole = user.role
  const router = useRouter()
  const { data: dashboardData, isLoading: dataLoading, mutate } = useSWR(
    ['dashboard-data', user.id],
    async () => {
      const [opportunities, notifications] = await Promise.all([
        getArbitrageOpportunities(20),
        getNotifications(),
      ])
      return { opportunities, notifications }
    },
    { refreshInterval: 30_000 },
  )
  const opportunities = dashboardData?.opportunities ?? EMPTY_DASHBOARD_OPPORTUNITIES
  const notifications = dashboardData?.notifications ?? EMPTY_DASHBOARD_NOTIFICATIONS
  const loading = dataLoading
  const [scoringId, setScoringId] = useState<number | null>(null)
  const [showAddFunds, setShowAddFunds] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [sections, setSections] = useState({ overview: true, operations: true, scanner: true, notifications: true })

  const toggleSection = (section: keyof typeof sections) => setSections((current) => ({ ...current, [section]: !current[section] }))

  const handleScoreOpportunity = async (opportunityId: number) => {
    setScoringId(opportunityId)
    try {
      await scoreOpportunityWithAI(opportunityId)
      await mutate()
    } catch (error) {
      console.error('Scoring failed:', error)
    } finally {
      setScoringId(null)
    }
  }

  const handleLogout = async () => {
    await authClient.signOut()
    router.push('/sign-in')
  }

  const averageProfit = useMemo(() => {
    if (!opportunities.length) return '0.00'
    return (opportunities.reduce((sum, opportunity) => sum + parseFloat(opportunity.profitPercentage), 0) / opportunities.length).toFixed(2)
  }, [opportunities])

  const unreadCount = notifications.filter((notification) => !notification.isRead).length

  return (
    <div className="min-h-screen bg-card text-foreground">
      <header className="sticky top-0 z-40 border-b border-border/80 bg-card/95 backdrop-blur-xl">
        <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
          <button type="button" onClick={() => router.push('/')} className="flex min-w-0 items-center gap-3 text-left">
            <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-background shadow-sm">
              <img src="/icon.svg" alt="AlgoBot" className="size-8 object-contain" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-lg font-black tracking-tight">AlgoBot</span>
              <span className="hidden text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground sm:block">Algorithmic trading & arbitrage</span>
            </span>
          </button>

          <nav className="hidden items-center gap-1 lg:flex" aria-label="Primary navigation">
            {[
              { label: 'Dashboard', href: '/', icon: Activity },
              { label: 'Explore', href: '/opportunities', icon: Search },
              { label: 'Portfolio', href: '/portfolio', icon: Wallet },
              { label: 'Analytics', href: '/analytics', icon: BarChart3 },
              { label: 'Exchanges', href: '/exchange-signup-links', icon: Network },
              { label: 'Settings', href: '/settings', icon: Settings },
            ].map(({ label, href, icon: Icon }) => (
              <button key={href} type="button" onClick={() => router.push(href)} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition hover:bg-slate-100 hover:text-foreground">
                <Icon className="size-4" />{label}
              </button>
            ))}
            {userRole === 'admin' && <button type="button" onClick={() => router.push('/admin')} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-amber-700 hover:bg-amber-50"><Shield className="size-4" />Admin</button>}
          </nav>

          <div className="flex items-center gap-2">
            <div className="hidden items-center gap-2 rounded-full border border-border bg-card px-3 py-1.5 sm:flex">
              <span className="size-2 rounded-full bg-emerald-500" />
              <span className="text-xs font-semibold text-emerald-700">System online</span>
            </div>
            <button type="button" onClick={() => setMobileMenuOpen(!mobileMenuOpen)} className="inline-flex size-10 items-center justify-center rounded-xl border border-border bg-card lg:hidden" aria-label="Toggle navigation">
              {mobileMenuOpen ? <X className="size-5" /> : <Menu className="size-5" />}
            </button>
            <button type="button" onClick={() => router.push('/settings')} className="relative inline-flex size-10 items-center justify-center rounded-xl border border-border bg-card" aria-label="Notifications">
              <Bell className="size-4 text-muted-foreground" />
              {unreadCount > 0 && <span className="absolute -right-1 -top-1 flex size-5 items-center justify-center rounded-full bg-rose-500 text-[10px] font-bold text-foreground">{unreadCount}</span>}
            </button>
            <button type="button" onClick={handleLogout} className="hidden size-10 items-center justify-center rounded-xl border border-border bg-card text-muted-foreground hover:text-foreground sm:inline-flex" aria-label="Sign out"><LogOut className="size-4" /></button>
          </div>
        </div>
        {mobileMenuOpen && <nav className="border-t border-border bg-card px-4 py-3 lg:hidden" aria-label="Mobile navigation"><div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">{[['Dashboard','/'],['Explore','/opportunities'],['Portfolio','/portfolio'],['Analytics','/analytics'],['Exchanges','/exchange-signup-links'],['Settings','/settings']].map(([label, href]) => <button key={href} type="button" onClick={() => { setMobileMenuOpen(false); router.push(href) }} className="rounded-xl bg-card px-3 py-3 text-left text-sm font-semibold text-foreground">{label}</button>)}</div></nav>}
      </header>

      <main className="mx-auto max-w-[1480px] px-4 py-6 sm:px-6 sm:py-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 text-xs">
          <div className="flex items-center gap-2 text-muted-foreground"><span className="size-2 rounded-full bg-emerald-400" /> Market data connected <span className="text-muted-foreground">•</span> Last sync {new Date().toLocaleTimeString()}</div>
          <div className="flex items-center gap-3 text-muted-foreground"><span>Execution mode</span><span className="rounded-md border border-amber-500/25 bg-amber-500/10 px-2 py-1 font-semibold text-amber-700">Not connected</span></div>
        </div>
        <section className="mb-8 flex flex-col justify-between gap-5 md:flex-row md:items-end">
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">Institutional trading terminal</p>
            <h1 className="text-3xl font-black tracking-tight text-foreground sm:text-5xl">Good to see you, {user.name?.split(' ')[0] || 'Trader'}.</h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground sm:text-base">A transparent command center for connected accounts, strategy operations, and verified market intelligence.</p>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-card px-3 py-2 text-xs font-bold text-foreground">{getRoleLabel(userRole)}</span>
            {userRole === 'trader' && <Button onClick={() => setShowAddFunds(true)} className="rounded-xl bg-background text-foreground hover:bg-muted"><Plus data-icon="inline-start" /> Add funds</Button>}
          </div>
        </section>

        <section className="mb-8 rounded-[28px] border border-border bg-card p-4 shadow-[0_20px_60px_rgba(15,23,42,0.06)] sm:p-6">
          <div className="mb-5 flex flex-col gap-3 border-b border-border pb-5 sm:flex-row sm:items-center sm:justify-between">
            <button type="button" onClick={() => toggleSection('overview')} className="text-left"><h2 className="text-xl font-black sm:text-2xl">MY ALGO overview</h2><p className="mt-1 text-sm text-muted-foreground">Your live trading command center</p></button>
            <div className="flex items-center gap-2 text-sm font-semibold text-emerald-700"><CheckCircle2 className="size-4" /> Connected and monitoring</div>
          </div>
          {sections.overview && <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: 'Portfolio balance', value: '—', caption: 'Connected account data', icon: CircleDollarSign, color: 'text-sky-600' },
              { label: 'Avg opportunity spread', value: `${averageProfit}%`, caption: 'Scanner data, not realized P&L', icon: TrendingUp, color: 'text-emerald-700' },
              { label: 'Active bots', value: '—', caption: 'Live bot status', icon: Bot, color: 'text-violet-600' },
              { label: 'Arbitrage scanner', value: loading ? '…' : String(opportunities.length), caption: 'Verified opportunities', icon: Network, color: 'text-amber-600' },
            ].map(({ label, value, caption, icon: Icon, color }) => <div key={label} className="rounded-2xl bg-card p-4 sm:p-5"><div className="mb-5 flex items-center justify-between"><span className="text-sm font-medium text-muted-foreground">{label}</span><Icon className={`size-5 ${color}`} /></div><p className="text-2xl font-black tracking-tight sm:text-3xl">{value}</p><p className="mt-2 text-sm text-muted-foreground">{caption}</p></div>)}
          </div>}
        </section>

        <section className="mb-8 rounded-[28px] border border-border bg-card p-4 shadow-[0_20px_60px_rgba(15,23,42,0.06)] sm:p-6">
          <div className="mb-3 flex items-center justify-between"><div><h2 className="text-xl font-black sm:text-2xl">Trading operations</h2><p className="mt-1 text-sm text-muted-foreground">Everything you need to operate your strategy</p></div><Settings className="size-5 text-muted-foreground" /></div>
          <div className="divide-y divide-border">
            {operations.map(({ label, description, href, icon: Icon }) => <button key={href} type="button" onClick={() => router.push(href)} className="group flex w-full items-center gap-4 py-5 text-left transition hover:px-2"><span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-foreground group-hover:bg-background group-hover:text-brand-strong"><Icon className="size-5" /></span><span className="min-w-0 flex-1"><span className="block text-base font-bold sm:text-lg">{label}</span><span className="mt-1 block text-sm text-muted-foreground">{description}</span></span><ChevronRight className="size-5 text-muted-foreground transition group-hover:translate-x-1 group-hover:text-foreground" /></button>)}
          </div>
        </section>

        <section className="rounded-[28px] border border-border bg-card shadow-[0_20px_60px_rgba(15,23,42,0.06)]">
          <div className="flex flex-col gap-2 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between sm:p-6"><div><h2 className="text-xl font-black sm:text-2xl">Arbitrage scanner</h2><p className="mt-1 text-sm text-muted-foreground">Real-time opportunities across connected exchanges</p></div><button type="button" onClick={() => router.push('/opportunities')} className="flex items-center gap-1 text-sm font-bold text-foreground hover:text-foreground">View all <ArrowRight className="size-4" /></button></div>
          {sections.scanner && (loading ? <div className="p-10 text-center text-sm text-muted-foreground">Loading verified opportunities...</div> : opportunities.length === 0 ? <div className="p-10 text-center text-sm text-muted-foreground">No opportunities found. Checking exchanges...</div> : <div className="overflow-x-auto"><table className="min-w-[760px] w-full"><thead><tr className="border-b border-border text-left text-xs uppercase tracking-wider text-muted-foreground"><th className="px-4 py-4 sm:px-6">Symbol</th><th className="px-4 py-4 sm:px-6">Route</th><th className="px-4 py-4 text-right sm:px-6">Profit</th><th className="px-4 py-4 text-center sm:px-6">AI score</th><th className="px-4 py-4 text-right sm:px-6">Action</th></tr></thead><tbody>{opportunities.slice(0, 6).map((opportunity, index) => <tr key={opportunity.id ?? index} className="border-b border-border text-sm last:border-0 hover:bg-card"><td className="px-4 py-4 font-bold sm:px-6">{opportunity.symbol}</td><td className="px-4 py-4 text-muted-foreground sm:px-6">{opportunity.buyExchange} <ArrowRight className="mx-1 inline size-3" /> {opportunity.sellExchange}</td><td className="px-4 py-4 text-right font-bold text-emerald-600 sm:px-6">{parseFloat(opportunity.profitPercentage).toFixed(2)}%</td><td className="px-4 py-4 text-center sm:px-6">{opportunity.aiScore ? <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-700">{parseFloat(opportunity.aiScore).toFixed(0)}/100</span> : <span className="text-muted-foreground">—</span>}</td><td className="px-4 py-4 text-right sm:px-6">{hasPermission(userRole, 'canExecuteTrades') ? <Button size="sm" disabled={scoringId === opportunity.id} onClick={() => handleScoreOpportunity(opportunity.id)} className="rounded-lg bg-background text-foreground hover:bg-muted">{scoringId === opportunity.id ? 'Scoring...' : 'Score'}</Button> : <span className="text-xs text-muted-foreground">View only</span>}</td></tr>)}</tbody></table></div>)}
        </section>

        {notifications.length > 0 && <section className="mt-8 rounded-[28px] border border-border bg-card p-4 shadow-[0_20px_60px_rgba(15,23,42,0.06)] sm:p-6"><div className="mb-4 flex items-center gap-2"><Bell className="size-5 text-muted-foreground" /><h2 className="text-xl font-black">Recent notifications</h2></div><div className="grid gap-3 sm:grid-cols-2">{notifications.slice(0, 4).map((notification) => <div key={notification.id} className="rounded-2xl bg-card p-4"><p className="font-bold">{notification.title}</p><p className="mt-1 text-sm text-muted-foreground">{notification.message}</p><p className="mt-3 text-xs text-muted-foreground">{notification.createdAt ? new Date(notification.createdAt).toLocaleString() : '—'}</p></div>)}</div></section>}
      </main>

      {showAddFunds && <AddFundsModal onClose={() => setShowAddFunds(false)} />}
    </div>
  )
}
