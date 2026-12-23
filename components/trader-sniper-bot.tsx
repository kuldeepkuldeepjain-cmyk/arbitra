'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import useSWR from 'swr'
import { AlertTriangle, ArrowUpRight, Bot, Check, Clock3, Loader2, RefreshCw, Settings2, ShieldCheck, Zap } from 'lucide-react'
import { getBotTradeAccounts } from '@/app/actions/arbitrage-bot'
import { getTraderSniperConfig, runTraderSniperAutoBuy, saveTraderSniperConfig, scanTraderSniperOpportunities, type TraderSniperConfig } from '@/app/actions/trader-sniper'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'

type Opportunity = Awaited<ReturnType<typeof scanTraderSniperOpportunities>>[number]
type Account = Awaited<ReturnType<typeof getBotTradeAccounts>>[number]
type OpportunityFilter = 'all' | 'eligible' | 'review'
type OpportunitySort = 'net' | 'spread'

const COINS = ['BTC', 'ETH', 'BNB', 'SOL', 'XRP', 'DOGE', 'ADA', 'AVAX', 'LINK', 'ARB', 'SUI', 'AAVE', 'UNI', 'FET', 'SHIB', 'PEPE', 'BONK']
const NETWORKS = ['TRC20', 'BEP20', 'ERC20', 'SOL', 'Polygon', 'Avalanche', 'BTC', 'XRP', 'ADA']
const TRANSFER_MINS: Record<string, number> = { TRC20: 3, BEP20: 3, ERC20: 12, SOL: 1, Polygon: 3, Avalanche: 5, BTC: 40, XRP: 1, ADA: 5 }

async function loadTraderSniperConfig() {
  let timeoutId: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      getTraderSniperConfig(),
      new Promise<never>((_, reject) => {
        timeoutId = setTimeout(() => reject(new Error('Sniper settings request timed out.')), 15_000)
      }),
    ])
  } finally {
    if (timeoutId) clearTimeout(timeoutId)
  }
}

function isEligible(opp: Opportunity, config: TraderSniperConfig, accounts: Account[]) {
  const buy = config.autoBuyEnabled && config.autoBuyBuyAccountId
    ? accounts.find(account => account.id === config.autoBuyBuyAccountId && account.exchangeLabel.toLowerCase() === opp.buyExchange.toLowerCase())
    : accounts.find(account => account.exchangeLabel.toLowerCase() === opp.buyExchange.toLowerCase())
  const sell = config.autoBuyEnabled && config.autoBuySellAccountId
    ? accounts.find(account => account.id === config.autoBuySellAccountId && account.exchangeLabel.toLowerCase() === opp.sellExchange.toLowerCase())
    : accounts.find(account => account.exchangeLabel.toLowerCase() === opp.sellExchange.toLowerCase())
  const network = ({ BTC: 'BTC', ETH: 'ERC20', BNB: 'BEP20', SOL: 'SOL', XRP: 'XRP', ADA: 'ADA', AVAX: 'Avalanche', MATIC: 'Polygon' } as Record<string, string>)[opp.symbol] ?? config.preferredNetworks[0]
  const estimatedNet = config.tradeAmountUsd * (opp.netProfit / 100)
  const transferTime = TRANSFER_MINS[network] ?? 5
  const blockers = [
    ...(!buy ? [`No tested live account for ${opp.buyExchange}`] : []),
    ...(!sell ? [`No tested live account for ${opp.sellExchange}`] : []),
    ...(buy && sell && buy.id === sell.id ? ['Use two separate exchange accounts'] : []),
    ...(!config.preferredNetworks.includes(network) ? [`${network} is not enabled in your network preferences`] : []),
    ...(opp.netProfit < config.minNetProfitPct ? [`Signal ${opp.netProfit.toFixed(2)}% is below your minimum`] : []),
    ...(estimatedNet < config.minNetProfitUsd ? [`Indicative profit $${estimatedNet.toFixed(2)} is below your minimum`] : []),
    ...(transferTime > config.maxTransferMin ? [`Estimated transfer ${transferTime}m exceeds your limit`] : []),
  ]
  return { eligible: blockers.length === 0, blockers, network, estimatedNet, transferTime }
}

