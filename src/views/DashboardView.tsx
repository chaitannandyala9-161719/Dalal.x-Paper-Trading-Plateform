import React, { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  ArrowDownRight,
  Briefcase,
  BookOpen,
  Bell,
  Eye,
  Calendar,
  Newspaper,
  Plus,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useMarketTicks, type MarketTicksResponse } from '../hooks/useMarketTicks.ts';
import { authFetch } from '../lib/firebase.ts';
import { DataStatusBanner } from '../components/DataStatusBanner.tsx';
import { FinancialChart } from '../components/FinancialChart.tsx';
import { CompanyLogo } from '../components/CompanyLogo.tsx';
import type {
  AppSection,
  IndexSummary,
  IndianStockRecord,
  JournalEntryRecord,
  MarketEventItem,
  MarketNewsItem,
  MarketProviderStatus,
  OhlcBar,
  PortfolioRecord,
  PriceAlertRecord,
  ResearchNoteRecord,
  VirtualWalletSummary,
  WatchlistRecord,
} from '../types/domain.ts';

interface DashboardViewProps {
  onNavigate: (section: AppSection) => void;
  onSelectStock: (symbol: string) => void;
  onRequireAuth: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  onNavigate,
  onSelectStock,
  onRequireAuth,
}) => {
  const { firebaseUser, experienceMode, sandboxMode, setSandboxMode } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [providerStatus, setProviderStatus] = useState<MarketProviderStatus | null>(null);
  const [session, setSession] = useState<{ status: string; label: string; istTime: string } | null>(
    null,
  );
  const [indices, setIndices] = useState<IndexSummary[]>([]);
  const [selectedIndexSymbol, setSelectedIndexSymbol] = useState<string>('NIFTY50');
  const [indexHistory, setIndexHistory] = useState<OhlcBar[]>([]);
  const [indexChartLoading, setIndexChartLoading] = useState(false);
  const [gainers, setGainers] = useState<IndianStockRecord[]>([]);
  const [losers, setLosers] = useState<IndianStockRecord[]>([]);
  const [mostActive, setMostActive] = useState<IndianStockRecord[]>([]);
  const [news, setNews] = useState<MarketNewsItem[]>([]);
  const [events, setEvents] = useState<MarketEventItem[]>([]);

  // Authenticated workspace summaries
  const [watchlists, setWatchlists] = useState<WatchlistRecord[]>([]);
  const [portfolios, setPortfolios] = useState<PortfolioRecord[]>([]);
  const [journal, setJournal] = useState<JournalEntryRecord[]>([]);
  const [notes, setNotes] = useState<ResearchNoteRecord[]>([]);
  const [alerts, setAlerts] = useState<PriceAlertRecord[]>([]);
  const [paperWallet, setPaperWallet] = useState<VirtualWalletSummary | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const [mktRes, newsRes] = await Promise.all([
          fetch(`/api/market/overview?sandbox=${sandboxMode}`),
          fetch('/api/market/news'),
        ]);
        if (!mktRes.ok) throw new Error('Failed to load market overview.');
        const mktData = await mktRes.json();
        const newsData = newsRes.ok ? await newsRes.json() : { news: [], events: [] };

        if (!active) return;
        setProviderStatus(mktData.providerStatus);
        setSession(mktData.session);
        setIndices(mktData.indices || []);
        setGainers(mktData.gainers || []);
        setLosers(mktData.losers || []);
        setMostActive(mktData.mostActive || []);
        setNews((newsData.news || []).slice(0, 3));
        setEvents((newsData.events || []).slice(0, 3));

        if (firebaseUser) {
          const [wlRes, pfRes, jnRes, rsRes, alRes, ppRes] = await Promise.all([
            authFetch('/api/watchlists'),
            authFetch('/api/portfolios'),
            authFetch('/api/journal'),
            authFetch('/api/research'),
            authFetch('/api/alerts'),
            authFetch('/api/paper/portfolio'),
          ]);
          if (!active) return;
          if (wlRes.ok) setWatchlists((await wlRes.json()).watchlists || []);
          if (pfRes.ok) setPortfolios((await pfRes.json()).portfolios || []);
          if (jnRes.ok) setJournal((await jnRes.json()).entries || []);
          if (rsRes.ok) setNotes((await rsRes.json()).notes || []);
          if (alRes.ok) setAlerts((await alRes.json()).alerts || []);
          if (ppRes.ok) setPaperWallet((await ppRes.json()).wallet || null);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load dashboard.');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [sandboxMode, firebaseUser]);

  useEffect(() => {
    let active = true;
    setIndexChartLoading(true);
    fetch(`/api/market/indices/${encodeURIComponent(selectedIndexSymbol)}/history?sandbox=${sandboxMode}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d?.history) {
          setIndexHistory(d.history);
        } else if (active) {
          setIndexHistory([]);
        }
      })
      .catch(() => {
        if (active) setIndexHistory([]);
      })
      .finally(() => {
        if (active) setIndexChartLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedIndexSymbol, sandboxMode]);

  useMarketTicks(
    sandboxMode,
    (snap: MarketTicksResponse) => {
      setIndices((prev) =>
        prev.map((idx) => {
          const t = snap.indices[idx.symbol];
          if (!t) return idx;
          return {
            ...idx,
            lastPrice: t.lastPrice,
            change: t.change,
            changePercent: t.changePct,
            high: t.high,
            low: t.low,
            asOf: snap.lastTickAt,
          };
        }),
      );
      const patchMover = (rows: IndianStockRecord[]) =>
        rows.map((s) => {
          const t = snap.equities[s.symbol];
          if (!t) return s;
          return {
            ...s,
            lastPrice: t.price,
            change: t.change,
            changePercent: t.changePct,
            volume: t.volume,
            asOf: snap.lastTickAt,
          };
        });
      setGainers(patchMover);
      setLosers(patchMover);
      setMostActive(patchMover);

      const idxTick = snap.indices[selectedIndexSymbol];
      if (idxTick) {
        setIndexHistory((prev) => {
          if (!prev.length) return prev;
          const last = prev[prev.length - 1]!;
          if (last.close === idxTick.lastPrice) return prev;
          const next = [...prev];
          next[next.length - 1] = {
            ...last,
            close: idxTick.lastPrice,
            high: Math.max(last.high, idxTick.lastPrice),
            low: Math.min(last.low, idxTick.lastPrice),
          };
          return next;
        });
      }
    },
    1000,
  );

  const activeChartIndex =
    indices.find((i) => i.symbol === selectedIndexSymbol) || indices[0] || null;

  // Portfolio confirmed cost summary
  const allTxs = portfolios.flatMap((p) => p.transactions || []);
  const netInvested = allTxs.reduce((acc, tx) => {
    const amt = Number(tx.quantity) * Number(tx.price) + Number(tx.charges || 0);
    return tx.side === 'BUY' ? acc + amt : acc - Number(tx.quantity) * Number(tx.price);
  }, 0);

  const closedTrades = journal.filter((j) => j.outcome !== 'OPEN');
  const winTrades = closedTrades.filter((j) => j.outcome === 'WIN').length;

  return (
    <div className="space-y-6">
      {/* Header + Quick Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Market &amp; Research Overview
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-1">
            <span>{session ? session.label : 'NSE & BSE Session'}</span>
            {session && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{session.istTime}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>
              {experienceMode === 'beginner'
                ? 'Beginner Guided View'
                : 'Professional Analytical View'}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => (firebaseUser ? onNavigate('portfolio') : onRequireAuth())}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Record Transaction</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('explorer')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
          >
            <span>Browse NSE/BSE</span>
          </button>
          <button
            type="button"
            onClick={() => (firebaseUser ? onNavigate('assistant') : onRequireAuth())}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
          >
            <span>Ask AI Assistant</span>
          </button>
        </div>
      </div>

      <DataStatusBanner
        providerStatus={providerStatus}
        sandboxMode={sandboxMode}
        onToggleSandbox={setSandboxMode}
      />

      {error && (
        <div className="p-4 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Benchmark Indices & Live Index Graph Terminal */}
      <section aria-label="Indian Market Benchmark Indices" className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
              Benchmark Indices &amp; Index Graph
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Select any NSE or BSE benchmark to inspect candlestick trajectory, SMA/EMA overlays, and key constituents.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('indices')}
            className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
          >
            Full Indices Terminal
          </button>
        </div>

        {/* Kite/Upstox-style 5-Index Tape */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {loading
            ? [1, 2, 3, 4, 5].map((i) => (
                <div
                  key={i}
                  className="h-24 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 animate-pulse"
                />
              ))
            : indices.map((idx) => {
                const pos = (idx.changePercent ?? 0) >= 0;
                const isSelected = selectedIndexSymbol === idx.symbol;
                return (
                  <button
                    key={idx.symbol}
                    type="button"
                    onClick={() => setSelectedIndexSymbol(idx.symbol)}
                    className={`text-left p-3.5 rounded-xl border transition-colors ${
                      isSelected
                        ? 'border-blue-600 dark:border-blue-500 bg-white dark:bg-[#0F1623] ring-1 ring-blue-600/20'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-700 dark:text-slate-200 truncate">
                        {idx.name}
                      </span>
                      <span className="text-[11px] font-mono text-slate-400 dark:text-slate-500 shrink-0">
                        {idx.exchange}
                      </span>
                    </div>
                    <div className="mt-2 flex items-baseline justify-between gap-2 font-mono tabular-nums">
                      <span className="text-lg font-bold text-slate-900 dark:text-white">
                        {idx.lastPrice !== null
                          ? idx.lastPrice.toLocaleString('en-IN', { maximumFractionDigits: 2 })
                          : 'Unavailable'}
                      </span>
                    </div>
                    {idx.changePercent !== null && (
                      <div
                        className={`mt-1 inline-flex items-center gap-1 text-xs font-mono font-semibold tabular-nums ${
                          pos
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        {pos ? (
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        ) : (
                          <ArrowDownRight className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {pos ? '+' : ''}
                          {idx.change?.toFixed(2)} ({pos ? '+' : ''}
                          {idx.changePercent.toFixed(2)}%)
                        </span>
                      </div>
                    )}
                  </button>
                );
              })}
        </div>

        {/* Interactive Index Terminal Chart + Snapshot Stats */}
        <div className="space-y-3">
          {activeChartIndex && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] px-4 py-3 flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-mono tabular-nums">
                <div>
                  <span className="font-sans text-[11px] text-slate-500 dark:text-slate-400 block">
                    Open
                  </span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {activeChartIndex.open !== null
                      ? activeChartIndex.open.toLocaleString('en-IN', { maximumFractionDigits: 2 })
                      : '—'}
                  </span>
                </div>
                <div>
                  <span className="font-sans text-[11px] text-slate-500 dark:text-slate-400 block">
                    Day High
                  </span>
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                    {activeChartIndex.high !== null
                      ? activeChartIndex.high.toLocaleString('en-IN', { maximumFractionDigits: 2 })
                      : '—'}
                  </span>
                </div>
                <div>
                  <span className="font-sans text-[11px] text-slate-500 dark:text-slate-400 block">
                    Day Low
                  </span>
                  <span className="font-semibold text-red-600 dark:text-red-400">
                    {activeChartIndex.low !== null
                      ? activeChartIndex.low.toLocaleString('en-IN', { maximumFractionDigits: 2 })
                      : '—'}
                  </span>
                </div>
                <div>
                  <span className="font-sans text-[11px] text-slate-500 dark:text-slate-400 block">
                    Prev. Close
                  </span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {activeChartIndex.prevClose !== null
                      ? activeChartIndex.prevClose.toLocaleString('en-IN', { maximumFractionDigits: 2 })
                      : '—'}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 mr-1">
                  Key Constituents:
                </span>
                {activeChartIndex.constituents.slice(0, 6).map((sym) => (
                  <button
                    key={sym}
                    type="button"
                    onClick={() => onSelectStock(sym)}
                    className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 hover:border-blue-500 text-[11px] font-mono font-semibold text-slate-700 dark:text-slate-300 transition-colors"
                  >
                    {sym}
                  </button>
                ))}
              </div>
            </div>
          )}

          <FinancialChart
            data={indexHistory}
            title={`${activeChartIndex?.name || selectedIndexSymbol} Index Graph`}
            subtitle={
              activeChartIndex
                ? `${activeChartIndex.exchange} · ${activeChartIndex.constituentsCount} Constituents · ${indexChartLoading ? 'Refreshing series...' : activeChartIndex.asOf}`
                : 'Select an index to inspect price movement'
            }
            height={320}
            allowCandles={true}
            currencyPrefix=""
            showVolume={false}
          />
        </div>
      </section>

      {/* Personal Productivity Summary Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Manual Portfolio Ledger</span>
            <Briefcase className="w-4 h-4 text-blue-700 dark:text-blue-400" />
          </div>
          {firebaseUser ? (
            <>
              <p className="mt-2 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                ₹{Math.max(0, netInvested).toLocaleString('en-IN', { maximumFractionDigits: 0 })}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Confirmed net capital across {allTxs.length} transaction(s)
              </p>
            </>
          ) : (
            <button
              type="button"
              onClick={onRequireAuth}
              className="mt-3 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline"
            >
              Sign in to track holdings
            </button>
          )}
        </div>

        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Watchlists</span>
            <Eye className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          {firebaseUser ? (
            <>
              <p className="mt-2 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                {watchlists.reduce((s, w) => s + w.items.length, 0)} stocks
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Across {watchlists.length} saved list(s)
              </p>
            </>
          ) : (
            <button
              type="button"
              onClick={onRequireAuth}
              className="mt-3 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline"
            >
              Sign in to manage watchlists
            </button>
          )}
        </div>

        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Trading Journal</span>
            <BookOpen className="w-4 h-4 text-violet-700 dark:text-violet-400" />
          </div>
          {firebaseUser ? (
            <>
              <p className="mt-2 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                {journal.length} entries
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {closedTrades.length > 0
                  ? `${Math.round((winTrades / closedTrades.length) * 100)}% win rate on ${closedTrades.length} closed`
                  : 'Log trade setups & lessons'}
              </p>
            </>
          ) : (
            <button
              type="button"
              onClick={onRequireAuth}
              className="mt-3 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline"
            >
              Sign in to open journal
            </button>
          )}
        </div>

        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Research &amp; Alerts</span>
            <Bell className="w-4 h-4 text-cyan-700 dark:text-cyan-400" />
          </div>
          {firebaseUser ? (
            <>
              <p className="mt-2 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                {notes.length} notes · {alerts.length} alerts
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Saved theses &amp; alert rules
              </p>
            </>
          ) : (
            <button
              type="button"
              onClick={onRequireAuth}
              className="mt-3 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline"
            >
              Sign in for research &amp; alerts
            </button>
          )}
        </div>
      </section>

      {/* Virtual Paper Trading & Learning Strip */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-semibold text-slate-900 dark:text-white">
              Virtual Paper Trading &amp; Academy
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-amber-700 dark:text-amber-400">
              {paperWallet?.priceSource || 'DEMO DATA'}
            </span>
          </div>
          {firebaseUser && paperWallet ? (
            <p className="mt-1.5 text-xs sm:text-sm font-mono tabular-nums text-slate-700 dark:text-slate-200">
              Equity{' '}
              <span className="font-bold text-slate-900 dark:text-white">
                ₹{paperWallet.totalEquityValue.toLocaleString('en-IN')}
              </span>{' '}
              · Cash ₹{paperWallet.availableBalance.toLocaleString('en-IN')} · Total P&amp;L{' '}
              <span
                className={
                  paperWallet.totalPnl >= 0
                    ? 'font-bold text-emerald-600 dark:text-emerald-400'
                    : 'font-bold text-red-600 dark:text-red-400'
                }
              >
                {paperWallet.totalPnl >= 0 ? '+' : ''}₹
                {paperWallet.totalPnl.toLocaleString('en-IN')} ({paperWallet.totalReturnPct.toFixed(2)}%)
              </span>
            </p>
          ) : (
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Practice risk-free NSE &amp; BSE trades with ₹10,00,000 virtual capital, complete
              academy quizzes, and join weekly challenges.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('paper-trading')}
            className="px-3 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
          >
            Open Paper Trading
          </button>
          <button
            type="button"
            onClick={() => onNavigate('academy')}
            className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Trading Academy
          </button>
          <button
            type="button"
            onClick={() => onNavigate('challenges')}
            className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Challenges
          </button>
        </div>
      </section>

      {/* Movers & Activity Grid */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {[
          { title: 'Top Gainers (Reference)', items: gainers, empty: 'Enable Demo Sandbox or connect feed to inspect top gainers.' },
          { title: 'Top Losers (Reference)', items: losers, empty: 'Enable Demo Sandbox or connect feed to inspect top losers.' },
          { title: 'Most Active by Volume', items: mostActive, empty: 'Enable Demo Sandbox or connect feed to inspect volume leaders.' },
        ].map((group) => (
          <div
            key={group.title}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {group.title}
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('explorer')}
                className="text-xs text-blue-700 dark:text-blue-400 hover:underline"
              >
                Explorer
              </button>
            </div>
            {group.items.length === 0 ? (
              <div className="p-6 text-xs text-slate-500 dark:text-slate-400">{group.empty}</div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {group.items.map((st) => {
                  const pos = (st.changePercent ?? 0) >= 0;
                  return (
                    <button
                      key={st.symbol}
                      type="button"
                      onClick={() => onSelectStock(st.symbol)}
                      className="w-full px-4 py-2.5 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors text-left"
                    >
                      <div className="min-w-0 pr-3 flex items-center gap-2.5">
                        <CompanyLogo symbol={st.symbol} companyName={st.companyName} size="sm" />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {st.symbol}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {st.companyName}
                          </p>
                        </div>
                      </div>
                      <div className="text-right font-mono tabular-nums shrink-0">
                        <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          ₹{st.lastPrice?.toLocaleString('en-IN')}
                        </p>
                        <p
                          className={`text-[11px] font-medium ${
                            pos
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-red-600 dark:text-red-400'
                          }`}
                        >
                          {pos ? '+' : ''}
                          {st.changePercent?.toFixed(2)}%
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ))}
      </section>

      {/* News & Upcoming Events */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Newspaper className="w-4 h-4 text-slate-500" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Recent Market Announcements &amp; News
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('news')}
              className="text-xs text-blue-700 dark:text-blue-400 hover:underline"
            >
              All news
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {news.map((item) => (
              <div key={item.id} className="p-4">
                <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                  <span>{item.source}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{item.publishedAt}</span>
                </div>
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1 block text-sm font-semibold text-slate-900 dark:text-slate-100 hover:text-blue-700 dark:hover:text-blue-400"
                >
                  {item.title}
                </a>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                  {item.summary}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-slate-500" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Upcoming Market &amp; Macro Events
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('news')}
              className="text-xs text-blue-700 dark:text-blue-400 hover:underline"
            >
              Calendar
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {events.map((evt) => (
              <div key={evt.id} className="p-4 flex items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    <span>{evt.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{evt.source}</span>
                  </div>
                  <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {evt.title}
                  </p>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                    {evt.description}
                  </p>
                </div>
                <span className="font-mono text-xs font-medium text-slate-700 dark:text-slate-300 shrink-0 tabular-nums">
                  {evt.eventDate}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};
