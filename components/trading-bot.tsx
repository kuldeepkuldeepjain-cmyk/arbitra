'use client'

import { useState, useEffect, useCallback, type ReactNode } from 'react'
import useSWR from 'swr'
import { authClient } from '@/lib/auth-client'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import {
  Bot, Plus, Play, Pause, Square, Trash2, RefreshCw,
  TrendingUp, TrendingDown, AlertCircle, CheckCircle2,
  ChevronDown, ChevronUp, Settings, BarChart3, Zap,
  ArrowDownCircle, ArrowUpCircle, Clock, Shield,
  Info, X, Activity, Sparkles, Target, Repeat2,
  LineChart, Cpu, FlameKindling, Rocket,
  Signal, GitCompareArrows, Grid2x2, Lock,
  Star, ChevronRight, LayoutDashboard, BookOpen, Gem, Plug,
} from 'lucide-react'
import {
  createTradingBot, getMyBots, getBotOrders,
  startBot, stopBot, deleteBot, triggerSafetyOrder,
  simulateTakeProfit, getMyExchangeAccountsForBot,
} from '@/app/actions/trading-bot'
import { DCA_PAIRS, PRECIOUS_METALS_PAIRS, PRECIOUS_METALS_EXCHANGES, FOREX_PAIRS, META_TRADER_PLATFORMS, type DcaConfig } from '@/lib/trading-bot-constants'
import { SUPPORTED_EXCHANGES } from '@/lib/exchange-constants'
import { BotAiAdvisorModal } from '@/components/bot-ai-advisor-modal'
import { MetaTraderConnectWizard } from '@/components/metatrader-connect-wizard'
import { StrategyExplainerModal } from '@/components/strategy-explainer-modal'

// ─── Types ──────────────────────────────────────────────────────────────────────

type Bot = Awaited<ReturnType<typeof getMyBots>>[number]
type Order = Awaited<ReturnType<typeof getBotOrders>>[number]
type ExchangeAccount = Awaited<ReturnType<typeof getMyExchangeAccountsForBot>>[number]
type MainTab = 'bots' | 'strategies'

// ─── Constants ──────────────────────────────────────────────────────────────────

const OPPORTUNITY_TYPES = [
  {
    id: 'dca',
    name: 'DCA Bot',
    icon: Repeat2,
    color: 'text-amber-700',
    bg: 'bg-amber-500/10',
    border: 'border-amber-500/20',
    badge: 'Popular',
    badgeColor: 'bg-amber-500/20 text-amber-700 border-amber-500/30',
    description: 'Dollar-cost average into any asset. Automatically buy more on dips to lower your average entry price.',
    features: ['Auto buy on dips', 'Configurable safety orders', 'Take profit targets', 'Spot & Futures'],
    risk: 'Low',
    returnRange: '5–30% monthly',
    timeframe: 'Any',
    locked: false,
  },
  {
    id: 'grid',
    name: 'Grid Bot',
    icon: Grid2x2,
    color: 'text-primary',
    bg: 'bg-primary/10',
    border: 'border-primary/20',
    badge: 'Hot',
    badgeColor: 'bg-primary/20 text-primary border-primary/30',
    description: 'Place a grid of buy/sell orders across a price range. Profit from sideways markets automatically.',
    features: ['Range-bound profits', 'Buy low sell high grid', 'Works 24/7', 'No prediction needed'],
    risk: 'Low–Med',
    returnRange: '10–50% monthly',
    timeframe: 'Sideways market',
    locked: false,
  },
  {
    id: 'arbitrage',
    name: 'Arbitrage Bot',
    icon: GitCompareArrows,
    color: 'text-green-700',
    bg: 'bg-green-500/10',
    border: 'border-green-500/20',
    badge: 'Advanced',
    badgeColor: 'bg-green-500/20 text-green-700 border-green-500/30',
    description: 'Exploit price differences across exchanges. Buy low on one exchange, sell high on another instantly.',
    features: ['Cross-exchange', 'Near risk-free', 'Micro-second execution', 'API key required'],
    risk: 'Very Low',
    returnRange: '0.1–3% per trade',
    timeframe: 'Seconds',
    locked: false,
  },
  {
    id: 'signal',
    name: 'Signal Bot',
    icon: Signal,
    color: 'text-purple-700',
    bg: 'bg-purple-500/10',
    border: 'border-purple-500/20',
    badge: 'AI-Powered',
    badgeColor: 'bg-purple-500/20 text-purple-700 border-purple-500/30',
    description: 'React to AI-generated buy/sell signals based on technical indicators, volume and sentiment analysis.',
    features: ['AI signal generation', 'RSI + MACD + BB', 'Social sentiment', 'Custom alert triggers'],
    risk: 'Medium',
    returnRange: '15–60% monthly',
    timeframe: 'Hours–Days',
    locked: false,
  },
  {
    id: 'momentum',
    name: 'Momentum Bot',
    icon: Rocket,
    color: 'text-orange-700',
    bg: 'bg-orange-500/10',
    border: 'border-orange-500/20',
    badge: 'Trending',
    badgeColor: 'bg-orange-500/20 text-orange-700 border-orange-500/30',
    description: 'Ride strong price breakouts. Enter on momentum confirmation and ride the trend with a trailing stop.',
    features: ['Trend following', 'Trailing stop-loss', 'Volume confirmation', 'Breakout detection'],
    risk: 'Medium–High',
    returnRange: '20–100%+ per trade',
    timeframe: 'Days–Weeks',
    locked: false,
  },
  {
    id: 'mean-reversion',
    name: 'Mean Reversion',
    icon: Target,
    color: 'text-pink-700',
    bg: 'bg-pink-500/10',
    border: 'border-pink-500/20',
    badge: 'Pro',
    badgeColor: 'bg-pink-500/20 text-pink-700 border-pink-500/30',
    description: 'Buy oversold and sell overbought assets when they deviate significantly from their historical average.',
    features: ['Statistical edge', 'Bollinger Bands', 'Z-score deviation', 'High win rate'],
    risk: 'Medium',
    returnRange: '10–40% monthly',
    timeframe: 'Hours–Days',
    locked: false,
  },
  {
    id: 'scalping',
    name: 'Scalping Bot',
    icon: Zap,
    color: 'text-yellow-700',
    bg: 'bg-yellow-500/10',
    border: 'border-yellow-500/20',
    badge: 'Fast',
    badgeColor: 'bg-yellow-500/20 text-yellow-700 border-yellow-500/30',
    description: 'Hundreds of small, fast trades per day capturing tiny price movements for consistent small profits.',
    features: ['High frequency', 'Tiny spreads', 'Low drawdown', 'Best on high-volume pairs'],
    risk: 'Low–Med',
    returnRange: '1–5% per day',
    timeframe: 'Seconds–Minutes',
    locked: true,
  },
  {
    id: 'martingale',
    name: 'Martingale Bot',
    icon: FlameKindling,
    color: 'text-red-700',
    bg: 'bg-red-500/10',
    border: 'border-red-500/20',
    badge: 'High Risk',
    badgeColor: 'bg-red-500/20 text-red-700 border-red-500/30',
    description: 'Double position size after each loss. High risk / high reward strategy for experienced traders only.',
    features: ['Aggressive recovery', 'Compounding logic', 'Max loss limits', 'Not for beginners'],
    risk: 'Very High',
    returnRange: '6–18% monthly',
    timeframe: 'Hours–Days',
    locked: false,
  },
  {
    id: 'gold-silver',
    name: 'Gold & Silver Bot',
    icon: Gem,
    color: 'text-yellow-700',
    bg: 'bg-yellow-500/10',
    border: 'border-yellow-500/20',
    badge: 'India',
    badgeColor: 'bg-yellow-500/20 text-yellow-700 border-yellow-500/30',
    description: 'Trade tokenized Gold (XAU, XAUT, PAXG) and Silver (XAG) via CoinSwitch and Delta Exchange with 7 battle-tested strategies.',
    features: [
      'CoinSwitch & Delta Exchange',
      'XAU, XAG, XAUT, PAXG pairs',
      'INR & USDT markets',
      'Trend + DCA + Arbitrage',
      'Safe-haven hedge strategy',
      'Session-based time filters',
    ],
    risk: 'Low–Med',
    returnRange: '3–18% monthly',
    timeframe: 'Hours–Days',
    locked: false,
  },
  {
    id: 'meta-trader',
    name: 'MT4/MT5 Forex Bot',
    icon: Cpu,
    color: 'text-primary',
    bg: 'bg-primary/10',
    border: 'border-primary/20',
    badge: 'Bot 3',
    badgeColor: 'bg-primary/20 text-primary border-primary/30',
    description: 'Automate MetaTrader 4 & 5 forex, metals and index pairs with 7 proven, battle-tested strategies bridged via EA-compatible signals.',
    features: [
      'MetaTrader 4 & 5 bridges',
      'Majors, XAU/XAG, indices',
      'Trend + Scalp + Breakout',
      'Session-based execution',
      'News-spike protection',
      'Prop-firm safe risk limits',
    ],
    risk: 'Low–Med',
    returnRange: '4–20% monthly',
    timeframe: 'Minutes–Days',
    locked: false,
  },
] as const

const STRATEGY_TEMPLATES = [
  {
    id: 'btc-conservative',
    name: 'BTC Conservative DCA',
    icon: '₿',
    description: 'Safe, long-term accumulation of Bitcoin with tight safety orders.',
    config: { symbol: 'BTC/USDT', marketType: 'spot' as const, baseOrderSize: 100, safetyOrderSize: 100, maxSafetyOrders: 5, priceDeviationPct: 3, takeProfitPct: 2, safetyOrderVolumePct: 1.2, interval: '4h' },
    stats: { risk: 'Low', monthly: '+8–15%', winRate: '82%' },
    tags: ['HODLer', 'BTC', 'Beginner'],
    popular: true,
  },
  {
    id: 'eth-aggressive',
    name: 'ETH Aggressive DCA',
    icon: 'Ξ',
    description: 'High-frequency ETH bot with many safety orders for volatile dips.',
    config: { symbol: 'ETH/USDT', marketType: 'spot' as const, baseOrderSize: 80, safetyOrderSize: 120, maxSafetyOrders: 8, priceDeviationPct: 2, takeProfitPct: 3.5, safetyOrderVolumePct: 1.5, interval: '1h' },
    stats: { risk: 'Medium', monthly: '+15–35%', winRate: '76%' },
    tags: ['DeFi', 'ETH', 'Intermediate'],
    popular: true,
  },
  {
    id: 'sol-momentum',
    name: 'SOL Momentum Rider',
    icon: '◎',
    description: 'Captures Solana momentum swings with aggressive take-profit targets.',
    config: { symbol: 'SOL/USDT', marketType: 'spot' as const, baseOrderSize: 60, safetyOrderSize: 80, maxSafetyOrders: 6, priceDeviationPct: 2.5, takeProfitPct: 5, safetyOrderVolumePct: 1.3, interval: '1h' },
    stats: { risk: 'Medium', monthly: '+20–45%', winRate: '71%' },
    tags: ['Altcoin', 'SOL', 'Intermediate'],
    popular: false,
  },
  {
    id: 'btc-futures-low',
    name: 'BTC Futures 2x',
    icon: '⚡',
    description: 'Low leverage BTC futures DCA. Amplified returns with controlled risk.',
    config: { symbol: 'BTC/USDT', marketType: 'futures' as const, baseOrderSize: 50, safetyOrderSize: 50, maxSafetyOrders: 4, priceDeviationPct: 2, takeProfitPct: 2, safetyOrderVolumePct: 1.1, interval: '4h', leverage: 2 },
    stats: { risk: 'Medium', monthly: '+15–30%', winRate: '74%' },
    tags: ['Futures', 'BTC', 'Leverage'],
    popular: false,
  },
  {
    id: 'altcoin-basket',
    name: 'Altcoin Basket DCA',
    icon: '🎯',
    description: 'Balanced DCA across ADA, LINK, DOT. Diversified altcoin exposure.',
    config: { symbol: 'ADA/USDT', marketType: 'spot' as const, baseOrderSize: 40, safetyOrderSize: 60, maxSafetyOrders: 7, priceDeviationPct: 3.5, takeProfitPct: 4, safetyOrderVolumePct: 1.4, interval: '4h' },
    stats: { risk: 'Med–High', monthly: '+25–60%', winRate: '68%' },
    tags: ['Altcoins', 'Diversified', 'Advanced'],
    popular: false,
  },
  {
    id: 'doge-meme',
    name: 'Meme Coin Sniper',
    icon: '🐕',
    description: 'High-risk, high-reward DCA on DOGE capturing meme coin volatility swings.',
    config: { symbol: 'DOGE/USDT', marketType: 'spot' as const, baseOrderSize: 30, safetyOrderSize: 60, maxSafetyOrders: 10, priceDeviationPct: 5, takeProfitPct: 8, safetyOrderVolumePct: 2, interval: '1h' },
    stats: { risk: 'High', monthly: '+30–150%', winRate: '61%' },
    tags: ['Meme', 'DOGE', 'High Risk'],
    popular: false,
  },
] as const

