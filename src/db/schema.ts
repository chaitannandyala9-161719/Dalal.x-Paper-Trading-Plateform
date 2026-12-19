import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(),
    email: text('email').notNull(),
    fullName: text('full_name'),
    emailVerified: boolean('email_verified').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('users_uid_idx').on(table.uid), index('users_email_idx').on(table.email)],
);

export const profiles = pgTable(
  'profiles',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull()
      .unique(),
    displayName: text('display_name'),
    bio: text('bio'),
    investorLevel: text('investor_level').notNull().default('beginner'),
    defaultExchange: text('default_exchange').notNull().default('NSE'),
    avatarUrl: text('avatar_url'),
    phoneNumber: text('phone_number'),
    smsOptIn: boolean('sms_opt_in').notNull().default(false),
    whatsappOptIn: boolean('whatsapp_opt_in').notNull().default(false),
    marketNotificationsEnabled: boolean('market_notifications_enabled').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('profiles_user_id_idx').on(table.userId)],
);

export const userPreferences = pgTable(
  'user_preferences',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull()
      .unique(),
    theme: text('theme').notNull().default('system'),
    experienceMode: text('experience_mode').notNull().default('beginner'),
    defaultCurrency: text('default_currency').notNull().default('INR'),
    marketDataMode: text('market_data_mode').notNull().default('sandbox'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('user_preferences_user_id_idx').on(table.userId)],
);

export const userRoles = pgTable(
  'user_roles',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull()
      .unique(),
    role: text('role').notNull().default('user'), // 'user' | 'developer' | 'admin' | 'super_admin'
    status: text('status').notNull().default('active'), // 'active' | 'suspended'
    assignedBy: text('assigned_by'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('user_roles_user_id_idx').on(table.userId)],
);

export const subscriptions = pgTable(
  'subscriptions',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull()
      .unique(),
    tier: text('tier').notNull().default('FREE'), // 'FREE' | 'PREMIUM' | 'ADVANCED'
    status: text('status').notNull().default('active'), // 'active' | 'pending_gateway' | 'inactive'
    billingProvider: text('billing_provider'),
    notes: text('notes'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('subscriptions_user_id_idx').on(table.userId)],
);

