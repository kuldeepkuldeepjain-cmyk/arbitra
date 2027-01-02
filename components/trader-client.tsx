'use client'

import { useEffect, useState, useMemo, lazy, Suspense, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import dynamic from 'next/dynamic'
import { authClient } from '@/lib/auth-client'
import { getMarketOpportunities } from '@/app/actions/arbitrage'
import { getActivationStatus } from '@/app/actions/referral'
import { getDepositAddresses, submitFundRequest, getMyFundRequests } from '@/app/actions/deposits'
import { getWalletSummary, getWalletBalanceFast } from '@/app/actions/wallet'
import { getVerifiedPortfolioMetrics } from '@/app/actions/exchanges'
import useSWR from 'swr'

import { AlgoBotLogo } from '@/components/logo'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import {
  LogOut, Zap, Wallet, TrendingUp, RefreshCw, Search, CircleDollarSign,
  ChevronUp, ChevronDown, Filter, X,
  Clock, CheckCircle2, XCircle, PlusCircle, ArrowRightLeft,
  Activity, BarChart3, AlertTriangle, Shield, Link2, Gift, ArrowDownCircle, Gauge,
  Eye, EyeOff, Bot, Sparkles, Loader,
  type LucideIcon,
} from 'lucide-react'
import { ActivationFeeModal } from '@/components/activation-fee-modal'
import { TraderActivationPage } from '@/components/trader-activation-page'
import { TraderAiArbitrageModal } from '@/components/trader-ai-modal'
import { GiniAssistant } from '@/components/gini-assistant'
import { MarketTicker } from '@/components/market-ticker'
import { TraderOverviewSignals } from '@/components/trader-overview-signals'
import { formatPrice, formatVolume, timeAgo, CopyButton } from '@/lib/trader-utils'

// Lazy load non-critical tabs for faster initial load
const ExchangeConnectionManager = lazy(() => import('@/components/exchange-connection-manager').then(m => ({ default: m.ExchangeConnectionManager })))
const MetaTraderBridgeManager = lazy(() => import('@/components/metatrader-bridge-manager').then(m => ({ default: m.MetaTraderBridgeManager })))
const TradeExecutionPanel = lazy(() => import('@/components/trade-execution-panel').then(m => ({ default: m.TradeExecutionPanel })))
const AutoTradePlatform = lazy(() => import('@/components/auto-trade-platform').then(m => ({ default: m.AutoTradePlatform })))
const PassiveIncome = lazy(() => import('@/components/passive-income').then(m => ({ default: m.PassiveIncome })))
const TraderWallet = lazy(() => import('@/components/trader-wallet').then(m => ({ default: m.TraderWallet })))
const TradingBot = lazy(() => import('@/components/trading-bot').then(m => ({ default: m.TradingBot })))
const ArbitrageBotPanel = lazy(() => import('@/components/arbitrage-bot-panel').then(m => ({ default: m.ArbitrageBotPanel })))
const TraderSniperBot = lazy(() => import('@/components/trader-sniper-bot').then(m => ({ default: m.TraderSniperBot })))
const StockScreener = lazy(() => import('@/components/algo-bot-screener').then(m => ({ default: m.StockScreener })))
const AdvancedTradingTools = lazy(() => import('@/components/advanced-trading-tools').then(m => ({ default: m.AdvancedTradingTools })))

const TabLoader = () => (
  <div role="status" aria-label="Loading trader workspace tab" className="flex items-center justify-center py-12">
    <Loader aria-hidden="true" className="size-5 animate-spin text-primary" />
    <span className="sr-only">Loading section</span>
  </div>
)

const TechnicalAnalysisTab = dynamic(
  () => import('@/components/technical-analysis-tab').then(module => module.TechnicalAnalysisTab),
  { ssr: false, loading: TabLoader },
)

type Opportunity = Awaited<ReturnType<typeof getMarketOpportunities>>[number]
type DepositAddress = Awaited<ReturnType<typeof getDepositAddresses>>[number]
type FundRequest = Awaited<ReturnType<typeof getMyFundRequests>>[number]

type Network = 'TRC20' | 'BEP20' | 'ERC20'
type Tab = 'overview' | 'advanced-tools' | 'wallet' | 'activation' | 'opportunities' | 'funds' | 'exchanges' | 'trade' | 'auto-trade' | 'passive-income' | 'trading-bot' | 'arb-bot' | 'sniper-bot' | 'technical-analysis' | 'indian-market-analysis' | 'algo-bot-screener'
type SortKey = 'netProfit' | 'spread' | 'volume24h' | 'symbol'
type SortDir = 'asc' | 'desc'

type TraderTabOption = { key: Tab; label: string; icon: LucideIcon }

const TRADER_TAB_GROUPS: { label: string; tabs: TraderTabOption[] }[] = [
  {
    label: 'Workspace',
    tabs: [
      { key: 'overview', label: 'Overview', icon: Activity },
      { key: 'opportunities', label: 'Markets', icon: TrendingUp },
      { key: 'technical-analysis', label: 'Analysis with AI', icon: BarChart3 },
      { key: 'indian-market-analysis', label: 'India Market AI', icon: TrendingUp },
      { key: 'algo-bot-screener', label: 'Stock Screener', icon: Search }
    ],
  },
  {
    label: 'Tools',
    tabs: [
      { key: 'advanced-tools', label: 'Advanced tools', icon: Gauge },
    ],
  },
  {
    label: 'Trading',
    tabs: [
      { key: 'trade', label: 'Trade', icon: ArrowRightLeft },
      { key: 'auto-trade', label: 'Auto Trade', icon: Zap },
      { key: 'trading-bot', label: 'Bots', icon: Bot },
      { key: 'arb-bot', label: 'Arb Bot', icon: ArrowRightLeft },
      { key: 'sniper-bot', label: 'Sniper Bot', icon: Zap },
    ],
  },
  {
    label: 'Account',
    tabs: [
      { key: 'wallet', label: 'Wallet', icon: Wallet },
      { key: 'funds', label: 'Deposits', icon: ArrowDownCircle },
      { key: 'exchanges', label: 'Exchanges', icon: Link2 },
      { key: 'activation', label: 'Activate', icon: Shield },
      { key: 'passive-income', label: 'Passive', icon: Gift },
    ],
  },
]

const NETWORK_META: Record<Network, { color: string; bg: string; border: string; chain: string }> = {
  TRC20: { color: 'text-red-700', bg: 'bg-red-500/10', border: 'border-red-500/30', chain: 'TRON Network' },
  BEP20: { color: 'text-yellow-700', bg: 'bg-yellow-500/10', border: 'border-yellow-500/30', chain: 'BNB Smart Chain' },
  ERC20: { color: 'text-primary', bg: 'bg-primary/10', border: 'border-primary/30', chain: 'Ethereum Network' },
}

const STATUS_META = {
  pending:   { icon: Clock,          color: 'text-yellow-700', bg: 'bg-yellow-500/10 border-yellow-500/20',  label: 'Pending Review' },
  confirmed: { icon: CheckCircle2,   color: 'text-green-700',  bg: 'bg-green-500/10 border-green-500/20',   label: 'Confirmed' },
  rejected:  { icon: XCircle,        color: 'text-red-700',    bg: 'bg-red-500/10 border-red-500/20',       label: 'Rejected' },
}

export function TraderClient({ user, isActivated, createdAt, paperOnly = false, initialScreener = false }: { user: { id: string; name?: string | null; email?: string }; isActivated: boolean; createdAt: string; paperOnly?: boolean; initialScreener?: boolean }) {
  const router = useRouter()
  const [activeTab, setActiveTab] = useState<Tab>(initialScreener ? 'algo-bot-screener' : 'overview')
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [sniperOpportunity, setSniperOpportunity] = useState<Opportunity | null>(null)
  const [sniperTradeAmount, setSniperTradeAmount] = useState<number | null>(null)

  // Opportunities state — no auto-scan, user triggers manually
  const [opportunities, setOpportunities] = useState<Opportunity[]>([])
  const [loadingOpps, setLoadingOpps] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [opportunitiesError, setOpportunitiesError] = useState<string | null>(null)
  const [hasScanned, setHasScanned] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [minProfit, setMinProfit] = useState(0)
  const [selectedBuyExchanges, setSelectedBuyExchanges] = useState<string[]>([])
  const [selectedSellExchanges, setSelectedSellExchanges] = useState<string[]>([])
  const [selectedRisks, setSelectedRisks] = useState<string[]>([])
  const [minVolume, setMinVolume] = useState(0)
  const [sortKey, setSortKey] = useState<SortKey>('netProfit')
  const [sortDir, setSortDir] = useState<SortDir>('desc')
  const [showFilters, setShowFilters] = useState(false)
  const [oppPage, setOppPage] = useState(0)
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)
  const OPP_PAGE_SIZE = 25

  // AI modal state
  const [showAiModal, setShowAiModal] = useState(false)

  // Wallet balance for header
  const [walletBalance, setWalletBalance] = useState<number | null>(null)
  const [walletBalanceVisible, setWalletBalanceVisible] = useState(true)
  const { data: portfolioMetrics, isLoading: portfolioLoading, error: portfolioError } = useSWR(
    ['verified-portfolio-metrics', user.id],
    () => getVerifiedPortfolioMetrics(),
    { refreshInterval: 60_000, revalidateOnFocus: true },
  )
  const [activationStatus, setActivationStatus] = useState<Awaited<ReturnType<typeof getActivationStatus>> | null>(null)
  const hasActiveBotAccess = paperOnly || (activationStatus?.isActivated ?? isActivated)
  const activeTabLabel = TRADER_TAB_GROUPS.flatMap(group => group.tabs).find(tab => tab.key === activeTab)?.label ?? 'Workspace'

  useEffect(() => {
    getActivationStatus().then(setActivationStatus).catch(() => setActivationStatus(null))
  }, [])

  // Funds state
  const [depositAddresses, setDepositAddresses] = useState<DepositAddress[]>([])
  const [fundRequests, setFundRequests] = useState<FundRequest[]>([])
  const [loadingFunds, setLoadingFunds] = useState(false)
  const [fundsError, setFundsError] = useState<string | null>(null)

  // Deposit form
  const [selectedNetwork, setSelectedNetwork] = useState<Network | null>(null)
  const [amount, setAmount] = useState('')
  const [txHash, setTxHash] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submitSuccess, setSubmitSuccess] = useState(false)

  // Load wallet balance: fast load on mount, then full summary periodically
  useEffect(() => {
    // Fast initial load - just the balance
    const loadBalanceFast = async () => {
      try {
        const data = await getWalletBalanceFast()
        setWalletBalance(data.available)
      } catch { /* silent */ }
    }
    
    loadBalanceFast()
    
    // Full wallet summary every 120s
    const fetchFullSummary = async () => {
      try {
        const summary = await getWalletSummary()
        setWalletBalance(summary.available)
      } catch { /* silent */ }
    }
    const interval = setInterval(fetchFullSummary, 120000)
    return () => clearInterval(interval)
  }, [])

  const loadOpportunities = useCallback(async (silent = false) => {
    if (!silent) setLoadingOpps(true)
    else setRefreshing(true)
    setOpportunitiesError(null)
    try {
      const data = await getMarketOpportunities()
      setOpportunities(data.filter(opportunity => opportunity.spread <= 10))
      setLastUpdated(new Date())
      setHasScanned(true)
    } catch (e) {
      console.error('Failed to load opportunities:', e)
      setOpportunitiesError('Unable to load market opportunities right now. Please retry.')
    } finally {
      setLoadingOpps(false)
      setRefreshing(false)
    }
  }, [])

  const loadFunds = useCallback(async () => {
    setLoadingFunds(true)
    setFundsError(null)
    try {
      const [addrs, reqs] = await Promise.all([getDepositAddresses(), getMyFundRequests()])
      setDepositAddresses(addrs as DepositAddress[])
      setFundRequests(reqs as FundRequest[])
    } catch (e) {
      console.error('Failed to load funds data:', e)
      setFundsError('Unable to load deposit information right now. Please retry.')
    } finally {
      setLoadingFunds(false)
    }
  }, [])

  const handleTabChange = useCallback((tab: Tab) => {
    setActiveTab(tab)
    if (tab === 'funds') void loadFunds()
  }, [loadFunds])

  const startMarketScan = useCallback(() => {
    setActiveTab('opportunities')
    void loadOpportunities()
  }, [loadOpportunities])

  const handleSort = useCallback((key: SortKey) => {
    setSortKey(prev => {
      setSortDir(prev === sortKey && sortDir === 'asc' ? 'desc' : 'asc')
      return key
    })
    setOppPage(0)
  }, [sortKey, sortDir])

  const filtered = useMemo(() => {
    let data = opportunities
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toUpperCase()
      data = data.filter(o => o.symbol.includes(q) || o.buyExchange.toUpperCase().includes(q) || o.sellExchange.toUpperCase().includes(q))
    }
    if (minProfit > 0) data = data.filter(o => o.netProfit >= minProfit)
    if (selectedBuyExchanges.length > 0) {
      data = data.filter(o => selectedBuyExchanges.includes(o.buyExchange))
    }
    if (selectedSellExchanges.length > 0) {
      data = data.filter(o => selectedSellExchanges.includes(o.sellExchange))
    }
    if (selectedRisks.length > 0) {
      data = data.filter(o => selectedRisks.includes(o.risk))
    }
    if (minVolume > 0) data = data.filter(o => o.volume24h >= minVolume)
    return [...data].sort((a, b) => {
      const va = a[sortKey] as number | string
      const vb = b[sortKey] as number | string
      if (typeof va === 'string') return sortDir === 'asc' ? va.localeCompare(vb as string) : (vb as string).localeCompare(va)
      return sortDir === 'asc' ? (va as number) - (vb as number) : (vb as number) - (va as number)
    })
  }, [opportunities, searchQuery, minProfit, selectedBuyExchanges, selectedSellExchanges, selectedRisks, minVolume, sortKey, sortDir])

  const paginated = filtered.slice(oppPage * OPP_PAGE_SIZE, (oppPage + 1) * OPP_PAGE_SIZE)
  const totalPages = Math.ceil(filtered.length / OPP_PAGE_SIZE)
  const activeFilterCount = [
    searchQuery.trim().length > 0,
    minProfit > 0,
    selectedBuyExchanges.length > 0,
    selectedSellExchanges.length > 0,
    selectedRisks.length > 0,
    minVolume > 0,
  ].filter(Boolean).length

  const stats = useMemo(() => ({
    total: filtered.length,
    avgProfit: filtered.length ? filtered.reduce((s, o) => s + o.netProfit, 0) / filtered.length : 0,
    topProfit: filtered.reduce((best, opportunity) => Math.max(best, opportunity.netProfit), 0),
  }), [filtered])

  const handleSubmitDeposit = useCallback(async () => {
    if (!selectedNetwork || !amount) return
    setSubmitting(true)
    setSubmitError(null)
    try {
      await submitFundRequest(selectedNetwork, parseFloat(amount), txHash || undefined)
      setSubmitSuccess(true)
      setAmount('')
      setTxHash('')
      setSelectedNetwork(null)
      await loadFunds()
      setTimeout(() => setSubmitSuccess(false), 4000)
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : 'Failed to submit request')
    } finally {
      setSubmitting(false)
    }
  }, [selectedNetwork, amount, txHash, loadFunds])

  const handleLogout = useCallback(async () => {
    await authClient.signOut()
    router.push('/sign-in')
  }, [router])

  const configuredNetworks = depositAddresses.map(a => a.network as Network)
  const selectedAddressData = depositAddresses.find(a => a.network === selectedNetwork)
  const pendingCount = fundRequests.filter(r => r.status === 'pending').length
  const confirmedTotal = fundRequests
    .filter(r => r.status === 'confirmed')
    .reduce((s, r) => s + parseFloat(r.amount as string), 0)

  return (
    <div data-trader-dashboard className="flex min-h-screen flex-col bg-background font-sans text-foreground">
      {/* Activation Fee Modal */}
              <ActivationFeeModal
                userId={user.id}
                serverIsActivated={hasActiveBotAccess}
                createdAt={createdAt}
                open={activeTab === 'activation'}
                onClose={() => setActiveTab('overview')}
              />

      {/* AI Arbitrage Advisor Modal */}
      <TraderAiArbitrageModal
        open={showAiModal}
        onClose={() => setShowAiModal(false)}
        opportunities={opportunities}
      />
      <GiniAssistant activeSection={activeTabLabel} />

      {/* ── Header ─────────────────────────────────────────────── */}
      <header className="sticky top-0 z-40 border-b border-border/80 bg-background/90 shadow-sm shadow-black/10 backdrop-blur-xl">
        {/* Main header row */}
        <div className="mx-auto flex h-14 max-w-screen-2xl items-center justify-between gap-2 px-3 sm:h-16 sm:px-4 md:px-6">

          {/* Left: logo + status */}
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex items-center gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <AlgoBotLogo size="sm" />
                <p className="hidden text-[10px] font-medium leading-none text-muted-foreground sm:block">TRADING TERMINAL</p>
              </div>
            </div>
            <div className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 md:flex ${paperOnly ? 'border-primary/20 bg-primary/10' : 'border-emerald-500/20 bg-emerald-500/10'}`}>
              <span className={`size-1.5 rounded-full ${paperOnly ? 'bg-primary' : 'bg-emerald-500'}`} />
              <span className={`text-[10px] font-bold tracking-wide ${paperOnly ? 'text-primary' : 'text-emerald-700'}`}>{paperOnly ? 'PAPER TEST' : 'LIVE'}</span>
            </div>
          </div>

          {/* Center: live market ticker (desktop) — fetched from Binance's public API */}
          <MarketTicker variant="desktop" />

          {/* Right: wallet + user + logout */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Wallet chip */}
            <div className="flex items-center gap-1 rounded-xl border border-primary/15 bg-card p-1 shadow-sm transition-colors hover:border-primary/35 sm:gap-2">
              <button
                type="button"
                onClick={() => setActiveTab('wallet')}
                className="group flex items-center gap-1.5 rounded-lg px-1.5 py-0.5 text-left transition-colors hover:bg-primary/5 sm:gap-2 sm:px-2"
              >
                <Wallet aria-hidden="true" className="size-4 shrink-0 text-primary" />
                <span className="flex flex-col items-start leading-none">
                  <span className="text-[9px] font-medium uppercase tracking-wide text-muted-foreground">Balance</span>
                  {walletBalance == null ? (
                    <span role="status" aria-label="Balance loading" className="mt-1 h-3 w-12 animate-pulse rounded bg-muted" />
                  ) : walletBalanceVisible ? (
                    <span className="mt-0.5 font-mono text-xs font-bold text-primary">
                      ${walletBalance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  ) : (
                    <span className="mt-0.5 text-xs font-bold tracking-widest text-foreground">••••••</span>
                  )}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setWalletBalanceVisible(visible => !visible)}
                aria-label={walletBalanceVisible ? 'Hide balance' : 'Show balance'}
                className="flex size-10 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {walletBalanceVisible ? <EyeOff aria-hidden="true" className="size-3.5" /> : <Eye aria-hidden="true" className="size-3.5" />}
              </button>
            </div>

            {/* Activation plan shortcut — directly beside Balance */}
            <button
              type="button"
              onClick={() => setActiveTab('activation')}
              className="flex min-h-10 items-center gap-1.5 rounded-xl border border-primary/25 bg-primary/10 px-2 text-left transition-colors hover:border-primary/50 hover:bg-primary/15 sm:gap-2 sm:px-3"
              aria-label="Open bot activation plans"
            >
              <Bot aria-hidden="true" className="size-3.5 shrink-0 text-primary" />
              <span className="text-[10px] font-bold leading-none text-primary sm:hidden">Plan</span>
              <span className="hidden text-[9px] font-bold uppercase leading-none tracking-wide text-primary sm:block">Activate</span>
              {activationStatus?.latestFee && (() => {
                const feeStatus = activationStatus.latestFee.status
                const active = feeStatus === 'confirmed' && hasActiveBotAccess
                return (
                  <span className={`hidden md:inline-flex rounded-full px-1.5 py-0.5 text-[8px] font-black uppercase leading-none tracking-wide ${active ? 'bg-emerald-400/20 text-emerald-700' : feeStatus === 'rejected' ? 'bg-red-400/20 text-red-700' : 'bg-amber-400/20 text-amber-700'}`}>
                    {feeStatus === 'confirmed' ? active ? 'Active' : 'Expired' : feeStatus === 'rejected' ? 'Rejected' : 'Pending'}
                  </span>
                )
              })()}
            </button>

            {/* User badge */}
            <div className="hidden items-center gap-2 rounded-xl border border-primary/10 bg-card px-3 py-2 sm:flex">
              <div aria-hidden="true" className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">
                {(user.name ?? user.email ?? 'T').charAt(0).toUpperCase()}
              </div>
              <div className="hidden md:block">
                <p className="max-w-[100px] truncate text-xs font-medium leading-none text-foreground">{user.name ?? user.email}</p>
                <p className="mt-0.5 text-[9px] font-semibold leading-none text-primary">TRADER</p>
              </div>
            </div>

            <button
              onClick={handleLogout}
              type="button"
              aria-label="Sign out"
              className="flex min-h-10 items-center gap-1.5 rounded-xl border border-transparent px-2 text-xs font-semibold text-muted-foreground transition-all duration-200 hover:border-border hover:bg-card hover:text-foreground hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:px-3"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:block">Sign Out</span>
            </button>
          </div>
        </div>

        {/* ── Live market ticker bar (mobile + tablet) ── */}
        <div className="lg:hidden border-t border-border/60 bg-card/40 overflow-x-auto scrollbar-none">
          <MarketTicker variant="mobile" />
        </div>

      </header>

      {paperOnly && (
        <div role="status" className="border-b border-primary/20 bg-primary/5 px-4 py-2.5 text-sm text-primary">
          Paper-only preview: this account and its trades use the isolated test database. No exchange orders or transfers can be sent.
        </div>
      )}

      {/* Selected and approved activation status */}
      {activationStatus?.latestFee && (() => {
        const feeStatus = activationStatus.latestFee.status
        const feeAmount = Number(activationStatus.latestFee.amount)
        const planLabel = feeAmount === 4999 ? '12 Month' : feeAmount === 2999 ? '6 Month' : feeAmount === 1999 ? '3 Month' : feeAmount === 999 ? '1 Month' : feeAmount >= 125000 ? '12 Month' : feeAmount >= 85000 ? '6 Month' : feeAmount >= 50000 ? '3 Month' : '1 Month'
        const approved = feeStatus === 'confirmed'
        const active = approved && hasActiveBotAccess
        const expired = approved && !active
        const statusLabel = active ? 'Active' : expired ? 'Expired' : feeStatus === 'rejected' ? 'Action required' : 'Pending review'
        return (
          <button type="button" onClick={() => setActiveTab('activation')} className="w-full border-b border-border/80 bg-card/50 px-4 py-2.5 text-left transition-colors hover:bg-muted/60">
            <div className="mx-auto flex max-w-screen-2xl items-center gap-3">
              <div className={`flex size-8 shrink-0 items-center justify-center rounded-lg border ${active ? 'border-emerald-400/30 bg-emerald-400/10' : feeStatus === 'rejected' ? 'border-red-400/30 bg-red-400/10' : 'border-amber-400/30 bg-amber-400/10'}`}>
                {active ? <CheckCircle2 className="size-4 text-emerald-700" /> : feeStatus === 'rejected' ? <XCircle className="size-4 text-red-700" /> : <Clock className="size-4 text-amber-700" />}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="text-xs font-semibold text-foreground">Bot access</span>
                  <span className={`text-sm font-bold ${active ? 'text-emerald-700' : feeStatus === 'rejected' ? 'text-red-700' : 'text-amber-700'}`}>{statusLabel}</span>
                  <span className="text-xs text-muted-foreground">·</span>
                  <span className="text-xs text-muted-foreground">{planLabel} plan</span>
                </div>
                {approved && activationStatus.remainingDays !== null && <p className="mt-0.5 text-[11px] text-muted-foreground">{expired ? 'Expired' : 'Expires'} {activationStatus.activationExpiresAt ? new Date(activationStatus.activationExpiresAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : 'soon'} <span className="text-muted-foreground">·</span> <span className={active ? 'text-emerald-700' : 'text-amber-700'}>{expired ? 'Renew to restore bot access' : `${activationStatus.remainingDays} days remaining`}</span></p>}
              </div>
              <span className="hidden shrink-0 text-xs font-medium text-muted-foreground sm:block">View activation</span>
            </div>
          </button>
        )
      })()}

      {/* ── Tab Navigation ─────────────────────────���───────������──── */}
      <div className="flex flex-1 flex-col">
        <div className="border-b border-border bg-card/60 px-3 py-3 shadow-sm lg:hidden">
          <div className="mx-auto max-w-screen-2xl">
            <label className="sr-only" htmlFor="trader-workspace-section">Trader workspace section</label>
            <select
              id="trader-workspace-section"
              value={activeTab}
              onChange={event => handleTabChange(event.target.value as Tab)}
              className="h-12 w-full appearance-none rounded-xl border border-border/80 bg-background px-4 text-sm font-semibold text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {TRADER_TAB_GROUPS.map(group => (
                <optgroup key={group.label} label={group.label}>
                  {group.tabs.map(tab => (
                    <option key={tab.key} value={tab.key}>
                      {tab.label}{tab.key === 'funds' && pendingCount > 0 ? ` · ${pendingCount} pending` : ''}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>
        </div>

        <div className="mx-auto flex w-full max-w-screen-2xl flex-1 items-start">
          <aside className={`hidden shrink-0 border-r border-border bg-card/20 transition-[width] duration-200 lg:block ${sidebarCollapsed ? 'w-20' : 'w-64'}`}>
            <nav id="trader-workspace-nav" aria-label="Trader workspace" className="sticky top-16 max-h-[calc(100vh-4rem)] overflow-y-auto px-3 py-4">
              <div className={`mb-5 flex min-h-10 items-center ${sidebarCollapsed ? 'justify-center' : 'justify-between px-2'}`}>
                {!sidebarCollapsed && <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Workspace</span>}
                <button
                  type="button"
                  onClick={() => setSidebarCollapsed(collapsed => !collapsed)}
                  aria-label={sidebarCollapsed ? 'Expand navigation' : 'Collapse navigation'}
                  aria-expanded={!sidebarCollapsed}
                  aria-controls="trader-workspace-nav"
                  title={sidebarCollapsed ? 'Expand navigation' : 'Collapse navigation'}
                  className="flex size-9 items-center justify-center rounded-lg border border-transparent text-muted-foreground hover:border-border hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <ChevronUp aria-hidden="true" className={`size-4 transition-transform duration-200 ${sidebarCollapsed ? 'rotate-90' : '-rotate-90'}`} />
                </button>
              </div>
              {TRADER_TAB_GROUPS.map(group => (
                <section key={group.label} aria-label={group.label} className="mb-5 last:mb-0">
                  {!sidebarCollapsed && <h2 className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">{group.label}</h2>}
                  <div className="flex flex-col gap-1">
                    {group.tabs.map(tab => {
                      const isActive = activeTab === tab.key
                      return (
                        <button
                          key={tab.key}
                          type="button"
                          aria-label={tab.label}
                          aria-pressed={isActive}
                          title={sidebarCollapsed ? tab.label : undefined}
                          onClick={() => handleTabChange(tab.key)}
                          className={`trader-nav-button flex min-h-10 w-full items-center rounded-lg border py-2 text-sm font-medium transition-colors ${sidebarCollapsed ? 'justify-center px-2' : 'gap-3 px-3 text-left'} ${
                            isActive
                              ? 'border-primary/25 bg-primary/10 font-semibold text-primary shadow-sm shadow-black/10'
                              : 'border-transparent text-muted-foreground hover:border-border/80 hover:bg-secondary/80 hover:text-foreground'
                          }`}
                        >
                          <tab.icon aria-hidden="true" className="size-4 shrink-0" />
                          {!sidebarCollapsed && <span className="min-w-0 flex-1 truncate">{tab.label}</span>}
                          {tab.key === 'funds' && pendingCount > 0 && (
                            <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-trading-warning text-[10px] font-bold text-background">
                              {pendingCount}
                            </span>
                          )}
                        </button>
                      )
                    })}
                  </div>
                </section>
              ))}
            </nav>
          </aside>

          <main className="min-w-0 flex-1 px-3 py-4 sm:px-5 sm:py-6 md:px-6 lg:py-7">
        {activeTab !== 'overview' && (
          <div className="mb-6 flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">Trader workspace</p>
              <h1 className="mt-1 text-balance text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">{activeTabLabel}</h1>
            </div>
            <div className="flex items-center gap-2 self-start rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium text-muted-foreground sm:self-auto">
              <span aria-hidden="true" className={`size-1.5 rounded-full ${paperOnly ? 'bg-primary' : 'bg-trading-positive'}`} />
              {paperOnly ? 'Paper environment' : 'Live terminal'}
            </div>
          </div>
        )}
        {activeTab === 'overview' && (
          <div className="flex flex-col gap-4 sm:gap-6">
            <section aria-labelledby="trader-welcome-title" className="trader-overview-enter overflow-hidden rounded-2xl border border-border bg-hero-background text-hero-foreground shadow-xl shadow-black/20">
              <div className="flex flex-col gap-6 p-4 sm:p-6 lg:flex-row lg:items-end lg:justify-between lg:p-8">
                <div className="max-w-2xl">
                  <div className="mb-4 inline-flex items-center gap-2 rounded-md border border-hero-line bg-hero-surface px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-hero-muted">
                    <Activity className="size-3.5 text-brand-primary" aria-hidden="true" />
                    Trader workspace <span className="text-hero-line">/</span> {paperOnly ? 'Paper mode' : 'Live terminal'}
                  </div>
                  <h1 id="trader-welcome-title" className="text-balance text-3xl font-semibold tracking-tight sm:text-5xl">
                    Welcome back, <span className="text-brand-primary">{user.name?.trim().split(/\s+/)[0] || 'trader'}</span>.
                  </h1>
                  <p className="mt-2 max-w-xl text-sm leading-relaxed text-hero-muted sm:mt-3">
                    Your account, strategies, and market signals—organized for a clearer next move.
                  </p>
                  <div className="mt-4 flex flex-wrap items-center gap-2 text-[11px] font-medium text-hero-muted sm:mt-5">
                    <span className="inline-flex items-center gap-2 rounded-full border border-hero-line bg-hero-surface/70 px-2.5 py-1.5">
                      <span aria-hidden="true" className={`size-1.5 rounded-full ${paperOnly ? 'bg-brand-primary' : 'bg-trading-positive'}`} />
                      {paperOnly ? 'Isolated paper environment' : 'Manual live-trading workspace'}
                    </span>
                    <span className="inline-flex items-center gap-2 rounded-full border border-hero-line bg-hero-surface/70 px-2.5 py-1.5">
                      <Shield className="size-3.5" aria-hidden="true" />Orders require your confirmation
                    </span>
                  </div>
                </div>
                <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-row sm:flex-wrap">
                  <Button onClick={startMarketScan} className="col-span-2 min-h-11 w-full bg-brand-primary text-primary-foreground shadow-sm hover:bg-brand-primary/90 sm:col-span-1 sm:w-auto">
                    <Search data-icon="inline-start" />Scan markets
                  </Button>
                  <Button variant="outline" onClick={() => handleTabChange('advanced-tools')} className="min-h-11 w-full border-hero-line bg-hero-surface text-hero-foreground hover:bg-hero-background sm:w-auto">
                    <Gauge data-icon="inline-start" />Advanced tools
                  </Button>
                  <Button variant="outline" onClick={() => handleTabChange('funds')} className="min-h-11 w-full border-hero-line bg-hero-surface text-hero-foreground hover:bg-hero-background sm:w-auto">
                    <PlusCircle data-icon="inline-start" />Add funds
                  </Button>
                </div>
              </div>
              <div role="group" aria-label="Account overview metrics" className="grid grid-cols-1 gap-px border-t border-hero-line bg-hero-line sm:grid-cols-2 xl:grid-cols-4">
                <div className="flex min-h-20 items-center gap-3 bg-hero-surface/80 px-4 py-3 sm:px-5">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-hero-line bg-hero-background"><Wallet className="size-4 text-brand-primary" aria-hidden="true" /></span>
                  <div className="min-w-0"><p className="text-[11px] font-semibold uppercase tracking-wider text-hero-muted">Available balance</p><p className="mt-1.5 truncate font-mono text-lg font-semibold leading-tight tabular-nums">{walletBalance == null ? 'Loading…' : walletBalanceVisible ? `$${walletBalance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '••••••'}</p></div>
                  <button type="button" onClick={() => setWalletBalanceVisible(visible => !visible)} aria-label={walletBalanceVisible ? 'Hide balance' : 'Show balance'} className="ml-auto flex size-9 shrink-0 items-center justify-center rounded-md text-hero-muted hover:bg-hero-background hover:text-hero-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary">
                    {walletBalanceVisible ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
                  </button>
                </div>
                <div className="flex min-h-20 items-center gap-3 bg-hero-surface/80 px-4 py-3 sm:px-5">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-hero-line bg-hero-background"><CircleDollarSign className="size-4 text-brand-primary" aria-hidden="true" /></span>
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-hero-muted">Verified exchange value</p>
                    <p className="mt-1.5 truncate font-mono text-lg font-semibold leading-tight tabular-nums">
                      {portfolioLoading ? 'Loading…' : portfolioMetrics?.totalValueUsdt == null ? '—' : walletBalanceVisible ? `USDT ${portfolioMetrics.totalValueUsdt.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '••••••'}
                    </p>
                    <p className="mt-1 truncate text-[11px] leading-relaxed text-hero-muted">
                      {portfolioError
                        ? 'Balance verification failed'
                        : portfolioMetrics?.status === 'no_accounts'
                          ? 'Connect an exchange account'
                          : portfolioMetrics?.status === 'unavailable'
                            ? 'Unavailable in paper mode'
                            : portfolioMetrics?.status === 'failed'
                              ? 'Could not verify connected accounts'
                              : portfolioMetrics?.status === 'partial'
                                ? `${portfolioMetrics.verifiedAccountCount}/${portfolioMetrics.accountCount} accounts · ${portfolioMetrics.unpricedAssetCount} unpriced · ${portfolioMetrics.failedAccountCount} failed`
                              : portfolioMetrics?.status === 'verified'
                                ? `${portfolioMetrics.verifiedAccountCount} account${portfolioMetrics.verifiedAccountCount === 1 ? '' : 's'} · ${portfolioMetrics.pricedAssetCount} assets marked`
                                : 'Verifying connected balances'}
                    </p>
                  </div>
                  {portfolioMetrics?.asOf && <span className="ml-auto shrink-0 text-[10px] text-hero-muted">{new Date(portfolioMetrics.asOf).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}</span>}
                </div>
                <div className="flex min-h-20 items-center gap-3 bg-hero-surface/80 px-4 py-3 sm:px-5">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-hero-line bg-hero-background"><Bot className="size-4 text-brand-primary" aria-hidden="true" /></span>
                  <div className="min-w-0"><p className="text-[11px] font-semibold uppercase tracking-wider text-hero-muted">Bot access</p><p className="mt-1.5 truncate text-lg font-semibold leading-tight">{hasActiveBotAccess ? 'Active' : activationStatus?.latestFee?.status === 'pending' ? 'Pending review' : activationStatus?.latestFee?.status === 'confirmed' ? 'Expired' : activationStatus?.latestFee?.status === 'rejected' ? 'Action required' : 'Not activated'}</p></div>
                  <button type="button" onClick={() => setActiveTab('activation')} className="ml-auto rounded-md px-2 py-1.5 text-xs font-semibold text-brand-primary hover:bg-hero-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary">Manage</button>
                </div>
                <div className="flex min-h-20 items-center gap-3 bg-hero-surface/80 px-4 py-3 sm:px-5">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-hero-line bg-hero-background"><TrendingUp className="size-4 text-brand-primary" aria-hidden="true" /></span>
                  <div className="min-w-0"><p className="text-[11px] font-semibold uppercase tracking-wider text-hero-muted">Market scan</p><p className="mt-1.5 truncate text-lg font-semibold leading-tight">{hasScanned ? `${opportunities.length} opportunities` : 'Not started'}</p></div>
                  <button type="button" onClick={() => setActiveTab('opportunities')} className="ml-auto rounded-md px-2 py-1.5 text-xs font-semibold text-brand-primary hover:bg-hero-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary">Open</button>
                </div>
              </div>
            </section>

            <div className="trader-overview-enter" style={{ animationDelay: '90ms' }}>
              <MarketTicker variant="overview" />
            </div>

            <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] xl:items-start">
              <div className="min-w-0">
                <TraderOverviewSignals
                  opportunities={opportunities}
                  hasScanned={hasScanned}
                  isLoading={loadingOpps || refreshing}
                  lastUpdated={lastUpdated}
                  onScan={startMarketScan}
                  onOpenMarkets={() => setActiveTab('opportunities')}
                />
              </div>

              <section aria-labelledby="workspace-tools-title" className="trader-overview-enter min-w-0" style={{ animationDelay: '230ms' }}>
                <div className="mb-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">Workspace</p>
                  <h2 id="workspace-tools-title" className="mt-1 text-base font-semibold text-foreground">Quick access</h2>
                </div>
                <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
                  {[
                    { key: 'opportunities' as Tab, title: 'Market opportunities', description: hasScanned ? `${opportunities.length} opportunities · ${lastUpdated ? `updated ${timeAgo(lastUpdated.toISOString())}` : 'scan complete'}` : 'Compare exchange spreads when you scan', icon: TrendingUp, label: 'Markets' },
                    { key: 'technical-analysis' as Tab, title: 'Analysis with AI', description: 'Review charts, market structure, and analysis', icon: BarChart3, label: 'Research' },
                    { key: (hasActiveBotAccess ? 'trading-bot' : 'activation') as Tab, title: hasActiveBotAccess ? 'Trading bots' : 'Bot access', description: hasActiveBotAccess ? 'Your bot tools are available' : 'Review activation and access options', icon: Bot, label: 'Automation' },
                    { key: 'algo-bot-screener' as Tab, title: 'Stock Screener', description: 'Live NSE market lists via Jugaad Data', icon: Search, label: 'Screener' },
                    { key: 'exchanges' as Tab, title: 'Connections', description: 'Manage exchanges and trading bridges', icon: Link2, label: 'Accounts' },
                    { key: 'wallet' as Tab, title: 'Wallet & activity', description: 'Review balance, deposits, and account activity', icon: Wallet, label: 'Funds' },
                    { key: 'trade' as Tab, title: 'Trade tools', description: 'Review and manually confirm orders', icon: ArrowRightLeft, label: 'Execution' },
                  ].map(({ key, title, description, icon: Icon, label }) => (
                    <button key={key} type="button" onClick={() => handleTabChange(key)} className="group flex min-h-28 flex-col items-stretch justify-between gap-4 rounded-xl border border-border bg-card/70 p-4 text-left shadow-sm transition duration-200 hover:border-primary/30 hover:bg-secondary/50 hover:shadow-lg hover:shadow-black/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-32 sm:p-4">
                      <span className="flex w-full items-center justify-between gap-3">
                        <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">{label}</span>
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-secondary text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground"><Icon className="size-4" aria-hidden="true" /></span>
                      </span>
                      <span className="flex w-full items-end justify-between gap-2">
                        <span className="min-w-0"><span className="block font-semibold text-foreground">{title}</span><span className="mt-1 block text-xs leading-relaxed text-muted-foreground">{description}</span></span>
                        <ArrowRightLeft className="mb-0.5 size-4 shrink-0 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-primary" aria-hidden="true" />
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            </div>
          </div>
        )}

        {activeTab === 'advanced-tools' && (
          <Suspense fallback={<TabLoader />}>
            <AdvancedTradingTools userId={user.id} />
          </Suspense>
        )}

        {/* ── TAB: WALLET ───── */}
{activeTab === 'wallet' && (
            <Suspense fallback={<TabLoader />}><TraderWallet /></Suspense>
          )}
          {activeTab === 'activation' && <TraderActivationPage userId={user.id} isActivated={hasActiveBotAccess} />}

        {/* ── TAB: AUTO TRADE ── */}
        {activeTab === 'auto-trade' && (
          <Suspense fallback={<TabLoader />}>
            <AutoTradePlatform />
          </Suspense>
        )}

        {/* ── TAB: TRADING BOTS ── */}
        {activeTab === 'trading-bot' && (
          <Suspense fallback={<TabLoader />}>
                    <TradingBot isActivated={hasActiveBotAccess} />
          </Suspense>
        )}

        {/* ── TAB: ARB BOT ── */}
        {activeTab === 'arb-bot' && (
          <Suspense fallback={<TabLoader />}>
            <ArbitrageBotPanel
              initialOpportunity={sniperOpportunity ?? undefined}
              initialAmountUsd={sniperTradeAmount ?? undefined}
            />
          </Suspense>
        )}

        {activeTab === 'sniper-bot' && (
          <Suspense fallback={<TabLoader />}>
            <TraderSniperBot onTrade={(opportunity, amountUsd) => {
              setSniperOpportunity(opportunity)
              setSniperTradeAmount(amountUsd)
              setActiveTab('arb-bot')
            }} />
          </Suspense>
        )}

        {/* ── TAB: PASSIVE INCOME ── */}
        {activeTab === 'passive-income' && (
          <Suspense fallback={<TabLoader />}>
            <PassiveIncome />
          </Suspense>
        )}

        {activeTab === 'technical-analysis' && (
          <Suspense fallback={<TabLoader />}>
            <TechnicalAnalysisTab />
          </Suspense>
        )}

        {activeTab === 'indian-market-analysis' && (
          <Suspense fallback={<TabLoader />}>
            <TechnicalAnalysisTab marketMode="india" />
          </Suspense>
        )}

        {activeTab === 'algo-bot-screener' && (
          <Suspense fallback={<TabLoader />}>
            <StockScreener />
          </Suspense>
        )}

        {/* ��─ TAB: TRADE OPPORTUNITIES ── */}
        {activeTab === 'opportunities' && (
          <div className="space-y-4">
            {opportunitiesError && (
              <div role="alert" className="flex flex-col gap-3 rounded-xl border border-destructive/25 bg-destructive/10 p-4 text-sm text-destructive sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-2"><AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0" /><p>{opportunitiesError}</p></div>
                <button type="button" onClick={() => void loadOpportunities()} disabled={loadingOpps} className="shrink-0 font-semibold underline underline-offset-4 disabled:opacity-50">Retry scan</button>
              </div>
            )}

            {/* ── NOT YET SCANNED: hero prompt ── */}
            {!hasScanned && !loadingOpps && (
              <section aria-labelledby="market-scan-empty-title" className="overflow-hidden rounded-2xl border border-border bg-card">
                <Empty className="gap-5 border-0 px-5 py-10 sm:gap-6 sm:px-8 sm:py-14">
                  <EmptyHeader className="max-w-xl gap-3">
                    <EmptyMedia variant="icon" className="mb-0 size-14 rounded-2xl border border-primary/20 bg-primary/10 text-primary [&_svg]:size-6">
                      <Activity aria-hidden="true" />
                    </EmptyMedia>
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Ready when you are</p>
                    <EmptyTitle id="market-scan-empty-title" role="heading" aria-level={2} className="text-balance text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                      Scan for price differences
                    </EmptyTitle>
                    <EmptyDescription className="max-w-lg text-sm leading-relaxed text-muted-foreground sm:text-base">
                      Compare available exchange prices and estimated spreads after fees. Each scan is a read-only snapshot; it never places an order.
                    </EmptyDescription>
                  </EmptyHeader>
                  <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2 text-xs font-medium text-muted-foreground">
                    <span>Fetch prices</span>
                    <span aria-hidden="true" className="text-primary">→</span>
                    <span>Compare net spreads</span>
                    <span aria-hidden="true" className="text-primary">→</span>
                    <span>Review opportunities</span>
                  </div>
                  <EmptyContent className="gap-3">
                    <Button
                      type="button"
                      onClick={() => void loadOpportunities()}
                      size="lg"
                      className="min-h-12 rounded-xl px-6 font-semibold"
                    >
                      <Search data-icon="inline-start" aria-hidden="true" />
                      Scan markets
                    </Button>
                    <p className="text-xs text-muted-foreground">On-demand only · Run again anytime for a fresh snapshot</p>
                  </EmptyContent>
                </Empty>
              </section>
            )}

            {/* ── SCANNING LOADER ── */}
            {loadingOpps && (
              <div className="flex flex-col items-center justify-center py-20 gap-5">
                <div className="relative w-16 h-16">
                  <div className="absolute inset-0 rounded-full border-2 border-amber-500/20" />
                  <div className="absolute inset-0 rounded-full border-2 border-transparent border-t-amber-400 animate-spin" />
                  <div className="absolute inset-2 rounded-full border-2 border-transparent border-t-amber-500/40 animate-spin" style={{ animationDirection: 'reverse', animationDuration: '0.8s' }} />
                  <div className="absolute inset-0 flex items-center justify-center">
                    <Activity className="w-5 h-5 text-amber-700" />
                  </div>
                </div>
                <div className="text-center">
                  <p className="text-foreground font-semibold">Scanning Markets...</p>
                  <p className="text-muted-foreground text-sm mt-1">Fetching live prices from 12+ exchanges</p>
                </div>
              </div>
            )}

            {/* ── RESULTS (only shown after a scan completes) ── */}
            {hasScanned && !loadingOpps && (
              <>
                {/* Stats bar */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
                  {[
                    {
                      label: 'Opportunities',
                      value: stats.total.toLocaleString(),
                      sub: 'matching this scan',
                      icon: TrendingUp,
                      accent: 'text-primary',
                      glow: 'shadow-primary/10',
                      border: 'border-primary/15',
                    },
                    {
                      label: 'Avg Net Profit',
                      value: `${stats.avgProfit.toFixed(2)}%`,
                      sub: 'after estimated fees',
                      icon: BarChart3,
                      accent: 'text-emerald-700',
                      glow: 'shadow-emerald-500/10',
                      border: 'border-emerald-500/15',
                    },
                    {
                      label: 'Best Net Profit',
                      value: `${stats.topProfit.toFixed(2)}%`,
                      sub: 'after estimated fees',
                      icon: Zap,
                      accent: 'text-primary',
                      glow: 'shadow-primary/10',
                      border: 'border-primary/15',
                    },
                    {
                      label: 'Est. $1k Return',
                      value: `+$${((stats.topProfit / 100) * 1000).toFixed(2)}`,
                      sub: 'before slippage',
                      icon: Sparkles,
                      accent: 'text-emerald-700',
                      glow: 'shadow-emerald-500/10',
                      border: 'border-emerald-500/15',
                    },
                  ].map(({ label, value, sub, icon: Icon, accent, glow, border }) => (
                    <div key={label} className={`relative overflow-hidden rounded-xl border bg-card p-3 shadow-lg sm:p-4 ${border} ${glow}`}>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-muted-foreground text-[10px] sm:text-xs font-medium uppercase tracking-wider leading-none">{label}</p>
                          <p className={`${accent} font-bold text-xl sm:text-2xl font-mono mt-1.5 leading-none`}>{value}</p>
                          <p className="text-muted-foreground text-[10px] mt-1">{sub}</p>
                        </div>
                        <div className={`p-1.5 rounded-lg bg-muted/80 shrink-0`}>
                          <Icon className={`w-4 h-4 ${accent}`} />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                <p className="-mt-2 text-xs leading-relaxed text-muted-foreground">
                  Estimates are indicative only; fees, liquidity, price movement, and execution delays can change realized results.
                </p>

                {/* AI Advisor Banner */}
                <button
                  type="button"
                  onClick={() => setShowAiModal(true)}
                  className="group flex w-full items-center gap-3 rounded-xl border border-primary/20 bg-primary/5 px-4 py-3 text-left transition-colors hover:border-primary/40 hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-primary/20 bg-primary/10 text-primary">
                    <Bot aria-hidden="true" className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold leading-none text-foreground">AI arbitrage advisor</span>
                    <span className="mt-1 block truncate text-xs text-muted-foreground">
                      Analyze {opportunities.length} scanned opportunities and compare estimated returns
                    </span>
                  </span>
                  <span className="shrink-0 rounded-lg bg-primary px-3 py-2 text-xs font-bold text-primary-foreground transition-colors group-hover:bg-primary/90">
                    <span className="inline-flex items-center gap-1.5"><Sparkles aria-hidden="true" className="size-3" />Ask AI</span>
                  </span>
                </button>

                {/* Search + Rescan toolbar */}
                <div className="flex items-center gap-2 flex-wrap">
                  <div className="relative min-w-0 flex-1">
                    <Search aria-hidden="true" className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <label className="sr-only" htmlFor="market-scanner-search">Search opportunities</label>
                    <input
                      id="market-scanner-search"
                      type="search"
                      value={searchQuery}
                      onChange={e => { setSearchQuery(e.target.value); setOppPage(0) }}
                      placeholder="Search coin or exchange..."
                      className="w-full rounded-lg border border-border bg-card py-2 pl-9 pr-4 text-sm text-foreground placeholder-muted-foreground transition-colors focus:border-primary/50 focus:outline-none focus:ring-2 focus:ring-primary/20"
                    />
                  </div>
                  <button
                    type="button"
                    aria-label={`Filters${activeFilterCount > 0 ? `, ${activeFilterCount} active` : ''}`}
                    aria-expanded={showFilters}
                    aria-controls="market-scanner-filters"
                    onClick={() => setShowFilters(!showFilters)}
                    className={`flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${
                      showFilters || activeFilterCount > 0
                        ? 'border-primary/40 bg-primary/10 text-primary'
                        : 'border-border bg-card text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <Filter aria-hidden="true" className="size-4" />
                    <span className="hidden sm:inline">Filters</span>
                    {activeFilterCount > 0 && <span className="flex size-5 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">{activeFilterCount}</span>}
                  </button>
                  <button
                    type="button"
                    onClick={() => loadOpportunities(false)}
                    disabled={refreshing || loadingOpps}
                    className="flex shrink-0 items-center gap-1.5 rounded-lg border border-primary/25 bg-primary/10 px-3 py-2 text-sm font-medium text-primary transition-colors hover:border-primary/40 hover:bg-primary/15 disabled:opacity-50"
                  >
                    <RefreshCw aria-hidden="true" className={`size-4 ${refreshing ? 'animate-spin' : ''}`} />
                    <span className="hidden sm:inline">Rescan</span>
                  </button>
                  {activeFilterCount > 0 && (
                    <button
                      onClick={() => { setSearchQuery(''); setMinProfit(0); setSelectedBuyExchanges([]); setSelectedSellExchanges([]); setSelectedRisks([]); setMinVolume(0); setOppPage(0) }}
                      className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors shrink-0"
                    >
                      <X className="w-3.5 h-3.5" /> Clear
                    </button>
                  )}
                </div>
                {lastUpdated && (
                  <p className="text-muted-foreground text-xs" aria-live="polite">
                    Scan snapshot · {lastUpdated.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                  </p>
                )}

                {showFilters && (
              <Card id="market-scanner-filters" aria-label="Market opportunity filters" className="space-y-4 border-border bg-card p-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                  {/* Min Net Profit */}
                  <div>
                    <label className="text-xs text-muted-foreground mb-1.5 block font-medium">Min Net Profit %</label>
                    <input
                      type="number"
                      min="0"
                      step="0.1"
                      value={minProfit}
                      onChange={e => { setMinProfit(parseFloat(e.target.value) || 0); setOppPage(0) }}
                      className="w-full px-3 py-2 bg-muted border border-border text-foreground rounded-lg text-sm focus:outline-none focus:border-amber-500/50"
                      placeholder="0.0"
                    />
                  </div>

                  {/* Risk Level */}
                  <div>
                    <label className="text-xs text-muted-foreground mb-1.5 block font-medium">Risk Level</label>
                    <div className="flex gap-1.5">
                      {['Low', 'Medium', 'High'].map(risk => (
                        <button
                          key={risk}
                          onClick={() => {
                            setSelectedRisks(prev =>
                              prev.includes(risk)
                                ? prev.filter(r => r !== risk)
                                : [...prev, risk]
                            )
                            setOppPage(0)
                          }}
                          className={`flex-1 px-2.5 py-1.5 rounded text-xs font-medium transition-colors ${
                            selectedRisks.includes(risk)
                              ? risk === 'Low'
                                ? 'bg-green-500/30 border border-green-500/50 text-green-700'
                                : risk === 'Medium'
                                  ? 'bg-amber-500/30 border border-amber-500/50 text-amber-700'
                                  : 'bg-red-500/30 border border-red-500/50 text-red-700'
                              : 'bg-muted border border-border text-muted-foreground hover:text-foreground'
                          }`}
                        >
                          {risk}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Min Volume */}
                  <div>
                    <label className="text-xs text-muted-foreground mb-1.5 block font-medium">Min Volume 24h</label>
                    <select
                      value={minVolume}
                      onChange={e => { setMinVolume(parseFloat(e.target.value) || 0); setOppPage(0) }}
                      className="w-full px-3 py-2 bg-muted border border-border text-foreground rounded-lg text-sm focus:outline-none focus:border-amber-500/50"
                    >
                      <option value="0">Any</option>
                      <option value="1000000">$1M+</option>
                      <option value="5000000">$5M+</option>
                      <option value="10000000">$10M+</option>
                      <option value="50000000">$50M+</option>
                      <option value="100000000">$100M+</option>
                    </select>
                  </div>

                  {/* Buy Exchange */}
                  <div>
                    <p className="mb-1.5 text-xs font-medium text-muted-foreground">Buy from</p>
                    <div role="group" aria-label="Filter by buy exchange" className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto rounded-lg border border-border bg-background/40 p-2">
                      {['Binance', 'OKX', 'Bybit', 'Gate.io', 'MEXC', 'HTX', 'Kraken', 'Coinbase', 'Gemini', 'Crypto.com', 'BingX'].map(exchange => {
                        const selected = selectedBuyExchanges.includes(exchange)
                        return (
                          <button
                            key={exchange}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => {
                              setSelectedBuyExchanges(prev => selected ? prev.filter(item => item !== exchange) : [...prev, exchange])
                              setOppPage(0)
                            }}
                            className={`rounded-md border px-2 py-1 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${selected ? 'border-primary/50 bg-primary/15 text-primary' : 'border-transparent bg-muted text-muted-foreground hover:border-border hover:text-foreground'}`}
                          >
                            {exchange}
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  {/* Sell Exchange */}
                  <div>
                    <p className="mb-1.5 text-xs font-medium text-muted-foreground">Sell to</p>
                    <div role="group" aria-label="Filter by sell exchange" className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto rounded-lg border border-border bg-background/40 p-2">
                      {['Binance', 'OKX', 'Bybit', 'Gate.io', 'MEXC', 'HTX', 'Kraken', 'Coinbase', 'Gemini', 'Crypto.com', 'BingX'].map(exchange => {
                        const selected = selectedSellExchanges.includes(exchange)
                        return (
                          <button
                            key={exchange}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => {
                              setSelectedSellExchanges(prev => selected ? prev.filter(item => item !== exchange) : [...prev, exchange])
                              setOppPage(0)
                            }}
                            className={`rounded-md border px-2 py-1 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${selected ? 'border-primary/50 bg-primary/15 text-primary' : 'border-transparent bg-muted text-muted-foreground hover:border-border hover:text-foreground'}`}
                          >
                            {exchange}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                </div>
              </Card>
            )}

            {/* Opportunities Table */}
            <Card className="bg-card border-border overflow-hidden">
              <div className="px-5 py-4 border-b border-border flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <Activity className="w-4 h-4 text-amber-700" />
                  <span className="text-foreground font-semibold">Arbitrage opportunities</span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-primary/10 px-2 py-0.5">
                    <span className="size-1.5 rounded-full bg-primary" />
                    <span className="text-xs font-semibold text-primary">SCAN SNAPSHOT</span>
                  </span>
                </div>
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <span aria-live="polite">{filtered.length} matches</span>
                  {activeFilterCount > 0 && <span className="text-muted-foreground">of {opportunities.length}</span>}
                </div>
              </div>

              {filtered.length === 0 && !loadingOpps && (
                <div role="status" className="flex flex-col items-center gap-3 px-5 py-12 text-center">
                  <span className="flex size-11 items-center justify-center rounded-xl border border-border bg-background text-muted-foreground">
                    <Search aria-hidden="true" className="size-5" />
                  </span>
                  <div>
                    <p className="font-semibold text-foreground">{activeFilterCount > 0 ? 'No matches for these filters' : 'No opportunities in this scan'}</p>
                    <p className="mt-1 max-w-sm text-sm leading-relaxed text-muted-foreground">
                      {activeFilterCount > 0 ? 'Try widening your search or clearing a filter to see more results.' : 'Try scanning again later to compare the latest available market prices.'}
                    </p>
                  </div>
                  {activeFilterCount > 0 && (
                    <button
                      type="button"
                      onClick={() => { setSearchQuery(''); setMinProfit(0); setSelectedBuyExchanges([]); setSelectedSellExchanges([]); setSelectedRisks([]); setMinVolume(0); setOppPage(0) }}
                      className="rounded-lg border border-primary/30 px-3 py-2 text-sm font-medium text-primary transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      Clear all filters
                    </button>
                  )}
                </div>
              )}

              {loadingOpps ? (
                <div className="p-12 text-center">
                  <RefreshCw className="w-7 h-7 text-amber-700 animate-spin mx-auto mb-3" />
                  <p className="text-muted-foreground">Scanning exchanges...</p>
                </div>
              ) : (
                <>
                  {/* Desktop table */}
                  <div className={filtered.length > 0 ? 'hidden md:block overflow-x-auto' : 'hidden'}>
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-border bg-background/40">
                          {([
                            { label: 'Symbol', key: 'symbol' as SortKey },
                            { label: 'Buy Exchange', key: null },
                            { label: 'Buy Price', key: null },
                            { label: 'Sell Exchange', key: null },
                            { label: 'Sell Price', key: null },
                            { label: 'Spread', key: 'spread' as SortKey },
                            { label: 'Net Profit %', key: 'netProfit' as SortKey },
                            { label: '$ / $1k', key: null },
                            { label: 'Volume 24h', key: 'volume24h' as SortKey },
                            { label: 'Risk', key: null },
                            { label: 'Detected', key: null },
                          ]).map(({ label, key }) => (
                            <th key={label} className="px-4 py-3 text-left">
                              {key ? (
                                <button
                                  onClick={() => handleSort(key)}
                                  className="flex items-center gap-1 text-muted-foreground hover:text-foreground text-xs uppercase tracking-wider font-semibold transition-colors"
                                >
                                  {label}
                                  <span className="flex flex-col -space-y-0.5">
                                    <ChevronUp className={`w-3 h-3 ${sortKey === key && sortDir === 'asc' ? 'text-amber-700' : 'text-foreground'}`} />
                                    <ChevronDown className={`w-3 h-3 ${sortKey === key && sortDir === 'desc' ? 'text-amber-700' : 'text-foreground'}`} />
                                  </span>
                                </button>
                              ) : (
                                <span className="text-muted-foreground text-xs uppercase tracking-wider font-semibold">{label}</span>
                              )}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {paginated.map((opp, i) => {
                          const riskColor = opp.risk === 'Low' ? 'text-green-700 bg-green-400/10' : opp.risk === 'Medium' ? 'text-amber-700 bg-amber-400/10' : 'text-red-700 bg-red-400/10'
                          const RiskIcon = opp.risk === 'Low' ? Shield : AlertTriangle
                          return (
                            <tr key={opp.id} className={`border-b border-border/60 hover:bg-muted/30 transition-colors ${i % 2 === 0 ? '' : 'bg-card/30'}`}>
                              <td className="px-4 py-3">
                                <div className="flex items-center gap-2">
                                  <span className="font-bold text-foreground">{opp.symbol}</span>
                                  <span className="px-1.5 py-0.5 rounded text-xs font-medium bg-muted text-muted-foreground">
                                    {opp.category.toUpperCase()}
                                  </span>
                                </div>
                              </td>
                              <td className="px-4 py-3 text-foreground font-medium">{opp.buyExchange}</td>
                              <td className="px-4 py-3 text-muted-foreground font-mono text-xs">{formatPrice(opp.buyPrice)}</td>
                              <td className="px-4 py-3 text-foreground font-medium">{opp.sellExchange}</td>
                              <td className="px-4 py-3 text-muted-foreground font-mono text-xs">{formatPrice(opp.sellPrice)}</td>
                              <td className="px-4 py-3 text-right"><span className="text-primary font-semibold">{opp.spread.toFixed(2)}%</span></td>
                              <td className="px-4 py-3 text-right"><span className="text-green-700 font-bold">{opp.netProfit.toFixed(2)}%</span></td>
                              <td className="px-4 py-3 text-right">
                                <span className="text-amber-700 font-bold text-sm">
                                  +${((opp.netProfit / 100) * 1000).toFixed(2)}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-right text-muted-foreground text-xs">{formatVolume(opp.volume24h)}</td>
                              <td className="px-4 py-3">
                                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${riskColor}`}>
                                  <RiskIcon className="w-3 h-3" />{opp.risk}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-muted-foreground text-xs whitespace-nowrap">{timeAgo(opp.detectedAt)}</td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile cards */}
                  <div className={filtered.length > 0 ? 'md:hidden divide-y divide-border' : 'hidden'}>
                    {paginated.map(opp => {
                      const riskColor = opp.risk === 'Low' ? 'text-green-700 bg-green-400/10 border-green-400/20' : opp.risk === 'Medium' ? 'text-amber-700 bg-amber-400/10 border-amber-400/20' : 'text-red-700 bg-red-400/10 border-red-400/20'
                      const RiskIcon = opp.risk === 'Low' ? Shield : AlertTriangle
                      return (
                        <div key={opp.id} className="p-4 space-y-3">
                          {/* Top row: symbol + profit */}
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-foreground text-base">{opp.symbol}</span>
                              <span className="px-1.5 py-0.5 rounded text-xs font-medium bg-muted text-muted-foreground">{opp.category.toUpperCase()}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border ${riskColor}`}>
                                <RiskIcon className="w-3 h-3" />{opp.risk}
                              </span>
                              <span className="text-green-700 font-black text-base">{opp.netProfit.toFixed(2)}%</span>
                            </div>
                          </div>
                          {/* Exchange route */}
                          <div className="flex items-center gap-2 text-xs">
                            <div className="flex-1 bg-muted rounded-lg px-3 py-2">
                              <p className="text-muted-foreground mb-0.5">Buy on</p>
                              <p className="text-foreground font-semibold">{opp.buyExchange}</p>
                              <p className="text-muted-foreground font-mono">{formatPrice(opp.buyPrice)}</p>
                            </div>
                            <ArrowRightLeft className="w-4 h-4 text-amber-700 shrink-0" />
                            <div className="flex-1 bg-muted rounded-lg px-3 py-2">
                              <p className="text-muted-foreground mb-0.5">Sell on</p>
                              <p className="text-foreground font-semibold">{opp.sellExchange}</p>
                              <p className="text-muted-foreground font-mono">{formatPrice(opp.sellPrice)}</p>
                            </div>
                          </div>
                          {/* Stats row */}
                          <div className="flex gap-3 text-xs">
                            <div className="flex-1 text-center">
                              <p className="text-muted-foreground">Spread</p>
                              <p className="text-primary font-semibold">{opp.spread.toFixed(2)}%</p>
                            </div>
                            <div className="flex-1 text-center">
                              <p className="text-muted-foreground">$ / $1k</p>
                              <p className="text-amber-700 font-bold">+${((opp.netProfit / 100) * 1000).toFixed(2)}</p>
                            </div>
                            <div className="flex-1 text-center">
                              <p className="text-muted-foreground">Volume</p>
                              <p className="text-foreground font-medium">{formatVolume(opp.volume24h)}</p>
                            </div>
                            <div className="flex-1 text-center">
                              <p className="text-muted-foreground">Detected</p>
                              <p className="text-muted-foreground">{timeAgo(opp.detectedAt)}</p>
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>

                  {/* Pagination */}
                  {totalPages > 1 && (
                    <div className="px-4 sm:px-5 py-3 border-t border-border flex items-center justify-between">
                      <span className="text-muted-foreground text-sm">
                        Page {oppPage + 1} of {totalPages}
                      </span>
                      <div className="flex gap-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={oppPage === 0}
                          onClick={() => setOppPage(p => p - 1)}
                          className="text-muted-foreground hover:text-foreground border border-border hover:bg-muted"
                        >
                          Prev
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={oppPage >= totalPages - 1}
                          onClick={() => setOppPage(p => p + 1)}
                          className="text-muted-foreground hover:text-foreground border border-border hover:bg-muted"
                        >
                          Next
                        </Button>
                      </div>
                    </div>
                  )}
                </>
              )}
                </Card>
              </>
            )}
          </div>
        )}

        {/* ── TAB: EXCHANGES ── */}
        {activeTab === 'exchanges' && (
          <Suspense fallback={<TabLoader />}>
            <div className="space-y-6">
              <ExchangeConnectionManager />
              {!paperOnly && <MetaTraderBridgeManager />}
            </div>
          </Suspense>
        )}

        {/* ── TAB: TRADE & TRANSFER ── */}
        {activeTab === 'trade' && (
          <Suspense fallback={<TabLoader />}>
            <div className="space-y-6">
              <TradeExecutionPanel />
            </div>
          </Suspense>
        )}

        {/* ── TAB: FUNDS & DEPOSITS ── */}
        {activeTab === 'funds' && (
          <div className="space-y-4 sm:space-y-6">
            {/* Funds summary */}
            <div className="grid grid-cols-3 gap-2 sm:gap-4">
              {[
                {
                  label: 'Total Deposited',
                  value: `$${confirmedTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
                  icon: CheckCircle2,
                  accent: 'text-emerald-700',
                  border: 'border-emerald-500/15',
                  sub: 'confirmed funds',
                },
                {
                  label: 'Pending Review',
                  value: pendingCount.toString(),
                  icon: Clock,
                  accent: 'text-amber-700',
                  border: 'border-amber-500/15',
                  sub: 'awaiting admin',
                },
                {
                  label: 'Total Requests',
                  value: fundRequests.length.toString(),
                  icon: Wallet,
                  accent: 'text-foreground',
                  border: 'border-border',
                  sub: 'all time',
                },
              ].map(({ label, value, icon: Icon, accent, border, sub }) => (
                <div key={label} className={`bg-card rounded-xl border ${border} p-3 sm:p-4`}>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-muted-foreground text-[10px] font-medium uppercase tracking-wider">{label}</p>
                      <p className={`${accent} font-bold text-xl sm:text-2xl font-mono mt-1 leading-none`}>{value}</p>
                      <p className="text-muted-foreground text-[10px] mt-1">{sub}</p>
                    </div>
                    <div className="p-1.5 rounded-lg bg-muted/80 shrink-0">
                      <Icon className={`w-4 h-4 ${accent}`} />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
              {/* ─── Deposit Form ─── */}
              <div className="space-y-4">
                <h2 className="text-foreground font-bold text-lg flex items-center gap-2">
                  <PlusCircle className="w-5 h-5 text-amber-700" />
                  Add Funds (USDT)
                </h2>
                {fundsError && (
                  <div role="alert" className="flex flex-col gap-3 rounded-xl border border-destructive/25 bg-destructive/10 p-4 text-sm text-destructive sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-start gap-2"><AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0" /><p>{fundsError}</p></div>
                    <button type="button" onClick={() => void loadFunds()} disabled={loadingFunds} className="shrink-0 font-semibold underline underline-offset-4 disabled:opacity-50">Retry</button>
                  </div>
                )}

                {loadingFunds ? (
                  <Card className="bg-card border-border p-8 text-center text-muted-foreground">
                    <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-amber-700" />
                    Loading deposit addresses...
                  </Card>
                ) : configuredNetworks.length === 0 ? (
                  <Card className="bg-card border-border p-8 text-center">
                    <Wallet className="w-10 h-10 text-foreground mx-auto mb-3" />
                    <p className="text-muted-foreground font-medium">No deposit networks configured</p>
                    <p className="text-muted-foreground text-sm mt-1">Please contact the admin to set up deposit addresses.</p>
                  </Card>
                ) : (
                  <Card className="bg-card border-border p-5 space-y-5">
                    {/* Step 1: Choose network */}
                    <div>
                      <label className="text-foreground text-xs font-semibold uppercase tracking-wider mb-3 block">
                        Step 1 — Select Network
                      </label>
                      <div className="grid grid-cols-3 gap-3">
                        {(['TRC20', 'BEP20', 'ERC20'] as Network[]).map(network => {
                          const meta = NETWORK_META[network]
                          const available = configuredNetworks.includes(network)
                          const selected = selectedNetwork === network
                          return (
                            <button
                              key={network}
                              disabled={!available}
                              onClick={() => setSelectedNetwork(selected ? null : network)}
                              className={`flex flex-col items-center gap-2 p-3 rounded-xl border-2 transition-all ${
                                !available
                                  ? 'border-border opacity-30 cursor-not-allowed'
                                  : selected
                                    ? `${meta.border} ${meta.bg}`
                                    : 'border-border hover:border-border'
                              }`}
                            >
                              <span className={`text-sm font-bold ${selected ? meta.color : 'text-foreground'}`}>{network}</span>
                              <span className="text-xs text-muted-foreground text-center leading-tight">{meta.chain}</span>
                              {!available && <span className="text-xs text-muted-foreground">Not set</span>}
                            </button>
                          )
                        })}
                      </div>
                    </div>

                    {/* Step 2: Show address */}
                    {selectedNetwork && selectedAddressData && (
                      <div>
                        <label className="text-foreground text-xs font-semibold uppercase tracking-wider mb-3 block">
                          Step 2 — Send USDT to this address
                        </label>
                        <div className={`p-4 rounded-xl border ${NETWORK_META[selectedNetwork].border} ${NETWORK_META[selectedNetwork].bg} space-y-2`}>
                          <div className="flex items-center justify-between gap-2">
                            <span className={`text-xs font-bold uppercase ${NETWORK_META[selectedNetwork].color}`}>
                              USDT {selectedNetwork} Address
                            </span>
                            <CopyButton text={selectedAddressData.address} />
                          </div>
                          <p className={`font-mono text-sm break-all ${NETWORK_META[selectedNetwork].color}`}>
                            {selectedAddressData.address}
                          </p>
                          {selectedAddressData.label && (
                            <p className="text-muted-foreground text-xs">{selectedAddressData.label}</p>
                          )}
                        </div>
                        <p className="text-muted-foreground text-xs mt-2">
                          Only send USDT on the {selectedNetwork} network. Sending other tokens may result in permanent loss.
                        </p>
                      </div>
                    )}

                    {/* Step 3: Enter amount + tx hash */}
                    {selectedNetwork && (
                      <div className="space-y-4">
                        <label className="text-foreground text-xs font-semibold uppercase tracking-wider block">
                          Step 3 — Confirm Your Deposit
                        </label>
                        <div>
                          <label className="text-muted-foreground text-xs mb-1.5 block">Amount (USDT) <span className="text-red-700">*</span></label>
                          <div className="relative">
                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground font-medium">$</span>
                            <input
                              type="number"
                              min="1"
                              step="0.01"
                              value={amount}
                              onChange={e => setAmount(e.target.value)}
                              placeholder="0.00"
                              className="w-full pl-7 pr-4 py-2.5 bg-muted border border-border rounded-lg text-foreground placeholder-muted-foreground focus:outline-none focus:border-amber-500/50 transition-colors"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="text-muted-foreground text-xs mb-1.5 block">Transaction Hash <span className="text-muted-foreground">(optional)</span></label>
                          <input
                            type="text"
                            value={txHash}
                            onChange={e => setTxHash(e.target.value)}
                            placeholder="0x... or TXID from your wallet"
                            className="w-full px-4 py-2.5 bg-muted border border-border rounded-lg text-foreground placeholder-muted-foreground font-mono text-xs focus:outline-none focus:border-amber-500/50 transition-colors"
                          />
                        </div>

                        {submitError && (
                          <p className="text-red-700 text-sm bg-red-400/10 border border-red-400/20 rounded-lg px-3 py-2">{submitError}</p>
                        )}
                        {submitSuccess && (
                          <p className="text-green-700 text-sm bg-green-400/10 border border-green-400/20 rounded-lg px-3 py-2 flex items-center gap-2">
                            <CheckCircle2 className="w-4 h-4" />
                            Deposit request submitted! Admin will review shortly.
                          </p>
                        )}

                        <Button
                          onClick={handleSubmitDeposit}
                          disabled={submitting || !amount || parseFloat(amount) <= 0}
                          className="w-full bg-amber-500 hover:bg-amber-600 text-black font-bold h-11 text-base"
                        >
                          {submitting ? 'Submitting...' : 'Submit Deposit Request'}
                        </Button>
                      </div>
                    )}
                  </Card>
                )}
              </div>

              {/* ─── Deposit History ─── */}
              <div className="space-y-4">
                <h2 className="text-foreground font-bold text-lg flex items-center gap-2">
                  <Clock className="w-5 h-5 text-amber-700" />
                  Deposit History
                </h2>
                <Card className="bg-card border-border overflow-hidden">
                  {loadingFunds ? (
                    <div className="p-8 text-center text-muted-foreground">Loading history...</div>
                  ) : fundRequests.length === 0 ? (
                    <div className="p-10 text-center">
                      <Clock className="w-10 h-10 text-foreground mx-auto mb-3" />
                      <p className="text-muted-foreground">No deposit requests yet.</p>
                    </div>
                  ) : (
                    <div className="divide-y divide-border">
                      {fundRequests.map(req => {
                        const status = req.status as keyof typeof STATUS_META
                        const meta = STATUS_META[status] ?? STATUS_META.pending
                        const StatusIcon = meta.icon
                        const networkMeta = NETWORK_META[req.network as Network]
                        return (
                          <div key={req.id} className="p-4 hover:bg-muted/30 transition-colors">
                            <div className="flex items-start justify-between gap-4">
                              <div className="flex items-center gap-3 min-w-0">
                                <div className={`p-2 rounded-lg border ${meta.bg} flex-shrink-0`}>
                                  <StatusIcon className={`w-4 h-4 ${meta.color}`} />
                                </div>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="text-foreground font-bold text-base">
                                      ${parseFloat(req.amount as string).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USDT
                                    </span>
                                    <span className={`px-1.5 py-0.5 rounded text-xs font-bold border ${networkMeta?.border ?? ''} ${networkMeta?.color ?? 'text-muted-foreground'} ${networkMeta?.bg ?? ''}`}>
                                      {req.network}
                                    </span>
                                  </div>
                                  {req.txHash && (
                                    <p className="text-muted-foreground text-xs font-mono mt-0.5 truncate" title={req.txHash}>
                                      TX: {req.txHash.slice(0, 24)}...
                                    </p>
                                  )}
                                  <p className="text-muted-foreground text-xs mt-0.5">
                                    {new Date(req.createdAt as string | Date).toLocaleString('en-US')}
                                  </p>
                                  {req.note && (
                                    <p className="text-muted-foreground text-xs mt-1 italic">&quot;{req.note}&quot;</p>
                                  )}
                                </div>
                              </div>
                              <span className={`flex-shrink-0 px-2 py-1 rounded-lg text-xs font-semibold border ${meta.bg} ${meta.color}`}>
                                {meta.label}
                              </span>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </Card>
              </div>
            </div>
          </div>
        )}
          </main>
        </div>
      </div>
    </div>
  )
}
