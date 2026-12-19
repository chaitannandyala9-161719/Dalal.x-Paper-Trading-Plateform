import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  ArrowDownRight,
  Bookmark,
  Eye,
  Layers,
  Search,
  FileText,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useMarketTicks, type MarketTicksResponse } from '../hooks/useMarketTicks.ts';
import { authFetch } from '../lib/firebase.ts';
import { FinancialChart } from '../components/FinancialChart.tsx';
import { DataStatusBanner } from '../components/DataStatusBanner.tsx';
import { MarketDepthModal } from '../components/MarketDepthModal.tsx';
import { CompanyLogo } from '../components/CompanyLogo.tsx';
import type {
  IndianStockRecord,
  MarketNewsItem,
  MarketProviderStatus,
  OhlcBar,
  WatchlistRecord,
} from '../types/domain.ts';

interface MarketExplorerViewProps {
  selectedSymbol: string | null;
  onSelectSymbol: (symbol: string | null) => void;
  onPaperTrade?: (symbol: string) => void;
  onRequireAuth: () => void;
}

export const MarketExplorerView: React.FC<MarketExplorerViewProps> = ({
  selectedSymbol,
  onSelectSymbol,
  onPaperTrade,
  onRequireAuth,
}) => {
  const { firebaseUser, experienceMode, sandboxMode, setSandboxMode } = useAuth();
  const [query, setQuery] = useState('');
  const [exchange, setExchange] = useState<'ALL' | 'NSE' | 'BSE'>('ALL');
  const [sector, setSector] = useState('ALL');
  const [marketCap, setMarketCap] = useState('ALL');
  const [sort, setSort] = useState<
    'name' | 'gainers' | 'losers' | 'active' | '52w_high' | '52w_low' | 'volume_shockers'
  >('name');
  const [recentSymbols, setRecentSymbols] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem('dalalx_recent_symbols');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.slice(0, 6) : [];
    } catch {
      return [];
    }
  });
  const [compareSymbols, setCompareSymbols] = useState<string[]>([]);

  const [stocks, setStocks] = useState<IndianStockRecord[]>([]);
  const [sectors, setSectors] = useState<string[]>([]);
  const [providerStatus, setProviderStatus] = useState<MarketProviderStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Stock detail state
  const [detailStock, setDetailStock] = useState<IndianStockRecord | null>(null);
  const [detailHistory, setDetailHistory] = useState<OhlcBar[]>([]);
  const [detailNews, setDetailNews] = useState<MarketNewsItem[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [depthOpen, setDepthOpen] = useState(false);

  // Watchlist & Research quick action state
  const [watchlists, setWatchlists] = useState<WatchlistRecord[]>([]);
  const [targetWatchlistId, setTargetWatchlistId] = useState<number | ''>('');
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function loadStocks() {
      setLoading(true);
      setError(null);
      try {
        const apiSort =
          sort === '52w_high' || sort === '52w_low' || sort === 'volume_shockers'
            ? 'active'
            : sort;
        const params = new URLSearchParams({
          sandbox: String(sandboxMode),
          exchange,
          sector,
          marketCap,
          sort: apiSort,
          ...(query.trim() ? { query: query.trim() } : {}),
        });
        const res = await fetch(`/api/market/stocks?${params.toString()}`);
        if (!res.ok) throw new Error('Failed to load NSE/BSE stock directory.');
        const data = await res.json();
        if (!active) return;
        setStocks(data.stocks || []);
        setSectors(data.sectors || []);
        setProviderStatus(data.providerStatus);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load stocks.');
      } finally {
        if (active) setLoading(false);
      }
    }
    loadStocks();
    return () => {
      active = false;
    };
  }, [query, exchange, sector, marketCap, sort, sandboxMode]);

  useEffect(() => {
    if (!selectedSymbol) {
      setDetailStock(null);
      return;
    }
    setRecentSymbols((prev) => {
      const next = [selectedSymbol, ...prev.filter((s) => s !== selectedSymbol)].slice(0, 6);
      try {
        window.localStorage.setItem('dalalx_recent_symbols', JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
    let active = true;
    async function loadDetail() {
      setDetailLoading(true);
      setActionMessage(null);
      try {
        const res = await fetch(
          `/api/market/stocks/${encodeURIComponent(selectedSymbol!)}?sandbox=${sandboxMode}`,
        );
        if (!res.ok) throw new Error('Stock detail not found.');
        const data = await res.json();
        if (!active) return;
        setDetailStock(data.stock);
        setDetailHistory(data.history || []);
        setDetailNews(data.news || []);
        setProviderStatus(data.providerStatus);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Could not load stock.');
      } finally {
        if (active) setDetailLoading(false);
      }
    }
    loadDetail();
    return () => {
      active = false;
    };
  }, [selectedSymbol, sandboxMode]);

  useMarketTicks(
    sandboxMode,
    (snap: MarketTicksResponse) => {
      setStocks((prev) =>
        prev.map((s) => {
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
        }),
      );
      if (selectedSymbol) {
        const dt = snap.equities[selectedSymbol];
        if (dt) {
          setDetailStock((prev) =>
            prev
              ? {
                  ...prev,
                  lastPrice: dt.price,
                  change: dt.change,
                  changePercent: dt.changePct,
                  volume: dt.volume,
                  asOf: snap.lastTickAt,
                }
              : prev,
          );
          setDetailHistory((prev) => {
            if (!prev.length) return prev;
            const last = prev[prev.length - 1]!;
            if (last.close === dt.price) return prev;
            const next = [...prev];
            next[next.length - 1] = {
              ...last,
              close: dt.price,
              high: Math.max(last.high, dt.price),
              low: Math.min(last.low, dt.price),
              volume: Math.max(last.volume, dt.volume),
            };
            return next;
          });
        }
      }
    },
    1000,
  );

  useEffect(() => {
    if (!firebaseUser) return;
    authFetch('/api/watchlists')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.watchlists) {
          setWatchlists(d.watchlists);
          if (d.watchlists.length > 0) setTargetWatchlistId(d.watchlists[0].id);
        }
      })
      .catch(() => undefined);
  }, [firebaseUser]);

  const handleAddToWatchlist = async () => {
    if (!firebaseUser) {
      onRequireAuth();
      return;
    }
    if (!detailStock || !targetWatchlistId) return;
    setActionMessage(null);
    const res = await authFetch(`/api/watchlists/${targetWatchlistId}/items`, {
      method: 'POST',
      body: JSON.stringify({
        symbol: detailStock.symbol,
        exchange: detailStock.exchanges[0] || 'NSE',
        companyName: detailStock.companyName,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setActionMessage(data.error || 'Could not add stock to watchlist.');
    } else {
      setActionMessage(`Added ${detailStock.symbol} to your watchlist.`);
    }
  };

  const handleSaveCompany = async () => {
    if (!firebaseUser) {
      onRequireAuth();
      return;
    }
    if (!detailStock) return;
    const res = await authFetch('/api/saved-companies/toggle', {
      method: 'POST',
      body: JSON.stringify({
        symbol: detailStock.symbol,
        exchange: detailStock.exchanges[0] || 'NSE',
        companyName: detailStock.companyName,
        sector: detailStock.sector,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      setActionMessage(
        data.saved
          ? `${detailStock.symbol} saved to your Research Centre.`
          : `${detailStock.symbol} removed from saved companies.`,
      );
    }
  };

  const handleSaveQuickNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) {
      onRequireAuth();
      return;
    }
    if (!detailStock || !noteTitle.trim() || !noteContent.trim()) return;
    const res = await authFetch('/api/research', {
      method: 'POST',
      body: JSON.stringify({
        symbol: detailStock.symbol,
        exchange: detailStock.exchanges[0] || 'NSE',
        title: noteTitle.trim(),
        content: noteContent.trim(),
        thesisType: 'NEUTRAL',
      }),
    });
    if (res.ok) {
      setNoteTitle('');
      setNoteContent('');
      setActionMessage(`Research note saved for ${detailStock.symbol}.`);
    } else {
      const data = await res.json().catch(() => ({}));
      setActionMessage(data.error || 'Failed to save note.');
    }
  };

  // DETAIL VIEW
  if (selectedSymbol) {
    return (
      <div className="space-y-6">
        <button
          type="button"
          onClick={() => onSelectSymbol(null)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Indian Market Explorer</span>
        </button>

        <DataStatusBanner
          providerStatus={providerStatus}
          sandboxMode={sandboxMode}
          onToggleSandbox={setSandboxMode}
        />

        {detailLoading || !detailStock ? (
          <div className="p-10 rounded-xl border border-slate-200 dark:border-slate-800 text-center text-sm text-slate-500">
            {detailLoading ? 'Loading company profile...' : 'Stock details unavailable.'}
          </div>
        ) : (
          <>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <CompanyLogo symbol={detailStock.symbol} companyName={detailStock.companyName} size="lg" className="mt-0.5" />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                          {detailStock.symbol}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>NSE &amp; BSE ({detailStock.bseCode})</span>
                        <span aria-hidden="true">·</span>
                        <span>{detailStock.sector}</span>
                        <span aria-hidden="true">·</span>
                        <span>{detailStock.marketCapCategory}</span>
                      </div>
                      <h1 className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-white">
                        {detailStock.companyName}
                      </h1>
                    </div>
                  </div>
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 max-w-3xl leading-relaxed">
                    {detailStock.overview}
                  </p>
                  <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 font-mono">
                    Source: {detailStock.source} · Updated: {detailStock.asOf} · ISIN:{' '}
                    {detailStock.isin}
                  </p>
                </div>

                <div className="text-right font-mono tabular-nums">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {detailStock.dataQuality === 'DEMO_SANDBOX'
                      ? 'Demo Reference Price'
                      : 'Latest Available Price'}
                  </p>
                  <p className="text-3xl font-bold text-slate-900 dark:text-white mt-0.5">
                    {detailStock.lastPrice !== null
                      ? `₹${detailStock.lastPrice.toLocaleString('en-IN')}`
                      : 'Unavailable'}
                  </p>
                  {detailStock.changePercent !== null && (
                    <p
                      className={`mt-1 text-sm font-semibold ${
                        detailStock.changePercent >= 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {detailStock.changePercent >= 0 ? '+' : ''}
                      {detailStock.change?.toFixed(2)} ({detailStock.changePercent >= 0 ? '+' : ''}
                      {detailStock.changePercent.toFixed(2)}%)
                    </p>
                  )}
                </div>
              </div>

              {/* Action Toolbar */}
              <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-3">
                {firebaseUser && watchlists.length > 0 && (
                  <div className="flex items-center gap-2">
                    <select
                      value={targetWatchlistId}
                      onChange={(e) => setTargetWatchlistId(Number(e.target.value))}
                      aria-label="Select target watchlist"
                      className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                    >
                      {watchlists.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={handleAddToWatchlist}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold whitespace-nowrap"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Add to Watchlist</span>
                    </button>
                  </div>
                )}

                {!firebaseUser && (
                  <button
                    type="button"
                    onClick={onRequireAuth}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold whitespace-nowrap"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Sign in to Add to Watchlist</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleSaveCompany}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium whitespace-nowrap"
                >
                  <Bookmark className="w-3.5 h-3.5" />
                  <span>Save to Research</span>
                </button>

                <button
                  type="button"
                  onClick={() => setDepthOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold whitespace-nowrap"
                >
                  <Layers className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  <span>Market Depth</span>
                </button>

                {onPaperTrade && (
                  <button
                    type="button"
                    onClick={() => onPaperTrade(detailStock.symbol)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap"
                  >
                    <span>Paper Trade {detailStock.symbol}</span>
                  </button>
                )}

                {actionMessage && (
                  <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                    {actionMessage}
                  </span>
                )}
              </div>
            </div>

            {/* Key Market Stats */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 font-mono tabular-nums">
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
                <p className="font-sans text-xs text-slate-500 dark:text-slate-400">Market Cap</p>
                <p className="mt-1 text-base font-bold">
                  {detailStock.marketCapCr !== null
                    ? `₹${detailStock.marketCapCr.toLocaleString('en-IN')} Cr`
                    : 'Unavailable'}
                </p>
              </div>
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
                <p className="font-sans text-xs text-slate-500 dark:text-slate-400">
                  Trading Volume
                </p>
                <p className="mt-1 text-base font-bold">
                  {detailStock.volume !== null
                    ? detailStock.volume.toLocaleString('en-IN')
                    : 'Unavailable'}
                </p>
              </div>
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
                <p className="font-sans text-xs text-slate-500 dark:text-slate-400">52-Week High</p>
                <p className="mt-1 text-base font-bold">
                  {detailStock.week52High !== null
                    ? `₹${detailStock.week52High.toLocaleString('en-IN')}`
                    : 'Unavailable'}
                </p>
              </div>
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
                <p className="font-sans text-xs text-slate-500 dark:text-slate-400">52-Week Low</p>
                <p className="mt-1 text-base font-bold">
                  {detailStock.week52Low !== null
                    ? `₹${detailStock.week52Low.toLocaleString('en-IN')}`
                    : 'Unavailable'}
                </p>
              </div>
            </div>

            {detailStock.lastPrice !== null &&
              detailStock.week52Low !== null &&
              detailStock.week52High !== null &&
              detailStock.week52High > detailStock.week52Low && (() => {
                const pct = Math.max(
                  0,
                  Math.min(
                    100,
                    ((detailStock.lastPrice - detailStock.week52Low) /
                      (detailStock.week52High - detailStock.week52Low)) *
                      100,
                  ),
                );
                return (
                  <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        52-Week Price Range Position
                      </span>
                      <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        ₹{detailStock.week52Low.toLocaleString('en-IN')} — Current: ₹
                        {detailStock.lastPrice.toLocaleString('en-IN')} ({pct.toFixed(0)}%) — ₹
                        {detailStock.week52High.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="mt-3 relative h-2 rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-red-500 via-amber-500 to-emerald-500 opacity-80"
                        style={{ width: `${pct}%` }}
                      />
                      <div
                        className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-white dark:bg-slate-950 border-2 border-blue-700 dark:border-blue-400 shadow-sm"
                        style={{ left: `${pct}%` }}
                        aria-hidden="true"
                      />
                    </div>
                  </div>
                );
              })()}

            {/* Chart */}
            <FinancialChart
              data={detailHistory}
              title={`${detailStock.symbol} Historical Price & Volume`}
              subtitle={`Source: ${detailStock.source} · ${detailStock.asOf}`}
              allowCandles={experienceMode === 'professional' || true}
            />

            {/* Ratios + Quick Note + News */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Key Fundamental Ratios
                </h3>
                {!detailStock.financials ? (
                  <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                    Financial ratios unavailable without an active data feed or Demo Reference
                    Sandbox.
                  </p>
                ) : (
                  <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 gap-4 font-mono tabular-nums text-xs">
                    {[
                      { label: 'P/E Ratio', val: detailStock.financials.peRatio },
                      { label: 'P/B Ratio', val: detailStock.financials.pbRatio },
                      { label: 'EPS (₹)', val: detailStock.financials.eps },
                      { label: 'ROE (%)', val: detailStock.financials.roePercent },
                      { label: 'ROCE (%)', val: detailStock.financials.rocePercent },
                      { label: 'Debt / Equity', val: detailStock.financials.debtToEquity },
                    ].map((r) => (
                      <div key={r.label} className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/70">
                        <p className="font-sans text-[11px] text-slate-500 dark:text-slate-400">
                          {r.label}
                        </p>
                        <p className="mt-1 text-sm font-bold text-slate-900 dark:text-white">
                          {r.val !== null ? r.val : 'Data unavailable'}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {detailNews.length > 0 && (
                  <div className="mt-6 pt-4 border-t border-slate-200 dark:border-slate-800">
                    <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                      Related News &amp; Circulars
                    </h4>
                    <div className="space-y-2.5">
                      {detailNews.map((n) => (
                        <div key={n.id} className="text-xs">
                          <a
                            href={n.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-medium text-blue-700 dark:text-blue-400 hover:underline"
                          >
                            {n.title}
                          </a>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {n.source} · {n.publishedAt}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5">
                <div className="flex items-center gap-2 mb-3">
                  <FileText className="w-4 h-4 text-slate-500" />
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Quick Research Note for {detailStock.symbol}
                  </h3>
                </div>
                <form onSubmit={handleSaveQuickNote} className="space-y-3">
                  <input
                    type="text"
                    required
                    value={noteTitle}
                    onChange={(e) => setNoteTitle(e.target.value)}
                    placeholder="Thesis headline (e.g., Margin expansion drivers)"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                  <textarea
                    rows={4}
                    required
                    value={noteContent}
                    onChange={(e) => setNoteContent(e.target.value)}
                    placeholder="Document valuation assumptions, quarterly takeaways, and key risks..."
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 transition-opacity"
                  >
                    {firebaseUser ? 'Save Research Note' : 'Sign in to Save Note'}
                  </button>
                </form>
              </div>
            </div>

            <MarketDepthModal
              isOpen={depthOpen}
              target={{
                kind: 'EQUITY',
                symbol: detailStock.symbol,
                exchange: detailStock.exchanges[0] || 'NSE',
              }}
              sandboxMode={sandboxMode}
              onClose={() => setDepthOpen(false)}
              onOpenPaperTrading={onPaperTrade}
            />
          </>
        )}
      </div>
    );
  }

  const displayedStocks = [...stocks].sort((a, b) => {
    if (sort === '52w_high') {
      const pctA = a.week52High && a.lastPrice ? a.lastPrice / a.week52High : 0;
      const pctB = b.week52High && b.lastPrice ? b.lastPrice / b.week52High : 0;
      return pctB - pctA;
    }
    if (sort === '52w_low') {
      const pctA = a.week52Low && a.lastPrice ? a.lastPrice / a.week52Low : 999;
      const pctB = b.week52Low && b.lastPrice ? b.lastPrice / b.week52Low : 999;
      return pctA - pctB;
    }
    if (sort === 'volume_shockers') {
      const scoreA = (a.volume ?? 0) * (1 + Math.abs(a.changePercent ?? 0));
      const scoreB = (b.volume ?? 0) * (1 + Math.abs(b.changePercent ?? 0));
      return scoreB - scoreA;
    }
    return 0;
  });

  const comparedStocks = compareSymbols
    .map((sym) => stocks.find((s) => s.symbol === sym))
    .filter((s): s is IndianStockRecord => Boolean(s));

  const toggleCompare = (sym: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setCompareSymbols((prev) => {
      if (prev.includes(sym)) return prev.filter((s) => s !== sym);
      if (prev.length >= 3) return [...prev.slice(1), sym];
      return [...prev, sym];
    });
  };

  // DIRECTORY / EXPLORER VIEW
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Indian Market Explorer (NSE &amp; BSE)
        </h1>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Search listed Indian equities by company name, NSE symbol, BSE code, sector, and market
          capitalization.
        </p>
      </div>

      <DataStatusBanner
        providerStatus={providerStatus}
        sandboxMode={sandboxMode}
        onToggleSandbox={setSandboxMode}
      />

      {/* Search & Filters */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search symbol, company, or BSE code..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
        </div>

        <select
          value={exchange}
          onChange={(e) => setExchange(e.target.value as 'ALL' | 'NSE' | 'BSE')}
          aria-label="Filter by exchange"
          className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
        >
          <option value="ALL">All Exchanges (NSE &amp; BSE)</option>
          <option value="NSE">NSE Listed</option>
          <option value="BSE">BSE Listed</option>
        </select>

        <select
          value={sector}
          onChange={(e) => setSector(e.target.value)}
          aria-label="Filter by sector"
          className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
        >
          <option value="ALL">All Sectors</option>
          {sectors.map((sec) => (
            <option key={sec} value={sec}>
              {sec}
            </option>
          ))}
        </select>

        <div className="flex gap-2">
          <select
            value={marketCap}
            onChange={(e) => setMarketCap(e.target.value)}
            aria-label="Filter by market cap"
            className="w-1/2 px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          >
            <option value="ALL">All Caps</option>
            <option value="Large Cap">Large Cap</option>
            <option value="Mid Cap">Mid Cap</option>
            <option value="Small Cap">Small Cap</option>
          </select>

          <select
            value={sort}
            onChange={(e) =>
              setSort(
                e.target.value as
                  | 'name'
                  | 'gainers'
                  | 'losers'
                  | 'active'
                  | '52w_high'
                  | '52w_low'
                  | 'volume_shockers',
              )
            }
            aria-label="Sort stocks"
            className="w-1/2 px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          >
            <option value="name">A–Z</option>
            <option value="gainers">Top Gainers</option>
            <option value="losers">Top Losers</option>
            <option value="active">Most Active</option>
            <option value="volume_shockers">Volume Shockers</option>
            <option value="52w_high">Near 52W High</option>
            <option value="52w_low">Near 52W Low</option>
          </select>
        </div>
      </div>

      {recentSymbols.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-500 dark:text-slate-400 font-medium">Recently Viewed:</span>
          {recentSymbols.map((sym) => (
            <button
              key={sym}
              type="button"
              onClick={() => onSelectSymbol(sym)}
              className="font-mono font-semibold text-blue-700 dark:text-blue-400 hover:underline px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]"
            >
              {sym}
            </button>
          ))}
        </div>
      )}

      {comparedStocks.length > 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-x-auto">
          <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
            <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Side-by-Side Comparison ({comparedStocks.length}/3)
            </h2>
            <button
              type="button"
              onClick={() => setCompareSymbols([])}
              className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-900 dark:hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          </div>
          <table className="w-full text-left text-xs font-mono tabular-nums">
            <thead>
              <tr className="border-b border-slate-100 dark:border-slate-800 text-slate-500">
                <th className="py-2 px-4 font-sans font-semibold">Metric</th>
                {comparedStocks.map((cs) => (
                  <th key={cs.symbol} className="py-2 px-4 text-right font-bold text-slate-900 dark:text-white">
                    {cs.symbol}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              <tr>
                <td className="py-2 px-4 font-sans text-slate-500">Price</td>
                {comparedStocks.map((cs) => (
                  <td key={cs.symbol} className="py-2 px-4 text-right font-semibold">
                    {cs.lastPrice !== null ? `₹${cs.lastPrice.toLocaleString('en-IN')}` : '—'}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2 px-4 font-sans text-slate-500">Day Change</td>
                {comparedStocks.map((cs) => (
                  <td
                    key={cs.symbol}
                    className={`py-2 px-4 text-right font-semibold ${
                      (cs.changePercent ?? 0) >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {cs.changePercent !== null
                      ? `${cs.changePercent >= 0 ? '+' : ''}${cs.changePercent.toFixed(2)}%`
                      : '—'}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2 px-4 font-sans text-slate-500">Market Cap (Cr)</td>
                {comparedStocks.map((cs) => (
                  <td key={cs.symbol} className="py-2 px-4 text-right">
                    {cs.marketCapCr !== null ? `₹${cs.marketCapCr.toLocaleString('en-IN')}` : '—'}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2 px-4 font-sans text-slate-500">P/E · P/B</td>
                {comparedStocks.map((cs) => (
                  <td key={cs.symbol} className="py-2 px-4 text-right">
                    {cs.financials?.peRatio ?? '—'} · {cs.financials?.pbRatio ?? '—'}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2 px-4 font-sans text-slate-500">ROE · ROCE (%)</td>
                {comparedStocks.map((cs) => (
                  <td key={cs.symbol} className="py-2 px-4 text-right">
                    {cs.financials?.roePercent ?? '—'}% · {cs.financials?.rocePercent ?? '—'}%
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2 px-4 font-sans text-slate-500">Debt/Equity · Div Yield</td>
                {comparedStocks.map((cs) => (
                  <td key={cs.symbol} className="py-2 px-4 text-right">
                    {cs.financials?.debtToEquity ?? '—'} · {cs.financials?.dividendYieldPercent ?? '—'}%
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2 px-4 font-sans text-slate-500">52W Low / High</td>
                {comparedStocks.map((cs) => (
                  <td key={cs.symbol} className="py-2 px-4 text-right">
                    {cs.week52Low !== null ? `₹${cs.week52Low.toLocaleString('en-IN')}` : '—'} /{' '}
                    {cs.week52High !== null ? `₹${cs.week52High.toLocaleString('en-IN')}` : '—'}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      )}

      {error && (
        <div className="p-4 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Results Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
              <th className="py-3 px-4 font-semibold">Symbol / Company</th>
              <th className="py-3 px-4 font-semibold">Sector &amp; Cap</th>
              <th className="py-3 px-4 font-semibold text-right">Price (₹)</th>
              <th className="py-3 px-4 font-semibold text-right">Change</th>
              <th className="py-3 px-4 font-semibold text-right hidden md:table-cell">Volume</th>
              <th className="py-3 px-4 font-semibold text-right hidden sm:table-cell">Status</th>
              <th className="py-3 px-4 font-semibold text-right">Compare</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {loading ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-slate-500">
                  Loading NSE &amp; BSE equities...
                </td>
              </tr>
            ) : displayedStocks.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-slate-500">
                  No listed stocks match your current filters.
                </td>
              </tr>
            ) : (
              displayedStocks.map((st) => {
                const pos = (st.changePercent ?? 0) >= 0;
                const isCompared = compareSymbols.includes(st.symbol);
                return (
                  <tr
                    key={st.symbol}
                    onClick={() => onSelectSymbol(st.symbol)}
                    className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <CompanyLogo symbol={st.symbol} companyName={st.companyName} size="md" />
                        <div className="min-w-0">
                          <p className="font-mono font-bold text-slate-900 dark:text-white">
                            {st.symbol}
                            <span className="ml-2 font-normal text-[11px] text-slate-400">
                              BSE:{st.bseCode}
                            </span>
                          </p>
                          <p className="text-slate-600 dark:text-slate-300 mt-0.5 truncate">{st.companyName}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                      <p>{st.sector}</p>
                      <p className="text-[11px] text-slate-400">{st.marketCapCategory}</p>
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums">
                      {st.lastPrice !== null
                        ? `₹${st.lastPrice.toLocaleString('en-IN')}`
                        : 'Unavailable'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {st.changePercent !== null ? (
                        <span
                          className={`inline-flex items-center justify-end gap-0.5 font-semibold ${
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
                          {pos ? '+' : ''}
                          {st.changePercent.toFixed(2)}%
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums hidden md:table-cell text-slate-600 dark:text-slate-300">
                      {st.volume !== null ? st.volume.toLocaleString('en-IN') : '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-[11px] text-slate-500 dark:text-slate-400 hidden sm:table-cell">
                      {st.dataQuality === 'DEMO_SANDBOX' ? 'Demo Ref' : st.dataQuality}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={(e) => toggleCompare(st.symbol, e)}
                        className={`px-2 py-1 rounded border text-[11px] font-semibold ${
                          isCompared
                            ? 'border-blue-600 bg-blue-600 text-white'
                            : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {isCompared ? 'Added' : 'Compare'}
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