export const subscriptionConfigs = pgTable('subscription_configs', {
  id: serial('id').primaryKey(),
  tier: text('tier').notNull().unique(), // 'FREE' | 'PREMIUM' | 'ADVANCED'
  displayName: text('display_name').notNull(),
  monthlyPriceInr: integer('monthly_price_inr').notNull().default(0),
  maxWatchlists: integer('max_watchlists').notNull().default(2),
  maxWatchlistItems: integer('max_watchlist_items').notNull().default(15),
  maxPortfolios: integer('max_portfolios').notNull().default(1),
  maxAlerts: integer('max_alerts').notNull().default(5),
  aiQueriesPerDay: integer('ai_queries_per_day').notNull().default(10),
  advancedAnalytics: boolean('advanced_analytics').notNull().default(false),
  isEnabled: boolean('is_enabled').notNull().default(true),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const watchlists = pgTable(
  'watchlists',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    description: text('description'),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('watchlists_user_id_idx').on(table.userId)],
);

export const watchlistItems = pgTable(
  'watchlist_items',
  {
    id: serial('id').primaryKey(),
    watchlistId: integer('watchlist_id')
      .references(() => watchlists.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    symbol: text('symbol').notNull(),
    exchange: text('exchange').notNull().default('NSE'),
    companyName: text('company_name').notNull(),
    personalNote: text('personal_note'),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('watchlist_items_watchlist_id_idx').on(table.watchlistId),
    index('watchlist_items_user_id_idx').on(table.userId),
  ],
);

export const portfolios = pgTable(
  'portfolios',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    description: text('description'),
    isDefault: boolean('is_default').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('portfolios_user_id_idx').on(table.userId)],
);

export const portfolioTransactions = pgTable(
  'portfolio_transactions',
  {
    id: serial('id').primaryKey(),
    portfolioId: integer('portfolio_id')
      .references(() => portfolios.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    symbol: text('symbol').notNull(),
    companyName: text('company_name').notNull(),
    exchange: text('exchange').notNull().default('NSE'),
    side: text('side').notNull(), // 'BUY' | 'SELL'
    quantity: numeric('quantity', { precision: 18, scale: 4 }).notNull(),
    price: numeric('price', { precision: 18, scale: 4 }).notNull(),
    charges: numeric('charges', { precision: 18, scale: 4 }).notNull().default('0'),
    tradeDate: text('trade_date').notNull(), // YYYY-MM-DD
    notes: text('notes'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('portfolio_tx_portfolio_id_idx').on(table.portfolioId),
    index('portfolio_tx_user_id_idx').on(table.userId),
    index('portfolio_tx_symbol_idx').on(table.symbol),
  ],
);

export const tradingJournal = pgTable(
  'trading_journal',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    symbol: text('symbol').notNull(),
    exchange: text('exchange').notNull().default('NSE'),
    direction: text('direction').notNull(), // 'BUY' | 'SELL'
    entryPrice: numeric('entry_price', { precision: 18, scale: 4 }).notNull(),
    exitPrice: numeric('exit_price', { precision: 18, scale: 4 }),
    quantity: numeric('quantity', { precision: 18, scale: 4 }).notNull(),
    entryDate: text('entry_date').notNull(),
    exitDate: text('exit_date'),
    strategy: text('strategy'),
    entryReason: text('entry_reason'),
    exitReason: text('exit_reason'),
    stopLoss: numeric('stop_loss', { precision: 18, scale: 4 }),
    targetPrice: numeric('target_price', { precision: 18, scale: 4 }),
    realizedPnl: numeric('realized_pnl', { precision: 18, scale: 4 }),
    outcome: text('outcome').notNull().default('OPEN'), // 'WIN' | 'LOSS' | 'BREAKEVEN' | 'OPEN'
    lessonsLearned: text('lessons_learned'),
    observations: text('observations'),
    mistakeTag: text('mistake_tag'),
    emotionTag: text('emotion_tag'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('trading_journal_user_id_idx').on(table.userId),
    index('trading_journal_entry_date_idx').on(table.entryDate),
  ],
);

export const researchNotes = pgTable(
  'research_notes',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    symbol: text('symbol').notNull(),
    exchange: text('exchange').notNull().default('NSE'),
    title: text('title').notNull(),
    content: text('content').notNull(),
    thesisType: text('thesis_type').notNull().default('NEUTRAL'), // 'BULL' | 'BEAR' | 'NEUTRAL' | 'EDUCATION'
    tags: text('tags'),
    isSavedReport: boolean('is_saved_report').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('research_notes_user_id_idx').on(table.userId),
    index('research_notes_symbol_idx').on(table.symbol),
  ],
);

export const savedCompanies = pgTable(
  'saved_companies',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    symbol: text('symbol').notNull(),
    exchange: text('exchange').notNull().default('NSE'),
    companyName: text('company_name').notNull(),
    sector: text('sector'),
    notes: text('notes'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('saved_companies_user_id_idx').on(table.userId)],
);

export const priceAlerts = pgTable(
  'price_alerts',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    symbol: text('symbol').notNull(),
    exchange: text('exchange').notNull().default('NSE'),
    alertType: text('alert_type').notNull(), // 'PRICE_ABOVE' | 'PRICE_BELOW' | 'PCT_CHANGE_UP' | 'PCT_CHANGE_DOWN' | 'EVENT_REMINDER'
    targetValue: numeric('target_value', { precision: 18, scale: 4 }).notNull(),
    isActive: boolean('is_active').notNull().default(true),
    status: text('status').notNull().default('PROVIDER_UNCONFIGURED'), // 'MONITORING' | 'PROVIDER_UNCONFIGURED' | 'TRIGGERED' | 'PAUSED'
    note: text('note'),
    lastCheckedAt: timestamp('last_checked_at'),
    triggeredAt: timestamp('triggered_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('price_alerts_user_id_idx').on(table.userId)],
);

export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    message: text('message').notNull(),
    category: text('category').notNull().default('SYSTEM'), // 'ALERT' | 'PORTFOLIO' | 'EVENT' | 'SYSTEM'
    isRead: boolean('is_read').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('notifications_user_id_idx').on(table.userId)],
);

export const newsBookmarks = pgTable(
  'news_bookmarks',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    articleId: text('article_id').notNull(),
    title: text('title').notNull(),
    source: text('source').notNull(),
    publishedAt: text('published_at').notNull(),
    url: text('url').notNull(),
    category: text('category'),
    summary: text('summary'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('news_bookmarks_user_id_idx').on(table.userId)],
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: serial('id').primaryKey(),
    actorUserId: integer('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    actorEmail: text('actor_email'),
    action: text('action').notNull(),
    targetType: text('target_type').notNull(),
    targetId: text('target_id'),
    details: text('details'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('audit_logs_created_at_idx').on(table.createdAt)],
);

// ============================================================================
// PAPER TRADING, VIRTUAL WALLET, TRADING ACADEMY & COMPETITIONS
// ============================================================================

export const virtualWallets = pgTable(
  'virtual_wallets',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull()
      .unique(),
    startingCapital: numeric('starting_capital', { precision: 18, scale: 2 })
      .notNull()
      .default('1000000.00'),
    availableBalance: numeric('available_balance', { precision: 18, scale: 2 })
      .notNull()
      .default('1000000.00'),
    totalRealizedPnl: numeric('total_realized_pnl', { precision: 18, scale: 2 })
      .notNull()
      .default('0.00'),
    currency: text('currency').notNull().default('INR'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('virtual_wallets_user_id_idx').on(table.userId)],
);

export const paperHoldings = pgTable(
  'paper_holdings',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    symbol: text('symbol').notNull(),
    companyName: text('company_name').notNull(),
    exchange: text('exchange').notNull().default('NSE'),
    quantity: numeric('quantity', { precision: 18, scale: 4 }).notNull(),
    avgBuyPrice: numeric('avg_buy_price', { precision: 18, scale: 4 }).notNull(),
    totalInvested: numeric('total_invested', { precision: 18, scale: 2 }).notNull(),
    realizedPnl: numeric('realized_pnl', { precision: 18, scale: 2 }).notNull().default('0.00'),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('paper_holdings_user_symbol_ex_idx').on(table.userId, table.symbol, table.exchange),
    index('paper_holdings_user_id_idx').on(table.userId),
  ],
);

export const paperOrders = pgTable(
  'paper_orders',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    symbol: text('symbol').notNull(),
    companyName: text('company_name').notNull(),
    exchange: text('exchange').notNull().default('NSE'),
    side: text('side').notNull(), // 'BUY' | 'SELL'
    orderType: text('order_type').notNull().default('MARKET'), // 'MARKET' | 'LIMIT' | 'SL' | 'SL-M'
    productType: text('product_type').notNull().default('CNC'), // 'CNC' | 'MIS'
    limitPrice: numeric('limit_price', { precision: 18, scale: 4 }),
    triggerPrice: numeric('trigger_price', { precision: 18, scale: 4 }),
    targetPrice: numeric('target_price', { precision: 18, scale: 4 }),
    charges: numeric('charges', { precision: 18, scale: 2 }).notNull().default('0.00'),
    quantity: numeric('quantity', { precision: 18, scale: 4 }).notNull(),
    executionPrice: numeric('execution_price', { precision: 18, scale: 4 }).notNull(),
    orderValue: numeric('order_value', { precision: 18, scale: 2 }).notNull(),
    realizedPnl: numeric('realized_pnl', { precision: 18, scale: 2 }),
    status: text('status').notNull().default('EXECUTED'), // 'EXECUTED' | 'PENDING' | 'CANCELLED' | 'REJECTED'
    priceSource: text('price_source').notNull().default('DEMO DATA'),
    rejectionReason: text('rejection_reason'),
    notes: text('notes'),
    executedAt: timestamp('executed_at').defaultNow().notNull(),
  },
  (table) => [
    index('paper_orders_user_id_idx').on(table.userId),
    index('paper_orders_symbol_idx').on(table.symbol),
    index('paper_orders_executed_at_idx').on(table.executedAt),
  ],
);

