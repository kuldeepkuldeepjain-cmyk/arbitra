import { sql } from 'drizzle-orm'
import { pgTable, text, timestamp, boolean, serial, decimal, integer, jsonb, index, uniqueIndex } from 'drizzle-orm/pg-core'

// --- Better Auth required tables -------------------------------------------
// Column names are camelCase to match Better Auth's defaults. Do not rename.

export const user = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name'),
  email: text('email').notNull().unique(),
  emailVerified: boolean('emailVerified').notNull().default(false),
  image: text('image'),
  role: text('role').default('trader').notNull(), // 'viewer' | 'trader' | 'protrader' | 'admin'
  // Referral & activation system
  referralCode: text('referral_code').unique(),
  referredBy: text('referred_by'), // userId of referrer (no FK to avoid circular)
  isActivated: boolean('is_activated').notNull().default(false),
  activationPaidAt: timestamp('activation_paid_at'),
  // Registration details
  phone: text('phone'),
  country: text('country'),
  // 'beginner' | 'intermediate' | 'advanced'
  tradingExperienceLevel: text('trading_experience_level').default('beginner'),
  // Security tracking
  lastLoginIp: text('last_login_ip'),
  lastLoginLocation: text('last_login_location'),
  lastLoginAt: timestamp('last_login_at'),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
  updatedAt: timestamp('updatedAt').notNull().defaultNow(),
})

export const session = pgTable('session', {
  id: text('id').primaryKey(),
  expiresAt: timestamp('expiresAt').notNull(),
  token: text('token').notNull().unique(),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
  updatedAt: timestamp('updatedAt').notNull().defaultNow(),
  ipAddress: text('ipAddress'),
  userAgent: text('userAgent'),
  userId: text('userId')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
})

export const account = pgTable('account', {
  id: text('id').primaryKey(),
  accountId: text('accountId').notNull(),
  providerId: text('providerId').notNull(),
  userId: text('userId')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  accessToken: text('accessToken'),
  refreshToken: text('refreshToken'),
  idToken: text('idToken'),
  accessTokenExpiresAt: timestamp('accessTokenExpiresAt'),
  refreshTokenExpiresAt: timestamp('refreshTokenExpiresAt'),
  scope: text('scope'),
  password: text('password'),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
  updatedAt: timestamp('updatedAt').notNull().defaultNow(),
})

export const verification = pgTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: timestamp('expiresAt').notNull(),
  createdAt: timestamp('createdAt').defaultNow(),
  updatedAt: timestamp('updatedAt').defaultNow(),
})

// --- App tables - Arbitrage Platform -------------------------------------------

export const exchangeAccounts = pgTable('exchange_accounts', {
  id: serial('id').primaryKey(),
  userId: text('userId').notNull().references(() => user.id, { onDelete: 'cascade' }),
  exchange: text('exchange').notNull(),
  label: text('label'),
  apiKey: text('apiKey').notNull(),
  apiSecret: text('apiSecret').notNull(),
  passphrase: text('passphrase'),
  tradeMode: text('trade_mode').notNull().default('read_only'), // 'read_only' | 'live'
  isActive: boolean('isActive').default(true),
  lastTestedAt: timestamp('last_tested_at'),
  testStatus: text('test_status'), // 'ok' | 'error' | message
  createdAt: timestamp('createdAt').defaultNow(),
  updatedAt: timestamp('updatedAt').defaultNow(),
})

export const priceHistory = pgTable('price_history', {
  id: serial('id').primaryKey(),
  symbol: text('symbol').notNull(),
  exchange: text('exchange').notNull(),
  price: decimal('price', { precision: 20, scale: 8 }).notNull(),
  timestamp: timestamp('timestamp').defaultNow(),
  createdAt: timestamp('createdAt').defaultNow(),
})