// ─── Gold & Silver Strategy Templates ────────────────────────────────────────
const GOLD_SILVER_STRATEGIES = [
  {
    id: 'xau-martingale-guarded',
    name: 'Gold Guarded Martingale',
    pair: 'XAU/USDT',
    exchange: 'delta',
    exchangeLabel: 'Delta Exchange',
    icon: '🔥',
    description: 'A capped recovery system for Gold that increases size gradually after a losing cycle, with hard limits to protect the account from runaway exposure.',
    strategy: 'Guarded Martingale',
    config: { baseOrderSize: 80, safetyOrderSize: 60, maxSafetyOrders: 3, priceDeviationPct: 1.2, takeProfitPct: 1.8, safetyOrderVolumePct: 1.35, interval: '1h' },
    stats: { risk: 'High', monthly: '+6–18%', winRate: '78%' },
    tags: ['Gold', 'Martingale', 'Capped Risk', 'Delta Exchange'],
    highlight: 'Uses a 3-step cap and volatility spacing instead of unlimited doubling',
    popular: true,
  },
  {
    id: 'xau-safe-haven',
    name: 'Gold Safe-Haven DCA',
    pair: 'XAU/USDT',
    exchange: 'coinswitch',
    exchangeLabel: 'CoinSwitch',
    icon: '🥇',
    description: 'Steadily accumulate tokenized Gold during dips. Ideal hedge against inflation and market uncertainty.',
    strategy: 'DCA + Trend Filter',
    config: { baseOrderSize: 200, safetyOrderSize: 200, maxSafetyOrders: 5, priceDeviationPct: 1.5, takeProfitPct: 2.5, safetyOrderVolumePct: 1.2, interval: '4h' },
    stats: { risk: 'Low', monthly: '+3–8%', winRate: '88%' },
    tags: ['Gold', 'Safe-Haven', 'Beginner', 'CoinSwitch'],
    highlight: 'Best for long-term wealth preservation',
    popular: true,
  },
  {
    id: 'xau-momentum',
    name: 'Gold Momentum Breakout',
    pair: 'XAU/USDT',
    exchange: 'delta',
    exchangeLabel: 'Delta Exchange',
    icon: '📈',
    description: 'Catch Gold breakouts above key resistance levels. Enter on volume confirmation, ride with trailing stop.',
    strategy: 'Momentum + Trailing Stop',
    config: { baseOrderSize: 150, safetyOrderSize: 100, maxSafetyOrders: 3, priceDeviationPct: 1.0, takeProfitPct: 4.0, safetyOrderVolumePct: 1.1, interval: '1h' },
    stats: { risk: 'Medium', monthly: '+8–18%', winRate: '72%' },
    tags: ['Gold', 'Momentum', 'Delta Exchange'],
    highlight: 'Capitalises on macro-driven Gold surges',
    popular: false,
  },
  {
    id: 'xau-mean-reversion',
    name: 'Gold Mean Reversion',
    pair: 'XAU/USDT',
    exchange: 'coinswitch',
    exchangeLabel: 'CoinSwitch',
    icon: '⚖️',
    description: 'Buy when Gold is statistically oversold vs. its 20-day average. High win-rate, consistent small gains.',
    strategy: 'Mean Reversion + Bollinger Bands',
    config: { baseOrderSize: 100, safetyOrderSize: 150, maxSafetyOrders: 4, priceDeviationPct: 1.2, takeProfitPct: 1.8, safetyOrderVolumePct: 1.3, interval: '4h' },
    stats: { risk: 'Low', monthly: '+5–12%', winRate: '84%' },
    tags: ['Gold', 'Mean Reversion', 'CoinSwitch'],
    highlight: 'High win-rate, low drawdown',
    popular: true,
  },
  {
    id: 'xag-dca',
    name: 'Silver Accumulator DCA',
    pair: 'XAG/USDT',
    exchange: 'delta',
    exchangeLabel: 'Delta Exchange',
    icon: '🥈',
    description: 'Accumulate tokenized Silver with aggressive safety orders. Silver is more volatile than Gold — ideal for DCA.',
    strategy: 'Aggressive DCA',
    config: { baseOrderSize: 80, safetyOrderSize: 120, maxSafetyOrders: 8, priceDeviationPct: 2.5, takeProfitPct: 4.0, safetyOrderVolumePct: 1.5, interval: '1h' },
    stats: { risk: 'Low–Med', monthly: '+8–20%', winRate: '79%' },
    tags: ['Silver', 'DCA', 'Delta Exchange', 'India'],
    highlight: 'Higher volatility = more DCA opportunities',
    popular: false,
  },
  {
    id: 'xau-xag-arb',
    name: 'Gold/Silver Ratio Arb',
    pair: 'XAU/USDT',
    exchange: 'coinswitch',
    exchangeLabel: 'CoinSwitch',
    icon: '⚡',
    description: 'Exploit the Gold:Silver ratio reversion. When ratio is high (>80), favour Silver; when low (<60), favour Gold.',
    strategy: 'Cross-Asset Ratio Arbitrage',
    config: { baseOrderSize: 120, safetyOrderSize: 120, maxSafetyOrders: 4, priceDeviationPct: 2.0, takeProfitPct: 3.0, safetyOrderVolumePct: 1.2, interval: '4h' },
    stats: { risk: 'Low–Med', monthly: '+6–15%', winRate: '81%' },
    tags: ['Gold', 'Silver', 'Ratio Trade', 'CoinSwitch'],
    highlight: 'Classic macro hedge strategy',
    popular: false,
  },
  {
    id: 'paxg-grid',
    name: 'PAXG Sideways Grid',
    pair: 'PAXG/USDT',
    exchange: 'binance',
    exchangeLabel: 'Binance / Delta',
    icon: '🔲',
    description: 'Run a tight grid bot on PAXG during range-bound Gold market sessions. Captures every micro-oscillation.',
    strategy: 'Grid Trading',
    config: { baseOrderSize: 100, safetyOrderSize: 80, maxSafetyOrders: 6, priceDeviationPct: 0.8, takeProfitPct: 1.2, safetyOrderVolumePct: 1.0, interval: '1h' },
    stats: { risk: 'Low', monthly: '+4–10%', winRate: '91%' },
    tags: ['PAXG', 'Grid', 'Sideways', 'Low Risk'],
    highlight: 'Highest win-rate in range markets',
    popular: false,
  },
  {
    id: 'xau-session',
    name: 'London/NY Session Gold',
    pair: 'XAU/USDT',
    exchange: 'delta',
    exchangeLabel: 'Delta Exchange',
    icon: '🕐',
    description: 'Trade Gold only during high-liquidity London (8–12 UTC) and New York (13–17 UTC) sessions. Avoids low-volume noise.',
    strategy: 'Session-Based Momentum',
    config: { baseOrderSize: 150, safetyOrderSize: 100, maxSafetyOrders: 3, priceDeviationPct: 1.5, takeProfitPct: 2.0, safetyOrderVolumePct: 1.1, interval: '1h' },
    stats: { risk: 'Low', monthly: '+5–14%', winRate: '86%' },
    tags: ['Gold', 'Session', 'Timing', 'Delta Exchange'],
    highlight: 'Trades only during peak Gold liquidity',
    popular: false,
  },
] as const

// ─── MetaTrader 4/5 Strategy Templates ───────────────────────────────────────
const META_TRADER_STRATEGIES = [
  {
    id: 'eurusd-hedge-balance',
    name: 'Forex Balance Hedge',
    pair: 'EUR/USD',
    platform: 'mt5',
    platformLabel: 'MetaTrader 5',
    icon: '🛡️',
    description: 'A controlled hedging strategy for Forex that pairs directional entries with a smaller protection leg, then closes the basket when the combined position returns to target.',
    strategy: 'Dynamic Hedging',
    config: { baseOrderSize: 180, safetyOrderSize: 90, maxSafetyOrders: 3, priceDeviationPct: 0.55, takeProfitPct: 1.1, safetyOrderVolumePct: 1.1, interval: '1h' },
    stats: { risk: 'Low–Med', monthly: '+4–12%', winRate: '84%' },
    tags: ['EUR/USD', 'Hedging', 'Risk Control', 'MT5'],
    highlight: 'Balances exposure instead of chasing every market move',
    popular: true,
  },
  {
    id: 'eurusd-trend-rider',
    name: 'EUR/USD Trend Rider',
    pair: 'EUR/USD',
    platform: 'mt5',
    platformLabel: 'MetaTrader 5',
    icon: '📊',
    description: 'EMA 20/50 crossover trend-following on the most liquid FX pair. Enters with the dominant trend and trails profit as it extends.',
    strategy: 'Trend + EMA Crossover',
    config: { baseOrderSize: 200, safetyOrderSize: 150, maxSafetyOrders: 4, priceDeviationPct: 0.6, takeProfitPct: 1.2, safetyOrderVolumePct: 1.2, interval: '1h' },
    stats: { risk: 'Low', monthly: '+4–10%', winRate: '85%' },
    tags: ['EUR/USD', 'Trend', 'Beginner', 'MT5'],
    highlight: 'Most consistent success rate across all majors',
    popular: true,
  },
  {
    id: 'gbpusd-news-scalper',
    name: 'GBP/USD News Scalper',
    pair: 'GBP/USD',
    platform: 'mt4',
    platformLabel: 'MetaTrader 4',
    icon: '⚡',
    description: 'Captures the volatility spike in the seconds after high-impact news releases, then exits fast with a tight take-profit.',
    strategy: 'News Spike Scalping',
    config: { baseOrderSize: 100, safetyOrderSize: 100, maxSafetyOrders: 2, priceDeviationPct: 0.3, takeProfitPct: 0.5, safetyOrderVolumePct: 1.1, interval: '1h' },
    stats: { risk: 'Medium', monthly: '+8–18%', winRate: '74%' },
    tags: ['GBP/USD', 'Scalping', 'News', 'MT4'],
    highlight: 'Best around FOMC, NFP and BoE rate decisions',
    popular: false,
  },
  {
    id: 'xauusd-breakout-hunter',
    name: 'XAU/USD Breakout Hunter',
    pair: 'XAU/USD',
    platform: 'mt5',
    platformLabel: 'MetaTrader 5',
    icon: '🥇',
    description: 'Waits for Gold to break key resistance/support with volume confirmation, then rides the move with a trailing stop.',
    strategy: 'Momentum + Trailing Stop',
    config: { baseOrderSize: 150, safetyOrderSize: 100, maxSafetyOrders: 3, priceDeviationPct: 1.0, takeProfitPct: 3.5, safetyOrderVolumePct: 1.2, interval: '4h' },
    stats: { risk: 'Medium', monthly: '+10–22%', winRate: '76%' },
    tags: ['XAU/USD', 'Gold', 'Momentum', 'MT5'],
    highlight: 'Top performing strategy on Gold pairs',
    popular: true,
  },
  {
    id: 'usdjpy-carry-swing',
    name: 'USD/JPY Carry & Swing',
    pair: 'USD/JPY',
    platform: 'mt5',
    platformLabel: 'MetaTrader 5',
    icon: '🎌',
    description: 'Blends positive interest-rate carry with multi-day swing entries on pullbacks, letting positions run for the rollover credit.',
    strategy: 'Carry Trade + Swing',
    config: { baseOrderSize: 180, safetyOrderSize: 120, maxSafetyOrders: 4, priceDeviationPct: 0.8, takeProfitPct: 1.8, safetyOrderVolumePct: 1.3, interval: '4h' },
    stats: { risk: 'Low–Med', monthly: '+5–14%', winRate: '80%' },
    tags: ['USD/JPY', 'Carry Trade', 'Swing', 'MT5'],
    highlight: 'Earns rollover interest while it trades',
    popular: false,
  },
  {
    id: 'fx-basket-grid',
    name: 'FX Majors Basket Grid',
    pair: 'EUR/USD',
    platform: 'mt4',
    platformLabel: 'MetaTrader 4',
    icon: '🔲',
    description: 'Runs a tight grid across EUR/USD, GBP/USD and AUD/USD during range-bound sessions, harvesting every micro-oscillation.',
    strategy: 'Grid Trading',
    config: { baseOrderSize: 120, safetyOrderSize: 90, maxSafetyOrders: 6, priceDeviationPct: 0.4, takeProfitPct: 0.7, safetyOrderVolumePct: 1.0, interval: '1h' },
    stats: { risk: 'Low', monthly: '+4–11%', winRate: '89%' },
    tags: ['Grid', 'Majors', 'Sideways', 'MT4'],
    highlight: 'Highest win-rate in quiet, range-bound markets',
    popular: false,
  },
  {
    id: 'london-open-breakout',
    name: 'London Open Breakout',
    pair: 'GBP/USD',
    platform: 'mt5',
    platformLabel: 'MetaTrader 5',
    icon: '🕐',
    description: 'Trades the volatility breakout at the London session open (7–9 UTC), entering only in the direction of the initial range break.',
    strategy: 'Session-Based Momentum',
    config: { baseOrderSize: 150, safetyOrderSize: 100, maxSafetyOrders: 3, priceDeviationPct: 0.5, takeProfitPct: 1.0, safetyOrderVolumePct: 1.1, interval: '1h' },
    stats: { risk: 'Low', monthly: '+5–13%', winRate: '87%' },
    tags: ['Session', 'Breakout', 'Timing', 'MT5'],
    highlight: 'Trades only during peak London liquidity',
    popular: true,
  },
  {
    id: 'audusd-mean-reversion',
    name: 'AUD/USD Mean Reversion',
    pair: 'AUD/USD',
    platform: 'mt4',
    platformLabel: 'MetaTrader 4',
    icon: '⚖️',
    description: 'Buys when AUD/USD is statistically oversold against its 20-period average using Bollinger Bands, targeting quick reversion gains.',
    strategy: 'Mean Reversion + Bollinger Bands',
    config: { baseOrderSize: 100, safetyOrderSize: 130, maxSafetyOrders: 5, priceDeviationPct: 0.5, takeProfitPct: 0.8, safetyOrderVolumePct: 1.3, interval: '4h' },
    stats: { risk: 'Low', monthly: '+4–9%', winRate: '83%' },
    tags: ['AUD/USD', 'Mean Reversion', 'MT4'],
    highlight: 'High win-rate, low drawdown on range days',
    popular: false,
  },
  {
    id: 'xau-xag-smart-averaging',
    name: 'Gold & Silver Smart Averaging',
    pair: 'XAU/USD',
    platform: 'mt5',
    platformLabel: 'MetaTrader 5',
    icon: '🥇',
    description: 'Our best-rated averaging (DCA) engine for precious metals. Scales into Gold with wide, volatility-adjusted safety orders instead of one fixed entry, lowering the average cost basis on every dip and exiting the whole basket in profit together. Switch the pair to XAG/USD to run the identical logic on Silver.',
    strategy: 'Smart Averaging (Wide-Grid DCA)',
    config: { baseOrderSize: 220, safetyOrderSize: 160, maxSafetyOrders: 6, priceDeviationPct: 0.8, takeProfitPct: 2.0, safetyOrderVolumePct: 1.4, interval: '4h' },
    stats: { risk: 'Medium', monthly: '+9–20%', winRate: '88%' },
    tags: ['XAU/USD', 'XAG/USD', 'Gold', 'Silver', 'Averaging', 'DCA', 'MT5'],
    highlight: 'Top-rated averaging strategy — works on both Gold and Silver',
    popular: true,
  },
] as const

// ─── Helpers ────────────────────────────────────────────────────────────────────

function BotStatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    active:  'bg-green-500/10 text-green-700 border-green-500/20',
    paused:  'bg-amber-500/10 text-amber-700 border-amber-500/20',
    stopped: 'bg-muted/40 text-muted-foreground border-border/30',
    error:   'bg-red-500/10  text-red-700   border-red-500/20',
  }
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${map[status] ?? map.stopped}`}>
      {status === 'active' && <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />}
      {status === 'paused' && <Pause className="w-3 h-3" />}
      {status === 'stopped' && <Square className="w-3 h-3" />}
      {status === 'error' && <AlertCircle className="w-3 h-3" />}
      {status.charAt(0).toUpperCase() + status.slice(1)}
    </span>
  )
}

function PnlChip({ value }: { value: number }) {
  const pos = value >= 0
  return (
    <span className={`font-bold text-sm font-mono ${pos ? 'text-green-700' : 'text-red-700'}`}>
      {pos ? '+' : ''}${value.toFixed(2)}
    </span>
  )
}

function RiskBadge({ risk }: { risk: string }) {
  const map: Record<string, string> = {
    'Low':       'bg-green-500/10 text-green-700 border-green-500/20',
    'Very Low':  'bg-teal-500/10 text-teal-700 border-teal-500/20',
    'Low–Med':   'bg-primary/10 text-primary border-primary/20',
    'Medium':    'bg-amber-500/10 text-amber-700 border-amber-500/20',
    'Med–High':  'bg-orange-500/10 text-orange-700 border-orange-500/20',
    'Medium–High':'bg-orange-500/10 text-orange-700 border-orange-500/20',
    'High':      'bg-red-500/10 text-red-700 border-red-500/20',
    'Very High': 'bg-red-600/20 text-red-700 border-red-600/30',
  }
  return (
    <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${map[risk] ?? map.Medium}`}>
      {risk} Risk
    </span>
  )
}

// ─── Toast ───────────────────────────────────────────────────────────────────────

