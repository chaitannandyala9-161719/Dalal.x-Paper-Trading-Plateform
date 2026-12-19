import React, { useEffect, useState } from 'react';
import { ArrowUpRight, ArrowDownRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { FinancialChart } from '../components/FinancialChart.tsx';
import { DataStatusBanner } from '../components/DataStatusBanner.tsx';
import type { IndexSummary, MarketProviderStatus, OhlcBar } from '../types/domain.ts';

interface IndicesViewProps {
  onSelectStock: (symbol: string) => void;
}

export const IndicesView: React.FC<IndicesViewProps> = ({ onSelectStock }) => {
  const { sandboxMode, setSandboxMode } = useAuth();
  const [indices, setIndices] = useState<IndexSummary[]>([]);
  const [activeSymbol, setActiveSymbol] = useState<string>('NIFTY50');
  const [history, setHistory] = useState<OhlcBar[]>([]);
  const [providerStatus, setProviderStatus] = useState<MarketProviderStatus | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function loadIndices() {
      setLoading(true);
      try {
        const res = await fetch(`/api/market/indices?sandbox=${sandboxMode}`);
        if (!res.ok) return;
        const data = await res.json();
        if (!active) return;
        setIndices(data.indices || []);
        setProviderStatus(data.providerStatus);
      } finally {
        if (active) setLoading(false);
      }
    }
    loadIndices();
    return () => {
      active = false;
    };
  }, [sandboxMode]);

  useEffect(() => {
    let active = true;
    fetch(`/api/market/indices/${encodeURIComponent(activeSymbol)}/history?sandbox=${sandboxMode}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d) setHistory(d.history || []);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [activeSymbol, sandboxMode]);

  const current = indices.find((i) => i.symbol === activeSymbol) || indices[0];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Indian Market Indices
        </h1>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Dedicated overview, historical performance charts, and benchmark constituent symbols for
          major NSE and BSE indices.
        </p>
      </div>

      <DataStatusBanner
        providerStatus={providerStatus}
        sandboxMode={sandboxMode}
        onToggleSandbox={setSandboxMode}
      />

      {/* Index Selector Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        {indices.map((idx) => {
          const isSelected = idx.symbol === (current?.symbol || activeSymbol);
          return (
            <button
              key={idx.symbol}
              type="button"
              onClick={() => setActiveSymbol(idx.symbol)}
              className={`px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                isSelected
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {idx.name}
            </button>
          );
        })}
      </div>

      {loading || !current ? (
        <div className="p-10 rounded-xl border border-slate-200 dark:border-slate-800 text-center text-sm text-slate-500">
          Loading index metrics...
        </div>
      ) : (
        <>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {current.exchange} · {current.constituentsCount} Constituents ·{' '}
                  {current.dataQuality === 'DEMO_SANDBOX' ? 'Demo Reference Snapshot' : current.dataQuality}
                </p>
                <h2 className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-white">
                  {current.name}
                </h2>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 max-w-2xl">
                  {current.description}
                </p>
              </div>

              <div className="text-right font-mono tabular-nums">
                <p className="text-3xl font-bold text-slate-900 dark:text-white">
                  {current.lastPrice !== null
                    ? current.lastPrice.toLocaleString('en-IN')
                    : 'Unavailable'}
                </p>
                {current.changePercent !== null && (
                  <p
                    className={`mt-1 inline-flex items-center gap-0.5 text-sm font-semibold ${
                      current.changePercent >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {current.changePercent >= 0 ? (
                      <ArrowUpRight className="w-4 h-4" />
                    ) : (
                      <ArrowDownRight className="w-4 h-4" />
                    )}
                    {current.changePercent >= 0 ? '+' : ''}
                    {current.change?.toFixed(2)} ({current.changePercent >= 0 ? '+' : ''}
                    {current.changePercent.toFixed(2)}%)
                  </p>
                )}
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  Source: {current.source}
                </p>
              </div>
            </div>

            <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-4 font-mono text-xs tabular-nums">
              <div>
                <span className="font-sans text-slate-500 dark:text-slate-400">Open</span>
                <p className="mt-1 font-bold">
                  {current.open !== null ? current.open.toLocaleString('en-IN') : 'Unavailable'}
                </p>
              </div>
              <div>
                <span className="font-sans text-slate-500 dark:text-slate-400">Day High</span>
                <p className="mt-1 font-bold">
                  {current.high !== null ? current.high.toLocaleString('en-IN') : 'Unavailable'}
                </p>
              </div>
              <div>
                <span className="font-sans text-slate-500 dark:text-slate-400">Day Low</span>
                <p className="mt-1 font-bold">
                  {current.low !== null ? current.low.toLocaleString('en-IN') : 'Unavailable'}
                </p>
              </div>
              <div>
                <span className="font-sans text-slate-500 dark:text-slate-400">Prev. Close</span>
                <p className="mt-1 font-bold">
                  {current.prevClose !== null
                    ? current.prevClose.toLocaleString('en-IN')
                    : 'Unavailable'}
                </p>
              </div>
            </div>
          </div>

          <FinancialChart
            data={history}
            title={`${current.name} Index Graph`}
            subtitle={`${current.exchange} · ${current.asOf}`}
            height={360}
            allowCandles={true}
            currencyPrefix=""
            showVolume={false}
          />

          {/* Benchmark Index Comparison Matrix */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                All NSE &amp; BSE Benchmarks
              </h3>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Click any index row to load its graph above
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-2.5 text-left font-medium">Index</th>
                    <th className="px-4 py-2.5 text-left font-medium">Exchange</th>
                    <th className="px-4 py-2.5 text-right font-medium">Last</th>
                    <th className="px-4 py-2.5 text-right font-medium">Change</th>
                    <th className="px-4 py-2.5 text-right font-medium">Day High</th>
                    <th className="px-4 py-2.5 text-right font-medium">Day Low</th>
                    <th className="px-4 py-2.5 text-right font-medium">Constituents</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 font-mono tabular-nums">
                  {indices.map((idx) => {
                    const selected = idx.symbol === current.symbol;
                    const pos = (idx.changePercent ?? 0) >= 0;
                    return (
                      <tr
                        key={idx.symbol}
                        onClick={() => setActiveSymbol(idx.symbol)}
                        className={`cursor-pointer transition-colors ${
                          selected
                            ? 'bg-blue-50/70 dark:bg-blue-950/30'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <td className="px-4 py-2.5 font-sans font-semibold text-slate-900 dark:text-white">
                          {idx.name}
                        </td>
                        <td className="px-4 py-2.5 text-slate-500">{idx.exchange}</td>
                        <td className="px-4 py-2.5 text-right font-bold text-slate-900 dark:text-white">
                          {idx.lastPrice !== null ? idx.lastPrice.toLocaleString('en-IN') : '—'}
                        </td>
                        <td
                          className={`px-4 py-2.5 text-right font-semibold ${
                            pos
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-red-600 dark:text-red-400'
                          }`}
                        >
                          {idx.changePercent !== null
                            ? `${pos ? '+' : ''}${idx.change?.toFixed(2)} (${pos ? '+' : ''}${idx.changePercent.toFixed(2)}%)`
                            : '—'}
                        </td>
                        <td className="px-4 py-2.5 text-right text-slate-600 dark:text-slate-300">
                          {idx.high !== null ? idx.high.toLocaleString('en-IN') : '—'}
                        </td>
                        <td className="px-4 py-2.5 text-right text-slate-600 dark:text-slate-300">
                          {idx.low !== null ? idx.low.toLocaleString('en-IN') : '—'}
                        </td>
                        <td className="px-4 py-2.5 text-right text-slate-500">
                          {idx.constituentsCount}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5">
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
              Tracked Key Constituents
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Select a constituent symbol to open its full company profile and financials.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {current.constituents.map((sym) => (
                <button
                  key={sym}
                  type="button"
                  onClick={() => onSelectStock(sym)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-blue-500 font-mono text-xs font-semibold text-slate-800 dark:text-slate-200 transition-colors"
                >
                  {sym}
                </button>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