export const paperTrades = pgTable(
  'paper_trades',
  {
    id: serial('id').primaryKey(),
    orderId: integer('order_id')
      .references(() => paperOrders.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    symbol: text('symbol').notNull(),
    companyName: text('company_name').notNull(),
    exchange: text('exchange').notNull().default('NSE'),
    side: text('side').notNull(), // 'BUY' | 'SELL'
    quantity: numeric('quantity', { precision: 18, scale: 4 }).notNull(),
    price: numeric('price', { precision: 18, scale: 4 }).notNull(),
    tradeValue: numeric('trade_value', { precision: 18, scale: 2 }).notNull(),
    realizedPnl: numeric('realized_pnl', { precision: 18, scale: 2 }),
    priceSource: text('price_source').notNull().default('DEMO DATA'),
    executedAt: timestamp('executed_at').defaultNow().notNull(),
  },
  (table) => [
    index('paper_trades_user_id_idx').on(table.userId),
    index('paper_trades_order_id_idx').on(table.orderId),
  ],
);

export const virtualWalletTopups = pgTable(
  'virtual_wallet_topups',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    amount: numeric('amount', { precision: 18, scale: 2 }).notNull(),
    balanceAfter: numeric('balance_after', { precision: 18, scale: 2 }).notNull(),
    note: text('note'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('virtual_wallet_topups_user_id_idx').on(table.userId)],
);

export const paperOptionHoldings = pgTable(
  'paper_option_holdings',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    contractSymbol: text('contract_symbol').notNull(),
    underlying: text('underlying').notNull(),
    expiry: text('expiry').notNull(),
    strikePrice: numeric('strike_price', { precision: 18, scale: 2 }).notNull(),
    optionType: text('option_type').notNull(), // 'CE' | 'PE'
    lotSize: integer('lot_size').notNull(),
    quantity: integer('quantity').notNull(), // Signed: +LONG, -SHORT
    avgPrice: numeric('avg_price', { precision: 18, scale: 2 }).notNull(),
    marginBlocked: numeric('margin_blocked', { precision: 18, scale: 2 })
      .notNull()
      .default('0.00'),
    realizedPnl: numeric('realized_pnl', { precision: 18, scale: 2 }).notNull().default('0.00'),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('paper_option_holdings_user_contract_idx').on(table.userId, table.contractSymbol),
    index('paper_option_holdings_user_id_idx').on(table.userId),
  ],
);

