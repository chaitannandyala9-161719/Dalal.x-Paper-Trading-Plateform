import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { db } from './index.ts';
import { marketDataService } from '../services/marketDataProvider.ts';
import {
  calculateEquityCharges,
  type EquityOrderType,
  type EquityProductType,
} from '../lib/charges.ts';
import {
  academyProgress,
  auditLogs,
  competitionParticipants,
  competitions,
  newsBookmarks,
  notifications,
  paperFuturesHoldings,
  paperFuturesOrders,
  paperHoldings,
  paperOptionHoldings,
  paperOptionOrders,
  paperOrders,
  paperTrades,
  platformSettings,
  portfolios,
  portfolioTransactions,
  priceAlerts,
  profiles,
  researchNotes,
  savedCompanies,
  subscriptionConfigs,
  subscriptions,
  tradingJournal,
  userPreferences,
  userRoles,
  users,
  virtualWallets,
  virtualWalletTopups,
  watchlistItems,
  watchlists,
} from './schema.ts';

export interface UserContext {
  user: typeof users.$inferSelect;
  profile: typeof profiles.$inferSelect;
  preferences: typeof userPreferences.$inferSelect;
  role: typeof userRoles.$inferSelect;
  subscription: typeof subscriptions.$inferSelect;
}

export function getEnvOwnerEmail(): string {
  return (
    process.env['OWNER_EMAIL'] ||
    process.env['ADMIN_EMAIL'] ||
    'chaitannandyala161719@gmail.com'
  )
    .trim()
    .toLowerCase();
}

export function getDefaultDeveloperEmail(): string {
  return (process.env['DEVELOPER_EMAIL'] || 'pasumarthihimabindu97@gmail.com').trim().toLowerCase();
}

const DEFAULT_SUBSCRIPTION_TIERS = [
  {
    tier: 'FREE',
    displayName: 'Free Research Tier',
    monthlyPriceInr: 0,
    maxWatchlists: 2,
    maxWatchlistItems: 15,
    maxPortfolios: 1,
    maxAlerts: 5,
    aiQueriesPerDay: 15,
    advancedAnalytics: false,
    isEnabled: true,
  },
  {
    tier: 'PREMIUM',
    displayName: 'Premium Analyst Tier',
    monthlyPriceInr: 499,
    maxWatchlists: 10,
    maxWatchlistItems: 50,
    maxPortfolios: 5,
    maxAlerts: 30,
    aiQueriesPerDay: 100,
    advancedAnalytics: true,
    isEnabled: false, // Pending payment gateway configuration
  },
  {
    tier: 'ADVANCED',
    displayName: 'Advanced Terminal Tier',
    monthlyPriceInr: 1499,
    maxWatchlists: 50,
    maxWatchlistItems: 200,
    maxPortfolios: 20,
    maxAlerts: 150,
    aiQueriesPerDay: 500,
    advancedAnalytics: true,
    isEnabled: false, // Pending payment gateway configuration
  },
];

let subscriptionSeeded = false;

export async function ensureSubscriptionConfigs(): Promise<void> {
  if (subscriptionSeeded) return;
  try {
    for (const tierCfg of DEFAULT_SUBSCRIPTION_TIERS) {
      await db
        .insert(subscriptionConfigs)
        .values(tierCfg)
        .onConflictDoNothing({ target: subscriptionConfigs.tier });
    }
    subscriptionSeeded = true;
  } catch (error) {
    console.error('Failed to ensure subscription configs:', error);
    throw new Error('Failed to load subscription settings.', { cause: error });
  }
}

export async function getPlatformSettings() {
  const envOwner = getEnvOwnerEmail();
  const defaultDeveloper = getDefaultDeveloperEmail();

  await db
    .insert(platformSettings)
    .values({
      settingKey: 'global',
      platformName: 'DALALX',
      marketDataMode: 'SIMULATED',
      optionalDataProvider: process.env['MARKET_DATA_PROVIDER']?.trim() || '',
      defaultVirtualCapital: '1000000.00',
      defaultSimulatedMarketData: true,
      paperTradingEnabled: true,
      allowNewRegistrations: true,
      competitionsEnabled: true,
      maintenanceNotice: null,
      ownerAdminEmail: envOwner,
      developerEmail: defaultDeveloper,
      updatedBy: 'system_bootstrap',
    })
    .onConflictDoNothing({ target: platformSettings.settingKey });

  const [row] = await db
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.settingKey, 'global'));

  const ownerAdminEmail = (row.ownerAdminEmail || envOwner || '').trim().toLowerCase();
  const developerEmail = (row.developerEmail || defaultDeveloper).trim().toLowerCase();

  return {
    id: row.id,
    settingKey: row.settingKey,
    platformName: row.platformName,
    marketDataMode: (row.marketDataMode === 'HYBRID_LIVE' ? 'HYBRID_LIVE' : 'SIMULATED') as
      | 'SIMULATED'
      | 'HYBRID_LIVE',
    optionalDataProvider: row.optionalDataProvider || '',
    defaultVirtualCapital: Number(row.defaultVirtualCapital),
    defaultSimulatedMarketData: row.defaultSimulatedMarketData,
    paperTradingEnabled: row.paperTradingEnabled,
    allowNewRegistrations: row.allowNewRegistrations,
    competitionsEnabled: row.competitionsEnabled,
    maintenanceNotice: row.maintenanceNotice,
    providerApiKeyConfigured: Boolean(process.env['MARKET_DATA_API_KEY']?.trim()),
    ownerAdminEmail,
    developerEmail,
    dedicatedAdminEmail: ownerAdminEmail,
    updatedBy: row.updatedBy,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function updatePlatformSettings(
  actor: { id: number; email: string; role: string },
  updates: {
    platformName?: string;
    marketDataMode?: 'SIMULATED' | 'HYBRID_LIVE';
    optionalDataProvider?: string;
    defaultVirtualCapital?: number;
    defaultSimulatedMarketData?: boolean;
    paperTradingEnabled?: boolean;
    allowNewRegistrations?: boolean;
    competitionsEnabled?: boolean;
    maintenanceNotice?: string | null;
  },
) {
  const isBusinessUpdate =
    updates.platformName !== undefined ||
    updates.defaultVirtualCapital !== undefined ||
    updates.paperTradingEnabled !== undefined ||
    updates.allowNewRegistrations !== undefined ||
    updates.competitionsEnabled !== undefined;

  if (actor.role === 'developer' && isBusinessUpdate) {
    return {
      error: 'Only the Owner or an Admin can modify business governance settings.',
      status: 403 as const,
    };
  }

  await getPlatformSettings();
  await db
    .update(platformSettings)
    .set({
      ...(updates.platformName !== undefined ? { platformName: updates.platformName } : {}),
      ...(updates.marketDataMode !== undefined ? { marketDataMode: updates.marketDataMode } : {}),
      ...(updates.optionalDataProvider !== undefined
        ? { optionalDataProvider: updates.optionalDataProvider }
        : {}),
      ...(updates.defaultVirtualCapital !== undefined
        ? { defaultVirtualCapital: updates.defaultVirtualCapital.toFixed(2) }
        : {}),
      ...(updates.defaultSimulatedMarketData !== undefined
        ? { defaultSimulatedMarketData: updates.defaultSimulatedMarketData }
        : {}),
      ...(updates.paperTradingEnabled !== undefined
        ? { paperTradingEnabled: updates.paperTradingEnabled }
        : {}),
      ...(updates.allowNewRegistrations !== undefined
        ? { allowNewRegistrations: updates.allowNewRegistrations }
        : {}),
      ...(updates.competitionsEnabled !== undefined
        ? { competitionsEnabled: updates.competitionsEnabled }
        : {}),
      ...(updates.maintenanceNotice !== undefined
        ? { maintenanceNotice: updates.maintenanceNotice || null }
        : {}),
      updatedBy: actor.email,
      updatedAt: new Date(),
    })
    .where(eq(platformSettings.settingKey, 'global'));

  await db.insert(auditLogs).values({
    actorUserId: actor.id,
    actorEmail: actor.email,
    action:
      actor.role === 'developer'
        ? 'DEVELOPER_TECHNICAL_SETTINGS_UPDATE'
        : 'ADMIN_PLATFORM_SETTINGS_UPDATE',
    targetType: 'platform_settings',
    targetId: 'global',
    details: JSON.stringify(updates),
  });

  return { settings: await getPlatformSettings() };
}

export async function setOwnerAdminEmail(
  actor: { id: number; email: string; role: string },
  nextOwnerEmailRaw: string,
) {
  const settings = await getPlatformSettings();
  const nextOwnerEmail = nextOwnerEmailRaw.trim().toLowerCase();

  if (!nextOwnerEmail) {
    return { error: 'Owner Admin email is required.', status: 400 as const };
  }

  if (nextOwnerEmail === settings.developerEmail) {
    return {
      error: 'Owner Admin email must be different from the registered Developer email.',
      status: 400 as const,
    };
  }

  // Check if an existing Owner Admin account has already registered and claimed ownership
  let currentOwnerRegistered = false;
  if (settings.ownerAdminEmail) {
    const [existingOwner] = await db
      .select({ id: users.id })
      .from(users)
      .where(sql`lower(${users.email}) = ${settings.ownerAdminEmail}`)
      .limit(1);
    currentOwnerRegistered = Boolean(existingOwner);
  }

  if (actor.role === 'developer' && currentOwnerRegistered) {
    return {
      error:
        'An active Owner Admin account is already registered. Only the Super Admin Owner can transfer ownership.',
      status: 403 as const,
    };
  }

  if (actor.role !== 'super_admin' && actor.role !== 'developer') {
    return {
      error: 'Only the Owner (Super Admin) or Developer (pre-claim) can assign the Owner email.',
      status: 403 as const,
    };
  }

  let matchedUserRegistered = false;

  await db.transaction(async (tx) => {
    await tx
      .update(platformSettings)
      .set({
        ownerAdminEmail: nextOwnerEmail,
        updatedBy: actor.email,
        updatedAt: new Date(),
      })
      .where(eq(platformSettings.settingKey, 'global'));

    const matchingUsers = await tx
      .select()
      .from(users)
      .where(sql`lower(${users.email}) = ${nextOwnerEmail}`);

    if (matchingUsers.length > 0) {
      matchedUserRegistered = true;
      for (const target of matchingUsers) {
        await tx
          .insert(userRoles)
          .values({
            userId: target.id,
            role: 'super_admin',
            status: 'active',
            assignedBy: actor.email,
          })
          .onConflictDoUpdate({
            target: userRoles.userId,
            set: {
              role: 'super_admin',
              status: 'active',
              assignedBy: actor.email,
              updatedAt: new Date(),
            },
          });
      }
    }

    await tx.insert(auditLogs).values({
      actorUserId: actor.id,
      actorEmail: actor.email,
      action: 'OWNER_ADMIN_ASSIGNED',
      targetType: 'platform_settings',
      targetId: 'global',
      details: JSON.stringify({
        previousOwnerAdminEmail: settings.ownerAdminEmail || null,
        ownerAdminEmail: nextOwnerEmail,
        immediatelyActivated: matchedUserRegistered,
      }),
    });
  });

  return {
    settings: await getPlatformSettings(),
    ownerAccountRegistered: matchedUserRegistered,
  };
}

export async function getOrCreateUserContext(input: {
  uid: string;
  email: string;
  fullName: string | null;
  emailVerified: boolean;
}): Promise<UserContext> {
  try {
    await ensureSubscriptionConfigs();
    const settings = await getPlatformSettings();
    const normalizedEmail = (input.email || '').trim().toLowerCase();
    const isOwnerAdmin =
      Boolean(settings.ownerAdminEmail) && normalizedEmail === settings.ownerAdminEmail;
    const isDeveloper =
      !isOwnerAdmin && Boolean(settings.developerEmail) && normalizedEmail === settings.developerEmail;

    const [existingUserRow] = await db
      .select()
      .from(users)
      .where(eq(users.uid, input.uid));

    if (!existingUserRow && !isOwnerAdmin && !isDeveloper && !settings.allowNewRegistrations) {
      throw new Error('New registrations are currently paused by the platform administrator.');
    }

    const upsertedUsers = await db
      .insert(users)
      .values({
        uid: input.uid,
        email: input.email,
        fullName: input.fullName,
        emailVerified: input.emailVerified,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: input.email,
          emailVerified: input.emailVerified,
          updatedAt: new Date(),
        },
      })
      .returning();

    const user = upsertedUsers[0];

    const [existingProfile] = await db
      .select()
      .from(profiles)
      .where(eq(profiles.userId, user.id));

    const profile =
      existingProfile ??
      (
        await db
          .insert(profiles)
          .values({
            userId: user.id,
            displayName: input.fullName || input.email.split('@')[0] || 'Investor',
            investorLevel: 'beginner',
            defaultExchange: 'NSE',
          })
          .onConflictDoNothing({ target: profiles.userId })
          .returning()
      )[0] ??
      (await db.select().from(profiles).where(eq(profiles.userId, user.id)))[0];

    const [existingPrefs] = await db
      .select()
      .from(userPreferences)
      .where(eq(userPreferences.userId, user.id));

    const preferences =
      existingPrefs ??
      (
        await db
          .insert(userPreferences)
          .values({
            userId: user.id,
            theme: 'system',
            experienceMode: 'beginner',
            defaultCurrency: 'INR',
            marketDataMode: settings.defaultSimulatedMarketData ? 'sandbox' : 'provider',
          })
          .onConflictDoNothing({ target: userPreferences.userId })
          .returning()
      )[0] ??
      (await db.select().from(userPreferences).where(eq(userPreferences.userId, user.id)))[0];

    const [existingRole] = await db
      .select()
      .from(userRoles)
      .where(eq(userRoles.userId, user.id));

    const initialRole = isOwnerAdmin ? 'super_admin' : isDeveloper ? 'developer' : 'user';
    const initialAssignedBy = isOwnerAdmin
      ? 'owner_admin_bootstrap'
      : isDeveloper
        ? 'developer_bootstrap'
        : 'registration';

    let role =
      existingRole ??
      (
        await db
          .insert(userRoles)
          .values({
            userId: user.id,
            role: initialRole,
            status: 'active',
            assignedBy: initialAssignedBy,
          })
          .onConflictDoNothing({ target: userRoles.userId })
          .returning()
      )[0] ??
      (await db.select().from(userRoles).where(eq(userRoles.userId, user.id)))[0];

    // Guarantee the designated Owner Admin Email always keeps super_admin active access
    if (isOwnerAdmin && (role.role !== 'super_admin' || role.status !== 'active')) {
      const [elevated] = await db
        .update(userRoles)
        .set({
          role: 'super_admin',
          status: 'active',
          assignedBy: 'owner_admin_email',
          updatedAt: new Date(),
        })
        .where(eq(userRoles.userId, user.id))
        .returning();
      if (elevated) role = elevated;
    } else if (isDeveloper && (role.role !== 'developer' || role.status !== 'active')) {
      // Guarantee the registered Developer Email stays bound to the developer role
      const [syncedDev] = await db
        .update(userRoles)
        .set({
          role: 'developer',
          status: 'active',
          assignedBy: 'developer_email_assignment',
          updatedAt: new Date(),
        })
        .where(eq(userRoles.userId, user.id))
        .returning();
      if (syncedDev) role = syncedDev;
    }

    const [existingSub] = await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.userId, user.id));

    const subscription =
      existingSub ??
      (
        await db
          .insert(subscriptions)
          .values({
            userId: user.id,
            tier: 'FREE',
            status: 'active',
            notes: 'Default free tier provisioned on account creation.',
          })
          .onConflictDoNothing({ target: subscriptions.userId })
          .returning()
      )[0] ??
      (await db.select().from(subscriptions).where(eq(subscriptions.userId, user.id)))[0];

    // Ensure at least one default portfolio exists
    const existingPortfolios = await db
      .select()
      .from(portfolios)
      .where(eq(portfolios.userId, user.id));
    if (existingPortfolios.length === 0) {
      await db.insert(portfolios).values({
        userId: user.id,
        name: 'Primary Long-Term Portfolio',
        description: 'Manual equity holdings ledger (NSE & BSE)',
        isDefault: true,
      });
    }

    // Ensure at least one default watchlist exists
    const existingWatchlists = await db
      .select()
      .from(watchlists)
      .where(eq(watchlists.userId, user.id));
    if (existingWatchlists.length === 0) {
      await db.insert(watchlists).values({
        userId: user.id,
        name: 'Core Tracking List',
        description: 'Primary Indian equities under research',
        sortOrder: 0,
      });
    }

    // Ensure virtual paper trading wallet exists using configured starting capital (default ₹10,00,000)
    const capitalStr = settings.defaultVirtualCapital.toFixed(2);
    await db
      .insert(virtualWallets)
      .values({
        userId: user.id,
        startingCapital: capitalStr,
        availableBalance: capitalStr,
        totalRealizedPnl: '0.00',
        currency: 'INR',
      })
      .onConflictDoNothing({ target: virtualWallets.userId });

    return { user, profile, preferences, role, subscription };
  } catch (error) {
    console.error('Database user context sync failed:', error);
    throw new Error('Failed to synchronize user account.', { cause: error });
  }
}

