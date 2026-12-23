'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { getArbitrageOpportunities, getPortfolio } from '@/app/actions/arbitrage'
import { authClient } from '@/lib/auth-client'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ArrowLeft, LogOut, TrendingUp, BarChart3, PieChart } from 'lucide-react'

type Opportunity = Awaited<ReturnType<typeof getArbitrageOpportunities>>[number]
type PortfolioPosition = Awaited<ReturnType<typeof getPortfolio>>[number]

export function AnalyticsClient({ user }: { user: { id: string; name: string; email: string; role: string } }) {
  const router = useRouter()
  const [opportunities, setOpportunities] = useState<Opportunity[]>([])
  const [portfolio, setPortfolio] = useState<PortfolioPosition[]>([])
  const [loading, setLoading] = useState(true)

  async function loadData() {
    try {
      setLoading(true)
      const [opps, port] = await Promise.all([
        getArbitrageOpportunities(1000),
        getPortfolio(),
      ])
      setOpportunities(opps)
      setPortfolio(port)
    } catch (error) {
      console.error('Failed to load data:', error)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const handleLogout = async () => {
    await authClient.signOut()
    router.push('/sign-in')
  }

  // Calculate analytics
  const oppStats = {
    total: opportunities.length,
    scored: opportunities.filter((opportunity) => Number(opportunity.aiScore || 0) > 0).length,
    avgProfit: opportunities.length > 0
      ? opportunities.reduce((sum, opportunity) => sum + Number(opportunity.profitPercentage || 0), 0) / opportunities.length
      : 0,
    maxProfit: opportunities.length > 0
      ? Math.max(...opportunities.map((opportunity) => Number(opportunity.profitPercentage || 0)))
      : 0,
    minProfit: opportunities.length > 0
      ? Math.min(...opportunities.map((opportunity) => Number(opportunity.profitPercentage || 0)))
      : 0,
  }

  const portfolioStats = {
    positions: portfolio.length,
    totalValue: portfolio.reduce((sum, position) => sum + Number(position.currentValue || 0), 0),
    totalCost: portfolio.reduce((sum, position) => sum + (Number(position.quantity || 0) * Number(position.averageCost || 0)), 0),
  }

  const symbolStats = new Map<string, { count: number; avgProfit: number; maxProfit: number }>()
  opportunities.forEach((opp) => {
    if (!symbolStats.has(opp.symbol)) {
      symbolStats.set(opp.symbol, { count: 0, avgProfit: 0, maxProfit: 0 })
    }
    const stat = symbolStats.get(opp.symbol)!
    stat.count += 1
    stat.avgProfit = (stat.avgProfit * (stat.count - 1) + parseFloat(opp.profitPercentage)) / stat.count
    stat.maxProfit = Math.max(stat.maxProfit, parseFloat(opp.profitPercentage))
  })

  const exchangeStats = new Map<string, { count: number; opportunities: Set<string> }>()
  opportunities.forEach((opp) => {
    [opp.buyExchange, opp.sellExchange].forEach((ex) => {
      if (!exchangeStats.has(ex)) {
        exchangeStats.set(ex, { count: 0, opportunities: new Set() })
      }
      const stat = exchangeStats.get(ex)!
      stat.count += 1
      stat.opportunities.add(opp.symbol)
    })
  })

  const topSymbols = Array.from(symbolStats.entries())
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, 5)

  const topExchanges = Array.from(exchangeStats.entries())
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, 6)

  return (
    <div className="flex flex-col min-h-screen">
      {/* Header */}
      <header className="border-b border-border bg-muted/50 backdrop-blur-sm sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={() => router.back()}
              className="p-2 hover:bg-muted rounded-lg transition-colors"
            >
              <ArrowLeft className="w-5 h-5 text-foreground" />
            </button>
            <h1 className="text-2xl font-bold text-foreground">Analytics Dashboard</h1>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleLogout}
            className="text-foreground hover:text-foreground hover:bg-muted"
          >
            <LogOut className="w-4 h-4 mr-2" />
            Sign Out
          </Button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl mx-auto px-6 py-8 w-full">
        {loading ? (
          <div className="text-center text-muted-foreground">
            <div className="animate-pulse">Loading analytics...</div>
          </div>
        ) : (
          <>
            {/* Opportunity Statistics */}
            <h2 className="text-xl font-bold text-foreground mb-4">Opportunity Statistics</h2>
            <div className="grid grid-cols-1 md:grid-cols-5 gap-4 mb-8">
              <Card className="bg-muted border-border p-6">
                <div className="text-muted-foreground text-sm mb-2">Total Found</div>
                <div className="text-3xl font-bold text-foreground">{oppStats.total}</div>
              </Card>
              <Card className="bg-muted border-border p-6">
                <div className="text-muted-foreground text-sm mb-2">AI Scored</div>
                <div className="text-3xl font-bold text-amber-700">{oppStats.scored}</div>
              </Card>
              <Card className="bg-muted border-border p-6">
                <div className="text-muted-foreground text-sm mb-2">Avg Profit</div>
                <div className="text-3xl font-bold text-green-700">{oppStats.avgProfit.toFixed(2)}%</div>
              </Card>
              <Card className="bg-muted border-border p-6">
                <div className="text-muted-foreground text-sm mb-2">Max Profit</div>
                <div className="text-3xl font-bold text-green-700">{oppStats.maxProfit.toFixed(2)}%</div>
              </Card>
              <Card className="bg-muted border-border p-6">
                <div className="text-muted-foreground text-sm mb-2">Min Profit</div>
                <div className="text-3xl font-bold text-amber-600">{oppStats.minProfit.toFixed(2)}%</div>
              </Card>
            </div>

            {/* Portfolio Statistics */}
            <h2 className="text-xl font-bold text-foreground mb-4">Portfolio Overview</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
              <Card className="bg-muted border-border p-6">
                <div className="text-muted-foreground text-sm mb-2">Holdings</div>
                <div className="text-3xl font-bold text-foreground">{portfolioStats.positions}</div>
              </Card>
              <Card className="bg-muted border-border p-6">
                <div className="text-muted-foreground text-sm mb-2">Total Value</div>
                <div className="text-3xl font-bold text-foreground">
                  ${portfolioStats.totalValue.toFixed(2)}
                </div>
              </Card>
              <Card className="bg-muted border-border p-6">
                <div className="text-muted-foreground text-sm mb-2">Cost Basis</div>
                <div className="text-3xl font-bold text-foreground">
                  ${portfolioStats.totalCost.toFixed(2)}
                </div>
              </Card>
            </div>

            {/* Top Symbols */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-8">
              <Card className="bg-muted border-border overflow-hidden">
                <div className="border-b border-border p-6">
                  <div className="flex items-center gap-2">
                    <TrendingUp className="w-5 h-5 text-amber-700" />
                    <h3 className="text-lg font-bold text-foreground">Top Symbols</h3>
                  </div>
                </div>
                <div className="divide-y divide-border">
                  {topSymbols.length === 0 ? (
                    <div className="p-6 text-muted-foreground text-sm">No data available</div>
                  ) : (
                    topSymbols.map(([symbol, stats]) => (
                      <div key={symbol} className="p-4 hover:bg-muted/30 transition-colors">
                        <div className="flex justify-between items-center mb-2">
                          <span className="font-semibold text-foreground">{symbol}</span>
                          <span className="text-sm text-muted-foreground">{stats.count} opps</span>
                        </div>
                        <div className="flex justify-between text-sm">
                          <span className="text-muted-foreground">Avg: {stats.avgProfit.toFixed(2)}%</span>
                          <span className="text-green-700">Max: {stats.maxProfit.toFixed(2)}%</span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </Card>

              <Card className="bg-muted border-border overflow-hidden">
                <div className="border-b border-border p-6">
                  <div className="flex items-center gap-2">
                    <BarChart3 className="w-5 h-5 text-blue-700" />
                    <h3 className="text-lg font-bold text-foreground">Exchange Activity</h3>
                  </div>
                </div>
                <div className="divide-y divide-border">
                  {topExchanges.length === 0 ? (
                    <div className="p-6 text-muted-foreground text-sm">No data available</div>
                  ) : (
                    topExchanges.map(([exchange, stats]) => (
                      <div key={exchange} className="p-4 hover:bg-muted/30 transition-colors">
                        <div className="flex justify-between items-center mb-2">
                          <span className="font-semibold text-foreground capitalize">{exchange}</span>
                          <span className="text-sm text-muted-foreground">{stats.count} trades</span>
                        </div>
                        <div className="text-sm text-muted-foreground">
                          {stats.opportunities.size} unique pairs
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </Card>
            </div>

            {/* Insights */}
            <Card className="bg-muted border-border p-6">
              <h3 className="text-lg font-bold text-foreground mb-4">Key Insights</h3>
              <div className="space-y-3 text-sm">
                {oppStats.total > 0 && (
                  <div className="flex items-start gap-3">
                    <div className="w-2 h-2 bg-green-400 rounded-full mt-1.5 flex-shrink-0" />
                    <p className="text-foreground">
                      Found {oppStats.total} total opportunities with an average profit margin of{' '}
                      <span className="font-semibold text-green-700">{oppStats.avgProfit.toFixed(2)}%</span>
                    </p>
                  </div>
                )}
                {oppStats.scored > 0 && (
                  <div className="flex items-start gap-3">
                    <div className="w-2 h-2 bg-amber-400 rounded-full mt-1.5 flex-shrink-0" />
                    <p className="text-foreground">
                      {oppStats.scored} opportunities have been scored with AI analysis
                    </p>
                  </div>
                )}
                {topSymbols.length > 0 && (
                  <div className="flex items-start gap-3">
                    <div className="w-2 h-2 bg-blue-400 rounded-full mt-1.5 flex-shrink-0" />
                    <p className="text-foreground">
                      <span className="font-semibold text-foreground">{topSymbols[0][0]}</span> is the most
                      active symbol with {topSymbols[0][1].count} opportunities
                    </p>
                  </div>
                )}
                {portfolioStats.positions > 0 && (
                  <div className="flex items-start gap-3">
                    <div className="w-2 h-2 bg-purple-400 rounded-full mt-1.5 flex-shrink-0" />
                    <p className="text-foreground">
                      You&apos;re currently holding{' '}
                      <span className="font-semibold text-foreground">{portfolioStats.positions}</span> positions
                      worth ${portfolioStats.totalValue.toFixed(2)}
                    </p>
                  </div>
                )}
              </div>
            </Card>
          </>
        )}
      </main>
    </div>
  )
}