export const arbitrageOpportunities = pgTable('arbitrage_opportunities', {
  id: serial('id').primaryKey(),
  userId: text('userId').notNull().references(() => user.id, { onDelete: 'cascade' }),
  symbol: text('symbol').notNull(),
  buyExchange: text('buyExchange').notNull(),
  sellExchange: text('sellExchange').notNull(),
  buyPrice: decimal('buyPrice', { precision: 20, scale: 8 }).notNull(),
  sellPrice: decimal('sellPrice', { precision: 20, scale: 8 }).notNull(),
  profitPercentage: decimal('profitPercentage', { precision: 10, scale: 4 }).notNull(),
  profitAmount: decimal('profitAmount', { precision: 20, scale: 8 }).notNull(),
  aiScore: decimal('aiScore', { precision: 5, scale: 2 }).default('0'),
  aiReasoning: text('aiReasoning'),
  status: text('status').default('pending'),
  isNotified: boolean('isNotified').default(false),
  createdAt: timestamp('createdAt').defaultNow(),
  updatedAt: timestamp('updatedAt').defaultNow(),
})

export const portfolio = pgTable('portfolio', {
  id: serial('id').primaryKey(),
  userId: text('userId').notNull().references(() => user.id, { onDelete: 'cascade' }),
  symbol: text('symbol').notNull(),
  quantity: decimal('quantity', { precision: 20, scale: 8 }).notNull(),
  averageCost: decimal('averageCost', { precision: 20, scale: 8 }).notNull(),
  currentValue: decimal('currentValue', { precision: 20, scale: 8 }).notNull(),
  unrealizedGain: decimal('unrealizedGain', { precision: 20, scale: 8 }),
  isLive: boolean('isLive').default(false),
  createdAt: timestamp('createdAt').defaultNow(),
  updatedAt: timestamp('updatedAt').defaultNow(),
})

export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  userId: text('userId').notNull().references(() => user.id, { onDelete: 'cascade' }),
  type: text('type').notNull(),
  title: text('title').notNull(),
  message: text('message').notNull(),
  data: text('data'),
  isRead: boolean('isRead').default(false),
  createdAt: timestamp('createdAt').defaultNow(),
})

// --- RBAC Tables ---

export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  userId: text('userId').notNull().references(() => user.id, { onDelete: 'cascade' }),
  action: text('action').notNull(),
  resource: text('resource').notNull(),
  resourceId: integer('resourceId'),
  details: text('details'), // JSON stringified
  ipAddress: text('ipAddress'),
  userAgent: text('userAgent'),
  createdAt: timestamp('createdAt').defaultNow(),
})

export const userPermissions = pgTable('user_permissions', {
  id: serial('id').primaryKey(),
  userId: text('userId').notNull().references(() => user.id, { onDelete: 'cascade' }),
  resource: text('resource').notNull(),
  action: text('action').notNull(),
  granted: boolean('granted').default(true),
  grantedBy: text('grantedBy').references(() => user.id),
  createdAt: timestamp('createdAt').defaultNow(),
  updatedAt: timestamp('updatedAt').defaultNow(),
})

// --- Trade Orders ---

export const tradeOrders = pgTable('trade_orders', {
  id: serial('id').primaryKey(),
  userId: text('userId').notNull().references(() => user.id, { onDelete: 'cascade' }),
  exchangeAccountId: integer('exchange_account_id').references(() => exchangeAccounts.id, { onDelete: 'set null' }),
  symbol: text('symbol').notNull(),
  side: text('side').notNull(),            // 'buy' | 'sell'
  orderType: text('order_type').notNull().default('market'),
  amount: decimal('amount', { precision: 20, scale: 8 }).notNull(),
  price: decimal('price', { precision: 20, scale: 8 }),
  filled: decimal('filled', { precision: 20, scale: 8 }).default('0'),
  cost: decimal('cost', { precision: 20, scale: 8 }).default('0'),
  fee: decimal('fee', { precision: 20, scale: 8 }).default('0'),
  exchange: text('exchange').notNull(),
  externalOrderId: text('external_order_id'),
  status: text('status').notNull().default('pending'), // pending|open|closed|canceled|failed
  tradeMode: text('trade_mode').notNull().default('paper'), // 'paper' | 'live'
  note: text('note'),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
  updatedAt: timestamp('updatedAt').notNull().defaultNow(),
})

// --- Deposit / Fund Management ---

export const depositAddresses = pgTable('deposit_addresses', {
  id: serial('id').primaryKey(),
  network: text('network').notNull(), // 'TRC20' | 'BEP20' | 'ERC20'
  address: text('address').notNull(),
  label: text('label'),
  isActive: boolean('is_active').notNull().default(true),
  createdBy: text('created_by').notNull().references(() => user.id, { onDelete: 'cascade' }),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
  updatedAt: timestamp('updatedAt').notNull().defaultNow(),
})

