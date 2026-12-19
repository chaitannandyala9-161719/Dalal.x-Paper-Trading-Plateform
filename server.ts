import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import {
  requireAuth,
  optionalAuth,
  requireAdmin,
  requireConsoleAccess,
  type AuthRequest,
} from './src/middleware/auth.ts';
import { getGeminiClient } from './src/lib/gemini.ts';
import { marketDataService } from './src/services/marketDataProvider.ts';
import {
  dispatchMobileNotification,
  getMobileMessagingStatus,
} from './src/services/messagingService.ts';
import {
  addVirtualPracticeFunds,
  addWatchlistItem,
  adminResetUserVirtualWallet,
  adminUpdateSubscriptionConfig,
  adminUpdateUserRoleAndStatus,
  cancelPaperOrder,
  checkDatabaseHealth,
  createAlert,
  createJournalEntry,
  createPortfolio,
  createPortfolioTransaction,
  createResearchNote,
  createWatchlist,
  deleteAlert,
  deleteJournalEntry,
  deletePortfolioTransaction,
  deleteResearchNote,
  deleteWatchlist,
  deleteWatchlistItem,
  executePaperFuturesOrder,
  executePaperOptionOrder,
  executePaperOptionStrategyBasket,
  executePaperOrder,
  getAdminDashboardData,
  getGlobalLeaderboard,
  getPaperPortfolioSummary,
  getPlatformSettings,
  getSubscriptionConfigs,
  evaluatePendingOrdersForUser,
  joinCompetition,
  listAcademyProgress,
  listAlerts,
  listCompetitionsWithStandings,
  listJournalEntries,
  listNewsBookmarks,
  listNotifications,
  listPaperFuturesOrders,
  listPaperOptionOrders,
  listPaperOrders,
  listPortfoliosWithTransactions,
  listResearchNotes,
  listSavedCompanies,
  listWatchlistsWithItems,
  markAllNotificationsRead,
  markNotificationRead,
  modifyPaperOrder,
  resetOwnVirtualWallet,
  saveAcademyLessonResult,
  setOwnerAdminEmail,
  simulateExecutePendingOrder,
  toggleNewsBookmark,
  toggleSavedCompany,
  updateAlert,
  updateJournalEntry,
  updatePlatformSettings,
  updatePortfolioTransaction,
  updatePreferencesAndProfile,
  updateResearchNote,
  updateWatchlist,
  updateWatchlistItem,
} from './src/db/repository.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));

// Simple sliding-window API rate limiter
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function rateLimit(maxPerMinute: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.ip || 'unknown'}:${req.path.startsWith('/api/ai') ? 'ai' : 'api'}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || now > bucket.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + 60_000 });
      next();
      return;
    }
    if (bucket.count >= maxPerMinute) {
      res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
      return;
    }
    bucket.count += 1;
    next();
  };
}

app.use('/api', rateLimit(180));

function parsePositiveInt(raw: string | undefined): number | null {
  if (!raw) return null;
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

// ============================================================================
// PUBLIC MARKET DATA ROUTES (Labeled strictly by provider / sandbox state)
// ============================================================================

app.get('/api/platform/config', async (_req, res) => {
  try {
    const settings = await getPlatformSettings();
    const providerStatus = marketDataService.getProviderStatus(settings.defaultSimulatedMarketData);
    res.json({
      platformName: settings.platformName,
      marketDataMode: settings.marketDataMode,
      optionalDataProvider: settings.optionalDataProvider,
      defaultVirtualCapital: settings.defaultVirtualCapital,
      defaultSimulatedMarketData: settings.defaultSimulatedMarketData,
      paperTradingEnabled: settings.paperTradingEnabled,
      allowNewRegistrations: settings.allowNewRegistrations,
      competitionsEnabled: settings.competitionsEnabled,
      maintenanceNotice: settings.maintenanceNotice,
      providerApiKeyConfigured: providerStatus.configured,
    });
  } catch (error) {
    console.error('GET /api/platform/config error:', error);
    res.status(500).json({ error: 'Failed to load platform configuration.' });
  }
});

app.get('/api/market/overview', (req, res) => {
  const sandbox = req.query['sandbox'] === 'true';
  const providerStatus = marketDataService.getProviderStatus(sandbox);
  const useDemo = providerStatus.configured || sandbox;
  const session = marketDataService.getMarketSessionInfo();
  const indices = marketDataService.getIndices(useDemo);
  const stocks = marketDataService.searchStocks({}, useDemo);

  const gainers = useDemo
    ? [...stocks]
        .filter((s) => (s.changePercent ?? 0) > 0)
        .sort((a, b) => (b.changePercent ?? 0) - (a.changePercent ?? 0))
        .slice(0, 5)
    : [];
  const losers = useDemo
    ? [...stocks]
        .filter((s) => (s.changePercent ?? 0) < 0)
        .sort((a, b) => (a.changePercent ?? 0) - (b.changePercent ?? 0))
        .slice(0, 5)
    : [];
  const mostActive = useDemo
    ? [...stocks].sort((a, b) => (b.volume ?? 0) - (a.volume ?? 0)).slice(0, 5)
    : [];

  res.json({
    providerStatus,
    session,
    indices,
    gainers,
    losers,
    mostActive,
    sectors: marketDataService.getSectors(),
  });
});

app.get('/api/market/stocks', (req, res) => {
  const sandbox = req.query['sandbox'] === 'true';
  const providerStatus = marketDataService.getProviderStatus(sandbox);
  const useDemo = providerStatus.configured || sandbox;

  const stocks = marketDataService.searchStocks(
    {
      query: typeof req.query['query'] === 'string' ? req.query['query'] : undefined,
      exchange: typeof req.query['exchange'] === 'string' ? req.query['exchange'] : undefined,
      sector: typeof req.query['sector'] === 'string' ? req.query['sector'] : undefined,
      marketCap: typeof req.query['marketCap'] === 'string' ? req.query['marketCap'] : undefined,
      sort:
        req.query['sort'] === 'gainers' ||
        req.query['sort'] === 'losers' ||
        req.query['sort'] === 'active'
          ? req.query['sort']
          : 'name',
    },
    useDemo,
  );

  res.json({
    providerStatus,
    sectors: marketDataService.getSectors(),
    stocks,
  });
});

app.get('/api/market/stocks/:symbol', (req, res) => {
  const sandbox = req.query['sandbox'] === 'true';
  const providerStatus = marketDataService.getProviderStatus(sandbox);
  const useDemo = providerStatus.configured || sandbox;

  const detail = marketDataService.getStockDetail(req.params['symbol'] || '', useDemo);
  if (!detail) {
    res.status(404).json({ error: 'Stock symbol not found in supported NSE/BSE directory.' });
    return;
  }

  res.json({
    providerStatus,
    ...detail,
  });
});

app.get('/api/market/depth/:symbol', (req, res) => {
  const sandbox = req.query['sandbox'] !== 'false';
  const instrument = req.query['instrument'] === 'OPTION' ? 'OPTION' : 'EQUITY';
  const providerStatus = marketDataService.getProviderStatus(sandbox);
  const useDemo = providerStatus.configured || sandbox;

  if (instrument === 'OPTION') {
    const underlying =
      typeof req.query['underlying'] === 'string'
        ? req.query['underlying']
        : req.params['symbol'] || 'NIFTY';
    const expiry =
      typeof req.query['expiry'] === 'string' ? req.query['expiry'] : '2026-12-24';
    const strikePrice = Number(req.query['strikePrice']);
    const optionType = req.query['optionType'] === 'PE' ? 'PE' : 'CE';

    const depth = marketDataService.getOptionMarketDepth(
      underlying,
      expiry,
      strikePrice,
      optionType,
      useDemo,
    );
    if (!depth) {
      res.status(404).json({ error: 'Option contract not found for market depth.' });
      return;
    }
    res.json({ providerStatus, depth });
    return;
  }

  const exchange = req.query['exchange'] === 'BSE' ? 'BSE' : 'NSE';
  const depth = marketDataService.getMarketDepth(req.params['symbol'] || '', exchange, useDemo);
  if (!depth) {
    res.status(404).json({ error: 'Stock symbol not found in supported NSE/BSE directory.' });
    return;
  }

  res.json({ providerStatus, depth });
});

app.get('/api/market/indices', (req, res) => {
  const sandbox = req.query['sandbox'] === 'true';
  const providerStatus = marketDataService.getProviderStatus(sandbox);
  const useDemo = providerStatus.configured || sandbox;
  res.json({
    providerStatus,
    indices: marketDataService.getIndices(useDemo),
  });
});

app.get('/api/market/indices/:symbol/history', (req, res) => {
  const sandbox = req.query['sandbox'] === 'true';
  const providerStatus = marketDataService.getProviderStatus(sandbox);
  const useDemo = providerStatus.configured || sandbox;
  const history = marketDataService.getIndexHistory(req.params['symbol'] || '', useDemo);
  res.json({ providerStatus, history });
});

app.get('/api/market/news', (req, res) => {
  const category = typeof req.query['category'] === 'string' ? req.query['category'] : undefined;
  res.json(marketDataService.getNewsAndEvents(category));
});

app.get('/api/market/ticks', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json(marketDataService.getLiveTicksSnapshot());
});