export function TraderSniperBot({ onTrade }: { onTrade: (opportunity: Opportunity, amountUsd: number) => void }) {
  const { data: savedConfig, isLoading: configLoading, isValidating: refreshingConfig, mutate: refreshConfig } = useSWR('trader-sniper-config', loadTraderSniperConfig, { shouldRetryOnError: false })
  const [configOverride, setConfigOverride] = useState<TraderSniperConfig | null>(null)
  const config = configOverride ?? savedConfig ?? null
  const autoBuyArmed = Boolean(savedConfig?.enabled && savedConfig.autoScan && savedConfig.autoBuyEnabled && (!configOverride || JSON.stringify(configOverride) === JSON.stringify(savedConfig)))
  const { data: accounts = [] } = useSWR('trader-sniper-accounts', getBotTradeAccounts, { shouldRetryOnError: false })
  const marketKey = config ? `trader-sniper-market-${config.preferredCoins.join(',')}` : null
  const { data: opportunities, error: scanError, isValidating: scanning, mutate: refreshOpportunities } = useSWR<Opportunity[]>(marketKey, () => scanTraderSniperOpportunities(config?.preferredCoins ?? []), { revalidateOnFocus: false, shouldRetryOnError: false })
  const [saving, setSaving] = useState(false)
  const [scanTime, setScanTime] = useState<Date | null>(null)
  const [configOpen, setConfigOpen] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [opportunityFilter, setOpportunityFilter] = useState<OpportunityFilter>('all')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [opportunitySort, setOpportunitySort] = useState<OpportunitySort>('net')
  const scanInFlight = useRef(false)

  const runScan = useCallback(async (allowAutoBuy = false) => {
    if (scanInFlight.current) return
    scanInFlight.current = true
    setMessage(null)
    try {
      const result = await refreshOpportunities()
      if (result) {
        setScanTime(new Date())
        if (allowAutoBuy && autoBuyArmed) {
          const trade = await runTraderSniperAutoBuy()
          if (trade) setMessage(`Live buy ${trade.status === 'awaiting_withdrawal' ? 'filled' : 'needs review'} for ${trade.symbol}. Withdrawals and sells still require your confirmation.`)
        }
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not complete the Sniper scan.')
    } finally {
      scanInFlight.current = false
    }
  }, [autoBuyArmed, refreshOpportunities])

  useEffect(() => {
    if (!config?.enabled || !config.autoScan) return
    const timer = setInterval(() => { void runScan(true) }, config.scanIntervalSeconds * 1000)
    return () => clearInterval(timer)
  }, [config?.enabled, config?.autoScan, config?.scanIntervalSeconds, runScan])

  const visibleOpps = useMemo(() => {
    if (!config || !opportunities) return []
    return opportunities
      .filter(opp => config.preferredCoins.includes(opp.symbol))
      .map(opp => ({ opportunity: opp, checks: isEligible(opp, config, accounts) }))
      .sort((a, b) => Number(b.checks.eligible) - Number(a.checks.eligible) || b.opportunity.netProfit - a.opportunity.netProfit)
      .slice(0, 40)
  }, [config, opportunities, accounts])

  const eligibleCount = visibleOpps.filter(item => item.checks.eligible).length
  const blockedCount = visibleOpps.length - eligibleCount
  const filteredOpps = useMemo(() => visibleOpps
    .filter(item => opportunityFilter === 'all' || (opportunityFilter === 'eligible' ? item.checks.eligible : !item.checks.eligible))
    .filter(item => categoryFilter === 'all' || item.opportunity.category === categoryFilter)
    .sort((a, b) => opportunitySort === 'net' ? b.opportunity.netProfit - a.opportunity.netProfit : b.opportunity.spread - a.opportunity.spread)
    .slice(0, 20), [visibleOpps, opportunityFilter, categoryFilter, opportunitySort])

  const updateConfig = (patch: Partial<TraderSniperConfig>) => {
    if (config) setConfigOverride({ ...config, ...patch })
  }

  const saveConfig = async () => {
    if (!config) return
    setSaving(true)
    setMessage(null)
    try {
      const saved = await saveTraderSniperConfig(config)
      setConfigOverride(saved)
      await refreshConfig()
      setMessage('Your personal sniper settings are saved.')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not save settings.')
    } finally {
      setSaving(false)
    }
  }

  if (configLoading && !config) return <div role="status" className="flex min-h-48 items-center justify-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />Loading your Sniper Bot settings…</div>

  if (!config) return (
    <section role="alert" className="flex min-h-48 flex-col items-center justify-center gap-3 rounded-xl border border-destructive/25 bg-destructive/5 p-6 text-center">
      <AlertTriangle aria-hidden="true" className="size-5 text-destructive" />
      <div>
        <h2 className="font-semibold text-foreground">Sniper Bot settings couldn&apos;t load</h2>
        <p className="mt-1 max-w-md text-sm leading-relaxed text-muted-foreground">Your settings are still saved. Check that you&apos;re signed in, then retry the secure settings request.</p>
      </div>
      <Button variant="outline" onClick={() => { void refreshConfig().catch(() => undefined) }} disabled={refreshingConfig}>
        {refreshingConfig ? <Loader2 data-icon="inline-start" className="animate-spin" /> : <RefreshCw data-icon="inline-start" />}
        {refreshingConfig ? 'Retrying…' : 'Retry settings'}
      </Button>
    </section>
  )

  return (
    <div className="flex flex-col gap-5">
      <Card className="overflow-hidden border-primary/20 bg-card">
        <div className="flex flex-col gap-5 bg-primary/5 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="flex items-start gap-3">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground"><Zap aria-hidden="true" className="size-5" /></div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold text-foreground">Sniper Bot</h2>
                <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${config.enabled ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground'}`}>
                  {config.enabled ? config.autoScan ? 'Monitoring' : 'Armed · manual scan' : 'Paused'}
                </span>
              </div>
              <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted-foreground">Live opportunity scanning with configurable thresholds and optional automatic live buys, while keeping transfers and sells under your control.</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setConfigOpen(open => !open)} aria-expanded={configOpen}>
              <Settings2 data-icon="inline-start" />Settings
            </Button>
            <Button onClick={() => void runScan(true)} disabled={scanning}>
              {scanning ? <Loader2 data-icon="inline-start" className="animate-spin" /> : <RefreshCw data-icon="inline-start" />}
              {autoBuyArmed ? 'Scan & auto-buy' : 'Scan now'}
            </Button>
          </div>
        </div>
        <div className="grid grid-cols-2 divide-x divide-border border-t border-border sm:grid-cols-4">
          <div className="flex flex-col gap-1 px-4 py-3 sm:px-5"><span className="text-[11px] font-medium text-muted-foreground">Matching opportunities</span><span className="font-mono text-lg font-semibold text-foreground">{visibleOpps.length}</span></div>
          <div className="flex flex-col gap-1 px-4 py-3 sm:px-5"><span className="text-[11px] font-medium text-muted-foreground">Ready to review</span><span className="font-mono text-lg font-semibold text-primary">{eligibleCount}</span></div>
          <div className="flex flex-col gap-1 border-t border-border px-4 py-3 sm:border-t-0 sm:px-5"><span className="text-[11px] font-medium text-muted-foreground">Needs review</span><span className="font-mono text-lg font-semibold text-foreground">{blockedCount}</span></div>
          <div className="flex flex-col gap-1 border-t border-border px-4 py-3 sm:border-t-0 sm:px-5"><span className="text-[11px] font-medium text-muted-foreground">Last scan</span><span className="truncate text-sm font-medium text-foreground">{scanTime ? scanTime.toLocaleTimeString() : opportunities ? 'Snapshot loaded' : 'Not scanned yet'}</span></div>
        </div>
      </Card>

      <div role="note" className="flex items-start gap-2 rounded-xl border border-primary/15 bg-primary/5 p-3 text-xs leading-relaxed text-muted-foreground">
        <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
        {autoBuyArmed ? 'Automatic live buys are enabled for eligible signals while the Sniper Bot tab is open. Each buy is rechecked server-side; withdrawals and sells always require separate confirmation.' : config.autoBuyEnabled ? 'Automatic live-buy settings are not active until you save them.' : 'Scanner spreads are indicative; estimated net subtracts trading fees but excludes network and withdrawal fees. Manual live orders still require your explicit confirmation.'}
      </div>

      {message && <p role="status" className="text-sm text-primary">{message}</p>}
      {scanError && <p role="alert" className="rounded-lg border border-destructive/25 bg-destructive/5 p-3 text-sm text-destructive">Could not refresh market opportunities. Please scan again.</p>}

      {configOpen && (
        <Card className="border-border">
          <div className="flex items-center justify-between gap-3 border-b border-border p-4">
            <div><h3 className="font-semibold text-foreground">Personal strategy settings</h3><p className="text-xs text-muted-foreground">Saved only to your account.</p></div>
            <Button variant="outline" size="sm" onClick={() => updateConfig({ enabled: !config.enabled, ...(!config.enabled ? {} : { autoBuyEnabled: false }) })}>{config.enabled ? 'Pause bot' : 'Arm bot'}</Button>
          </div>
          <div className="flex flex-col gap-5 p-4">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">Trade amount (USD)<input type="number" min="50" max="2500" step="25" value={config.tradeAmountUsd} onChange={event => updateConfig({ tradeAmountUsd: Number(event.target.value) })} className="rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground" /></label>
              <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">Minimum net signal (%)<input type="number" min="0" max="10" step="0.05" value={config.minNetProfitPct} onChange={event => updateConfig({ minNetProfitPct: Number(event.target.value) })} className="rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground" /></label>
              <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">Minimum indicative profit (USD)<input type="number" min="0" max="500" step="0.5" value={config.minNetProfitUsd} onChange={event => updateConfig({ minNetProfitUsd: Number(event.target.value) })} className="rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground" /></label>
              <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">Max transfer time (min)<input type="number" min="1" max="120" step="1" value={config.maxTransferMin} onChange={event => updateConfig({ maxTransferMin: Number(event.target.value) })} className="rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground" /></label>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2 text-sm text-foreground"><input type="checkbox" checked={config.autoScan} onChange={event => updateConfig({ autoScan: event.target.checked, ...(event.target.checked ? { enabled: true } : { autoBuyEnabled: false }) })} className="size-4 accent-primary" />Auto-scan while the Sniper Bot tab is open</label>
              <select aria-label="Auto-scan interval" value={config.scanIntervalSeconds} onChange={event => updateConfig({ scanIntervalSeconds: Number(event.target.value) as TraderSniperConfig['scanIntervalSeconds'] })} className="rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"><option value={15}>Every 15 sec</option><option value={30}>Every 30 sec</option><option value={60}>Every 60 sec</option></select>
            </div>
            <div className="flex flex-col gap-4 rounded-lg border border-primary/20 bg-primary/5 p-4">
              <label className="flex items-start gap-3 text-sm font-medium text-foreground">
                <input type="checkbox" checked={config.autoBuyEnabled} onChange={event => updateConfig({ autoBuyEnabled: event.target.checked, ...(event.target.checked ? { enabled: true, autoScan: true } : {}) })} className="mt-0.5 size-4 accent-primary" />
                <span>Automatically submit eligible live buys
                  <span className="mt-1 block text-xs font-normal leading-relaxed text-muted-foreground">Only buys are automatic. No transfer or sell is submitted automatically. The bot runs only while the Sniper Bot tab is open, auto-scan is enabled, and the selected live accounts remain tested.</span>
                </span>
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">Live buy account
                  <select value={config.autoBuyBuyAccountId ?? ''} onChange={event => updateConfig({ autoBuyBuyAccountId: event.target.value ? Number(event.target.value) : null })} className="rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground">
                    <option value="">Select a tested live account</option>
                    {accounts.map(account => <option key={account.id} value={account.id}>{account.exchangeLabel}{account.label ? ` · ${account.label}` : ''}</option>)}
                  </select>
                </label>
                <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">Live sell account
                  <select value={config.autoBuySellAccountId ?? ''} onChange={event => updateConfig({ autoBuySellAccountId: event.target.value ? Number(event.target.value) : null })} className="rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground">
                    <option value="">Select a different tested live account</option>
                    {accounts.filter(account => account.id !== config.autoBuyBuyAccountId).map(account => <option key={account.id} value={account.id}>{account.exchangeLabel}{account.label ? ` · ${account.label}` : ''}</option>)}
                  </select>
                </label>
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">Each live buy uses the configured amount ($50–$2,500) and existing profit/slippage checks. A pending or unresolved trade stops further auto-buys until you review it.</p>
            </div>
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Coins to watch</p>
              <div className="flex flex-wrap gap-2">{COINS.map(coin => <button key={coin} type="button" aria-pressed={config.preferredCoins.includes(coin)} onClick={() => updateConfig({ preferredCoins: config.preferredCoins.includes(coin) ? config.preferredCoins.filter(item => item !== coin) : [...config.preferredCoins, coin] })} className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${config.preferredCoins.includes(coin) ? 'border-primary/40 bg-primary/10 text-primary' : 'border-border bg-background text-muted-foreground'}`}>{coin}</button>)}</div>
            </div>
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Preferred transfer networks</p>
              <div className="flex flex-wrap gap-2">{NETWORKS.map(network => <button key={network} type="button" aria-pressed={config.preferredNetworks.includes(network)} onClick={() => updateConfig({ preferredNetworks: config.preferredNetworks.includes(network) ? config.preferredNetworks.filter(item => item !== network) : [...config.preferredNetworks, network] })} className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${config.preferredNetworks.includes(network) ? 'border-primary/40 bg-primary/10 text-primary' : 'border-border bg-background text-muted-foreground'}`}>{network}</button>)}</div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
              <p className="text-xs text-muted-foreground">{config.autoBuyEnabled && !autoBuyArmed ? 'Auto-buy will start only after these settings are saved.' : autoBuyArmed ? 'Automatic live buying is active while the Sniper Bot tab is open.' : 'Live execution remains manual unless automatic buys are explicitly enabled.'}</p>
              <Button onClick={() => void saveConfig()} disabled={saving}>{saving ? <Loader2 data-icon="inline-start" className="animate-spin" /> : <Check data-icon="inline-start" />}Save settings</Button>
            </div>
          </div>
        </Card>
      )}

      <section aria-label="Market opportunities" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h3 className="font-semibold text-foreground">Market opportunities</h3><p className="text-xs text-muted-foreground">Ranked by fee-adjusted edge; last-price-only signals are marked higher risk.</p></div>
          <div className="flex flex-wrap gap-2">
            <label className="flex items-center gap-2 text-xs text-muted-foreground">Show
              <select aria-label="Filter opportunities" value={opportunityFilter} onChange={event => setOpportunityFilter(event.target.value as OpportunityFilter)} className="rounded-lg border border-input bg-background px-2.5 py-2 text-sm text-foreground">
                <option value="all">All signals</option><option value="eligible">Ready to review</option><option value="review">Needs review</option>
              </select>
            </label>
            <label className="flex items-center gap-2 text-xs text-muted-foreground">Category
              <select aria-label="Filter by category" value={categoryFilter} onChange={event => setCategoryFilter(event.target.value)} className="rounded-lg border border-input bg-background px-2.5 py-2 text-sm text-foreground">
                <option value="all">All categories</option><option value="major">Major</option><option value="alt">Alt</option><option value="defi">DeFi</option><option value="l2">Layer 2</option><option value="ai">AI</option><option value="meme">Meme</option>
              </select>
            </label>
            <label className="flex items-center gap-2 text-xs text-muted-foreground">Rank
              <select aria-label="Rank opportunities" value={opportunitySort} onChange={event => setOpportunitySort(event.target.value as OpportunitySort)} className="rounded-lg border border-input bg-background px-2.5 py-2 text-sm text-foreground">
                <option value="net">Net edge</option><option value="spread">Gross spread</option>
              </select>
            </label>
          </div>
        </div>
        <div className="flex flex-col gap-3">
          {scanning && !opportunities ? <div role="status" className="flex min-h-36 items-center justify-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />Loading market signals…</div> : filteredOpps.length === 0 ? (
            <Card className="flex min-h-40 flex-col items-center justify-center gap-2 border-dashed p-6 text-center"><Bot aria-hidden="true" className="size-7 text-primary" /><p className="font-semibold text-foreground">{visibleOpps.length === 0 ? 'No matching signals' : 'No signals match these filters'}</p><p className="max-w-md text-sm text-muted-foreground">{visibleOpps.length === 0 ? 'Scan the market or adjust your coin and profit filters. Connect and test two live exchanges to enable guarded execution.' : 'Try another category or show all signals.'}</p></Card>
          ) : filteredOpps.map(({ opportunity, checks }) => (
            <Card key={opportunity.id} className="border-border p-4 transition-colors hover:border-primary/30 sm:p-5">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2"><h4 className="text-base font-bold text-foreground">{opportunity.symbol} / USDT</h4><span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${opportunity.risk === 'Low' ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground'}`}>{opportunity.risk} risk</span><span className="text-xs text-muted-foreground">{opportunity.category}</span></div>
                  <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm"><span className="text-muted-foreground">Buy <strong className="text-foreground">{opportunity.buyExchange}</strong> <span className="font-mono text-foreground">${opportunity.buyPrice.toPrecision(6)}</span></span><ArrowUpRight aria-hidden="true" className="size-4 text-primary" /><span className="text-muted-foreground">Sell <strong className="text-foreground">{opportunity.sellExchange}</strong> <span className="font-mono text-foreground">${opportunity.sellPrice.toPrecision(6)}</span></span></div>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground"><span>Spread <strong className="font-mono text-foreground">{opportunity.spread.toFixed(3)}%</strong></span><span>Taker fees est. <strong className="font-mono text-foreground">{opportunity.tradeFeePct.toFixed(2)}%</strong></span><span>After fees est. <strong className="font-mono text-foreground">{opportunity.netProfit.toFixed(3)}% · ${(config.tradeAmountUsd * opportunity.netProfit / 100).toFixed(2)}</strong></span></div>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground"><span>{opportunity.priceBasis === 'bid-ask' ? 'Executable bid/ask quotes' : 'Last-price approximation · higher execution risk'}</span><span>{opportunity.quoteAgeSeconds == null ? 'Exchange quote time unavailable' : `Quote age ${opportunity.quoteAgeSeconds.toFixed(1)}s`}</span><span>Trading fees only; excludes withdrawal/network costs</span><span>Order-book depth/volume unavailable; verify before execution</span></div>
                  <div className="mt-3 flex items-start gap-2 text-xs">{checks.eligible ? <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" /> : <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />}<span className={checks.eligible ? 'text-primary' : 'text-muted-foreground'}>{checks.eligible ? `Account checks pass · ${checks.network} · ~${checks.transferTime} min` : checks.blockers.join(' · ')}</span></div>
                </div>
                <div className="flex shrink-0 items-center justify-between gap-3 sm:flex-col sm:items-end"><span className="flex items-center gap-1.5 text-xs text-muted-foreground"><Clock3 aria-hidden="true" className="size-3.5" />{new Date(opportunity.detectedAt).toLocaleTimeString()}</span><Button disabled={!checks.eligible} onClick={() => onTrade(opportunity, config.tradeAmountUsd)}>Review trade<ArrowUpRight data-icon="inline-end" /></Button></div>
              </div>
            </Card>
          ))}
        </div>
      </section>
    </div>
  )
}
