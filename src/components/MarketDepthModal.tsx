import React, { useCallback, useEffect, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, Layers, RefreshCw, X } from 'lucide-react';
import { CompanyLogo } from './CompanyLogo.tsx';
import type { MarketDepthSnapshot } from '../types/domain.ts';

export type MarketDepthTarget =
  | {
      kind: 'EQUITY';
      symbol: string;
      exchange?: 'NSE' | 'BSE';
    }
  | {
      kind: 'OPTION';
      underlying: string;
      expiry: string;
      strikePrice: number;
      optionType: 'CE' | 'PE';
      contractSymbol?: string;
    };

interface MarketDepthModalProps {
  isOpen: boolean;
  target: MarketDepthTarget | null;
  sandboxMode?: boolean;
  onClose: () => void;
  onTradeAction?: (side: 'BUY' | 'SELL', exchange?: 'NSE' | 'BSE') => void;
  onOpenPaperTrading?: (symbol: string) => void;
}

export const MarketDepthModal: React.FC<MarketDepthModalProps> = ({
  isOpen,
  target,
  sandboxMode = true,
  onClose,
  onTradeAction,
  onOpenPaperTrading,
}) => {
  const [exchange, setExchange] = useState<'NSE' | 'BSE'>('NSE');
  const [depth, setDepth] = useState<MarketDepthSnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (target?.kind === 'EQUITY' && target.exchange) {
      setExchange(target.exchange);
    }
  }, [target]);

  const fetchDepth = useCallback(async () => {
    if (!isOpen || !target) return;
    setLoading(true);
    setError(null);
    try {
      let url = '';
      if (target.kind === 'OPTION') {
        const params = new URLSearchParams({
          instrument: 'OPTION',
          underlying: target.underlying,
          expiry: target.expiry,
          strikePrice: String(target.strikePrice),
          optionType: target.optionType,
          sandbox: String(sandboxMode),
        });
        url = `/api/market/depth/${encodeURIComponent(target.underlying)}?${params.toString()}`;
      } else {
        const params = new URLSearchParams({
          exchange,
          sandbox: String(sandboxMode),
        });
        url = `/api/market/depth/${encodeURIComponent(target.symbol)}?${params.toString()}`;
      }

      const res = await fetch(url);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Failed to load 5-level market depth.');
      }
      setDepth(data.depth || null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch market depth.');
      setDepth(null);
    } finally {
      setLoading(false);
    }
  }, [isOpen, target, exchange, sandboxMode]);

  useEffect(() => {
    fetchDepth();
  }, [fetchDepth]);

  useEffect(() => {
    if (!isOpen || !target || !sandboxMode) return;
    const timer = window.setInterval(async () => {
      try {
        let url = '';
        if (target.kind === 'OPTION') {
          const params = new URLSearchParams({
            instrument: 'OPTION',
            underlying: target.underlying,
            expiry: target.expiry,
            strikePrice: String(target.strikePrice),
            optionType: target.optionType,
            sandbox: 'true',
          });
          url = `/api/market/depth/${encodeURIComponent(target.underlying)}?${params.toString()}`;
        } else {
          const params = new URLSearchParams({
            exchange,
            sandbox: 'true',
          });
          url = `/api/market/depth/${encodeURIComponent(target.symbol)}?${params.toString()}`;
        }
        const res = await fetch(url, { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        if (data.depth) setDepth(data.depth);
      } catch {
        // Ignore silent live refresh errors
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isOpen, target, exchange, sandboxMode]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen || !target) return null;

  const isEquity = target.kind === 'EQUITY';
  const maxBidQty = Math.max(1, ...(depth?.bids.map((b) => b.qty) || [1]));
  const maxAskQty = Math.max(1, ...(depth?.asks.map((a) => a.qty) || [1]));
  const totalDepthQty = (depth?.totalBidQty || 0) + (depth?.totalAskQty || 0);
  const bidPressurePct =
    totalDepthQty > 0 ? ((depth?.totalBidQty || 0) / totalDepthQty) * 100 : 50;
  const askPressurePct = 100 - bidPressurePct;
  const positiveChange = (depth?.changePercent ?? 0) >= 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="market-depth-modal-title"
    >
      <div className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] shadow-2xl overflow-hidden">
        {/* Kite / Upstox Top Instrument Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <Layers className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                Market Depth (Level 2 · 5-Level Book)
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono font-semibold text-amber-700 dark:text-amber-400">
                {depth?.priceSource || (sandboxMode ? 'DEMO DATA' : 'UNAVAILABLE')}
              </span>
            </div>

            <div className="mt-1 flex flex-wrap items-center gap-2.5">
              <CompanyLogo
                symbol={target.kind === 'EQUITY' ? target.symbol : target.underlying}
                companyName={depth?.displayName}
                size="md"
              />
              <h2
                id="market-depth-modal-title"
                className="font-display text-lg font-bold text-slate-900 dark:text-white truncate"
              >
                {depth?.symbol ||
                  (target.kind === 'EQUITY'
                    ? target.symbol
                    : target.contractSymbol || `${target.underlying} ${target.strikePrice} ${target.optionType}`)}
              </h2>
              <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                {depth?.exchange || (isEquity ? exchange : 'NFO')}
              </span>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-md">
              {depth?.displayName || 'NSE / BSE Order Book Snapshot'}
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {depth?.ltp !== null && depth?.ltp !== undefined && (
              <div className="text-right font-mono tabular-nums">
                <p className="text-lg font-bold text-slate-900 dark:text-white">
                  ₹{depth.ltp.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </p>
                {depth.changePercent !== null && (
                  <p
                    className={`inline-flex items-center gap-0.5 text-[11px] font-semibold ${
                      positiveChange
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {positiveChange ? (
                      <ArrowUpRight className="w-3 h-3" />
                    ) : (
                      <ArrowDownRight className="w-3 h-3" />
                    )}
                    {positiveChange ? '+' : ''}
                    {(depth.change ?? 0).toFixed(2)} ({positiveChange ? '+' : ''}
                    {depth.changePercent.toFixed(2)}%)
                  </p>
                )}
              </div>
            )}

            {isEquity && (
              <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 border border-slate-200 dark:border-slate-700 text-[11px] font-mono font-semibold">
                {(['NSE', 'BSE'] as const).map((ex) => (
                  <button
                    key={ex}
                    type="button"
                    onClick={() => setExchange(ex)}
                    className={`px-2.5 py-1 rounded-md transition-colors ${
                      exchange === ex
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {ex}
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={fetchDepth}
              aria-label="Refresh market depth"
              title="Refresh order book"
              className="p-2 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close market depth modal"
              className="p-2 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {loading && !depth ? (
            <div className="py-10 text-center text-xs text-slate-500">
              Loading 5-level Bid/Ask order book...
            </div>
          ) : error ? (
            <div className="p-4 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          ) : !depth || depth.dataQuality === 'UNAVAILABLE' ? (
            <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B101B] text-center space-y-1.5">
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Market Depth Unavailable in Directory-Only Mode
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Enable Demo Mode (or connect a licensed market feed) to inspect the 5-level Bid/Ask
                order book.
              </p>
            </div>
          ) : (
            <>
              {/* Buy / Sell Depth Imbalance Strip */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                  <span className="font-semibold text-blue-700 dark:text-blue-400">
                    Buyers {bidPressurePct.toFixed(1)}% ({depth.totalBidQty.toLocaleString('en-IN')})
                  </span>
                  <span className="font-sans text-[11px] text-slate-400">Order Book Pressure</span>
                  <span className="font-semibold text-red-600 dark:text-red-400">
                    ({depth.totalAskQty.toLocaleString('en-IN')}) {askPressurePct.toFixed(1)}% Sellers
                  </span>
                </div>
                <div className="h-2 w-full rounded-full overflow-hidden flex bg-slate-100 dark:bg-slate-800">
                  <div
                    className="h-full bg-blue-600 dark:bg-blue-500 transition-all"
                    style={{ width: `${bidPressurePct}%` }}
                  />
                  <div
                    className="h-full bg-red-600 dark:bg-red-500 transition-all"
                    style={{ width: `${askPressurePct}%` }}
                  />
                </div>
              </div>

              {/* Kite / Upstox 5-Level Side-by-Side Bid / Ask Table */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                <div className="grid grid-cols-2 divide-x divide-slate-200 dark:divide-slate-800">
                  {/* BIDS (Left) */}
                  <table className="w-full text-xs font-mono tabular-nums">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-900/70 border-b border-slate-200 dark:border-slate-800 font-sans text-[11px] text-slate-500 dark:text-slate-400">
                        <th className="py-2 px-3 text-left font-medium">Bid</th>
                        <th className="py-2 px-2 text-right font-medium">Orders</th>
                        <th className="py-2 px-3 text-right font-medium">Qty</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                      {depth.bids.map((row, idx) => {
                        const widthPct = Math.round((row.qty / maxBidQty) * 100);
                        return (
                          <tr
                            key={`bid-${idx}`}
                            className="hover:bg-blue-50/40 dark:hover:bg-blue-950/20 transition-colors"
                          >
                            <td className="py-2 px-3 text-left font-semibold text-blue-700 dark:text-blue-400">
                              ₹{row.price.toFixed(2)}
                            </td>
                            <td className="py-2 px-2 text-right text-slate-500 dark:text-slate-400">
                              {row.orders}
                            </td>
                            <td className="py-2 px-3 text-right relative">
                              <span
                                className="absolute inset-y-0.5 right-0 bg-blue-500/12 dark:bg-blue-500/20 pointer-events-none"
                                style={{ width: `${widthPct}%` }}
                                aria-hidden="true"
                              />
                              <span className="relative z-10 font-semibold text-blue-700 dark:text-blue-300">
                                {row.qty.toLocaleString('en-IN')}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                      <tr className="bg-slate-50/80 dark:bg-slate-900/50 border-t border-slate-200 dark:border-slate-800">
                        <td
                          colSpan={2}
                          className="py-2 px-3 text-left font-sans text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                        >
                          Total Bid Qty
                        </td>
                        <td className="py-2 px-3 text-right font-bold text-blue-700 dark:text-blue-400">
                          {depth.totalBidQty.toLocaleString('en-IN')}
                        </td>
                      </tr>
                    </tbody>
                  </table>

                  {/* ASKS / OFFERS (Right) */}
                  <table className="w-full text-xs font-mono tabular-nums">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-900/70 border-b border-slate-200 dark:border-slate-800 font-sans text-[11px] text-slate-500 dark:text-slate-400">
                        <th className="py-2 px-3 text-left font-medium">Offer</th>
                        <th className="py-2 px-2 text-right font-medium">Orders</th>
                        <th className="py-2 px-3 text-right font-medium">Qty</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                      {depth.asks.map((row, idx) => {
                        const widthPct = Math.round((row.qty / maxAskQty) * 100);
                        return (
                          <tr
                            key={`ask-${idx}`}
                            className="hover:bg-red-50/40 dark:hover:bg-red-950/20 transition-colors"
                          >
                            <td className="py-2 px-3 text-left font-semibold text-red-600 dark:text-red-400">
                              ₹{row.price.toFixed(2)}
                            </td>
                            <td className="py-2 px-2 text-right text-slate-500 dark:text-slate-400">
                              {row.orders}
                            </td>
                            <td className="py-2 px-3 text-right relative">
                              <span
                                className="absolute inset-y-0.5 right-0 bg-red-500/12 dark:bg-red-500/20 pointer-events-none"
                                style={{ width: `${widthPct}%` }}
                                aria-hidden="true"
                              />
                              <span className="relative z-10 font-semibold text-red-600 dark:text-red-300">
                                {row.qty.toLocaleString('en-IN')}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                      <tr className="bg-slate-50/80 dark:bg-slate-900/50 border-t border-slate-200 dark:border-slate-800">
                        <td
                          colSpan={2}
                          className="py-2 px-3 text-left font-sans text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                        >
                          Total Offer Qty
                        </td>
                        <td className="py-2 px-3 text-right font-bold text-red-600 dark:text-red-400">
                          {depth.totalAskQty.toLocaleString('en-IN')}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Bottom OHLC & Exchange Telemetry Strip (Kite / Upstox style) */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B101B] p-3.5 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono tabular-nums">
                <div>
                  <span className="font-sans text-[11px] text-slate-500 dark:text-slate-400 block">
                    Open
                  </span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    ₹{(depth.ohlc.open ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </span>
                </div>
                <div>
                  <span className="font-sans text-[11px] text-slate-500 dark:text-slate-400 block">
                    High
                  </span>
                  <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                    ₹{(depth.ohlc.high ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </span>
                </div>
                <div>
                  <span className="font-sans text-[11px] text-slate-500 dark:text-slate-400 block">
                    Low
                  </span>
                  <span className="font-semibold text-red-600 dark:text-red-400">
                    ₹{(depth.ohlc.low ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </span>
                </div>
                <div>
                  <span className="font-sans text-[11px] text-slate-500 dark:text-slate-400 block">
                    Prev. Close
                  </span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    ₹{(depth.ohlc.prevClose ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </span>
                </div>
                <div>
                  <span className="font-sans text-[11px] text-slate-500 dark:text-slate-400 block">
                    Volume
                  </span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {(depth.ohlc.volume ?? 0).toLocaleString('en-IN')}
                  </span>
                </div>
                <div>
                  <span className="font-sans text-[11px] text-slate-500 dark:text-slate-400 block">
                    Avg. Price (ATP)
                  </span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    ₹{(depth.ohlc.avgTradedPrice ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </span>
                </div>
                <div>
                  <span className="font-sans text-[11px] text-slate-500 dark:text-slate-400 block">
                    LTQ · LTT
                  </span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {depth.ohlc.lastTradedQty ?? 0} · {depth.ohlc.lastTradedAt}
                  </span>
                </div>
                <div>
                  <span className="font-sans text-[11px] text-slate-500 dark:text-slate-400 block">
                    Circuit (L / U)
                  </span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {depth.ohlc.lowerCircuit?.toFixed(2)} / {depth.ohlc.upperCircuit?.toFixed(2)}
                  </span>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer Action Bar */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B101B] flex flex-wrap items-center justify-between gap-3">
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            {depth?.asOf || 'Reference snapshot'}
          </span>

          <div className="flex items-center gap-2">
            {onTradeAction && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onTradeAction('BUY', isEquity ? exchange : undefined);
                    onClose();
                  }}
                  className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold whitespace-nowrap"
                >
                  Buy Order
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onTradeAction('SELL', isEquity ? exchange : undefined);
                    onClose();
                  }}
                  className="px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold whitespace-nowrap"
                >
                  Sell Order
                </button>
              </>
            )}

            {onOpenPaperTrading && target.kind === 'EQUITY' && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenPaperTrading(target.symbol);
                }}
                className="px-3.5 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold whitespace-nowrap"
              >
                Paper Trade {target.symbol}
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