// ============================================================================
// AUTHENTICATED USER PROFILE & PREFERENCES
// ============================================================================

app.get('/api/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const tierConfigs = await getSubscriptionConfigs();
    res.json({
      ...req.userContext,
      tierConfigs,
    });
  } catch (error) {
    console.error('GET /api/me error:', error);
    res.status(500).json({ error: 'Failed to load account profile.' });
  }
});

const SAFE_AVATAR_DATA_RE = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const SAFE_PHONE_RE = /^\+?[1-9]\d{7,14}$/;

function isSafeAvatarUrl(val: string): boolean {
  if (SAFE_AVATAR_DATA_RE.test(val)) return true;
  try {
    const u = new URL(val);
    return u.protocol === 'https:';
  } catch {
    return false;
  }
}

const preferencesSchema = z.object({
  displayName: z.string().trim().min(1).max(80).optional(),
  bio: z.string().trim().max(400).optional(),
  investorLevel: z.enum(['beginner', 'professional']).optional(),
  defaultExchange: z.enum(['NSE', 'BSE']).optional(),
  avatarUrl: z
    .string()
    .max(250_000)
    .refine(isSafeAvatarUrl, 'Avatar must be a JPG, PNG, WebP image or HTTPS URL.')
    .nullable()
    .optional(),
  phoneNumber: z
    .string()
    .trim()
    .max(20)
    .refine((v) => v === '' || SAFE_PHONE_RE.test(v.replace(/[^\d+]/g, '')), 'Invalid mobile number.')
    .nullable()
    .optional(),
  smsOptIn: z.boolean().optional(),
  whatsappOptIn: z.boolean().optional(),
  marketNotificationsEnabled: z.boolean().optional(),
  theme: z.enum(['light', 'dark', 'system']).optional(),
  experienceMode: z.enum(['beginner', 'professional']).optional(),
  marketDataMode: z.enum(['provider', 'sandbox']).optional(),
});

app.patch('/api/me/preferences', requireAuth, async (req: AuthRequest, res) => {
  const parsed = preferencesSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid preferences payload.' });
    return;
  }
  try {
    const normalizedPhone =
      parsed.data.phoneNumber === undefined
        ? undefined
        : parsed.data.phoneNumber === null || parsed.data.phoneNumber.trim() === ''
          ? null
          : (() => {
              const digits = parsed.data.phoneNumber.replace(/[^\d+]/g, '');
              return /^\d{10}$/.test(digits) ? `+91${digits}` : digits;
            })();

    const result = await updatePreferencesAndProfile(req.userContext!.user.id, {
      ...parsed.data,
      ...(normalizedPhone !== undefined ? { phoneNumber: normalizedPhone } : {}),
    });
    res.json(result);
  } catch (error) {
    console.error('PATCH /api/me/preferences error:', error);
    res.status(500).json({ error: 'Failed to update preferences.' });
  }
});

// ============================================================================
// MOBILE SMS / WHATSAPP NOTIFICATIONS (SERVER-SIDE PROVIDER ADAPTER)
// ============================================================================

app.get('/api/notifications/mobile-status', requireAuth, (_req: AuthRequest, res) => {
  res.json(getMobileMessagingStatus());
});

const sendMobileSchema = z.object({
  channel: z.enum(['sms', 'whatsapp']),
  type: z.enum(['test', 'market_open', 'market_close']).default('test'),
});

app.post(
  '/api/notifications/send-mobile',
  requireAuth,
  rateLimit(10),
  async (req: AuthRequest, res) => {
    const parsed = sendMobileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid mobile notification payload.' });
      return;
    }

    const profile = req.userContext!.profile;
    const phone = profile.phoneNumber;
    if (!phone) {
      res.status(400).json({
        error: 'Please save your mobile number in Account & Profile first.',
      });
      return;
    }

    const { channel, type } = parsed.data;
    if (type !== 'test') {
      if (channel === 'sms' && !profile.smsOptIn) {
        res.status(403).json({ error: 'SMS alerts are turned off for this account.' });
        return;
      }
      if (channel === 'whatsapp' && !profile.whatsappOptIn) {
        res.status(403).json({ error: 'WhatsApp alerts are turned off for this account.' });
        return;
      }
    }

    const message =
      type === 'market_open'
        ? 'DALALX Alert: NSE & BSE markets are now open (09:15 IST). Demo data only — not investment advice.'
        : type === 'market_close'
          ? 'DALALX Alert: NSE & BSE markets have closed (15:30 IST). Review your journal & simulated positions.'
          : 'DALALX Test Notification: Your mobile alert channel is connected and working.';

    try {
      const outcome = await dispatchMobileNotification(phone, channel, message);
      if (!outcome.sent) {
        res.status(503).json({
          sent: false,
          provider: outcome.provider,
          error: outcome.error || 'Mobile notification delivery failed.',
        });
        return;
      }
      res.json({ sent: true, provider: outcome.provider });
    } catch (error) {
      console.error('POST /api/notifications/send-mobile error:', error);
      res.status(500).json({ error: 'Failed to dispatch mobile notification.' });
    }
  },
);

// ============================================================================
// WATCHLISTS
// ============================================================================

app.get('/api/watchlists', requireAuth, async (req: AuthRequest, res) => {
  try {
    const data = await listWatchlistsWithItems(req.userContext!.user.id);
    res.json({ watchlists: data });
  } catch (error) {
    console.error('GET /api/watchlists error:', error);
    res.status(500).json({ error: 'Failed to load watchlists.' });
  }
});

const watchlistSchema = z.object({
  name: z.string().trim().min(1).max(60),
  description: z.string().trim().max(200).optional(),
});

app.post('/api/watchlists', requireAuth, async (req: AuthRequest, res) => {
  const parsed = watchlistSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Watchlist name is required (max 60 characters).' });
    return;
  }
  try {
    const result = await createWatchlist(
      req.userContext!.user.id,
      req.userContext!.subscription.tier,
      parsed.data,
    );
    if ('error' in result) {
      res.status(result.status!).json({ error: result.error });
      return;
    }
    res.status(201).json(result);
  } catch (error) {
    console.error('POST /api/watchlists error:', error);
    res.status(500).json({ error: 'Failed to create watchlist.' });
  }
});