export const paperOptionOrders = pgTable(
  'paper_option_orders',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    contractSymbol: text('contract_symbol').notNull(),
    underlying: text('underlying').notNull(),
    expiry: text('expiry').notNull(),
    strikePrice: numeric('strike_price', { precision: 18, scale: 2 }).notNull(),
    optionType: text('option_type').notNull(), // 'CE' | 'PE'
    lotSize: integer('lot_size').notNull(),
    side: text('side').notNull(), // 'BUY' | 'SELL'
    lots: integer('lots').notNull(),
    quantity: integer('quantity').notNull(),
    executionPrice: numeric('execution_price', { precision: 18, scale: 2 }).notNull(),
    premiumValue: numeric('premium_value', { precision: 18, scale: 2 }).notNull(),
    marginImpact: numeric('margin_impact', { precision: 18, scale: 2 })
      .notNull()
      .default('0.00'),
    realizedPnl: numeric('realized_pnl', { precision: 18, scale: 2 }),
    status: text('status').notNull().default('EXECUTED'), // 'EXECUTED' | 'REJECTED'
    priceSource: text('price_source').notNull().default('DEMO DATA'),
    rejectionReason: text('rejection_reason'),
    notes: text('notes'),
    executedAt: timestamp('executed_at').defaultNow().notNull(),
  },
  (table) => [
    index('paper_option_orders_user_id_idx').on(table.userId),
    index('paper_option_orders_executed_at_idx').on(table.executedAt),
  ],
);

