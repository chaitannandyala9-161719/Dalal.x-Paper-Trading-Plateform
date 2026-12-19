import React, { useEffect, useState } from 'react';
import { CandlestickChart, Compass, Info, Plus, Scale, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import type { IndianStockRecord } from '../types/domain.ts';
import { CompanyLogo } from '../components/CompanyLogo.tsx';

interface StockCompareViewProps {
  onSelectStock: (symbol: string) => void;
  onPaperTrade: (symbol: string) => void;
}

const DEFAULT_PICKS = ['RELIANCE', 'TCS', 'HDFCBANK'];

interface RatioRow {
  label: string;
  beginnerHint: string;
  getValue: (s: IndianStockRecord) => number | null;
  format: (v: number) => string;
  prefer: 'high' | 'low' | 'none';
}

const RATIO_ROWS: RatioRow[] = [
  {
    label: 'Last Price',
    beginnerHint: 'Latest demo/market traded price per share.',
    getValue: (s) => s.lastPrice,
    format: (v) => `₹${v.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`,
    prefer: 'none',
  },
  {
    label: 'Market Cap (₹ Cr)',
    beginnerHint: 'Total market value of all shares (company size).',
    getValue: (s) => s.marketCapCr,
    format: (v) => `₹${Math.round(v).toLocaleString('en-IN')} Cr`,
    prefer: 'none',
  },
  {
    label: 'P/E Ratio',
    beginnerHint: 'Price paid per ₹1 of annual profit. Lower can mean cheaper, compare within same sector.',
    getValue: (s) => s.financials?.peRatio ?? null,
    format: (v) => `${v.toFixed(1)}x`,
    prefer: 'low',
  },
  {
    label: 'P/B Ratio',
    beginnerHint: 'Share price compared to net asset book value per share.',
    getValue: (s) => s.financials?.pbRatio ?? null,
    format: (v) => `${v.toFixed(2)}x`,
    prefer: 'low',
  },
  {
    label: 'ROE (%)',
    beginnerHint: 'Return on Equity — how efficiently profit is generated from shareholder funds.',
    getValue: (s) => s.financials?.roePercent ?? null,
    format: (v) => `${v.toFixed(1)}%`,
    prefer: 'high',
  },
  {
    label: 'ROCE (%)',
    beginnerHint: 'Return on Capital Employed — return across both equity and debt capital.',
    getValue: (s) => s.financials?.rocePercent ?? null,
    format: (v) => `${v.toFixed(1)}%`,
    prefer: 'high',
  },
  {
    label: 'Debt / Equity',
    beginnerHint: 'Lower usually indicates less borrowing risk (banks naturally hold higher leverage).',
    getValue: (s) => s.financials?.debtToEquity ?? null,
    format: (v) => `${v.toFixed(2)}`,
    prefer: 'low',
  },
  {
    label: 'Dividend Yield (%)',
    beginnerHint: 'Annual cash dividend as a percentage of the current share price.',
    getValue: (s) => s.financials?.dividendYieldPercent ?? null,
    format: (v) => `${v.toFixed(2)}%`,
    prefer: 'high',
  },
  {
    label: 'EPS (₹)',
    beginnerHint: 'Earnings Per Share — company profit divided by total shares.',
    getValue: (s) => s.financials?.eps ?? null,
    format: (v) => `₹${v.toFixed(2)}`,
    prefer: 'high',
  },
];

export const StockCompareView: React.FC<StockCompareViewProps> = ({
  onSelectStock,
  onPaperTrade,
}) => {
  const { sandboxMode, experienceMode } = useAuth();
  const [directory, setDirectory] = useState<IndianStockRecord[]>([]);
  const [selectedSymbols, setSelectedSymbols] = useState<string[]>(DEFAULT_PICKS);
  const [addChoice, setAddChoice] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetch(`/api/market/stocks?sandbox=${sandboxMode ? 'true' : 'false'}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const list: IndianStockRecord[] = d?.stocks || [];
        setDirectory(list);
        if (list.length > 0) {
          setSelectedSymbols((prev) => {
            const valid = prev.filter((sym) => list.some((s) => s.symbol === sym));
            return valid.length >= 2 ? valid : list.slice(0, 3).map((s) => s.symbol);
          });
        }
      })
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, [sandboxMode]);

  const compared = selectedSymbols
    .map((sym) => directory.find((s) => s.symbol === sym))
    .filter((s): s is IndianStockRecord => Boolean(s));

  const handleAdd = (symbol: string) => {
    if (!symbol || selectedSymbols.includes(symbol) || selectedSymbols.length >= 3) return;
    setSelectedSymbols((prev) => [...prev, symbol]);
    setAddChoice('');
  };

  const handleRemove = (symbol: string) => {
    if (selectedSymbols.length <= 1) return;
    setSelectedSymbols((prev) => prev.filter((s) => s !== symbol));
  };

  return (
    <div className="space-y-6 max-w-6xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Scale className="w-6 h-6 text-blue-700 dark:text-blue-400" />
            <span>Compare NSE/BSE Stocks</span>
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Compare up to 3 Indian equities side-by-side across valuation, profitability, and debt
            ratios.
          </p>
        </div>

        {selectedSymbols.length < 3 && directory.length > 0 && (
          <div className="flex items-center gap-2">
            <select
              value={addChoice}
              onChange={(e) => setAddChoice(e.target.value)}
              className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              <option value="">Add a stock to compare...</option>
              {directory
                .filter((s) => !selectedSymbols.includes(s.symbol))
                .map((s) => (
                  <option key={s.symbol} value={s.symbol}>
                    {s.symbol} — {s.companyName}
                  </option>
                ))}
            </select>
            <button
              type="button"
              onClick={() => handleAdd(addChoice)}
              disabled={!addChoice}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold disabled:opacity-40"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
          </div>
        )}
      </div>

      {/* Selected Stock Quick Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {compared.map((stock) => {
          const pos = (stock.changePercent ?? 0) >= 0;
          const low = stock.week52Low ?? 0;
          const high = stock.week52High ?? 0;
          const rangePct =
            high > low && stock.lastPrice
              ? Math.max(0, Math.min(100, ((stock.lastPrice - low) / (high - low)) * 100))
              : 50;

          return (
            <div
              key={stock.symbol}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <CompanyLogo symbol={stock.symbol} size="md" />
                  <div className="min-w-0">
                    <p className="font-mono text-sm font-bold text-slate-900 dark:text-white truncate">
                      {stock.symbol}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">{stock.companyName}</p>
                  </div>
                </div>
                {selectedSymbols.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleRemove(stock.symbol)}
                    aria-label={`Remove ${stock.symbol}`}
                    className="p-1 rounded-md text-slate-400 hover:text-red-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="flex items-baseline justify-between">
                <span className="font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-white">
                  {stock.lastPrice !== null
                    ? `₹${stock.lastPrice.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
                    : '—'}
                </span>
                {stock.changePercent !== null && (
                  <span
                    className={`font-mono text-xs font-semibold tabular-nums ${
                      pos
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {pos ? '+' : ''}
                    {stock.changePercent.toFixed(2)}%
                  </span>
                )}
              </div>

              <div className="space-y-1 text-[11px] text-slate-500">
                <div className="flex justify-between font-mono">
                  <span>52W L: ₹{low ? low.toLocaleString('en-IN') : '—'}</span>
                  <span>52W H: ₹{high ? high.toLocaleString('en-IN') : '—'}</span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-blue-600 dark:bg-blue-400"
                    style={{ width: `${rangePct}%` }}
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onSelectStock(stock.symbol)}
                  className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Compass className="w-3.5 h-3.5" />
                  <span>Chart</span>
                </button>
                <button
                  type="button"
                  onClick={() => onPaperTrade(stock.symbol)}
                  className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-[11px] font-semibold"
                >
                  <CandlestickChart className="w-3.5 h-3.5" />
                  <span>Paper Trade</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Ratio Comparison Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="bg-slate-50 dark:bg-[#0E1420] border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <th className="py-3 px-4 font-semibold min-w-[200px]">Metric</th>
                {compared.map((s) => (
                  <th key={s.symbol} className="py-3 px-4 font-mono font-bold text-slate-900 dark:text-white">
                    {s.symbol}
                    <div className="font-sans font-normal text-[11px] text-slate-400">{s.sector}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
              {loading && (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-slate-500">
                    Loading stock ratios...
                  </td>
                </tr>
              )}
              {!loading &&
                RATIO_ROWS.map((row) => {
                  const vals = compared.map((s) => row.getValue(s));
                  const numericVals = vals.filter((v): v is number => typeof v === 'number');
                  const bestVal =
                    numericVals.length >= 2 && row.prefer !== 'none'
                      ? row.prefer === 'high'
                        ? Math.max(...numericVals)
                        : Math.min(...numericVals)
                      : null;

                  return (
                    <tr key={row.label} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-800 dark:text-slate-200">
                          {row.label}
                        </p>
                        {experienceMode === 'beginner' && (
                          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                            {row.beginnerHint}
                          </p>
                        )}
                      </td>
                      {compared.map((stock, idx) => {
                        const val = vals[idx];
                        const isBest = bestVal !== null && val !== null && val === bestVal;
                        return (
                          <td
                            key={stock.symbol}
                            className={`py-3 px-4 font-mono tabular-nums ${
                              isBest
                                ? 'text-emerald-700 dark:text-emerald-400 font-bold bg-emerald-50/50 dark:bg-emerald-950/20'
                                : 'text-slate-800 dark:text-slate-200'
                            }`}
                          >
                            {val !== null ? row.format(val) : 'N/A'}
                            {isBest && (
                              <span className="ml-1.5 text-[10px] font-sans font-semibold text-emerald-600 dark:text-emerald-400">
                                ★
                              </span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
        <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0E1420] flex items-center gap-2 text-[11px] text-slate-500">
          <Info className="w-3.5 h-3.5 shrink-0" />
          <span>
            ★ marks the strongest numerical figure among the selected stocks for reference only—not
            a buy or sell signal. Always compare companies within similar sectors.
          </span>
        </div>
      </div>
    </div>
  );
};