export const fundRequests = pgTable('fund_requests', {
  id: serial('id').primaryKey(),
  userId: text('userId').notNull().references(() => user.id, { onDelete: 'cascade' }),
  network: text('network').notNull(), // 'TRC20' | 'BEP20' | 'ERC20'
  amount: decimal('amount', { precision: 18, scale: 2 }).notNull(),
  txHash: text('tx_hash').notNull(), // Transaction hash is now REQUIRED
  screenshotUrl: text('screenshot_url').notNull(), // Payment screenshot proof is now REQUIRED
  status: text('status').notNull().default('pending'), // 'pending' | 'confirmed' | 'rejected'
  note: text('note'),
  reviewedBy: text('reviewedBy').references(() => user.id),
  reviewedAt: timestamp('reviewedAt'),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
  updatedAt: timestamp('updatedAt').notNull().defaultNow(),
}, (table) => [
  uniqueIndex('fund_requests_confirmed_network_hash_uq')
    .on(
      sql`lower(btrim(${table.network}))`,
      sql`regexp_replace(lower(btrim(${table.txHash})), '^0x', '')`,
    )
    .where(sql`${table.status} = 'confirmed'`),
])

// --- Auto Trade Platform ---

export const autoTradePlans = pgTable('auto_trade_plans', {
  id: serial('id').primaryKey(),
  userId: text('userId').notNull().references(() => user.id, { onDelete: 'cascade' }),
  createdBy: text('createdBy').notNull().references(() => user.id),
  principal: decimal('principal', { precision: 18, scale: 2 }).notNull(),
  grossReturnPct: decimal('gross_return_pct', { precision: 6, scale: 4 }).notNull().default('10.00'),
  feePct: decimal('fee_pct', { precision: 6, scale: 4 }).notNull().default('2.00'),
  netReturnPct: decimal('net_return_pct', { precision: 6, scale: 4 }).notNull().default('8.00'),
  status: text('status').notNull().default('active'), // 'active' | 'paused' | 'completed'
  startDate: text('start_date').notNull(), // ISO date string YYYY-MM-DD
  endDate: text('end_date'),
  note: text('note'),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
  updatedAt: timestamp('updatedAt').notNull().defaultNow(),
})

// --- Activation Fee & Referral Commissions ---

export const activationFees = pgTable('activation_fees', {
  id: serial('id').primaryKey(),
  userId: text('userId').notNull().references(() => user.id, { onDelete: 'cascade' }),
  amount: decimal('amount', { precision: 10, scale: 2 }).notNull().default('100.00'),
  txHash: text('tx_hash'),
  paymentMethod: text('payment_method'),
  network: text('network'),
  planId: integer('plan_id'),
  status: text('status').notNull().default('pending'), // 'pending' | 'confirmed' | 'rejected'
  reviewedBy: text('reviewed_by').references(() => user.id),
  reviewedAt: timestamp('reviewed_at'),
  note: text('note'),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
  updatedAt: timestamp('updatedAt').notNull().defaultNow(),
})

export const referralCommissions = pgTable('referral_commissions', {
  id: serial('id').primaryKey(),
  userId: text('userId').notNull().references(() => user.id, { onDelete: 'cascade' }), // earner
  fromUserId: text('fromUserId').notNull().references(() => user.id, { onDelete: 'cascade' }), // who paid the activation fee
  level: integer('level').notNull(), // 1=$30, 2=$10, 3=$5
  amount: decimal('amount', { precision: 10, scale: 2 }).notNull(),
  status: text('status').notNull().default('pending'), // 'pending' | 'paid'
  paidAt: timestamp('paid_at'),
  note: text('note'),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
})

// --- Wallet ---

export const walletTransactions = pgTable('wallet_transactions', {
  id: serial('id').primaryKey(),
  userId: text('userId').notNull().references(() => user.id, { onDelete: 'cascade' }),
  // type: 'deposit' | 'withdrawal' | 'auto_trade_profit' | 'referral_commission' | 'activation_fee' | 'auto_trade_principal'
  type: text('type').notNull(),
  amount: decimal('amount', { precision: 18, scale: 2 }).notNull(), // positive = credit, negative = debit
  balanceAfter: decimal('balance_after', { precision: 18, scale: 2 }).notNull().default('0'),
  refId: text('ref_id'),       // foreign key value (e.g. fundRequest id, withdrawal id)
  refTable: text('ref_table'), // which table (e.g. 'fund_requests', 'withdrawals')
  description: text('description'),
  status: text('status').notNull().default('completed'), // 'completed' | 'pending' | 'reversed'
  createdAt: timestamp('createdAt').notNull().defaultNow(),
})

