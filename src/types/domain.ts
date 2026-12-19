export type ThemePreference = 'light' | 'dark' | 'system';
export type ExperienceMode = 'beginner' | 'professional';
export type DataFreshness = 'LIVE' | 'DELAYED' | 'HISTORICAL' | 'DEMO_SANDBOX' | 'UNAVAILABLE';

export interface MarketProviderStatus {
  configured: boolean;
  providerName: string;
  dataFreshness: DataFreshness;
  cacheEntries: number;
  rateLimitRemaining: number;
  lastCheckedAt: string;
  message: string;
}

export interface IndexSummary {
  symbol: string;
  name: string;
  exchange: 'NSE' | 'BSE';
  description: string;
  constituentsCount: number;
  lastPrice: number | null;
  change: number | null;
  changePercent: number | null;
  open: number | null;
  high: number | null;
  low: number | null;
  prevClose: number | null;
  dataQuality: DataFreshness;
  source: string;
  asOf: string;
  constituents: string[];
}

export interface OhlcBar {
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface StockFinancials {
  peRatio: number | null;
  pbRatio: number | null;
  eps: number | null;
  roePercent: number | null;
  rocePercent: number | null;
  debtToEquity: number | null;
  dividendYieldPercent: number | null;
  revenueHistoryCr: Array<{ fiscalYear: string; revenue: number | null; netProfit: number | null }>;
  balanceSheetSummary: {
    totalAssetsCr: number | null;
    totalLiabilitiesCr: number | null;
    shareholdersEquityCr: number | null;
    totalDebtCr: number | null;
  };
  cashFlowSummary: {
    operatingCashFlowCr: number | null;
    investingCashFlowCr: number | null;
    financingCashFlowCr: number | null;
    freeCashFlowCr: number | null;
  };
  source: string;
  asOf: string;
}

export interface IndianStockRecord {
  symbol: string;
  bseCode: string;
  companyName: string;
  exchanges: Array<'NSE' | 'BSE'>;
  sector: string;
  industry: string;
  marketCapCategory: 'Large Cap' | 'Mid Cap' | 'Small Cap';
  marketCapCr: number | null;
  overview: string;
  headquarters: string;
  isin: string;
  lastPrice: number | null;
  change: number | null;
  changePercent: number | null;
  volume: number | null;
  week52High: number | null;
  week52Low: number | null;
  dataQuality: DataFreshness;
  source: string;
  asOf: string;
  financials: StockFinancials | null;
}

export interface MarketNewsItem {
  id: string;
  title: string;
  summary: string;
  source: string;
  publishedAt: string;
  category: 'Market' | 'Company' | 'Corporate' | 'Earnings' | 'Economic' | 'Sector';
  sector?: string;
  relatedSymbols: string[];
  url: string;
}

export interface MarketEventItem {
  id: string;
  title: string;
  eventDate: string;
  category: 'RBI Policy' | 'Macro Release' | 'Earnings' | 'Corporate Action' | 'Exchange Holiday';
  impact: 'High' | 'Medium' | 'Low';
  relatedSymbol?: string;
  description: string;
  source: string;
}

export interface MarketDepthLevel {
  price: number;
  orders: number;
  qty: number;
}

export interface MarketDepthSnapshot {
  symbol: string;
  displayName: string;
  exchange: 'NSE' | 'BSE' | 'NFO';
  instrumentKind: 'EQUITY' | 'OPTION';
  ltp: number | null;
  change: number | null;
  changePercent: number | null;
  bids: MarketDepthLevel[];
  asks: MarketDepthLevel[];
  totalBidQty: number;
  totalAskQty: number;
  ohlc: {
    open: number | null;
    high: number | null;
    low: number | null;
    prevClose: number | null;
    volume: number | null;
    avgTradedPrice: number | null;
    lastTradedQty: number | null;
    lastTradedAt: string;
    lowerCircuit: number | null;
    upperCircuit: number | null;
  };
  dataQuality: DataFreshness;
  priceSource: 'DEMO DATA' | 'DELAYED' | 'LIVE' | 'UNAVAILABLE';
  asOf: string;
}

export interface SubscriptionTierConfig {
  id: number;
  tier: 'FREE' | 'PREMIUM' | 'ADVANCED';
  displayName: string;
  monthlyPriceInr: number;
  maxWatchlists: number;
  maxWatchlistItems: number;
  maxPortfolios: number;
  maxAlerts: number;
  aiQueriesPerDay: number;
  advancedAnalytics: boolean;
  isEnabled: boolean;
}

export interface UserAccountData {
  user: {
    id: number;
    uid: string;
    email: string;
    fullName: string | null;
    emailVerified: boolean;
  };
  profile: {
    displayName: string | null;
    bio: string | null;
    investorLevel: string;
    defaultExchange: string;
    avatarUrl: string | null;
    phoneNumber: string | null;
    smsOptIn: boolean;
    whatsappOptIn: boolean;
    marketNotificationsEnabled: boolean;
  };
  preferences: {
    theme: ThemePreference;
    experienceMode: ExperienceMode;
    defaultCurrency: string;
    marketDataMode: 'provider' | 'sandbox';
  };
  role: {
    role: 'user' | 'developer' | 'admin' | 'super_admin';
    status: 'active' | 'suspended';
  };
  subscription: {
    tier: 'FREE' | 'PREMIUM' | 'ADVANCED';
    status: string;
    billingProvider: string | null;
    notes: string | null;
  };
  tierConfigs: SubscriptionTierConfig[];
}

export interface WatchlistItemRecord {
  id: number;
  watchlistId: number;
  symbol: string;
  exchange: 'NSE' | 'BSE';
  companyName: string;
  personalNote: string | null;
  sortOrder: number;
}

export interface WatchlistRecord {
  id: number;
  name: string;
  description: string | null;
  sortOrder: number;
  items: WatchlistItemRecord[];
}

export interface PortfolioTransactionRecord {
  id: number;
  portfolioId: number;
  symbol: string;
  companyName: string;
  exchange: 'NSE' | 'BSE';
  side: 'BUY' | 'SELL';
  quantity: string;
  price: string;
  charges: string;
  tradeDate: string;
  notes: string | null;
}

export interface PortfolioRecord {
  id: number;
  name: string;
  description: string | null;
  isDefault: boolean;
  transactions: PortfolioTransactionRecord[];
}

export interface JournalEntryRecord {
  id: number;
  symbol: string;
  exchange: 'NSE' | 'BSE';
  direction: 'BUY' | 'SELL';
  entryPrice: string;
  exitPrice: string | null;
  quantity: string;
  entryDate: string;
  exitDate: string | null;
  strategy: string | null;
  entryReason: string | null;
  exitReason: string | null;
  stopLoss: string | null;
  targetPrice: string | null;
  realizedPnl: string | null;
  outcome: 'WIN' | 'LOSS' | 'BREAKEVEN' | 'OPEN';
  lessonsLearned: string | null;
  observations: string | null;
  mistakeTag?: string | null;
  emotionTag?: string | null;
}

export interface ResearchNoteRecord {
  id: number;
  symbol: string;
  exchange: 'NSE' | 'BSE';
  title: string;
  content: string;
  thesisType: 'BULL' | 'BEAR' | 'NEUTRAL' | 'EDUCATION';
  tags: string | null;
  isSavedReport: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PriceAlertRecord {
  id: number;
  symbol: string;
  exchange: 'NSE' | 'BSE';
  alertType: string;
  targetValue: string;
  isActive: boolean;
  status: string;
  note: string | null;
  createdAt: string;
}

export interface NotificationRecord {
  id: number;
  title: string;
  message: string;
  category: string;
  isRead: boolean;
  createdAt: string;
}

export interface NewsBookmarkRecord {
  id: number;
  articleId: string;
  title: string;
  source: string;
  publishedAt: string;
  url: string;
  category: string | null;
  summary: string | null;
}

export interface VirtualWalletSummary {
  id: number;
  startingCapital: number;
  availableBalance: number;
  investedAmount: number;
  portfolioMarketValue: number;
  totalEquityValue: number;
  unrealizedPnl: number;
  realizedPnl: number;
  totalPnl: number;
  totalReturnPct: number;
  optionsMarginUsed?: number;
  optionsNetValue?: number;
  futuresMarginUsed?: number;
  futuresUnrealizedPnl?: number;
  currency: string;
  priceSource: 'DEMO DATA' | 'LIVE' | 'DELAYED';
}

export interface VirtualWalletTopupRecord {
  id: number;
  amount: number;
  balanceAfter: number;
  note: string | null;
  createdAt: string;
}

export interface OptionContractSideQuote {
  contractSymbol: string;
  ltp: number;
  changePct: number;
  iv: number;
  delta: number;
  theta: number;
  oi: number;
  volume: number;
  marginPerLot: number;
}

export interface OptionChainRow {
  strikePrice: number;
  isAtm: boolean;
  ce: OptionContractSideQuote;
  pe: OptionContractSideQuote;
}

export interface OptionUnderlyingMeta {
  symbol: string;
  name: string;
  spotPrice: number;
  lotSize: number;
  strikeStep: number;
  atmStrike: number;
  kind: 'INDEX' | 'STOCK';
}

export interface OptionChainResponse {
  underlying: OptionUnderlyingMeta;
  availableUnderlyings: OptionUnderlyingMeta[];
  expiries: Array<{ code: string; label: string; dte: number }>;
  activeExpiry: string;
  rows: OptionChainRow[];
  priceSource: 'DEMO DATA' | 'DELAYED' | 'LIVE';
  asOf: string;
}

export interface PaperOptionHoldingRecord {
  id: number;
  contractSymbol: string;
  underlying: string;
  expiry: string;
  strikePrice: number;
  optionType: 'CE' | 'PE';
  lotSize: number;
  quantity: number; // +LONG, -SHORT
  lots: number;
  positionSide: 'LONG' | 'SHORT';
  avgPrice: number;
  currentPrice: number;
  marginBlocked: number;
  currentValue: number;
  unrealizedPnl: number;
  unrealizedPnlPct: number;
  realizedPnl: number;
  priceSource: 'DEMO DATA' | 'DELAYED' | 'LIVE';
}

export interface PaperOptionOrderRecord {
  id: number;
  contractSymbol: string;
  underlying: string;
  expiry: string;
  strikePrice: number;
  optionType: 'CE' | 'PE';
  lotSize: number;
  side: 'BUY' | 'SELL';
  lots: number;
  quantity: number;
  executionPrice: number;
  premiumValue: number;
  marginImpact: number;
  realizedPnl: number | null;
  status: 'EXECUTED' | 'REJECTED';
  priceSource: string;
  rejectionReason: string | null;
  notes: string | null;
  executedAt: string;
}

export interface FuturesContractQuote {
  contractSymbol: string;
  underlying: string;
  underlyingName: string;
  kind: 'INDEX' | 'STOCK';
  expiry: string;
  expiryLabel: string;
  dte: number;
  spotPrice: number;
  futuresPrice: number;
  basis: number;
  basisPct: number;
  lotSize: number;
  changePct: number;
  oi: number;
  volume: number;
  marginPerLot: number;
  marginPct: number;
  priceSource: 'DEMO DATA' | 'DELAYED' | 'LIVE';
}

export interface FuturesChainResponse {
  contracts: FuturesContractQuote[];
  availableUnderlyings: OptionUnderlyingMeta[];
  expiries: Array<{ code: string; label: string; dte: number }>;
  priceSource: 'DEMO DATA' | 'DELAYED' | 'LIVE';
  asOf: string;
}

export interface PaperFuturesHoldingRecord {
  id: number;
  contractSymbol: string;
  underlying: string;
  expiry: string;
  lotSize: number;
  quantity: number;
  lots: number;
  positionSide: 'LONG' | 'SHORT';
  avgPrice: number;
  currentPrice: number;
  marginBlocked: number;
  unrealizedPnl: number;
  unrealizedPnlPct: number;
  realizedPnl: number;
  priceSource: 'DEMO DATA' | 'DELAYED' | 'LIVE';
}

export interface PaperFuturesOrderRecord {
  id: number;
  contractSymbol: string;
  underlying: string;
  expiry: string;
  lotSize: number;
  side: 'BUY' | 'SELL';
  lots: number;
  quantity: number;
  executionPrice: number;
  contractValue: number;
  marginImpact: number;
  realizedPnl: number | null;
  status: 'EXECUTED' | 'REJECTED';
  priceSource: string;
  rejectionReason: string | null;
  notes: string | null;
  executedAt: string;
}

export interface StrategyLegDraft {
  id: string;
  side: 'BUY' | 'SELL';
  optionType: 'CE' | 'PE';
  strikePrice: number;
  lots: number;
}

export interface PaperHoldingRecord {
  id: number;
  symbol: string;
  companyName: string;
  exchange: 'NSE' | 'BSE';
  quantity: number;
  avgBuyPrice: number;
  totalInvested: number;
  realizedPnl: number;
  currentPrice: number;
  currentValue: number;
  unrealizedPnl: number;
  unrealizedPnlPct: number;
  dayChangePct: number | null;
  priceSource: 'DEMO DATA' | 'LIVE' | 'DELAYED';
  allocationPct: number;
}

export interface PaperOrderRecord {
  id: number;
  symbol: string;
  companyName: string;
  exchange: 'NSE' | 'BSE';
  side: 'BUY' | 'SELL';
  orderType: string;
  productType?: 'CNC' | 'MIS';
  limitPrice?: number | null;
  triggerPrice?: number | null;
  targetPrice?: number | null;
  charges?: number;
  quantity: number;
  executionPrice: number;
  orderValue: number;
  realizedPnl: number | null;
  status: 'EXECUTED' | 'PENDING' | 'CANCELLED' | 'REJECTED';
  priceSource: string;
  rejectionReason: string | null;
  notes: string | null;
  executedAt: string;
}

export interface AcademyProgressRecord {
  id: number;
  lessonSlug: string;
  moduleCategory: string;
  completed: boolean;
  quizScore: number;
  quizTotal: number;
  bestScorePct: number;
  completedAt: string | null;
}

export interface LeaderboardEntry {
  rank: number;
  userId: number;
  displayName: string;
  totalEquityValue: number;
  investedAmount: number;
  availableBalance: number;
  realizedPnl: number;
  unrealizedPnl: number;
  totalPnl: number;
  returnPct: number;
  tradesCount: number;
  isCurrentUser: boolean;
}

export interface CompetitionStandingEntry {
  rank: number;
  userId: number;
  displayName: string;
  joinedAt: string;
  baselinePortfolioValue: number;
  currentPortfolioValue: number;
  returnPct: number;
  tradesCount: number;
  isCurrentUser: boolean;
}

export interface CompetitionRecord {
  id: number;
  slug: string;
  title: string;
  cadence: 'WEEKLY' | 'MONTHLY';
  description: string;
  startingCapital: number;
  status: 'ACTIVE' | 'UPCOMING' | 'COMPLETED';
  startDate: string;
  endDate: string;
  rules: string;
  participantCount: number;
  joined: boolean;
  myStanding: CompetitionStandingEntry | null;
  standings: CompetitionStandingEntry[];
}

export interface PlatformSettingsRecord {
  id: number;
  settingKey: string;
  platformName: string;
  marketDataMode: 'SIMULATED' | 'HYBRID_LIVE';
  optionalDataProvider: string;
  defaultVirtualCapital: number;
  defaultSimulatedMarketData: boolean;
  paperTradingEnabled: boolean;
  allowNewRegistrations: boolean;
  competitionsEnabled: boolean;
  maintenanceNotice: string | null;
  providerApiKeyConfigured: boolean;
  ownerAdminEmail: string;
  developerEmail: string;
  dedicatedAdminEmail: string;
  updatedBy: string | null;
  updatedAt: string;
}

export type AppSection =
  | 'dashboard'
  | 'explorer'
  | 'indices'
  | 'paper-trading'
  | 'watchlists'
  | 'portfolio'
  | 'trading-history'
  | 'research'
  | 'journal'
  | 'academy'
  | 'leaderboard'
  | 'challenges'
  | 'news'
  | 'alerts'
  | 'risk-calculator'
  | 'compare'
  | 'flashcards'
  | 'discipline-report'
  | 'assistant'
  | 'settings'
  | 'admin'
  | 'about';