app.patch('/api/watchlists/:id', requireAuth, async (req: AuthRequest, res) => {
  const id = parsePositiveInt(req.params['id']);
  const parsed = watchlistSchema.safeParse(req.body);
  if (!id || !parsed.success) {
    res.status(400).json({ error: 'Invalid watchlist update payload.' });
    return;
  }
  try {
    const updated = await updateWatchlist(req.userContext!.user.id, id, parsed.data);
    if (!updated) {
      res.status(404).json({ error: 'Watchlist not found.' });
      return;
    }
    res.json({ watchlist: updated });
  } catch (error) {
    console.error('PATCH /api/watchlists/:id error:', error);
    res.status(500).json({ error: 'Failed to update watchlist.' });
  }
});

app.delete('/api/watchlists/:id', requireAuth, async (req: AuthRequest, res) => {
  const id = parsePositiveInt(req.params['id']);
  if (!id) {
    res.status(400).json({ error: 'Invalid watchlist ID.' });
    return;
  }
  try {
    const ok = await deleteWatchlist(req.userContext!.user.id, id);
    if (!ok) {
      res.status(404).json({ error: 'Watchlist not found.' });
      return;
    }
    res.json({ deleted: true });
  } catch (error) {
    console.error('DELETE /api/watchlists/:id error:', error);
    res.status(500).json({ error: 'Failed to delete watchlist.' });
  }
});

const watchlistItemSchema = z.object({
  symbol: z.string().trim().min(1).max(20),
  exchange: z.enum(['NSE', 'BSE']).default('NSE'),
  companyName: z.string().trim().min(1).max(120),
  personalNote: z.string().trim().max(300).optional(),
});

app.post('/api/watchlists/:id/items', requireAuth, async (req: AuthRequest, res) => {
  const id = parsePositiveInt(req.params['id']);
  const parsed = watchlistItemSchema.safeParse(req.body);
  if (!id || !parsed.success) {
    res.status(400).json({ error: 'Invalid stock item payload.' });
    return;
  }
  try {
    const result = await addWatchlistItem(
      req.userContext!.user.id,
      req.userContext!.subscription.tier,
      id,
      parsed.data,
    );
    if ('error' in result) {
      res.status(result.status!).json({ error: result.error });
      return;
    }
    res.status(201).json(result);
  } catch (error) {
    console.error('POST /api/watchlists/:id/items error:', error);
    res.status(500).json({ error: 'Failed to add stock to watchlist.' });
  }
});

const updateWatchlistItemSchema = z.object({
  personalNote: z.string().trim().max(300).optional(),
  sortOrder: z.number().int().min(0).optional(),
});

app.patch('/api/watchlist-items/:itemId', requireAuth, async (req: AuthRequest, res) => {
  const itemId = parsePositiveInt(req.params['itemId']);
  const parsed = updateWatchlistItemSchema.safeParse(req.body);
  if (!itemId || !parsed.success) {
    res.status(400).json({ error: 'Invalid watchlist item update.' });
    return;
  }
  try {
    const updated = await updateWatchlistItem(req.userContext!.user.id, itemId, parsed.data);
    if (!updated) {
      res.status(404).json({ error: 'Watchlist item not found.' });
      return;
    }
    res.json({ item: updated });
  } catch (error) {
    console.error('PATCH /api/watchlist-items/:itemId error:', error);
    res.status(500).json({ error: 'Failed to update watchlist item.' });
  }
});

app.delete('/api/watchlist-items/:itemId', requireAuth, async (req: AuthRequest, res) => {
  const itemId = parsePositiveInt(req.params['itemId']);
  if (!itemId) {
    res.status(400).json({ error: 'Invalid item ID.' });
    return;
  }
  try {
    const ok = await deleteWatchlistItem(req.userContext!.user.id, itemId);
    if (!ok) {
      res.status(404).json({ error: 'Watchlist item not found.' });
      return;
    }
    res.json({ deleted: true });
  } catch (error) {
    console.error('DELETE /api/watchlist-items/:itemId error:', error);
    res.status(500).json({ error: 'Failed to delete watchlist item.' });
  }
});

// ============================================================================
// PORTFOLIOS & MANUAL TRANSACTIONS
// ============================================================================

app.get('/api/portfolios', requireAuth, async (req: AuthRequest, res) => {
  try {
    const data = await listPortfoliosWithTransactions(req.userContext!.user.id);
    res.json({ portfolios: data });
  } catch (error) {
    console.error('GET /api/portfolios error:', error);
    res.status(500).json({ error: 'Failed to load portfolios.' });
  }
});

const portfolioSchema = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(240).optional(),
});

app.post('/api/portfolios', requireAuth, async (req: AuthRequest, res) => {
  const parsed = portfolioSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Portfolio name is required.' });
    return;
  }
  try {
    const result = await createPortfolio(
      req.userContext!.user.id,
      req.userContext!.subscription.tier,
      parsed.data,
    );
    if ('error' in result) {
      res.status(result.status!).json({ error: result.error });
      return;
    }
    res.status(201).json(result);
  } catch (error) {
    console.error('POST /api/portfolios error:', error);
    res.status(500).json({ error: 'Failed to create portfolio.' });
  }
});

const transactionSchema = z.object({
  symbol: z.string().trim().min(1).max(20),
  companyName: z.string().trim().min(1).max(120),
  exchange: z.enum(['NSE', 'BSE']).default('NSE'),
  side: z.enum(['BUY', 'SELL']),
  quantity: z.coerce.number().positive(),
  price: z.coerce.number().positive(),
  charges: z.coerce.number().min(0).default(0),
  tradeDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  notes: z.string().trim().max(400).optional(),
});

app.post('/api/portfolios/:id/transactions', requireAuth, async (req: AuthRequest, res) => {
  const portfolioId = parsePositiveInt(req.params['id']);
  const parsed = transactionSchema.safeParse(req.body);
  if (!portfolioId || !parsed.success) {
    res.status(400).json({ error: 'Invalid transaction details. Verify date, price, and quantity.' });
    return;
  }
  try {
    const result = await createPortfolioTransaction(req.userContext!.user.id, {
      portfolioId,
      ...parsed.data,
    });
    if ('error' in result) {
      res.status(result.status!).json({ error: result.error });
      return;
    }
    res.status(201).json(result);
  } catch (error) {
    console.error('POST /api/portfolios/:id/transactions error:', error);
    res.status(500).json({ error: 'Failed to record transaction.' });
  }
});

app.patch('/api/transactions/:txId', requireAuth, async (req: AuthRequest, res) => {
  const txId = parsePositiveInt(req.params['txId']);
  const parsed = transactionSchema.safeParse(req.body);
  if (!txId || !parsed.success) {
    res.status(400).json({ error: 'Invalid transaction update.' });
    return;
  }
  try {
    const updated = await updatePortfolioTransaction(req.userContext!.user.id, txId, parsed.data);
    if (!updated) {
      res.status(404).json({ error: 'Transaction record not found.' });
      return;
    }
    res.json({ transaction: updated });
  } catch (error) {
    console.error('PATCH /api/transactions/:txId error:', error);
    res.status(500).json({ error: 'Failed to update transaction.' });
  }
});

