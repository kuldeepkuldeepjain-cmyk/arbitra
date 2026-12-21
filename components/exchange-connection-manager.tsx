'use client'

import { useState, useEffect, useCallback } from 'react'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import {
  Plus, Trash2, Zap, CheckCircle2, XCircle, AlertCircle,
  Eye, EyeOff, RefreshCw, ExternalLink, Shield, ChevronDown,
  Wifi, WifiOff,
} from 'lucide-react'
import {
  saveExchangeAccount,
  testExchangeConnection,
  getExchangeAccounts,
  deleteExchangeAccount,
  createPaperSimulatorAccount,
  getTradingEnvironment,
} from '@/app/actions/exchanges'
import { getUserLoginIp } from '@/app/actions/user-session'
import { authClient } from '@/lib/auth-client'
import { SUPPORTED_EXCHANGES } from '@/lib/exchange-constants'

type Account = {
  id: number
  exchange: string
  label: string | null
  apiKeyHint: string | null
  hasApiKey: boolean
  isPaperSimulator: boolean
  tradeMode: string
  isActive: boolean | null
  testStatus: string | null
  lastTestedAt: Date | null
  createdAt: Date | null
}

const EXCHANGE_LOGOS: Record<string, string> = {
  binance: '#F0B90B', htx: '#347AF0', bybit: '#F7A600', bitget: '#00CDD7',
  okx: '#000', gateio: '#2354E6', mexc: '#2196F3',
  kraken: '#5741D9', coinbase: '#0052FF', poloniex: '#00C353',
  cryptocom: '#103F68', phemex: '#4E58EF', bingx: '#1DB8E5', lbank: '#FF6600',
}

