import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, Edit3, Plus, Search, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import type { JournalEntryRecord } from '../types/domain.ts';

interface JournalViewProps {
  onRequireAuth: () => void;
}

export const JournalView: React.FC<JournalViewProps> = ({ onRequireAuth }) => {
  const { firebaseUser } = useAuth();
  const [entries, setEntries] = useState<JournalEntryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Filters & Period View
  const [search, setSearch] = useState('');
  const [outcomeFilter, setOutcomeFilter] = useState<'ALL' | 'WIN' | 'LOSS' | 'OPEN'>('ALL');
  const [summaryWindow, setSummaryWindow] = useState<'ALL' | 'DAILY' | 'WEEKLY' | 'MONTHLY'>('ALL');

  // Form state
  const [editingId, setEditingId] = useState<number | null>(null);
  const [symbol, setSymbol] = useState('');
  const [exchange, setExchange] = useState<'NSE' | 'BSE'>('NSE');
  const [direction, setDirection] = useState<'BUY' | 'SELL'>('BUY');
  const [entryPrice, setEntryPrice] = useState('');
  const [exitPrice, setExitPrice] = useState('');
  const [quantity, setQuantity] = useState('');
  const [entryDate, setEntryDate] = useState(new Date().toISOString().slice(0, 10));
  const [exitDate, setExitDate] = useState('');
  const [strategy, setStrategy] = useState('Swing Breakout');
  const [stopLoss, setStopLoss] = useState('');
  const [targetPrice, setTargetPrice] = useState('');
  const [entryReason, setEntryReason] = useState('');
  const [exitReason, setExitReason] = useState('');
  const [lessonsLearned, setLessonsLearned] = useState('');
  const [observations, setObservations] = useState('');
  const [mistakeTag, setMistakeTag] = useState('');
  const [emotionTag, setEmotionTag] = useState('');

  const loadJournal = useCallback(async () => {
    if (!firebaseUser) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch('/api/journal');
      if (!res.ok) throw new Error('Failed to load trading journal.');
      const data = await res.json();
      setEntries(data.entries || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load journal.');
    } finally {
      setLoading(false);
    }
  }, [firebaseUser]);

  useEffect(() => {
    loadJournal();
  }, [loadJournal]);

  const filtered = useMemo(() => {
    const now = new Date();
    return entries.filter((e) => {
      if (outcomeFilter !== 'ALL' && e.outcome !== outcomeFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const hit =
          e.symbol.toLowerCase().includes(q) ||
          (e.strategy || '').toLowerCase().includes(q) ||
          (e.lessonsLearned || '').toLowerCase().includes(q);
        if (!hit) return false;
      }
      if (summaryWindow !== 'ALL') {
        const d = new Date(e.entryDate + 'T00:00:00Z');
        const diffDays = (now.getTime() - d.getTime()) / 86_400_000;
        if (summaryWindow === 'DAILY' && diffDays > 1.5) return false;
        if (summaryWindow === 'WEEKLY' && diffDays > 7) return false;
        if (summaryWindow === 'MONTHLY' && diffDays > 31) return false;
      }
      return true;
    });
  }, [entries, outcomeFilter, search, summaryWindow]);

  const stats = useMemo(() => {
    const closed = filtered.filter((e) => e.outcome !== 'OPEN' && e.realizedPnl !== null);
    const wins = closed.filter((e) => e.outcome === 'WIN');
    const losses = closed.filter((e) => e.outcome === 'LOSS');
    const totalPnl = closed.reduce((s, e) => s + Number(e.realizedPnl || 0), 0);
    const avgProfit =
      wins.length > 0
        ? wins.reduce((s, e) => s + Number(e.realizedPnl || 0), 0) / wins.length
        : 0;
    const avgLoss =
      losses.length > 0
        ? losses.reduce((s, e) => s + Number(e.realizedPnl || 0), 0) / losses.length
        : 0;
    const winRate = closed.length > 0 ? (wins.length / closed.length) * 100 : 0;

    return { closedCount: closed.length, winRate, totalPnl, avgProfit, avgLoss };
  }, [filtered]);

  if (!firebaseUser) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-8 text-center">
        <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
          Trading Journal &amp; Review
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
          Sign in to log your trade setups, stop-loss levels, exit rationale, and post-trade
          lessons for disciplined self-review.
        </p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="mt-5 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
        >
          Sign In to Open Journal
        </button>
      </div>
    );
  }

  const resetForm = () => {
    setEditingId(null);
    setSymbol('');
    setEntryPrice('');
    setExitPrice('');
    setQuantity('');
    setExitDate('');
    setStopLoss('');
    setTargetPrice('');
    setEntryReason('');
    setExitReason('');
    setLessonsLearned('');
    setObservations('');
    setMistakeTag('');
    setEmotionTag('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    const payload = {
      symbol: symbol.trim().toUpperCase(),
      exchange,
      direction,
      entryPrice: Number(entryPrice),
      exitPrice: exitPrice ? Number(exitPrice) : null,
      quantity: Number(quantity),
      entryDate,
      exitDate: exitDate || null,
      strategy: strategy.trim() || undefined,
      entryReason: entryReason.trim() || undefined,
      exitReason: exitReason.trim() || undefined,
      stopLoss: stopLoss ? Number(stopLoss) : null,
      targetPrice: targetPrice ? Number(targetPrice) : null,
      lessonsLearned: lessonsLearned.trim() || undefined,
      observations: observations.trim() || undefined,
      mistakeTag: mistakeTag.trim() || undefined,
      emotionTag: emotionTag.trim() || undefined,
    };

    const url = editingId ? `/api/journal/${editingId}` : '/api/journal';
    const method = editingId ? 'PATCH' : 'POST';
    const res = await authFetch(url, { method, body: JSON.stringify(payload) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || 'Could not save journal entry.');
      return;
    }

    setFeedback(editingId ? 'Journal entry updated.' : 'Journal entry recorded.');
    resetForm();
    await loadJournal();
  };

  const handleEdit = (entry: JournalEntryRecord) => {
    setEditingId(entry.id);
    setSymbol(entry.symbol);
    setExchange(entry.exchange);
    setDirection(entry.direction);
    setEntryPrice(String(Number(entry.entryPrice)));
    setExitPrice(entry.exitPrice ? String(Number(entry.exitPrice)) : '');
    setQuantity(String(Number(entry.quantity)));
    setEntryDate(entry.entryDate);
    setExitDate(entry.exitDate || '');
    setStrategy(entry.strategy || '');
    setStopLoss(entry.stopLoss ? String(Number(entry.stopLoss)) : '');
    setTargetPrice(entry.targetPrice ? String(Number(entry.targetPrice)) : '');
    setEntryReason(entry.entryReason || '');
    setExitReason(entry.exitReason || '');
    setLessonsLearned(entry.lessonsLearned || '');
    setObservations(entry.observations || '');
    setMistakeTag(entry.mistakeTag || '');
    setEmotionTag(entry.emotionTag || '');
  };

  const handleDelete = async (entry: JournalEntryRecord) => {
    if (!window.confirm(`Delete journal entry for ${entry.symbol} (${entry.entryDate})?`)) return;
    const res = await authFetch(`/api/journal/${entry.id}`, { method: 'DELETE' });
    if (res.ok) {
      setFeedback('Journal entry deleted.');
      await loadJournal();
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'EntryDate',
      'ExitDate',
      'Symbol',
      'Exchange',
      'Direction',
      'Quantity',
      'EntryPrice',
      'ExitPrice',
      'RealizedPnl',
      'Outcome',
      'Strategy',
      'MistakeTag',
      'EmotionTag',
      'LessonsLearned',
      'Observations',
    ];
    const rows = filtered.map((e) => [
      e.entryDate,
      e.exitDate || '',
      e.symbol,
      e.exchange,
      e.direction,
      e.quantity,
      e.entryPrice,
      e.exitPrice || '',
      e.realizedPnl || '',
      e.outcome,
      `"${(e.strategy || '').replaceAll('"', '""')}"`,
      `"${(e.mistakeTag || '').replaceAll('"', '""')}"`,
      `"${(e.emotionTag || '').replaceAll('"', '""')}"`,
      `"${(e.lessonsLearned || '').replaceAll('"', '""')}"`,
      `"${(e.observations || '').replaceAll('"', '""')}"`,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `dalalx-trading-journal-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Trading Journal
        </h1>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Personal recordkeeping and discipline review tool — never connected to automated trade
          execution.
        </p>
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

      {/* Performance Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 font-mono tabular-nums">
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
          <p className="font-sans text-xs text-slate-500">Closed Trade Win Rate</p>
          <p className="mt-1 text-xl font-bold">{stats.winRate.toFixed(1)}%</p>
          <p className="font-sans text-[11px] text-slate-400 mt-0.5">
            {stats.closedCount} closed trade(s)
          </p>
        </div>
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
          <p className="font-sans text-xs text-slate-500">Net Logged P&amp;L</p>
          <p
            className={`mt-1 text-xl font-bold ${
              stats.totalPnl >= 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-red-600 dark:text-red-400'
            }`}
          >
            {stats.totalPnl >= 0 ? '+' : ''}₹
            {stats.totalPnl.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
          </p>
        </div>
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
          <p className="font-sans text-xs text-slate-500">Avg Winning Trade</p>
          <p className="mt-1 text-xl font-bold text-emerald-600 dark:text-emerald-400">
            +₹{stats.avgProfit.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
          </p>
        </div>
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
          <p className="font-sans text-xs text-slate-500">Avg Losing Trade</p>
          <p className="mt-1 text-xl font-bold text-red-600 dark:text-red-400">
            ₹{stats.avgLoss.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
          </p>
        </div>
      </div>

      {/* Log Entry Form */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {editingId ? 'Edit Journal Entry' : 'Log Trade Review Entry'}
          </h2>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white"
            >
              Cancel Edit
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <input
            type="text"
            required
            value={symbol}
            onChange={(e) => setSymbol(e.target.value)}
            placeholder="Symbol (e.g., INFY)"
            className="px-3 py-2 text-xs font-mono uppercase rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              value={exchange}
              onChange={(e) => setExchange(e.target.value as 'NSE' | 'BSE')}
              className="px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              <option value="NSE">NSE</option>
              <option value="BSE">BSE</option>
            </select>
            <select
              value={direction}
              onChange={(e) => setDirection(e.target.value as 'BUY' | 'SELL')}
              className="px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              <option value="BUY">BUY (Long)</option>
              <option value="SELL">SELL (Short)</option>
            </select>
          </div>
          <input
            type="number"
            step="0.01"
            min="0.01"
            required
            value={entryPrice}
            onChange={(e) => setEntryPrice(e.target.value)}
            placeholder="Entry Price (₹)"
            className="px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
          <input
            type="number"
            step="0.01"
            min="0.01"
            value={exitPrice}
            onChange={(e) => setExitPrice(e.target.value)}
            placeholder="Exit Price (optional)"
            className="px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
          <input
            type="number"
            step="0.0001"
            min="0.0001"
            required
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            placeholder="Quantity"
            className="px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
          <input
            type="date"
            required
            value={entryDate}
            onChange={(e) => setEntryDate(e.target.value)}
            aria-label="Entry date"
            className="px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
          <input
            type="date"
            value={exitDate}
            onChange={(e) => setExitDate(e.target.value)}
            aria-label="Exit date"
            className="px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
          <input
            type="text"
            value={strategy}
            onChange={(e) => setStrategy(e.target.value)}
            placeholder="Strategy (e.g., Earnings Momentum)"
            className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
          <input
            type="number"
            step="0.01"
            value={stopLoss}
            onChange={(e) => setStopLoss(e.target.value)}
            placeholder="Planned Stop Loss (₹)"
            className="px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
          <input
            type="number"
            step="0.01"
            value={targetPrice}
            onChange={(e) => setTargetPrice(e.target.value)}
            placeholder="Planned Target (₹)"
            className="px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
          <input
            type="text"
            value={entryReason}
            onChange={(e) => setEntryReason(e.target.value)}
            placeholder="Reason for entering..."
            className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
          <input
            type="text"
            value={exitReason}
            onChange={(e) => setExitReason(e.target.value)}
            placeholder="Reason for exiting..."
            className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
          <select
            value={mistakeTag}
            onChange={(e) => setMistakeTag(e.target.value)}
            aria-label="Mistake tag"
            className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          >
            <option value="">Mistake Tag (none)</option>
            <option value="No Stop Loss">No Stop Loss</option>
            <option value="Overtrading">Overtrading</option>
            <option value="FOMO Entry">FOMO Entry</option>
            <option value="Early Exit">Early Exit</option>
            <option value="Moved Stop Loss">Moved Stop Loss</option>
            <option value="Oversized Position">Oversized Position</option>
            <option value="Revenge Trade">Revenge Trade</option>
            <option value="Followed Plan">Followed Plan</option>
          </select>
          <select
            value={emotionTag}
            onChange={(e) => setEmotionTag(e.target.value)}
            aria-label="Emotion tag"
            className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          >
            <option value="">Emotion Tag (none)</option>
            <option value="Calm">Calm &amp; Disciplined</option>
            <option value="Confident">Confident</option>
            <option value="Anxious">Anxious</option>
            <option value="Greedy">Greedy</option>
            <option value="Fearful">Fearful</option>
            <option value="Impatient">Impatient</option>
            <option value="Frustrated">Frustrated</option>
          </select>
          <input
            type="text"
            value={lessonsLearned}
            onChange={(e) => setLessonsLearned(e.target.value)}
            placeholder="Lessons learned..."
            className="sm:col-span-2 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
          <input
            type="text"
            value={observations}
            onChange={(e) => setObservations(e.target.value)}
            placeholder="Personal psychology / market observations..."
            className="sm:col-span-2 lg:col-span-3 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{editingId ? 'Update Entry' : 'Save Entry'}</span>
          </button>
        </form>
      </div>

      {/* Filters & History */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search symbol, strategy, or lessons..."
              className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={summaryWindow}
              onChange={(e) =>
                setSummaryWindow(e.target.value as 'ALL' | 'DAILY' | 'WEEKLY' | 'MONTHLY')
              }
              className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              <option value="ALL">All History</option>
              <option value="DAILY">Daily (Today)</option>
              <option value="WEEKLY">Weekly (7D)</option>
              <option value="MONTHLY">Monthly (30D)</option>
            </select>

            <select
              value={outcomeFilter}
              onChange={(e) =>
                setOutcomeFilter(e.target.value as 'ALL' | 'WIN' | 'LOSS' | 'OPEN')
              }
              className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              <option value="ALL">All Outcomes</option>
              <option value="WIN">Wins</option>
              <option value="LOSS">Losses</option>
              <option value="OPEN">Open Trades</option>
            </select>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filtered.length === 0}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium disabled:opacity-40 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="py-3 px-4 font-semibold">Date / Symbol</th>
                <th className="py-3 px-4 font-semibold">Strategy</th>
                <th className="py-3 px-4 font-semibold text-right">Entry → Exit</th>
                <th className="py-3 px-4 font-semibold text-right">Result</th>
                <th className="py-3 px-4 font-semibold">Lessons Learned</th>
                <th className="py-3 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    Loading journal entries...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    No journal entries match the selected filters.
                  </td>
                </tr>
              ) : (
                filtered.map((entry) => {
                  const pnl = entry.realizedPnl !== null ? Number(entry.realizedPnl) : null;
                  return (
                    <tr key={entry.id}>
                      <td className="py-3 px-4">
                        <p className="font-mono font-bold text-slate-900 dark:text-white">
                          {entry.symbol} · {entry.direction}
                        </p>
                        <p className="font-mono text-[11px] text-slate-500">{entry.entryDate}</p>
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                        {entry.strategy || '—'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        ₹{Number(entry.entryPrice).toLocaleString('en-IN')} →{' '}
                        {entry.exitPrice
                          ? `₹${Number(entry.exitPrice).toLocaleString('en-IN')}`
                          : 'Open'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
                        {pnl !== null ? (
                          <span
                            className={
                              pnl >= 0
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-red-600 dark:text-red-400'
                            }
                          >
                            {pnl >= 0 ? '+' : ''}₹{pnl.toLocaleString('en-IN')} ({entry.outcome})
                          </span>
                        ) : (
                          <span className="text-slate-400">OPEN</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300 max-w-xs">
                        <div>{entry.lessonsLearned || entry.entryReason || '—'}</div>
                        {(entry.mistakeTag || entry.emotionTag) && (
                          <div className="mt-1 flex flex-wrap gap-1.5 text-[10px] font-medium">
                            {entry.mistakeTag && (
                              <span className="text-amber-700 dark:text-amber-400">
                                Mistake: {entry.mistakeTag}
                              </span>
                            )}
                            {entry.emotionTag && (
                              <span className="text-blue-700 dark:text-blue-400">
                                Mood: {entry.emotionTag}
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleEdit(entry)}
                            aria-label="Edit entry"
                            className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(entry)}
                            aria-label="Delete entry"
                            className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-red-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