app.delete('/api/transactions/:txId', requireAuth, async (req: AuthRequest, res) => {
  const txId = parsePositiveInt(req.params['txId']);
  if (!txId) {
    res.status(400).json({ error: 'Invalid transaction ID.' });
    return;
  }
  try {
    const ok = await deletePortfolioTransaction(req.userContext!.user.id, txId);
    if (!ok) {
      res.status(404).json({ error: 'Transaction not found.' });
      return;
    }
    res.json({ deleted: true });
  } catch (error) {
    console.error('DELETE /api/transactions/:txId error:', error);
    res.status(500).json({ error: 'Failed to delete transaction.' });
  }
});

// ============================================================================
// TRADING JOURNAL
// ============================================================================

app.get('/api/journal', requireAuth, async (req: AuthRequest, res) => {
  try {
    const entries = await listJournalEntries(req.userContext!.user.id);
    res.json({ entries });
  } catch (error) {
    console.error('GET /api/journal error:', error);
    res.status(500).json({ error: 'Failed to load trading journal.' });
  }
});

const journalSchema = z.object({
  symbol: z.string().trim().min(1).max(20),
  exchange: z.enum(['NSE', 'BSE']).default('NSE'),
  direction: z.enum(['BUY', 'SELL']),
  entryPrice: z.coerce.number().positive(),
  exitPrice: z.union([z.coerce.number().positive(), z.null(), z.literal('')]).optional(),
  quantity: z.coerce.number().positive(),
  entryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  exitDate: z.union([z.string().regex(/^\d{4}-\d{2}-\d{2}$/), z.null(), z.literal('')]).optional(),
  strategy: z.string().trim().max(80).optional(),
  entryReason: z.string().trim().max(500).optional(),
  exitReason: z.string().trim().max(500).optional(),
  stopLoss: z.union([z.coerce.number().positive(), z.null(), z.literal('')]).optional(),
  targetPrice: z.union([z.coerce.number().positive(), z.null(), z.literal('')]).optional(),
  lessonsLearned: z.string().trim().max(600).optional(),
  observations: z.string().trim().max(600).optional(),
  mistakeTag: z.string().trim().max(80).optional(),
  emotionTag: z.string().trim().max(60).optional(),
});

function normalizeOptionalNumber(v: number | string | null | undefined): number | null {
  if (v === '' || v === null || v === undefined) return null;
  const num = Number(v);
  return Number.isFinite(num) ? num : null;
}

app.post('/api/journal', requireAuth, async (req: AuthRequest, res) => {
  const parsed = journalSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid trading journal entry fields.' });
    return;
  }
  try {
    const entry = await createJournalEntry(req.userContext!.user.id, {
      ...parsed.data,
      exitPrice: normalizeOptionalNumber(parsed.data.exitPrice),
      exitDate: parsed.data.exitDate ? String(parsed.data.exitDate) : null,
      stopLoss: normalizeOptionalNumber(parsed.data.stopLoss),
      targetPrice: normalizeOptionalNumber(parsed.data.targetPrice),
    });
    res.status(201).json({ entry });
  } catch (error) {
    console.error('POST /api/journal error:', error);
    res.status(500).json({ error: 'Failed to save trading journal entry.' });
  }
});

app.patch('/api/journal/:id', requireAuth, async (req: AuthRequest, res) => {
  const id = parsePositiveInt(req.params['id']);
  const parsed = journalSchema.safeParse(req.body);
  if (!id || !parsed.success) {
    res.status(400).json({ error: 'Invalid journal update payload.' });
    return;
  }
  try {
    const entry = await updateJournalEntry(req.userContext!.user.id, id, {
      ...parsed.data,
      exitPrice: normalizeOptionalNumber(parsed.data.exitPrice),
      exitDate: parsed.data.exitDate ? String(parsed.data.exitDate) : null,
      stopLoss: normalizeOptionalNumber(parsed.data.stopLoss),
      targetPrice: normalizeOptionalNumber(parsed.data.targetPrice),
    });
    if (!entry) {
      res.status(404).json({ error: 'Journal entry not found.' });
      return;
    }
    res.json({ entry });
  } catch (error) {
    console.error('PATCH /api/journal/:id error:', error);
    res.status(500).json({ error: 'Failed to update trading journal entry.' });
  }
});

app.delete('/api/journal/:id', requireAuth, async (req: AuthRequest, res) => {
  const id = parsePositiveInt(req.params['id']);
  if (!id) {
    res.status(400).json({ error: 'Invalid journal entry ID.' });
    return;
  }
  try {
    const ok = await deleteJournalEntry(req.userContext!.user.id, id);
    if (!ok) {
      res.status(404).json({ error: 'Journal entry not found.' });
      return;
    }
    res.json({ deleted: true });
  } catch (error) {
    console.error('DELETE /api/journal/:id error:', error);
    res.status(500).json({ error: 'Failed to delete trading journal entry.' });
  }
});

// ============================================================================
// RESEARCH NOTES & SAVED COMPANIES
// ============================================================================

app.get('/api/research', requireAuth, async (req: AuthRequest, res) => {
  try {
    const [notes, savedCompanies] = await Promise.all([
      listResearchNotes(req.userContext!.user.id),
      listSavedCompanies(req.userContext!.user.id),
    ]);
    res.json({ notes, savedCompanies });
  } catch (error) {
    console.error('GET /api/research error:', error);
    res.status(500).json({ error: 'Failed to load research records.' });
  }
});

const researchNoteSchema = z.object({
  symbol: z.string().trim().min(1).max(20),
  exchange: z.enum(['NSE', 'BSE']).default('NSE'),
  title: z.string().trim().min(1).max(120),
  content: z.string().trim().min(1).max(5000),
  thesisType: z.enum(['BULL', 'BEAR', 'NEUTRAL', 'EDUCATION']).default('NEUTRAL'),
  tags: z.string().trim().max(160).optional(),
  isSavedReport: z.boolean().optional(),
});

app.post('/api/research', requireAuth, async (req: AuthRequest, res) => {
  const parsed = researchNoteSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Title, symbol, and note content are required.' });
    return;
  }
  try {
    const note = await createResearchNote(req.userContext!.user.id, parsed.data);
    res.status(201).json({ note });
  } catch (error) {
    console.error('POST /api/research error:', error);
    res.status(500).json({ error: 'Failed to save research note.' });
  }
});

app.patch('/api/research/:id', requireAuth, async (req: AuthRequest, res) => {
  const id = parsePositiveInt(req.params['id']);
  const parsed = researchNoteSchema.omit({ symbol: true, exchange: true }).safeParse(req.body);
  if (!id || !parsed.success) {
    res.status(400).json({ error: 'Invalid research note update.' });
    return;
  }
  try {
    const note = await updateResearchNote(req.userContext!.user.id, id, parsed.data);
    if (!note) {
      res.status(404).json({ error: 'Research note not found.' });
      return;
    }
    res.json({ note });
  } catch (error) {
    console.error('PATCH /api/research/:id error:', error);
    res.status(500).json({ error: 'Failed to update research note.' });
  }
});

app.delete('/api/research/:id', requireAuth, async (req: AuthRequest, res) => {
  const id = parsePositiveInt(req.params['id']);
  if (!id) {
    res.status(400).json({ error: 'Invalid note ID.' });
    return;
  }
  try {
    const ok = await deleteResearchNote(req.userContext!.user.id, id);
    if (!ok) {
      res.status(404).json({ error: 'Research note not found.' });
      return;
    }
    res.json({ deleted: true });
  } catch (error) {
    console.error('DELETE /api/research/:id error:', error);
    res.status(500).json({ error: 'Failed to delete research note.' });
  }
});