export const walletBalances = pgTable('wallet_balances', {
  userId: text('userId').primaryKey().references(() => user.id, { onDelete: 'cascade' }),
  available: decimal('available', { precision: 18, scale: 2 }).notNull().default('0'),
  totalDeposited: decimal('totalDeposited', { precision: 18, scale: 2 }).notNull().default('0'),
  totalProfit: decimal('totalProfit', { precision: 18, scale: 2 }).notNull().default('0'),
  totalReferral: decimal('totalReferral', { precision: 18, scale: 2 }).notNull().default('0'),
  totalWithdrawn: decimal('totalWithdrawn', { precision: 18, scale: 2 }).notNull().default('0'),
  pendingWithdrawal: decimal('pendingWithdrawal', { precision: 18, scale: 2 }).notNull().default('0'),
  updatedAt: timestamp('updatedAt').notNull().defaultNow(),
})

export const withdrawals = pgTable('withdrawals', {
  id: serial('id').primaryKey(),
  userId: text('userId').notNull().references(() => user.id, { onDelete: 'cascade' }),
  amount: decimal('amount', { precision: 18, scale: 2 }).notNull(),
  network: text('network').notNull(), // 'TRC20' | 'BEP20' | 'ERC20'
  walletAddress: text('wallet_address').notNull(),
  status: text('status').notNull().default('pending'), // 'pending' | 'approved' | 'rejected'
  reviewedBy: text('reviewed_by').references(() => user.id),
  reviewedAt: timestamp('reviewed_at'),
  txHash: text('tx_hash').notNull(), // Transaction hash is now REQUIRED
  note: text('note'),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
  updatedAt: timestamp('updatedAt').notNull().defaultNow(),
})

// --- Trading Bots ---

export const botActivationPlans = pgTable('bot_activation_plans', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  durationMonths: integer('durationMonths').notNull(),
  priceInr: decimal('priceInr', { precision: 10, scale: 2 }).notNull(),
  description: text('description'),
  isActive: boolean('isActive').notNull().default(true),
  createdBy: text('createdBy').references(() => user.id, { onDelete: 'set null' }),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
  updatedAt: timestamp('updatedAt').notNull().defaultNow(),
})

export const activationPaymentMethods = pgTable('activation_payment_methods', {
  id: serial('id').primaryKey(),
  method: text('method').notNull().unique(),
  label: text('label').notNull(),
  upiId: text('upi_id'),
  walletAddress: text('wallet_address'),
  currency: text('currency').notNull().default('INR'),
  qrImageUrl: text('qr_image_url'),
  instructions: text('instructions'),
  isActive: boolean('is_active').notNull().default(true),
  createdBy: text('created_by').references(() => user.id, { onDelete: 'set null' }),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
  updatedAt: timestamp('updatedAt').notNull().defaultNow(),
})

// --- Registration Audit ---

