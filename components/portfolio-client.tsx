'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { getPortfolio, updatePortfolio } from '@/app/actions/arbitrage'
import { authClient } from '@/lib/auth-client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card } from '@/components/ui/card'
import { ArrowLeft, Plus, Trash2, TrendingUp, TrendingDown } from 'lucide-react'

type PortfolioPosition = Awaited<ReturnType<typeof getPortfolio>>[number]

export function PortfolioClient({ user }: { user: { id: string; name: string; email: string } }) {
  const router = useRouter()
  const [portfolio, setPortfolio] = useState<PortfolioPosition[]>([])
  const [loading, setLoading] = useState(true)
  const [showAddForm, setShowAddForm] = useState(false)
  const [formData, setFormData] = useState({
    symbol: '',
    quantity: '',
    price: '',
  })

  async function loadPortfolio() {
    try {
      setLoading(true)
      const data = await getPortfolio()
      setPortfolio(data)
    } catch (error) {
      console.error('Failed to load portfolio:', error)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadPortfolio()
  }, [])

  const handleAddPosition = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formData.symbol || !formData.quantity || !formData.price) return

    try {
      await updatePortfolio(
        formData.symbol.toUpperCase(),
        parseFloat(formData.quantity),
        parseFloat(formData.price)
      )
      setFormData({ symbol: '', quantity: '', price: '' })
      setShowAddForm(false)
      await loadPortfolio()
    } catch (error) {
      console.error('Failed to add position:', error)
    }
  }

  const handleLogout = async () => {
    await authClient.signOut()
    router.push('/sign-in')
  }

  const totalValue = portfolio.reduce(
    (sum, position) => sum + parseFloat(position.currentValue || '0'),
    0
  )
  const totalCost = portfolio.reduce(
    (sum, position) =>
      sum +
      parseFloat(position.quantity || '0') * parseFloat(position.averageCost || '0'),
    0
  )
  const totalGain = totalValue - totalCost
  const gainPercentage = totalCost > 0 ? (totalGain / totalCost) * 100 : 0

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
            <h1 className="text-2xl font-bold text-foreground">Portfolio</h1>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleLogout}
            className="text-foreground hover:text-foreground hover:bg-muted"
          >
            Sign Out
          </Button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl mx-auto px-6 py-8 w-full">
        {/* Portfolio Summary */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
          <Card className="bg-muted border-border p-6">
            <div className="text-muted-foreground text-sm mb-2">Total Value</div>
            <div className="text-3xl font-bold text-foreground">
              ${totalValue.toFixed(2)}
            </div>
          </Card>
          <Card className="bg-muted border-border p-6">
            <div className="text-muted-foreground text-sm mb-2">Total Cost Basis</div>
            <div className="text-3xl font-bold text-foreground">
              ${totalCost.toFixed(2)}
            </div>
          </Card>
          <Card className="bg-muted border-border p-6">
            <div className="text-muted-foreground text-sm mb-2">Unrealized Gain/Loss</div>
            <div
              className={`text-3xl font-bold flex items-center gap-2 ${
                totalGain >= 0 ? 'text-green-700' : 'text-red-700'
              }`}
            >
              {totalGain >= 0 ? (
                <TrendingUp className="w-6 h-6" />
              ) : (
                <TrendingDown className="w-6 h-6" />
              )}
              ${Math.abs(totalGain).toFixed(2)} ({gainPercentage.toFixed(2)}%)
            </div>
          </Card>
        </div>

        {/* Add Position Button */}
        <div className="mb-6">
          <Button
            onClick={() => setShowAddForm(!showAddForm)}
            className="bg-amber-500 hover:bg-amber-600 text-black font-semibold"
          >
            <Plus className="w-4 h-4 mr-2" />
            Add Position
          </Button>
        </div>

        {/* Add Position Form */}
        {showAddForm && (
          <Card className="bg-muted border-border p-6 mb-8">
            <form onSubmit={handleAddPosition}>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
                <div>
                  <Label className="text-foreground mb-2 block">Symbol</Label>
                  <Input
                    type="text"
                    placeholder="BTC, ETH, etc."
                    value={formData.symbol}
                    onChange={(e) =>
                      setFormData({ ...formData, symbol: e.target.value })
                    }
                    className="bg-muted border-border text-foreground placeholder-muted-foreground"
                  />
                </div>
                <div>
                  <Label className="text-foreground mb-2 block">Quantity</Label>
                  <Input
                    type="number"
                    placeholder="0.00"
                    step="0.00000001"
                    value={formData.quantity}
                    onChange={(e) =>
                      setFormData({ ...formData, quantity: e.target.value })
                    }
                    className="bg-muted border-border text-foreground placeholder-muted-foreground"
                  />
                </div>
                <div>
                  <Label className="text-foreground mb-2 block">Price (USD)</Label>
                  <Input
                    type="number"
                    placeholder="0.00"
                    step="0.01"
                    value={formData.price}
                    onChange={(e) =>
                      setFormData({ ...formData, price: e.target.value })
                    }
                    className="bg-muted border-border text-foreground placeholder-muted-foreground"
                  />
                </div>
              </div>
              <div className="flex gap-3">
                <Button
                  type="submit"
                  className="bg-green-600 hover:bg-green-700 text-foreground font-semibold"
                >
                  Add Position
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowAddForm(false)}
                  className="border-border text-foreground hover:bg-muted"
                >
                  Cancel
                </Button>
              </div>
            </form>
          </Card>
        )}

        {/* Portfolio Positions */}
        <Card className="bg-muted border-border overflow-hidden">
          <div className="border-b border-border p-6">
            <h2 className="text-xl font-bold text-foreground">Positions</h2>
            <p className="text-muted-foreground text-sm mt-1">
              {portfolio.length} position{portfolio.length !== 1 ? 's' : ''}
            </p>
          </div>

          {loading ? (
            <div className="p-8 text-center text-muted-foreground">
              <div className="animate-pulse">Loading portfolio...</div>
            </div>
          ) : portfolio.length === 0 ? (
            <div className="p-8 text-center text-muted-foreground">
              No positions yet. Add your first position to get started.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-border bg-card/50">
                    <th className="px-6 py-4 text-left text-sm font-semibold text-foreground">
                      Symbol
                    </th>
                    <th className="px-6 py-4 text-right text-sm font-semibold text-foreground">
                      Quantity
                    </th>
                    <th className="px-6 py-4 text-right text-sm font-semibold text-foreground">
                      Avg Cost
                    </th>
                    <th className="px-6 py-4 text-right text-sm font-semibold text-foreground">
                      Current Value
                    </th>
                    <th className="px-6 py-4 text-right text-sm font-semibold text-foreground">
                      Gain/Loss
                    </th>
                    <th className="px-6 py-4 text-center text-sm font-semibold text-foreground">
                      %
                    </th>
                    <th className="px-6 py-4 text-center text-sm font-semibold text-foreground">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {portfolio.map((pos: any) => {
                    const qty = parseFloat(pos.quantity)
                    const cost = parseFloat(pos.averageCost)
                    const value = parseFloat(pos.currentValue)
                    const gain = value - qty * cost
                    const gainPct = ((gain) / (qty * cost)) * 100

                    return (
                      <tr key={pos.id} className="border-b border-border hover:bg-muted/30 transition-colors">
                        <td className="px-6 py-4 text-foreground font-semibold">{pos.symbol}</td>
                        <td className="px-6 py-4 text-right text-foreground">
                          {qty.toFixed(8)}
                        </td>
                        <td className="px-6 py-4 text-right text-foreground">
                          ${cost.toFixed(2)}
                        </td>
                        <td className="px-6 py-4 text-right text-foreground">
                          ${value.toFixed(2)}
                        </td>
                        <td className={`px-6 py-4 text-right font-semibold ${gain >= 0 ? 'text-green-700' : 'text-red-700'}`}>
                          ${Math.abs(gain).toFixed(2)}
                        </td>
                        <td className={`px-6 py-4 text-center font-semibold ${gainPct >= 0 ? 'text-green-700' : 'text-red-700'}`}>
                          {gainPct.toFixed(2)}%
                        </td>
                        <td className="px-6 py-4 text-center">
                          <button className="p-1 hover:bg-muted rounded transition-colors">
                            <Trash2 className="w-4 h-4 text-red-700" />
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </main>
    </div>
  )
}