app.post('/api/saved-companies/toggle', requireAuth, async (req: AuthRequest, res) => {
  const schema = z.object({
    symbol: z.string().trim().min(1).max(20),
    exchange: z.enum(['NSE', 'BSE']).default('NSE'),
    companyName: z.string().trim().min(1).max(120),
    sector: z.string().trim().max(80).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid company payload.' });
    return;
  }
  try {
    const result = await toggleSavedCompany(req.userContext!.user.id, parsed.data);
    res.json(result);
  } catch (error) {
    console.error('POST /api/saved-companies/toggle error:', error);
    res.status(500).json({ error: 'Failed to toggle saved company.' });
  }
});

// ============================================================================
// ALERTS, NOTIFICATIONS & NEWS BOOKMARKS
// ============================================================================

app.get('/api/alerts', requireAuth, async (req: AuthRequest, res) => {
  try {
    const [alerts, items] = await Promise.all([
      listAlerts(req.userContext!.user.id),
      listNotifications(req.userContext!.user.id),
    ]);
    const providerStatus = marketDataService.getProviderStatus(false);
    res.json({
      alerts,
      notifications: items,
      monitoringServiceActive: providerStatus.configured,
    });
  } catch (error) {
    console.error('GET /api/alerts error:', error);
    res.status(500).json({ error: 'Failed to load alerts.' });
  }
});

const alertSchema = z.object({
  symbol: z.string().trim().min(1).max(20),
  exchange: z.enum(['NSE', 'BSE']).default('NSE'),
  alertType: z.enum([
    'PRICE_ABOVE',
    'PRICE_BELOW',
    'PCT_CHANGE_UP',
    'PCT_CHANGE_DOWN',
    'EVENT_REMINDER',
  ]),
  targetValue: z.coerce.number().positive(),
  note: z.string().trim().max(240).optional(),
});

app.post('/api/alerts', requireAuth, async (req: AuthRequest, res) => {
  const parsed = alertSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid alert parameters.' });
    return;
  }
  try {
    const providerStatus = marketDataService.getProviderStatus(false);
    const result = await createAlert(
      req.userContext!.user.id,
      req.userContext!.subscription.tier,
      providerStatus.configured,
      parsed.data,
    );
    if ('error' in result) {
      res.status(result.status!).json({ error: result.error });
      return;
    }
    res.status(201).json(result);
  } catch (error) {
    console.error('POST /api/alerts error:', error);
    res.status(500).json({ error: 'Failed to create alert.' });
  }
});

app.patch('/api/alerts/:id', requireAuth, async (req: AuthRequest, res) => {
  const id = parsePositiveInt(req.params['id']);
  const schema = z.object({
    isActive: z.boolean().optional(),
    targetValue: z.coerce.number().positive().optional(),
    note: z.string().trim().max(240).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!id || !parsed.success) {
    res.status(400).json({ error: 'Invalid alert update.' });
    return;
  }
  try {
    const providerStatus = marketDataService.getProviderStatus(false);
    const updated = await updateAlert(
      req.userContext!.user.id,
      id,
      providerStatus.configured,
      parsed.data,
    );
    if (!updated) {
      res.status(404).json({ error: 'Alert not found.' });
      return;
    }
    res.json({ alert: updated });
  } catch (error) {
    console.error('PATCH /api/alerts/:id error:', error);
    res.status(500).json({ error: 'Failed to update alert.' });
  }
});

app.delete('/api/alerts/:id', requireAuth, async (req: AuthRequest, res) => {
  const id = parsePositiveInt(req.params['id']);
  if (!id) {
    res.status(400).json({ error: 'Invalid alert ID.' });
    return;
  }
  try {
    const ok = await deleteAlert(req.userContext!.user.id, id);
    if (!ok) {
      res.status(404).json({ error: 'Alert not found.' });
      return;
    }
    res.json({ deleted: true });
  } catch (error) {
    console.error('DELETE /api/alerts/:id error:', error);
    res.status(500).json({ error: 'Failed to delete alert.' });
  }
});

app.post('/api/notifications/:id/read', requireAuth, async (req: AuthRequest, res) => {
  const id = parsePositiveInt(req.params['id']);
  if (!id) {
    res.status(400).json({ error: 'Invalid notification ID.' });
    return;
  }
  try {
    const updated = await markNotificationRead(req.userContext!.user.id, id);
    if (!updated) {
      res.status(404).json({ error: 'Notification not found.' });
      return;
    }
    res.json({ notification: updated });
  } catch (error) {
    console.error('POST /api/notifications/:id/read error:', error);
    res.status(500).json({ error: 'Failed to mark notification read.' });
  }
});

app.post('/api/notifications/read-all', requireAuth, async (req: AuthRequest, res) => {
  try {
    await markAllNotificationsRead(req.userContext!.user.id);
    res.json({ ok: true });
  } catch (error) {
    console.error('POST /api/notifications/read-all error:', error);
    res.status(500).json({ error: 'Failed to clear notifications.' });
  }
});

app.get('/api/news/bookmarks', requireAuth, async (req: AuthRequest, res) => {
  try {
    const bookmarks = await listNewsBookmarks(req.userContext!.user.id);
    res.json({ bookmarks });
  } catch (error) {
    console.error('GET /api/news/bookmarks error:', error);
    res.status(500).json({ error: 'Failed to load news bookmarks.' });
  }
});

app.post('/api/news/bookmarks/toggle', requireAuth, async (req: AuthRequest, res) => {
  const schema = z.object({
    articleId: z.string().trim().min(1).max(120),
    title: z.string().trim().min(1).max(300),
    source: z.string().trim().min(1).max(120),
    publishedAt: z.string().trim().min(1).max(40),
    url: z.string().url(),
    category: z.string().trim().max(60).optional(),
    summary: z.string().trim().max(600).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid article bookmark payload.' });
    return;
  }
  try {
    const result = await toggleNewsBookmark(req.userContext!.user.id, parsed.data);
    res.json(result);
  } catch (error) {
    console.error('POST /api/news/bookmarks/toggle error:', error);
    res.status(500).json({ error: 'Failed to toggle article bookmark.' });
  }
});

// ============================================================================
// AI MARKET ASSISTANT (@google/genai Interactions API)
// ============================================================================

const aiChatSchema = z.object({
  message: z.string().trim().min(1).max(2000),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        text: z.string().max(4000),
      }),
    )
    .max(12)
    .optional(),
  experienceMode: z.enum(['beginner', 'professional']).default('beginner'),
  contextSummary: z.string().max(3000).optional(),
});

