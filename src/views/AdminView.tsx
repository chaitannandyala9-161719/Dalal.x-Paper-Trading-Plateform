import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Code2,
  Database,
  KeyRound,
  RefreshCw,
  Save,
  Search,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import type {
  MarketProviderStatus,
  PlatformSettingsRecord,
  SubscriptionTierConfig,
} from '../types/domain.ts';

interface AdminUserRow {
  id: number;
  uid: string;
  email: string;
  fullName: string | null;
  emailVerified: boolean;
  createdAt: string;
  role: string;
  status: string;
  tier: string;
  availableBalance: number;
  totalEquityValue: number;
  tradesCount: number;
  isOwnerAdmin: boolean;
  isDeveloper: boolean;
  isDedicatedAdmin: boolean;
}

interface AdminOverviewData {
  ownerAdminEmail: string;
  developerEmail: string;
  ownerAccountRegistered: boolean;
  dedicatedAdminEmail: string;
  platformSettings: PlatformSettingsRecord;
  users: AdminUserRow[];
  stats: {
    totalUsers: number;
    activeUsers: number;
    totalWatchlists: number;
    totalTransactions: number;
    totalJournal: number;
    totalNotes: number;
    totalAlerts: number;
    totalPaperOrders: number;
    totalPaperVolume: number;
  };
  logs: Array<{
    id: number;
    actorEmail: string | null;
    action: string;
    targetType: string;
    targetId: string | null;
    details: string | null;
    createdAt: string;
  }>;
  tierConfigs: SubscriptionTierConfig[];
  health: {
    database: { ok: boolean; latencyMs: number };
    marketProvider: MarketProviderStatus;
    aiAssistant: { configured: boolean; model: string };
    uptimeSeconds: number;
  };
}

