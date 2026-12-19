import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bell,
  Download,
  Edit3,
  Plus,
  Trash2,
  Check,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useMarketTicks, type MarketTicksResponse } from '../hooks/useMarketTicks.ts';
import { authFetch } from '../lib/firebase.ts';
import { DataStatusBanner } from '../components/DataStatusBanner.tsx';
import { CompanyLogo } from '../components/CompanyLogo.tsx';
import { playSound } from '../lib/soundEngine.ts';
import type {
  IndianStockRecord,
  MarketProviderStatus,
  WatchlistItemRecord,
  WatchlistRecord,
} from '../types/domain.ts';

interface WatchlistsViewProps {
  onSelectStock: (symbol: string) => void;
  onPaperTrade?: (symbol: string) => void;
  onRequireAuth: () => void;
}

export const WatchlistsView: React.FC<WatchlistsViewProps> = ({
  onSelectStock,
  onPaperTrade,
  onRequireAuth,
}) => {
  const { firebaseUser, sandboxMode, setSandboxMode } = useAuth();
  const [watchlists, setWatchlists] = useState<WatchlistRecord[]>([]);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [stocks, setStocks] = useState<IndianStockRecord[]>([]);
  const [providerStatus, setProviderStatus] = useState<MarketProviderStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Create / rename forms
  const [newListName, setNewListName] = useState('');
  const [editingListId, setEditingListId] = useState<number | null>(null);
  const [renameText, setRenameText] = useState('');

  // Add stock form
  const [addSymbol, setAddSymbol] = useState('RELIANCE');
  const [addExchange, setAddExchange] = useState<'NSE' | 'BSE'>('NSE');
  const [addNote, setAddNote] = useState('');

  // Inline note editing
  const [editingItemId, setEditingItemId] = useState<number | null>(null);
  const [editingItemNote, setEditingItemNote] = useState('');

  // Sorting & filtering
  const [sortBy, setSortBy] = useState<'manual' | 'symbol' | 'price' | 'change'>('manual');
  const [filterMode, setFilterMode] = useState<'ALL' | 'GAINERS' | 'LOSERS'>('ALL');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const mktRes = await fetch(`/api/market/stocks?sandbox=${sandboxMode}`);
      if (mktRes.ok) {
        const mkt = await mktRes.json();
        setStocks(mkt.stocks || []);
        setProviderStatus(mkt.providerStatus);
      }
      if (firebaseUser) {
        const wlRes = await authFetch('/api/watchlists');
        if (!wlRes.ok) throw new Error('Failed to load watchlists.');
        const wlData = await wlRes.json();
        const lists: WatchlistRecord[] = wlData.watchlists || [];
        setWatchlists(lists);
        setActiveId((prev) =>
          prev && lists.some((l) => l.id === prev) ? prev : (lists[0]?.id ?? null),
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load watchlists.');
    } finally {
      setLoading(false);
    }
  }, [firebaseUser, sandboxMode]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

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
    },
    1000,
  );

  if (!firebaseUser) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-8 text-center">
        <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
          Personal Watchlists
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
          Sign in to create multiple watchlists, track NSE &amp; BSE stocks, save notes, and set
          price alert rules.
        </p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="mt-5 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
        >
          Sign In to Manage Watchlists
        </button>
      </div>
    );
  }

  const activeList = watchlists.find((w) => w.id === activeId) || watchlists[0] || null;
  const stockMap = new Map(stocks.map((s) => [s.symbol, s]));

  const listItems = activeList?.items || [];
  const watchlistMetrics = (() => {
    let gainers = 0;
    let losers = 0;
    let sumPct = 0;
    let pricedCount = 0;
    for (const item of listItems) {
      const pct = stockMap.get(item.symbol)?.changePercent;
      if (pct !== null && pct !== undefined) {
        pricedCount += 1;
        sumPct += pct;
        if (pct >= 0) gainers += 1;
        else losers += 1;
      }
    }
    return {
      gainers,
      losers,
      avgPct: pricedCount > 0 ? sumPct / pricedCount : 0,
      pricedCount,
    };
  })();

  const displayedItems = [...listItems]
    .filter((item) => {
      if (filterMode === 'ALL') return true;
      const pct = stockMap.get(item.symbol)?.changePercent ?? 0;
      return filterMode === 'GAINERS' ? pct >= 0 : pct < 0;
    })
    .sort((a, b) => {
      if (sortBy === 'symbol') return a.symbol.localeCompare(b.symbol);
      if (sortBy === 'price') {
        return (stockMap.get(b.symbol)?.lastPrice ?? 0) - (stockMap.get(a.symbol)?.lastPrice ?? 0);
      }
      if (sortBy === 'change') {
        return (
          (stockMap.get(b.symbol)?.changePercent ?? -999) -
          (stockMap.get(a.symbol)?.changePercent ?? -999)
        );
      }
      return 0;
    });

  const handleExportWatchlistCsv = () => {
    if (!activeList || displayedItems.length === 0) return;
    const headers = ['Symbol', 'Exchange', 'Company', 'PriceINR', 'ChangePct', 'Note'];
    const rows = displayedItems.map((item) => {
      const m = stockMap.get(item.symbol);
      return [
        item.symbol,
        item.exchange,
        `"${item.companyName.replaceAll('"', '""')}"`,
        m?.lastPrice ?? '',
        m?.changePercent ?? '',
        `"${(item.personalNote || '').replaceAll('"', '""')}"`,
      ];
    });
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `dalalx-watchlist-${activeList.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleCreateWatchlist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newListName.trim()) return;
    setError(null);
    setFeedback(null);
    const res = await authFetch('/api/watchlists', {
      method: 'POST',
      body: JSON.stringify({ name: newListName.trim() }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || 'Could not create watchlist.');
      return;
    }
    setNewListName('');
    setFeedback(`Created watchlist "${data.watchlist.name}".`);
    await loadAll();
    setActiveId(data.watchlist.id);
  };

  const handleRenameWatchlist = async (id: number) => {
    if (!renameText.trim()) return;
    const res = await authFetch(`/api/watchlists/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ name: renameText.trim() }),
    });
    if (res.ok) {
      setEditingListId(null);
      await loadAll();
    }
  };

  const handleDeleteWatchlist = async (list: WatchlistRecord) => {
    if (!window.confirm(`Delete watchlist "${list.name}" and all its tracked items?`)) return;
    const res = await authFetch(`/api/watchlists/${list.id}`, { method: 'DELETE' });
    if (res.ok) {
      setFeedback(`Deleted watchlist "${list.name}".`);
      await loadAll();
    }
  };

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeList) return;
    setError(null);
    setFeedback(null);
    const matched = stockMap.get(addSymbol);
    const res = await authFetch(`/api/watchlists/${activeList.id}/items`, {
      method: 'POST',
      body: JSON.stringify({
        symbol: addSymbol,
        exchange: addExchange,
        companyName: matched?.companyName || addSymbol,
        personalNote: addNote.trim() || undefined,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || 'Could not add stock.');
      return;
    }
    setAddNote('');
    setFeedback(`Added ${addSymbol} to ${activeList.name}.`);
    await loadAll();
  };

  const handleSaveItemNote = async (itemId: number) => {
    const res = await authFetch(`/api/watchlist-items/${itemId}`, {
      method: 'PATCH',
      body: JSON.stringify({ personalNote: editingItemNote }),
    });
    if (res.ok) {
      setEditingItemId(null);
      await loadAll();
    }
  };

  const handleDeleteItem = async (item: WatchlistItemRecord) => {
    const res = await authFetch(`/api/watchlist-items/${item.id}`, { method: 'DELETE' });
    if (res.ok) {
      await loadAll();
    }
  };

  const handleMoveItem = async (index: number, direction: -1 | 1) => {
    if (!activeList) return;
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= activeList.items.length) return;
    const itemA = activeList.items[index];
    const itemB = activeList.items[targetIdx];
    await Promise.all([
      authFetch(`/api/watchlist-items/${itemA.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ sortOrder: targetIdx }),
      }),
      authFetch(`/api/watchlist-items/${itemB.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ sortOrder: index }),
      }),
    ]);
    await loadAll();
  };

  const handleQuickAlert = async (item: WatchlistItemRecord) => {
    const market = stockMap.get(item.symbol);
    const defaultTarget = market?.lastPrice ? Number((market.lastPrice * 1.05).toFixed(2)) : 1000;
    const res = await authFetch('/api/alerts', {
      method: 'POST',
      body: JSON.stringify({
        symbol: item.symbol,
        exchange: item.exchange,
        alertType: 'PRICE_ABOVE',
        targetValue: defaultTarget,
        note: `Created from watchlist ${activeList?.name || ''}`,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      playSound('alertBell');
      setFeedback(`Price alert rule saved for ${item.symbol} above ₹${defaultTarget}.`);
    } else {
      playSound('orderRejected');
      setError(data.error || 'Could not create alert.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Watchlists
        </h1>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Organize NSE &amp; BSE stocks into custom research lists with personal notes and alert
          triggers.
        </p>
      </div>

      <DataStatusBanner
        providerStatus={providerStatus}
        sandboxMode={sandboxMode}
        onToggleSandbox={setSandboxMode}
      />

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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Watchlist Sidebar */}
        <div className="lg:col-span-4 space-y-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
              Your Watchlists ({watchlists.length})
            </h2>

            <div className="space-y-1.5">
              {watchlists.map((wl) => (
                <div
                  key={wl.id}
                  className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs ${
                    activeList?.id === wl.id
                      ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-800 dark:text-blue-200 font-semibold'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/40 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {editingListId === wl.id ? (
                    <div className="flex items-center gap-1 w-full">
                      <input
                        type="text"
                        value={renameText}
                        onChange={(e) => setRenameText(e.target.value)}
                        className="flex-1 px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                      />
                      <button
                        type="button"
                        onClick={() => handleRenameWatchlist(wl.id)}
                        className="p-1 text-emerald-600"
                        aria-label="Confirm rename"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingListId(null)}
                        className="p-1 text-slate-400"
                        aria-label="Cancel rename"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => setActiveId(wl.id)}
                        className="flex-1 text-left truncate"
                      >
                        {wl.name} ({wl.items.length})
                      </button>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingListId(wl.id);
                            setRenameText(wl.name);
                          }}
                          aria-label={`Rename ${wl.name}`}
                          className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        {watchlists.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleDeleteWatchlist(wl)}
                            aria-label={`Delete ${wl.name}`}
                            className="p-1 text-slate-400 hover:text-red-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>

            <form
              onSubmit={handleCreateWatchlist}
              className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800 flex gap-2"
            >
              <input
                type="text"
                value={newListName}
                onChange={(e) => setNewListName(e.target.value)}
                placeholder="New watchlist name..."
                className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create</span>
              </button>
            </form>
          </div>
        </div>

        {/* Active Watchlist Items */}
        <div className="lg:col-span-8 space-y-4">
          {activeList && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-hidden">
              <div className="p-4 border-b border-slate-200 dark:border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    {activeList.name}
                  </h2>
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    {watchlistMetrics.pricedCount > 0 && (
                      <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                          {watchlistMetrics.gainers}↑
                        </span>{' '}
                        <span className="text-red-600 dark:text-red-400 font-semibold">
                          {watchlistMetrics.losers}↓
                        </span>{' '}
                        · Avg{' '}
                        <span
                          className={`font-semibold ${
                            watchlistMetrics.avgPct >= 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-red-600 dark:text-red-400'
                          }`}
                        >
                          {watchlistMetrics.avgPct >= 0 ? '+' : ''}
                          {watchlistMetrics.avgPct.toFixed(2)}%
                        </span>
                      </span>
                    )}
                    <select
                      value={filterMode}
                      onChange={(e) => setFilterMode(e.target.value as 'ALL' | 'GAINERS' | 'LOSERS')}
                      aria-label="Filter watchlist items"
                      className="px-2 py-1 text-[11px] rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                    >
                      <option value="ALL">All</option>
                      <option value="GAINERS">Gainers</option>
                      <option value="LOSERS">Losers</option>
                    </select>
                    <select
                      value={sortBy}
                      onChange={(e) =>
                        setSortBy(e.target.value as 'manual' | 'symbol' | 'price' | 'change')
                      }
                      aria-label="Sort watchlist items"
                      className="px-2 py-1 text-[11px] rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                    >
                      <option value="manual">Manual Order</option>
                      <option value="symbol">Symbol A–Z</option>
                      <option value="price">Price High–Low</option>
                      <option value="change">% Change</option>
                    </select>
                    <button
                      type="button"
                      onClick={handleExportWatchlistCsv}
                      disabled={displayedItems.length === 0}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-medium disabled:opacity-40"
                    >
                      <Download className="w-3 h-3" />
                      <span>CSV</span>
                    </button>
                  </div>
                </div>
                <form onSubmit={handleAddItem} className="mt-3 grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <select
                    value={addSymbol}
                    onChange={(e) => setAddSymbol(e.target.value)}
                    aria-label="Select stock symbol"
                    className="sm:col-span-4 px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                  >
                    {stocks.map((st) => (
                      <option key={st.symbol} value={st.symbol}>
                        {st.symbol} — {st.companyName}
                      </option>
                    ))}
                  </select>
                  <select
                    value={addExchange}
                    onChange={(e) => setAddExchange(e.target.value as 'NSE' | 'BSE')}
                    aria-label="Select exchange"
                    className="sm:col-span-2 px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                  >
                    <option value="NSE">NSE</option>
                    <option value="BSE">BSE</option>
                  </select>
                  <input
                    type="text"
                    value={addNote}
                    onChange={(e) => setAddNote(e.target.value)}
                    placeholder="Optional tracking note..."
                    className="sm:col-span-4 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                  <button
                    type="submit"
                    className="sm:col-span-2 inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </button>
                </form>
              </div>

              {loading ? (
                <div className="p-8 text-center text-xs text-slate-500">Loading items...</div>
              ) : displayedItems.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  {activeList.items.length === 0
                    ? 'This watchlist has no stocks yet. Add an NSE or BSE company above.'
                    : 'No stocks match the selected filter.'}
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {displayedItems.map((item, idx) => {
                    const market = stockMap.get(item.symbol);
                    const pos = (market?.changePercent ?? 0) >= 0;
                    return (
                      <div
                        key={item.id}
                        className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <CompanyLogo symbol={item.symbol} companyName={item.companyName} size="sm" />
                            <button
                              type="button"
                              onClick={() => onSelectStock(item.symbol)}
                              className="font-mono text-sm font-bold text-blue-700 dark:text-blue-400 hover:underline"
                            >
                              {item.symbol}
                            </button>
                            <span className="text-[11px] font-mono text-slate-400">
                              {item.exchange}
                            </span>
                            <span className="text-xs text-slate-600 dark:text-slate-300 truncate">
                              {item.companyName}
                            </span>
                          </div>

                          {editingItemId === item.id ? (
                            <div className="mt-2 flex items-center gap-2">
                              <input
                                type="text"
                                value={editingItemNote}
                                onChange={(e) => setEditingItemNote(e.target.value)}
                                className="flex-1 px-2.5 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                              />
                              <button
                                type="button"
                                onClick={() => handleSaveItemNote(item.id)}
                                className="text-xs font-semibold text-emerald-700 dark:text-emerald-400"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingItemId(null)}
                                className="text-xs text-slate-400"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                              {item.personalNote || 'No tracking note added'}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-4 shrink-0">
                          <div className="text-right font-mono tabular-nums">
                            <p className="text-xs font-semibold text-slate-900 dark:text-white">
                              {market?.lastPrice !== null && market?.lastPrice !== undefined
                                ? `₹${market.lastPrice.toLocaleString('en-IN')}`
                                : 'Unavailable'}
                            </p>
                            {market?.changePercent !== null &&
                              market?.changePercent !== undefined && (
                                <p
                                  className={`text-[11px] ${
                                    pos
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : 'text-red-600 dark:text-red-400'
                                  }`}
                                >
                                  {pos ? '+' : ''}
                                  {market.changePercent.toFixed(2)}%
                                  {market.dataQuality === 'DEMO_SANDBOX' ? ' · DEMO DATA' : ''}
                                </p>
                              )}
                          </div>

                          <div className="flex items-center gap-1">
                            {onPaperTrade && (
                              <button
                                type="button"
                                onClick={() => onPaperTrade(item.symbol)}
                                className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 mr-1"
                              >
                                Trade
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleMoveItem(idx, -1)}
                              disabled={sortBy !== 'manual' || filterMode !== 'ALL' || idx === 0}
                              aria-label="Move up"
                              className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMoveItem(idx, 1)}
                              disabled={
                                sortBy !== 'manual' ||
                                filterMode !== 'ALL' ||
                                idx === activeList.items.length - 1
                              }
                              aria-label="Move down"
                              className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingItemId(item.id);
                                setEditingItemNote(item.personalNote || '');
                              }}
                              aria-label="Edit note"
                              className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleQuickAlert(item)}
                              aria-label="Set price alert"
                              title="Create price alert"
                              className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-blue-700 dark:text-blue-400"
                            >
                              <Bell className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteItem(item)}
                              aria-label="Remove from watchlist"
                              className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-red-600"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
