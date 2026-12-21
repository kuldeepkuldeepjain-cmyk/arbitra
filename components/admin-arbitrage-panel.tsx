'use client'

import { useState, useEffect, useCallback, useMemo, memo } from 'react'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import type {
  AdminLivePrice, AdminArbitrageOpp, ExchangeStatus, TransferRoute,
  ExchangeApiKey, AiArbitrageStrategy, ExchangeBalance, BotConfig,
  BotAnalytics, RiskFilterResult, TransferResult,
} from '@/lib/types/arbitrage-types'
import { SniperBotTab } from '@/components/sniper-bot-tab'
import { SUPPORTED_EXCHANGES } from '@/lib/exchange-constants'
import {
  Activity, RefreshCw, CheckCircle2, XCircle, Wifi, WifiOff,
  Zap, Settings, Key, Plus, Trash2, Eye, EyeOff, TestTube2,
  DollarSign, TrendingUp, BarChart3, Send, Loader2, AlertTriangle,
  ChevronDown, ArrowRight, Brain, Shield, Play, Pause, ToggleLeft, ToggleRight,
  Network, Wallet, BarChart2, Bot, List, Cpu, Clock, Globe, Users,
} from 'lucide-react'
// Single barrel — stable Turbopack chunk across rebuilds
import {
  adminFetchLivePrices, testExchangeConnection, testAllExchanges,
  getExchangeApiKeys, saveExchangeApiKey, toggleExchangeEnabled, deleteExchangeApiKey,
  generateAiArbitrageStrategy, getSavedAiStrategy, getTransferRoutes,
  getExchangeBalances, executeExchangeTransfer, getTransferHistory,
  getBotConfig, saveBotConfig, getBotAnalytics, executeBotTrade, evaluateRiskFilters,
  adminGetTradersWithExchanges, adminTestTraderExchange, adminFetchTraderBalance,
} from '@/app/actions/admin-actions'

// Direct function references — no dynamic import wrapper needed
const loadActions = () => Promise.resolve({
  adminFetchLivePrices, testExchangeConnection, testAllExchanges,
  getExchangeApiKeys, saveExchangeApiKey, toggleExchangeEnabled, deleteExchangeApiKey,
  generateAiArbitrageStrategy, getSavedAiStrategy, getTransferRoutes,
  getExchangeBalances, executeExchangeTransfer, getTransferHistory,
  getBotConfig, saveBotConfig, getBotAnalytics, executeBotTrade, evaluateRiskFilters,
})

// ── Inline net-profit calculator (duplicated from server for client preview) ─
const _EXFEE: Record<string, number> = {
  binance: 0.1, okx: 0.08, bybit: 0.1, kucoin: 0.1, kraken: 0.16, coinbase: 0.6,
  htx: 0.2, bitfinex: 0.2, gateio: 0.2, gemini: 0.35, cryptocom: 0.075,
}
const _WDFEE: Record<string, Record<string, number>> = {
  USDT: { binance: 1, kucoin: 1, bybit: 1, okx: 1, kraken: 2, default: 1.5 },
  default: { default: 2 },
}
const _NETFEE: Record<string, number> = { TRC20: 1, BEP20: 0.5, ERC20: 5, SOL: 0.01, BTC: 3, default: 2 }
const _BESTNET: Record<string, string> = { USDT: 'TRC20', BTC: 'BTC', ETH: 'ERC20', BNB: 'BEP20', SOL: 'SOL', default: 'BEP20' }
const _XFERTIME: Record<string, number> = { TRC20: 2, BEP20: 3, ERC20: 8, SOL: 1, BTC: 30, default: 5 }

interface NetProfitBreakdown {
  tradingFeeBuy: number; tradingFeeSell: number; withdrawalFee: number
  networkFee: number; estimatedSlippage: number; safetyBuffer: number
  grossProfit: number; totalCosts: number; netProfit: number
  grossProfitPct: number; netProfitPct: number
}

function calcNetProfit(
  symbol: string, buyExchange: string, sellExchange: string,
  buyPrice: number, sellPrice: number, tradeAmountUsd: number,
  config: BotConfig,
): NetProfitBreakdown {
  const bEx = buyExchange.toLowerCase(), sEx = sellExchange.toLowerCase(), sym = symbol.toUpperCase()
  const qty = tradeAmountUsd / buyPrice, sv = qty * sellPrice, bv = tradeAmountUsd
  const tfBuy = bv * ((config.tradingFeePct ?? _EXFEE[bEx] ?? 0.1) / 100)
  const tfSell = sv * ((config.tradingFeePct ?? _EXFEE[sEx] ?? 0.1) / 100)
  const wdm = _WDFEE[sym] ?? _WDFEE['default']
  const wd = config.withdrawalFeeOverride ?? (wdm[bEx] ?? wdm['default'] ?? 2)
  const net0 = _BESTNET[sym] ?? _BESTNET['default']
  const nf = config.networkFeeOverride ?? (_NETFEE[net0] ?? 2)
  const slip = (bv + sv) * (0.05 / 100)
  const safe = tradeAmountUsd * ((config.safetyBufferPct ?? 0.1) / 100)
  const gross = sv - bv, costs = tfBuy + tfSell + wd + nf + slip + safe, net = gross - costs
  return {
    tradingFeeBuy: tfBuy, tradingFeeSell: tfSell, withdrawalFee: wd, networkFee: nf,
    estimatedSlippage: slip, safetyBuffer: safe, grossProfit: gross, totalCosts: costs,
    netProfit: net, grossProfitPct: ((sellPrice - buyPrice) / buyPrice) * 100,
    netProfitPct: (net / tradeAmountUsd) * 100,
  }
}

// ── Sub-tabs ───────────────────────────────────────────────────────────────
type SubTab = 'live-scan' | 'sniper-bot' | 'exchange-connections' | 'balances' | 'ai-strategy' | 'transfer' | 'transfer-routes' | 'bot-engine' | 'analytics' | 'settings'

const SUB_TABS: { key: SubTab; label: string; icon: React.ElementType }[] = [
  { key: 'live-scan',            label: 'Live Scan',       icon: Activity },
  { key: 'sniper-bot',           label: 'Sniper Bot',      icon: Zap },
  { key: 'bot-engine',           label: 'Bot Engine',      icon: Bot },
  { key: 'exchange-connections', label: 'Exchanges',       icon: Globe },
  { key: 'balances',             label: 'Balances',        icon: Wallet },
  { key: 'transfer',             label: 'Transfer',        icon: Send },
  { key: 'transfer-routes',      label: 'Routes',          icon: Network },
  { key: 'ai-strategy',          label: 'AI Strategy',     icon: Brain },
  { key: 'analytics',            label: 'Analytics',       icon: BarChart2 },
  { key: 'settings',             label: 'Bot Settings',    icon: Settings },
]

// ── Helpers ────────────────────────────────────────────────────────────────
function riskBadge(level: string) {
  const map: Record<string, string> = {
    Low: 'bg-emerald-500/20 text-emerald-700 border-emerald-500/30',
    Medium: 'bg-amber-500/20 text-amber-700 border-amber-500/30',
    High: 'bg-orange-500/20 text-orange-700 border-orange-500/30',
    Critical: 'bg-red-500/20 text-red-700 border-red-500/30',
  }
  return map[level] ?? map['Medium']
}