export const AdminView: React.FC = () => {
  const { account, refreshAccount } = useAuth();
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [userSearch, setUserSearch] = useState('');

  // Owner assignment state
  const [ownerEmailInput, setOwnerEmailInput] = useState('');
  const [savingOwner, setSavingOwner] = useState(false);

  // Editable Platform Settings form state
  const [platformName, setPlatformName] = useState('DALALX');
  const [marketDataMode, setMarketDataMode] = useState<'SIMULATED' | 'HYBRID_LIVE'>('SIMULATED');
  const [optionalDataProvider, setOptionalDataProvider] = useState('');
  const [defaultVirtualCapital, setDefaultVirtualCapital] = useState('1000000');
  const [defaultSimulatedMarketData, setDefaultSimulatedMarketData] = useState(true);
  const [paperTradingEnabled, setPaperTradingEnabled] = useState(true);
  const [allowNewRegistrations, setAllowNewRegistrations] = useState(true);
  const [competitionsEnabled, setCompetitionsEnabled] = useState(true);
  const [maintenanceNotice, setMaintenanceNotice] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);

  // Inline confirmation state (avoids browser dialogs in iframe)
  const [confirmResetUserId, setConfirmResetUserId] = useState<number | null>(null);

  const userRole = account?.role.role;
  const isDeveloper = userRole === 'developer';
  const isAdmin = userRole === 'admin' || userRole === 'super_admin';
  const isSuperAdmin = userRole === 'super_admin';
  const hasConsoleAccess = isDeveloper || isAdmin;

  const loadAdmin = useCallback(async () => {
    if (!hasConsoleAccess) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch('/api/admin/overview');
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Access denied.');
      }
      const overview: AdminOverviewData = await res.json();
      setData(overview);
      setOwnerEmailInput(overview.ownerAdminEmail || '');
      if (overview.platformSettings) {
        setPlatformName(overview.platformSettings.platformName);
        setMarketDataMode(overview.platformSettings.marketDataMode);
        setOptionalDataProvider(overview.platformSettings.optionalDataProvider || '');
        setDefaultVirtualCapital(String(overview.platformSettings.defaultVirtualCapital));
        setDefaultSimulatedMarketData(overview.platformSettings.defaultSimulatedMarketData);
        setPaperTradingEnabled(overview.platformSettings.paperTradingEnabled);
        setAllowNewRegistrations(overview.platformSettings.allowNewRegistrations);
        setCompetitionsEnabled(overview.platformSettings.competitionsEnabled);
        setMaintenanceNotice(overview.platformSettings.maintenanceNotice || '');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load console.');
    } finally {
      setLoading(false);
    }
  }, [hasConsoleAccess]);

  useEffect(() => {
    loadAdmin();
  }, [loadAdmin]);

  const filteredUsers = useMemo(() => {
    if (!data?.users) return [];
    const q = userSearch.trim().toLowerCase();
    if (!q) return data.users;
    return data.users.filter(
      (u) =>
        u.email.toLowerCase().includes(q) ||
        (u.fullName || '').toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q),
    );
  }, [data?.users, userSearch]);

  if (!hasConsoleAccess) {
    return (
      <div className="rounded-xl border border-red-200 dark:border-red-900 bg-white dark:bg-[#111827] p-8 text-center">
        <ShieldAlert className="w-8 h-8 text-red-600 mx-auto" />
        <h1 className="mt-3 font-display text-xl font-bold text-slate-900 dark:text-white">
          Governance &amp; System Access Required
        </h1>
        <p className="mt-2 text-xs text-slate-500 max-w-md mx-auto">
          This protected console is restricted to authorized Owner Admin (`super_admin`), Admin
          (`admin`), and Developer (`developer`) accounts.
        </p>
      </div>
    );
  }

  const canAssignOwner = isSuperAdmin || (isDeveloper && !data?.ownerAccountRegistered);

  const handleAssignOwnerEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = ownerEmailInput.trim().toLowerCase();
    if (!cleaned) {
      setError('Please enter the Owner Admin email address.');
      return;
    }
    setSavingOwner(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await authFetch('/api/admin/owner', {
        method: 'PATCH',
        body: JSON.stringify({ ownerAdminEmail: cleaned }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body.error || 'Could not update Owner Admin email.');
        return;
      }
      setFeedback(
        body.ownerAccountRegistered
          ? `Owner Admin email set to ${cleaned} and immediately elevated to super_admin.`
          : `Owner Admin email set to ${cleaned}. When that user signs in, they will automatically receive super_admin privileges.`,
      );
      await Promise.all([loadAdmin(), refreshAccount()]);
    } finally {
      setSavingOwner(false);
    }
  };

  const handleSavePlatformSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setError(null);
    setFeedback(null);
    try {
      const payload = isAdmin
        ? {
            platformName: platformName.trim() || 'DALALX',
            marketDataMode,
            optionalDataProvider: optionalDataProvider.trim(),
            defaultVirtualCapital: Number(defaultVirtualCapital) || 1_000_000,
            defaultSimulatedMarketData,
            paperTradingEnabled,
            allowNewRegistrations,
            competitionsEnabled,
            maintenanceNotice: maintenanceNotice.trim() || null,
          }
        : {
            marketDataMode,
            optionalDataProvider: optionalDataProvider.trim(),
            defaultSimulatedMarketData,
            maintenanceNotice: maintenanceNotice.trim() || null,
          };

      const res = await authFetch('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body.error || 'Could not save platform settings.');
        return;
      }
      setFeedback(
        isAdmin
          ? 'Platform settings saved and logged to the administrative audit trail.'
          : 'Technical configuration saved and logged to the audit trail.',
      );
      await loadAdmin();
    } finally {
      setSavingSettings(false);
    }
  };

  const handleUpdateUser = async (
    userId: number,
    email: string,
    updates: { role?: string; status?: string; tier?: string },
  ) => {
    setError(null);
    setFeedback(null);
    const res = await authFetch(`/api/admin/users/${userId}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body.error || 'Update failed.');
      return;
    }
    setFeedback(`Updated account ${email}.`);
    await loadAdmin();
  };

  const handleResetWallet = async (userId: number, email: string) => {
    setError(null);
    setFeedback(null);
    const res = await authFetch(`/api/admin/users/${userId}/reset-wallet`, {
      method: 'POST',
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body.error || 'Failed to reset virtual wallet.');
      return;
    }
    setConfirmResetUserId(null);
    setFeedback(
      `Reset virtual wallet for ${email} to ₹${Number(body.startingCapital).toLocaleString('en-IN')}.`,
    );
    await loadAdmin();
  };

  const handleToggleTier = async (cfg: SubscriptionTierConfig) => {
    setError(null);
    setFeedback(null);
    const res = await authFetch(`/api/admin/subscriptions/${cfg.tier}`, {
      method: 'PATCH',
      body: JSON.stringify({ isEnabled: !cfg.isEnabled }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body.error || 'Failed to update tier configuration.');
      return;
    }
    setFeedback(`Updated ${cfg.tier} tier availability.`);
    await loadAdmin();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            {isDeveloper ? 'Developer & System Console' : 'Owner & Administration Console'}
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Signed in as{' '}
            <span className="font-mono font-semibold text-slate-900 dark:text-white">
              {account?.user.email}
            </span>{' '}
            ({account?.role.role}) · Owner Admin:{' '}
            <span className="font-mono font-semibold text-blue-700 dark:text-blue-400">
              {data?.ownerAdminEmail || 'Not assigned yet'}
            </span>{' '}
            · Developer:{' '}
            <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
              {data?.developerEmail || account?.user.email}
            </span>
          </p>
        </div>
        <button
          type="button"
          onClick={loadAdmin}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh Telemetry</span>
        </button>
      </div>

      {/* Role Authority Banner */}
      <div className="rounded-xl border border-blue-200 dark:border-blue-900/70 bg-blue-50/70 dark:bg-blue-950/25 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 text-blue-900 dark:text-blue-200">
          {isDeveloper ? (
            <Code2 className="w-4 h-4 shrink-0 text-blue-700 dark:text-blue-400" />
          ) : (
            <ShieldCheck className="w-4 h-4 shrink-0 text-blue-700 dark:text-blue-400" />
          )}
          <span>
            {isDeveloper
              ? 'Developer access active — you control technical diagnostics, market data provider readiness, and initial Owner Admin handover. User roles, wallets, and business governance are reserved for the Owner Admin.'
              : 'Owner & Admin governance active — all routes enforce server-verified Firebase JWT and PostgreSQL role guards.'}
          </span>
        </div>
        <span className="font-mono text-[11px] text-blue-800 dark:text-blue-300">
          API Key:{' '}
          {data?.platformSettings.providerApiKeyConfigured
            ? 'Configured'
            : 'Optional (Simulated Active)'}
        </span>
      </div>

      {error && (
        <div className="p-3 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}
      {feedback && (
        <div className="p-3 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 text-xs text-emerald-800 dark:text-emerald-300">
          {feedback}
        </div>
      )}

      {loading || !data ? (
        <div className="p-8 text-center text-xs text-slate-500">Loading console telemetry...</div>
      ) : (
        <>
          {/* System Health & Platform Stats */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 font-mono tabular-nums">
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
              <div className="flex items-center justify-between font-sans text-xs text-slate-500">
                <span>PostgreSQL Health</span>
                <Database className="w-4 h-4 text-emerald-600" />
              </div>
              <p className="mt-1.5 text-lg font-bold text-slate-900 dark:text-white">
                {data.health.database.ok ? 'Healthy' : 'Degraded'} ({data.health.database.latencyMs}
                ms)
              </p>
              <p className="font-sans text-[11px] text-slate-400 mt-0.5">
                Uptime: {Math.floor(data.health.uptimeSeconds / 60)}m
              </p>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
              <div className="flex items-center justify-between font-sans text-xs text-slate-500">
                <span>Market Data Provider</span>
                <Activity className="w-4 h-4 text-blue-600" />
              </div>
              <p className="mt-1.5 text-sm font-bold truncate text-slate-900 dark:text-white">
                {data.health.marketProvider.configured
                  ? data.health.marketProvider.providerName
                  : 'Optional (Simulated Mode)'}
              </p>
              <p className="font-sans text-[11px] text-slate-400 mt-0.5">
                Mode: {data.platformSettings.marketDataMode}
              </p>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
              <div className="flex items-center justify-between font-sans text-xs text-slate-500">
                <span>Registered Accounts</span>
                <Users className="w-4 h-4 text-violet-600" />
              </div>
              <p className="mt-1.5 text-lg font-bold text-slate-900 dark:text-white">
                {data.stats.activeUsers} / {data.stats.totalUsers} active
              </p>
              <p className="font-sans text-[11px] text-slate-400 mt-0.5">
                {data.stats.totalWatchlists} watchlists · {data.stats.totalAlerts} alerts
              </p>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
              <p className="font-sans text-xs text-slate-500">Paper Trading Activity</p>
              <p className="mt-1.5 text-lg font-bold text-slate-900 dark:text-white">
                {data.stats.totalPaperOrders} orders
              </p>
              <p className="font-sans text-[11px] text-slate-400 mt-0.5">
                Volume ₹{data.stats.totalPaperVolume.toLocaleString('en-IN')}
              </p>
            </div>
          </div>

          {/* Owner Admin & Developer Role Governance */}
          <form
            onSubmit={handleAssignOwnerEmail}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Owner Admin &amp; Developer Governance
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Assign the business Owner email to grant protected `super_admin` privileges
                    automatically while keeping your account in the `developer` role.
                  </p>
                </div>
              </div>
              <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                {data.ownerAdminEmail
                  ? data.ownerAccountRegistered
                    ? 'Owner Account Active'
                    : 'Pending Owner First Sign-In'
                  : 'Owner Unassigned'}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Designated Owner Admin Email (`super_admin`)
                </label>
                <div className="flex flex-wrap sm:flex-nowrap gap-2">
                  <input
                    type="email"
                    value={ownerEmailInput}
                    onChange={(e) => setOwnerEmailInput(e.target.value)}
                    disabled={!canAssignOwner || savingOwner}
                    placeholder="owner@company.com"
                    className="flex-1 min-w-0 px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 disabled:opacity-60"
                  />
                  <button
                    type="submit"
                    disabled={!canAssignOwner || savingOwner}
                    className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold whitespace-nowrap disabled:opacity-50"
                  >
                    {savingOwner ? 'Saving...' : 'Assign Owner Admin'}
                  </button>
                </div>
                <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {canAssignOwner
                    ? 'Must differ from the Developer email. Once the Owner signs in, only the Super Admin Owner can transfer ownership.'
                    : 'Owner Admin account is already active. Only the Super Admin Owner can transfer this assignment.'}
                </p>
              </div>

              <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0E1420] flex flex-col justify-center">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Registered Developer Email (`developer`)
                </p>
                <p className="mt-1 font-mono text-xs font-semibold text-slate-900 dark:text-white">
                  {data.developerEmail}
                </p>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  Bound to technical diagnostics, data-provider configuration, and pre-claim Owner
                  handover.
                </p>
              </div>
            </div>
          </form>

          {/* Platform Settings Management */}
          <form
            onSubmit={handleSavePlatformSettings}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Settings2 className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Platform Settings &amp; Market Data Readiness
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {isAdmin
                      ? 'Configure virtual capital, simulated fallback defaults, optional external feed labels, and feature switches.'
                      : 'Developer mode: technical market data mode, optional provider label, and workspace notices are editable. Business governance controls require Owner Admin.'}
                  </p>
                </div>
              </div>
              <button
                type="submit"
                disabled={savingSettings}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                <span>
                  {savingSettings
                    ? 'Saving...'
                    : isAdmin
                      ? 'Save Platform Settings'
                      : 'Save Technical Settings'}
                </span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Platform Display Name {!isAdmin && '· Owner Only'}
                </label>
                <input
                  type="text"
                  value={platformName}
                  disabled={!isAdmin}
                  onChange={(e) => setPlatformName(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 disabled:opacity-60"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Default Starting Virtual Capital (₹) {!isAdmin && '· Owner Only'}
                </label>
                <input
                  type="number"
                  min={10000}
                  max={100000000}
                  step={10000}
                  value={defaultVirtualCapital}
                  disabled={!isAdmin}
                  onChange={(e) => setDefaultVirtualCapital(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 disabled:opacity-60"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Market Data Architecture Mode
                </label>
                <select
                  value={marketDataMode}
                  onChange={(e) =>
                    setMarketDataMode(e.target.value as 'SIMULATED' | 'HYBRID_LIVE')
                  }
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                >
                  <option value="SIMULATED">Simulated / Historical (No Paid Key Needed)</option>
                  <option value="HYBRID_LIVE">Hybrid (Use Live Feed When Configured)</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Optional Data Provider Label
                </label>
                <input
                  type="text"
                  value={optionalDataProvider}
                  onChange={(e) => setOptionalDataProvider(e.target.value)}
                  placeholder="Optional (leave blank for Demo)"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
              {[
                {
                  label: 'Simulated Market Data Default',
                  checked: defaultSimulatedMarketData,
                  onChange: setDefaultSimulatedMarketData,
                  disabled: false,
                },
                {
                  label: 'Paper Trading Execution Enabled',
                  checked: paperTradingEnabled,
                  onChange: setPaperTradingEnabled,
                  disabled: !isAdmin,
                },
                {
                  label: 'Allow New User Registrations',
                  checked: allowNewRegistrations,
                  onChange: setAllowNewRegistrations,
                  disabled: !isAdmin,
                },
                {
                  label: 'Challenges & Leaderboard Enabled',
                  checked: competitionsEnabled,
                  onChange: setCompetitionsEnabled,
                  disabled: !isAdmin,
                },
              ].map((toggle) => (
                <label
                  key={toggle.label}
                  className={`flex items-center justify-between gap-2 p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#0E1420] text-xs ${
                    toggle.disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
                  }`}
                >
                  <span className="font-medium text-slate-700 dark:text-slate-200">
                    {toggle.label}
                  </span>
                  <input
                    type="checkbox"
                    checked={toggle.checked}
                    disabled={toggle.disabled}
                    onChange={(e) => toggle.onChange(e.target.checked)}
                    className="h-4 w-4 accent-blue-700"
                  />
                </label>
              ))}
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Optional Workspace Announcement / Maintenance Notice
              </label>
              <input
                type="text"
                value={maintenanceNotice}
                onChange={(e) => setMaintenanceNotice(e.target.value)}
                placeholder="Optional notice shown to logged-in users (leave empty for none)..."
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>
          </form>

          {/* User Management & Virtual Wallets */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-x-auto">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  User Directory, Roles &amp; Virtual Wallets ({filteredUsers.length})
                </h2>
                {!isAdmin && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Read-only inspection for Developer — role changes, suspensions, and wallet
                    resets require Owner Admin privileges.
                  </p>
                )}
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search user email, name, or role..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
            </div>
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-3 px-4 font-semibold">User</th>
                  <th className="py-3 px-4 font-semibold">Role</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold">Tier</th>
                  <th className="py-3 px-4 font-semibold text-right">Virtual Equity</th>
                  <th className="py-3 px-4 font-semibold text-right">Trades</th>
                  <th className="py-3 px-4 font-semibold text-right">Admin Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {filteredUsers.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {u.fullName || 'Unnamed User'}
                        {u.isOwnerAdmin && (
                          <span className="ml-2 text-[10px] font-mono font-semibold text-blue-700 dark:text-blue-400">
                            · Owner Admin
                          </span>
                        )}
                        {u.isDeveloper && (
                          <span className="ml-2 text-[10px] font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                            · Developer
                          </span>
                        )}
                      </p>
                      <p className="font-mono text-[11px] text-slate-500">{u.email}</p>
                    </td>
                    <td className="py-3 px-4 font-mono">{u.role}</td>
                    <td
                      className={`py-3 px-4 font-mono ${
                        u.status === 'active'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {u.status}
                    </td>
                    <td className="py-3 px-4 font-mono">{u.tier}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
                      ₹{u.totalEquityValue.toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {u.tradesCount}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {isAdmin ? (
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          <select
                            value={u.role}
                            disabled={u.isOwnerAdmin || u.isDeveloper}
                            onChange={(e) =>
                              handleUpdateUser(u.id, u.email, { role: e.target.value })
                            }
                            aria-label={`Role for ${u.email}`}
                            className="px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 disabled:opacity-50"
                          >
                            <option value="user">user</option>
                            <option value="developer">developer</option>
                            <option value="admin">admin</option>
                            <option value="super_admin">super_admin</option>
                          </select>
                          <select
                            value={u.tier}
                            onChange={(e) =>
                              handleUpdateUser(u.id, u.email, { tier: e.target.value })
                            }
                            aria-label={`Tier for ${u.email}`}
                            className="px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                          >
                            <option value="FREE">FREE</option>
                            <option value="PREMIUM">PREMIUM</option>
                            <option value="ADVANCED">ADVANCED</option>
                          </select>
                          {!u.isOwnerAdmin && (
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateUser(u.id, u.email, {
                                  status: u.status === 'active' ? 'suspended' : 'active',
                                })
                              }
                              className={`px-2 py-1 rounded text-xs font-medium ${
                                u.status === 'active'
                                  ? 'border border-red-300 text-red-700 dark:text-red-400'
                                  : 'border border-emerald-300 text-emerald-700 dark:text-emerald-400'
                              }`}
                            >
                              {u.status === 'active' ? 'Suspend' : 'Activate'}
                            </button>
                          )}
                          {confirmResetUserId === u.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleResetWallet(u.id, u.email)}
                                className="px-2 py-1 rounded bg-red-600 text-white text-xs font-semibold"
                              >
                                Confirm Reset
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmResetUserId(null)}
                                className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 text-xs"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmResetUserId(u.id)}
                              className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              Reset Wallet
                            </button>
                          )}
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400">Owner / Admin Only</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Subscription Configuration */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-x-auto">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Subscription Architecture Configuration
              </h2>
              {!isAdmin && <span className="text-[11px] text-slate-400">Owner / Admin Only</span>}
            </div>
            <table className="w-full text-left text-xs font-mono tabular-nums">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 font-sans">
                  <th className="py-3 px-4 font-semibold">Tier</th>
                  <th className="py-3 px-4 font-semibold">Price (INR)</th>
                  <th className="py-3 px-4 font-semibold">Watchlists</th>
                  <th className="py-3 px-4 font-semibold">Portfolios</th>
                  <th className="py-3 px-4 font-semibold">Alerts</th>
                  <th className="py-3 px-4 font-semibold">AI / Day</th>
                  <th className="py-3 px-4 font-semibold text-right">State</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {data.tierConfigs.map((cfg) => (
                  <tr key={cfg.tier}>
                    <td className="py-3 px-4 font-bold">{cfg.tier}</td>
                    <td className="py-3 px-4">₹{cfg.monthlyPriceInr}</td>
                    <td className="py-3 px-4">{cfg.maxWatchlists}</td>
                    <td className="py-3 px-4">{cfg.maxPortfolios}</td>
                    <td className="py-3 px-4">{cfg.maxAlerts}</td>
                    <td className="py-3 px-4">{cfg.aiQueriesPerDay}</td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        disabled={!isAdmin}
                        onClick={() => handleToggleTier(cfg)}
                        className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 font-sans text-xs hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
                      >
                        {cfg.isEnabled ? 'Enabled' : 'Disabled'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Audit Logs */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Administrative &amp; System Audit Logs
              </h2>
            </div>
            {data.logs.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No audit events recorded yet.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                {data.logs.map((log) => (
                  <div
                    key={log.id}
                    className="p-3.5 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <span className="font-mono font-bold text-slate-900 dark:text-white">
                        {log.action}
                      </span>{' '}
                      <span className="text-slate-500">
                        by {log.actorEmail || 'system'} on {log.targetType} #{log.targetId}
                      </span>
                      {log.details && (
                        <p className="font-mono text-[11px] text-slate-400 mt-0.5 break-all">
                          {log.details}
                        </p>
                      )}
                    </div>
                    <span className="font-mono text-[11px] text-slate-400">
                      {new Date(log.createdAt).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