export function ExchangeConnectionManager() {
  const { data: session } = authClient.useSession()
  const [accounts, setAccounts] = useState<Account[]>([])
  const [paperOnly, setPaperOnly] = useState(false)
  const [creatingSimulator, setCreatingSimulator] = useState(false)
  const supportedExchanges: Record<string, { name: string; hasPassphrase: boolean; docsUrl: string }> = SUPPORTED_EXCHANGES
  const [loading, setLoading] = useState(true)
  const [userIp, setUserIp] = useState<string | null>(null)
  const [loginTimestamp, setLoginTimestamp] = useState<Date | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [testingId, setTestingId] = useState<number | null>(null)
  const [deletingId, setDeletingId] = useState<number | null>(null)
  const [testResults, setTestResults] = useState<Record<number, { ok: boolean; message: string; balances?: Record<string, number> }>>({})
  const [showBalances, setShowBalances] = useState<Record<number, boolean>>({})

  // Form state
  const [form, setForm] = useState({
    exchangeId: '',
    label: '',
    apiKey: '',
    apiSecret: '',
    passphrase: '',
    tradeMode: 'read_only' as 'read_only' | 'live',
  })
  const [showSecret, setShowSecret] = useState(false)
  const [showPass, setShowPass] = useState(false)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [loadError, setLoadError] = useState('')

  const loadAccounts = useCallback(async () => {
    setLoading(true)
    try {
      setLoadError('')
      const [accs, environment] = await Promise.all([getExchangeAccounts(), getTradingEnvironment()])
      setAccounts(accs as Account[])
      setPaperOnly(environment.paperOnly)
      return environment.paperOnly
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load exchange connections.')
      setPaperOnly(true)
      return true
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadAccounts().then(async isPaperOnly => {
      if (isPaperOnly || !session?.user?.id) return
      try {
        const ipData = await getUserLoginIp(session.user.id)
        if (ipData) {
          setUserIp(ipData.ip)
          setLoginTimestamp(ipData.timestamp)
        }
      } catch (err) {
        console.error('Failed to load user IP:', err)
      }
    })
  }, [session?.user?.id, loadAccounts])

  const selectedExchangeMeta = supportedExchanges[form.exchangeId]

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError('')
    if (!form.exchangeId || !form.apiKey || !form.apiSecret) {
      setFormError('Exchange, API Key, and API Secret are required.')
      return
    }
    if (selectedExchangeMeta?.hasPassphrase && !form.passphrase) {
      setFormError('This exchange requires a passphrase.')
      return
    }
    setSaving(true)
    try {
      const savedAccount = await saveExchangeAccount({
        exchangeId: form.exchangeId,
        label: form.label || selectedExchangeMeta?.name || form.exchangeId,
        apiKey: form.apiKey.trim(),
        apiSecret: form.apiSecret.trim(),
        passphrase: form.passphrase.trim() || undefined,
        tradeMode: form.tradeMode,
      })
      const connection = await testExchangeConnection(savedAccount.id)
      setTestResults(prev => ({ ...prev, [savedAccount.id]: connection }))
      setForm({ exchangeId: '', label: '', apiKey: '', apiSecret: '', passphrase: '', tradeMode: 'read_only' })
      setShowForm(false)
      await loadAccounts()
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  const handleCreatePaperSimulator = async () => {
    setCreatingSimulator(true)
    setFormError('')
    try {
      const account = await createPaperSimulatorAccount()
      const result = await testExchangeConnection(account.id)
      setTestResults(previous => ({ ...previous, [account.id]: result }))
      await loadAccounts()
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Could not create the paper simulator.')
    } finally {
      setCreatingSimulator(false)
    }
  }

  const handleTest = async (id: number) => {
    setTestingId(id)
    try {
      const result = await testExchangeConnection(id)
      setTestResults(prev => ({ ...prev, [id]: result }))
      await loadAccounts()
    } finally {
      setTestingId(null)
    }
  }

  const handleDelete = async (id: number) => {
    setDeletingId(id)
    try {
      await deleteExchangeAccount(id)
      setAccounts(prev => prev.filter(a => a.id !== id))
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-foreground font-bold text-base sm:text-lg">{paperOnly ? 'Paper Trading Simulator' : 'Exchange API Connections'}</h2>
          <p className="text-muted-foreground text-xs sm:text-sm mt-0.5 hidden sm:block">{paperOnly ? 'Isolated test mode uses simulated fills and never submits exchange orders.' : 'Connect exchange accounts to enable live trading and balance monitoring'}</p>
        </div>
        {!loading && !paperOnly && (
          <Button
            onClick={() => setShowForm(v => !v)}
            className="bg-amber-500 hover:bg-amber-600 text-black font-semibold gap-1.5 text-xs sm:text-sm shrink-0 px-3 sm:px-4"
          >
            <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            Add Exchange
          </Button>
        )}
      </div>

      <p role="note" className="rounded-lg border border-amber-500/20 bg-amber-500/5 px-3 py-2 text-sm leading-relaxed text-muted-foreground">
        KuCoin is disabled because its API rejects requests from this U.S.-based server. Existing saved accounts remain visible for cleanup, but cannot be tested or used for trading.
      </p>

      {!loading && paperOnly && (
        <Card className="border-blue-500/20 bg-blue-500/5 p-5 sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-semibold text-blue-700">Preview is paper-only</p>
              <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted-foreground">This test database is isolated from production. Exchange credentials and transfers are disabled; simulated orders use public market prices only.</p>
            </div>
            <Button onClick={handleCreatePaperSimulator} disabled={creatingSimulator} className="shrink-0 bg-blue-500 text-foreground hover:bg-blue-400">
              {creatingSimulator ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              {creatingSimulator ? 'Preparing...' : accounts.some(account => account.isPaperSimulator) ? 'Refresh simulator' : 'Add paper simulator'}
            </Button>
          </div>
        </Card>
      )}

      {/* Add Exchange Form */}
      {!loading && !paperOnly && showForm && (
        <Card className="bg-card border-amber-500/30 p-4 sm:p-6 space-y-4 sm:space-y-5">
          <div className="flex items-center justify-between">
            <h3 className="text-foreground font-bold text-base flex items-center gap-2">
              <Shield className="w-4 h-4 text-amber-700" />
              Connect New Exchange
            </h3>
            <button onClick={() => setShowForm(false)} className="text-muted-foreground hover:text-foreground text-xl leading-none">&times;</button>
          </div>

          {/* Security Info — User IP */}
          {userIp && (
            <div className="rounded-xl border border-green-500/30 bg-green-500/5 p-3 flex items-start gap-3">
              <Shield className="w-4 h-4 text-green-700 mt-0.5 flex-shrink-0" />
              <div className="text-xs text-green-700">
                <p className="font-semibold">Secure Connection Detected</p>
                <p className="text-green-700/80 mt-1">
                  Your login IP: <span className="font-mono font-bold">{userIp}</span>
                  {loginTimestamp && (
                    <> • Last login: {new Date(loginTimestamp).toLocaleString()}</>
                  )}
                </p>
              </div>
            </div>
          )}

          <form onSubmit={handleSave} className="space-y-3 sm:space-y-4">
            {/* Exchange picker */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              <div>
                <label className="text-muted-foreground text-xs uppercase tracking-wider mb-1.5 block">Exchange <span className="text-red-700">*</span></label>
                <div className="relative">
                  <select
                    value={form.exchangeId}
                    onChange={e => setForm(f => ({ ...f, exchangeId: e.target.value, label: '' }))}
                    className="w-full appearance-none bg-muted border border-border rounded-lg px-4 py-2.5 text-foreground focus:outline-none focus:border-amber-500/50 pr-10"
                    required
                  >
                    <option value="">Select exchange...</option>
                    {Object.entries(supportedExchanges).map(([id, meta]) => (
                      <option key={id} value={id}>{meta.name}</option>
                    ))}
                  </select>
                  <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                </div>
                {selectedExchangeMeta && (
                  <a
                    href={selectedExchangeMeta.docsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-amber-700 text-xs mt-1 flex items-center gap-1 hover:text-amber-700"
                  >
                    <ExternalLink className="w-3 h-3" /> Get API keys from {selectedExchangeMeta.name}
                  </a>
                )}
              </div>
              <div>
                <label className="text-muted-foreground text-xs uppercase tracking-wider mb-1.5 block">Label (optional)</label>
                <input
                  type="text"
                  value={form.label}
                  onChange={e => setForm(f => ({ ...f, label: e.target.value }))}
                  placeholder={selectedExchangeMeta?.name ?? 'My Account'}
                  className="w-full bg-muted border border-border rounded-lg px-4 py-2.5 text-foreground placeholder-muted-foreground focus:outline-none focus:border-amber-500/50"
                />
              </div>
            </div>

            {/* API Key */}
            <div>
              <label className="text-muted-foreground text-xs uppercase tracking-wider mb-1.5 block">API Key <span className="text-red-700">*</span></label>
              <input
                type="text"
                value={form.apiKey}
                onChange={e => setForm(f => ({ ...f, apiKey: e.target.value }))}
                placeholder="Paste your API key here"
                className="w-full bg-muted border border-border rounded-lg px-4 py-2.5 text-foreground placeholder-muted-foreground font-mono text-sm focus:outline-none focus:border-amber-500/50"
                required
                autoComplete="off"
              />
            </div>

            {/* API Secret */}
            <div>
              <label className="text-muted-foreground text-xs uppercase tracking-wider mb-1.5 block">API Secret <span className="text-red-700">*</span></label>
              <div className="relative">
                <input
                  type={showSecret ? 'text' : 'password'}
                  value={form.apiSecret}
                  onChange={e => setForm(f => ({ ...f, apiSecret: e.target.value }))}
                  placeholder="Paste your API secret here"
                  className="w-full bg-muted border border-border rounded-lg px-4 py-2.5 pr-11 text-foreground placeholder-muted-foreground font-mono text-sm focus:outline-none focus:border-amber-500/50"
                  required
                  autoComplete="off"
                />
                <button type="button" onClick={() => setShowSecret(v => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                  {showSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Passphrase — only for exchanges that need it */}
            {selectedExchangeMeta?.hasPassphrase && (
              <div>
                <label className="text-muted-foreground text-xs uppercase tracking-wider mb-1.5 block">
                  Passphrase <span className="text-red-700">*</span>
                  <span className="text-muted-foreground ml-1 normal-case">(required for {selectedExchangeMeta.name})</span>
                </label>
                <div className="relative">
                  <input
                    type={showPass ? 'text' : 'password'}
                    value={form.passphrase}
                    onChange={e => setForm(f => ({ ...f, passphrase: e.target.value }))}
                    placeholder="Enter passphrase"
                    className="w-full bg-muted border border-border rounded-lg px-4 py-2.5 pr-11 text-foreground placeholder-muted-foreground font-mono text-sm focus:outline-none focus:border-amber-500/50"
                    autoComplete="off"
                  />
                  <button type="button" onClick={() => setShowPass(v => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            {/* Trade Mode */}
            <div>
              <label className="text-muted-foreground text-xs uppercase tracking-wider mb-2 block">Trade Mode</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3">
                {([
                  { value: 'read_only', label: 'Read Only', desc: 'View balances and prices. No orders placed.', icon: Eye, color: 'border-blue-500/40 bg-blue-500/5 text-blue-700' },
                  { value: 'live', label: 'Live Trading', desc: 'Place real orders. Use with caution.', icon: Zap, color: 'border-amber-500/40 bg-amber-500/5 text-amber-700' },
                ] as const).map(opt => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setForm(f => ({ ...f, tradeMode: opt.value }))}
                    className={`p-3 rounded-xl border-2 text-left transition-all ${
                      form.tradeMode === opt.value ? opt.color : 'border-border hover:border-border'
                    }`}
                  >
                    <opt.icon className={`w-4 h-4 mb-1 ${form.tradeMode === opt.value ? '' : 'text-muted-foreground'}`} />
                    <p className={`text-sm font-semibold ${form.tradeMode === opt.value ? '' : 'text-foreground'}`}>{opt.label}</p>
                    <p className="text-xs text-muted-foreground mt-0.5 leading-tight">{opt.desc}</p>
                  </button>
                ))}
              </div>
              {form.tradeMode === 'live' && (
                <p className="text-amber-700/80 text-xs mt-2 flex items-start gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />
                  Live mode will place real orders with real funds. Ensure your API key has trading permissions and IP whitelisting is configured.
                </p>
              )}
            </div>

            {formError && (
              <p className="text-red-700 text-sm bg-red-400/10 border border-red-400/20 rounded-lg px-3 py-2">{formError}</p>
            )}

            <div className="flex gap-3 pt-2">
              <Button type="button" variant="ghost" onClick={() => setShowForm(false)} className="border border-border text-foreground hover:bg-muted">
                Cancel
              </Button>
              <Button type="submit" disabled={saving} className="bg-amber-500 hover:bg-amber-600 text-black font-bold gap-2">
                {saving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                {saving ? 'Saving...' : 'Save & Connect'}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {loadError && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2 text-sm text-red-700">
          <span>{loadError}</span>
          <Button size="sm" variant="ghost" onClick={loadAccounts} className="text-red-700 hover:bg-red-500/10">Retry</Button>
        </div>
      )}

      {/* Connected Accounts List */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2].map(i => (
            <div key={i} className="h-24 rounded-xl bg-muted/40 animate-pulse" />
          ))}
        </div>
      ) : accounts.length === 0 ? (
        <Card className="bg-card border-border p-12 text-center">
          <WifiOff className="w-12 h-12 text-foreground mx-auto mb-3" />
          <p className="text-muted-foreground font-semibold text-base">No exchanges connected</p>
          <p className="text-muted-foreground text-sm mt-1">Add an exchange account to start live trading or monitoring balances.</p>
          <Button onClick={() => setShowForm(true)} className="mt-4 bg-amber-500 hover:bg-amber-600 text-black font-semibold gap-2">
            <Plus className="w-4 h-4" /> Connect First Exchange
          </Button>
        </Card>
      ) : (
        <div className="space-y-3">
          {accounts.map(acc => {
            const meta = supportedExchanges[acc.exchange]
            const color = EXCHANGE_LOGOS[acc.exchange] ?? '#888'
            const isLive = acc.tradeMode === 'live'
            const testResult = testResults[acc.id]
            const lastTest = acc.testStatus

            return (
              <Card key={acc.id} className="bg-card border-border p-4 sm:p-5">
                <div className="flex items-start justify-between gap-3">
                  {/* Left: info */}
                  <div className="flex items-start gap-3 min-w-0">
                    {/* Exchange dot */}
                    <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex-shrink-0 flex items-center justify-center text-xs font-black border border-border"
                      style={{ background: `${color}18`, color }}>
                      {(meta?.name ?? acc.exchange).slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-foreground font-bold text-sm">{acc.label ?? meta?.name ?? acc.exchange}</span>
                        <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-xs font-semibold border ${
                          isLive ? 'border-amber-500/30 bg-amber-500/10 text-amber-700' : 'border-blue-500/30 bg-blue-500/10 text-blue-700'
                        }`}>
                          {isLive ? <Zap className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                          {isLive ? 'Live' : 'Read Only'}
                        </span>
                        {lastTest === 'ok' && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-xs font-semibold border border-green-500/30 bg-green-500/10 text-green-700">
                            <Wifi className="w-3 h-3" /> {acc.isPaperSimulator ? 'Simulator Ready' : 'Connected'}
                          </span>
                        )}
                        {lastTest && lastTest !== 'ok' && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-xs font-semibold border border-red-500/30 bg-red-500/10 text-red-700">
                            <WifiOff className="w-3 h-3" /> Error
                          </span>
                        )}
                      </div>
                      <p className="mt-1 truncate text-xs font-mono text-muted-foreground">
                        {acc.isPaperSimulator ? 'No exchange credentials · public prices only' : acc.apiKeyHint ? `Key ${acc.apiKeyHint}` : 'No exchange key'}
                      </p>
                      {acc.lastTestedAt && (
                        <p className="text-muted-foreground text-xs mt-0.5 hidden sm:block">
                          Last tested: {new Date(acc.lastTestedAt).toLocaleString()}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Right: actions */}
                  <div className="flex items-center gap-1.5 sm:gap-2 flex-shrink-0">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleTest(acc.id)}
                      disabled={testingId === acc.id}
                      className="border border-border text-foreground hover:bg-muted hover:text-foreground gap-1 px-2 sm:px-3 text-xs sm:text-sm"
                    >
                      {testingId === acc.id
                        ? <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        : <Zap className="w-3.5 h-3.5" />}
                      Test
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleDelete(acc.id)}
                      disabled={deletingId === acc.id}
                      className="border border-red-900/40 text-red-700 hover:bg-red-500/10 hover:text-red-700 px-2 sm:px-3"
                    >
                      {deletingId === acc.id
                        ? <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        : <Trash2 className="w-3.5 h-3.5" />}
                    </Button>
                  </div>
                </div>

                {/* Test result */}
                {testResult && (
                  <div className={`mt-3 rounded-lg px-3 py-2 border text-sm flex items-start gap-2 ${
                    testResult.ok
                      ? 'bg-green-500/10 border-green-500/20 text-green-700'
                      : 'bg-red-500/10 border-red-500/20 text-red-700'
                  }`}>
                    {testResult.ok ? <CheckCircle2 className="w-4 h-4 mt-0.5 flex-shrink-0" /> : <XCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />}
                    <div className="min-w-0">
                      <p>{testResult.message}</p>
                      {testResult.ok && testResult.balances && Object.keys(testResult.balances).length > 0 && (
                        <div className="mt-2">
                          <button
                            onClick={() => setShowBalances(prev => ({ ...prev, [acc.id]: !prev[acc.id] }))}
                            className="text-green-700 text-xs underline underline-offset-2"
                          >
                            {showBalances[acc.id] ? 'Hide' : 'Show'} balances ({Object.keys(testResult.balances).length} coins)
                          </button>
                          {showBalances[acc.id] && (
                            <div className="mt-2 flex flex-wrap gap-2">
                              {Object.entries(testResult.balances).slice(0, 20).map(([coin, amt]) => (
                                <span key={coin} className="px-2 py-0.5 bg-green-500/10 rounded text-xs font-mono">
                                  {coin}: {Number(amt).toLocaleString(undefined, { maximumFractionDigits: 6 })}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Previous error from DB */}
                {!testResult && lastTest && lastTest !== 'ok' && (
                  <p className="mt-2 text-xs text-red-700/70 font-mono truncate">{lastTest}</p>
                )}
              </Card>
            )
          })}
        </div>
      )}

      {/* Security note */}
      <div className="flex items-start gap-3 p-3 sm:p-4 rounded-xl bg-muted/50 border border-border">
        <Shield className="w-4 h-4 sm:w-5 sm:h-5 text-amber-700 flex-shrink-0 mt-0.5" />
        <div className="min-w-0">
          <p className="text-foreground text-sm font-semibold">API Key Security</p>
          <p className="text-muted-foreground text-xs mt-0.5 leading-relaxed">
            Exchange credentials stay on the server and are never returned to the browser. In production, use least-privilege keys with withdrawals disabled; Preview uses the credential-free simulator.
          </p>
        </div>
      </div>
    </div>
  )
}