export async function updatePreferencesAndProfile(
  userId: number,
  data: {
    displayName?: string;
    bio?: string;
    investorLevel?: string;
    defaultExchange?: string;
    avatarUrl?: string | null;
    phoneNumber?: string | null;
    smsOptIn?: boolean;
    whatsappOptIn?: boolean;
    marketNotificationsEnabled?: boolean;
    theme?: string;
    experienceMode?: string;
    marketDataMode?: string;
  },
) {
  try {
    if (
      data.displayName !== undefined ||
      data.bio !== undefined ||
      data.investorLevel !== undefined ||
      data.defaultExchange !== undefined ||
      data.avatarUrl !== undefined ||
      data.phoneNumber !== undefined ||
      data.smsOptIn !== undefined ||
      data.whatsappOptIn !== undefined ||
      data.marketNotificationsEnabled !== undefined
    ) {
      await db
        .update(profiles)
        .set({
          ...(data.displayName !== undefined ? { displayName: data.displayName } : {}),
          ...(data.bio !== undefined ? { bio: data.bio } : {}),
          ...(data.investorLevel !== undefined ? { investorLevel: data.investorLevel } : {}),
          ...(data.defaultExchange !== undefined ? { defaultExchange: data.defaultExchange } : {}),
          ...(data.avatarUrl !== undefined ? { avatarUrl: data.avatarUrl } : {}),
          ...(data.phoneNumber !== undefined ? { phoneNumber: data.phoneNumber } : {}),
          ...(data.smsOptIn !== undefined ? { smsOptIn: data.smsOptIn } : {}),
          ...(data.whatsappOptIn !== undefined ? { whatsappOptIn: data.whatsappOptIn } : {}),
          ...(data.marketNotificationsEnabled !== undefined
            ? { marketNotificationsEnabled: data.marketNotificationsEnabled }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(profiles.userId, userId));
    }

    if (
      data.theme !== undefined ||
      data.experienceMode !== undefined ||
      data.marketDataMode !== undefined
    ) {
      await db
        .update(userPreferences)
        .set({
          ...(data.theme !== undefined ? { theme: data.theme } : {}),
          ...(data.experienceMode !== undefined ? { experienceMode: data.experienceMode } : {}),
          ...(data.marketDataMode !== undefined ? { marketDataMode: data.marketDataMode } : {}),
          updatedAt: new Date(),
        })
        .where(eq(userPreferences.userId, userId));
    }

    const [profile] = await db.select().from(profiles).where(eq(profiles.userId, userId));
    const [preferences] = await db
      .select()
      .from(userPreferences)
      .where(eq(userPreferences.userId, userId));
    return { profile, preferences };
  } catch (error) {
    console.error('Failed to update user preferences:', error);
    throw new Error('Could not save preferences.', { cause: error });
  }
}

export async function getSubscriptionConfigs() {
  try {
    await ensureSubscriptionConfigs();
    return await db.select().from(subscriptionConfigs).orderBy(subscriptionConfigs.monthlyPriceInr);
  } catch (error) {
    console.error('Failed to fetch subscription configs:', error);
    throw new Error('Failed to load subscription tiers.', { cause: error });
  }
}

// Watchlists
export async function listWatchlistsWithItems(userId: number) {
  try {
    const lists = await db
      .select()
      .from(watchlists)
      .where(eq(watchlists.userId, userId))
      .orderBy(watchlists.sortOrder, watchlists.createdAt);

    const items = await db
      .select()
      .from(watchlistItems)
      .where(eq(watchlistItems.userId, userId))
      .orderBy(watchlistItems.sortOrder, watchlistItems.createdAt);

    return lists.map((list) => ({
      ...list,
      items: items.filter((item) => item.watchlistId === list.id),
    }));
  } catch (error) {
    console.error('Failed to list watchlists:', error);
    throw new Error('Failed to load watchlists.', { cause: error });
  }
}

export async function createWatchlist(
  userId: number,
  tier: string,
  input: { name: string; description?: string },
) {
  try {
    await ensureSubscriptionConfigs();
    const [cfg] = await db
      .select()
      .from(subscriptionConfigs)
      .where(eq(subscriptionConfigs.tier, tier));
    const existing = await db.select().from(watchlists).where(eq(watchlists.userId, userId));
    const limit = cfg?.maxWatchlists ?? 2;
    if (existing.length >= limit) {
      return {
        error: `Your current ${tier} tier allows up to ${limit} watchlists.`,
        status: 403 as const,
      };
    }

    const [created] = await db
      .insert(watchlists)
      .values({
        userId,
        name: input.name,
        description: input.description ?? null,
        sortOrder: existing.length,
      })
      .returning();
    return { watchlist: { ...created, items: [] } };
  } catch (error) {
    console.error('Create watchlist failed:', error);
    throw new Error('Could not create watchlist.', { cause: error });
  }
}

export async function updateWatchlist(
  userId: number,
  watchlistId: number,
  input: { name: string; description?: string },
) {
  try {
    const [updated] = await db
      .update(watchlists)
      .set({
        name: input.name,
        ...(input.description !== undefined ? { description: input.description } : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(watchlists.id, watchlistId), eq(watchlists.userId, userId)))
      .returning();
    return updated ?? null;
  } catch (error) {
    console.error('Update watchlist failed:', error);
    throw new Error('Could not update watchlist.', { cause: error });
  }
}

export async function deleteWatchlist(userId: number, watchlistId: number) {
  try {
    const deleted = await db
      .delete(watchlists)
      .where(and(eq(watchlists.id, watchlistId), eq(watchlists.userId, userId)))
      .returning();
    return deleted.length > 0;
  } catch (error) {
    console.error('Delete watchlist failed:', error);
    throw new Error('Could not delete watchlist.', { cause: error });
  }
}

export async function addWatchlistItem(
  userId: number,
  tier: string,
  watchlistId: number,
  input: { symbol: string; exchange: string; companyName: string; personalNote?: string },
) {
  try {
    const [ownerList] = await db
      .select()
      .from(watchlists)
      .where(and(eq(watchlists.id, watchlistId), eq(watchlists.userId, userId)));
    if (!ownerList) {
      return { error: 'Watchlist not found.', status: 404 as const };
    }

    await ensureSubscriptionConfigs();
    const [cfg] = await db
      .select()
      .from(subscriptionConfigs)
      .where(eq(subscriptionConfigs.tier, tier));
    const currentItems = await db
      .select()
      .from(watchlistItems)
      .where(and(eq(watchlistItems.watchlistId, watchlistId), eq(watchlistItems.userId, userId)));

    const maxItems = cfg?.maxWatchlistItems ?? 15;
    if (currentItems.length >= maxItems) {
      return {
        error: `This watchlist has reached the ${maxItems}-stock limit for ${tier}.`,
        status: 403 as const,
      };
    }

    const dup = currentItems.find(
      (i) => i.symbol === input.symbol && i.exchange === input.exchange,
    );
    if (dup) {
      return { error: `${input.symbol} (${input.exchange}) is already in this watchlist.`, status: 409 as const };
    }

    const [created] = await db
      .insert(watchlistItems)
      .values({
        watchlistId,
        userId,
        symbol: input.symbol.toUpperCase(),
        exchange: input.exchange.toUpperCase(),
        companyName: input.companyName,
        personalNote: input.personalNote ?? null,
        sortOrder: currentItems.length,
      })
      .returning();

    return { item: created };
  } catch (error) {
    console.error('Add watchlist item failed:', error);
    throw new Error('Could not add stock to watchlist.', { cause: error });
  }
}

export async function updateWatchlistItem(
  userId: number,
  itemId: number,
  input: { personalNote?: string; sortOrder?: number },
) {
  try {
    const [updated] = await db
      .update(watchlistItems)
      .set({
        ...(input.personalNote !== undefined ? { personalNote: input.personalNote } : {}),
        ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
      })
      .where(and(eq(watchlistItems.id, itemId), eq(watchlistItems.userId, userId)))
      .returning();
    return updated ?? null;
  } catch (error) {
    console.error('Update watchlist item failed:', error);
    throw new Error('Could not update watchlist item.', { cause: error });
  }
}

export async function deleteWatchlistItem(userId: number, itemId: number) {
  try {
    const deleted = await db
      .delete(watchlistItems)
      .where(and(eq(watchlistItems.id, itemId), eq(watchlistItems.userId, userId)))
      .returning();
    return deleted.length > 0;
  } catch (error) {
    console.error('Delete watchlist item failed:', error);
    throw new Error('Could not remove stock from watchlist.', { cause: error });
  }
}

// Portfolios & Transactions
export async function listPortfoliosWithTransactions(userId: number) {
  try {
    const list = await db
      .select()
      .from(portfolios)
      .where(eq(portfolios.userId, userId))
      .orderBy(portfolios.createdAt);

    const txs = await db
      .select()
      .from(portfolioTransactions)
      .where(eq(portfolioTransactions.userId, userId))
      .orderBy(desc(portfolioTransactions.tradeDate), desc(portfolioTransactions.id));

    return list.map((p) => ({
      ...p,
      transactions: txs.filter((t) => t.portfolioId === p.id),
    }));
  } catch (error) {
    console.error('Failed to load portfolios:', error);
    throw new Error('Could not load portfolio records.', { cause: error });
  }
}

export async function createPortfolio(
  userId: number,
  tier: string,
  input: { name: string; description?: string },
) {
  try {
    await ensureSubscriptionConfigs();
    const [cfg] = await db
      .select()
      .from(subscriptionConfigs)
      .where(eq(subscriptionConfigs.tier, tier));
    const existing = await db.select().from(portfolios).where(eq(portfolios.userId, userId));
    const limit = cfg?.maxPortfolios ?? 1;
    if (existing.length >= limit) {
      return {
        error: `Your current ${tier} tier allows up to ${limit} portfolio ledger(s).`,
        status: 403 as const,
      };
    }

    const [created] = await db
      .insert(portfolios)
      .values({
        userId,
        name: input.name,
        description: input.description ?? null,
        isDefault: existing.length === 0,
      })
      .returning();
    return { portfolio: { ...created, transactions: [] } };
  } catch (error) {
    console.error('Create portfolio failed:', error);
    throw new Error('Could not create portfolio.', { cause: error });
  }
}

export async function createPortfolioTransaction(
  userId: number,
  input: {
    portfolioId: number;
    symbol: string;
    companyName: string;
    exchange: string;
    side: 'BUY' | 'SELL';
    quantity: number;
    price: number;
    charges: number;
    tradeDate: string;
    notes?: string;
  },
) {
  try {
    const [ownerPortfolio] = await db
      .select()
      .from(portfolios)
      .where(and(eq(portfolios.id, input.portfolioId), eq(portfolios.userId, userId)));
    if (!ownerPortfolio) {
      return { error: 'Portfolio not found.', status: 404 as const };
    }

    const [tx] = await db
      .insert(portfolioTransactions)
      .values({
        portfolioId: input.portfolioId,
        userId,
        symbol: input.symbol.toUpperCase(),
        companyName: input.companyName,
        exchange: input.exchange.toUpperCase(),
        side: input.side,
        quantity: input.quantity.toString(),
        price: input.price.toString(),
        charges: input.charges.toString(),
        tradeDate: input.tradeDate,
        notes: input.notes ?? null,
      })
      .returning();

    return { transaction: tx };
  } catch (error) {
    console.error('Create portfolio transaction failed:', error);
    throw new Error('Could not save transaction.', { cause: error });
  }
}

export async function updatePortfolioTransaction(
  userId: number,
  txId: number,
  input: {
    symbol: string;
    companyName: string;
    exchange: string;
    side: 'BUY' | 'SELL';
    quantity: number;
    price: number;
    charges: number;
    tradeDate: string;
    notes?: string;
  },
) {
  try {
    const [updated] = await db
      .update(portfolioTransactions)
      .set({
        symbol: input.symbol.toUpperCase(),
        companyName: input.companyName,
        exchange: input.exchange.toUpperCase(),
        side: input.side,
        quantity: input.quantity.toString(),
        price: input.price.toString(),
        charges: input.charges.toString(),
        tradeDate: input.tradeDate,
        notes: input.notes ?? null,
        updatedAt: new Date(),
      })
      .where(and(eq(portfolioTransactions.id, txId), eq(portfolioTransactions.userId, userId)))
      .returning();
    return updated ?? null;
  } catch (error) {
    console.error('Update portfolio transaction failed:', error);
    throw new Error('Could not update transaction.', { cause: error });
  }
}

export async function deletePortfolioTransaction(userId: number, txId: number) {
  try {
    const deleted = await db
      .delete(portfolioTransactions)
      .where(and(eq(portfolioTransactions.id, txId), eq(portfolioTransactions.userId, userId)))
      .returning();
    return deleted.length > 0;
  } catch (error) {
    console.error('Delete portfolio transaction failed:', error);
    throw new Error('Could not delete transaction.', { cause: error });
  }
}

// Trading Journal
export async function listJournalEntries(userId: number) {
  try {
    return await db
      .select()
      .from(tradingJournal)
      .where(eq(tradingJournal.userId, userId))
      .orderBy(desc(tradingJournal.entryDate), desc(tradingJournal.id));
  } catch (error) {
    console.error('List journal entries failed:', error);
    throw new Error('Could not load trading journal.', { cause: error });
  }
}

export async function createJournalEntry(
  userId: number,
  input: {
    symbol: string;
    exchange: string;
    direction: 'BUY' | 'SELL';
    entryPrice: number;
    exitPrice?: number | null;
    quantity: number;
    entryDate: string;
    exitDate?: string | null;
    strategy?: string;
    entryReason?: string;
    exitReason?: string;
    stopLoss?: number | null;
    targetPrice?: number | null;
    lessonsLearned?: string;
    observations?: string;
    mistakeTag?: string;
    emotionTag?: string;
  },
) {
  try {
    let realizedPnl: string | null = null;
    let outcome = 'OPEN';
    if (input.exitPrice !== null && input.exitPrice !== undefined) {
      const diff =
        input.direction === 'BUY'
          ? (input.exitPrice - input.entryPrice) * input.quantity
          : (input.entryPrice - input.exitPrice) * input.quantity;
      realizedPnl = diff.toFixed(4);
      outcome = diff > 0.01 ? 'WIN' : diff < -0.01 ? 'LOSS' : 'BREAKEVEN';
    }

    const [created] = await db
      .insert(tradingJournal)
      .values({
        userId,
        symbol: input.symbol.toUpperCase(),
        exchange: input.exchange.toUpperCase(),
        direction: input.direction,
        entryPrice: input.entryPrice.toString(),
        exitPrice: input.exitPrice !== undefined && input.exitPrice !== null ? input.exitPrice.toString() : null,
        quantity: input.quantity.toString(),
        entryDate: input.entryDate,
        exitDate: input.exitDate ?? null,
        strategy: input.strategy ?? null,
        entryReason: input.entryReason ?? null,
        exitReason: input.exitReason ?? null,
        stopLoss: input.stopLoss !== undefined && input.stopLoss !== null ? input.stopLoss.toString() : null,
        targetPrice: input.targetPrice !== undefined && input.targetPrice !== null ? input.targetPrice.toString() : null,
        realizedPnl,
        outcome,
        lessonsLearned: input.lessonsLearned ?? null,
        observations: input.observations ?? null,
        mistakeTag: input.mistakeTag ?? null,
        emotionTag: input.emotionTag ?? null,
      })
      .returning();

    return created;
  } catch (error) {
    console.error('Create journal entry failed:', error);
    throw new Error('Could not save journal entry.', { cause: error });
  }
}

export async function updateJournalEntry(
  userId: number,
  entryId: number,
  input: {
    symbol: string;
    exchange: string;
    direction: 'BUY' | 'SELL';
    entryPrice: number;
    exitPrice?: number | null;
    quantity: number;
    entryDate: string;
    exitDate?: string | null;
    strategy?: string;
    entryReason?: string;
    exitReason?: string;
    stopLoss?: number | null;
    targetPrice?: number | null;
    lessonsLearned?: string;
    observations?: string;
    mistakeTag?: string;
    emotionTag?: string;
  },
) {
  try {
    let realizedPnl: string | null = null;
    let outcome = 'OPEN';
    if (input.exitPrice !== null && input.exitPrice !== undefined) {
      const diff =
        input.direction === 'BUY'
          ? (input.exitPrice - input.entryPrice) * input.quantity
          : (input.entryPrice - input.exitPrice) * input.quantity;
      realizedPnl = diff.toFixed(4);
      outcome = diff > 0.01 ? 'WIN' : diff < -0.01 ? 'LOSS' : 'BREAKEVEN';
    }

    const [updated] = await db
      .update(tradingJournal)
      .set({
        symbol: input.symbol.toUpperCase(),
        exchange: input.exchange.toUpperCase(),
        direction: input.direction,
        entryPrice: input.entryPrice.toString(),
        exitPrice: input.exitPrice !== undefined && input.exitPrice !== null ? input.exitPrice.toString() : null,
        quantity: input.quantity.toString(),
        entryDate: input.entryDate,
        exitDate: input.exitDate ?? null,
        strategy: input.strategy ?? null,
        entryReason: input.entryReason ?? null,
        exitReason: input.exitReason ?? null,
        stopLoss: input.stopLoss !== undefined && input.stopLoss !== null ? input.stopLoss.toString() : null,
        targetPrice: input.targetPrice !== undefined && input.targetPrice !== null ? input.targetPrice.toString() : null,
        realizedPnl,
        outcome,
        lessonsLearned: input.lessonsLearned ?? null,
        observations: input.observations ?? null,
        mistakeTag: input.mistakeTag ?? null,
        emotionTag: input.emotionTag ?? null,
        updatedAt: new Date(),
      })
      .where(and(eq(tradingJournal.id, entryId), eq(tradingJournal.userId, userId)))
      .returning();

    return updated ?? null;
  } catch (error) {
    console.error('Update journal entry failed:', error);
    throw new Error('Could not update journal entry.', { cause: error });
  }
}

export async function deleteJournalEntry(userId: number, entryId: number) {
  try {
    const deleted = await db
      .delete(tradingJournal)
      .where(and(eq(tradingJournal.id, entryId), eq(tradingJournal.userId, userId)))
      .returning();
    return deleted.length > 0;
  } catch (error) {
    console.error('Delete journal entry failed:', error);
    throw new Error('Could not delete journal entry.', { cause: error });
  }
}

// Research Notes & Saved Companies
export async function listResearchNotes(userId: number) {
  try {
    return await db
      .select()
      .from(researchNotes)
      .where(eq(researchNotes.userId, userId))
      .orderBy(desc(researchNotes.updatedAt));
  } catch (error) {
    console.error('List research notes failed:', error);
    throw new Error('Could not load research notes.', { cause: error });
  }
}

export async function createResearchNote(
  userId: number,
  input: {
    symbol: string;
    exchange: string;
    title: string;
    content: string;
    thesisType: 'BULL' | 'BEAR' | 'NEUTRAL' | 'EDUCATION';
    tags?: string;
    isSavedReport?: boolean;
  },
) {
  try {
    const [created] = await db
      .insert(researchNotes)
      .values({
        userId,
        symbol: input.symbol.toUpperCase(),
        exchange: input.exchange.toUpperCase(),
        title: input.title,
        content: input.content,
        thesisType: input.thesisType,
        tags: input.tags ?? null,
        isSavedReport: input.isSavedReport ?? false,
      })
      .returning();
    return created;
  } catch (error) {
    console.error('Create research note failed:', error);
    throw new Error('Could not save research note.', { cause: error });
  }
}

export async function updateResearchNote(
  userId: number,
  noteId: number,
  input: {
    title: string;
    content: string;
    thesisType: 'BULL' | 'BEAR' | 'NEUTRAL' | 'EDUCATION';
    tags?: string;
    isSavedReport?: boolean;
  },
) {
  try {
    const [updated] = await db
      .update(researchNotes)
      .set({
        title: input.title,
        content: input.content,
        thesisType: input.thesisType,
        tags: input.tags ?? null,
        ...(input.isSavedReport !== undefined ? { isSavedReport: input.isSavedReport } : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(researchNotes.id, noteId), eq(researchNotes.userId, userId)))
      .returning();
    return updated ?? null;
  } catch (error) {
    console.error('Update research note failed:', error);
    throw new Error('Could not update research note.', { cause: error });
  }
}

export async function deleteResearchNote(userId: number, noteId: number) {
  try {
    const deleted = await db
      .delete(researchNotes)
      .where(and(eq(researchNotes.id, noteId), eq(researchNotes.userId, userId)))
      .returning();
    return deleted.length > 0;
  } catch (error) {
    console.error('Delete research note failed:', error);
    throw new Error('Could not delete research note.', { cause: error });
  }
}

export async function listSavedCompanies(userId: number) {
  try {
    return await db
      .select()
      .from(savedCompanies)
      .where(eq(savedCompanies.userId, userId))
      .orderBy(desc(savedCompanies.createdAt));
  } catch (error) {
    console.error('List saved companies failed:', error);
    throw new Error('Could not load saved companies.', { cause: error });
  }
}

export async function toggleSavedCompany(
  userId: number,
  input: { symbol: string; exchange: string; companyName: string; sector?: string },
) {
  try {
    const [existing] = await db
      .select()
      .from(savedCompanies)
      .where(
        and(
          eq(savedCompanies.userId, userId),
          eq(savedCompanies.symbol, input.symbol.toUpperCase()),
          eq(savedCompanies.exchange, input.exchange.toUpperCase()),
        ),
      );
    if (existing) {
      await db.delete(savedCompanies).where(eq(savedCompanies.id, existing.id));
      return { saved: false };
    }
    const [created] = await db
      .insert(savedCompanies)
      .values({
        userId,
        symbol: input.symbol.toUpperCase(),
        exchange: input.exchange.toUpperCase(),
        companyName: input.companyName,
        sector: input.sector ?? null,
      })
      .returning();
    return { saved: true, company: created };
  } catch (error) {
    console.error('Toggle saved company failed:', error);
    throw new Error('Could not update saved company.', { cause: error });
  }
}

// Price Alerts & Notifications
export async function listAlerts(userId: number) {
  try {
    return await db
      .select()
      .from(priceAlerts)
      .where(eq(priceAlerts.userId, userId))
      .orderBy(desc(priceAlerts.createdAt));
  } catch (error) {
    console.error('List alerts failed:', error);
    throw new Error('Could not load alerts.', { cause: error });
  }
}

export async function createAlert(
  userId: number,
  tier: string,
  hasLiveProvider: boolean,
  input: {
    symbol: string;
    exchange: string;
    alertType: 'PRICE_ABOVE' | 'PRICE_BELOW' | 'PCT_CHANGE_UP' | 'PCT_CHANGE_DOWN' | 'EVENT_REMINDER';
    targetValue: number;
    note?: string;
  },
) {
  try {
    await ensureSubscriptionConfigs();
    const [cfg] = await db
      .select()
      .from(subscriptionConfigs)
      .where(eq(subscriptionConfigs.tier, tier));
    const existing = await db.select().from(priceAlerts).where(eq(priceAlerts.userId, userId));
    const limit = cfg?.maxAlerts ?? 5;
    if (existing.length >= limit) {
      return {
        error: `Your current ${tier} tier allows up to ${limit} alerts.`,
        status: 403 as const,
      };
    }

    const status = hasLiveProvider ? 'MONITORING' : 'PROVIDER_UNCONFIGURED';
    const [created] = await db
      .insert(priceAlerts)
      .values({
        userId,
        symbol: input.symbol.toUpperCase(),
        exchange: input.exchange.toUpperCase(),
        alertType: input.alertType,
        targetValue: input.targetValue.toString(),
        isActive: true,
        status,
        note: input.note ?? null,
      })
      .returning();

    await db.insert(notifications).values({
      userId,
      title: `Alert saved for ${input.symbol.toUpperCase()}`,
      message: hasLiveProvider
        ? `Monitoring rule (${input.alertType} ${input.targetValue}) is active.`
        : `Rule (${input.alertType} ${input.targetValue}) saved. Live evaluation is paused until a live market data provider is connected.`,
      category: 'ALERT',
    });

    return { alert: created };
  } catch (error) {
    console.error('Create alert failed:', error);
    throw new Error('Could not create alert.', { cause: error });
  }
}

export async function updateAlert(
  userId: number,
  alertId: number,
  hasLiveProvider: boolean,
  input: { isActive?: boolean; targetValue?: number; note?: string },
) {
  try {
    const [existing] = await db
      .select()
      .from(priceAlerts)
      .where(and(eq(priceAlerts.id, alertId), eq(priceAlerts.userId, userId)));
    if (!existing) return null;

    const nextActive = input.isActive !== undefined ? input.isActive : existing.isActive;
    const nextStatus = !nextActive
      ? 'PAUSED'
      : hasLiveProvider
        ? 'MONITORING'
        : 'PROVIDER_UNCONFIGURED';

    const [updated] = await db
      .update(priceAlerts)
      .set({
        isActive: nextActive,
        status: nextStatus,
        ...(input.targetValue !== undefined ? { targetValue: input.targetValue.toString() } : {}),
        ...(input.note !== undefined ? { note: input.note } : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(priceAlerts.id, alertId), eq(priceAlerts.userId, userId)))
      .returning();
    return updated ?? null;
  } catch (error) {
    console.error('Update alert failed:', error);
    throw new Error('Could not update alert.', { cause: error });
  }
}

export async function deleteAlert(userId: number, alertId: number) {
  try {
    const deleted = await db
      .delete(priceAlerts)
      .where(and(eq(priceAlerts.id, alertId), eq(priceAlerts.userId, userId)))
      .returning();
    return deleted.length > 0;
  } catch (error) {
    console.error('Delete alert failed:', error);
    throw new Error('Could not delete alert.', { cause: error });
  }
}

export async function listNotifications(userId: number) {
  try {
    return await db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, userId))
      .orderBy(desc(notifications.createdAt))
      .limit(50);
  } catch (error) {
    console.error('List notifications failed:', error);
    throw new Error('Could not load notifications.', { cause: error });
  }
}

export async function markNotificationRead(userId: number, notificationId: number) {
  try {
    const [updated] = await db
      .update(notifications)
      .set({ isRead: true })
      .where(and(eq(notifications.id, notificationId), eq(notifications.userId, userId)))
      .returning();
    return updated ?? null;
  } catch (error) {
    console.error('Mark notification read failed:', error);
    throw new Error('Could not update notification.', { cause: error });
  }
}

export async function markAllNotificationsRead(userId: number) {
  try {
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(eq(notifications.userId, userId));
  } catch (error) {
    console.error('Mark all notifications read failed:', error);
    throw new Error('Could not update notifications.', { cause: error });
  }
}

// News Bookmarks
export async function listNewsBookmarks(userId: number) {
  try {
    return await db
      .select()
      .from(newsBookmarks)
      .where(eq(newsBookmarks.userId, userId))
      .orderBy(desc(newsBookmarks.createdAt));
  } catch (error) {
    console.error('List news bookmarks failed:', error);
    throw new Error('Could not load bookmarked articles.', { cause: error });
  }
}

export async function toggleNewsBookmark(
  userId: number,
  input: {
    articleId: string;
    title: string;
    source: string;
    publishedAt: string;
    url: string;
    category?: string;
    summary?: string;
  },
) {
  try {
    const [existing] = await db
      .select()
      .from(newsBookmarks)
      .where(and(eq(newsBookmarks.userId, userId), eq(newsBookmarks.articleId, input.articleId)));
    if (existing) {
      await db.delete(newsBookmarks).where(eq(newsBookmarks.id, existing.id));
      return { bookmarked: false };
    }
    const [created] = await db
      .insert(newsBookmarks)
      .values({
        userId,
        articleId: input.articleId,
        title: input.title,
        source: input.source,
        publishedAt: input.publishedAt,
        url: input.url,
        category: input.category ?? null,
        summary: input.summary ?? null,
      })
      .returning();
    return { bookmarked: true, bookmark: created };
  } catch (error) {
    console.error('Toggle news bookmark failed:', error);
    throw new Error('Could not update bookmark.', { cause: error });
  }
}

// Admin Operations
export async function getAdminDashboardData() {
  try {
    await ensureSubscriptionConfigs();
    const settings = await getPlatformSettings();

    const allUsers = await db
      .select({
        id: users.id,
        uid: users.uid,
        email: users.email,
        fullName: users.fullName,
        emailVerified: users.emailVerified,
        createdAt: users.createdAt,
        role: userRoles.role,
        status: userRoles.status,
        tier: subscriptions.tier,
        subStatus: subscriptions.status,
      })
      .from(users)
      .leftJoin(userRoles, eq(users.id, userRoles.userId))
      .leftJoin(subscriptions, eq(users.id, subscriptions.userId))
      .orderBy(desc(users.createdAt));

    const equityMap = await computeAllUsersEquityMap();

    const enrichedUsers = allUsers.map((u) => {
      const wallet = equityMap.get(u.id);
      const emailLower = u.email.trim().toLowerCase();
      const isOwnerAdmin =
        Boolean(settings.ownerAdminEmail) && emailLower === settings.ownerAdminEmail;
      const isDeveloper =
        !isOwnerAdmin && Boolean(settings.developerEmail) && emailLower === settings.developerEmail;
      return {
        ...u,
        availableBalance: wallet?.availableBalance ?? settings.defaultVirtualCapital,
        totalEquityValue: wallet?.totalEquityValue ?? settings.defaultVirtualCapital,
        tradesCount: wallet?.tradesCount ?? 0,
        isOwnerAdmin,
        isDeveloper,
        isDedicatedAdmin: isOwnerAdmin,
      };
    });

    const ownerAccountRegistered = enrichedUsers.some((u) => u.isOwnerAdmin);

    const [{ count: totalWatchlists }] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(watchlists);
    const [{ count: totalTransactions }] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(portfolioTransactions);
    const [{ count: totalJournal }] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(tradingJournal);
    const [{ count: totalNotes }] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(researchNotes);
    const [{ count: totalAlerts }] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(priceAlerts);
    const [{ count: totalPaperOrders }] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(paperOrders);
    const [{ volume: totalPaperVolume }] = await db
      .select({ volume: sql<string>`coalesce(sum(order_value), 0)` })
      .from(paperOrders)
      .where(eq(paperOrders.status, 'EXECUTED'));

    const logs = await db
      .select()
      .from(auditLogs)
      .orderBy(desc(auditLogs.createdAt))
      .limit(50);

    const tierConfigs = await db
      .select()
      .from(subscriptionConfigs)
      .orderBy(subscriptionConfigs.monthlyPriceInr);

    return {
      ownerAdminEmail: settings.ownerAdminEmail,
      developerEmail: settings.developerEmail,
      ownerAccountRegistered,
      dedicatedAdminEmail: settings.ownerAdminEmail,
      platformSettings: settings,
      users: enrichedUsers,
      stats: {
        totalUsers: enrichedUsers.length,
        activeUsers: enrichedUsers.filter((u) => u.status === 'active').length,
        totalWatchlists,
        totalTransactions,
        totalJournal,
        totalNotes,
        totalAlerts,
        totalPaperOrders,
        totalPaperVolume: Number(totalPaperVolume || 0),
      },
      logs,
      tierConfigs,
    };
  } catch (error) {
    console.error('Admin dashboard query failed:', error);
    throw new Error('Could not load admin telemetry.', { cause: error });
  }
}

export async function adminUpdateUserRoleAndStatus(
  actor: { id: number; email: string; role: string },
  targetUserId: number,
  updates: {
    role?: 'user' | 'developer' | 'admin' | 'super_admin';
    status?: 'active' | 'suspended';
    tier?: 'FREE' | 'PREMIUM' | 'ADVANCED';
  },
) {
  try {
    if (actor.role !== 'admin' && actor.role !== 'super_admin') {
      return { error: 'Only an Owner or Admin can modify user accounts.', status: 403 as const };
    }

    if (updates.role === 'super_admin' && actor.role !== 'super_admin') {
      return { error: 'Only the Super Admin Owner can assign Super Admin privileges.', status: 403 as const };
    }

    const [targetUser] = await db.select().from(users).where(eq(users.id, targetUserId));
    if (!targetUser) {
      return { error: 'Target user not found.', status: 404 as const };
    }

    const settings = await getPlatformSettings();
    const targetEmail = targetUser.email.trim().toLowerCase();

    if (settings.ownerAdminEmail && targetEmail === settings.ownerAdminEmail) {
      if (updates.role && updates.role !== 'super_admin') {
        return {
          error: 'The designated Owner Admin account cannot be demoted from Super Admin.',
          status: 403 as const,
        };
      }
      if (updates.status === 'suspended') {
        return {
          error: 'The designated Owner Admin account cannot be suspended.',
          status: 403 as const,
        };
      }
    }

    if (settings.developerEmail && targetEmail === settings.developerEmail) {
      if (updates.role && updates.role !== 'developer') {
        return {
          error: 'The registered Developer email stays bound to the developer role.',
          status: 403 as const,
        };
      }
    }

    let updatedRoleRecord = null;
    if (updates.role !== undefined || updates.status !== undefined) {
      const [updated] = await db
        .update(userRoles)
        .set({
          ...(updates.role !== undefined ? { role: updates.role } : {}),
          ...(updates.status !== undefined ? { status: updates.status } : {}),
          assignedBy: actor.email,
          updatedAt: new Date(),
        })
        .where(eq(userRoles.userId, targetUserId))
        .returning();

      if (!updated) {
        return { error: 'Target user role record not found.', status: 404 as const };
      }
      updatedRoleRecord = updated;
    }

    if (updates.tier !== undefined) {
      await db
        .update(subscriptions)
        .set({
          tier: updates.tier,
          notes: `Updated by admin ${actor.email}`,
          updatedAt: new Date(),
        })
        .where(eq(subscriptions.userId, targetUserId));
    }

    await db.insert(auditLogs).values({
      actorUserId: actor.id,
      actorEmail: actor.email,
      action: 'ADMIN_USER_UPDATE',
      targetType: 'users',
      targetId: String(targetUserId),
      details: JSON.stringify(updates),
    });

    return { updated: updatedRoleRecord ?? { userId: targetUserId, tier: updates.tier } };
  } catch (error) {
    console.error('Admin update user failed:', error);
    throw new Error('Could not update user role/status.', { cause: error });
  }
}

export async function adminResetUserVirtualWallet(
  actor: { id: number; email: string },
  targetUserId: number,
) {
  const [targetUser] = await db.select().from(users).where(eq(users.id, targetUserId));
  if (!targetUser) {
    return { error: 'Target user not found.', status: 404 as const };
  }

  const settings = await getPlatformSettings();
  const capitalStr = settings.defaultVirtualCapital.toFixed(2);

  await ensureVirtualWallet(targetUserId);

  await db.transaction(async (tx) => {
    await tx.delete(paperHoldings).where(eq(paperHoldings.userId, targetUserId));
    await tx.delete(paperOptionHoldings).where(eq(paperOptionHoldings.userId, targetUserId));
    await tx
      .update(virtualWallets)
      .set({
        startingCapital: capitalStr,
        availableBalance: capitalStr,
        totalRealizedPnl: '0.00',
        updatedAt: new Date(),
      })
      .where(eq(virtualWallets.userId, targetUserId));

    await tx.insert(notifications).values({
      userId: targetUserId,
      title: 'Virtual Wallet Reset by Administrator',
      message: `Your paper trading wallet was reset to ₹${settings.defaultVirtualCapital.toLocaleString('en-IN')} starting capital.`,
      category: 'SYSTEM',
    });

    await tx.insert(auditLogs).values({
      actorUserId: actor.id,
      actorEmail: actor.email,
      action: 'ADMIN_USER_WALLET_RESET',
      targetType: 'virtual_wallets',
      targetId: String(targetUserId),
      details: JSON.stringify({
        targetEmail: targetUser.email,
        resetCapital: settings.defaultVirtualCapital,
      }),
    });
  });

  return { reset: true, startingCapital: settings.defaultVirtualCapital };
}

export async function adminUpdateSubscriptionConfig(
  actor: { id: number; email: string },
  tier: string,
  updates: {
    monthlyPriceInr?: number;
    maxWatchlists?: number;
    maxWatchlistItems?: number;
    maxPortfolios?: number;
    maxAlerts?: number;
    aiQueriesPerDay?: number;
    advancedAnalytics?: boolean;
    isEnabled?: boolean;
  },
) {
  try {
    const [updated] = await db
      .update(subscriptionConfigs)
      .set({
        ...updates,
        updatedAt: new Date(),
      })
      .where(eq(subscriptionConfigs.tier, tier))
      .returning();

    if (!updated) return null;

    await db.insert(auditLogs).values({
      actorUserId: actor.id,
      actorEmail: actor.email,
      action: 'ADMIN_SUBSCRIPTION_CONFIG_UPDATE',
      targetType: 'subscription_configs',
      targetId: tier,
      details: JSON.stringify(updates),
    });

    return updated;
  } catch (error) {
    console.error('Admin update subscription config failed:', error);
    throw new Error('Could not update subscription tier configuration.', { cause: error });
  }
}

export async function writeAuditLog(entry: {
  actorUserId: number | null;
  actorEmail: string | null;
  action: string;
  targetType: string;
  targetId?: string;
  details?: string;
}) {
  try {
    await db.insert(auditLogs).values({
      actorUserId: entry.actorUserId,
      actorEmail: entry.actorEmail,
      action: entry.action,
      targetType: entry.targetType,
      targetId: entry.targetId ?? null,
      details: entry.details ?? null,
    });
  } catch (error) {
    console.error('Failed to write audit log:', error);
  }
}

export async function checkDatabaseHealth(): Promise<{ ok: boolean; latencyMs: number }> {
  const start = Date.now();
  try {
    await db.execute(sql`SELECT 1`);
    return { ok: true, latencyMs: Date.now() - start };
  } catch (error) {
    console.error('DB health check failed:', error);
    return { ok: false, latencyMs: Date.now() - start };
  }
}

// ============================================================================
// VIRTUAL WALLET & PAPER TRADING
// ============================================================================

const STARTING_VIRTUAL_CAPITAL = 1_000_000;

export async function ensureVirtualWallet(userId: number) {
  const settings = await getPlatformSettings();
  const capitalStr = settings.defaultVirtualCapital.toFixed(2);
  await db
    .insert(virtualWallets)
    .values({
      userId,
      startingCapital: capitalStr,
      availableBalance: capitalStr,
      totalRealizedPnl: '0.00',
      currency: 'INR',
    })
    .onConflictDoNothing({ target: virtualWallets.userId });

  const [wallet] = await db
    .select()
    .from(virtualWallets)
    .where(eq(virtualWallets.userId, userId));
  return wallet;
}

export async function getPaperPortfolioSummary(userId: number) {
  const wallet = await ensureVirtualWallet(userId);
  const [rawHoldings, rawOptionHoldings, rawFuturesHoldings, rawTopups] = await Promise.all([
    db
      .select()
      .from(paperHoldings)
      .where(eq(paperHoldings.userId, userId))
      .orderBy(desc(paperHoldings.totalInvested)),
    db
      .select()
      .from(paperOptionHoldings)
      .where(eq(paperOptionHoldings.userId, userId))
      .orderBy(desc(paperOptionHoldings.updatedAt)),
    db
      .select()
      .from(paperFuturesHoldings)
      .where(eq(paperFuturesHoldings.userId, userId))
      .orderBy(desc(paperFuturesHoldings.updatedAt)),
    db
      .select()
      .from(virtualWalletTopups)
      .where(eq(virtualWalletTopups.userId, userId))
      .orderBy(desc(virtualWalletTopups.createdAt))
      .limit(15),
  ]);

  const status = marketDataService.getProviderStatus(true);
  const priceSource: 'DEMO DATA' | 'DELAYED' | 'LIVE' = status.configured ? 'DELAYED' : 'DEMO DATA';

  let investedAmount = 0;
  let portfolioMarketValue = 0;
  let unrealizedPnl = 0;

  const valued = rawHoldings.map((h) => {
    const qty = Number(h.quantity);
    const avgBuyPrice = Number(h.avgBuyPrice);
    const totalInvested = Number(h.totalInvested);
    const realizedPnl = Number(h.realizedPnl);
    const quote = marketDataService.getPaperQuote(h.symbol);
    const currentPrice = quote?.price ?? avgBuyPrice;
    const currentValue = Number((qty * currentPrice).toFixed(2));
    const itemUnrealized = Number((currentValue - totalInvested).toFixed(2));
    const unrealizedPnlPct =
      totalInvested > 0 ? Number(((itemUnrealized / totalInvested) * 100).toFixed(2)) : 0;

    investedAmount += totalInvested;
    portfolioMarketValue += currentValue;
    unrealizedPnl += itemUnrealized;

    return {
      id: h.id,
      symbol: h.symbol,
      companyName: h.companyName,
      exchange: (h.exchange === 'BSE' ? 'BSE' : 'NSE') as 'NSE' | 'BSE',
      quantity: qty,
      avgBuyPrice,
      totalInvested,
      realizedPnl,
      currentPrice,
      currentValue,
      unrealizedPnl: itemUnrealized,
      unrealizedPnlPct,
      dayChangePct: quote?.changePercent ?? null,
      priceSource: quote?.priceSource ?? priceSource,
      allocationPct: 0,
    };
  });

  let optionsMarginUsed = 0;
  let optionsNetValue = 0;
  let optionsUnrealized = 0;

  const valuedOptions = rawOptionHoldings.map((oh) => {
    const qty = oh.quantity; // signed (+LONG, -SHORT)
    const absQty = Math.abs(qty);
    const avgPrice = Number(oh.avgPrice);
    const marginBlocked = Number(oh.marginBlocked);
    const strikePrice = Number(oh.strikePrice);
    const optionType = (oh.optionType === 'PE' ? 'PE' : 'CE') as 'CE' | 'PE';
    const contract = marketDataService.getOptionContract(
      oh.underlying,
      oh.expiry,
      strikePrice,
      optionType,
    );
    const currentPrice = contract?.ltp ?? avgPrice;
    const isLong = qty > 0;
    const itemUnrealized = Number(
      (isLong ? (currentPrice - avgPrice) * absQty : (avgPrice - currentPrice) * absQty).toFixed(2),
    );
    const basis = isLong ? avgPrice * absQty : marginBlocked;
    const currentValue = Number((isLong ? currentPrice * absQty : marginBlocked + itemUnrealized).toFixed(2));
    const unrealizedPnlPct = basis > 0 ? Number(((itemUnrealized / basis) * 100).toFixed(2)) : 0;

    optionsMarginUsed += basis;
    optionsNetValue += currentValue;
    optionsUnrealized += itemUnrealized;

    return {
      id: oh.id,
      contractSymbol: oh.contractSymbol,
      underlying: oh.underlying,
      expiry: oh.expiry,
      strikePrice,
      optionType,
      lotSize: oh.lotSize,
      quantity: qty,
      lots: Math.round(absQty / Math.max(1, oh.lotSize)),
      positionSide: (isLong ? 'LONG' : 'SHORT') as 'LONG' | 'SHORT',
      avgPrice,
      currentPrice,
      marginBlocked: Number(basis.toFixed(2)),
      currentValue,
      unrealizedPnl: itemUnrealized,
      unrealizedPnlPct,
      realizedPnl: Number(oh.realizedPnl),
      priceSource: (contract?.priceSource ?? priceSource) as 'DEMO DATA' | 'DELAYED' | 'LIVE',
    };
  });

  let futuresMarginUsed = 0;
  let futuresNetValue = 0;
  let futuresUnrealized = 0;

  const valuedFutures = rawFuturesHoldings.map((fh) => {
    const qty = fh.quantity; // signed (+LONG, -SHORT)
    const absQty = Math.abs(qty);
    const avgPrice = Number(fh.avgPrice);
    const marginBlocked = Number(fh.marginBlocked);
    const contract = marketDataService.getFuturesContract(fh.underlying, fh.expiry);
    const currentPrice = contract?.futuresPrice ?? avgPrice;
    const isLong = qty > 0;
    const itemUnrealized = Number(
      (isLong ? (currentPrice - avgPrice) * absQty : (avgPrice - currentPrice) * absQty).toFixed(2),
    );
    const currentValue = Number((marginBlocked + itemUnrealized).toFixed(2));
    const unrealizedPnlPct =
      marginBlocked > 0 ? Number(((itemUnrealized / marginBlocked) * 100).toFixed(2)) : 0;

    futuresMarginUsed += marginBlocked;
    futuresNetValue += currentValue;
    futuresUnrealized += itemUnrealized;

    return {
      id: fh.id,
      contractSymbol: fh.contractSymbol,
      underlying: fh.underlying,
      expiry: fh.expiry,
      lotSize: fh.lotSize,
      quantity: qty,
      lots: Math.round(absQty / Math.max(1, fh.lotSize)),
      positionSide: (isLong ? 'LONG' : 'SHORT') as 'LONG' | 'SHORT',
      avgPrice,
      currentPrice,
      marginBlocked: Number(marginBlocked.toFixed(2)),
      unrealizedPnl: itemUnrealized,
      unrealizedPnlPct,
      realizedPnl: Number(fh.realizedPnl),
      priceSource: (contract?.priceSource ?? priceSource) as 'DEMO DATA' | 'DELAYED' | 'LIVE',
    };
  });

  const combinedAssetValue = portfolioMarketValue + optionsNetValue + futuresNetValue;
  for (const item of valued) {
    item.allocationPct =
      combinedAssetValue > 0
        ? Number(((item.currentValue / combinedAssetValue) * 100).toFixed(2))
        : 0;
  }

  const startingCapital = Number(wallet.startingCapital);
  const availableBalance = Number(wallet.availableBalance);
  const realizedPnl = Number(wallet.totalRealizedPnl);
  const totalInvestedAll = Number((investedAmount + optionsMarginUsed + futuresMarginUsed).toFixed(2));
  const totalUnrealizedAll = Number((unrealizedPnl + optionsUnrealized + futuresUnrealized).toFixed(2));
  const totalEquityValue = Number((availableBalance + combinedAssetValue).toFixed(2));
  const totalPnl = Number((totalEquityValue - startingCapital).toFixed(2));
  const totalReturnPct =
    startingCapital > 0 ? Number(((totalPnl / startingCapital) * 100).toFixed(2)) : 0;

  return {
    wallet: {
      id: wallet.id,
      startingCapital,
      availableBalance,
      investedAmount: totalInvestedAll,
      portfolioMarketValue: Number(combinedAssetValue.toFixed(2)),
      totalEquityValue,
      unrealizedPnl: totalUnrealizedAll,
      realizedPnl: Number(realizedPnl.toFixed(2)),
      totalPnl,
      totalReturnPct,
      optionsMarginUsed: Number(optionsMarginUsed.toFixed(2)),
      optionsNetValue: Number(optionsNetValue.toFixed(2)),
      futuresMarginUsed: Number(futuresMarginUsed.toFixed(2)),
      futuresUnrealizedPnl: Number(futuresUnrealized.toFixed(2)),
      currency: wallet.currency,
      priceSource,
    },
    holdings: valued,
    optionHoldings: valuedOptions,
    futuresHoldings: valuedFutures,
    recentTopUps: rawTopups.map((t) => ({
      id: t.id,
      amount: Number(t.amount),
      balanceAfter: Number(t.balanceAfter),
      note: t.note,
      createdAt: t.createdAt.toISOString(),
    })),
  };
}

export async function addVirtualPracticeFunds(userId: number, amount: number, note?: string) {
  if (!Number.isFinite(amount) || amount < 1000 || amount > 10_000_000) {
    return {
      error: 'Virtual practice top-up must be between ₹1,000 and ₹1,00,00,000.',
      status: 400 as const,
    };
  }

  const roundedAmount = Number(amount.toFixed(2));
  await ensureVirtualWallet(userId);

  await db.transaction(async (tx) => {
    const [lockedWallet] = await tx
      .select()
      .from(virtualWallets)
      .where(eq(virtualWallets.userId, userId))
      .for('update');

    const nextAvailable = Number((Number(lockedWallet.availableBalance) + roundedAmount).toFixed(2));
    const nextStarting = Number((Number(lockedWallet.startingCapital) + roundedAmount).toFixed(2));

    await tx
      .update(virtualWallets)
      .set({
        availableBalance: nextAvailable.toFixed(2),
        startingCapital: nextStarting.toFixed(2),
        updatedAt: new Date(),
      })
      .where(eq(virtualWallets.id, lockedWallet.id));

    await tx.insert(virtualWalletTopups).values({
      userId,
      amount: roundedAmount.toFixed(2),
      balanceAfter: nextAvailable.toFixed(2),
      note: note?.trim() || 'Virtual practice cash added',
    });

    await tx.insert(notifications).values({
      userId,
      title: 'Virtual Practice Funds Added',
      message: `Added ₹${roundedAmount.toLocaleString('en-IN')} fake practice money to your virtual wallet. Available cash: ₹${nextAvailable.toLocaleString('en-IN')}.`,
      category: 'PORTFOLIO',
    });
  });

  const summary = await getPaperPortfolioSummary(userId);
  return { addedAmount: roundedAmount, ...summary };
}

export async function listPaperOrders(userId: number) {
  const rows = await db
    .select()
    .from(paperOrders)
    .where(eq(paperOrders.userId, userId))
    .orderBy(desc(paperOrders.executedAt), desc(paperOrders.id))
    .limit(200);

  return rows.map((r) => ({
    id: r.id,
    symbol: r.symbol,
    companyName: r.companyName,
    exchange: (r.exchange === 'BSE' ? 'BSE' : 'NSE') as 'NSE' | 'BSE',
    side: (r.side === 'SELL' ? 'SELL' : 'BUY') as 'BUY' | 'SELL',
    orderType: r.orderType,
    productType: (r.productType === 'MIS' ? 'MIS' : 'CNC') as 'CNC' | 'MIS',
    limitPrice: r.limitPrice !== null ? Number(r.limitPrice) : null,
    triggerPrice: r.triggerPrice !== null ? Number(r.triggerPrice) : null,
    targetPrice: r.targetPrice !== null ? Number(r.targetPrice) : null,
    charges: Number(r.charges || 0),
    quantity: Number(r.quantity),
    executionPrice: Number(r.executionPrice),
    orderValue: Number(r.orderValue),
    realizedPnl: r.realizedPnl !== null ? Number(r.realizedPnl) : null,
    status: (r.status === 'PENDING' || r.status === 'CANCELLED' || r.status === 'REJECTED'
      ? r.status
      : 'EXECUTED') as 'EXECUTED' | 'PENDING' | 'CANCELLED' | 'REJECTED',
    priceSource: r.priceSource,
    rejectionReason: r.rejectionReason,
    notes: r.notes,
    executedAt: r.executedAt.toISOString(),
  }));
}

export async function listPaperOptionOrders(userId: number) {
  const rows = await db
    .select()
    .from(paperOptionOrders)
    .where(eq(paperOptionOrders.userId, userId))
    .orderBy(desc(paperOptionOrders.executedAt), desc(paperOptionOrders.id))
    .limit(200);

  return rows.map((r) => ({
    id: r.id,
    contractSymbol: r.contractSymbol,
    underlying: r.underlying,
    expiry: r.expiry,
    strikePrice: Number(r.strikePrice),
    optionType: (r.optionType === 'PE' ? 'PE' : 'CE') as 'CE' | 'PE',
    lotSize: r.lotSize,
    side: (r.side === 'SELL' ? 'SELL' : 'BUY') as 'BUY' | 'SELL',
    lots: r.lots,
    quantity: r.quantity,
    executionPrice: Number(r.executionPrice),
    premiumValue: Number(r.premiumValue),
    marginImpact: Number(r.marginImpact),
    realizedPnl: r.realizedPnl !== null ? Number(r.realizedPnl) : null,
    status: (r.status === 'REJECTED' ? 'REJECTED' : 'EXECUTED') as 'EXECUTED' | 'REJECTED',
    priceSource: r.priceSource,
    rejectionReason: r.rejectionReason,
    notes: r.notes,
    executedAt: r.executedAt.toISOString(),
  }));
}

export async function executePaperOrder(
  userId: number,
  input: {
    symbol: string;
    exchange: 'NSE' | 'BSE';
    side: 'BUY' | 'SELL';
    quantity: number;
    orderType?: EquityOrderType;
    productType?: EquityProductType;
    limitPrice?: number | null;
    triggerPrice?: number | null;
    targetPrice?: number | null;
    notes?: string;
  },
) {
  const settings = await getPlatformSettings();
  if (!settings.paperTradingEnabled) {
    return {
      error: 'Paper trading execution is currently paused by the platform administrator.',
      status: 403 as const,
    };
  }

  const quote = marketDataService.getPaperQuote(input.symbol);
  if (!quote) {
    return { error: 'Stock symbol not found in supported NSE/BSE directory.', status: 404 as const };
  }
  if (!quote.exchanges.includes(input.exchange)) {
    return { error: `${quote.symbol} is not listed on ${input.exchange}.`, status: 400 as const };
  }

  const qty = Number(input.quantity);
  if (!Number.isFinite(qty) || qty <= 0) {
    return { error: 'Order quantity must be greater than zero.', status: 400 as const };
  }

  const orderType: EquityOrderType = input.orderType ?? 'MARKET';
  const productType: EquityProductType = input.productType ?? 'CNC';
  const limitPrice = input.limitPrice && input.limitPrice > 0 ? Number(input.limitPrice) : null;
  const triggerPrice =
    input.triggerPrice && input.triggerPrice > 0 ? Number(input.triggerPrice) : null;
  const targetPrice =
    input.targetPrice && input.targetPrice > 0 ? Number(input.targetPrice) : null;

  if ((orderType === 'LIMIT' || orderType === 'SL') && !limitPrice) {
    return { error: `Limit price is required for ${orderType} orders.`, status: 400 as const };
  }
  if ((orderType === 'SL' || orderType === 'SL-M') && !triggerPrice) {
    return { error: `Trigger price is required for ${orderType} orders.`, status: 400 as const };
  }

  // Determine whether the order executes immediately against current LTP or rests as PENDING
  let shouldExecuteNow = true;
  if (orderType === 'LIMIT' && limitPrice !== null) {
    shouldExecuteNow = input.side === 'BUY' ? quote.price <= limitPrice : quote.price >= limitPrice;
  } else if ((orderType === 'SL' || orderType === 'SL-M') && triggerPrice !== null) {
    shouldExecuteNow =
      input.side === 'BUY' ? quote.price >= triggerPrice : quote.price <= triggerPrice;
  }

  const intendedPrice =
    orderType === 'LIMIT' && limitPrice !== null
      ? shouldExecuteNow
        ? quote.price
        : limitPrice
      : orderType === 'SL' && limitPrice !== null
        ? limitPrice
        : orderType === 'SL-M' && triggerPrice !== null
          ? triggerPrice
          : quote.price;

  const estOrderValue = Number((qty * intendedPrice).toFixed(2));
  const estCharges = calculateEquityCharges({
    side: input.side,
    productType,
    quantity: qty,
    price: intendedPrice,
  });

  // Ensure wallet row exists before starting lock transaction
  await ensureVirtualWallet(userId);

  if (!shouldExecuteNow) {
    const [pendingOrder] = await db
      .insert(paperOrders)
      .values({
        userId,
        symbol: quote.symbol,
        companyName: quote.companyName,
        exchange: input.exchange,
        side: input.side,
        orderType,
        productType,
        limitPrice: limitPrice !== null ? limitPrice.toFixed(4) : null,
        triggerPrice: triggerPrice !== null ? triggerPrice.toFixed(4) : null,
        targetPrice: targetPrice !== null ? targetPrice.toFixed(4) : null,
        charges: estCharges.totalCharges.toFixed(2),
        quantity: qty.toFixed(4),
        executionPrice: intendedPrice.toFixed(4),
        orderValue: estOrderValue.toFixed(2),
        status: 'PENDING',
        priceSource: quote.priceSource,
        notes: input.notes ?? null,
      })
      .returning();

    await db.insert(notifications).values({
      userId,
      title: `Pending ${orderType} Order Placed: ${quote.symbol}`,
      message: `${input.side} ${qty} ${quote.symbol} (${productType}) queued at ₹${intendedPrice.toLocaleString('en-IN')}. Current LTP is ₹${quote.price.toLocaleString('en-IN')}.`,
      category: 'PORTFOLIO',
    });

    const summary = await getPaperPortfolioSummary(userId);
    const orders = await listPaperOrders(userId);
    return {
      order: orders.find((o) => o.id === pendingOrder.id) ?? orders[0],
      wallet: summary.wallet,
      holdings: summary.holdings,
      optionHoldings: summary.optionHoldings,
    };
  }

  const executionPrice = quote.price;
  const orderValue = Number((qty * executionPrice).toFixed(2));
  const charges = calculateEquityCharges({
    side: input.side,
    productType,
    quantity: qty,
    price: executionPrice,
  });

  const txResult = await db.transaction(async (tx) => {
    const [lockedWallet] = await tx
      .select()
      .from(virtualWallets)
      .where(eq(virtualWallets.userId, userId))
      .for('update');

    const currentBalance = Number(lockedWallet.availableBalance);
    const currentWalletRealized = Number(lockedWallet.totalRealizedPnl);

    const [existingHolding] = await tx
      .select()
      .from(paperHoldings)
      .where(
        and(
          eq(paperHoldings.userId, userId),
          eq(paperHoldings.symbol, quote.symbol),
          eq(paperHoldings.exchange, input.exchange),
        ),
      )
      .for('update');

    if (input.side === 'BUY') {
      const totalDebit = Number((orderValue + charges.totalCharges).toFixed(2));
      if (currentBalance < totalDebit) {
        const [rejectedOrder] = await tx
          .insert(paperOrders)
          .values({
            userId,
            symbol: quote.symbol,
            companyName: quote.companyName,
            exchange: input.exchange,
            side: 'BUY',
            orderType,
            productType,
            limitPrice: limitPrice !== null ? limitPrice.toFixed(4) : null,
            triggerPrice: triggerPrice !== null ? triggerPrice.toFixed(4) : null,
            targetPrice: targetPrice !== null ? targetPrice.toFixed(4) : null,
            charges: charges.totalCharges.toFixed(2),
            quantity: qty.toFixed(4),
            executionPrice: executionPrice.toFixed(4),
            orderValue: orderValue.toFixed(2),
            status: 'REJECTED',
            priceSource: quote.priceSource,
            rejectionReason: `Insufficient virtual balance (Required ₹${totalDebit.toLocaleString('en-IN')} incl. charges, Available ₹${currentBalance.toLocaleString('en-IN')}).`,
            notes: input.notes ?? null,
          })
          .returning();

        return {
          ok: false as const,
          status: 400 as const,
          error: rejectedOrder.rejectionReason!,
        };
      }

      const nextBalance = Number((currentBalance - totalDebit).toFixed(2));
      await tx
        .update(virtualWallets)
        .set({
          availableBalance: nextBalance.toFixed(2),
          updatedAt: new Date(),
        })
        .where(eq(virtualWallets.id, lockedWallet.id));

      if (existingHolding) {
        const oldQty = Number(existingHolding.quantity);
        const oldInvested = Number(existingHolding.totalInvested);
        const nextQty = oldQty + qty;
        const nextInvested = Number((oldInvested + orderValue).toFixed(2));
        const nextAvgPrice = Number((nextInvested / nextQty).toFixed(4));

        await tx
          .update(paperHoldings)
          .set({
            quantity: nextQty.toFixed(4),
            avgBuyPrice: nextAvgPrice.toFixed(4),
            totalInvested: nextInvested.toFixed(2),
            updatedAt: new Date(),
          })
          .where(eq(paperHoldings.id, existingHolding.id));
      } else {
        await tx.insert(paperHoldings).values({
          userId,
          symbol: quote.symbol,
          companyName: quote.companyName,
          exchange: input.exchange,
          quantity: qty.toFixed(4),
          avgBuyPrice: executionPrice.toFixed(4),
          totalInvested: orderValue.toFixed(2),
          realizedPnl: '0.00',
        });
      }

      const [order] = await tx
        .insert(paperOrders)
        .values({
          userId,
          symbol: quote.symbol,
          companyName: quote.companyName,
          exchange: input.exchange,
          side: 'BUY',
          orderType,
          productType,
          limitPrice: limitPrice !== null ? limitPrice.toFixed(4) : null,
          triggerPrice: triggerPrice !== null ? triggerPrice.toFixed(4) : null,
          targetPrice: targetPrice !== null ? targetPrice.toFixed(4) : null,
          charges: charges.totalCharges.toFixed(2),
          quantity: qty.toFixed(4),
          executionPrice: executionPrice.toFixed(4),
          orderValue: orderValue.toFixed(2),
          status: 'EXECUTED',
          priceSource: quote.priceSource,
          notes: input.notes ?? null,
        })
        .returning();

      await tx.insert(paperTrades).values({
        orderId: order.id,
        userId,
        symbol: quote.symbol,
        companyName: quote.companyName,
        exchange: input.exchange,
        side: 'BUY',
        quantity: qty.toFixed(4),
        price: executionPrice.toFixed(4),
        tradeValue: orderValue.toFixed(2),
        priceSource: quote.priceSource,
      });

      await tx.insert(notifications).values({
        userId,
        title: `Paper BUY Executed: ${quote.symbol}`,
        message: `Bought ${qty} shares of ${quote.symbol} (${input.exchange}, ${productType}) at ₹${executionPrice.toLocaleString('en-IN')} · Charges ₹${charges.totalCharges.toFixed(2)}.`,
        category: 'PORTFOLIO',
      });

      return { ok: true as const, orderId: order.id };
    }

    // SELL validation & execution
    const ownedQty = existingHolding ? Number(existingHolding.quantity) : 0;
    if (!existingHolding || ownedQty < qty) {
      const [rejectedOrder] = await tx
        .insert(paperOrders)
        .values({
          userId,
          symbol: quote.symbol,
          companyName: quote.companyName,
          exchange: input.exchange,
          side: 'SELL',
          orderType,
          productType,
          limitPrice: limitPrice !== null ? limitPrice.toFixed(4) : null,
          triggerPrice: triggerPrice !== null ? triggerPrice.toFixed(4) : null,
          targetPrice: targetPrice !== null ? targetPrice.toFixed(4) : null,
          charges: charges.totalCharges.toFixed(2),
          quantity: qty.toFixed(4),
          executionPrice: executionPrice.toFixed(4),
          orderValue: orderValue.toFixed(2),
          status: 'REJECTED',
          priceSource: quote.priceSource,
          rejectionReason: `Insufficient shares owned for ${quote.symbol} (${input.exchange}). Owned: ${ownedQty}, Requested: ${qty}.`,
          notes: input.notes ?? null,
        })
        .returning();

      return {
        ok: false as const,
        status: 400 as const,
        error: rejectedOrder.rejectionReason!,
      };
    }

    const avgBuy = Number(existingHolding.avgBuyPrice);
    const costRemoved = Number((qty * avgBuy).toFixed(2));
    const netProceeds = Number((orderValue - charges.totalCharges).toFixed(2));
    const tradeRealizedPnl = Number((netProceeds - costRemoved).toFixed(2));
    const nextBalance = Number((currentBalance + netProceeds).toFixed(2));
    const nextWalletRealized = Number((currentWalletRealized + tradeRealizedPnl).toFixed(2));

    await tx
      .update(virtualWallets)
      .set({
        availableBalance: nextBalance.toFixed(2),
        totalRealizedPnl: nextWalletRealized.toFixed(2),
        updatedAt: new Date(),
      })
      .where(eq(virtualWallets.id, lockedWallet.id));

    const remainingQty = Number((ownedQty - qty).toFixed(4));
    if (remainingQty <= 0.0001) {
      await tx.delete(paperHoldings).where(eq(paperHoldings.id, existingHolding.id));
    } else {
      const remainingInvested = Math.max(
        0,
        Number((Number(existingHolding.totalInvested) - costRemoved).toFixed(2)),
      );
      const holdingRealized = Number((Number(existingHolding.realizedPnl) + tradeRealizedPnl).toFixed(2));
      await tx
        .update(paperHoldings)
        .set({
          quantity: remainingQty.toFixed(4),
          totalInvested: remainingInvested.toFixed(2),
          realizedPnl: holdingRealized.toFixed(2),
          updatedAt: new Date(),
        })
        .where(eq(paperHoldings.id, existingHolding.id));
    }

    const [order] = await tx
      .insert(paperOrders)
      .values({
        userId,
        symbol: quote.symbol,
        companyName: quote.companyName,
        exchange: input.exchange,
        side: 'SELL',
        orderType,
        productType,
        limitPrice: limitPrice !== null ? limitPrice.toFixed(4) : null,
        triggerPrice: triggerPrice !== null ? triggerPrice.toFixed(4) : null,
        targetPrice: targetPrice !== null ? targetPrice.toFixed(4) : null,
        charges: charges.totalCharges.toFixed(2),
        quantity: qty.toFixed(4),
        executionPrice: executionPrice.toFixed(4),
        orderValue: orderValue.toFixed(2),
        realizedPnl: tradeRealizedPnl.toFixed(2),
        status: 'EXECUTED',
        priceSource: quote.priceSource,
        notes: input.notes ?? null,
      })
      .returning();

    await tx.insert(paperTrades).values({
      orderId: order.id,
      userId,
      symbol: quote.symbol,
      companyName: quote.companyName,
      exchange: input.exchange,
      side: 'SELL',
      quantity: qty.toFixed(4),
      price: executionPrice.toFixed(4),
      tradeValue: orderValue.toFixed(2),
      realizedPnl: tradeRealizedPnl.toFixed(2),
      priceSource: quote.priceSource,
    });

    await tx.insert(notifications).values({
      userId,
      title: `Paper SELL Executed: ${quote.symbol}`,
      message: `Sold ${qty} shares of ${quote.symbol} (${input.exchange}, ${productType}) at ₹${executionPrice.toLocaleString('en-IN')}. Net Realized P&L: ${tradeRealizedPnl >= 0 ? '+' : ''}₹${tradeRealizedPnl.toLocaleString('en-IN')}.`,
      category: 'PORTFOLIO',
    });

    return { ok: true as const, orderId: order.id };
  });

  if (!txResult.ok) {
    return { error: txResult.error, status: txResult.status };
  }

  // Refresh portfolio summary and sync active competition snapshots
  const summary = await getPaperPortfolioSummary(userId);
  const activeEntries = await db
    .select()
    .from(competitionParticipants)
    .where(and(eq(competitionParticipants.userId, userId), eq(competitionParticipants.status, 'ACTIVE')));

  for (const entry of activeEntries) {
    const baseline = Number(entry.baselinePortfolioValue) || STARTING_VIRTUAL_CAPITAL;
    const returnPct =
      baseline > 0 ? ((summary.wallet.totalEquityValue - baseline) / baseline) * 100 : 0;
    await db
      .update(competitionParticipants)
      .set({
        lastPortfolioValue: summary.wallet.totalEquityValue.toFixed(2),
        returnPct: returnPct.toFixed(4),
        tradesCount: entry.tradesCount + 1,
      })
      .where(eq(competitionParticipants.id, entry.id));
  }

  const orders = await listPaperOrders(userId);
  const executedOrder = orders.find((o) => o.id === txResult.orderId) ?? orders[0];
  return {
    order: executedOrder,
    wallet: summary.wallet,
    holdings: summary.holdings,
    optionHoldings: summary.optionHoldings,
  };
}

export async function modifyPaperOrder(
  userId: number,
  orderId: number,
  updates: {
    quantity?: number;
    limitPrice?: number | null;
    triggerPrice?: number | null;
    targetPrice?: number | null;
  },
) {
  const [existing] = await db
    .select()
    .from(paperOrders)
    .where(and(eq(paperOrders.id, orderId), eq(paperOrders.userId, userId)));
  if (!existing) return { error: 'Order not found.', status: 404 as const };
  if (existing.status !== 'PENDING') {
    return { error: 'Only PENDING orders can be modified.', status: 400 as const };
  }

  const nextQty = updates.quantity ?? Number(existing.quantity);
  const nextLimit =
    updates.limitPrice !== undefined
      ? updates.limitPrice
      : existing.limitPrice !== null
        ? Number(existing.limitPrice)
        : null;
  const nextTrigger =
    updates.triggerPrice !== undefined
      ? updates.triggerPrice
      : existing.triggerPrice !== null
        ? Number(existing.triggerPrice)
        : null;
  const nextTarget =
    updates.targetPrice !== undefined
      ? updates.targetPrice
      : existing.targetPrice !== null
        ? Number(existing.targetPrice)
        : null;

  const refPrice = nextLimit ?? nextTrigger ?? Number(existing.executionPrice);
  const nextValue = Number((nextQty * refPrice).toFixed(2));
  const estCharges = calculateEquityCharges({
    side: existing.side === 'SELL' ? 'SELL' : 'BUY',
    productType: existing.productType === 'MIS' ? 'MIS' : 'CNC',
    quantity: nextQty,
    price: refPrice,
  });

  await db
    .update(paperOrders)
    .set({
      quantity: nextQty.toFixed(4),
      limitPrice: nextLimit !== null ? nextLimit.toFixed(4) : null,
      triggerPrice: nextTrigger !== null ? nextTrigger.toFixed(4) : null,
      targetPrice: nextTarget !== null ? nextTarget.toFixed(4) : null,
      executionPrice: refPrice.toFixed(4),
      orderValue: nextValue.toFixed(2),
      charges: estCharges.totalCharges.toFixed(2),
    })
    .where(and(eq(paperOrders.id, orderId), eq(paperOrders.userId, userId)));

  const orders = await listPaperOrders(userId);
  return { order: orders.find((o) => o.id === orderId) };
}

export async function cancelPaperOrder(userId: number, orderId: number) {
  const [existing] = await db
    .select()
    .from(paperOrders)
    .where(and(eq(paperOrders.id, orderId), eq(paperOrders.userId, userId)));
  if (!existing) return { error: 'Order not found.', status: 404 as const };
  if (existing.status !== 'PENDING') {
    return { error: 'Only PENDING orders can be cancelled.', status: 400 as const };
  }

  await db
    .update(paperOrders)
    .set({ status: 'CANCELLED', rejectionReason: 'Cancelled by user' })
    .where(and(eq(paperOrders.id, orderId), eq(paperOrders.userId, userId)));

  await db.insert(notifications).values({
    userId,
    title: `Order Cancelled: ${existing.symbol}`,
    message: `Cancelled pending ${existing.side} ${Number(existing.quantity)} ${existing.symbol} (${existing.orderType}) order.`,
    category: 'PORTFOLIO',
  });

  const orders = await listPaperOrders(userId);
  return { order: orders.find((o) => o.id === orderId) };
}

export async function simulateExecutePendingOrder(userId: number, orderId: number) {
  const [existing] = await db
    .select()
    .from(paperOrders)
    .where(and(eq(paperOrders.id, orderId), eq(paperOrders.userId, userId)));
  if (!existing) return { error: 'Order not found.', status: 404 as const };
  if (existing.status !== 'PENDING') {
    return { error: 'Order is no longer pending.', status: 400 as const };
  }

  await db
    .update(paperOrders)
    .set({ status: 'CANCELLED', rejectionReason: 'Filled via simulated trigger' })
    .where(and(eq(paperOrders.id, orderId), eq(paperOrders.userId, userId)));

  return executePaperOrder(userId, {
    symbol: existing.symbol,
    exchange: existing.exchange === 'BSE' ? 'BSE' : 'NSE',
    side: existing.side === 'SELL' ? 'SELL' : 'BUY',
    quantity: Number(existing.quantity),
    orderType: 'MARKET',
    productType: existing.productType === 'MIS' ? 'MIS' : 'CNC',
    targetPrice: existing.targetPrice !== null ? Number(existing.targetPrice) : null,
    notes: `${existing.orderType} simulated fill (#${orderId}) ${existing.notes || ''}`.trim(),
  });
}

export async function evaluatePendingOrdersForUser(userId: number): Promise<number> {
  const pendingRows = await db
    .select()
    .from(paperOrders)
    .where(and(eq(paperOrders.userId, userId), eq(paperOrders.status, 'PENDING')));

  if (!pendingRows.length) return 0;

  let filledCount = 0;
  for (const row of pendingRows) {
    const quote = marketDataService.getPaperQuote(row.symbol);
    if (!quote) continue;

    const ltp = quote.price;
    const isBuy = row.side === 'BUY';
    const limitPrice = row.limitPrice !== null ? Number(row.limitPrice) : null;
    const triggerPrice = row.triggerPrice !== null ? Number(row.triggerPrice) : null;

    let shouldFill = false;
    if (row.orderType === 'LIMIT' && limitPrice !== null) {
      shouldFill = isBuy ? ltp <= limitPrice : ltp >= limitPrice;
    } else if ((row.orderType === 'SL' || row.orderType === 'SL-M') && triggerPrice !== null) {
      shouldFill = isBuy ? ltp >= triggerPrice : ltp <= triggerPrice;
    }

    if (!shouldFill) continue;
    try {
      const res = await simulateExecutePendingOrder(userId, row.id);
      if (res && !('error' in res)) {
        filledCount += 1;
      }
    } catch {
      // Skip failing fills silently during live polling
    }
  }
  return filledCount;
}

export async function resetOwnVirtualWallet(userId: number) {
  const settings = await getPlatformSettings();
  const capitalStr = settings.defaultVirtualCapital.toFixed(2);
  await ensureVirtualWallet(userId);

  await db.transaction(async (tx) => {
    await tx.delete(paperHoldings).where(eq(paperHoldings.userId, userId));
    await tx.delete(paperOptionHoldings).where(eq(paperOptionHoldings.userId, userId));
    await tx.delete(paperFuturesHoldings).where(eq(paperFuturesHoldings.userId, userId));
    await tx
      .update(paperOrders)
      .set({ status: 'CANCELLED', rejectionReason: 'Portfolio reset by user' })
      .where(and(eq(paperOrders.userId, userId), eq(paperOrders.status, 'PENDING')));
    await tx
      .update(virtualWallets)
      .set({
        startingCapital: capitalStr,
        availableBalance: capitalStr,
        totalRealizedPnl: '0.00',
        updatedAt: new Date(),
      })
      .where(eq(virtualWallets.userId, userId));
    await tx.insert(notifications).values({
      userId,
      title: 'Virtual Portfolio Reset',
      message: `Your virtual trading wallet was reset to ₹${settings.defaultVirtualCapital.toLocaleString('en-IN')} starting capital.`,
      category: 'PORTFOLIO',
    });
  });

  const summary = await getPaperPortfolioSummary(userId);
  return { reset: true, startingCapital: settings.defaultVirtualCapital, ...summary };
}

export async function executePaperOptionOrder(
  userId: number,
  input: {
    underlying: string;
    expiry: string;
    strikePrice: number;
    optionType: 'CE' | 'PE';
    side: 'BUY' | 'SELL';
    lots: number;
    notes?: string;
  },
) {
  const settings = await getPlatformSettings();
  if (!settings.paperTradingEnabled) {
    return {
      error: 'Paper trading execution is currently paused by the platform administrator.',
      status: 403 as const,
    };
  }

  const contract = marketDataService.getOptionContract(
    input.underlying,
    input.expiry,
    input.strikePrice,
    input.optionType,
  );
  if (!contract) {
    return { error: 'Option contract not found for selected underlying, expiry, and strike.', status: 404 as const };
  }

  const lots = Math.floor(Number(input.lots));
  if (!Number.isInteger(lots) || lots <= 0 || lots > 500) {
    return { error: 'Lots must be a whole number between 1 and 500.', status: 400 as const };
  }

  const qty = lots * contract.lotSize;
  const execPrice = contract.ltp;
  const premiumValue = Number((qty * execPrice).toFixed(2));
  const fullShortMargin = Number((contract.marginPerLot * lots).toFixed(2));

  await ensureVirtualWallet(userId);

  const txResult = await db.transaction(async (tx) => {
    const [lockedWallet] = await tx
      .select()
      .from(virtualWallets)
      .where(eq(virtualWallets.userId, userId))
      .for('update');

    const currentBalance = Number(lockedWallet.availableBalance);
    const currentWalletRealized = Number(lockedWallet.totalRealizedPnl);

    const [existing] = await tx
      .select()
      .from(paperOptionHoldings)
      .where(
        and(
          eq(paperOptionHoldings.userId, userId),
          eq(paperOptionHoldings.contractSymbol, contract.contractSymbol),
        ),
      )
      .for('update');

    const existingQty = existing ? existing.quantity : 0; // +LONG, -SHORT
    const existingAvg = existing ? Number(existing.avgPrice) : 0;
    const existingMargin = existing ? Number(existing.marginBlocked) : 0;
    const signedOrderQty = input.side === 'BUY' ? qty : -qty;
    const nextSignedQty = existingQty + signedOrderQty;

    let cashDelta = 0; // positive adds to cash, negative deducts from cash
    let realizedTradePnl = 0;
    let marginImpact = 0;
    let nextMarginBlocked = 0;
    let nextAvgPrice = execPrice;

    if (existingQty === 0) {
      // Fresh position: Long BUY costs premium; Short SELL blocks collateral margin
      if (input.side === 'BUY') {
        cashDelta = -premiumValue;
        marginImpact = premiumValue;
        nextMarginBlocked = premiumValue;
      } else {
        cashDelta = -fullShortMargin;
        marginImpact = fullShortMargin;
        nextMarginBlocked = fullShortMargin;
      }
      nextAvgPrice = execPrice;
    } else if ((existingQty > 0 && input.side === 'BUY') || (existingQty < 0 && input.side === 'SELL')) {
      // Adding to same direction
      const prevAbs = Math.abs(existingQty);
      const nextAbs = Math.abs(nextSignedQty);
      nextAvgPrice = Number(((prevAbs * existingAvg + qty * execPrice) / nextAbs).toFixed(2));
      if (input.side === 'BUY') {
        cashDelta = -premiumValue;
        marginImpact = premiumValue;
        nextMarginBlocked = Number((existingMargin + premiumValue).toFixed(2));
      } else {
        cashDelta = -fullShortMargin;
        marginImpact = fullShortMargin;
        nextMarginBlocked = Number((existingMargin + fullShortMargin).toFixed(2));
      }
    } else {
      // Closing or reversing existing position
      const prevAbs = Math.abs(existingQty);
      const closeQty = Math.min(prevAbs, qty);
      const openExcessQty = qty - closeQty;
      const closeRatio = closeQty / prevAbs;
      const releasedMargin = Number((existingMargin * closeRatio).toFixed(2));

      if (existingQty > 0 && input.side === 'SELL') {
        // Closing Long
        const closeCost = Number((closeQty * existingAvg).toFixed(2));
        const closeProceeds = Number((closeQty * execPrice).toFixed(2));
        realizedTradePnl = Number((closeProceeds - closeCost).toFixed(2));
        cashDelta += closeProceeds;
        if (openExcessQty > 0) {
          const excessLots = openExcessQty / contract.lotSize;
          const excessMargin = Number((contract.marginPerLot * excessLots).toFixed(2));
          cashDelta -= excessMargin;
          nextMarginBlocked = excessMargin;
          nextAvgPrice = execPrice;
          marginImpact = excessMargin;
        } else {
          nextMarginBlocked = Math.max(0, Number((existingMargin - releasedMargin).toFixed(2)));
          nextAvgPrice = existingAvg;
          marginImpact = -releasedMargin;
        }
      } else {
        // Covering Short (existingQty < 0 && BUY)
        realizedTradePnl = Number(((existingAvg - execPrice) * closeQty).toFixed(2));
        cashDelta += releasedMargin + realizedTradePnl;
        if (openExcessQty > 0) {
          const excessPremium = Number((openExcessQty * execPrice).toFixed(2));
          cashDelta -= excessPremium;
          nextMarginBlocked = excessPremium;
          nextAvgPrice = execPrice;
          marginImpact = excessPremium;
        } else {
          nextMarginBlocked = Math.max(0, Number((existingMargin - releasedMargin).toFixed(2)));
          nextAvgPrice = existingAvg;
          marginImpact = -releasedMargin;
        }
      }
    }

    const nextBalance = Number((currentBalance + cashDelta).toFixed(2));
    if (nextBalance < 0) {
      const requiredExtra = Math.abs(cashDelta);
      const [rejected] = await tx
        .insert(paperOptionOrders)
        .values({
          userId,
          contractSymbol: contract.contractSymbol,
          underlying: contract.underlying,
          expiry: contract.expiry,
          strikePrice: contract.strikePrice.toFixed(2),
          optionType: contract.optionType,
          lotSize: contract.lotSize,
          side: input.side,
          lots,
          quantity: qty,
          executionPrice: execPrice.toFixed(2),
          premiumValue: premiumValue.toFixed(2),
          marginImpact: requiredExtra.toFixed(2),
          status: 'REJECTED',
          priceSource: contract.priceSource,
          rejectionReason: `Insufficient virtual margin (Required ₹${requiredExtra.toLocaleString('en-IN')}, Available ₹${currentBalance.toLocaleString('en-IN')}). Add virtual practice funds to continue.`,
          notes: input.notes ?? null,
        })
        .returning();
      return { ok: false as const, status: 400 as const, error: rejected.rejectionReason! };
    }

    const nextWalletRealized = Number((currentWalletRealized + realizedTradePnl).toFixed(2));
    await tx
      .update(virtualWallets)
      .set({
        availableBalance: nextBalance.toFixed(2),
        totalRealizedPnl: nextWalletRealized.toFixed(2),
        updatedAt: new Date(),
      })
      .where(eq(virtualWallets.id, lockedWallet.id));

    if (nextSignedQty === 0) {
      if (existing) {
        await tx.delete(paperOptionHoldings).where(eq(paperOptionHoldings.id, existing.id));
      }
    } else if (existing) {
      await tx
        .update(paperOptionHoldings)
        .set({
          quantity: nextSignedQty,
          avgPrice: nextAvgPrice.toFixed(2),
          marginBlocked: nextMarginBlocked.toFixed(2),
          realizedPnl: Number((Number(existing.realizedPnl) + realizedTradePnl).toFixed(2)).toFixed(2),
          updatedAt: new Date(),
        })
        .where(eq(paperOptionHoldings.id, existing.id));
    } else {
      await tx.insert(paperOptionHoldings).values({
        userId,
        contractSymbol: contract.contractSymbol,
        underlying: contract.underlying,
        expiry: contract.expiry,
        strikePrice: contract.strikePrice.toFixed(2),
        optionType: contract.optionType,
        lotSize: contract.lotSize,
        quantity: nextSignedQty,
        avgPrice: nextAvgPrice.toFixed(2),
        marginBlocked: nextMarginBlocked.toFixed(2),
        realizedPnl: '0.00',
      });
    }

    const [createdOrder] = await tx
      .insert(paperOptionOrders)
      .values({
        userId,
        contractSymbol: contract.contractSymbol,
        underlying: contract.underlying,
        expiry: contract.expiry,
        strikePrice: contract.strikePrice.toFixed(2),
        optionType: contract.optionType,
        lotSize: contract.lotSize,
        side: input.side,
        lots,
        quantity: qty,
        executionPrice: execPrice.toFixed(2),
        premiumValue: premiumValue.toFixed(2),
        marginImpact: marginImpact.toFixed(2),
        realizedPnl: realizedTradePnl !== 0 ? realizedTradePnl.toFixed(2) : null,
        status: 'EXECUTED',
        priceSource: contract.priceSource,
        notes: input.notes ?? null,
      })
      .returning();

    await tx.insert(notifications).values({
      userId,
      title: `Option ${input.side} Executed: ${contract.contractSymbol}`,
      message: `${input.side} ${lots} lot(s) (${qty} qty) at ₹${execPrice.toLocaleString('en-IN')} (${contract.priceSource}).`,
      category: 'PORTFOLIO',
    });

    return { ok: true as const, orderId: createdOrder.id };
  });

  if (!txResult.ok) {
    return { error: txResult.error, status: txResult.status };
  }

  const summary = await getPaperPortfolioSummary(userId);
  const activeEntries = await db
    .select()
    .from(competitionParticipants)
    .where(and(eq(competitionParticipants.userId, userId), eq(competitionParticipants.status, 'ACTIVE')));

  for (const entry of activeEntries) {
    const baseline = Number(entry.baselinePortfolioValue) || STARTING_VIRTUAL_CAPITAL;
    const returnPct =
      baseline > 0 ? ((summary.wallet.totalEquityValue - baseline) / baseline) * 100 : 0;
    await db
      .update(competitionParticipants)
      .set({
        lastPortfolioValue: summary.wallet.totalEquityValue.toFixed(2),
        returnPct: returnPct.toFixed(4),
        tradesCount: entry.tradesCount + 1,
      })
      .where(eq(competitionParticipants.id, entry.id));
  }

  const optionOrders = await listPaperOptionOrders(userId);
  const executedOrder = optionOrders.find((o) => o.id === txResult.orderId) ?? optionOrders[0];
  return {
    order: executedOrder,
    wallet: summary.wallet,
    holdings: summary.holdings,
    optionHoldings: summary.optionHoldings,
    futuresHoldings: summary.futuresHoldings,
  };
}

export async function listPaperFuturesOrders(userId: number) {
  const rows = await db
    .select()
    .from(paperFuturesOrders)
    .where(eq(paperFuturesOrders.userId, userId))
    .orderBy(desc(paperFuturesOrders.executedAt), desc(paperFuturesOrders.id))
    .limit(200);

  return rows.map((r) => ({
    id: r.id,
    contractSymbol: r.contractSymbol,
    underlying: r.underlying,
    expiry: r.expiry,
    lotSize: r.lotSize,
    side: (r.side === 'SELL' ? 'SELL' : 'BUY') as 'BUY' | 'SELL',
    lots: r.lots,
    quantity: r.quantity,
    executionPrice: Number(r.executionPrice),
    contractValue: Number(r.contractValue),
    marginImpact: Number(r.marginImpact),
    realizedPnl: r.realizedPnl !== null ? Number(r.realizedPnl) : null,
    status: (r.status === 'REJECTED' ? 'REJECTED' : 'EXECUTED') as 'EXECUTED' | 'REJECTED',
    priceSource: r.priceSource,
    rejectionReason: r.rejectionReason,
    notes: r.notes,
    executedAt: r.executedAt.toISOString(),
  }));
}

export async function executePaperFuturesOrder(
  userId: number,
  input: {
    underlying: string;
    expiry: string;
    side: 'BUY' | 'SELL';
    lots: number;
    notes?: string;
  },
) {
  const settings = await getPlatformSettings();
  if (!settings.paperTradingEnabled) {
    return {
      error: 'Paper trading execution is currently paused by the platform administrator.',
      status: 403 as const,
    };
  }

  const contract = marketDataService.getFuturesContract(input.underlying, input.expiry);
  if (!contract) {
    return { error: 'Futures contract not found for selected underlying and expiry.', status: 404 as const };
  }

  const lots = Math.floor(Number(input.lots));
  if (!Number.isInteger(lots) || lots <= 0 || lots > 200) {
    return { error: 'Lots must be a whole number between 1 and 200.', status: 400 as const };
  }

  const qty = lots * contract.lotSize;
  const execPrice = contract.futuresPrice;
  const contractValue = Number((qty * execPrice).toFixed(2));
  const fullMargin = Number((contract.marginPerLot * lots).toFixed(2));

  await ensureVirtualWallet(userId);

  const txResult = await db.transaction(async (tx) => {
    const [lockedWallet] = await tx
      .select()
      .from(virtualWallets)
      .where(eq(virtualWallets.userId, userId))
      .for('update');

    const currentBalance = Number(lockedWallet.availableBalance);
    const currentWalletRealized = Number(lockedWallet.totalRealizedPnl);

    const [existing] = await tx
      .select()
      .from(paperFuturesHoldings)
      .where(
        and(
          eq(paperFuturesHoldings.userId, userId),
          eq(paperFuturesHoldings.contractSymbol, contract.contractSymbol),
        ),
      )
      .for('update');

    const existingQty = existing ? existing.quantity : 0;
    const existingAvg = existing ? Number(existing.avgPrice) : 0;
    const existingMargin = existing ? Number(existing.marginBlocked) : 0;
    const signedOrderQty = input.side === 'BUY' ? qty : -qty;
    const nextSignedQty = existingQty + signedOrderQty;

    let cashDelta = 0;
    let realizedTradePnl = 0;
    let marginImpact = 0;
    let nextMarginBlocked = 0;
    let nextAvgPrice = execPrice;

    if (existingQty === 0) {
      cashDelta = -fullMargin;
      marginImpact = fullMargin;
      nextMarginBlocked = fullMargin;
      nextAvgPrice = execPrice;
    } else if ((existingQty > 0 && input.side === 'BUY') || (existingQty < 0 && input.side === 'SELL')) {
      const prevAbs = Math.abs(existingQty);
      const nextAbs = Math.abs(nextSignedQty);
      nextAvgPrice = Number(((prevAbs * existingAvg + qty * execPrice) / nextAbs).toFixed(2));
      cashDelta = -fullMargin;
      marginImpact = fullMargin;
      nextMarginBlocked = Number((existingMargin + fullMargin).toFixed(2));
    } else {
      const prevAbs = Math.abs(existingQty);
      const closeQty = Math.min(prevAbs, qty);
      const openExcessQty = qty - closeQty;
      const closeRatio = closeQty / prevAbs;
      const releasedMargin = Number((existingMargin * closeRatio).toFixed(2));

      if (existingQty > 0) {
        realizedTradePnl = Number(((execPrice - existingAvg) * closeQty).toFixed(2));
      } else {
        realizedTradePnl = Number(((existingAvg - execPrice) * closeQty).toFixed(2));
      }
      cashDelta += releasedMargin + realizedTradePnl;

      if (openExcessQty > 0) {
        const excessLots = openExcessQty / contract.lotSize;
        const excessMargin = Number((contract.marginPerLot * excessLots).toFixed(2));
        cashDelta -= excessMargin;
        nextMarginBlocked = excessMargin;
        nextAvgPrice = execPrice;
        marginImpact = excessMargin;
      } else {
        nextMarginBlocked = Math.max(0, Number((existingMargin - releasedMargin).toFixed(2)));
        nextAvgPrice = existingAvg;
        marginImpact = -releasedMargin;
      }
    }

    const nextBalance = Number((currentBalance + cashDelta).toFixed(2));
    if (nextBalance < 0) {
      const requiredExtra = Math.abs(cashDelta);
      const [rejected] = await tx
        .insert(paperFuturesOrders)
        .values({
          userId,
          contractSymbol: contract.contractSymbol,
          underlying: contract.underlying,
          expiry: contract.expiry,
          lotSize: contract.lotSize,
          side: input.side,
          lots,
          quantity: qty,
          executionPrice: execPrice.toFixed(2),
          contractValue: contractValue.toFixed(2),
          marginImpact: requiredExtra.toFixed(2),
          status: 'REJECTED',
          priceSource: contract.priceSource,
          rejectionReason: `Insufficient virtual margin (Required ₹${requiredExtra.toLocaleString('en-IN')}, Available ₹${currentBalance.toLocaleString('en-IN')}). Add virtual practice funds to continue.`,
          notes: input.notes ?? null,
        })
        .returning();
      return { ok: false as const, status: 400 as const, error: rejected.rejectionReason! };
    }

    const nextWalletRealized = Number((currentWalletRealized + realizedTradePnl).toFixed(2));
    await tx
      .update(virtualWallets)
      .set({
        availableBalance: nextBalance.toFixed(2),
        totalRealizedPnl: nextWalletRealized.toFixed(2),
        updatedAt: new Date(),
      })
      .where(eq(virtualWallets.id, lockedWallet.id));

    if (nextSignedQty === 0) {
      if (existing) {
        await tx.delete(paperFuturesHoldings).where(eq(paperFuturesHoldings.id, existing.id));
      }
    } else if (existing) {
      await tx
        .update(paperFuturesHoldings)
        .set({
          quantity: nextSignedQty,
          avgPrice: nextAvgPrice.toFixed(2),
          marginBlocked: nextMarginBlocked.toFixed(2),
          realizedPnl: Number((Number(existing.realizedPnl) + realizedTradePnl).toFixed(2)).toFixed(2),
          updatedAt: new Date(),
        })
        .where(eq(paperFuturesHoldings.id, existing.id));
    } else {
      await tx.insert(paperFuturesHoldings).values({
        userId,
        contractSymbol: contract.contractSymbol,
        underlying: contract.underlying,
        expiry: contract.expiry,
        lotSize: contract.lotSize,
        quantity: nextSignedQty,
        avgPrice: nextAvgPrice.toFixed(2),
        marginBlocked: nextMarginBlocked.toFixed(2),
        realizedPnl: '0.00',
      });
    }

    const [createdOrder] = await tx
      .insert(paperFuturesOrders)
      .values({
        userId,
        contractSymbol: contract.contractSymbol,
        underlying: contract.underlying,
        expiry: contract.expiry,
        lotSize: contract.lotSize,
        side: input.side,
        lots,
        quantity: qty,
        executionPrice: execPrice.toFixed(2),
        contractValue: contractValue.toFixed(2),
        marginImpact: marginImpact.toFixed(2),
        realizedPnl: realizedTradePnl !== 0 ? realizedTradePnl.toFixed(2) : null,
        status: 'EXECUTED',
        priceSource: contract.priceSource,
        notes: input.notes ?? null,
      })
      .returning();

    await tx.insert(notifications).values({
      userId,
      title: `Futures ${input.side} Executed: ${contract.contractSymbol}`,
      message: `${input.side} ${lots} lot(s) (${qty} qty) at ₹${execPrice.toLocaleString('en-IN')} (${contract.priceSource}).`,
      category: 'PORTFOLIO',
    });

    return { ok: true as const, orderId: createdOrder.id };
  });

  if (!txResult.ok) {
    return { error: txResult.error, status: txResult.status };
  }

  const summary = await getPaperPortfolioSummary(userId);
  const futuresOrders = await listPaperFuturesOrders(userId);
  const executedOrder = futuresOrders.find((o) => o.id === txResult.orderId) ?? futuresOrders[0];
  return {
    order: executedOrder,
    wallet: summary.wallet,
    holdings: summary.holdings,
    optionHoldings: summary.optionHoldings,
    futuresHoldings: summary.futuresHoldings,
  };
}

export async function executePaperOptionStrategyBasket(
  userId: number,
  input: {
    underlying: string;
    expiry: string;
    strategyName?: string;
    legs: Array<{
      side: 'BUY' | 'SELL';
      optionType: 'CE' | 'PE';
      strikePrice: number;
      lots: number;
    }>;
  },
) {
  const settings = await getPlatformSettings();
  if (!settings.paperTradingEnabled) {
    return {
      error: 'Paper trading execution is currently paused by the platform administrator.',
      status: 403 as const,
    };
  }

  const resolvedLegs = input.legs.map((leg) => {
    const contract = marketDataService.getOptionContract(
      input.underlying,
      input.expiry,
      leg.strikePrice,
      leg.optionType,
    );
    return { leg, contract };
  });

  const missing = resolvedLegs.find((r) => !r.contract);
  if (missing) {
    return {
      error: 'One or more strategy legs have an invalid strike or expiry.',
      status: 400 as const,
    };
  }

  // Hedge margin benefit: if basket contains BOTH BUY and SELL legs, reduce short-leg collateral by 45%
  const hasBuy = resolvedLegs.some((r) => r.leg.side === 'BUY');
  const hasSell = resolvedLegs.some((r) => r.leg.side === 'SELL');
  const shortMarginFactor = hasBuy && hasSell ? 0.55 : 1.0;

  let totalRequiredCash = 0;
  for (const r of resolvedLegs) {
    const c = r.contract!;
    const qty = r.leg.lots * c.lotSize;
    if (r.leg.side === 'BUY') {
      totalRequiredCash += qty * c.ltp;
    } else {
      totalRequiredCash += c.marginPerLot * r.leg.lots * shortMarginFactor;
    }
  }
  totalRequiredCash = Number(totalRequiredCash.toFixed(2));

  await ensureVirtualWallet(userId);

  const txResult = await db.transaction(async (tx) => {
    const [lockedWallet] = await tx
      .select()
      .from(virtualWallets)
      .where(eq(virtualWallets.userId, userId))
      .for('update');

    const currentBalance = Number(lockedWallet.availableBalance);
    if (currentBalance < totalRequiredCash) {
      return {
        ok: false as const,
        status: 400 as const,
        error: `Insufficient virtual margin for strategy (Required ₹${totalRequiredCash.toLocaleString('en-IN')}, Available ₹${currentBalance.toLocaleString('en-IN')}).`,
      };
    }

    const nextBalance = Number((currentBalance - totalRequiredCash).toFixed(2));
    await tx
      .update(virtualWallets)
      .set({ availableBalance: nextBalance.toFixed(2), updatedAt: new Date() })
      .where(eq(virtualWallets.id, lockedWallet.id));

    const label = input.strategyName || `${input.underlying} Multi-Leg Strategy`;
    for (const r of resolvedLegs) {
      const c = r.contract!;
      const qty = r.leg.lots * c.lotSize;
      const signedQty = r.leg.side === 'BUY' ? qty : -qty;
      const premiumValue = Number((qty * c.ltp).toFixed(2));
      const legMargin =
        r.leg.side === 'BUY'
          ? premiumValue
          : Number((c.marginPerLot * r.leg.lots * shortMarginFactor).toFixed(2));

      const [existing] = await tx
        .select()
        .from(paperOptionHoldings)
        .where(
          and(
            eq(paperOptionHoldings.userId, userId),
            eq(paperOptionHoldings.contractSymbol, c.contractSymbol),
          ),
        )
        .for('update');

      if (existing) {
        const nextQty = existing.quantity + signedQty;
        if (nextQty === 0) {
          await tx.delete(paperOptionHoldings).where(eq(paperOptionHoldings.id, existing.id));
        } else {
          const prevAbs = Math.abs(existing.quantity);
          const nextAvg = Number(
            ((prevAbs * Number(existing.avgPrice) + qty * c.ltp) / Math.abs(nextQty)).toFixed(2),
          );
          await tx
            .update(paperOptionHoldings)
            .set({
              quantity: nextQty,
              avgPrice: nextAvg.toFixed(2),
              marginBlocked: Number((Number(existing.marginBlocked) + legMargin).toFixed(2)).toFixed(2),
              updatedAt: new Date(),
            })
            .where(eq(paperOptionHoldings.id, existing.id));
        }
      } else {
        await tx.insert(paperOptionHoldings).values({
          userId,
          contractSymbol: c.contractSymbol,
          underlying: c.underlying,
          expiry: c.expiry,
          strikePrice: c.strikePrice.toFixed(2),
          optionType: c.optionType,
          lotSize: c.lotSize,
          quantity: signedQty,
          avgPrice: c.ltp.toFixed(2),
          marginBlocked: legMargin.toFixed(2),
          realizedPnl: '0.00',
        });
      }

      await tx.insert(paperOptionOrders).values({
        userId,
        contractSymbol: c.contractSymbol,
        underlying: c.underlying,
        expiry: c.expiry,
        strikePrice: c.strikePrice.toFixed(2),
        optionType: c.optionType,
        lotSize: c.lotSize,
        side: r.leg.side,
        lots: r.leg.lots,
        quantity: qty,
        executionPrice: c.ltp.toFixed(2),
        premiumValue: premiumValue.toFixed(2),
        marginImpact: legMargin.toFixed(2),
        status: 'EXECUTED',
        priceSource: c.priceSource,
        notes: `${label}${hasBuy && hasSell ? ' (Hedged SPAN)' : ''}`,
      });
    }

    await tx.insert(notifications).values({
      userId,
      title: `Strategy Executed: ${label}`,
      message: `${resolvedLegs.length} leg(s) placed on ${input.underlying}. Margin used: ₹${totalRequiredCash.toLocaleString('en-IN')}.`,
      category: 'PORTFOLIO',
    });

    return { ok: true as const, marginUsed: totalRequiredCash, hedged: hasBuy && hasSell };
  });

  if (!txResult.ok) {
    return { error: txResult.error, status: txResult.status };
  }

  const summary = await getPaperPortfolioSummary(userId);
  return {
    executedLegs: resolvedLegs.length,
    marginUsed: txResult.marginUsed,
    hedged: txResult.hedged,
    wallet: summary.wallet,
    holdings: summary.holdings,
    optionHoldings: summary.optionHoldings,
    futuresHoldings: summary.futuresHoldings,
  };
}

// ============================================================================
// TRADING ACADEMY PROGRESS
// ============================================================================

export async function listAcademyProgress(userId: number) {
  const rows = await db
    .select()
    .from(academyProgress)
    .where(eq(academyProgress.userId, userId));

  return rows.map((r) => ({
    id: r.id,
    lessonSlug: r.lessonSlug,
    moduleCategory: r.moduleCategory,
    completed: r.completed,
    quizScore: r.quizScore,
    quizTotal: r.quizTotal,
    bestScorePct: r.bestScorePct,
    completedAt: r.completedAt ? r.completedAt.toISOString() : null,
  }));
}

export async function saveAcademyLessonResult(
  userId: number,
  input: {
    lessonSlug: string;
    moduleCategory: string;
    quizScore: number;
    quizTotal: number;
    completed: boolean;
  },
) {
  const scorePct =
    input.quizTotal > 0 ? Math.round((input.quizScore / input.quizTotal) * 100) : 100;

  const [existing] = await db
    .select()
    .from(academyProgress)
    .where(
      and(
        eq(academyProgress.userId, userId),
        eq(academyProgress.lessonSlug, input.lessonSlug),
      ),
    );

  if (existing) {
    const nextCompleted = existing.completed || input.completed;
    const nextBest = Math.max(existing.bestScorePct, scorePct);
    const [updated] = await db
      .update(academyProgress)
      .set({
        completed: nextCompleted,
        quizScore: input.quizScore,
        quizTotal: input.quizTotal,
        bestScorePct: nextBest,
        completedAt: existing.completedAt ?? (nextCompleted ? new Date() : null),
        updatedAt: new Date(),
      })
      .where(eq(academyProgress.id, existing.id))
      .returning();

    return {
      id: updated.id,
      lessonSlug: updated.lessonSlug,
      moduleCategory: updated.moduleCategory,
      completed: updated.completed,
      quizScore: updated.quizScore,
      quizTotal: updated.quizTotal,
      bestScorePct: updated.bestScorePct,
      completedAt: updated.completedAt ? updated.completedAt.toISOString() : null,
    };
  }

  const [created] = await db
    .insert(academyProgress)
    .values({
      userId,
      lessonSlug: input.lessonSlug,
      moduleCategory: input.moduleCategory,
      completed: input.completed,
      quizScore: input.quizScore,
      quizTotal: input.quizTotal,
      bestScorePct: scorePct,
      completedAt: input.completed ? new Date() : null,
    })
    .returning();

  return {
    id: created.id,
    lessonSlug: created.lessonSlug,
    moduleCategory: created.moduleCategory,
    completed: created.completed,
    quizScore: created.quizScore,
    quizTotal: created.quizTotal,
    bestScorePct: created.bestScorePct,
    completedAt: created.completedAt ? created.completedAt.toISOString() : null,
  };
}

// ============================================================================
// LEADERBOARD & COMPETITIONS / CHALLENGES
// ============================================================================

const DEFAULT_COMPETITIONS = [
  {
    slug: 'weekly-nifty-sprint-2026-w51',
    title: 'Weekly NSE Large-Cap Sprint',
    cadence: 'WEEKLY',
    description:
      '7-day virtual equity challenge focused on disciplined entries across NIFTY 50 & BSE SENSEX constituents with ₹10,00,000 paper capital.',
    startingCapital: '1000000.00',
    status: 'ACTIVE',
    startDate: '2026-12-14',
    endDate: '2026-12-21',
    rules:
      'Rankings are determined by total portfolio return percentage (%). Only NSE & BSE listed equities supported in the Paper Trading terminal qualify.',
  },
  {
    slug: 'monthly-indian-equity-cup-dec-2026',
    title: 'Monthly Indian Equity Championship',
    cadence: 'MONTHLY',
    description:
      'Full-month virtual portfolio challenge rewarding consistent risk-adjusted returns and disciplined position sizing.',
    startingCapital: '1000000.00',
    status: 'ACTIVE',
    startDate: '2026-12-01',
    endDate: '2026-12-31',
    rules:
      'All participants start from their current paper portfolio baseline at join time. Ranks update live as holdings and closed P&L move.',
  },
  {
    slug: 'weekly-midcap-momentum-2026-w50',
    title: 'Weekly Midcap & Tech Challenge (Archive)',
    cadence: 'WEEKLY',
    description:
      'Completed weekly paper trading round covering IT, capital market infrastructure, and midcap movers.',
    startingCapital: '1000000.00',
    status: 'COMPLETED',
    startDate: '2026-12-07',
    endDate: '2026-12-13',
    rules: 'Historical completed round preserved for competition participation tracking.',
  },
];

let competitionsSeeded = false;

export async function ensureDefaultCompetitions() {
  if (competitionsSeeded) return;
  for (const comp of DEFAULT_COMPETITIONS) {
    await db
      .insert(competitions)
      .values(comp)
      .onConflictDoNothing({ target: competitions.slug });
  }
  competitionsSeeded = true;
}

async function computeAllUsersEquityMap() {
  const wallets = await db.select().from(virtualWallets);
  const allProfiles = await db.select().from(profiles);
  const allHoldings = await db.select().from(paperHoldings);
  const allOptionHoldings = await db.select().from(paperOptionHoldings);
  const [orderCounts, optionOrderCounts] = await Promise.all([
    db
      .select({
        userId: paperOrders.userId,
        count: sql<number>`count(*)::int`,
      })
      .from(paperOrders)
      .where(eq(paperOrders.status, 'EXECUTED'))
      .groupBy(paperOrders.userId),
    db
      .select({
        userId: paperOptionOrders.userId,
        count: sql<number>`count(*)::int`,
      })
      .from(paperOptionOrders)
      .where(eq(paperOptionOrders.status, 'EXECUTED'))
      .groupBy(paperOptionOrders.userId),
  ]);

  const profileMap = new Map(allProfiles.map((p) => [p.userId, p.displayName || 'Trader']));
  const countMap = new Map<number, number>();
  for (const o of orderCounts) countMap.set(o.userId, (countMap.get(o.userId) || 0) + o.count);
  for (const o of optionOrderCounts) countMap.set(o.userId, (countMap.get(o.userId) || 0) + o.count);

  const holdingsByUser = new Map<number, typeof allHoldings>();
  for (const h of allHoldings) {
    const arr = holdingsByUser.get(h.userId) || [];
    arr.push(h);
    holdingsByUser.set(h.userId, arr);
  }

  const optionsByUser = new Map<number, typeof allOptionHoldings>();
  for (const oh of allOptionHoldings) {
    const arr = optionsByUser.get(oh.userId) || [];
    arr.push(oh);
    optionsByUser.set(oh.userId, arr);
  }

  const map = new Map<
    number,
    {
      userId: number;
      displayName: string;
      startingCapital: number;
      availableBalance: number;
      investedAmount: number;
      portfolioMarketValue: number;
      totalEquityValue: number;
      realizedPnl: number;
      unrealizedPnl: number;
      totalPnl: number;
      returnPct: number;
      tradesCount: number;
    }
  >();

  for (const w of wallets) {
    const userHoldings = holdingsByUser.get(w.userId) || [];
    const userOptions = optionsByUser.get(w.userId) || [];
    let invested = 0;
    let marketValue = 0;
    for (const h of userHoldings) {
      const qty = Number(h.quantity);
      const quote = marketDataService.getPaperQuote(h.symbol);
      const px = quote?.price ?? Number(h.avgBuyPrice);
      invested += Number(h.totalInvested);
      marketValue += qty * px;
    }

    for (const oh of userOptions) {
      const qty = oh.quantity;
      const absQty = Math.abs(qty);
      const avgPrice = Number(oh.avgPrice);
      const marginBlocked = Number(oh.marginBlocked);
      const contract = marketDataService.getOptionContract(
        oh.underlying,
        oh.expiry,
        Number(oh.strikePrice),
        oh.optionType === 'PE' ? 'PE' : 'CE',
      );
      const px = contract?.ltp ?? avgPrice;
      if (qty > 0) {
        invested += avgPrice * absQty;
        marketValue += px * absQty;
      } else {
        const shortUnrealized = (avgPrice - px) * absQty;
        invested += marginBlocked;
        marketValue += marginBlocked + shortUnrealized;
      }
    }

    const startingCapital = Number(w.startingCapital);
    const availableBalance = Number(w.availableBalance);
    const realizedPnl = Number(w.totalRealizedPnl);
    const unrealizedPnl = marketValue - invested;
    const totalEquityValue = availableBalance + marketValue;
    const totalPnl = totalEquityValue - startingCapital;
    const returnPct = startingCapital > 0 ? (totalPnl / startingCapital) * 100 : 0;

    map.set(w.userId, {
      userId: w.userId,
      displayName: profileMap.get(w.userId) || `Trader #${w.userId}`,
      startingCapital,
      availableBalance: Number(availableBalance.toFixed(2)),
      investedAmount: Number(invested.toFixed(2)),
      portfolioMarketValue: Number(marketValue.toFixed(2)),
      totalEquityValue: Number(totalEquityValue.toFixed(2)),
      realizedPnl: Number(realizedPnl.toFixed(2)),
      unrealizedPnl: Number(unrealizedPnl.toFixed(2)),
      totalPnl: Number(totalPnl.toFixed(2)),
      returnPct: Number(returnPct.toFixed(2)),
      tradesCount: countMap.get(w.userId) || 0,
    });
  }

  return map;
}

export async function getGlobalLeaderboard(currentUserId: number | null) {
  if (currentUserId) {
    await ensureVirtualWallet(currentUserId);
  }
  const equityMap = await computeAllUsersEquityMap();
  const rows = Array.from(equityMap.values()).sort((a, b) => {
    if (b.returnPct !== a.returnPct) return b.returnPct - a.returnPct;
    if (b.totalEquityValue !== a.totalEquityValue) return b.totalEquityValue - a.totalEquityValue;
    return b.tradesCount - a.tradesCount;
  });

  return rows.map((r, idx) => ({
    rank: idx + 1,
    userId: r.userId,
    displayName: r.displayName,
    totalEquityValue: r.totalEquityValue,
    investedAmount: r.investedAmount,
    availableBalance: r.availableBalance,
    realizedPnl: r.realizedPnl,
    unrealizedPnl: r.unrealizedPnl,
    totalPnl: r.totalPnl,
    returnPct: r.returnPct,
    tradesCount: r.tradesCount,
    isCurrentUser: currentUserId === r.userId,
  }));
}

export async function listCompetitionsWithStandings(currentUserId: number | null) {
  await ensureDefaultCompetitions();
  if (currentUserId) {
    await ensureVirtualWallet(currentUserId);
  }

  const allComps = await db
    .select()
    .from(competitions)
    .orderBy(desc(competitions.startDate));
  const compIds = allComps.map((c) => c.id);
  const participants =
    compIds.length > 0
      ? await db
          .select()
          .from(competitionParticipants)
          .where(inArray(competitionParticipants.competitionId, compIds))
      : [];

  const equityMap = await computeAllUsersEquityMap();

  return allComps.map((c) => {
    const compEntries = participants.filter((p) => p.competitionId === c.id);
    const ranked = compEntries
      .map((entry) => {
        const live = equityMap.get(entry.userId);
        const baseline = Number(entry.baselinePortfolioValue) || Number(c.startingCapital);
        const currentPortfolioValue =
          c.status === 'ACTIVE' && live
            ? live.totalEquityValue
            : Number(entry.lastPortfolioValue);
        const returnPct =
          c.status === 'ACTIVE' && baseline > 0
            ? Number((((currentPortfolioValue - baseline) / baseline) * 100).toFixed(2))
            : Number(Number(entry.returnPct).toFixed(2));
        const tradesCount = live ? live.tradesCount : entry.tradesCount;

        return {
          userId: entry.userId,
          displayName: entry.displayName,
          joinedAt: entry.joinedAt.toISOString(),
          baselinePortfolioValue: baseline,
          currentPortfolioValue: Number(currentPortfolioValue.toFixed(2)),
          returnPct,
          tradesCount,
          isCurrentUser: currentUserId === entry.userId,
        };
      })
      .sort((a, b) => b.returnPct - a.returnPct)
      .map((item, idx) => ({
        rank: idx + 1,
        ...item,
      }));

    const myStanding = ranked.find((r) => r.isCurrentUser) ?? null;

    return {
      id: c.id,
      slug: c.slug,
      title: c.title,
      cadence: (c.cadence === 'MONTHLY' ? 'MONTHLY' : 'WEEKLY') as 'WEEKLY' | 'MONTHLY',
      description: c.description,
      startingCapital: Number(c.startingCapital),
      status: c.status as 'ACTIVE' | 'UPCOMING' | 'COMPLETED',
      startDate: c.startDate,
      endDate: c.endDate,
      rules: c.rules,
      participantCount: ranked.length,
      joined: Boolean(myStanding),
      myStanding,
      standings: ranked,
    };
  });
}

export async function joinCompetition(
  userId: number,
  displayName: string,
  competitionId: number,
) {
  await ensureDefaultCompetitions();
  const [comp] = await db
    .select()
    .from(competitions)
    .where(eq(competitions.id, competitionId));
  if (!comp) {
    return { error: 'Competition not found.', status: 404 as const };
  }
  if (comp.status === 'COMPLETED') {
    return { error: 'This competition has already ended.', status: 400 as const };
  }

  const [existing] = await db
    .select()
    .from(competitionParticipants)
    .where(
      and(
        eq(competitionParticipants.competitionId, competitionId),
        eq(competitionParticipants.userId, userId),
      ),
    );
  if (existing) {
    return { alreadyJoined: true };
  }

  const summary = await getPaperPortfolioSummary(userId);
  const baseline = summary.wallet.totalEquityValue;

  await db.insert(competitionParticipants).values({
    competitionId,
    userId,
    displayName: displayName || `Trader #${userId}`,
    baselinePortfolioValue: baseline.toFixed(2),
    lastPortfolioValue: baseline.toFixed(2),
    returnPct: '0.0000',
    tradesCount: 0,
    status: 'ACTIVE',
  });

  await db.insert(notifications).values({
    userId,
    title: `Joined ${comp.title}`,
    message: `You entered the ${comp.cadence.toLowerCase()} challenge with baseline equity ₹${baseline.toLocaleString('en-IN')}.`,
    category: 'SYSTEM',
  });

  return { joined: true };
}