// ── Main Component ─────────────────────────────────────────────────────────
export default function AdminArbitragePanel() {
  const [subTab, setSubTab] = useState<SubTab>('live-scan')

  // ── Trader + Exchange Selection ───────────────────────────────────────────
  type TraderExchangeAcc = { id: number; exchange: string; label: string | null; tradeMode: string; testStatus: string | null }
  type TraderEntry = { userId: string; name: string | null; email: string; exchanges: TraderExchangeAcc[] }
  const [traders, setTraders] = useState<TraderEntry[]>([])
  const [loadingTraders, setLoadingTraders] = useState(false)
  const [selectedTraderId, setSelectedTraderId] = useState<string>('')
  const [selectedAccountId, setSelectedAccountId] = useState<number | null>(null)
  const [testingAccountId, setTestingAccountId] = useState<number | null>(null)
  const [accountTestResult, setAccountTestResult] = useState<{ ok: boolean; message: string; balances?: Record<string, number> } | null>(null)
  const [traderBalances, setTraderBalances] = useState<Record<string, number>>({})
  const [loadingTraderBal, setLoadingTraderBal] = useState(false)
  const [showTraderPicker, setShowTraderPicker] = useState(false)

  // Live-scan state
  const [prices, setPrices] = useState<AdminLivePrice[]>([])
  const [opportunities, setOpportunities] = useState<AdminArbitrageOpp[]>([])
  const [exchangeStatuses, setExchangeStatuses] = useState<ExchangeStatus[]>([])
  const [scanning, setScanning] = useState(false)
  const [scanError, setScanError] = useState<string | null>(null)
  const [lastScan, setLastScan] = useState<string | null>(null)
  const [selectedSymbols, setSelectedSymbols] = useState<string[]>(['BTC', 'ETH', 'USDT', 'SOL', 'BNB', 'XRP'])

  // Exchange API key state
  const [apiKeys, setApiKeys] = useState<ExchangeApiKey[]>([])
  const [loadingKeys, setLoadingKeys] = useState(false)
  const [editingExchange, setEditingExchange] = useState<string | null>(null)
  const [testResults, setTestResults] = useState<Record<string, { ok: boolean; latencyMs: number; message: string }>>({})
  const [testingExchange, setTestingExchange] = useState<string | null>(null)
  const [testingAll, setTestingAll] = useState(false)
  const [savingExchange, setSavingExchange] = useState(false)
  const [confirmDeleteExchange, setConfirmDeleteExchange] = useState<string | null>(null)
  const [deletingExchange, setDeletingExchange] = useState<string | null>(null)
  const [editForm, setEditForm] = useState({ apiKey: '', apiSecret: '', passphrase: '', isEnabled: true, isPublicOnly: false, note: '' })
  const [showSecrets, setShowSecrets] = useState<Record<string, boolean>>({})

  // Balances state
  const [allBalances, setAllBalances] = useState<Record<string, ExchangeBalance[]>>({})
  const [loadingAllBalances, setLoadingAllBalances] = useState(false)

  // Transfer state
  const [txFromEx, setTxFromEx] = useState('')
  const [txToEx, setTxToEx] = useState('')
  const [txSymbol, setTxSymbol] = useState('USDT')
  const [txNetwork, setTxNetwork] = useState('TRC20')
  const [txAmount, setTxAmount] = useState('')
  const [txAddress, setTxAddress] = useState('')
  const [txMemo, setTxMemo] = useState('')
  const [txBalances, setTxBalances] = useState<ExchangeBalance[]>([])
  const [loadingBalances, setLoadingBalances] = useState(false)
  const [txSubmitting, setTxSubmitting] = useState(false)
  const [txResult, setTxResult] = useState<TransferResult | null>(null)
  const [txHistory, setTxHistory] = useState<Record<string, unknown>[]>([])
  const [loadingHistory, setLoadingHistory] = useState(false)

  // Transfer routes state
  const [trFrom, setTrFrom] = useState('')
  const [trTo, setTrTo] = useState('')
  const [trSymbol, setTrSymbol] = useState('USDT')
  const [routes, setRoutes] = useState<TransferRoute[]>([])
  const [loadingRoutes, setLoadingRoutes] = useState(false)

  // AI strategy state
  const [aiContext, setAiContext] = useState('')
  const [aiStrategy, setAiStrategy] = useState<AiArbitrageStrategy | null>(null)
  const [generatingAi, setGeneratingAi] = useState(false)
  const [aiError, setAiError] = useState<string | null>(null)

  // Bot engine state
  const [botConfig, setBotConfig] = useState<BotConfig | null>(null)
  const [loadingBotConfig, setLoadingBotConfig] = useState(false)
  const [savingBotConfig, setSavingBotConfig] = useState(false)
  const [botRunning, setBotRunning] = useState(false)
  const [botLog, setBotLog] = useState<string[]>([])
  const [executingTrade, setExecutingTrade] = useState(false)
  const [execResult, setExecResult] = useState<{ success: boolean; message: string } | null>(null)
  const [selectedOppForExec, setSelectedOppForExec] = useState<AdminArbitrageOpp | null>(null)
  const [riskFilters, setRiskFilters] = useState<RiskFilterResult[]>([])
  const [loadingRisk, setLoadingRisk] = useState(false)
  const [netBreakdown, setNetBreakdown] = useState<NetProfitBreakdown | null>(null)

  // Analytics state
  const [analytics, setAnalytics] = useState<BotAnalytics | null>(null)
  const [loadingAnalytics, setLoadingAnalytics] = useState(false)

  // ── Data loaders ────────────────────────────────────────────────────────

  async function loadApiKeys() {
    setLoadingKeys(true)
    try {
      const { getExchangeApiKeys } = await loadActions()
      setApiKeys(await getExchangeApiKeys())
    } finally { setLoadingKeys(false) }
  }

  const runScan = useCallback(async () => {
    setScanError(null)
    setScanning(true)
    try {
      const { adminFetchLivePrices } = await loadActions()
      const result = await adminFetchLivePrices(selectedSymbols)
      setPrices(result.prices)
      setOpportunities(result.opportunities)
      setExchangeStatuses(result.exchangeStatuses)
      setLastScan(new Date().toLocaleTimeString())
    } catch (e) {
      setScanError(e instanceof Error ? e.message : 'Scan failed')
    } finally { setScanning(false) }
  }, [selectedSymbols])

  async function loadAllExchangeBalances() {
    setLoadingAllBalances(true)
    try {
      const { getExchangeBalances } = await loadActions()
      const result: Record<string, ExchangeBalance[]> = {}
      for (const ex of apiKeys.filter(k => k.isEnabled)) {
        try { result[ex.exchange] = await getExchangeBalances(ex.exchange) }
        catch { result[ex.exchange] = [] }
      }
      setAllBalances(result)
    } finally { setLoadingAllBalances(false) }
  }

  async function loadBalances() {
    if (!txFromEx) return
    setLoadingBalances(true)
    try {
      const { getExchangeBalances } = await loadActions()
      setTxBalances(await getExchangeBalances(txFromEx))
    } catch { setTxBalances([]) }
    finally { setLoadingBalances(false) }
  }

  async function loadHistory() {
    setLoadingHistory(true)
    try {
      const { getTransferHistory } = await loadActions()
      setTxHistory(await getTransferHistory(30) as unknown as Record<string, unknown>[])
    } catch { setTxHistory([]) }
    finally { setLoadingHistory(false) }
  }

  async function loadBotConfig() {
    setLoadingBotConfig(true)
    try {
      const { getBotConfig } = await loadActions()
      const cfg = await getBotConfig()
      setBotConfig(cfg)
      setBotRunning(cfg.isRunning)
    } catch { /* ignore */ }
    finally { setLoadingBotConfig(false) }
  }

  async function loadAnalytics() {
    setLoadingAnalytics(true)
    try {
      const { getBotAnalytics } = await loadActions()
      setAnalytics(await getBotAnalytics())
    } catch { /* ignore */ }
    finally { setLoadingAnalytics(false) }
  }

  // ── Tab-driven loading ───────────────────────────────────────────────────
  useEffect(() => {
    if (subTab === 'exchange-connections' || subTab === 'live-scan') loadApiKeys()
    if (subTab === 'balances') { loadApiKeys().then(() => loadAllExchangeBalances()) }
    if (subTab === 'transfer') { loadApiKeys(); loadHistory() }
    if (subTab === 'bot-engine') loadBotConfig()
    if (subTab === 'analytics') loadAnalytics()
    if (subTab === 'ai-strategy') {
      loadActions().then(mod => mod.getSavedAiStrategy()).then(s => { if (s) setAiStrategy(s) }).catch(() => {})
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subTab])

  useEffect(() => { if (txFromEx) loadBalances() }, [txFromEx])

  // ── Handlers ─────────────────────────────────────────────────────────────

  async function handleTestOne(exchange: string) {
    setTestingExchange(exchange)
    try {
      const { testExchangeConnection } = await loadActions()
      const res = await testExchangeConnection(exchange)
      setTestResults(prev => ({ ...prev, [exchange]: res }))
      await loadApiKeys()
    } finally { setTestingExchange(null) }
  }

  async function handleTestAll() {
    setTestingAll(true)
    try {
      const { testAllExchanges } = await loadActions()
      setTestResults(await testAllExchanges())
      await loadApiKeys()
    } finally { setTestingAll(false) }
  }

  async function handleToggleEnabled(exchange: string, current: boolean) {
    const { toggleExchangeEnabled } = await loadActions()
    await toggleExchangeEnabled(exchange, !current)
    setApiKeys(prev => prev.map(k => k.exchange === exchange ? { ...k, isEnabled: !current } : k))
  }

  async function handleSaveApiKey() {
    if (!editingExchange) return
    setSavingExchange(true)
    try {
      const { saveExchangeApiKey } = await loadActions()
      await saveExchangeApiKey({
        exchange: editingExchange,
        apiKey: editForm.apiKey || undefined,
        apiSecret: editForm.apiSecret || undefined,
        passphrase: editForm.passphrase || undefined,
        isEnabled: editForm.isEnabled,
        isPublicOnly: editForm.isPublicOnly,
        note: editForm.note || undefined,
      })
      await loadApiKeys()
      setEditingExchange(null)
    } finally { setSavingExchange(false) }
  }

  async function handleDeleteApiKey(exchange: string) {
    setDeletingExchange(exchange)
    try {
      const { deleteExchangeApiKey } = await loadActions()
      await deleteExchangeApiKey(exchange)
      await loadApiKeys()
      setConfirmDeleteExchange(null)
    } finally { setDeletingExchange(null) }
  }

  async function handleGenerateStrategy() {
    setGeneratingAi(true); setAiError(null)
    try {
      const { generateAiArbitrageStrategy } = await loadActions()
      setAiStrategy(await generateAiArbitrageStrategy(aiContext || undefined))
    } catch (e) {
      setAiError(e instanceof Error ? e.message : 'Generation failed')
    } finally { setGeneratingAi(false) }
  }

  async function handleLoadRoutes() {
    setLoadingRoutes(true)
    try {
      const { getTransferRoutes } = await loadActions()
      setRoutes(await getTransferRoutes(trFrom, trTo, trSymbol))
    } finally { setLoadingRoutes(false) }
  }

  async function handleTransferSubmit() {
    setTxSubmitting(true); setTxResult(null)
    try {
      const { executeExchangeTransfer } = await loadActions()
      const result = await executeExchangeTransfer({
        fromExchange: txFromEx, toExchange: txToEx, symbol: txSymbol,
        network: txNetwork, amount: parseFloat(txAmount), toAddress: txAddress,
        memo: txMemo || undefined,
      })
      setTxResult(result)
    } catch (e) {
      setTxResult({ success: false, message: e instanceof Error ? e.message : 'Transfer failed' })
    } finally { setTxSubmitting(false) }
  }

  async function handleSaveBotConfig(partial: Partial<BotConfig>) {
    if (!botConfig) return
    setBotConfig(prev => prev ? { ...prev, ...partial } : prev)
    setSavingBotConfig(true)
    try {
      const { saveBotConfig } = await loadActions()
      await saveBotConfig(partial)
    } catch { /* ignore */ }
    finally { setSavingBotConfig(false) }
  }

  async function handleToggleBot() {
    if (!botConfig) return
    const next = !botRunning
    setBotRunning(next)
    setBotLog(prev => [...prev, `[${new Date().toLocaleTimeString()}] Bot ${next ? 'started' : 'stopped'}`])
    await handleSaveBotConfig({ isRunning: next })
  }

  async function handleExecTrade(opp: AdminArbitrageOpp) {
    if (!botConfig) return
    setExecutingTrade(true); setExecResult(null)
    setBotLog(prev => [...prev, `[${new Date().toLocaleTimeString()}] Executing: ${opp.symbol} BUY ${opp.buyExchange} → SELL ${opp.sellExchange}`])
    try {
      const { executeBotTrade } = await loadActions()
      const res = await executeBotTrade(opp, botConfig)
      setExecResult({ success: res.success, message: res.message })
      setBotLog(prev => [...prev, `[${new Date().toLocaleTimeString()}] ${res.success ? 'SUCCESS' : 'FAILED'}: ${res.message}`])
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Unknown error'
      setExecResult({ success: false, message: msg })
    } finally { setExecutingTrade(false) }
  }

  async function handleEvalRisk(opp: AdminArbitrageOpp) {
    if (!botConfig) return
    setLoadingRisk(true); setSelectedOppForExec(opp)
    try {
      const { evaluateRiskFilters } = await loadActions()
      const filters = await evaluateRiskFilters(opp, botConfig)
      setRiskFilters(filters)
      setNetBreakdown(calcNetProfit(opp.symbol, opp.buyExchange, opp.sellExchange, opp.buyPrice, opp.sellPrice, botConfig.tradeAmountUsd, botConfig))
    } catch { /* ignore */ }
    finally { setLoadingRisk(false) }
  }

  // ── Render helpers ───────────────────────────────────────────────────────
  const enabledKeys = useMemo(() => apiKeys.filter(k => k.isEnabled), [apiKeys])

  // Load all traders with their exchange accounts
  const loadTraders = useCallback(async () => {
    setLoadingTraders(true)
    try {
      const data = await adminGetTradersWithExchanges()
      setTraders(data as TraderEntry[])
      if (data.length > 0 && !selectedTraderId) {
        setSelectedTraderId(data[0].userId)
        if (data[0].exchanges.length > 0) setSelectedAccountId(data[0].exchanges[0].id)
      }
    } catch { /* no traders yet */ }
    finally { setLoadingTraders(false) }
  }, [selectedTraderId])

  useEffect(() => { loadTraders() }, [])

  // When trader changes, auto-select their first exchange
  useEffect(() => {
    const trader = traders.find(t => t.userId === selectedTraderId)
    if (trader && trader.exchanges.length > 0) {
      setSelectedAccountId(trader.exchanges[0].id)
      setAccountTestResult(null)
      setTraderBalances({})
    } else {
      setSelectedAccountId(null)
    }
  }, [selectedTraderId, traders])

  const selectedTrader = traders.find(t => t.userId === selectedTraderId) ?? null
  const selectedAccount = selectedTrader?.exchanges.find(e => e.id === selectedAccountId) ?? null

  async function handleTestAccount() {
    if (!selectedAccountId) return
    setTestingAccountId(selectedAccountId)
    setAccountTestResult(null)
    try {
      const result = await adminTestTraderExchange(selectedAccountId)
      setAccountTestResult(result)
    } catch (e) {
      setAccountTestResult({ ok: false, message: e instanceof Error ? e.message : 'Test failed' })
    } finally {
      setTestingAccountId(null)
    }
  }

  async function handleLoadTraderBalance() {
    if (!selectedAccountId) return
    setLoadingTraderBal(true)
    try {
      const result = await adminFetchTraderBalance(selectedAccountId)
      if (result.ok && result.balances) setTraderBalances(result.balances)
    } catch { /* ignore */ }
    finally { setLoadingTraderBal(false) }
  }

  function selectTraderAndAccount(traderId: string, accountId: number) {
    setSelectedTraderId(traderId)
    setSelectedAccountId(accountId)
    setAccountTestResult(null)
    setTraderBalances({})
    setShowTraderPicker(false)
  }

  // ── JSX ──────────────────────────────────────────────────────────────────
  return (
    <div className="space-y-4">
      {/* ── Active Trader Account Banner ── */}
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        {/* Header row */}
        <div className="flex items-center gap-3 px-4 py-3 bg-muted/50">
          <Users className="w-4 h-4 text-cyan-700 shrink-0" />
          <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Active Trader Account</span>
          <div className="ml-auto flex items-center gap-2">
            <button
              onClick={loadTraders}
              disabled={loadingTraders}
              className="flex items-center gap-1.5 px-2 py-1 rounded-md text-xs text-muted-foreground hover:text-foreground hover:bg-muted transition-colors disabled:opacity-40"
            >
              <RefreshCw className={`w-3 h-3 ${loadingTraders ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              onClick={() => setShowTraderPicker(p => !p)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-cyan-500/10 border border-cyan-500/30 text-cyan-700 hover:bg-cyan-500/20 transition-colors"
            >
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showTraderPicker ? 'rotate-180' : ''}`} />
              {showTraderPicker ? 'Close' : 'Change Account'}
            </button>
          </div>
        </div>

        {/* Active selection display */}
        {loadingTraders && !selectedAccount ? (
          <div className="flex items-center gap-2 px-4 py-3 text-muted-foreground text-sm">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading trader accounts...
          </div>
        ) : !selectedAccount ? (
          <div className="flex items-center gap-3 px-4 py-3">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
            <p className="text-sm text-muted-foreground">No trader account selected. Click <span className="text-cyan-700 font-medium">Change Account</span> to select one.</p>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-4 px-4 py-3">
            {/* Trader info */}
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center text-xs font-bold text-foreground shrink-0">
                {(selectedTrader?.name ?? selectedTrader?.email ?? '?').charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground leading-none truncate">{selectedTrader?.name ?? selectedTrader?.email}</p>
                {selectedTrader?.name && <p className="text-xs text-muted-foreground truncate mt-0.5">{selectedTrader.email}</p>}
              </div>
            </div>

            <ArrowRight className="w-3.5 h-3.5 text-muted-foreground shrink-0" />

            {/* Exchange info */}
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded-md bg-muted border border-border flex items-center justify-center shrink-0">
                <Globe className="w-3.5 h-3.5 text-muted-foreground" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground leading-none">
                  {SUPPORTED_EXCHANGES[selectedAccount.exchange]?.name ?? selectedAccount.exchange}
                </p>
                {selectedAccount.label && <p className="text-xs text-muted-foreground truncate mt-0.5">{selectedAccount.label}</p>}
              </div>
              <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold border shrink-0 ${
                selectedAccount.tradeMode === 'live'
                  ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-700'
                  : 'bg-amber-500/15 border-amber-500/30 text-amber-700'
              }`}>
                {selectedAccount.tradeMode === 'live' ? 'LIVE' : 'READ-ONLY'}
              </span>
            </div>

            {/* Actions */}
            <div className="flex items-center gap-2 ml-auto shrink-0">
              <button
                onClick={handleTestAccount}
                disabled={testingAccountId === selectedAccountId}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs border border-border text-foreground hover:bg-muted hover:border-border transition-colors disabled:opacity-40"
              >
                {testingAccountId === selectedAccountId
                  ? <><Loader2 className="w-3 h-3 animate-spin" /> Testing...</>
                  : <><TestTube2 className="w-3 h-3" /> Test</>}
              </button>
              <button
                onClick={handleLoadTraderBalance}
                disabled={loadingTraderBal}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs border border-border text-foreground hover:bg-muted hover:border-border transition-colors disabled:opacity-40"
              >
                {loadingTraderBal
                  ? <><Loader2 className="w-3 h-3 animate-spin" /> Loading...</>
                  : <><Wallet className="w-3 h-3" /> Balance</>}
              </button>
            </div>
          </div>
        )}

        {/* Test / Balance results */}
        {accountTestResult && (
          <div className={`mx-4 mb-3 flex items-start gap-2 px-3 py-2 rounded-lg text-xs border ${
            accountTestResult.ok
              ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-700'
              : 'bg-red-500/10 border-red-500/25 text-red-700'
          }`}>
            {accountTestResult.ok
              ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              : <XCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />}
            <div>
              <p>{accountTestResult.message}</p>
              {accountTestResult.balances && Object.keys(accountTestResult.balances).length > 0 && (
                <p className="mt-0.5 text-muted-foreground">
                  {Object.entries(accountTestResult.balances).slice(0, 6).map(([c, v]) => `${c}: ${v.toFixed(4)}`).join(' · ')}
                </p>
              )}
            </div>
          </div>
        )}
        {Object.keys(traderBalances).length > 0 && (
          <div className="px-4 pb-3 flex flex-wrap gap-1.5">
            {Object.entries(traderBalances).slice(0, 10).map(([coin, amt]) => (
              <div key={coin} className="flex items-center gap-1.5 px-2 py-1 rounded-md bg-muted border border-border text-xs">
                <span className="font-semibold text-foreground">{coin}</span>
                <span className="text-muted-foreground">{amt < 0.0001 ? amt.toExponential(2) : amt.toFixed(4)}</span>
              </div>
            ))}
            {Object.keys(traderBalances).length > 10 && (
              <div className="flex items-center px-2 py-1 rounded-md bg-muted border border-border text-xs text-muted-foreground">
                +{Object.keys(traderBalances).length - 10} more
              </div>
            )}
          </div>
        )}

        {/* ── Picker panel (slides open) ── */}
        {showTraderPicker && (
          <div className="border-t border-border bg-background/60">
            {loadingTraders ? (
              <div className="flex items-center justify-center gap-2 py-8 text-muted-foreground text-sm">
                <Loader2 className="w-4 h-4 animate-spin" /> Loading accounts...
              </div>
            ) : traders.length === 0 ? (
              <div className="flex items-center justify-center gap-2 py-8 text-muted-foreground text-sm">
                <AlertTriangle className="w-4 h-4 text-amber-700" />
                No trader exchange accounts found. Ask traders to connect their exchanges first.
              </div>
            ) : (
              <div className="p-4 space-y-3 max-h-80 overflow-y-auto">
                {traders.map(trader => (
                  <div key={trader.userId}>
                    {/* Trader header */}
                    <div className="flex items-center gap-2 mb-1.5 px-1">
                      <div className="w-5 h-5 rounded-full bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center text-[10px] font-bold text-foreground shrink-0">
                        {(trader.name ?? trader.email).charAt(0).toUpperCase()}
                      </div>
                      <span className="text-xs font-semibold text-foreground">{trader.name ?? trader.email}</span>
                      {trader.name && <span className="text-xs text-muted-foreground truncate">{trader.email}</span>}
                      <span className="text-[10px] text-muted-foreground ml-auto">{trader.exchanges.length} exchange{trader.exchanges.length !== 1 ? 's' : ''}</span>
                    </div>

                    {/* Exchange accounts for this trader */}
                    {trader.exchanges.length === 0 ? (
                      <p className="text-xs text-muted-foreground pl-7 pb-1">No connected exchanges</p>
                    ) : (
                      <div className="space-y-1 pl-7">
                        {trader.exchanges.map(acc => {
                          const isSelected = selectedTraderId === trader.userId && selectedAccountId === acc.id
                          const exName = SUPPORTED_EXCHANGES[acc.exchange]?.name ?? acc.exchange
                          const isLive = acc.tradeMode === 'live'
                          return (
                            <button
                              key={acc.id}
                              onClick={() => selectTraderAndAccount(trader.userId, acc.id)}
                              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg border text-left transition-all ${
                                isSelected
                                  ? 'bg-cyan-500/10 border-cyan-500/40'
                                  : 'bg-muted/60 border-border/60 hover:border-border hover:bg-muted'
                              }`}
                            >
                              <Globe className={`w-3.5 h-3.5 shrink-0 ${isSelected ? 'text-cyan-700' : 'text-muted-foreground'}`} />
                              <span className={`text-sm font-medium flex-1 ${isSelected ? 'text-cyan-700' : 'text-foreground'}`}>{exName}</span>
                              {acc.label && <span className="text-xs text-muted-foreground truncate max-w-24">{acc.label}</span>}
                              <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium shrink-0 ${
                                isLive ? 'bg-emerald-500/20 text-emerald-700' : 'bg-muted text-muted-foreground'
                              }`}>
                                {isLive ? 'LIVE' : 'READ'}
                              </span>
                              {acc.testStatus === 'ok' && <CheckCircle2 className="w-3 h-3 text-emerald-700 shrink-0" />}
                              {isSelected && <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 shrink-0" />}
                            </button>
                          )
                        })}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Sub-tab bar */}
      <div className="flex flex-wrap gap-1 bg-card border border-border rounded-xl p-1">
        {SUB_TABS.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            onClick={() => setSubTab(key)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors
              ${subTab === key ? 'bg-muted text-foreground' : 'text-muted-foreground hover:text-foreground hover:bg-muted'}`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* ── LIVE SCAN ── */}
      {subTab === 'live-scan' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <Button
              onClick={runScan}
              disabled={scanning}
              className="bg-cyan-600 hover:bg-cyan-500 text-foreground"
            >
              {scanning ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <RefreshCw className="w-4 h-4 mr-2" />}
              {scanning ? 'Scanning...' : 'Scan Markets'}
            </Button>
            {lastScan && <span className="text-xs text-muted-foreground flex items-center gap-1"><Clock className="w-3 h-3" /> {lastScan}</span>}
          </div>

          {scanError && (
            <div className="bg-red-950/50 border border-red-800 rounded-lg p-3 text-sm text-red-700 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />{scanError}
            </div>
          )}

          {/* Exchange statuses */}
          {exchangeStatuses.length > 0 && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
              {exchangeStatuses.map(ex => (
                <div key={ex.name} className="bg-muted border border-border rounded-lg p-2 flex items-center gap-2">
                  {ex.online ? <Wifi className="w-3.5 h-3.5 text-emerald-700 shrink-0" /> : <WifiOff className="w-3.5 h-3.5 text-red-700 shrink-0" />}
                  <div className="min-w-0">
                    <div className="text-xs text-foreground font-medium truncate">{ex.label}</div>
                    <div className="text-xs text-muted-foreground">{ex.latencyMs}ms · {ex.pricesFetched} prices</div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Opportunities */}
          {opportunities.length === 0 && !scanning ? (
            <div className="text-center py-10 text-muted-foreground">
              <Activity className="w-10 h-10 mx-auto mb-3 opacity-30" />
              <p className="text-sm">No opportunities found. Click &quot;Scan Markets&quot; to start.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {opportunities.map(opp => (
                <div key={opp.id} className="bg-muted border border-border rounded-xl p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-foreground font-semibold">{opp.symbol}</span>
                        <span className="text-xs text-muted-foreground">
                          BUY <span className="text-blue-700">{opp.buyExchange}</span>
                          {' → '}
                          SELL <span className="text-purple-700">{opp.sellExchange}</span>
                        </span>
                        <span className={`text-xs px-2 py-0.5 rounded-full border font-medium ${riskBadge(opp.riskLevel)}`}>
                          {opp.riskLevel}
                        </span>
                        {!opp.viable && (
                          <span className="text-xs px-2 py-0.5 rounded-full border bg-muted/50 text-muted-foreground border-border">
                            Filtered
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-4 text-xs text-muted-foreground">
                        <span>Gross: <span className="text-foreground">+{opp.profitPct.toFixed(3)}%</span></span>
                        <span>Net: <span className="text-emerald-700 font-medium">+{opp.netProfitPct.toFixed(3)}%</span></span>
                        <span>Net $: <span className="text-emerald-700 font-medium">+${opp.netProfitUsd.toFixed(4)}</span></span>
                        <span>~{opp.estimatedTransferMin}m</span>
                      </div>
                      {opp.rejectReason && (
                        <p className="text-xs text-amber-700 mt-1 flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3" />{opp.rejectReason}
                        </p>
                      )}
                    </div>
                    {botConfig && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-border text-foreground hover:bg-muted"
                        onClick={() => handleEvalRisk(opp)}
                        disabled={loadingRisk}
                      >
                        {loadingRisk && selectedOppForExec?.id === opp.id
                          ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          : <Shield className="w-3.5 h-3.5 mr-1" />}
                        Evaluate
                      </Button>
                    )}
                  </div>

                  {/* Risk breakdown */}
                  {selectedOppForExec?.id === opp.id && riskFilters.length > 0 && (
                    <div className="mt-3 border-t border-border pt-3 space-y-2">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
                        {riskFilters.map(f => (
                          <div key={f.filter} className="flex items-center gap-2 text-xs bg-card rounded p-2">
                            {f.passed
                              ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                              : <XCircle className="w-3.5 h-3.5 text-red-700 shrink-0" />}
                            <span className="text-foreground">{f.filter}</span>
                            <span className="ml-auto text-muted-foreground">{f.value} / {f.threshold}</span>
                          </div>
                        ))}
                      </div>
                      {netBreakdown && (
                        <div className="bg-card rounded-lg p-3 grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
                          {[
                            ['Buy fee', `$${netBreakdown.tradingFeeBuy.toFixed(4)}`],
                            ['Sell fee', `$${netBreakdown.tradingFeeSell.toFixed(4)}`],
                            ['Withdrawal', `$${netBreakdown.withdrawalFee.toFixed(4)}`],
                            ['Network', `$${netBreakdown.networkFee.toFixed(4)}`],
                            ['Slippage', `$${netBreakdown.estimatedSlippage.toFixed(4)}`],
                            ['Buffer', `$${netBreakdown.safetyBuffer.toFixed(4)}`],
                          ].map(([l, v]) => (
                            <div key={l} className="flex justify-between">
                              <span className="text-muted-foreground">{l}</span>
                              <span className="text-foreground">{v}</span>
                            </div>
                          ))}
                          <div className="col-span-2 flex justify-between font-semibold pt-1 border-t border-border">
                            <span className="text-emerald-700">Net profit</span>
                            <span className="text-emerald-700">
                              +${netBreakdown.netProfit.toFixed(4)} ({netBreakdown.netProfitPct.toFixed(3)}%)
                            </span>
                          </div>
                        </div>
                      )}
                      {botConfig?.executionMode !== 'monitor' && opp.viable && (
                        <Button
                          size="sm"
                          className="bg-emerald-600 hover:bg-emerald-500 text-foreground"
                          onClick={() => handleExecTrade(opp)}
                          disabled={executingTrade}
                        >
                          {executingTrade ? <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" /> : <Zap className="w-3.5 h-3.5 mr-1" />}
                          Execute Trade
                        </Button>
                      )}
                      {execResult && selectedOppForExec?.id === opp.id && (
                        <div className={`text-xs p-2 rounded border ${execResult.success ? 'bg-emerald-950/50 border-emerald-800 text-emerald-700' : 'bg-red-950/50 border-red-800 text-red-700'}`}>
                          {execResult.success ? <CheckCircle2 className="inline w-3.5 h-3.5 mr-1" /> : <XCircle className="inline w-3.5 h-3.5 mr-1" />}
                          {execResult.message}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── SNIPER BOT ── */}
      {subTab === 'sniper-bot' && <SniperBotTab />}

      {/* ── EXCHANGE CONNECTIONS ── */}
      {subTab === 'exchange-connections' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-foreground">Exchange API Keys</h3>
            <Button
              size="sm"
              variant="outline"
              className="border-border text-foreground hover:bg-muted"
              onClick={handleTestAll}
              disabled={testingAll}
            >
              {testingAll ? <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" /> : <TestTube2 className="w-3.5 h-3.5 mr-1" />}
              Test All
            </Button>
          </div>

          {loadingKeys && (
            <div className="flex items-center justify-center h-20">
              <Loader2 className="w-5 h-5 animate-spin text-cyan-700" />
            </div>
          )}

          <div className="space-y-2">
            {apiKeys.map(key => {
              const res = testResults[key.exchange]
              return (
                <div key={key.exchange} className="bg-muted border border-border rounded-xl p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className={`w-2 h-2 rounded-full ${key.isEnabled ? 'bg-emerald-400' : 'bg-muted'}`} />
                      <div>
                        <div className="font-medium text-foreground capitalize">{key.exchange}</div>
                        <div className="text-xs text-muted-foreground">
                          {key.isPublicOnly ? 'Public Only' : 'Full Access'}
                          {key.lastTestedAt && ` · Tested ${new Date(key.lastTestedAt).toLocaleDateString()}`}
                        </div>
                      </div>
                      {res && (
                        <div className={`flex items-center gap-1 text-xs px-2 py-0.5 rounded-full border
                          ${res.ok ? 'bg-emerald-500/20 text-emerald-700 border-emerald-500/30' : 'bg-red-500/20 text-red-700 border-red-500/30'}`}>
                          {res.ok ? <CheckCircle2 className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                          {res.ok ? `${res.latencyMs}ms` : 'Failed'}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleToggleEnabled(key.exchange, key.isEnabled)}
                        className="text-muted-foreground hover:text-foreground"
                        title={key.isEnabled ? 'Disable' : 'Enable'}
                      >
                        {key.isEnabled
                          ? <ToggleRight className="w-5 h-5 text-emerald-700" />
                          : <ToggleLeft className="w-5 h-5" />}
                      </button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-border text-muted-foreground hover:bg-muted"
                        onClick={() => handleTestOne(key.exchange)}
                        disabled={testingExchange === key.exchange}
                      >
                        {testingExchange === key.exchange ? <Loader2 className="w-3 h-3 animate-spin" /> : <TestTube2 className="w-3 h-3" />}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-border text-muted-foreground hover:bg-muted"
                        onClick={() => {
                          setEditingExchange(key.exchange)
                          setEditForm({ apiKey: '', apiSecret: '', passphrase: '', isEnabled: key.isEnabled, isPublicOnly: key.isPublicOnly, note: key.note ?? '' })
                        }}
                      >
                        <Key className="w-3 h-3" />
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-red-900 text-red-700 hover:bg-red-950"
                        onClick={() => setConfirmDeleteExchange(key.exchange)}
                      >
                        <Trash2 className="w-3 h-3" />
                      </Button>
                    </div>
                  </div>

                  {/* Edit form */}
                  {editingExchange === key.exchange && (
                    <div className="mt-3 border-t border-border pt-3 space-y-3">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {[
                          { label: 'API Key', field: 'apiKey' },
                          { label: 'API Secret', field: 'apiSecret' },
                          { label: 'Passphrase', field: 'passphrase' },
                          { label: 'Note', field: 'note' },
                        ].map(({ label, field }) => (
                          <div key={field}>
                            <label className="text-xs text-muted-foreground mb-1 block">{label}</label>
                            <div className="relative">
                              <input
                                type={showSecrets[field] ? 'text' : 'password'}
                                value={(editForm as unknown as Record<string, string | boolean>)[field] as string}
                                onChange={e => setEditForm(f => ({ ...f, [field]: e.target.value }))}
                                placeholder={`Enter ${label.toLowerCase()}`}
                                className="w-full bg-card border border-border rounded px-3 py-1.5 text-sm text-foreground pr-8"
                              />
                              <button
                                type="button"
                                onClick={() => setShowSecrets(prev => ({ ...prev, [field]: !prev[field] }))}
                                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                              >
                                {showSecrets[field] ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                      <div className="flex items-center gap-4">
                        <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                          <input type="checkbox" checked={editForm.isEnabled}
                            onChange={e => setEditForm(f => ({ ...f, isEnabled: e.target.checked }))}
                            className="accent-cyan-500" />
                          Enabled
                        </label>
                        <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                          <input type="checkbox" checked={editForm.isPublicOnly}
                            onChange={e => setEditForm(f => ({ ...f, isPublicOnly: e.target.checked }))}
                            className="accent-cyan-500" />
                          Public Only
                        </label>
                      </div>
                      <div className="flex gap-2">
                        <Button size="sm" className="bg-cyan-600 hover:bg-cyan-500 text-foreground" onClick={handleSaveApiKey} disabled={savingExchange}>
                          {savingExchange ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" /> : null}
                          Save
                        </Button>
                        <Button size="sm" variant="outline" className="border-border text-muted-foreground" onClick={() => setEditingExchange(null)}>
                          Cancel
                        </Button>
                      </div>
                    </div>
                  )}

                  {/* Confirm delete */}
                  {confirmDeleteExchange === key.exchange && (
                    <div className="mt-3 border-t border-red-900/50 pt-3 flex items-center gap-3">
                      <p className="text-xs text-red-700">Delete API keys for {key.exchange}?</p>
                      <Button size="sm" className="bg-red-700 hover:bg-red-600 text-foreground" onClick={() => handleDeleteApiKey(key.exchange)} disabled={deletingExchange === key.exchange}>
                        {deletingExchange === key.exchange ? <Loader2 className="w-3 h-3 animate-spin" /> : 'Delete'}
                      </Button>
                      <Button size="sm" variant="outline" className="border-border text-muted-foreground" onClick={() => setConfirmDeleteExchange(null)}>Cancel</Button>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* ── BALANCES ── */}
      {subTab === 'balances' && (
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <Button size="sm" className="bg-cyan-600 hover:bg-cyan-500 text-foreground" onClick={loadAllExchangeBalances} disabled={loadingAllBalances}>
              {loadingAllBalances ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <RefreshCw className="w-4 h-4 mr-2" />}
              Refresh Balances
            </Button>
          </div>
          {Object.entries(allBalances).map(([exchange, bals]) => (
            <div key={exchange} className="bg-muted border border-border rounded-xl p-4">
              <h4 className="font-medium text-foreground capitalize mb-3">{exchange}</h4>
              {bals.length === 0 ? (
                <p className="text-xs text-muted-foreground">No balances or failed to fetch</p>
              ) : (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                  {bals.map(b => (
                    <div key={b.symbol} className="bg-card rounded-lg p-2 text-xs">
                      <div className="font-medium text-foreground">{b.symbol}</div>
                      <div className="text-muted-foreground">{b.free.toFixed(4)} free</div>
                      <div className="text-muted-foreground">${b.usdValue.toFixed(2)}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
          {Object.keys(allBalances).length === 0 && !loadingAllBalances && (
            <div className="text-center py-8 text-muted-foreground">
              <Wallet className="w-10 h-10 mx-auto mb-2 opacity-30" />
              <p className="text-sm">Click &quot;Refresh Balances&quot; to load exchange balances</p>
            </div>
          )}
        </div>
      )}

      {/* ── TRANSFER ── */}
      {subTab === 'transfer' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-foreground">New Transfer</h3>
              {[
                { label: 'From Exchange', val: txFromEx, set: setTxFromEx },
                { label: 'To Exchange', val: txToEx, set: setTxToEx },
                { label: 'Symbol', val: txSymbol, set: setTxSymbol },
                { label: 'Network', val: txNetwork, set: setTxNetwork },
                { label: 'Amount', val: txAmount, set: setTxAmount },
                { label: 'Destination Address', val: txAddress, set: setTxAddress },
                { label: 'Memo (optional)', val: txMemo, set: setTxMemo },
              ].map(({ label, val, set }) => (
                <div key={label}>
                  <label className="text-xs text-muted-foreground mb-1 block">{label}</label>
                  <input
                    value={val}
                    onChange={e => set(e.target.value)}
                    className="w-full bg-muted border border-border rounded px-3 py-2 text-sm text-foreground"
                    placeholder={label}
                  />
                </div>
              ))}
              <Button
                className="w-full bg-emerald-600 hover:bg-emerald-500 text-foreground"
                onClick={handleTransferSubmit}
                disabled={txSubmitting || !txFromEx || !txToEx || !txAmount || !txAddress}
              >
                {txSubmitting ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Send className="w-4 h-4 mr-2" />}
                Execute Transfer
              </Button>
              {txResult && (
                <div className={`text-sm p-3 rounded-lg border ${txResult.success ? 'bg-emerald-950/50 border-emerald-800 text-emerald-700' : 'bg-red-950/50 border-red-800 text-red-700'}`}>
                  {txResult.success ? <CheckCircle2 className="inline w-4 h-4 mr-1" /> : <XCircle className="inline w-4 h-4 mr-1" />}
                  {txResult.message}
                  {txResult.txId && <div className="mt-1 font-mono text-xs break-all">TX: {txResult.txId}</div>}
                </div>
              )}
            </div>

            {/* History */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-foreground">Transfer History</h3>
                <Button size="sm" variant="outline" className="border-border text-muted-foreground" onClick={loadHistory} disabled={loadingHistory}>
                  {loadingHistory ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                </Button>
              </div>
              <div className="space-y-2 max-h-80 overflow-y-auto">
                {txHistory.length === 0 ? (
                  <p className="text-xs text-muted-foreground text-center py-4">No recent transfers</p>
                ) : (
                  txHistory.map((tx, i) => (
                    <div key={i} className="bg-muted border border-border rounded-lg p-2 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-foreground font-medium">{String(tx['symbol'])} — {String(tx['amount'])}</span>
                        <span className={`px-1.5 py-0.5 rounded text-xs ${tx['status'] === 'completed' ? 'text-emerald-700' : tx['status'] === 'failed' ? 'text-red-700' : 'text-amber-700'}`}>
                          {String(tx['status'])}
                        </span>
                      </div>
                      <div className="text-muted-foreground mt-0.5">{String(tx['fromExchange'])} → {String(tx['toExchange'])} · {String(tx['network'])}</div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── TRANSFER ROUTES ── */}
      {subTab === 'transfer-routes' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-end gap-3">
            {[
              { label: 'From', val: trFrom, set: setTrFrom },
              { label: 'To', val: trTo, set: setTrTo },
              { label: 'Symbol', val: trSymbol, set: setTrSymbol },
            ].map(({ label, val, set }) => (
              <div key={label}>
                <label className="text-xs text-muted-foreground mb-1 block">{label}</label>
                <input
                  value={val}
                  onChange={e => set(e.target.value)}
                  className="bg-muted border border-border rounded px-3 py-2 text-sm text-foreground w-40"
                  placeholder={label}
                />
              </div>
            ))}
            <Button className="bg-cyan-600 hover:bg-cyan-500 text-foreground" onClick={handleLoadRoutes} disabled={loadingRoutes}>
              {loadingRoutes ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Network className="w-4 h-4 mr-2" />}
              Find Routes
            </Button>
          </div>
          {routes.length > 0 && (
            <div className="space-y-2">
              {routes.map((r, i) => (
                <div key={i} className="bg-muted border border-border rounded-xl p-3 flex items-center gap-4 text-sm">
                  <span className="text-blue-700 font-medium">{r.fromExchange}</span>
                  <ArrowRight className="w-4 h-4 text-muted-foreground" />
                  <span className="text-purple-700 font-medium">{r.toExchange}</span>
                  <span className="bg-muted text-foreground text-xs px-2 py-0.5 rounded">{r.network}</span>
                  <span className="text-muted-foreground text-xs">${r.estimatedFee.toFixed(2)} fee</span>
                  <span className="text-muted-foreground text-xs">~{r.estimatedTimeMin}m</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── AI STRATEGY ── */}
      {subTab === 'ai-strategy' && (
        <div className="space-y-4">
          <div className="space-y-2">
            <label className="text-xs text-muted-foreground">Context / preferences (optional)</label>
            <textarea
              value={aiContext}
              onChange={e => setAiContext(e.target.value)}
              rows={3}
              className="w-full bg-muted border border-border rounded px-3 py-2 text-sm text-foreground resize-none"
              placeholder="e.g. Focus on low-fee networks, prefer USDT, avoid ERC20..."
            />
          </div>
          <Button className="bg-purple-600 hover:bg-purple-500 text-foreground" onClick={handleGenerateStrategy} disabled={generatingAi}>
            {generatingAi ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Brain className="w-4 h-4 mr-2" />}
            {generatingAi ? 'Generating...' : 'Generate AI Strategy'}
          </Button>
          {aiError && <p className="text-sm text-red-700 flex items-center gap-2"><AlertTriangle className="w-4 h-4" />{aiError}</p>}
          {aiStrategy && (
            <div className="space-y-4">
              <div className="bg-muted border border-border rounded-xl p-4">
                <h4 className="font-semibold text-foreground mb-2">Summary</h4>
                <p className="text-sm text-foreground">{aiStrategy.summary}</p>
              </div>
              <div className="bg-muted border border-border rounded-xl p-4">
                <h4 className="font-semibold text-foreground mb-3">Recommended Pairs</h4>
                <div className="space-y-2">
                  {aiStrategy.recommendedPairs.map((p, i) => (
                    <div key={i} className="bg-card rounded-lg p-3 text-sm">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-medium text-foreground">{p.symbol}</span>
                        <span className="text-xs text-muted-foreground">{p.buyExchange} → {p.sellExchange}</span>
                        <span className={`text-xs px-2 py-0.5 rounded-full border ${riskBadge(p.risk)}`}>{p.risk}</span>
                        <span className="ml-auto text-emerald-700 text-xs">{p.estimatedSpread}</span>
                      </div>
                      <p className="text-xs text-muted-foreground">{p.reason}</p>
                    </div>
                  ))}
                </div>
              </div>
              {aiStrategy.warnings.length > 0 && (
                <div className="bg-amber-950/30 border border-amber-800/50 rounded-xl p-4">
                  <h4 className="font-semibold text-amber-700 mb-2 flex items-center gap-2"><AlertTriangle className="w-4 h-4" />Warnings</h4>
                  <ul className="space-y-1">
                    {aiStrategy.warnings.map((w, i) => <li key={i} className="text-xs text-amber-700">{w}</li>)}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ── BOT ENGINE ── */}
      {subTab === 'bot-engine' && (
        <div className="space-y-4">
          {loadingBotConfig ? (
            <div className="flex items-center justify-center h-20">
              <Loader2 className="w-5 h-5 animate-spin text-cyan-700" />
            </div>
          ) : botConfig ? (
            <>
              {/* Status bar */}
              <div className="bg-muted border border-border rounded-xl p-4 flex flex-wrap items-center gap-4">
                <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-medium
                  ${botRunning ? 'bg-emerald-500/20 text-emerald-700 border border-emerald-500/30' : 'bg-muted text-muted-foreground border border-border'}`}>
                  <span className={`w-2 h-2 rounded-full ${botRunning ? 'bg-emerald-400 animate-pulse' : 'bg-muted'}`} />
                  {botRunning ? 'Bot Running' : 'Bot Stopped'}
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-muted-foreground">Mode:</span>
                  <span className="text-foreground capitalize">{botConfig.executionMode}</span>
                </div>
                <Button
                  size="sm"
                  className={botRunning ? 'bg-red-700 hover:bg-red-600 text-foreground' : 'bg-emerald-600 hover:bg-emerald-500 text-foreground'}
                  onClick={handleToggleBot}
                >
                  {botRunning ? <><Pause className="w-3.5 h-3.5 mr-1" />Stop</> : <><Play className="w-3.5 h-3.5 mr-1" />Start</>}
                </Button>
              </div>

              {/* Config controls */}
              <div className="bg-muted border border-border rounded-xl p-4 space-y-3">
                <h4 className="font-semibold text-foreground text-sm">Bot Settings</h4>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                  {[
                    { label: 'Trade Amount ($)', field: 'tradeAmountUsd' },
                    { label: 'Min Profit (%)', field: 'minProfitPct' },
                    { label: 'Min Profit ($)', field: 'minProfitUsd' },
                    { label: 'Max Slippage (%)', field: 'maxSlippagePct' },
                    { label: 'Max Transfer (min)', field: 'maxTransferTimeMin' },
                    { label: 'Safety Buffer (%)', field: 'safetyBufferPct' },
                  ].map(({ label, field }) => (
                    <div key={field}>
                      <label className="text-xs text-muted-foreground mb-1 block">{label}</label>
                      <input
                        type="number"
                        value={(botConfig as unknown as Record<string, number>)[field]}
                        onChange={e => setBotConfig(c => c ? { ...c, [field]: parseFloat(e.target.value) || 0 } : c)}
                        className="w-full bg-card border border-border rounded px-3 py-1.5 text-sm text-foreground"
                      />
                    </div>
                  ))}
                </div>
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">Execution Mode</label>
                  <div className="flex gap-2">
                    {(['monitor', 'semi-auto', 'full-auto'] as const).map(m => (
                      <button
                        key={m}
                        onClick={() => setBotConfig(c => c ? { ...c, executionMode: m } : c)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors capitalize
                          ${botConfig.executionMode === m ? 'bg-cyan-600 text-foreground' : 'bg-muted text-muted-foreground hover:bg-muted'}`}
                      >{m}</button>
                    ))}
                  </div>
                </div>
                <Button size="sm" className="bg-cyan-600 hover:bg-cyan-500 text-foreground" onClick={() => handleSaveBotConfig(botConfig)} disabled={savingBotConfig}>
                  {savingBotConfig ? <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" /> : null}
                  Save Settings
                </Button>
              </div>

              {/* Bot log */}
              {botLog.length > 0 && (
                <div className="bg-black border border-border rounded-xl p-3 font-mono text-xs max-h-40 overflow-y-auto space-y-0.5">
                  {botLog.map((line, i) => (
                    <div key={i} className="text-emerald-700">{line}</div>
                  ))}
                </div>
              )}
            </>
          ) : (
            <p className="text-muted-foreground text-sm">Failed to load bot config</p>
          )}
        </div>
      )}

      {/* ── ANALYTICS ── */}
      {subTab === 'analytics' && (
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <Button size="sm" className="bg-cyan-600 hover:bg-cyan-500 text-foreground" onClick={loadAnalytics} disabled={loadingAnalytics}>
              {loadingAnalytics ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <RefreshCw className="w-4 h-4 mr-2" />}
              Refresh
            </Button>
          </div>
          {analytics ? (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {[
                { label: 'Total Opps', val: analytics.totalOpportunities, icon: Activity },
                { label: 'Executed', val: analytics.executedTrades, icon: Zap },
                { label: 'Win Rate', val: `${analytics.winRate.toFixed(1)}%`, icon: TrendingUp },
                { label: 'Net Profit', val: `$${analytics.netProfitUsd.toFixed(2)}`, icon: DollarSign },
                { label: 'Total Fees', val: `$${analytics.totalFeesUsd.toFixed(2)}`, icon: BarChart3 },
                { label: 'Successful', val: analytics.successfulTrades, icon: CheckCircle2 },
                { label: 'Failed', val: analytics.failedTrades, icon: XCircle },
                { label: 'Total Profit', val: `$${analytics.totalProfitUsd.toFixed(2)}`, icon: BarChart2 },
              ].map(({ label, val, icon: Icon }) => (
                <div key={label} className="bg-muted border border-border rounded-xl p-4">
                  <div className="flex items-center gap-2 mb-2">
                    <Icon className="w-4 h-4 text-cyan-700" />
                    <span className="text-xs text-muted-foreground">{label}</span>
                  </div>
                  <div className="text-xl font-bold text-foreground">{val}</div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-10 text-muted-foreground">
              <BarChart2 className="w-10 h-10 mx-auto mb-2 opacity-30" />
              <p className="text-sm">Click &quot;Refresh&quot; to load analytics</p>
            </div>
          )}
        </div>
      )}

      {/* ── SETTINGS ── */}
      {subTab === 'settings' && (
        <div className="space-y-4">
          {loadingBotConfig ? (
            <div className="flex items-center justify-center h-20">
              <Loader2 className="w-5 h-5 animate-spin text-cyan-700" />
            </div>
          ) : botConfig ? (
            <div className="bg-muted border border-border rounded-xl p-4 space-y-4">
              <h4 className="font-semibold text-foreground">Advanced Bot Settings</h4>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                {[
                  { label: 'Max Order Size ($)', field: 'maxOrderSizeUsd' },
                  { label: 'Min Liquidity ($)', field: 'minLiquidityUsd' },
                  { label: 'Max Daily Loss ($)', field: 'maxDailyLossUsd' },
                  { label: 'Max Open Positions', field: 'maxOpenPositions' },
                  { label: 'Max API Latency (ms)', field: 'maxApiLatencyMs' },
                  { label: 'Scan Interval (s)', field: 'scanIntervalSeconds' },
                ].map(({ label, field }) => (
                  <div key={field}>
                    <label className="text-xs text-muted-foreground mb-1 block">{label}</label>
                    <input
                      type="number"
                      value={(botConfig as unknown as Record<string, number>)[field]}
                      onChange={e => setBotConfig(c => c ? { ...c, [field]: parseFloat(e.target.value) || 0 } : c)}
                      className="w-full bg-card border border-border rounded px-3 py-1.5 text-sm text-foreground"
                    />
                  </div>
                ))}
              </div>
              <div className="space-y-2">
                {[
                  { label: 'Alert on Opportunity', field: 'alertOnOpportunity' },
                  { label: 'Alert on Execution', field: 'alertOnExecution' },
                  { label: 'Alert on Failure', field: 'alertOnFailure' },
                  { label: 'Alert on Low Balance', field: 'alertOnLowBalance' },
                  { label: 'Pre-Funded Mode', field: 'preFundedMode' },
                ].map(({ label, field }) => (
                  <label key={field} className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={(botConfig as unknown as Record<string, boolean>)[field]}
                      onChange={e => setBotConfig(c => c ? { ...c, [field]: e.target.checked } : c)}
                      className="accent-cyan-500 w-4 h-4"
                    />
                    <span className="text-sm text-foreground">{label}</span>
                  </label>
                ))}
              </div>
              <Button size="sm" className="bg-cyan-600 hover:bg-cyan-500 text-foreground" onClick={() => handleSaveBotConfig(botConfig)} disabled={savingBotConfig}>
                {savingBotConfig ? <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" /> : null}
                Save All Settings
              </Button>
            </div>
          ) : (
            <Button size="sm" className="bg-muted hover:bg-muted text-foreground" onClick={loadBotConfig}>
              Load Bot Config
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
