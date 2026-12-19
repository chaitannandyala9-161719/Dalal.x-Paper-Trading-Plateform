import React from 'react';
import { Database, AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { MarketProviderStatus } from '../types/domain.ts';

interface DataStatusBannerProps {
  providerStatus: MarketProviderStatus | null;
  sandboxMode: boolean;
  onToggleSandbox: (enabled: boolean) => void;
}

export const DataStatusBanner: React.FC<DataStatusBannerProps> = ({
  providerStatus,
  sandboxMode,
  onToggleSandbox,
}) => {
  if (!providerStatus) return null;

  if (providerStatus.configured) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/20 text-xs">
        <div className="flex items-center gap-2 text-emerald-900 dark:text-emerald-200">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>
            <strong className="font-semibold">Market Feed Connected:</strong>{' '}
            {providerStatus.providerName} · Freshness: {providerStatus.dataFreshness}
          </span>
        </div>
        <span className="text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">
          Checked {new Date(providerStatus.lastCheckedAt).toLocaleTimeString()}
        </span>
      </div>
    );
  }

  if (sandboxMode) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-xl border border-amber-300 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/25 text-xs">
        <div className="flex items-center gap-2 text-amber-950 dark:text-amber-200">
          <Database className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
          <span>
            <strong className="font-semibold">DEMO MODE ACTIVE — Simulated Practice Data:</strong>{' '}
            Equities, indices, and options prices use backend simulated snapshots with virtual
            practice funds. No real money or live brokerage connection required.
          </span>
        </div>
        <button
          type="button"
          onClick={() => onToggleSandbox(false)}
          className="px-3 py-1 rounded-lg bg-amber-900/10 dark:bg-amber-200/10 hover:bg-amber-900/20 text-amber-950 dark:text-amber-100 font-medium whitespace-nowrap shrink-0 transition-colors"
        >
          Directory-Only View
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs">
      <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
        <AlertTriangle className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
        <span>
          <strong className="font-semibold">Live Market Data Feed Not Connected:</strong> Exchange
          directory &amp; manual ledgers are active. Switch to Demo Mode to view simulated prices.
        </span>
      </div>
      <button
        type="button"
        onClick={() => onToggleSandbox(true)}
        className="px-3 py-1 rounded-lg bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white font-medium whitespace-nowrap shrink-0 transition-colors"
      >
        Enable Demo Mode
      </button>
    </div>
  );
};