export const registrationAudits = pgTable('registration_audits', {
  id: serial('id').primaryKey(),
  userId: text('userId').references(() => user.id, { onDelete: 'cascade' }),
  email: text('email').notNull(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  captchaScore: decimal('captcha_score', { precision: 3, scale: 2 }),
  captchaPassed: boolean('captcha_passed').default(false),
  registrationStatus: text('registration_status').notNull().default('pending'), // 'pending' | 'success' | 'rejected'
  rejectionReason: text('rejection_reason'),
  country: text('country'),
  tradingExperienceLevel: text('trading_experience_level'),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
})

export const tradingBots = pgTable('trading_bots', {
  id: serial('id').primaryKey(),
  userId: text('userId').notNull().references(() => user.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  // 'dca' | 'grid' | 'martingale'
  strategy: text('strategy').notNull().default('dca'),
  // 'spot' | 'futures'
  marketType: text('market_type').notNull().default('spot'),
  exchange: text('exchange').notNull(),
  exchangeAccountId: integer('exchange_account_id').references(() => exchangeAccounts.id, { onDelete: 'set null' }),
  symbol: text('symbol').notNull(),
  baseCurrency: text('base_currency').notNull(),
  quoteCurrency: text('quote_currency').notNull(),
  // 'active' | 'paused' | 'stopped' | 'error'
  status: text('status').notNull().default('stopped'),
  totalInvested: decimal('total_invested', { precision: 18, scale: 2 }).notNull().default('0'),
  totalOrders: integer('total_orders').notNull().default(0),
  avgBuyPrice: decimal('avg_buy_price', { precision: 20, scale: 8 }).notNull().default('0'),
  currentPrice: decimal('current_price', { precision: 20, scale: 8 }).notNull().default('0'),
  unrealizedPnl: decimal('unrealized_pnl', { precision: 18, scale: 2 }).notNull().default('0'),
  realizedPnl: decimal('realized_pnl', { precision: 18, scale: 2 }).notNull().default('0'),
  // DCA config: { baseOrderSize, safetyOrderSize, maxSafetyOrders, priceDeviationPct, takeProfitPct, leverage?, interval }
  config: jsonb('config').notNull().default({}),
  startedAt: timestamp('started_at'),
  stoppedAt: timestamp('stopped_at'),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
  updatedAt: timestamp('updatedAt').notNull().defaultNow(),
})

export const dcaOrders = pgTable('dca_orders', {
  id: serial('id').primaryKey(),
  botId: integer('bot_id').notNull().references(() => tradingBots.id, { onDelete: 'cascade' }),
  userId: text('userId').notNull().references(() => user.id, { onDelete: 'cascade' }),
  // 'buy' | 'sell' | 'take_profit'
  orderType: text('order_type').notNull().default('buy'),
  // 'spot' | 'futures'
  marketType: text('market_type').notNull().default('spot'),
  symbol: text('symbol').notNull(),
  qty: decimal('qty', { precision: 20, scale: 8 }).notNull(),
  price: decimal('price', { precision: 20, scale: 8 }).notNull(),
  total: decimal('total', { precision: 18, scale: 2 }).notNull(),
  triggerCondition: text('trigger_condition'),
  exchangeOrderId: text('exchange_order_id'),
  // 'pending' | 'filled' | 'cancelled' | 'failed'
  status: text('status').notNull().default('pending'),
  filledAt: timestamp('filled_at'),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
})

export const autoTradeLogs = pgTable('auto_trade_logs', {
  id: serial('id').primaryKey(),
  planId: integer('plan_id').notNull().references(() => autoTradePlans.id, { onDelete: 'cascade' }),
  userId: text('userId').notNull().references(() => user.id, { onDelete: 'cascade' }),
  tradeDate: text('trade_date').notNull(), // ISO date string YYYY-MM-DD
  dailyGross: decimal('daily_gross', { precision: 18, scale: 8 }).notNull(),
  dailyFee: decimal('daily_fee', { precision: 18, scale: 8 }).notNull(),
  dailyNet: decimal('daily_net', { precision: 18, scale: 8 }).notNull(),
  runningTotal: decimal('running_total', { precision: 18, scale: 8 }).notNull(),
  status: text('status').notNull().default('completed'),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
}, (table) => [
  uniqueIndex('auto_trade_logs_plan_trade_date_unique').on(table.planId, table.tradeDate),
])

// --- Arbitrage Exchange API Keys (admin-managed) ---

export const exchangeApiKeys = pgTable('exchange_api_keys', {
  id: serial('id').primaryKey(),
  exchange: text('exchange').notNull().unique(), // 'binance' | 'kraken' | 'okx' etc.
  label: text('label').notNull(),               // display name
  apiKey: text('api_key'),                       // optional ��� some public APIs don't need keys
  apiSecret: text('api_secret'),
  passphrase: text('passphrase'),                // KuCoin, Bitget etc.
  isEnabled: boolean('is_enabled').notNull().default(true),
  isPublicOnly: boolean('is_public_only').notNull().default(true), // true = read-only price feed
  lastTestedAt: timestamp('last_tested_at'),
  lastTestStatus: text('last_test_status'),      // 'ok' | 'error' | null
  lastTestMs: integer('last_test_ms'),           // latency in ms
  note: text('note'),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
  updatedAt: timestamp('updatedAt').notNull().defaultNow(),
})

// --- AI Arbitrage Strategy Config ---

export const arbitrageConfig = pgTable('arbitrage_config', {
  id: serial('id').primaryKey(),
  configKey: text('config_key').notNull().unique(), // 'ai_strategy' | 'scan_settings' etc.
  configValue: jsonb('config_value').notNull().default({}),
  updatedBy: text('updated_by').references(() => user.id),
  updatedAt: timestamp('updatedAt').notNull().defaultNow(),
})

// --- Referral Income Commissions (% of bot/auto-trade profits) ---
// Level 1: 0.50% of income, Level 2: 0.25%, Level 3: 0.20%

export const referralIncomeCommissions = pgTable('referral_income_commissions', {
  id:            serial('id').primaryKey(),
  userId:        text('userId').notNull(),
  fromUserId:    text('fromUserId').notNull(),
  level:         integer('level').notNull(),
  sourceType:    text('source_type').notNull(),
  incomeAmount:  decimal('income_amount', { precision: 18, scale: 8 }).notNull(),
  commissionPct: decimal('commission_pct', { precision: 6, scale: 4 }).notNull(),
  amount:        decimal('amount', { precision: 18, scale: 8 }).notNull(),
  refId:         text('ref_id'),
  status:        text('status').notNull().default('paid'),
  createdAt:     timestamp('createdAt').notNull().defaultNow(),
}, (table) => [
  uniqueIndex('referral_income_source_user_uq')
    .on(table.sourceType, table.refId, table.userId)
    .where(sql`${table.refId} IS NOT NULL`),
  index('referral_income_user_created_idx').on(table.userId, table.createdAt),
])

export const apiRateLimits = pgTable('api_rate_limits', {
  key: text('key').primaryKey(),
  windowStartedAt: timestamp('window_started_at', { withTimezone: true }).notNull(),
  requestCount: integer('request_count').notNull().default(0),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('api_rate_limits_window_started_idx').on(table.windowStartedAt),
])

// --- Trader Arbitrage Bot Trades ---
// Each row = one full arbitrage cycle: buy on exchange A → withdraw → deposit on B → sell

export const arbitrageBotTrades = pgTable('arbitrage_bot_trades', {
  id:                 serial('id').primaryKey(),
  userId:             text('user_id').notNull(),
  symbol:             text('symbol').notNull(),
  network:            text('network').notNull(),
  buyExchange:        text('buy_exchange').notNull(),
  sellExchange:       text('sell_exchange').notNull(),
  buyAccountId:       integer('buy_account_id').notNull(),
  sellAccountId:      integer('sell_account_id').notNull(),
  buyPrice:           decimal('buy_price', { precision: 18, scale: 8 }).notNull(),
  sellPrice:          decimal('sell_price', { precision: 18, scale: 8 }).notNull(),
  amount:             decimal('amount', { precision: 18, scale: 8 }).notNull(),
  amountUsd:          decimal('amount_usd', { precision: 18, scale: 2 }).notNull(),
  grossProfitUsd:     decimal('gross_profit_usd', { precision: 18, scale: 4 }),
  feeBuyUsd:          decimal('fee_buy_usd', { precision: 18, scale: 4 }),
  feeSellUsd:         decimal('fee_sell_usd', { precision: 18, scale: 4 }),
  feeNetworkUsd:      decimal('fee_network_usd', { precision: 18, scale: 4 }),
  netProfitUsd:       decimal('net_profit_usd', { precision: 18, scale: 4 }),
  netProfitPct:       decimal('net_profit_pct', { precision: 8, scale: 4 }),
  withdrawTxId:       text('withdraw_tx_id'),
  depositTxId:        text('deposit_tx_id'),
  sellOrderId:        text('sell_order_id'),
  buyOrderId:         text('buy_order_id'),
  destinationAddr:    text('destination_addr'),
  requestId:          text('request_id').notNull(),
  depositConfirmedAt: timestamp('deposit_confirmed_at'),
  minNetProfitUsd:    decimal('min_net_profit_usd', { precision: 18, scale: 4 }).notNull().default('0.5'),
  maxSlippagePct:     decimal('max_slippage_pct', { precision: 8, scale: 4 }).notNull().default('0.1'),
  riskLevel:          text('risk_level').default('Medium'),
  riskScore:          integer('risk_score').default(50),
  status:             text('status').notNull().default('pending'),
  statusDetail:       text('status_detail'),
  errorMessage:       text('error_message'),
  startedAt:          timestamp('started_at'),
  completedAt:        timestamp('completed_at'),
  createdAt:          timestamp('createdAt').notNull().defaultNow(),
  updatedAt:          timestamp('updatedAt').notNull().defaultNow(),
}, (table) => [
  uniqueIndex('arbitrage_bot_trades_user_request_uq').on(table.userId, table.requestId),
  index('arbitrage_bot_trades_user_created_idx').on(table.userId, table.createdAt.desc()),
])

// --- Exchange Transfer Logs (admin cross-exchange transfers) ---

export const exchangeTransferLogs = pgTable('exchange_transfer_logs', {
  id: serial('id').primaryKey(),
  fromExchange: text('from_exchange').notNull(),
  toExchange:   text('to_exchange').notNull(),
  symbol:       text('symbol').notNull(),          // e.g. USDT, BTC, ETH
  network:      text('network').notNull(),          // e.g. TRC20, BEP20, SOL
  amount:       decimal('amount', { precision: 18, scale: 8 }).notNull(),
  fee:          decimal('fee',    { precision: 18, scale: 8 }),
  address:      text('address'),                   // destination wallet address
  txId:         text('tx_id'),                     // exchange-returned transaction ID
  status:       text('status').notNull().default('pending'), // pending | submitted | completed | failed
  errorMessage: text('error_message'),
  initiatedBy:  text('initiated_by').references(() => user.id),
  createdAt:    timestamp('createdAt').notNull().defaultNow(),
  updatedAt:    timestamp('updatedAt').notNull().defaultNow(),
})

export const exchangeSignupLinks = pgTable('exchange_signup_links', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  signupUrl: text('signup_url'),
  isEnabled: boolean('is_enabled').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(0),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
})

export const technicalSignalHistory = pgTable('technical_signal_history', {
  id: serial('id').primaryKey(),
  userId: text('userId').notNull(),
  symbol: text('symbol').notNull(),
  timeframe: text('timeframe').notNull(),
  direction: text('direction').notNull(),
  analysisSource: text('analysisSource').notNull(),
  entry: decimal('entry', { precision: 30, scale: 12 }),
  entryZone: jsonb('entryZone').$type<{ lower: number; upper: number } | null>(),
  stopLoss: decimal('stopLoss', { precision: 30, scale: 12 }),
  targets: jsonb('targets').$type<[number, number, number] | null>(),
  reason: text('reason').notNull(),
  confluenceScore: integer('confluenceScore'),
  confluenceLabel: text('confluenceLabel'),
  generatedAt: timestamp('generatedAt').notNull(),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
}, (table) => [
  index('technical_signal_history_user_created_idx').on(table.userId, table.createdAt.desc()),
  index('technical_signal_history_user_pair_created_idx').on(table.userId, table.symbol, table.timeframe, table.createdAt.desc()),
])

export const tradingPriceAlerts = pgTable('trading_price_alerts', {
  id: serial('id').primaryKey(),
  userId: text('userId').notNull(),
  symbol: text('symbol').notNull(),
  direction: text('direction').notNull(),
  targetPrice: decimal('target_price', { precision: 20, scale: 8 }).notNull(),
  status: text('status').notNull().default('active'),
  triggeredAt: timestamp('triggered_at'),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
  updatedAt: timestamp('updatedAt').notNull().defaultNow(),
}, (table) => [
  index('trader_price_alerts_owner_status_idx').on(table.userId, table.status, table.createdAt.desc()),
])

export const tradeJournalEntries = pgTable('trade_journal_entries', {
  id: serial('id').primaryKey(),
  userId: text('userId').notNull(),
  symbol: text('symbol').notNull(),
  side: text('side').notNull(),
  quantity: decimal('quantity', { precision: 20, scale: 8 }).notNull(),
  entryPrice: decimal('entry_price', { precision: 20, scale: 8 }).notNull(),
  exitPrice: decimal('exit_price', { precision: 20, scale: 8 }),
  fees: decimal('fees', { precision: 20, scale: 8 }).notNull().default('0'),
  note: text('note').notNull().default(''),
  tradedAt: timestamp('traded_at').notNull().defaultNow(),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
}, (table) => [
  index('trade_journal_entries_owner_traded_idx').on(table.userId, table.tradedAt.desc()),
])
