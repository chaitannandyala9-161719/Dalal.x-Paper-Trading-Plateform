import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, Search } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import type {
  AppSection,
  PaperOptionOrderRecord,
  PaperOrderRecord,
} from '../types/domain.ts';

interface TradingHistoryViewProps {
  onNavigate: (section: AppSection) => void;
  onSelectStock: (symbol: string) => void;
  onRequireAuth: () => void;
}

export const TradingHistoryView: React.FC<TradingHistoryViewProps> = ({
  onNavigate,
  onSelectStock,
  onRequireAuth,
}) => {
  const { firebaseUser } = useAuth();
  const [segment, setSegment] = useState<'EQUITIES' | 'OPTIONS'>('EQUITIES');
  const [orders, setOrders] = useState<PaperOrderRecord[]>([]);
  const [optionOrders, setOptionOrders] = useState<PaperOptionOrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [sideFilter, setSideFilter] = useState<'ALL' | 'BUY' | 'SELL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<
    'ALL' | 'EXECUTED' | 'PENDING' | 'CANCELLED' | 'REJECTED'
  >('ALL');
  const [actionBusyId, setActionBusyId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    if (!firebaseUser) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [eqRes, optRes] = await Promise.all([
        authFetch('/api/paper/orders'),
        authFetch('/api/paper/options/orders'),
      ]);
      if (!eqRes.ok) throw new Error('Failed to load trading history.');
      const eqData = await eqRes.json();
      setOrders(eqData.orders || []);
      if (optRes.ok) {
        const optData = await optRes.json();
        setOptionOrders(optData.orders || []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load trading history.');
    } finally {
      setLoading(false);
    }
  }, [firebaseUser]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const handlePendingAction = async (orderId: number, action: 'execute' | 'cancel') => {
    setActionBusyId(orderId);
    setError(null);
    setFeedback(null);
    try {
      const res = await authFetch(`/api/paper/orders/${orderId}/${action}`, { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Failed to ${action} order.`);
      }
      setFeedback(
        action === 'execute'
          ? `Pending order #${orderId} filled at current price.`
          : `Pending order #${orderId} cancelled.`,
      );
      await loadOrders();
    } catch (err) {
      setError(err instanceof Error ? err.message : `Could not ${action} order.`);
    } finally {
      setActionBusyId(null);
    }
  };

  const filteredOrders = useMemo(() => {
    const q = query.trim().toLowerCase();
    return orders.filter((o) => {
      if (sideFilter !== 'ALL' && o.side !== sideFilter) return false;
      if (statusFilter !== 'ALL' && o.status !== statusFilter) return false;
      if (
        q &&
        !o.symbol.toLowerCase().includes(q) &&
        !o.companyName.toLowerCase().includes(q) &&
        !(o.notes || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [orders, query, sideFilter, statusFilter]);

  const filteredOptionOrders = useMemo(() => {
    const q = query.trim().toLowerCase();
    return optionOrders.filter((o) => {
      if (sideFilter !== 'ALL' && o.side !== sideFilter) return false;
      if (statusFilter !== 'ALL' && o.status !== statusFilter) return false;
      if (
        q &&
        !o.contractSymbol.toLowerCase().includes(q) &&
        !o.underlying.toLowerCase().includes(q) &&
        !(o.notes || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [optionOrders, query, sideFilter, statusFilter]);

  const stats = useMemo(() => {
    if (segment === 'OPTIONS') {
      const executed = optionOrders.filter((o) => o.status === 'EXECUTED');
      const buyValue = executed
        .filter((o) => o.side === 'BUY')
        .reduce((acc, o) => acc + o.premiumValue, 0);
      const sellValue = executed
        .filter((o) => o.side === 'SELL')
        .reduce((acc, o) => acc + o.premiumValue, 0);
      const realizedPnl = executed.reduce((acc, o) => acc + (o.realizedPnl ?? 0), 0);
      return {
        totalOrders: optionOrders.length,
        executedCount: executed.length,
        buyValue,
        sellValue,
        realizedPnl,
      };
    }

    const executed = orders.filter((o) => o.status === 'EXECUTED');
    const buyValue = executed
      .filter((o) => o.side === 'BUY')
      .reduce((acc, o) => acc + o.orderValue, 0);
    const sellValue = executed
      .filter((o) => o.side === 'SELL')
      .reduce((acc, o) => acc + o.orderValue, 0);
    const realizedPnl = executed.reduce((acc, o) => acc + (o.realizedPnl ?? 0), 0);
    return {
      totalOrders: orders.length,
      executedCount: executed.length,
      buyValue,
      sellValue,
      realizedPnl,
    };
  }, [segment, orders, optionOrders]);

  const handleExportCsv = () => {
    let csv = '';
    if (segment === 'OPTIONS') {
      const headers = [
        'OrderID',
        'ExecutedAt',
        'Contract',
        'Underlying',
        'Expiry',
        'Strike',
        'Type',
        'Side',
        'Lots',
        'Quantity',
        'PriceINR',
        'PremiumValueINR',
        'RealizedPnlINR',
        'Status',
        'PriceSource',
        'Notes',
      ];
      const rows = filteredOptionOrders.map((o) => [
        o.id,
        o.executedAt,
        o.contractSymbol,
        o.underlying,
        o.expiry,
        o.strikePrice,
        o.optionType,
        o.side,
        o.lots,
        o.quantity,
        o.executionPrice,
        o.premiumValue,
        o.realizedPnl ?? '',
        o.status,
        o.priceSource,
        `"${(o.notes || o.rejectionReason || '').replaceAll('"', '""')}"`,
      ]);
      csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    } else {
      const headers = [
        'OrderID',
        'ExecutedAt',
        'Symbol',
        'Exchange',
        'Side',
        'ProductType',
        'OrderType',
        'Quantity',
        'PriceINR',
        'OrderValueINR',
        'ChargesINR',
        'RealizedPnlINR',
        'Status',
        'PriceSource',
        'Notes',
      ];
      const rows = filteredOrders.map((o) => [
        o.id,
        o.executedAt,
        o.symbol,
        o.exchange,
        o.side,
        o.productType || 'CNC',
        o.orderType || 'MARKET',
        o.quantity,
        o.executionPrice,
        o.orderValue,
        o.charges ?? 0,
        o.realizedPnl ?? '',
        o.status,
        o.priceSource,
        `"${(o.notes || o.rejectionReason || '').replaceAll('"', '""')}"`,
      ]);
      csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    }

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `dalalx-${segment.toLowerCase()}-history-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  if (!firebaseUser) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-8 text-center">
        <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
          Paper Trading History
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
          Sign in to inspect your chronological log of virtual equity and F&amp;O options orders,
          execution prices, transaction values, and realized profit/loss.
        </p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="mt-5 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
        >
          Sign In to View History
        </button>
      </div>
    );
  }

  const activeListCount =
    segment === 'OPTIONS' ? filteredOptionOrders.length : filteredOrders.length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Paper Trading History
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Complete audit trail of virtual buy and sell transactions for Equities &amp; NFO Options.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setSegment('EQUITIES')}
              className={`px-3 py-1.5 rounded-md whitespace-nowrap transition-colors ${
                segment === 'EQUITIES'
                  ? 'bg-white dark:bg-[#0B0F17] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Equities ({orders.length})
            </button>
            <button
              type="button"
              onClick={() => setSegment('OPTIONS')}
              className={`px-3 py-1.5 rounded-md whitespace-nowrap transition-colors ${
                segment === 'OPTIONS'
                  ? 'bg-white dark:bg-[#0B0F17] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Options F&amp;O ({optionOrders.length})
            </button>
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={activeListCount === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium disabled:opacity-40 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('paper-trading')}
            className="px-3 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold whitespace-nowrap"
          >
            Place New Paper Trade
          </button>
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 font-mono tabular-nums">
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
          <p className="font-sans text-xs text-slate-500 dark:text-slate-400">Executed Orders</p>
          <p className="mt-1.5 text-xl font-bold text-slate-900 dark:text-white">
            {stats.executedCount}
            <span className="text-xs font-normal text-slate-400 ml-1.5">
              / {stats.totalOrders} total
            </span>
          </p>
        </div>

        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
          <p className="font-sans text-xs text-slate-500 dark:text-slate-400">Total Buy Volume</p>
          <p className="mt-1.5 text-xl font-bold text-slate-900 dark:text-white">
            ₹{stats.buyValue.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
          </p>
        </div>

        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
          <p className="font-sans text-xs text-slate-500 dark:text-slate-400">Total Sell Volume</p>
          <p className="mt-1.5 text-xl font-bold text-slate-900 dark:text-white">
            ₹{stats.sellValue.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
          </p>
        </div>

        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
          <p className="font-sans text-xs text-slate-500 dark:text-slate-400">
            Cumulative Realized P&amp;L
          </p>
          <p
            className={`mt-1.5 text-xl font-bold ${
              stats.realizedPnl >= 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-red-600 dark:text-red-400'
            }`}
          >
            {stats.realizedPnl >= 0 ? '+' : ''}₹
            {stats.realizedPnl.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              segment === 'OPTIONS'
                ? 'Filter by contract, underlying, or notes...'
                : 'Filter by symbol, company, or notes...'
            }
            className="w-full pl-8 pr-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
        </div>

        <select
          value={sideFilter}
          onChange={(e) => setSideFilter(e.target.value as 'ALL' | 'BUY' | 'SELL')}
          aria-label="Filter by order side"
          className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
        >
          <option value="ALL">All Sides (BUY &amp; SELL)</option>
          <option value="BUY">BUY Orders Only</option>
          <option value="SELL">SELL Orders Only</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(
              e.target.value as 'ALL' | 'EXECUTED' | 'PENDING' | 'CANCELLED' | 'REJECTED',
            )
          }
          aria-label="Filter by order status"
          className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
        >
          <option value="ALL">All Order Statuses</option>
          <option value="EXECUTED">EXECUTED</option>
          <option value="PENDING">PENDING</option>
          <option value="CANCELLED">CANCELLED</option>
          <option value="REJECTED">REJECTED</option>
        </select>
      </div>

      {feedback && (
        <div className="p-3 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 text-xs text-emerald-800 dark:text-emerald-300">
          {feedback}
        </div>
      )}
      {error && (
        <div className="p-3 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Orders Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-x-auto">
        {segment === 'EQUITIES' ? (
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <th className="py-3 px-4 font-semibold">Date &amp; Time</th>
                <th className="py-3 px-4 font-semibold">Stock</th>
                <th className="py-3 px-4 font-semibold">Side</th>
                <th className="py-3 px-4 font-semibold text-right">Qty</th>
                <th className="py-3 px-4 font-semibold text-right">Execution Price</th>
                <th className="py-3 px-4 font-semibold text-right">Transaction Value</th>
                <th className="py-3 px-4 font-semibold text-right">Charges</th>
                <th className="py-3 px-4 font-semibold text-right">Realized P&amp;L</th>
                <th className="py-3 px-4 font-semibold">Status &amp; Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 font-mono tabular-nums">
              {loading ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center font-sans text-slate-500">
                    Loading trading history...
                  </td>
                </tr>
              ) : filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center font-sans text-slate-500">
                    No virtual equity orders match your filters yet.
                  </td>
                </tr>
              ) : (
                filteredOrders.map((ord) => (
                  <tr key={ord.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {new Date(ord.executedAt).toLocaleString('en-IN', {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      })}
                    </td>
                    <td className="py-3 px-4 font-sans">
                      <button
                        type="button"
                        onClick={() => onSelectStock(ord.symbol)}
                        className="font-mono font-bold text-blue-700 dark:text-blue-400 hover:underline"
                      >
                        {ord.symbol}
                      </button>
                      <span className="ml-1.5 font-mono text-[11px] text-slate-400">
                        {ord.exchange}
                      </span>
                      <p className="text-[11px] text-slate-500 truncate max-w-[180px]">
                        {ord.companyName}
                      </p>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`font-bold ${
                          ord.side === 'BUY'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        {ord.side}
                      </span>
                      <div className="text-[10px] text-slate-500 font-medium">
                        {ord.productType || 'CNC'} · {ord.orderType || 'MARKET'}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right">{ord.quantity.toLocaleString('en-IN')}</td>
                    <td className="py-3 px-4 text-right">
                      ₹{ord.executionPrice.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold">
                      ₹{ord.orderValue.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                    </td>
                    <td className="py-3 px-4 text-right text-slate-500 dark:text-slate-400">
                      ₹{(ord.charges ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                    </td>
                    <td
                      className={`py-3 px-4 text-right ${
                        ord.realizedPnl === null
                          ? 'text-slate-400'
                          : ord.realizedPnl >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {ord.realizedPnl === null
                        ? '—'
                        : `${ord.realizedPnl >= 0 ? '+' : ''}₹${ord.realizedPnl.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`}
                    </td>
                    <td className="py-3 px-4 font-sans">
                      <div className="flex flex-col gap-1">
                        <span
                          className={`font-mono text-[11px] font-semibold ${
                            ord.status === 'EXECUTED'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : ord.status === 'PENDING'
                                ? 'text-amber-600 dark:text-amber-400'
                                : ord.status === 'CANCELLED'
                                  ? 'text-slate-500 dark:text-slate-400'
                                  : 'text-red-600 dark:text-red-400'
                          }`}
                        >
                          {ord.status} · {ord.priceSource}
                        </span>
                        {(ord.rejectionReason || ord.notes) && (
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 max-w-[240px] truncate">
                            {ord.rejectionReason || ord.notes}
                          </span>
                        )}
                        {ord.status === 'PENDING' && (
                          <div className="flex items-center gap-1.5 pt-0.5">
                            <button
                              type="button"
                              disabled={actionBusyId === ord.id}
                              onClick={() => handlePendingAction(ord.id, 'execute')}
                              className="px-2 py-0.5 rounded bg-blue-700 hover:bg-blue-800 text-white text-[10px] font-semibold disabled:opacity-50"
                            >
                              Fill
                            </button>
                            <button
                              type="button"
                              disabled={actionBusyId === ord.id}
                              onClick={() => handlePendingAction(ord.id, 'cancel')}
                              className="px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-[10px] font-semibold disabled:opacity-50"
                            >
                              Cancel
                            </button>
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        ) : (
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <th className="py-3 px-4 font-semibold">Date &amp; Time</th>
                <th className="py-3 px-4 font-semibold">Option Contract</th>
                <th className="py-3 px-4 font-semibold">Side</th>
                <th className="py-3 px-4 font-semibold text-right">Lots (Qty)</th>
                <th className="py-3 px-4 font-semibold text-right">Exec Price</th>
                <th className="py-3 px-4 font-semibold text-right">Premium Value</th>
                <th className="py-3 px-4 font-semibold text-right">Realized P&amp;L</th>
                <th className="py-3 px-4 font-semibold">Status &amp; Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 font-mono tabular-nums">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center font-sans text-slate-500">
                    Loading options history...
                  </td>
                </tr>
              ) : filteredOptionOrders.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center font-sans text-slate-500">
                    No virtual option orders match your filters yet. Switch to Options (NFO F&amp;O)
                    in Paper Trading to place a call or put trade.
                  </td>
                </tr>
              ) : (
                filteredOptionOrders.map((ord) => (
                  <tr key={ord.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {new Date(ord.executedAt).toLocaleString('en-IN', {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      })}
                    </td>
                    <td className="py-3 px-4 font-sans">
                      <span className="font-mono font-bold text-slate-900 dark:text-white">
                        {ord.contractSymbol}
                      </span>
                      <p className="text-[11px] text-slate-500">
                        {ord.underlying} · Exp {ord.expiry} · {ord.optionType}
                      </p>
                    </td>
                    <td
                      className={`py-3 px-4 font-bold ${
                        ord.side === 'BUY'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {ord.side}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {ord.lots}L ({ord.quantity.toLocaleString('en-IN')})
                    </td>
                    <td className="py-3 px-4 text-right">
                      ₹{ord.executionPrice.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold">
                      ₹{ord.premiumValue.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                    </td>
                    <td
                      className={`py-3 px-4 text-right ${
                        ord.realizedPnl === null
                          ? 'text-slate-400'
                          : ord.realizedPnl >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {ord.realizedPnl === null
                        ? '—'
                        : `${ord.realizedPnl >= 0 ? '+' : ''}₹${ord.realizedPnl.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`}
                    </td>
                    <td className="py-3 px-4 font-sans">
                      <div className="flex flex-col">
                        <span
                          className={`font-mono text-[11px] font-semibold ${
                            ord.status === 'EXECUTED'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-red-600 dark:text-red-400'
                          }`}
                        >
                          {ord.status} · {ord.priceSource}
                        </span>
                        {(ord.rejectionReason || ord.notes) && (
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 max-w-[240px] truncate">
                            {ord.rejectionReason || ord.notes}
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
