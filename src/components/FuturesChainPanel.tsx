import React, { useCallback, useEffect, useState } from 'react';
import { authFetch } from '../lib/firebase.ts';
import type {
  FuturesChainResponse,
  FuturesContractQuote,
  PaperFuturesHoldingRecord,
  PaperHoldingRecord,
  PaperOptionHoldingRecord,
  VirtualWalletSummary,
} from '../types/domain.ts';

interface FuturesChainPanelProps {
  futuresHoldings: PaperFuturesHoldingRecord[];
  availableBalance: number;
  isAuthenticated: boolean;
  onRequireAuth: () => void;
  onExecuted: (payload: {
    wallet: VirtualWalletSummary;
    holdings: PaperHoldingRecord[];
    optionHoldings: PaperOptionHoldingRecord[];
    futuresHoldings: PaperFuturesHoldingRecord[];
    message: string;
  }) => void;
}

export const FuturesChainPanel: React.FC<FuturesChainPanelProps> = ({
  futuresHoldings,
  availableBalance,
  isAuthenticated,
  onRequireAuth,
  onExecuted,
}) => {
  const [chain, setChain] = useState<FuturesChainResponse | null>(null);
  const [filterUnderlying, setFilterUnderlying] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<FuturesContractQuote | null>(null);
  const [side, setSide] = useState<'BUY' | 'SELL'>('BUY');
  const [lotsInput, setLotsInput] = useState('1');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadChain = useCallback(async () => {
    setLoading(true);
    try {
      const qs = filterUnderlying !== 'ALL' ? `?underlying=${encodeURIComponent(filterUnderlying)}` : '';
      const res = await fetch(`/api/paper/futures/chain${qs}`);
      if (!res.ok) throw new Error('Failed to load futures chain.');
      const data: FuturesChainResponse = await res.json();
      setChain(data);
      setSelected((prev) =>
        prev
          ? data.contracts.find((c) => c.contractSymbol === prev.contractSymbol) || data.contracts[0] || null
          : data.contracts[0] || null,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load futures contracts.');
    } finally {
      setLoading(false);
    }
  }, [filterUnderlying]);

  useEffect(() => {
    loadChain();
  }, [loadChain]);

  useEffect(() => {
    const timer = window.setInterval(async () => {
      try {
        const qs = filterUnderlying !== 'ALL' ? `?underlying=${encodeURIComponent(filterUnderlying)}` : '';
        const res = await fetch(`/api/paper/futures/chain${qs}`, { cache: 'no-store' });
        if (!res.ok) return;
        const data: FuturesChainResponse = await res.json();
        setChain(data);
        setSelected((prev) =>
          prev
            ? data.contracts.find((c) => c.contractSymbol === prev.contractSymbol) || prev
            : prev,
        );
      } catch {
        // Ignore silent live refresh errors
      }
    }, 4000);
    return () => window.clearInterval(timer);
  }, [filterUnderlying]);

  const lots = Math.max(1, Math.min(200, Math.floor(Number(lotsInput) || 1)));
  const estMargin = selected ? selected.marginPerLot * lots : 0;
  const estNotional = selected ? selected.futuresPrice * selected.lotSize * lots : 0;

  const executeFutures = async (
    underlying: string,
    expiry: string,
    orderSide: 'BUY' | 'SELL',
    orderLots: number,
  ) => {
    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }
    setSubmitting(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await authFetch('/api/paper/futures/orders', {
        method: 'POST',
        body: JSON.stringify({
          underlying,
          expiry,
          side: orderSide,
          lots: orderLots,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Futures order failed.');
      const msg = `Futures ${orderSide} executed: ${orderLots} lot(s) ${data.order.contractSymbol} at ₹${Number(data.order.executionPrice).toLocaleString('en-IN')}.`;
      setFeedback(msg);
      onExecuted({
        wallet: data.wallet,
        holdings: data.holdings,
        optionHoldings: data.optionHoldings,
        futuresHoldings: data.futuresHoldings || [],
        message: msg,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not execute futures order.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Futures Contracts Table */}
        <div className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                NSE F&amp;O Futures Chain (Near / Next / Far)
              </h3>
              <span className="font-mono text-[10px] text-amber-700 dark:text-amber-400">
                {chain?.priceSource || 'DEMO DATA'}
              </span>
            </div>

            <select
              value={filterUnderlying}
              onChange={(e) => setFilterUnderlying(e.target.value)}
              aria-label="Filter futures underlying"
              className="px-2.5 py-1 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              <option value="ALL">All Underlyings</option>
              {(chain?.availableUnderlyings || []).map((u) => (
                <option key={u.symbol} value={u.symbol}>
                  {u.symbol} ({u.kind})
                </option>
              ))}
            </select>
          </div>

          <div className="overflow-x-auto max-h-[380px] overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-slate-50 dark:bg-[#0E1420] border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="py-2.5 px-3 font-semibold">Contract</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Futures LTP</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Basis</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Chg %</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Lot Size</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Margin / Lot</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 font-mono tabular-nums">
                {loading && !chain ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center font-sans text-slate-500">
                      Loading futures contracts...
                    </td>
                  </tr>
                ) : (
                  (chain?.contracts || []).map((c) => {
                    const isActive = selected?.contractSymbol === c.contractSymbol;
                    return (
                      <tr
                        key={c.contractSymbol}
                        onClick={() => setSelected(c)}
                        className={`cursor-pointer transition-colors ${
                          isActive
                            ? 'bg-blue-50/80 dark:bg-blue-950/40'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <td className="py-2.5 px-3 font-sans">
                          <span className="font-mono font-bold text-slate-900 dark:text-white">
                            {c.contractSymbol}
                          </span>
                          <span className="block text-[10px] text-slate-500">
                            Exp {c.expiryLabel}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right font-semibold">
                          ₹{c.futuresPrice.toLocaleString('en-IN')}
                        </td>
                        <td className="py-2.5 px-3 text-right text-slate-500">
                          +₹{c.basis.toFixed(1)} ({c.basisPct.toFixed(2)}%)
                        </td>
                        <td
                          className={`py-2.5 px-3 text-right font-semibold ${
                            c.changePct >= 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-red-600 dark:text-red-400'
                          }`}
                        >
                          {c.changePct >= 0 ? '+' : ''}
                          {c.changePct.toFixed(2)}%
                        </td>
                        <td className="py-2.5 px-3 text-right">{c.lotSize}</td>
                        <td className="py-2.5 px-3 text-right">
                          ₹{c.marginPerLot.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                          <span className="block text-[10px] text-slate-400">{c.marginPct}%</span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Futures Order Pad */}
        <div className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-4 space-y-3 text-xs">
          <div className="flex rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 font-semibold">
            <button
              type="button"
              onClick={() => setSide('BUY')}
              className={`flex-1 py-2 ${
                side === 'BUY'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-400'
              }`}
            >
              BUY (Long)
            </button>
            <button
              type="button"
              onClick={() => setSide('SELL')}
              className={`flex-1 py-2 ${
                side === 'SELL'
                  ? 'bg-red-600 text-white'
                  : 'bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-400'
              }`}
            >
              SELL (Short)
            </button>
          </div>

          {selected ? (
            <div className="space-y-2.5">
              <div>
                <p className="font-mono text-sm font-bold text-slate-900 dark:text-white">
                  {selected.contractSymbol}
                </p>
                <p className="text-[11px] text-slate-500">
                  Spot ₹{selected.spotPrice.toLocaleString('en-IN')} · Fut ₹
                  {selected.futuresPrice.toLocaleString('en-IN')} · Lot {selected.lotSize}
                </p>
              </div>

              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Lots</label>
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={lotsInput}
                  onChange={(e) => setLotsInput(e.target.value)}
                  className="w-full px-3 py-2 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>

              <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#0E1420] space-y-1.5 font-mono tabular-nums text-[11px]">
                <div className="flex justify-between">
                  <span className="font-sans text-slate-500">Total Qty</span>
                  <span>{(lots * selected.lotSize).toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-sans text-slate-500">Notional Value</span>
                  <span>₹{estNotional.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</span>
                </div>
                <div className="flex justify-between font-bold text-slate-900 dark:text-white">
                  <span className="font-sans">SPAN + Exp Margin ({selected.marginPct}%)</span>
                  <span>₹{estMargin.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</span>
                </div>
                <div className="flex justify-between text-slate-500">
                  <span className="font-sans">Available Cash</span>
                  <span>₹{availableBalance.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</span>
                </div>
              </div>

              {error && <p className="text-[11px] text-red-600 dark:text-red-400">{error}</p>}
              {feedback && (
                <p className="text-[11px] text-emerald-700 dark:text-emerald-400">{feedback}</p>
              )}

              <button
                type="button"
                disabled={submitting || (isAuthenticated && estMargin > availableBalance)}
                onClick={() => executeFutures(selected.underlying, selected.expiry, side, lots)}
                className={`w-full py-2.5 rounded-lg text-white font-semibold disabled:opacity-40 ${
                  side === 'BUY'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-red-600 hover:bg-red-700'
                }`}
              >
                {!isAuthenticated
                  ? 'Sign In to Trade Futures'
                  : submitting
                    ? 'Placing Order...'
                    : `${side} ${lots} Lot(s) ${selected.underlying} FUT`}
              </button>
            </div>
          ) : (
            <p className="text-slate-500">Select a futures contract from the chain.</p>
          )}
        </div>
      </div>

      {/* Open Futures Positions */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-x-auto">
        <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
            Open Futures Positions ({futuresHoldings.length})
          </h3>
        </div>
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <th className="py-2.5 px-4 font-semibold">Contract</th>
              <th className="py-2.5 px-4 font-semibold">Side</th>
              <th className="py-2.5 px-4 font-semibold text-right">Lots (Qty)</th>
              <th className="py-2.5 px-4 font-semibold text-right">Avg Price</th>
              <th className="py-2.5 px-4 font-semibold text-right">LTP</th>
              <th className="py-2.5 px-4 font-semibold text-right">Margin Blocked</th>
              <th className="py-2.5 px-4 font-semibold text-right">MTM P&amp;L</th>
              <th className="py-2.5 px-4 font-semibold text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 font-mono tabular-nums">
            {futuresHoldings.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-6 text-center font-sans text-slate-500">
                  No open futures positions. Place a Long or Short order above.
                </td>
              </tr>
            ) : (
              futuresHoldings.map((fh) => {
                const pos = fh.unrealizedPnl >= 0;
                return (
                  <tr key={fh.id}>
                    <td className="py-2.5 px-4 font-bold">{fh.contractSymbol}</td>
                    <td
                      className={`py-2.5 px-4 font-bold ${
                        fh.positionSide === 'LONG'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {fh.positionSide}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      {fh.lots}L ({Math.abs(fh.quantity)})
                    </td>
                    <td className="py-2.5 px-4 text-right">₹{fh.avgPrice.toLocaleString('en-IN')}</td>
                    <td className="py-2.5 px-4 text-right">₹{fh.currentPrice.toLocaleString('en-IN')}</td>
                    <td className="py-2.5 px-4 text-right">
                      ₹{fh.marginBlocked.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                    </td>
                    <td
                      className={`py-2.5 px-4 text-right font-semibold ${
                        pos ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {pos ? '+' : ''}₹{fh.unrealizedPnl.toLocaleString('en-IN')} ({fh.unrealizedPnlPct.toFixed(1)}%)
                    </td>
                    <td className="py-2.5 px-4 text-right font-sans">
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() =>
                          executeFutures(
                            fh.underlying,
                            fh.expiry,
                            fh.positionSide === 'LONG' ? 'SELL' : 'BUY',
                            fh.lots,
                          )
                        }
                        className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 text-[11px] font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        Square Off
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