app.post('/api/ai/chat', requireAuth, rateLimit(25), async (req: AuthRequest, res) => {
  const parsed = aiChatSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter a valid question (max 2000 characters).' });
    return;
  }

  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error:
        'AI Market Assistant is not configured yet. Set GEMINI_API_KEY in Settings -> Secrets to enable AI research assistance.',
    });
    return;
  }

  const { message, history = [], experienceMode, contextSummary } = parsed.data;

  const systemInstruction = [
    'You are the AI Market Research & Education Assistant inside DALALX, an Indian equity research and productivity platform focused on NSE and BSE.',
    `User Experience Mode: ${experienceMode === 'beginner' ? 'Beginner (use plain language, define financial ratios step-by-step, avoid dense jargon)' : 'Professional (concise institutional terminology, multi-ratio breakdown, risk-reward framing)'}.`,
    'STRICT COMPLIANCE RULES:',
    '1. Always separate Verified Facts (from user-provided context or established definitions) from Estimates/Analysis and Educational Opinions.',
    '2. Whenever referencing market data or platform context, explicitly note the source and date/freshness label (e.g., Demo Reference Snapshot vs user portfolio record).',
    '3. NEVER fabricate stock prices, quarterly numbers, financial statements, corporate announcements, or news events. If live data is not supplied in the prompt context, explicitly state that live figures are unavailable.',
    '4. NEVER promise returns, guarantee profitability, or present market speculation as certainty.',
    '5. NEVER provide personalized buy/sell/hold instructions or act as a SEBI-registered investment adviser. Frame analysis strictly as educational research frameworks.',
    '6. NEVER claim you can execute trades or connect to a brokerage.',
    '7. Explain uncertainty and downside risks clearly.',
    contextSummary ? `\nAttached Workspace Context:\n${contextSummary}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const inputTurns = [
      ...history.map((turn) => ({
        type: (turn.role === 'user' ? 'user_input' : 'model_output') as
          | 'user_input'
          | 'model_output',
        content: [{ type: 'text' as const, text: turn.text }],
      })),
      {
        type: 'user_input' as const,
        content: [{ type: 'text' as const, text: message }],
      },
    ];

    const interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      input: history.length > 0 ? inputTurns : message,
      system_instruction: systemInstruction,
      store: false,
    });

    const reply =
      interaction.output_text?.trim() ||
      'I could not generate a response for that query. Please try rephrasing your research question.';

    res.json({ reply });
  } catch (error: unknown) {
    console.error('Gemini AI assistant error:', error);
    const errMsg = error instanceof Error ? error.message : 'Upstream AI request failed.';
    if (errMsg.includes('API_KEY_INVALID') || errMsg.includes('403')) {
      res.status(502).json({
        error: 'Gemini API key rejected. Please verify GEMINI_API_KEY in Settings -> Secrets.',
      });
      return;
    }
    res.status(502).json({
      error: 'AI Market Assistant encountered a temporary error. Please try again shortly.',
    });
  }
});

// ============================================================================
// PROTECTED ADMIN CONSOLE ROUTES
// ============================================================================

app.get('/api/admin/overview', requireAuth, requireConsoleAccess, async (_req: AuthRequest, res) => {
  try {
    const [adminData, dbHealth] = await Promise.all([
      getAdminDashboardData(),
      checkDatabaseHealth(),
    ]);
    const providerStatus = marketDataService.getProviderStatus(false);
    const aiConfigured = Boolean(getGeminiClient());

    res.json({
      ...adminData,
      health: {
        database: dbHealth,
        marketProvider: providerStatus,
        aiAssistant: { configured: aiConfigured, model: 'gemini-4-hydrogen' },
        uptimeSeconds: Math.round(process.uptime()),
      },
    });
  } catch (error) {
    console.error('GET /api/admin/overview error:', error);
    res.status(500).json({ error: 'Failed to load admin overview.' });
  }
});

app.patch('/api/admin/owner', requireAuth, requireConsoleAccess, async (req: AuthRequest, res) => {
  const schema = z.object({
    ownerAdminEmail: z.string().trim().email().max(160),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide a valid Owner Admin email address.' });
    return;
  }
  try {
    const result = await setOwnerAdminEmail(
      {
        id: req.userContext!.user.id,
        email: req.userContext!.user.email,
        role: req.userContext!.role.role,
      },
      parsed.data.ownerAdminEmail,
    );
    if ('error' in result) {
      res.status(result.status!).json({ error: result.error });
      return;
    }
    res.json(result);
  } catch (error) {
    console.error('PATCH /api/admin/owner error:', error);
    res.status(500).json({ error: 'Failed to update Owner Admin assignment.' });
  }
});

app.patch('/api/admin/settings', requireAuth, requireConsoleAccess, async (req: AuthRequest, res) => {
  const schema = z.object({
    platformName: z.string().trim().min(1).max(60).optional(),
    marketDataMode: z.enum(['SIMULATED', 'HYBRID_LIVE']).optional(),
    optionalDataProvider: z.string().trim().max(120).optional(),
    defaultVirtualCapital: z.coerce.number().min(10_000).max(100_000_000).optional(),
    defaultSimulatedMarketData: z.boolean().optional(),
    paperTradingEnabled: z.boolean().optional(),
    allowNewRegistrations: z.boolean().optional(),
    competitionsEnabled: z.boolean().optional(),
    maintenanceNotice: z.string().trim().max(300).nullable().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid platform settings payload.' });
    return;
  }
  try {
    const result = await updatePlatformSettings(
      {
        id: req.userContext!.user.id,
        email: req.userContext!.user.email,
        role: req.userContext!.role.role,
      },
      parsed.data,
    );
    if ('error' in result) {
      res.status(result.status!).json({ error: result.error });
      return;
    }
    res.json({ settings: result.settings });
  } catch (error) {
    console.error('PATCH /api/admin/settings error:', error);
    res.status(500).json({ error: 'Failed to save platform settings.' });
  }
});

app.patch('/api/admin/users/:userId', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  const targetUserId = parsePositiveInt(req.params['userId']);
  const schema = z.object({
    role: z.enum(['user', 'developer', 'admin', 'super_admin']).optional(),
    status: z.enum(['active', 'suspended']).optional(),
    tier: z.enum(['FREE', 'PREMIUM', 'ADVANCED']).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!targetUserId || !parsed.success) {
    res.status(400).json({ error: 'Invalid user update payload.' });
    return;
  }

  try {
    const result = await adminUpdateUserRoleAndStatus(
      {
        id: req.userContext!.user.id,
        email: req.userContext!.user.email,
        role: req.userContext!.role.role,
      },
      targetUserId,
      parsed.data,
    );
    if ('error' in result) {
      res.status(result.status!).json({ error: result.error });
      return;
    }
    res.json(result);
  } catch (error) {
    console.error('PATCH /api/admin/users/:userId error:', error);
    res.status(500).json({ error: 'Failed to update user role/status.' });
  }
});

app.post(
  '/api/admin/users/:userId/reset-wallet',
  requireAuth,
  requireAdmin,
  async (req: AuthRequest, res) => {
    const targetUserId = parsePositiveInt(req.params['userId']);
    if (!targetUserId) {
      res.status(400).json({ error: 'Invalid user ID.' });
      return;
    }
    try {
      const result = await adminResetUserVirtualWallet(
        { id: req.userContext!.user.id, email: req.userContext!.user.email },
        targetUserId,
      );
      if ('error' in result) {
        res.status(result.status!).json({ error: result.error });
        return;
      }
      res.json(result);
    } catch (error) {
      console.error('POST /api/admin/users/:userId/reset-wallet error:', error);
      res.status(500).json({ error: 'Failed to reset virtual wallet.' });
    }
  },
);

app.patch(
  '/api/admin/subscriptions/:tier',
  requireAuth,
  requireAdmin,
  async (req: AuthRequest, res) => {
    const tier = (req.params['tier'] || '').toUpperCase();
    if (!['FREE', 'PREMIUM', 'ADVANCED'].includes(tier)) {
      res.status(400).json({ error: 'Invalid subscription tier.' });
      return;
    }
    const schema = z.object({
      monthlyPriceInr: z.coerce.number().int().min(0).optional(),
      maxWatchlists: z.coerce.number().int().min(1).optional(),
      maxWatchlistItems: z.coerce.number().int().min(1).optional(),
      maxPortfolios: z.coerce.number().int().min(1).optional(),
      maxAlerts: z.coerce.number().int().min(1).optional(),
      aiQueriesPerDay: z.coerce.number().int().min(0).optional(),
      advancedAnalytics: z.boolean().optional(),
      isEnabled: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid tier configuration payload.' });
      return;
    }
    try {
      const updated = await adminUpdateSubscriptionConfig(
        { id: req.userContext!.user.id, email: req.userContext!.user.email },
        tier,
        parsed.data,
      );
      if (!updated) {
        res.status(404).json({ error: 'Subscription tier not found.' });
        return;
      }
      res.json({ config: updated });
    } catch (error) {
      console.error('PATCH /api/admin/subscriptions/:tier error:', error);
      res.status(500).json({ error: 'Failed to update subscription tier configuration.' });
    }
  },
);

// ============================================================================
// PAPER TRADING, VIRTUAL WALLET, TRADING HISTORY, ACADEMY & COMPETITIONS
// ============================================================================

app.get('/api/paper/quotes', (_req, res) => {
  const quotes = marketDataService.getAllPaperQuotes();
  const providerStatus = marketDataService.getProviderStatus(true);
  res.json({
    quotes,
    priceSource: providerStatus.configured ? 'DELAYED' : 'DEMO DATA',
    providerStatus,
  });
});

app.get('/api/paper/quotes/:symbol', (req, res) => {
  const symbol = req.params['symbol'] || '';
  const quote = marketDataService.getPaperQuote(symbol);
  if (!quote) {
    res.status(404).json({ error: 'Symbol not found in NSE/BSE directory.' });
    return;
  }
  const detail = marketDataService.getStockDetail(quote.symbol, true);
  res.json({
    quote,
    history: detail?.history || [],
  });
});

app.get('/api/paper/portfolio', requireAuth, async (req: AuthRequest, res) => {
  try {
    const userId = req.userContext!.user.id;
    const autoFilledCount = await evaluatePendingOrdersForUser(userId);
    const summary = await getPaperPortfolioSummary(userId);
    res.json({ ...summary, autoFilledCount });
  } catch (error) {
    console.error('GET /api/paper/portfolio error:', error);
    res.status(500).json({ error: 'Failed to load virtual portfolio.' });
  }
});

app.get('/api/paper/orders', requireAuth, async (req: AuthRequest, res) => {
  try {
    const orders = await listPaperOrders(req.userContext!.user.id);
    res.json({ orders });
  } catch (error) {
    console.error('GET /api/paper/orders error:', error);
    res.status(500).json({ error: 'Failed to load paper trading history.' });
  }
});

const paperOrderSchema = z.object({
  symbol: z.string().trim().min(1).max(20),
  exchange: z.enum(['NSE', 'BSE']).default('NSE'),
  side: z.enum(['BUY', 'SELL']),
  quantity: z.coerce.number().int().positive().max(1_000_000),
  orderType: z.enum(['MARKET', 'LIMIT', 'SL', 'SL-M']).optional(),
  productType: z.enum(['CNC', 'MIS']).optional(),
  limitPrice: z.union([z.coerce.number().positive(), z.null()]).optional(),
  triggerPrice: z.union([z.coerce.number().positive(), z.null()]).optional(),
  targetPrice: z.union([z.coerce.number().positive(), z.null()]).optional(),
  notes: z.string().trim().max(300).optional(),
});

app.post('/api/paper/orders', requireAuth, async (req: AuthRequest, res) => {
  const parsed = paperOrderSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid paper order. Enter a whole-number positive quantity.' });
    return;
  }
  try {
    const result = await executePaperOrder(req.userContext!.user.id, parsed.data);
    if ('error' in result) {
      res.status(result.status!).json({ error: result.error });
      return;
    }
    res.status(201).json(result);
  } catch (error) {
    console.error('POST /api/paper/orders error:', error);
    res.status(500).json({ error: 'Failed to execute virtual order.' });
  }
});

app.patch('/api/paper/orders/:id', requireAuth, async (req: AuthRequest, res) => {
  const orderId = parsePositiveInt(req.params['id']);
  const schema = z.object({
    quantity: z.coerce.number().int().positive().max(1_000_000).optional(),
    limitPrice: z.union([z.coerce.number().positive(), z.null()]).optional(),
    triggerPrice: z.union([z.coerce.number().positive(), z.null()]).optional(),
    targetPrice: z.union([z.coerce.number().positive(), z.null()]).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!orderId || !parsed.success) {
    res.status(400).json({ error: 'Invalid order modification fields.' });
    return;
  }
  try {
    const result = await modifyPaperOrder(req.userContext!.user.id, orderId, parsed.data);
    if ('error' in result) {
      res.status(result.status!).json({ error: result.error });
      return;
    }
    res.json(result);
  } catch (error) {
    console.error('PATCH /api/paper/orders/:id error:', error);
    res.status(500).json({ error: 'Failed to modify pending order.' });
  }
});

app.post('/api/paper/orders/:id/cancel', requireAuth, async (req: AuthRequest, res) => {
  const orderId = parsePositiveInt(req.params['id']);
  if (!orderId) {
    res.status(400).json({ error: 'Invalid order ID.' });
    return;
  }
  try {
    const result = await cancelPaperOrder(req.userContext!.user.id, orderId);
    if ('error' in result) {
      res.status(result.status!).json({ error: result.error });
      return;
    }
    res.json(result);
  } catch (error) {
    console.error('POST /api/paper/orders/:id/cancel error:', error);
    res.status(500).json({ error: 'Failed to cancel pending order.' });
  }
});

app.post('/api/paper/orders/:id/execute', requireAuth, async (req: AuthRequest, res) => {
  const orderId = parsePositiveInt(req.params['id']);
  if (!orderId) {
    res.status(400).json({ error: 'Invalid order ID.' });
    return;
  }
  try {
    const result = await simulateExecutePendingOrder(req.userContext!.user.id, orderId);
    if ('error' in result) {
      res.status(result.status!).json({ error: result.error });
      return;
    }
    res.json(result);
  } catch (error) {
    console.error('POST /api/paper/orders/:id/execute error:', error);
    res.status(500).json({ error: 'Failed to trigger pending order fill.' });
  }
});

const addFundsSchema = z.object({
  amount: z.coerce.number().min(1000).max(10_000_000),
  note: z.string().trim().max(160).optional(),
});

app.post('/api/paper/wallet/add-funds', requireAuth, async (req: AuthRequest, res) => {
  const parsed = addFundsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Enter a valid virtual practice amount between ₹1,000 and ₹1,00,00,000.',
    });
    return;
  }
  try {
    const result = await addVirtualPracticeFunds(
      req.userContext!.user.id,
      parsed.data.amount,
      parsed.data.note,
    );
    if ('error' in result) {
      res.status(result.status!).json({ error: result.error });
      return;
    }
    res.status(201).json(result);
  } catch (error) {
    console.error('POST /api/paper/wallet/add-funds error:', error);
    res.status(500).json({ error: 'Failed to add virtual practice funds.' });
  }
});

app.post('/api/paper/wallet/reset', requireAuth, async (req: AuthRequest, res) => {
  try {
    const result = await resetOwnVirtualWallet(req.userContext!.user.id);
    res.json(result);
  } catch (error) {
    console.error('POST /api/paper/wallet/reset error:', error);
    res.status(500).json({ error: 'Failed to reset virtual wallet.' });
  }
});

app.get('/api/paper/options/chain', (req, res) => {
  const underlying = typeof req.query['underlying'] === 'string' ? req.query['underlying'] : 'NIFTY';
  const expiry = typeof req.query['expiry'] === 'string' ? req.query['expiry'] : undefined;
  const chain = marketDataService.getOptionChain(underlying, expiry);
  res.json(chain);
});

app.get('/api/paper/options/orders', requireAuth, async (req: AuthRequest, res) => {
  try {
    const orders = await listPaperOptionOrders(req.userContext!.user.id);
    res.json({ orders });
  } catch (error) {
    console.error('GET /api/paper/options/orders error:', error);
    res.status(500).json({ error: 'Failed to load option order history.' });
  }
});

const paperOptionOrderSchema = z.object({
  underlying: z.string().trim().min(1).max(20),
  expiry: z.string().trim().min(1).max(20),
  strikePrice: z.coerce.number().positive(),
  optionType: z.enum(['CE', 'PE']),
  side: z.enum(['BUY', 'SELL']),
  lots: z.coerce.number().int().min(1).max(500),
  notes: z.string().trim().max(300).optional(),
});

app.post('/api/paper/options/orders', requireAuth, async (req: AuthRequest, res) => {
  const parsed = paperOptionOrderSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Invalid options order. Enter valid underlying, expiry, strike, CE/PE, and 1–500 lots.',
    });
    return;
  }
  try {
    const result = await executePaperOptionOrder(req.userContext!.user.id, parsed.data);
    if ('error' in result) {
      res.status(result.status!).json({ error: result.error });
      return;
    }
    res.status(201).json(result);
  } catch (error) {
    console.error('POST /api/paper/options/orders error:', error);
    res.status(500).json({ error: 'Failed to execute virtual option order.' });
  }
});

const paperOptionStrategySchema = z.object({
  underlying: z.string().trim().min(1).max(20),
  expiry: z.string().trim().min(1).max(20),
  strategyName: z.string().trim().max(80).optional(),
  legs: z
    .array(
      z.object({
        side: z.enum(['BUY', 'SELL']),
        optionType: z.enum(['CE', 'PE']),
        strikePrice: z.coerce.number().positive(),
        lots: z.coerce.number().int().min(1).max(200),
      }),
    )
    .min(1)
    .max(6),
});

app.post('/api/paper/options/strategy', requireAuth, async (req: AuthRequest, res) => {
  const parsed = paperOptionStrategySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid multi-leg strategy payload (1–6 valid option legs required).' });
    return;
  }
  try {
    const result = await executePaperOptionStrategyBasket(req.userContext!.user.id, parsed.data);
    if ('error' in result) {
      res.status(result.status!).json({ error: result.error });
      return;
    }
    res.status(201).json(result);
  } catch (error) {
    console.error('POST /api/paper/options/strategy error:', error);
    res.status(500).json({ error: 'Failed to execute multi-leg option strategy.' });
  }
});

app.get('/api/paper/futures/chain', (req, res) => {
  const underlying = typeof req.query['underlying'] === 'string' ? req.query['underlying'] : undefined;
  const chain = marketDataService.getFuturesChain(underlying);
  res.json(chain);
});

app.get('/api/paper/futures/orders', requireAuth, async (req: AuthRequest, res) => {
  try {
    const orders = await listPaperFuturesOrders(req.userContext!.user.id);
    res.json({ orders });
  } catch (error) {
    console.error('GET /api/paper/futures/orders error:', error);
    res.status(500).json({ error: 'Failed to load futures order history.' });
  }
});

const paperFuturesOrderSchema = z.object({
  underlying: z.string().trim().min(1).max(20),
  expiry: z.string().trim().min(1).max(20),
  side: z.enum(['BUY', 'SELL']),
  lots: z.coerce.number().int().min(1).max(200),
  notes: z.string().trim().max(300).optional(),
});

app.post('/api/paper/futures/orders', requireAuth, async (req: AuthRequest, res) => {
  const parsed = paperFuturesOrderSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Invalid futures order. Provide valid underlying, expiry, side, and 1–200 lots.',
    });
    return;
  }
  try {
    const result = await executePaperFuturesOrder(req.userContext!.user.id, parsed.data);
    if ('error' in result) {
      res.status(result.status!).json({ error: result.error });
      return;
    }
    res.status(201).json(result);
  } catch (error) {
    console.error('POST /api/paper/futures/orders error:', error);
    res.status(500).json({ error: 'Failed to execute virtual futures order.' });
  }
});

app.get('/api/academy/progress', requireAuth, async (req: AuthRequest, res) => {
  try {
    const progress = await listAcademyProgress(req.userContext!.user.id);
    res.json({ progress });
  } catch (error) {
    console.error('GET /api/academy/progress error:', error);
    res.status(500).json({ error: 'Failed to load academy progress.' });
  }
});

const academyProgressSchema = z.object({
  lessonSlug: z.string().trim().min(1).max(80),
  moduleCategory: z.string().trim().min(1).max(80),
  quizScore: z.coerce.number().int().min(0).max(50),
  quizTotal: z.coerce.number().int().min(0).max(50),
  completed: z.boolean(),
});

app.post('/api/academy/progress', requireAuth, async (req: AuthRequest, res) => {
  const parsed = academyProgressSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid lesson progress payload.' });
    return;
  }
  try {
    const record = await saveAcademyLessonResult(req.userContext!.user.id, parsed.data);
    res.json({ progress: record });
  } catch (error) {
    console.error('POST /api/academy/progress error:', error);
    res.status(500).json({ error: 'Failed to save academy progress.' });
  }
});

app.get('/api/leaderboard', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const leaderboard = await getGlobalLeaderboard(req.userContext?.user.id ?? null);
    res.json({ leaderboard });
  } catch (error) {
    console.error('GET /api/leaderboard error:', error);
    res.status(500).json({ error: 'Failed to load leaderboard.' });
  }
});

app.get('/api/competitions', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const competitions = await listCompetitionsWithStandings(req.userContext?.user.id ?? null);
    res.json({ competitions });
  } catch (error) {
    console.error('GET /api/competitions error:', error);
    res.status(500).json({ error: 'Failed to load trading challenges.' });
  }
});

app.post('/api/competitions/:id/join', requireAuth, async (req: AuthRequest, res) => {
  const compId = parsePositiveInt(req.params['id']);
  if (!compId) {
    res.status(400).json({ error: 'Invalid competition ID.' });
    return;
  }
  try {
    const displayName =
      req.userContext!.profile.displayName ||
      req.userContext!.user.fullName ||
      `Trader #${req.userContext!.user.id}`;
    const result = await joinCompetition(req.userContext!.user.id, displayName, compId);
    if ('error' in result) {
      res.status(result.status!).json({ error: result.error });
      return;
    }
    res.json(result);
  } catch (error) {
    console.error('POST /api/competitions/:id/join error:', error);
    res.status(500).json({ error: 'Failed to join competition.' });
  }
});

// ============================================================================
// VITE DEV MIDDLEWARE / PRODUCTION STATIC FILES
// ============================================================================

async function startServer() {
  const PORT = 3000;
  const isProd = process.env['NODE_ENV'] === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    // Vite 8 still calls transport.connect(...) inside /@vite/client even when
    // hmr: false and ws: false are passed in middlewareMode. Strip the WS connect
    // call in dev so preview environments without an HMR socket stay error-free.
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result) return next();
        const patched = result.code
          .replace(
            'transport.connect(createHMRHandler(handleMessage));',
            '/* HMR WebSocket disabled in middleware mode */',
          )
          .replace(
            'else throw new SendBeforeConnectError("send was called before connect");',
            'else return;',
          )
          .replace(
            'else throw new SendBeforeConnectError("invoke was called before connect");',
            'else return undefined;',
          );
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.send(patched);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distPath, {
        setHeaders(res, filePath) {
          if (filePath.endsWith('.webmanifest')) {
            res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
          } else if (filePath.endsWith('sw.js') || filePath.endsWith('registerSW.js')) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          }
        },
      }),
    );
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API endpoint not found' });
        return;
      }
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DALALX server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