function Toast({ message, type, onClose }: { message: string; type: 'success' | 'error'; onClose: () => void }) {
  useEffect(() => {
    const t = setTimeout(onClose, 4000)
    return () => clearTimeout(t)
  }, [onClose])
  return (
    <div className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 px-4 py-3 rounded-xl shadow-2xl border text-sm font-medium max-w-sm w-full mx-4 ${
      type === 'error' ? 'bg-red-950 border-red-700 text-red-700' : 'bg-muted border-border text-foreground'
    }`}>
      {type === 'error' ? <AlertCircle className="w-4 h-4 shrink-0 text-red-700" /> : <CheckCircle2 className="w-4 h-4 shrink-0 text-green-700" />}
      <span className="flex-1">{message}</span>
      <button onClick={onClose}><X className="w-3.5 h-3.5 opacity-60 hover:opacity-100" /></button>
    </div>
  )
}

// ─── Gold & Silver Bot Modal ──────────────────────────────────────────────────────

function GoldSilverBotModal({
  accounts,
  onClose,
  onCreate,
}: {
  accounts: ExchangeAccount[]
  onClose: () => void
  onCreate: () => void
}) {
  const [selectedStrategy, setSelectedStrategy] = useState<typeof GOLD_SILVER_STRATEGIES[number] | null>(null)
  const [customPair, setCustomPair] = useState<string>('XAU/USDT')
  const [customExchange, setCustomExchange] = useState<string>('coinswitch')
  const [accountId, setAccountId] = useState<number | null>(null)
  const [cfg, setCfg] = useState<DcaConfig>({
    baseOrderSize: 150, safetyOrderSize: 150, maxSafetyOrders: 5,
    priceDeviationPct: 1.5, safetyOrderVolumePct: 1.2, takeProfitPct: 2.5, interval: '4h',
  })
  const [botName, setBotName] = useState('')
  const [tab, setTab] = useState<'strategies' | 'custom'>('strategies')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [explainStrategy, setExplainStrategy] = useState<typeof GOLD_SILVER_STRATEGIES[number] | null>(null)

  const filteredAccounts = accounts.filter(a => a.exchange === customExchange)
  const maxInvestment = cfg.baseOrderSize + cfg.safetyOrderSize * cfg.maxSafetyOrders
  const estProfit = maxInvestment * (cfg.takeProfitPct / 100)

  function applyStrategy(strat: typeof GOLD_SILVER_STRATEGIES[number]) {
    setSelectedStrategy(strat)
    setCustomPair(strat.pair)
    setCustomExchange(strat.exchange)
    setCfg({ ...cfg, ...strat.config })
    setBotName(strat.name)
    setTab('custom')
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setSaving(true)
    try {
      const [base, quote] = customPair.split('/')
      await createTradingBot({
        name: botName || `${base} Bot`,
        strategy: 'dca',
        marketType: 'spot',
        exchange: customExchange,
        exchangeAccountId: accountId,
        symbol: customPair,
        baseCurrency: base,
        quoteCurrency: quote ?? 'USDT',
        config: cfg,
      })
      onCreate(); onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create bot')
    } finally { setSaving(false) }
  }

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-start justify-center p-2 sm:p-4 overflow-y-auto">
      {explainStrategy && (
        <StrategyExplainerModal
          strategyId={explainStrategy.id}
          name={explainStrategy.name}
          icon={<span>{explainStrategy.icon}</span>}
          stats={explainStrategy.stats}
          onClose={() => setExplainStrategy(null)}
        />
      )}
      <Card className="bg-card border-border w-full max-w-3xl my-8">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-border">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-yellow-500/10 border border-yellow-500/20">
              <Gem className="w-5 h-5 text-yellow-700" />
            </div>
            <div>
              <h2 className="text-foreground font-bold text-lg">Gold & Silver Trading Bot</h2>
              <p className="text-muted-foreground text-xs mt-0.5">
                XAU, XAG, XAUT, PAXG — via CoinSwitch & Delta Exchange
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab switcher */}
        <div className="flex gap-1 px-6 pt-4">
          {(['strategies', 'custom'] as const).map(t => (
            <button key={t} onClick={() => setTab(t)}
              className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all ${
                tab === t ? 'bg-yellow-500/15 border border-yellow-500/30 text-yellow-700' : 'text-muted-foreground hover:text-foreground'
              }`}>
              {t === 'strategies' ? 'Choose Strategy' : 'Configure Bot'}
            </button>
          ))}
        </div>

        {/* Strategies grid */}
        {tab === 'strategies' && (
          <div className="px-6 py-4 space-y-3 max-h-[65vh] overflow-y-auto">
            <p className="text-muted-foreground text-sm">Select a pre-built strategy — tuned for Gold and Silver markets. Click any card to deploy.</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {GOLD_SILVER_STRATEGIES.map(strat => (
                <Card key={strat.id}
                  className={`border cursor-pointer transition-all hover:border-yellow-500/40 bg-background/60 overflow-hidden ${
                    selectedStrategy?.id === strat.id ? 'border-yellow-500/50' : 'border-border'
                  }`}
                  onClick={() => applyStrategy(strat)}
                >
                  {strat.popular && <div className="h-0.5 bg-gradient-to-r from-yellow-500 to-amber-400" />}
                  <div className="p-4">
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-muted border border-border flex items-center justify-center text-base shrink-0">
                          {strat.icon}
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="text-foreground font-bold text-sm leading-tight">{strat.name}</p>
                            {strat.popular && <Star className="w-3 h-3 text-yellow-700 fill-yellow-400 shrink-0" />}
                          </div>
                          <p className="text-muted-foreground text-[10px] mt-0.5">{strat.pair} • {strat.exchangeLabel}</p>
                        </div>
                      </div>
                    </div>
                    <p className="text-muted-foreground text-xs leading-relaxed mb-2.5">{strat.description}</p>
                    <div className="flex items-center gap-1.5 mb-2.5">
                      <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-muted border border-border text-muted-foreground uppercase tracking-wider">{strat.strategy}</span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 mb-3">
                      <div className="bg-card rounded-lg p-1.5 text-center">
                        <p className="text-muted-foreground text-[9px] uppercase">Return</p>
                        <p className="text-green-700 font-bold text-[11px]">{strat.stats.monthly}</p>
                      </div>
                      <div className="bg-card rounded-lg p-1.5 text-center">
                        <p className="text-muted-foreground text-[9px] uppercase">Win Rate</p>
                        <p className="text-primary font-bold text-[11px]">{strat.stats.winRate}</p>
                      </div>
                      <div className="bg-card rounded-lg p-1.5 text-center">
                        <p className="text-muted-foreground text-[9px] uppercase">Risk</p>
                        <p className={`font-bold text-[11px] ${strat.stats.risk === 'Low' ? 'text-green-700' : strat.stats.risk === 'Medium' ? 'text-amber-700' : 'text-primary'}`}>{strat.stats.risk}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 p-2 bg-yellow-500/5 border border-yellow-500/15 rounded-lg">
                      <Star className="w-3 h-3 text-yellow-700 shrink-0" />
                      <p className="text-yellow-700/80 text-[10px]">{strat.highlight}</p>
                    </div>
                    <div className="flex flex-wrap gap-1 mt-2.5">
                      {strat.tags.map(tag => (
                        <span key={tag} className="text-[9px] px-1.5 py-0.5 rounded-full bg-muted border border-border/50 text-muted-foreground">{tag}</span>
                      ))}
                    </div>
                  </div>
                  <div className="px-4 pb-4 flex gap-2">
                    <button
                      onClick={e => { e.stopPropagation(); applyStrategy(strat) }}
                      className="flex-1 py-2 rounded-lg bg-yellow-500/10 border border-yellow-500/25 text-yellow-700 text-xs font-bold hover:bg-yellow-500/20 transition-colors"
                    >
                      Deploy This Strategy
                    </button>
                    <button
                      onClick={e => { e.stopPropagation(); setExplainStrategy(strat) }}
                      className="px-3 py-2 rounded-lg border border-border text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                      aria-label={`Learn how ${strat.name} works`}
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </Card>
              ))}
            </div>
          </div>
        )}

        {/* Configure tab */}
        {tab === 'custom' && (
          <form onSubmit={handleSubmit}>
            <div className="px-6 py-5 space-y-4 max-h-[65vh] overflow-y-auto">
              {selectedStrategy && (
                <div className="flex items-center gap-3 p-3 bg-yellow-500/5 border border-yellow-500/20 rounded-xl">
                  <span className="text-2xl">{selectedStrategy.icon}</span>
                  <div>
                    <p className="text-yellow-700 font-bold text-sm">{selectedStrategy.name}</p>
                    <p className="text-muted-foreground text-xs">{selectedStrategy.strategy} • {selectedStrategy.stats.monthly} est. monthly</p>
                  </div>
                  <button type="button" onClick={() => setSelectedStrategy(null)}
                    className="ml-auto text-muted-foreground hover:text-muted-foreground text-xs">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <div>
                <label className="text-muted-foreground text-xs font-medium mb-1.5 block">Bot Name</label>
                <input type="text" value={botName} onChange={e => setBotName(e.target.value)}
                  placeholder={`${customPair.split('/')[0]} Gold/Silver Bot`}
                  className="w-full bg-background border border-border rounded-lg px-3 py-2.5 text-foreground placeholder-muted-foreground text-sm focus:outline-none focus:border-yellow-500/50 transition-colors" />
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-muted-foreground text-xs font-medium mb-1.5 block">Precious Metal Pair</label>
                  <div className="grid grid-cols-2 gap-2">
                    {PRECIOUS_METALS_PAIRS.map(p => (
                      <button key={p.symbol} type="button" onClick={() => setCustomPair(p.symbol)}
                        className={`py-2 px-2 rounded-lg text-xs font-semibold border transition-all text-center ${
                          customPair === p.symbol ? 'bg-yellow-500/20 border-yellow-500/40 text-yellow-700' : 'border-border text-muted-foreground hover:border-border'
                        }`}>
                        <span className="block font-bold">{p.base}</span>
                        <span className="block text-muted-foreground text-[10px]">{p.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="text-muted-foreground text-xs font-medium mb-1.5 block">Exchange</label>
                  <select value={customExchange} onChange={e => { setCustomExchange(e.target.value); setAccountId(null) }}
                    className="w-full bg-background border border-border rounded-lg px-3 py-2.5 text-foreground text-sm focus:outline-none focus:border-yellow-500/50 mb-2">
                    {PRECIOUS_METALS_EXCHANGES.map(ex => (
                      <option key={ex} value={ex}>{ex === 'coinswitch' ? 'CoinSwitch' : ex === 'delta' ? 'Delta Exchange' : ex === 'binance' ? 'Binance' : ex === 'okx' ? 'OKX' : 'Bitget'}</option>
                    ))}
                  </select>
                  <label className="text-muted-foreground text-xs font-medium mb-1.5 block">API Account</label>
                  <select value={accountId ?? ''} onChange={e => setAccountId(e.target.value ? parseInt(e.target.value) : null)}
                    className="w-full bg-background border border-border rounded-lg px-3 py-2.5 text-foreground text-sm focus:outline-none focus:border-yellow-500/50">
                    <option value="">Simulation (no API)</option>
                    {filteredAccounts.map(a => (
                      <option key={a.id} value={a.id}>{a.label ?? a.exchange}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-3">
                <h3 className="text-foreground font-semibold text-sm flex items-center gap-2">
                  <Settings className="w-4 h-4 text-muted-foreground" /> Strategy Parameters
                </h3>
                <div className="grid sm:grid-cols-2 gap-4">
                  {[
                    { key: 'baseOrderSize',       label: 'Base Order ($)',       min: 10, max: 2000, step: 10,  fmt: (v: number) => `$${v}` },
                    { key: 'safetyOrderSize',      label: 'Safety Order ($)',     min: 10, max: 2000, step: 10,  fmt: (v: number) => `$${v}` },
                    { key: 'maxSafetyOrders',      label: 'Max Safety Orders',    min: 1,  max: 10,   step: 1,   fmt: (v: number) => `${v}` },
                    { key: 'priceDeviationPct',    label: 'Price Deviation',      min: 0.5,max: 5,    step: 0.1, fmt: (v: number) => `${v}%` },
                    { key: 'takeProfitPct',        label: 'Take Profit',          min: 0.5,max: 10,   step: 0.5, fmt: (v: number) => `${v}%` },
                    { key: 'safetyOrderVolumePct', label: 'Safety Order Scale',   min: 1,  max: 3,    step: 0.1, fmt: (v: number) => `${v}x` },
                  ].map(field => (
                    <div key={field.key}>
                      <label className="text-muted-foreground text-xs font-medium mb-1.5 flex items-center justify-between">
                        {field.label}
                        <span className="text-yellow-700 font-bold">{field.fmt(cfg[field.key as keyof DcaConfig] as number)}</span>
                      </label>
                      <input type="range" min={field.min} max={field.max} step={field.step}
                        value={cfg[field.key as keyof DcaConfig] as number}
                        onChange={e => setCfg(c => ({ ...c, [field.key]: parseFloat(e.target.value) }))}
                        className="w-full accent-yellow-400" />
                    </div>
                  ))}
                </div>
                <div>
                  <label className="text-muted-foreground text-xs font-medium mb-1.5 block">Check Interval</label>
                  <div className="flex gap-2">
                    {['1h', '4h', '1d', 'manual'].map(iv => (
                      <button key={iv} type="button" onClick={() => setCfg(c => ({ ...c, interval: iv }))}
                        className={`flex-1 py-2 rounded-lg text-xs font-semibold border transition-all ${
                          cfg.interval === iv ? 'bg-muted border-yellow-500/40 text-yellow-700' : 'border-border text-muted-foreground hover:border-border'
                        }`}>
                        {iv === 'manual' ? 'Manual' : iv}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Summary */}
              <div className="bg-background/60 border border-border rounded-xl p-4 grid grid-cols-3 gap-3">
                <div className="text-center">
                  <p className="text-muted-foreground text-xs">Max Investment</p>
                  <p className="text-foreground font-bold text-lg">${maxInvestment.toLocaleString('en-US', { maximumFractionDigits: 0 })}</p>
                </div>
                <div className="text-center border-x border-border">
                  <p className="text-muted-foreground text-xs">Safety Orders</p>
                  <p className="text-yellow-700 font-bold text-lg">{cfg.maxSafetyOrders}</p>
                </div>
                <div className="text-center">
                  <p className="text-muted-foreground text-xs">Target Profit/Cycle</p>
                  <p className="text-green-700 font-bold text-lg">${estProfit.toFixed(2)}</p>
                </div>
              </div>

              {/* Info notice */}
              <div className="flex items-start gap-2.5 bg-amber-500/5 border border-amber-500/20 rounded-xl px-4 py-3">
                <Shield className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <p className="text-amber-700/80 text-xs leading-relaxed">
                  Gold and Silver bots trade tokenized representations (XAUT, PAXG, XAU) on CoinSwitch and Delta Exchange.
                  Ensure you have connected your CoinSwitch or Delta API key in the <strong>Exchanges</strong> tab before going live.
                </p>
              </div>

              {error && (
                <div className="flex items-center gap-2 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2.5 text-red-700 text-sm">
                  <AlertCircle className="w-4 h-4 shrink-0" />{error}
                </div>
              )}
            </div>

            <div className="border-t border-border px-6 py-4 flex gap-3">
              <Button type="button" variant="ghost" onClick={onClose}
                className="flex-1 border border-border text-muted-foreground hover:text-foreground hover:bg-muted">
                Cancel
              </Button>
              <Button type="submit" disabled={saving}
                className="flex-1 bg-yellow-500 hover:bg-yellow-400 text-black font-bold gap-2">
                <Gem className="w-4 h-4" />
                {saving ? 'Creating...' : 'Create Gold/Silver Bot'}
              </Button>
            </div>
          </form>
        )}
      </Card>
    </div>
  )
}

// ─── MetaTrader 4/5 Bot Modal ─────────────────────────────────────────────────────

function MetaTraderBotModal({
  accounts,
  onClose,
  onCreate,
}: {
  accounts: ExchangeAccount[]
  onClose: () => void
  onCreate: () => void
}) {
  const [selectedStrategy, setSelectedStrategy] = useState<typeof META_TRADER_STRATEGIES[number] | null>(null)
  const [customPair, setCustomPair] = useState<string>('EUR/USD')
  const [platform, setPlatform] = useState<string>('mt5')
  const [accountId, setAccountId] = useState<number | null>(null)
  const [cfg, setCfg] = useState<DcaConfig>({
    baseOrderSize: 150, safetyOrderSize: 120, maxSafetyOrders: 4,
    priceDeviationPct: 0.6, safetyOrderVolumePct: 1.2, takeProfitPct: 1.5, interval: '1h',
  })
  const [botName, setBotName] = useState('')
  const [tab, setTab] = useState<'strategies' | 'custom'>('strategies')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [showConnectWizard, setShowConnectWizard] = useState(false)
  const [explainStrategy, setExplainStrategy] = useState<typeof META_TRADER_STRATEGIES[number] | null>(null)

  const filteredAccounts = accounts.filter(a => a.exchange === platform)
  const liveAccounts = filteredAccounts.filter(account => account.tradeMode === 'live')
  const maxInvestment = cfg.baseOrderSize + cfg.safetyOrderSize * cfg.maxSafetyOrders
  const estProfit = maxInvestment * (cfg.takeProfitPct / 100)

  function applyStrategy(strat: typeof META_TRADER_STRATEGIES[number]) {
    setSelectedStrategy(strat)
    setCustomPair(strat.pair)
    setPlatform(strat.platform)
    setCfg({ ...cfg, ...strat.config })
    setBotName(strat.name)
    setTab('custom')
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setSaving(true)
    try {
      if (!accountId) throw new Error('Connect a live MT4/MT5 account before deploying this Forex bot.')
      const liveAccount = liveAccounts.find(account => account.id === accountId)
      if (!liveAccount) throw new Error('Select a live MetaTrader account to deploy this bot.')
      const [base, quote] = customPair.split('/')
      await createTradingBot({
        name: botName || `${base} MT Bot`,
        strategy: 'dca',
        marketType: 'spot',
        exchange: platform,
        exchangeAccountId: accountId,
        symbol: customPair,
        baseCurrency: base,
        quoteCurrency: quote ?? 'USD',
        config: cfg,
      })
      onCreate(); onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create bot')
    } finally { setSaving(false) }
  }

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-start justify-center p-2 sm:p-4 overflow-y-auto">
      {explainStrategy && (
        <StrategyExplainerModal
          strategyId={explainStrategy.id}
          name={explainStrategy.name}
          icon={<span>{explainStrategy.icon}</span>}
          stats={explainStrategy.stats}
          onClose={() => setExplainStrategy(null)}
        />
      )}
      <Card className="bg-card border-border w-full max-w-3xl my-8">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-border">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-primary/10 border border-primary/20">
              <Cpu className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h2 className="text-foreground font-bold text-lg">MT4/MT5 Forex Trading Bot</h2>
              <p className="text-muted-foreground text-xs mt-0.5">
                Forex majors, XAU/XAG, indices — bridged via MetaTrader 4 & 5
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab switcher */}
        <div className="flex gap-1 px-6 pt-4">
          {(['strategies', 'custom'] as const).map(t => (
            <button key={t} onClick={() => setTab(t)}
              className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all ${
                tab === t ? 'bg-primary/15 border border-primary/30 text-primary' : 'text-muted-foreground hover:text-foreground'
              }`}>
              {t === 'strategies' ? 'Choose Strategy' : 'Configure Bot'}
            </button>
          ))}
        </div>

        {/* Strategies grid */}
        {tab === 'strategies' && (
          <div className="px-6 py-4 space-y-3 max-h-[65vh] overflow-y-auto">
            <p className="text-muted-foreground text-sm">7 success strategies, tuned for MetaTrader 4 & 5 forex, metals and index pairs. Click any card to deploy.</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {META_TRADER_STRATEGIES.map(strat => (
                <Card key={strat.id}
                  className={`border cursor-pointer transition-all hover:border-primary/40 bg-background/60 overflow-hidden ${
                    selectedStrategy?.id === strat.id ? 'border-primary/50' : 'border-border'
                  }`}
                  onClick={() => applyStrategy(strat)}
                >
                  {strat.popular && <div className="h-0.5 bg-gradient-to-r from-primary to-brand-accent" />}
                  <div className="p-4">
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-muted border border-border flex items-center justify-center text-base shrink-0">
                          {strat.icon}
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="text-foreground font-bold text-sm leading-tight">{strat.name}</p>
                            {strat.popular && <Star className="w-3 h-3 text-primary fill-primary shrink-0" />}
                          </div>
                          <p className="text-muted-foreground text-[10px] mt-0.5">{strat.pair} • {strat.platformLabel}</p>
                        </div>
                      </div>
                    </div>
                    <p className="text-muted-foreground text-xs leading-relaxed mb-2.5">{strat.description}</p>
                    <div className="flex items-center gap-1.5 mb-2.5">
                      <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-muted border border-border text-muted-foreground uppercase tracking-wider">{strat.strategy}</span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 mb-3">
                      <div className="bg-card rounded-lg p-1.5 text-center">
                        <p className="text-muted-foreground text-[9px] uppercase">Return</p>
                        <p className="text-green-700 font-bold text-[11px]">{strat.stats.monthly}</p>
                      </div>
                      <div className="bg-card rounded-lg p-1.5 text-center">
                        <p className="text-muted-foreground text-[9px] uppercase">Win Rate</p>
                        <p className="text-primary font-bold text-[11px]">{strat.stats.winRate}</p>
                      </div>
                      <div className="bg-card rounded-lg p-1.5 text-center">
                        <p className="text-muted-foreground text-[9px] uppercase">Risk</p>
                        <p className={`font-bold text-[11px] ${strat.stats.risk === 'Low' ? 'text-green-700' : strat.stats.risk === 'Medium' ? 'text-amber-700' : 'text-primary'}`}>{strat.stats.risk}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 p-2 bg-primary/5 border border-primary/15 rounded-lg">
                      <Star className="w-3 h-3 text-primary shrink-0" />
                      <p className="text-primary/80 text-[10px]">{strat.highlight}</p>
                    </div>
                    <div className="flex flex-wrap gap-1 mt-2.5">
                      {strat.tags.map(tag => (
                        <span key={tag} className="text-[9px] px-1.5 py-0.5 rounded-full bg-muted border border-border/50 text-muted-foreground">{tag}</span>
                      ))}
                    </div>
                  </div>
                  <div className="px-4 pb-4 flex gap-2">
                    <button
                      onClick={e => { e.stopPropagation(); applyStrategy(strat) }}
                      className="flex-1 py-2 rounded-lg bg-primary/10 border border-primary/25 text-primary text-xs font-bold hover:bg-primary/20 transition-colors"
                    >
                      Deploy This Strategy
                    </button>
                    <button
                      onClick={e => { e.stopPropagation(); setExplainStrategy(strat) }}
                      className="px-3 py-2 rounded-lg border border-border text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                      aria-label={`Learn how ${strat.name} works`}
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </Card>
              ))}
            </div>
          </div>
        )}

        {/* Configure tab */}
        {tab === 'custom' && (
          <form onSubmit={handleSubmit}>
            <div className="px-6 py-5 space-y-4 max-h-[65vh] overflow-y-auto">
              {selectedStrategy && (
                <div className="flex items-center gap-3 p-3 bg-primary/5 border border-primary/20 rounded-xl">
                  <span className="text-2xl">{selectedStrategy.icon}</span>
                  <div>
                    <p className="text-primary font-bold text-sm">{selectedStrategy.name}</p>
                    <p className="text-muted-foreground text-xs">{selectedStrategy.strategy} • {selectedStrategy.stats.monthly} est. monthly</p>
                  </div>
                  <button type="button" onClick={() => setSelectedStrategy(null)}
                    className="ml-auto text-muted-foreground hover:text-muted-foreground text-xs">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <div>
                <label className="text-muted-foreground text-xs font-medium mb-1.5 block">Bot Name</label>
                <input type="text" value={botName} onChange={e => setBotName(e.target.value)}
                  placeholder={`${customPair.split('/')[0]} MT Bot`}
                  className="w-full bg-background border border-border rounded-lg px-3 py-2.5 text-foreground placeholder-muted-foreground text-sm focus:outline-none focus:border-primary/50 transition-colors" />
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-muted-foreground text-xs font-medium mb-1.5 block">Forex / Metal / Index Pair</label>
                  <div className="grid grid-cols-2 gap-2 max-h-40 overflow-y-auto pr-1">
                    {FOREX_PAIRS.map(p => (
                      <button key={p.symbol} type="button" onClick={() => setCustomPair(p.symbol)}
                        className={`py-2 px-2 rounded-lg text-xs font-semibold border transition-all text-center ${
                          customPair === p.symbol ? 'bg-primary/20 border-primary/40 text-primary' : 'border-border text-muted-foreground hover:border-border'
                        }`}>
                        <span className="block font-bold">{p.base}</span>
                        <span className="block text-muted-foreground text-[10px]">{p.symbol}</span>
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="text-muted-foreground text-xs font-medium mb-1.5 block">MetaTrader Platform</label>
                  <select value={platform} onChange={e => { setPlatform(e.target.value); setAccountId(null) }}
                    className="w-full bg-background border border-border rounded-lg px-3 py-2.5 text-foreground text-sm focus:outline-none focus:border-primary/50 mb-2">
                    {META_TRADER_PLATFORMS.map(p => (
                      <option key={p} value={p}>{p === 'mt5' ? 'MetaTrader 5 (MT5)' : 'MetaTrader 4 (MT4)'}</option>
                    ))}
                  </select>
                  <label className="text-muted-foreground text-xs font-medium mb-1.5 block">Broker Account</label>
                  <select value={accountId ?? ''} onChange={e => setAccountId(e.target.value ? parseInt(e.target.value) : null)}
                    className="w-full bg-background border border-border rounded-lg px-3 py-2.5 text-foreground text-sm focus:outline-none focus:border-primary/50">
                    <option value="">Simulation (no API)</option>
                    {filteredAccounts.map(a => (
                      <option key={a.id} value={a.id}>{a.label ?? a.exchange}</option>
                    ))}
                  </select>
                  {filteredAccounts.length === 0 && (
                    <button type="button" onClick={() => setShowConnectWizard(true)}
                      className="w-full mt-2 flex items-center gap-2 text-left p-2.5 rounded-lg bg-primary/5 border border-primary/20 hover:bg-primary/10 transition-colors">
                      <Plug className="w-3.5 h-3.5 text-primary shrink-0" />
                      <span className="text-primary text-xs font-semibold">No {platform.toUpperCase()} account connected — connect one now</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-3">
                <h3 className="text-foreground font-semibold text-sm flex items-center gap-2">
                  <Settings className="w-4 h-4 text-muted-foreground" /> Strategy Parameters
                </h3>
                <div className="grid sm:grid-cols-2 gap-4">
                  {[
                    { key: 'baseOrderSize',       label: 'Base Order ($)',       min: 10, max: 2000, step: 10,  fmt: (v: number) => `$${v}` },
                    { key: 'safetyOrderSize',      label: 'Safety Order ($)',     min: 10, max: 2000, step: 10,  fmt: (v: number) => `$${v}` },
                    { key: 'maxSafetyOrders',      label: 'Max Safety Orders',    min: 1,  max: 10,   step: 1,   fmt: (v: number) => `${v}` },
                    { key: 'priceDeviationPct',    label: 'Price Deviation',      min: 0.1,max: 3,    step: 0.1, fmt: (v: number) => `${v}%` },
                    { key: 'takeProfitPct',        label: 'Take Profit',          min: 0.2,max: 6,    step: 0.1, fmt: (v: number) => `${v}%` },
                    { key: 'safetyOrderVolumePct', label: 'Safety Order Scale',   min: 1,  max: 3,    step: 0.1, fmt: (v: number) => `${v}x` },
                  ].map(field => (
                    <div key={field.key}>
                      <label className="text-muted-foreground text-xs font-medium mb-1.5 flex items-center justify-between">
                        {field.label}
                        <span className="text-primary font-bold">{field.fmt(cfg[field.key as keyof DcaConfig] as number)}</span>
                      </label>
                      <input type="range" min={field.min} max={field.max} step={field.step}
                        value={cfg[field.key as keyof DcaConfig] as number}
                        onChange={e => setCfg(c => ({ ...c, [field.key]: parseFloat(e.target.value) }))}
                        className="w-full accent-primary" />
                    </div>
                  ))}
                </div>
                <div>
                  <label className="text-muted-foreground text-xs font-medium mb-1.5 block">Check Interval</label>
                  <div className="flex gap-2">
                    {['1h', '4h', '1d', 'manual'].map(iv => (
                      <button key={iv} type="button" onClick={() => setCfg(c => ({ ...c, interval: iv }))}
                        className={`flex-1 py-2 rounded-lg text-xs font-semibold border transition-all ${
                          cfg.interval === iv ? 'bg-muted border-primary/40 text-primary' : 'border-border text-muted-foreground hover:border-border'
                        }`}>
                        {iv === 'manual' ? 'Manual' : iv}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Summary */}
              <div className="bg-background/60 border border-border rounded-xl p-4 grid grid-cols-3 gap-3">
                <div className="text-center">
                  <p className="text-muted-foreground text-xs">Max Investment</p>
                  <p className="text-foreground font-bold text-lg">${maxInvestment.toLocaleString('en-US', { maximumFractionDigits: 0 })}</p>
                </div>
                <div className="text-center border-x border-border">
                  <p className="text-muted-foreground text-xs">Safety Orders</p>
                  <p className="text-primary font-bold text-lg">{cfg.maxSafetyOrders}</p>
                </div>
                <div className="text-center">
                  <p className="text-muted-foreground text-xs">Target Profit/Cycle</p>
                  <p className="text-green-700 font-bold text-lg">${estProfit.toFixed(2)}</p>
                </div>
              </div>

              {/* Info notice */}
              <div className="flex items-start gap-2.5 bg-primary/5 border border-primary/20 rounded-xl px-4 py-3">
                <Shield className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                <p className="text-primary/80 text-xs leading-relaxed">
                  MT4/MT5 bots execute via an EA-compatible signal bridge to your broker terminal, since MetaTrader has no
                  public REST API. {filteredAccounts.length === 0 ? (
                    <>Use the <button type="button" onClick={() => setShowConnectWizard(true)} className="underline font-semibold hover:text-primary">step-by-step connect wizard</button> to link your broker account and enable Algo Trading before going live.</>
                  ) : (
                    <>Make sure your terminal is open and Algo Trading is enabled — bots can&apos;t signal a closed terminal.</>
                  )}
                </p>
              </div>

              {error && (
                <div className="flex items-center gap-2 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2.5 text-red-700 text-sm">
                  <AlertCircle className="w-4 h-4 shrink-0" />{error}
                </div>
              )}
            </div>

            <div className="border-t border-border px-6 py-4 flex gap-3">
              <Button type="button" variant="ghost" onClick={onClose}
                className="flex-1 border border-border text-muted-foreground hover:text-foreground hover:bg-muted">
                Cancel
              </Button>
              <Button type="submit" disabled={saving || !accountId || !liveAccounts.some(account => account.id === accountId)}
                className="flex-1 bg-primary hover:bg-primary/90 text-primary-foreground font-bold gap-2 disabled:cursor-not-allowed disabled:opacity-50">
                <Cpu className="w-4 h-4" />
                {saving ? 'Deploying...' : 'Deploy Live Forex Bot'}
              </Button>
            </div>
          </form>
        )}
      </Card>

      {showConnectWizard && (
        <MetaTraderConnectWizard
          onClose={() => setShowConnectWizard(false)}
          onConnected={() => { onCreate(); setShowConnectWizard(false) }}
        />
      )}
    </div>
  )
}

// ─── Create Bot Modal ────────────────────────────────────────────────────────────

const DEFAULT_CONFIG: DcaConfig = {
  baseOrderSize: 50, safetyOrderSize: 50, maxSafetyOrders: 5,
  priceDeviationPct: 2.5, safetyOrderVolumePct: 1, takeProfitPct: 3, interval: '1h', leverage: 1,
}

function CreateBotModal({
  accounts, prefillConfig, onClose, onCreate,
}: {
  accounts: ExchangeAccount[]
  prefillConfig?: Partial<DcaConfig & { name?: string; symbol?: string; marketType?: 'spot' | 'futures' }> | null
  onClose: () => void
  onCreate: () => void
}) {
  const [name, setName] = useState(prefillConfig?.name ?? '')
  const [marketType, setMarketType] = useState<'spot' | 'futures'>(prefillConfig?.marketType ?? 'spot')
  const [exchange, setExchange] = useState(accounts[0]?.exchange ?? 'binance')
  const [accountId, setAccountId] = useState<number | null>(accounts[0]?.id ?? null)
  const [symbol, setSymbol] = useState(prefillConfig?.symbol ?? 'BTC/USDT')
  const [cfg, setCfg] = useState<DcaConfig>({
    ...DEFAULT_CONFIG,
    ...(prefillConfig ? {
      baseOrderSize: prefillConfig.baseOrderSize ?? DEFAULT_CONFIG.baseOrderSize,
      safetyOrderSize: prefillConfig.safetyOrderSize ?? DEFAULT_CONFIG.safetyOrderSize,
      maxSafetyOrders: prefillConfig.maxSafetyOrders ?? DEFAULT_CONFIG.maxSafetyOrders,
      priceDeviationPct: prefillConfig.priceDeviationPct ?? DEFAULT_CONFIG.priceDeviationPct,
      safetyOrderVolumePct: prefillConfig.safetyOrderVolumePct ?? DEFAULT_CONFIG.safetyOrderVolumePct,
      takeProfitPct: prefillConfig.takeProfitPct ?? DEFAULT_CONFIG.takeProfitPct,
      interval: prefillConfig.interval ?? DEFAULT_CONFIG.interval,
      leverage: prefillConfig.leverage ?? DEFAULT_CONFIG.leverage,
    } : {}),
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const pair = DCA_PAIRS.find(p => p.symbol === symbol)!
  const filteredAccounts = accounts.filter(a => a.exchange === exchange)
  const maxInvestment = cfg.baseOrderSize + cfg.safetyOrderSize * cfg.maxSafetyOrders
  const estProfit = maxInvestment * (cfg.takeProfitPct / 100)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setSaving(true)
    try {
      await createTradingBot({
        name: name || `${pair.base} ${marketType === 'futures' ? `${cfg.leverage ?? 1}x Futures` : 'Spot'} DCA Bot`,
        strategy: 'dca', marketType, exchange,
        exchangeAccountId: accountId, symbol,
        baseCurrency: pair.base, quoteCurrency: pair.quote,
        config: { ...cfg, leverage: marketType === 'futures' ? Math.max(1, Math.min(10, cfg.leverage ?? 1)) : 1 },
      })
      onCreate(); onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create bot')
    } finally { setSaving(false) }
  }

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-start justify-center p-2 sm:p-4 overflow-y-auto">
      <Card className="bg-card border-border w-full max-w-2xl my-8">
        <div className="flex items-center justify-between px-6 py-5 border-b border-border">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-amber-500/10 border border-amber-500/20">
              <Bot className="w-5 h-5 text-amber-700" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-foreground font-bold">Create DCA Bot</h2>
                {prefillConfig && (
                  <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-700 text-[10px] font-bold uppercase">
                    <Sparkles className="w-2.5 h-2.5" /> AI Setup
                  </span>
                )}
              </div>
              <p className="text-muted-foreground text-xs mt-0.5">Configure your Dollar-Cost Averaging strategy</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>
        <form onSubmit={handleSubmit}>
          <div className="px-6 py-5 space-y-5">
            <div>
              <label className="text-muted-foreground text-xs font-medium mb-1.5 block">Bot Name</label>
              <input type="text" value={name} onChange={e => setName(e.target.value)} placeholder={`${pair.base} DCA Bot`}
                className="w-full bg-background border border-border rounded-lg px-3 py-2.5 text-foreground placeholder-muted-foreground text-sm focus:outline-none focus:border-amber-500/50 transition-colors" />
            </div>
            <div>
              <label className="text-muted-foreground text-xs font-medium mb-2 block">Market Type</label>
              <div className="grid grid-cols-2 gap-2">
                {(['spot', 'futures'] as const).map(mt => (
                  <button key={mt} type="button" onClick={() => setMarketType(mt)}
                    className={`py-2.5 px-4 rounded-lg text-sm font-semibold border transition-all ${
                      marketType === mt
                        ? mt === 'spot' ? 'bg-primary border-primary text-primary-foreground' : 'bg-orange-600 border-orange-500 text-foreground'
                        : 'border-border text-muted-foreground hover:border-border'
                    }`}>
                    {mt === 'spot' ? 'Spot Trading' : 'Futures Trading'}
                    <span className="block text-xs font-normal opacity-70 mt-0.5">{mt === 'spot' ? 'No leverage' : 'Up to 10x leverage'}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="text-muted-foreground text-xs font-medium mb-1.5 block">Exchange</label>
                <select value={exchange} onChange={e => { setExchange(e.target.value); setAccountId(null) }}
                  className="w-full bg-background border border-border rounded-lg px-3 py-2.5 text-foreground text-sm focus:outline-none focus:border-amber-500/50">
                  {Object.entries(SUPPORTED_EXCHANGES).map(([key, ex]) => (
                    <option key={key} value={key}>{ex.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-muted-foreground text-xs font-medium mb-1.5 block">API Account</label>
                <select value={accountId ?? ''} onChange={e => setAccountId(e.target.value ? parseInt(e.target.value) : null)}
                  className="w-full bg-background border border-border rounded-lg px-3 py-2.5 text-foreground text-sm focus:outline-none focus:border-amber-500/50">
                  <option value="">No API — Simulation</option>
                  {filteredAccounts.map(a => (
                    <option key={a.id} value={a.id}>{a.label ?? a.exchange} ({a.tradeMode})</option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="text-muted-foreground text-xs font-medium mb-1.5 block">Trading Pair</label>
              <div className="grid grid-cols-5 gap-2">
                {DCA_PAIRS.map(p => (
                  <button key={p.symbol} type="button" onClick={() => setSymbol(p.symbol)}
                    className={`py-2 px-2 rounded-lg text-xs font-semibold border transition-all text-center ${
                      symbol === p.symbol ? 'bg-amber-500/20 border-amber-500/40 text-amber-700' : 'border-border text-muted-foreground hover:border-border'
                    }`}>
                    <span className="block font-bold">{p.base}</span>
                    <span className="block text-muted-foreground text-[10px]">/{p.quote}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-4">
              <h3 className="text-foreground font-semibold text-sm flex items-center gap-2">
                <Settings className="w-4 h-4 text-muted-foreground" /> DCA Strategy Settings
              </h3>
              <div className="grid sm:grid-cols-2 gap-4">
                {[
                  { key: 'baseOrderSize', label: 'Base Order Size', min: 5, max: 500, step: 5, fmt: (v: number) => `$${v}`, color: 'accent-amber-400' },
                  { key: 'safetyOrderSize', label: 'Safety Order Size', min: 5, max: 500, step: 5, fmt: (v: number) => `$${v}`, color: 'accent-amber-400' },
                  { key: 'maxSafetyOrders', label: 'Max Safety Orders', min: 1, max: 10, step: 1, fmt: (v: number) => `${v}`, color: 'accent-amber-400' },
                  { key: 'priceDeviationPct', label: 'Price Deviation', min: 0.5, max: 10, step: 0.5, fmt: (v: number) => `${v}%`, color: 'accent-amber-400' },
                  { key: 'takeProfitPct', label: 'Take Profit', min: 0.5, max: 20, step: 0.5, fmt: (v: number) => `${v}%`, color: 'accent-green-400' },
                  { key: 'safetyOrderVolumePct', label: 'Safety Order Scale', min: 1, max: 3, step: 0.1, fmt: (v: number) => `${v}x`, color: 'accent-amber-400' },
                ].map(field => (
                  <div key={field.key}>
                    <label className="text-muted-foreground text-xs font-medium mb-1.5 flex items-center justify-between">
                      {field.label}
                      <span className={field.color === 'accent-green-400' ? 'text-green-700 font-bold' : 'text-amber-700 font-bold'}>
                        {field.fmt(cfg[field.key as keyof DcaConfig] as number)}
                      </span>
                    </label>
                    <input type="range" min={field.min} max={field.max} step={field.step}
                      value={cfg[field.key as keyof DcaConfig] as number}
                      onChange={e => setCfg(c => ({ ...c, [field.key]: parseFloat(e.target.value) }))}
                      className={`w-full ${field.color}`} />
                  </div>
                ))}
              </div>
              {marketType === 'futures' && (
                <div>
                  <label className="text-muted-foreground text-xs font-medium mb-1.5 flex items-center justify-between">
                    Leverage <span className="text-orange-700 font-bold">{cfg.leverage ?? 1}x</span>
                  </label>
                  <input type="range" min="1" max="10" step="1" value={cfg.leverage ?? 1}
                    onChange={e => setCfg(c => ({ ...c, leverage: parseFloat(e.target.value) }))}
                    className="w-full accent-orange-400" />
                  <p className="text-orange-700/70 text-xs mt-1 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" /> Futures trading carries liquidation risk.
                  </p>
                </div>
              )}
              <div>
                <label className="text-muted-foreground text-xs font-medium mb-1.5 block">Check Interval</label>
                <div className="flex gap-2">
                  {['manual', '1h', '4h', '1d'].map(iv => (
                    <button key={iv} type="button" onClick={() => setCfg(c => ({ ...c, interval: iv }))}
                      className={`flex-1 py-2 rounded-lg text-xs font-semibold border transition-all ${
                        cfg.interval === iv ? 'bg-muted border-border text-foreground' : 'border-border text-muted-foreground hover:border-border'
                      }`}>
                      {iv === 'manual' ? 'Manual' : iv}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className={`bg-background/60 border rounded-xl p-4 grid ${marketType === 'futures' ? 'grid-cols-4' : 'grid-cols-3'} gap-3`}>
              <div className="text-center">
                <p className="text-muted-foreground text-xs">Max Investment</p>
                <p className="text-foreground font-bold text-lg">${maxInvestment.toLocaleString('en-US', { maximumFractionDigits: 0 })}</p>
              </div>
              <div className="text-center border-x border-border">
                <p className="text-muted-foreground text-xs">Safety Orders</p>
                <p className="text-amber-700 font-bold text-lg">{cfg.maxSafetyOrders}</p>
              </div>
              {marketType === 'futures' && (
                <div className="text-center border-r border-border">
                  <p className="text-muted-foreground text-xs">Leverage</p>
                  <p className="text-orange-700 font-bold text-lg">{cfg.leverage ?? 1}x</p>
                </div>
              )}
              <div className="text-center">
                <p className="text-muted-foreground text-xs">Target Profit/Cycle</p>
                <p className="text-green-700 font-bold text-lg">${estProfit.toFixed(2)}</p>
              </div>
            </div>
              {!accountId && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-500/20 bg-amber-500/10 px-3 py-2.5 text-amber-700 text-xs">
                  <Shield className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>Live deployment is locked until a live MT4/MT5 account is selected and its EA bridge is verified.</span>
                </div>
              )}

              {error && (
                <div className="flex items-center gap-2 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2.5 text-red-700 text-sm">
                <AlertCircle className="w-4 h-4 shrink-0" />{error}
              </div>
            )}
          </div>
          <div className="border-t border-border px-6 py-4 flex gap-3">
            <Button type="button" variant="ghost" onClick={onClose} className="flex-1 border border-border text-muted-foreground hover:text-foreground hover:bg-muted">Cancel</Button>
            <Button type="submit" disabled={saving} className="flex-1 bg-amber-500 hover:bg-amber-400 text-black font-bold">
              {saving ? 'Creating...' : 'Create Bot'}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  )
}

// ─── Bot Card ────────────────────────────────────────────────────────────────────

function BotCard({ bot, onRefresh, onToast }: {
  bot: Bot; onRefresh: () => void; onToast: (msg: string, type?: 'success' | 'error') => void
}) {
  const [showOrders, setShowOrders] = useState(false)
  const [acting, setActing] = useState(false)
  const { data: orderData, isLoading: loadingOrders } = useSWR<Order[]>(
    showOrders ? ['bot-orders', bot.id] : null,
    () => getBotOrders(bot.id),
    { revalidateOnFocus: false },
  )
  const orders = orderData ?? []

  const cfg = bot.config as DcaConfig
  const avgPrice = parseFloat(String(bot.avgBuyPrice))
  const currentPrice = parseFloat(String(bot.currentPrice))
  const unrealizedPnl = parseFloat(String(bot.unrealizedPnl))
  const realizedPnl = parseFloat(String(bot.realizedPnl))
  const totalInvested = parseFloat(String(bot.totalInvested))
  const pnlPct = avgPrice > 0 ? ((currentPrice - avgPrice) / avgPrice) * 100 : 0
  const maxInvestment = cfg.baseOrderSize + cfg.safetyOrderSize * cfg.maxSafetyOrders
  const investedPct = maxInvestment > 0 ? Math.min((totalInvested / maxInvestment) * 100, 100) : 0

  async function act(fn: () => Promise<unknown>, successMsg: string) {
    setActing(true)
    try { await fn(); onRefresh(); onToast(successMsg) }
    catch (err) { onToast(err instanceof Error ? err.message : 'Action failed', 'error') }
    finally { setActing(false) }
  }

  return (
    <Card className={`border overflow-hidden transition-all ${
      bot.status === 'active' ? 'bg-card border-border/60' :
      bot.status === 'error'  ? 'bg-card border-red-500/20' : 'bg-card border-border'
    }`}>
      {/* Active indicator bar */}
      {bot.status === 'active' && (
        <div className="h-0.5 bg-gradient-to-r from-green-500 via-primary to-green-500 animate-pulse" />
      )}

      {/* Header */}
      <div className="px-5 py-4 flex items-start justify-between gap-3 border-b border-border">
        <div className="flex items-center gap-3 min-w-0">
          <div className={`p-2.5 rounded-xl border shrink-0 ${
            bot.status === 'active' ? 'bg-green-500/10 border-green-500/20' : 'bg-muted border-border'
          }`}>
            <Bot className={`w-5 h-5 ${bot.status === 'active' ? 'text-green-700' : 'text-muted-foreground'}`} />
          </div>
          <div className="min-w-0">
            <p className="text-foreground font-bold">{bot.name}</p>
            <div className="flex items-center gap-2 mt-1 flex-wrap">
              <span className="text-muted-foreground text-xs font-mono">{bot.symbol}</span>
              <span className={`text-xs px-2 py-0.5 rounded font-bold ${
                bot.marketType === 'futures' ? 'bg-orange-500/15 text-orange-700' : 'bg-primary/15 text-primary'
              }`}>
                {bot.marketType === 'futures' ? `FUTURES ${cfg.leverage ?? 1}x` : 'SPOT'}
              </span>
              <span className="text-xs text-muted-foreground bg-muted/80 px-2 py-0.5 rounded">
                {SUPPORTED_EXCHANGES[bot.exchange]?.name ?? bot.exchange}
              </span>
            </div>
          </div>
        </div>
        <BotStatusBadge status={bot.status} />
      </div>

      {/* Metrics grid */}
      <div className="px-5 py-4 grid grid-cols-2 sm:grid-cols-4 gap-4 border-b border-border">
        <div>
          <p className="text-muted-foreground text-xs mb-1">Invested</p>
          <p className="text-foreground font-bold text-sm font-mono">${totalInvested.toFixed(2)}</p>
          {maxInvestment > 0 && (
            <div className="mt-1.5 h-1 bg-muted rounded-full overflow-hidden">
              <div className="h-full bg-primary rounded-full transition-all" style={{ width: `${investedPct}%` }} />
            </div>
          )}
          <p className="text-muted-foreground text-[10px] mt-0.5">{investedPct.toFixed(0)}% of ${maxInvestment} max</p>
        </div>
        <div>
          <p className="text-muted-foreground text-xs mb-1">Avg Buy Price</p>
          <p className="text-foreground font-bold text-sm font-mono">
            {avgPrice > 0 ? `$${avgPrice < 1 ? avgPrice.toFixed(6) : avgPrice.toLocaleString('en-US', { maximumFractionDigits: 2 })}` : '—'}
          </p>
          {pnlPct !== 0 && (
            <p className={`text-xs mt-0.5 ${pnlPct >= 0 ? 'text-green-700' : 'text-red-700'}`}>
              {pnlPct >= 0 ? '▲' : '▼'} {Math.abs(pnlPct).toFixed(2)}% from entry
            </p>
          )}
        </div>
        <div>
          <p className="text-muted-foreground text-xs mb-1">Unrealized P&amp;L</p>
          {bot.status === 'active' && totalInvested > 0 ? <PnlChip value={unrealizedPnl} /> : <span className="text-muted-foreground text-sm">—</span>}
        </div>
        <div>
          <p className="text-muted-foreground text-xs mb-1">Realized P&amp;L</p>
          {realizedPnl !== 0 ? <PnlChip value={realizedPnl} /> : <span className="text-muted-foreground text-sm">—</span>}
          {bot.totalOrders > 0 && <p className="text-muted-foreground text-[10px] mt-0.5">{bot.totalOrders} orders executed</p>}
        </div>
      </div>

      {/* Config params */}
      <div className="px-5 py-3 flex flex-wrap gap-x-5 gap-y-1.5 border-b border-border/60 bg-background/30">
        {[
          { label: 'Base', value: `$${cfg.baseOrderSize}` },
          { label: 'Safety', value: `$${cfg.safetyOrderSize}` },
          { label: 'Max SO', value: cfg.maxSafetyOrders },
          { label: 'Deviation', value: `${cfg.priceDeviationPct}%` },
          { label: 'Take Profit', value: `${cfg.takeProfitPct}%` },
          { label: 'Scale', value: `${cfg.safetyOrderVolumePct}x` },
          { label: 'Interval', value: cfg.interval },
        ].map(item => (
          <div key={item.label} className="flex items-center gap-1.5">
            <span className="text-muted-foreground text-[10px] uppercase tracking-wide">{item.label}</span>
            <span className="text-foreground text-xs font-bold">{item.value}</span>
          </div>
        ))}
      </div>

      {/* Actions */}
      <div className="px-5 py-3 flex flex-wrap items-center gap-2">
        {(bot.status === 'stopped' || bot.status === 'paused') && (
          <Button size="sm" onClick={() => act(() => startBot(bot.id), 'Bot started')} disabled={acting}
            className="h-8 px-3 text-xs bg-green-700 hover:bg-green-600 text-foreground gap-1.5 font-bold">
            <Play className="w-3 h-3" />{bot.status === 'paused' ? 'Resume' : 'Start'}
          </Button>
        )}
        {bot.status === 'active' && (
          <>
            <Button size="sm" onClick={() => act(() => triggerSafetyOrder(bot.id), 'Safety order triggered')} disabled={acting}
              className="h-8 px-3 text-xs bg-amber-600 hover:bg-amber-500 text-black gap-1.5 font-bold">
              <TrendingDown className="w-3 h-3" /> Safety Order
            </Button>
            <Button size="sm" onClick={() => act(() => simulateTakeProfit(bot.id), 'Take-profit executed')} disabled={acting}
              className="h-8 px-3 text-xs bg-primary hover:bg-primary/90 text-primary-foreground gap-1.5 font-bold">
              <TrendingUp className="w-3 h-3" /> Take Profit
            </Button>
            <Button size="sm" onClick={() => act(() => stopBot(bot.id, 'pause'), 'Bot paused')} disabled={acting} variant="ghost"
              className="h-8 px-3 text-xs border border-amber-500/30 text-amber-700 hover:bg-amber-900/20 gap-1.5">
              <Pause className="w-3 h-3" /> Pause
            </Button>
            <Button size="sm" onClick={() => act(() => stopBot(bot.id, 'stop'), 'Bot stopped')} disabled={acting} variant="ghost"
              className="h-8 px-3 text-xs border border-red-500/30 text-red-700 hover:bg-red-900/20 gap-1.5">
              <Square className="w-3 h-3" /> Stop
            </Button>
          </>
        )}
        <button onClick={() => setShowOrders(v => !v)}
          className="ml-auto h-8 px-3 text-xs border border-border text-muted-foreground hover:text-foreground hover:bg-muted rounded-md flex items-center gap-1.5 transition-colors">
          <Activity className="w-3 h-3" /> Orders ({bot.totalOrders})
          {showOrders ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
        </button>
        {bot.status === 'stopped' && (
          <button onClick={() => act(() => deleteBot(bot.id), 'Bot deleted')} disabled={acting}
            className="h-8 w-8 flex items-center justify-center text-muted-foreground hover:text-red-700 hover:bg-red-900/20 rounded-md transition-colors border border-transparent hover:border-red-500/20">
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Orders table */}
      {showOrders && (
        <div className="border-t border-border">
          {loadingOrders ? (
            <div className="p-6 text-center text-muted-foreground text-sm"><RefreshCw className="w-4 h-4 animate-spin mx-auto mb-2" />Loading orders...</div>
          ) : orders.length === 0 ? (
            <div className="p-6 text-center text-muted-foreground text-sm">No orders yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border bg-background/40">
                    {['Type', 'Price', 'Qty', 'Total', 'Condition', 'Status', 'Time'].map(h => (
                      <th key={h} className="px-4 py-2.5 text-left font-medium text-muted-foreground uppercase tracking-wider">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {orders.map(o => (
                    <tr key={o.id} className="border-b border-border/40 hover:bg-muted/20">
                      <td className="px-4 py-2.5">
                        <span className="flex items-center gap-1">
                          {o.orderType === 'buy' ? <ArrowDownCircle className="w-3.5 h-3.5 text-green-700" /> :
                           o.orderType === 'take_profit' ? <ArrowUpCircle className="w-3.5 h-3.5 text-primary" /> :
                           <ArrowUpCircle className="w-3.5 h-3.5 text-red-700" />}
                          <span className={`font-semibold capitalize ${o.orderType === 'buy' ? 'text-green-700' : o.orderType === 'take_profit' ? 'text-primary' : 'text-red-700'}`}>
                            {o.orderType.replace('_', ' ')}
                          </span>
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-foreground font-mono">${parseFloat(String(o.price)).toLocaleString('en-US', { maximumFractionDigits: 4 })}</td>
                      <td className="px-4 py-2.5 text-muted-foreground font-mono">{parseFloat(String(o.qty)).toFixed(6)}</td>
                      <td className="px-4 py-2.5 text-foreground font-mono">${parseFloat(String(o.total)).toFixed(2)}</td>
                      <td className="px-4 py-2.5 text-muted-foreground font-mono text-[10px]">{o.triggerCondition ?? '—'}</td>
                      <td className="px-4 py-2.5">
                        <span className={`font-semibold ${o.status === 'filled' ? 'text-green-700' : o.status === 'pending' ? 'text-amber-700' : 'text-muted-foreground'}`}>{o.status}</span>
                      </td>
                      <td className="px-4 py-2.5 text-muted-foreground">{new Date(o.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </Card>
  )
}

// ─── Opportunities Panel ─────────────────────────────────────────────────────────

function OpportunitiesPanel({ onLaunchBot }: { onLaunchBot: (id: string) => void }) {
  const [selected, setSelected] = useState<string | null>(null)
  const [explainId, setExplainId] = useState<string | null>(null)
  const explainOpp = explainId ? OPPORTUNITY_TYPES.find(o => o.id === explainId) : null

  return (
    <div className="space-y-5">
      <div>
        <h3 className="text-foreground font-bold text-base">Bot Opportunities</h3>
        <p className="text-muted-foreground text-sm mt-1">Choose a bot type that matches your trading style and risk appetite.</p>
      </div>

      {explainOpp && (
        <StrategyExplainerModal
          strategyId={explainOpp.id}
          name={explainOpp.name}
          icon={<explainOpp.icon className={`w-5 h-5 ${explainOpp.color}`} />}
          stats={{ risk: explainOpp.risk }}
          onClose={() => setExplainId(null)}
        />
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {OPPORTUNITY_TYPES.map(opp => {
          const Icon = opp.icon
          const isOpen = selected === opp.id

          return (
            <Card key={opp.id}
              className={`border transition-all cursor-pointer overflow-hidden ${
                opp.locked ? 'opacity-60' :
                isOpen ? 'border-border bg-card' : 'border-border bg-card hover:border-border'
              }`}
              onClick={() => !opp.locked && setSelected(isOpen ? null : opp.id)}
            >
              {/* Card header */}
              <div className="p-4 flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className={`p-2.5 rounded-xl border shrink-0 ${opp.bg} ${opp.border}`}>
                    <Icon className={`w-5 h-5 ${opp.color}`} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-foreground font-bold text-sm">{opp.name}</p>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${opp.badgeColor}`}>
                        {opp.badge}
                      </span>
                      {opp.locked && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full border bg-muted/40 text-muted-foreground border-border/40 flex items-center gap-1">
                          <Lock className="w-2.5 h-2.5" /> Coming Soon
                        </span>
                      )}
                    </div>
                    <p className="text-muted-foreground text-xs mt-1 leading-relaxed">{opp.description}</p>
                  </div>
                </div>
                {!opp.locked && (
                  <ChevronDown className={`w-4 h-4 text-muted-foreground shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                )}
              </div>

              {/* Stats row */}
              <div className="px-4 pb-4 flex items-center gap-4 flex-wrap">
                <RiskBadge risk={opp.risk} />
                <div className="flex items-center gap-1 text-xs">
                  <TrendingUp className="w-3.5 h-3.5 text-green-700" />
                  <span className="text-green-700 font-semibold">{opp.returnRange}</span>
                </div>
                <div className="flex items-center gap-1 text-xs">
                  <Clock className="w-3.5 h-3.5 text-muted-foreground" />
                  <span className="text-muted-foreground">{opp.timeframe}</span>
                </div>
              </div>

              {/* Expanded features */}
              {isOpen && (
                <div className="border-t border-border px-4 py-4 space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    {opp.features.map(f => (
                      <div key={f} className="flex items-center gap-2 text-xs text-foreground">
                        <CheckCircle2 className={`w-3.5 h-3.5 shrink-0 ${opp.color}`} />
                        {f}
                      </div>
                    ))}
                  </div>
                  <button
                    onClick={e => { e.stopPropagation(); setExplainId(opp.id) }}
                    className="w-full flex items-center justify-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground border border-border hover:border-border rounded-lg py-2 transition-colors"
                  >
                    <BookOpen className="w-3.5 h-3.5" /> How This Strategy Works
                  </button>
                  {opp.id === 'dca' ? (
                    <Button onClick={e => { e.stopPropagation(); onLaunchBot('dca') }}
                      className="w-full bg-amber-500 hover:bg-amber-400 text-black font-bold gap-2 mt-2">
                      <Plus className="w-4 h-4" /> Launch DCA Bot
                    </Button>
                  ) : opp.id === 'gold-silver' ? (
                    <Button onClick={e => { e.stopPropagation(); onLaunchBot('gold-silver') }}
                      className="w-full bg-yellow-500 hover:bg-yellow-400 text-black font-bold gap-2 mt-2">
                      <Gem className="w-4 h-4" /> Launch Gold & Silver Bot
                    </Button>
                  ) : opp.id === 'meta-trader' ? (
                    <Button onClick={e => { e.stopPropagation(); onLaunchBot('meta-trader') }}
                      className="w-full bg-primary hover:bg-primary/90 text-primary-foreground font-bold gap-2 mt-2">
                      <Cpu className="w-4 h-4" /> Launch MT4/MT5 Bot
                    </Button>
                  ) : (
                    <div className="flex items-center gap-2 p-3 bg-muted/50 rounded-lg mt-1">
                      <Info className="w-4 h-4 text-muted-foreground shrink-0" />
                      <p className="text-muted-foreground text-xs">
                        {opp.id === 'grid' || opp.id === 'arbitrage' || opp.id === 'signal' || opp.id === 'momentum' || opp.id === 'mean-reversion'
                          ? 'Create a DCA bot now. More bot types launching soon — stay tuned.'
                          : 'This bot type is coming in a future update.'}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </Card>
          )
        })}
      </div>
    </div>
  )
}

// ─── Strategy Templates Panel ────────────────────────────────────────────────────

function StrategiesPanel({ accounts, onLaunch, onLaunchGoldSilver, onLaunchMetaTrader }: {
  accounts: ExchangeAccount[]
  onLaunch: (cfg: Partial<DcaConfig & { name?: string; symbol?: string; marketType?: 'spot' | 'futures' }>) => void
  onLaunchGoldSilver: () => void
  onLaunchMetaTrader: () => void
}) {
  const [explain, setExplain] = useState<{ id: string; name: string; icon?: ReactNode; stats?: { risk?: string; monthly?: string; winRate?: string } } | null>(null)

  return (
    <div className="space-y-6">
      {explain && (
        <StrategyExplainerModal
          strategyId={explain.id}
          name={explain.name}
          icon={explain.icon}
          stats={explain.stats}
          onClose={() => setExplain(null)}
        />
      )}

      {/* Crypto DCA strategies */}
      <div>
        <h3 className="text-foreground font-bold text-base">Crypto Strategy Templates</h3>
        <p className="text-muted-foreground text-sm mt-1">Pre-configured, battle-tested DCA strategies. One click to deploy.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {STRATEGY_TEMPLATES.map(strat => (
          <Card key={strat.id} className="bg-card border-border hover:border-border transition-all overflow-hidden flex flex-col">
            {strat.popular && (
              <div className="h-0.5 bg-gradient-to-r from-amber-500 to-orange-500" />
            )}
            <div className="p-4 flex-1">
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-muted border border-border flex items-center justify-center text-lg shrink-0">
                    {strat.icon}
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5">
                      <p className="text-foreground font-bold text-sm leading-tight">{strat.name}</p>
                      {strat.popular && <Star className="w-3.5 h-3.5 text-amber-700 fill-amber-400 shrink-0" />}
                    </div>
                    <p className="text-muted-foreground text-xs mt-0.5">{strat.config.symbol} • {strat.config.marketType}</p>
                  </div>
                </div>
              </div>

              <p className="text-muted-foreground text-xs leading-relaxed mb-3">{strat.description}</p>

              {/* Stats */}
              <div className="grid grid-cols-3 gap-2 mb-3">
                <div className="bg-muted/60 rounded-lg p-2 text-center">
                  <p className="text-muted-foreground text-[9px] uppercase tracking-wide">Return</p>
                  <p className="text-green-700 font-bold text-xs mt-0.5">{strat.stats.monthly}</p>
                </div>
                <div className="bg-muted/60 rounded-lg p-2 text-center">
                  <p className="text-muted-foreground text-[9px] uppercase tracking-wide">Win Rate</p>
                  <p className="text-primary font-bold text-xs mt-0.5">{strat.stats.winRate}</p>
                </div>
                <div className="bg-muted/60 rounded-lg p-2 text-center">
                  <p className="text-muted-foreground text-[9px] uppercase tracking-wide">Risk</p>
                  <p className={`font-bold text-xs mt-0.5 ${strat.stats.risk === 'Low' ? 'text-green-700' : strat.stats.risk === 'High' ? 'text-red-700' : 'text-amber-700'}`}>{strat.stats.risk}</p>
                </div>
              </div>

              {/* Config preview */}
              <div className="flex flex-wrap gap-x-3 gap-y-1 mb-4">
                {[
                  { k: 'Base', v: `$${strat.config.baseOrderSize}` },
                  { k: 'Safety', v: `$${strat.config.safetyOrderSize}` },
                  { k: 'Max SO', v: strat.config.maxSafetyOrders },
                  { k: 'TP', v: `${strat.config.takeProfitPct}%` },
                  ...('leverage' in strat.config && strat.config.leverage ? [{ k: 'Lev', v: `${strat.config.leverage}x` }] : []),
                ].map(item => (
                  <span key={item.k} className="text-[10px]">
                    <span className="text-muted-foreground">{item.k}: </span>
                    <span className="text-foreground font-semibold">{item.v}</span>
                  </span>
                ))}
              </div>

              {/* Tags */}
              <div className="flex flex-wrap gap-1.5 mb-4">
                {strat.tags.map(tag => (
                  <span key={tag} className="text-[10px] px-2 py-0.5 rounded-full bg-muted border border-border text-muted-foreground">{tag}</span>
                ))}
              </div>
            </div>

            <div className="px-4 pb-4 flex gap-2">
              <Button
                onClick={() => onLaunch({ ...strat.config, name: strat.name })}
                className="flex-1 bg-amber-500 hover:bg-amber-400 text-black font-bold gap-2 text-sm"
              >
                <Rocket className="w-3.5 h-3.5" /> Deploy Strategy
              </Button>
              <Button
                variant="outline"
                onClick={() => setExplain({ id: strat.id, name: strat.name, icon: <span>{strat.icon}</span>, stats: strat.stats })}
                className="border-border text-foreground hover:text-foreground hover:bg-muted px-3"
                aria-label={`Learn how ${strat.name} works`}
              >
                <BookOpen className="w-3.5 h-3.5" />
              </Button>
            </div>
          </Card>
        ))}
      </div>

      {/* Gold & Silver strategies */}
      <div className="border-t border-border pt-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-foreground font-bold text-base flex items-center gap-2">
              <Gem className="w-4 h-4 text-yellow-700" />
              Gold & Silver Strategies
            </h3>
            <p className="text-muted-foreground text-sm mt-1">7 strategies for tokenized precious metals via CoinSwitch & Delta Exchange.</p>
          </div>
          <Button onClick={onLaunchGoldSilver}
            className="bg-yellow-500 hover:bg-yellow-400 text-black font-bold gap-2 text-sm h-9">
            <Plus className="w-3.5 h-3.5" /> Open Bot Builder
          </Button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {GOLD_SILVER_STRATEGIES.map(strat => (
            <Card key={strat.id}
              className="bg-background/60 border-border hover:border-yellow-500/30 transition-all overflow-hidden cursor-pointer"
              onClick={onLaunchGoldSilver}>
              {strat.popular && <div className="h-0.5 bg-gradient-to-r from-yellow-500 to-amber-400" />}
              <div className="p-4">
                <div className="flex items-center gap-2.5 mb-2">
                  <div className="w-8 h-8 rounded-lg bg-muted border border-border flex items-center justify-center text-sm shrink-0">
                    {strat.icon}
                  </div>
                  <div>
                    <p className="text-foreground font-bold text-sm leading-tight">{strat.name}</p>
                    <p className="text-muted-foreground text-[10px]">{strat.pair} • {strat.exchangeLabel}</p>
                  </div>
                </div>
                <p className="text-muted-foreground text-xs leading-relaxed mb-2">{strat.description}</p>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-green-500/10 border border-green-500/20 text-green-700">{strat.stats.monthly}</span>
                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-primary/10 border border-primary/20 text-primary">{strat.stats.winRate} WR</span>
                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-muted border border-border text-muted-foreground">{strat.stats.risk}</span>
                  </div>
                  <button
                    onClick={e => { e.stopPropagation(); setExplain({ id: strat.id, name: strat.name, icon: <span>{strat.icon}</span>, stats: strat.stats }) }}
                    className="p-1 rounded-md text-muted-foreground hover:text-yellow-700 hover:bg-muted transition-colors shrink-0"
                    aria-label={`Learn how ${strat.name} works`}
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      </div>

      {/* MetaTrader 4/5 strategies */}
      <div className="border-t border-border pt-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-foreground font-bold text-base flex items-center gap-2">
              <Cpu className="w-4 h-4 text-primary" />
              MT4/MT5 Forex Strategies
            </h3>
            <p className="text-muted-foreground text-sm mt-1">Choose a proven setup, connect a live MT4/MT5 bridge, then deploy with guided risk controls.</p>
          </div>
          <Button onClick={onLaunchMetaTrader}
            className="bg-primary hover:bg-primary/90 text-primary-foreground font-bold gap-2 text-sm h-9">
            <Plus className="w-3.5 h-3.5" /> Open Bot Builder
          </Button>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {[
            ['1', 'Choose a strategy', 'Start with EUR/USD Trend Rider for the cleanest first setup.'],
            ['2', 'Connect your bridge', 'Use a verified live MT4/MT5 account with the EA attached.'],
            ['3', 'Deploy live', 'Set capital and protection rules, then send the bot live.'],
          ].map(([step, title, detail]) => (
            <div key={step} className="rounded-xl border border-primary/15 bg-primary/[0.04] p-3">
              <div className="mb-2 flex items-center gap-2"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/15 text-xs font-bold text-primary">{step}</span><span className="text-xs font-bold text-foreground">{title}</span></div>
              <p className="text-[11px] leading-relaxed text-muted-foreground">{detail}</p>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {META_TRADER_STRATEGIES.map(strat => (
            <Card key={strat.id}
              className="bg-background/60 border-border hover:border-primary/30 transition-all overflow-hidden cursor-pointer"
              onClick={onLaunchMetaTrader}>
              {strat.popular && <div className="h-0.5 bg-gradient-to-r from-primary to-brand-accent" />}
              <div className="p-4">
                <div className="flex items-center gap-2.5 mb-2">
                  <div className="w-8 h-8 rounded-lg bg-muted border border-border flex items-center justify-center text-sm shrink-0">
                    {strat.icon}
                  </div>
                  <div>
                    <p className="text-foreground font-bold text-sm leading-tight">{strat.name}</p>
                    <p className="text-muted-foreground text-[10px]">{strat.pair} • {strat.platformLabel}</p>
                  </div>
                </div>
                <p className="text-muted-foreground text-xs leading-relaxed mb-2">{strat.description}</p>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-green-500/10 border border-green-500/20 text-green-700">{strat.stats.monthly}</span>
                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-primary/10 border border-primary/20 text-primary">{strat.stats.winRate} WR</span>
                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-muted border border-border text-muted-foreground">{strat.stats.risk}</span>
                  </div>
                  <button
                    onClick={e => { e.stopPropagation(); setExplain({ id: strat.id, name: strat.name, icon: <span>{strat.icon}</span>, stats: strat.stats }) }}
                    className="p-1 rounded-md text-muted-foreground hover:text-primary hover:bg-muted transition-colors shrink-0"
                    aria-label={`Learn how ${strat.name} works`}
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      </div>
    </div>
  )
}

// ─── Overview Panel ───────────────────────────────────────────────────────────────

function OverviewPanel({ bots, onNewBot, onGoTab }: {
  bots: Bot[]
  onNewBot: () => void
  onGoTab: (tab: 'bots' | 'strategies') => void
}) {
  const activeBots = bots.filter(b => b.status === 'active')
  const totalRealized = bots.reduce((s, b) => s + parseFloat(String(b.realizedPnl)), 0)
  const totalUnrealized = bots.reduce((s, b) => s + parseFloat(String(b.unrealizedPnl)), 0)
  const totalInvested = bots.reduce((s, b) => s + parseFloat(String(b.totalInvested)), 0)
  const totalOrders = bots.reduce((s, b) => s + b.totalOrders, 0)

  return (
    <div className="space-y-5">
      {/* Portfolio stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Total Invested', value: `$${totalInvested.toFixed(2)}`, sub: `${bots.length} bots total`, icon: BarChart3, color: 'text-foreground', iconBg: 'bg-muted' },
          { label: 'Active Now', value: activeBots.length.toString(), sub: `${bots.length - activeBots.length} inactive`, icon: Activity, color: 'text-green-700', iconBg: 'bg-green-500/10' },
          { label: 'Unrealized P&L', value: `${totalUnrealized >= 0 ? '+' : ''}$${totalUnrealized.toFixed(2)}`, sub: 'Open positions', icon: LineChart, color: totalUnrealized >= 0 ? 'text-green-700' : 'text-red-700', iconBg: totalUnrealized >= 0 ? 'bg-green-500/10' : 'bg-red-500/10' },
          { label: 'Realized P&L', value: `${totalRealized >= 0 ? '+' : ''}$${totalRealized.toFixed(2)}`, sub: `${totalOrders} total orders`, icon: CheckCircle2, color: totalRealized >= 0 ? 'text-green-700' : 'text-red-700', iconBg: totalRealized >= 0 ? 'bg-green-500/10' : 'bg-red-500/10' },
        ].map(({ label, value, sub, icon: Icon, color, iconBg }) => (
          <Card key={label} className="bg-card border-border p-4">
            <div className="flex items-start gap-3">
              <div className={`p-2 rounded-lg shrink-0 ${iconBg}`}>
                <Icon className={`w-4 h-4 ${color}`} />
              </div>
              <div>
                <p className="text-muted-foreground text-xs">{label}</p>
                <p className={`font-bold text-lg font-mono ${color}`}>{value}</p>
                <p className="text-muted-foreground text-[10px] mt-0.5">{sub}</p>
              </div>
            </div>
          </Card>
        ))}
      </div>

      {/* Quick action cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <button onClick={onNewBot}
          className="flex items-center gap-4 p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 hover:border-amber-500/40 hover:bg-amber-500/15 transition-all text-left group">
          <div className="p-3 rounded-xl bg-amber-500/20 border border-amber-500/30 shrink-0">
            <Plus className="w-5 h-5 text-amber-700" />
          </div>
          <div>
            <p className="text-foreground font-bold text-sm">New DCA Bot</p>
            <p className="text-amber-700/70 text-xs mt-0.5">Start automated trading</p>
          </div>
          <ChevronRight className="w-4 h-4 text-amber-700/40 ml-auto group-hover:translate-x-0.5 transition-transform" />
        </button>

        <button onClick={() => onGoTab('strategies')}
          className="flex items-center gap-4 p-4 rounded-xl bg-green-500/10 border border-green-500/20 hover:border-green-500/40 hover:bg-green-500/15 transition-all text-left group">
          <div className="p-3 rounded-xl bg-green-500/20 border border-green-500/30 shrink-0">
            <BookOpen className="w-5 h-5 text-green-700" />
          </div>
          <div>
            <p className="text-foreground font-bold text-sm">Strategy Templates</p>
            <p className="text-green-700/70 text-xs mt-0.5">6 ready-to-deploy</p>
          </div>
          <ChevronRight className="w-4 h-4 text-green-700/40 ml-auto group-hover:translate-x-0.5 transition-transform" />
        </button>
      </div>

      {/* Recent bots */}
      {activeBots.length > 0 && (
        <div>
          <div className="flex items-center justify-between mb-3">
            <p className="text-foreground font-bold text-sm">Active Bots</p>
            <button onClick={() => onGoTab('bots')} className="text-primary text-xs hover:underline flex items-center gap-1">
              View all <ChevronRight className="w-3 h-3" />
            </button>
          </div>
          <div className="space-y-2">
            {activeBots.slice(0, 3).map(bot => {
              const cfg = bot.config as DcaConfig
              const realizedPnl = parseFloat(String(bot.realizedPnl))
              const unrealizedPnl = parseFloat(String(bot.unrealizedPnl))
              return (
                <div key={bot.id} className="flex items-center gap-3 p-3.5 rounded-xl bg-card border border-border hover:border-border transition-colors">
                  <div className="w-2 h-2 rounded-full bg-green-400 animate-pulse shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-foreground font-semibold text-sm truncate">{bot.name}</p>
                    <p className="text-muted-foreground text-xs">{bot.symbol} • {bot.marketType === 'futures' ? `${cfg.leverage ?? 1}x Futures` : 'Spot'}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className={`text-sm font-bold font-mono ${unrealizedPnl >= 0 ? 'text-green-700' : 'text-red-700'}`}>
                      {unrealizedPnl >= 0 ? '+' : ''}${unrealizedPnl.toFixed(2)}
                    </p>
                    <p className="text-muted-foreground text-[10px]">Realized: ${realizedPnl.toFixed(2)}</p>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Info notice */}
      <Card className="bg-card/50 border-border px-5 py-4">
        <div className="flex items-start gap-3">
          <Shield className="w-4 h-4 text-primary shrink-0 mt-0.5" />
          <div>
            <p className="text-foreground text-sm font-semibold">Connect Exchange API for Live Trading</p>
            <p className="text-muted-foreground text-xs mt-1 leading-relaxed">
              Bots run in <span className="text-amber-700 font-semibold">simulation mode</span> by default. Connect your exchange API keys in the
              <span className="text-amber-700 font-semibold"> Exchanges</span> tab to place real orders.
              Supported: {Object.values(SUPPORTED_EXCHANGES).map(e => e.name).join(', ')}.
            </p>
          </div>
        </div>
      </Card>
    </div>
  )
}

// ─── Main Component ────────────────────────────────────────��───────────────────────

export function TradingBot({ isActivated = false }: { isActivated?: boolean }) {
  const { data: session } = authClient.useSession()
  const userId = session?.user.id
  const { data: tradingData, isLoading: dataLoading, mutate } = useSWR(
    userId ? ['trading-bot-data', userId] : null,
    async () => {
      const [bots, accounts] = await Promise.all([getMyBots(), getMyExchangeAccountsForBot()])
      return { bots, accounts }
    },
  )
  const bots: Bot[] = tradingData?.bots ?? []
  const accounts: ExchangeAccount[] = tradingData?.accounts ?? []
  const loading = !session || dataLoading
  const refreshData = useCallback(() => { void mutate() }, [mutate])
  const [mainTab, setMainTab] = useState<MainTab>('bots')
  const [showCreate, setShowCreate] = useState(false)
  const [showGoldSilver, setShowGoldSilver] = useState(false)
  const [showMetaTrader, setShowMetaTrader] = useState(false)
  const [showAiAdvisor, setShowAiAdvisor] = useState(false)
  const [aiPrefillConfig, setAiPrefillConfig] = useState<Partial<DcaConfig & { name?: string; symbol?: string; marketType?: 'spot' | 'futures' }> | null>(null)
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null)

  const showToast = useCallback((message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type })
  }, [])

  function handleLaunchTemplate(cfg: Partial<DcaConfig & { name?: string; symbol?: string; marketType?: 'spot' | 'futures' }>) {
    setAiPrefillConfig(cfg)
    setShowCreate(true)
  }

  function handleLaunchBot(id: string) {
    if (id === 'gold-silver') {
      setShowGoldSilver(true)
    } else if (id === 'meta-trader') {
      setShowMetaTrader(true)
    } else {
      setShowCreate(true)
    }
  }

  const TABS: { key: MainTab; label: string; icon: React.ElementType; count?: number }[] = [
    { key: 'bots',       label: 'My Bots',   icon: Bot,      count: bots.length },
    { key: 'strategies', label: 'Strategies', icon: BookOpen },
  ]

  return (
  <div className="space-y-5">
  {/* Algo trading command center */}
      <section className="relative overflow-hidden rounded-2xl border border-amber-500/20 bg-gradient-to-br from-amber-500/[0.12] via-card to-background p-5 sm:p-6">
        <div className="pointer-events-none absolute -right-16 -top-20 h-52 w-52 rounded-full border border-amber-400/10" />
        <div className="pointer-events-none absolute -right-8 -top-12 h-36 w-36 rounded-full border border-amber-400/10" />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <div className="mb-3 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.2em] text-amber-700">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.8)]" />
              Algo trading command center
            </div>
            <h2 className="text-balance text-2xl font-bold tracking-tight text-foreground sm:text-3xl">Automate your edge with precision.</h2>
            <p className="mt-2 max-w-xl text-sm leading-6 text-muted-foreground">Monitor every strategy, launch new bots, and keep your execution system focused from one professional workspace.</p>
          </div>
          <div className="flex shrink-0 items-center gap-2 rounded-xl border border-border/80 bg-background/60 px-4 py-3">
            <Activity className="h-4 w-4 text-emerald-700" />
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">System status</p>
              <p className="text-sm font-bold text-emerald-700">Ready to execute</p>
            </div>
          </div>
        </div>
        <div className="relative mt-5 grid grid-cols-2 gap-2 border-t border-border/80 pt-4 sm:grid-cols-4">
          <div><p className="text-[10px] uppercase tracking-wider text-muted-foreground">Bots deployed</p><p className="mt-1 text-lg font-bold text-foreground">{bots.length}</p></div>
          <div><p className="text-[10px] uppercase tracking-wider text-muted-foreground">Active now</p><p className="mt-1 text-lg font-bold text-emerald-700">{bots.filter(bot => bot.status === 'active').length}</p></div>
          <div><p className="text-[10px] uppercase tracking-wider text-muted-foreground">Strategies</p><p className="mt-1 text-lg font-bold text-primary">{OPPORTUNITY_TYPES.length}</p></div>
          <div><p className="text-[10px] uppercase tracking-wider text-muted-foreground">Capital deployed</p><p className="mt-1 text-lg font-bold text-foreground">${bots.reduce((sum, bot) => sum + parseFloat(String(bot.totalInvested || 0)), 0).toLocaleString('en-US', { maximumFractionDigits: 0 })}</p></div>
        </div>
      </section>

      {/* Compact action bar — no duplicate title, just controls */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-1 p-1 bg-card border border-border rounded-xl">
          {TABS.map(tab => {
            const Icon = tab.icon
            const active = mainTab === tab.key
            return (
              <button key={tab.key} onClick={() => setMainTab(tab.key)}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-all ${
                  active ? 'bg-muted text-foreground border border-border' : 'text-muted-foreground hover:text-foreground'
                }`}>
                <Icon className={`w-4 h-4 ${active ? 'text-amber-700' : ''}`} />
                {tab.label}
                {tab.count !== undefined && tab.count > 0 && (
                  <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${active ? 'bg-amber-500/20 text-amber-700' : 'bg-muted text-muted-foreground'}`}>
                    {tab.count}
                  </span>
                )}
              </button>
            )
          })}
        </div>
        <div className="flex items-center gap-2">
          <button onClick={refreshData} className="p-2 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground border border-border transition-colors">
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button onClick={() => setShowAiAdvisor(true)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-muted border border-border hover:border-amber-500/40 text-foreground hover:text-amber-700 text-sm font-semibold transition-all">
            <Sparkles className="w-3.5 h-3.5 text-amber-700" /> AI Setup
          </button>
          <Button onClick={() => setShowCreate(true)} className="bg-amber-500 hover:bg-amber-400 text-black font-bold gap-2">
            <Plus className="w-4 h-4" /> New Bot
          </Button>
        </div>
      </div>

      {/* Tab content */}
      {loading ? (
        <div className="py-16 text-center text-muted-foreground">
          <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-3 text-amber-700" />
          Loading...
        </div>
      ) : (
        <>
          {mainTab === 'bots' && (
            <div className="space-y-4">
              {bots.length === 0 ? (
                <Card className="bg-card border-border border-dashed py-16">
                  <div className="text-center">
                    <div className="w-14 h-14 rounded-full bg-amber-500/10 border border-amber-500/20 flex items-center justify-center mx-auto mb-4">
                      <Bot className="w-7 h-7 text-amber-700" />
                    </div>
                    <p className="text-foreground font-semibold text-base">No bots yet</p>
                    <p className="text-muted-foreground text-sm mt-1 mb-5 max-w-xs mx-auto">Create your first DCA bot or deploy a strategy template to start automated crypto trading.</p>
                    <div className="flex items-center justify-center gap-3 flex-wrap">
                      <Button onClick={() => setShowCreate(true)} className="bg-amber-500 hover:bg-amber-400 text-black font-bold gap-2">
                        <Plus className="w-4 h-4" /> Create Bot
                      </Button>
                      <Button onClick={() => setMainTab('strategies')} variant="ghost" className="border border-border text-foreground hover:text-foreground gap-2">
                        <BookOpen className="w-4 h-4" /> Browse Strategies
                      </Button>
                    </div>
                  </div>
                </Card>
              ) : (
                bots.map(bot => (
                  <BotCard key={bot.id} bot={bot} onRefresh={refreshData} onToast={showToast} />
                ))
              )}
            </div>
          )}

          {mainTab === 'strategies' && (
            <StrategiesPanel
              accounts={accounts}
              onLaunch={handleLaunchTemplate}
              onLaunchGoldSilver={() => setShowGoldSilver(true)}
              onLaunchMetaTrader={() => setShowMetaTrader(true)}
            />
          )}
        </>
      )}

      {/* Create modal */}
      {showCreate && (
        <CreateBotModal
          accounts={accounts}
          prefillConfig={aiPrefillConfig}
          onClose={() => { setShowCreate(false); setAiPrefillConfig(null) }}
          onCreate={refreshData}
        />
      )}

      {/* Gold & Silver bot modal */}
      {showGoldSilver && (
        <GoldSilverBotModal
          accounts={accounts}
          onClose={() => setShowGoldSilver(false)}
          onCreate={refreshData}
        />
      )}

      {/* MT4/MT5 bot modal */}
      {showMetaTrader && (
        <MetaTraderBotModal
          accounts={accounts}
          onClose={() => setShowMetaTrader(false)}
          onCreate={refreshData}
        />
      )}

      {/* AI Advisor */}
      <BotAiAdvisorModal
        open={showAiAdvisor}
        onClose={() => setShowAiAdvisor(false)}
        onApplyConfig={cfg => { setAiPrefillConfig(cfg); setShowAiAdvisor(false); setShowCreate(true) }}
      />

      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
    </div>
  )
}