export const paperFuturesHoldings = pgTable(
  'paper_futures_holdings',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    contractSymbol: text('contract_symbol').notNull(),
    underlying: text('underlying').notNull(),
    expiry: text('expiry').notNull(),
    lotSize: integer('lot_size').notNull(),
    quantity: integer('quantity').notNull(), // Signed: +LONG, -SHORT
    avgPrice: numeric('avg_price', { precision: 18, scale: 2 }).notNull(),
    marginBlocked: numeric('margin_blocked', { precision: 18, scale: 2 })
      .notNull()
      .default('0.00'),
    realizedPnl: numeric('realized_pnl', { precision: 18, scale: 2 }).notNull().default('0.00'),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('paper_futures_holdings_user_contract_idx').on(table.userId, table.contractSymbol),
    index('paper_futures_holdings_user_id_idx').on(table.userId),
  ],
);

export const paperFuturesOrders = pgTable(
  'paper_futures_orders',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    contractSymbol: text('contract_symbol').notNull(),
    underlying: text('underlying').notNull(),
    expiry: text('expiry').notNull(),
    lotSize: integer('lot_size').notNull(),
    side: text('side').notNull(), // 'BUY' | 'SELL'
    lots: integer('lots').notNull(),
    quantity: integer('quantity').notNull(),
    executionPrice: numeric('execution_price', { precision: 18, scale: 2 }).notNull(),
    contractValue: numeric('contract_value', { precision: 18, scale: 2 }).notNull(),
    marginImpact: numeric('margin_impact', { precision: 18, scale: 2 })
      .notNull()
      .default('0.00'),
    realizedPnl: numeric('realized_pnl', { precision: 18, scale: 2 }),
    status: text('status').notNull().default('EXECUTED'), // 'EXECUTED' | 'REJECTED'
    priceSource: text('price_source').notNull().default('DEMO DATA'),
    rejectionReason: text('rejection_reason'),
    notes: text('notes'),
    executedAt: timestamp('executed_at').defaultNow().notNull(),
  },
  (table) => [
    index('paper_futures_orders_user_id_idx').on(table.userId),
    index('paper_futures_orders_executed_at_idx').on(table.executedAt),
  ],
);

export const academyProgress = pgTable(
  'academy_progress',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    lessonSlug: text('lesson_slug').notNull(),
    moduleCategory: text('module_category').notNull(),
    completed: boolean('completed').notNull().default(false),
    quizScore: integer('quiz_score').notNull().default(0),
    quizTotal: integer('quiz_total').notNull().default(0),
    bestScorePct: integer('best_score_pct').notNull().default(0),
    completedAt: timestamp('completed_at'),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('academy_progress_user_lesson_idx').on(table.userId, table.lessonSlug),
    index('academy_progress_user_id_idx').on(table.userId),
  ],
);

export const competitions = pgTable(
  'competitions',
  {
    id: serial('id').primaryKey(),
    slug: text('slug').notNull().unique(),
    title: text('title').notNull(),
    cadence: text('cadence').notNull(), // 'WEEKLY' | 'MONTHLY'
    description: text('description').notNull(),
    startingCapital: numeric('starting_capital', { precision: 18, scale: 2 })
      .notNull()
      .default('1000000.00'),
    status: text('status').notNull().default('ACTIVE'), // 'ACTIVE' | 'UPCOMING' | 'COMPLETED'
    startDate: text('start_date').notNull(),
    endDate: text('end_date').notNull(),
    rules: text('rules').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('competitions_status_idx').on(table.status)],
);

export const competitionParticipants = pgTable(
  'competition_participants',
  {
    id: serial('id').primaryKey(),
    competitionId: integer('competition_id')
      .references(() => competitions.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    displayName: text('display_name').notNull(),
    joinedAt: timestamp('joined_at').defaultNow().notNull(),
    baselinePortfolioValue: numeric('baseline_portfolio_value', { precision: 18, scale: 2 })
      .notNull()
      .default('1000000.00'),
    lastPortfolioValue: numeric('last_portfolio_value', { precision: 18, scale: 2 })
      .notNull()
      .default('1000000.00'),
    returnPct: numeric('return_pct', { precision: 10, scale: 4 }).notNull().default('0.0000'),
    tradesCount: integer('trades_count').notNull().default(0),
    rankSnapshot: integer('rank_snapshot'),
    status: text('status').notNull().default('ACTIVE'),
  },
  (table) => [
    uniqueIndex('comp_participants_comp_user_idx').on(table.competitionId, table.userId),
    index('comp_participants_comp_id_idx').on(table.competitionId),
    index('comp_participants_user_id_idx').on(table.userId),
  ],
);

export const platformSettings = pgTable('platform_settings', {
  id: serial('id').primaryKey(),
  settingKey: text('setting_key').notNull().unique(), // 'global'
  platformName: text('platform_name').notNull().default('DALALX'),
  marketDataMode: text('market_data_mode').notNull().default('SIMULATED'), // 'SIMULATED' | 'HYBRID_LIVE'
  optionalDataProvider: text('optional_data_provider').default(''),
  defaultVirtualCapital: numeric('default_virtual_capital', { precision: 18, scale: 2 })
    .notNull()
    .default('1000000.00'),
  defaultSimulatedMarketData: boolean('default_simulated_market_data').notNull().default(true),
  paperTradingEnabled: boolean('paper_trading_enabled').notNull().default(true),
  allowNewRegistrations: boolean('allow_new_registrations').notNull().default(true),
  competitionsEnabled: boolean('competitions_enabled').notNull().default(true),
  maintenanceNotice: text('maintenance_notice'),
  ownerAdminEmail: text('owner_admin_email').notNull().default(''),
  developerEmail: text('developer_email').notNull().default('pasumarthihimabindu97@gmail.com'),
  updatedBy: text('updated_by'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Relations
export const usersRelations = relations(users, ({ one, many }) => ({
  profile: one(profiles, { fields: [users.id], references: [profiles.userId] }),
  preferences: one(userPreferences, { fields: [users.id], references: [userPreferences.userId] }),
  role: one(userRoles, { fields: [users.id], references: [userRoles.userId] }),
  subscription: one(subscriptions, { fields: [users.id], references: [subscriptions.userId] }),
  virtualWallet: one(virtualWallets, { fields: [users.id], references: [virtualWallets.userId] }),
  watchlists: many(watchlists),
  portfolios: many(portfolios),
  paperHoldings: many(paperHoldings),
  paperOrders: many(paperOrders),
  paperTrades: many(paperTrades),
  academyProgress: many(academyProgress),
  competitionEntries: many(competitionParticipants),
  journalEntries: many(tradingJournal),
  researchNotes: many(researchNotes),
  savedCompanies: many(savedCompanies),
  priceAlerts: many(priceAlerts),
  notifications: many(notifications),
  newsBookmarks: many(newsBookmarks),
}));

export const watchlistsRelations = relations(watchlists, ({ one, many }) => ({
  user: one(users, { fields: [watchlists.userId], references: [users.id] }),
  items: many(watchlistItems),
}));

export const watchlistItemsRelations = relations(watchlistItems, ({ one }) => ({
  watchlist: one(watchlists, { fields: [watchlistItems.watchlistId], references: [watchlists.id] }),
}));

export const portfoliosRelations = relations(portfolios, ({ one, many }) => ({
  user: one(users, { fields: [portfolios.userId], references: [users.id] }),
  transactions: many(portfolioTransactions),
}));

export const portfolioTransactionsRelations = relations(portfolioTransactions, ({ one }) => ({
  portfolio: one(portfolios, {
    fields: [portfolioTransactions.portfolioId],
    references: [portfolios.id],
  }),
}));

export const paperOrdersRelations = relations(paperOrders, ({ one, many }) => ({
  user: one(users, { fields: [paperOrders.userId], references: [users.id] }),
  trades: many(paperTrades),
}));

export const paperTradesRelations = relations(paperTrades, ({ one }) => ({
  order: one(paperOrders, { fields: [paperTrades.orderId], references: [paperOrders.id] }),
}));

export const competitionsRelations = relations(competitions, ({ many }) => ({
  participants: many(competitionParticipants),
}));

export const competitionParticipantsRelations = relations(competitionParticipants, ({ one }) => ({
  competition: one(competitions, {
    fields: [competitionParticipants.competitionId],
    references: [competitions.id],
  }),
  user: one(users, {
    fields: [competitionParticipants.userId],
    references: [users.id],
  }),
}));
