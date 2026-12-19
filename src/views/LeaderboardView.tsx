import React, { useCallback, useEffect, useState } from 'react';
import { Award, Trophy } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import type { AppSection, LeaderboardEntry } from '../types/domain.ts';

interface LeaderboardViewProps {
  onNavigate: (section: AppSection) => void;
  onRequireAuth: () => void;
}

export const LeaderboardView: React.FC<LeaderboardViewProps> = ({
  onNavigate,
  onRequireAuth,
}) => {
  const { firebaseUser } = useAuth();
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadLeaderboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = firebaseUser
        ? await authFetch('/api/leaderboard')
        : await fetch('/api/leaderboard');
      if (!res.ok) throw new Error('Failed to load leaderboard.');
      const data = await res.json();
      setEntries(data.leaderboard || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load leaderboard.');
    } finally {
      setLoading(false);
    }
  }, [firebaseUser]);

  useEffect(() => {
    loadLeaderboard();
  }, [loadLeaderboard]);

  const topThree = entries.slice(0, 3);
  const myEntry = entries.find((e) => e.isCurrentUser) || null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Paper Trading Leaderboard
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Global portfolio performance rankings computed from ₹10,00,000 starting virtual capital
            (valued using DEMO DATA reference quotes).
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('challenges')}
            className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium"
          >
            Weekly &amp; Monthly Challenges
          </button>
          <button
            type="button"
            onClick={() => (firebaseUser ? onNavigate('paper-trading') : onRequireAuth())}
            className="px-3 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
          >
            Trade to Climb Ranks
          </button>
        </div>
      </div>

      {myEntry && (
        <div className="rounded-xl border border-blue-200 dark:border-blue-900/70 bg-blue-50/70 dark:bg-blue-950/25 p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Award className="w-5 h-5 text-blue-700 dark:text-blue-400" />
            <div>
              <p className="text-xs font-semibold text-slate-900 dark:text-white">
                Your Current Rank: #{myEntry.rank} ({myEntry.displayName})
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300 font-mono tabular-nums mt-0.5">
                Equity ₹{myEntry.totalEquityValue.toLocaleString('en-IN')} · Return{' '}
                {myEntry.returnPct >= 0 ? '+' : ''}
                {myEntry.returnPct.toFixed(2)}% · {myEntry.tradesCount} executed trade(s)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('portfolio')}
            className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline"
          >
            Inspect My Portfolio
          </button>
        </div>
      )}

      {/* Top 3 Podium */}
      {topThree.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {topThree.map((entry) => {
            const pos = entry.returnPct >= 0;
            return (
              <div
                key={entry.userId}
                className={`p-5 rounded-xl border ${
                  entry.isCurrentUser
                    ? 'border-blue-600 dark:border-blue-500 bg-white dark:bg-[#111827]'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-slate-500 dark:text-slate-400">
                    Rank #{entry.rank}
                  </span>
                  <Trophy
                    className={`w-4 h-4 ${
                      entry.rank === 1
                        ? 'text-amber-500'
                        : entry.rank === 2
                          ? 'text-slate-400'
                          : 'text-amber-700'
                    }`}
                  />
                </div>
                <p className="mt-2 font-display text-base font-bold text-slate-900 dark:text-white truncate">
                  {entry.displayName}
                  {entry.isCurrentUser && (
                    <span className="ml-2 text-xs font-sans font-medium text-blue-700 dark:text-blue-400">
                      (You)
                    </span>
                  )}
                </p>
                <div className="mt-3 flex items-baseline justify-between font-mono tabular-nums">
                  <span className="text-lg font-bold text-slate-900 dark:text-white">
                    ₹{entry.totalEquityValue.toLocaleString('en-IN')}
                  </span>
                  <span
                    className={`text-xs font-bold ${
                      pos
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {pos ? '+' : ''}
                    {entry.returnPct.toFixed(2)}%
                  </span>
                </div>
                <p className="mt-2 text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  {entry.tradesCount} trades · P&amp;L {entry.totalPnl >= 0 ? '+' : ''}₹
                  {entry.totalPnl.toLocaleString('en-IN')}
                </p>
              </div>
            );
          })}
        </div>
      )}

      {error && (
        <div className="p-3 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Full Rankings Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-x-auto">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            All Ranked Paper Traders ({entries.length})
          </h2>
          <span className="font-mono text-[11px] text-amber-700 dark:text-amber-400">
            DEMO DATA Valuation
          </span>
        </div>

        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
              <th className="py-3 px-4 font-semibold">Rank</th>
              <th className="py-3 px-4 font-semibold">Trader</th>
              <th className="py-3 px-4 font-semibold text-right">Portfolio Equity</th>
              <th className="py-3 px-4 font-semibold text-right hidden md:table-cell">Invested</th>
              <th className="py-3 px-4 font-semibold text-right hidden md:table-cell">
                Available Cash
              </th>
              <th className="py-3 px-4 font-semibold text-right">Total P&amp;L</th>
              <th className="py-3 px-4 font-semibold text-right">Return %</th>
              <th className="py-3 px-4 font-semibold text-right">Trades</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 font-mono tabular-nums">
            {loading ? (
              <tr>
                <td colSpan={8} className="py-8 text-center font-sans text-slate-500">
                  Calculating leaderboard rankings...
                </td>
              </tr>
            ) : entries.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-8 text-center font-sans text-slate-500">
                  No virtual traders registered yet. Sign in to claim the #1 spot.
                </td>
              </tr>
            ) : (
              entries.map((row) => {
                const pos = row.returnPct >= 0;
                return (
                  <tr
                    key={row.userId}
                    className={
                      row.isCurrentUser
                        ? 'bg-blue-50/70 dark:bg-blue-950/30 font-semibold'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }
                  >
                    <td className="py-3 px-4 font-bold">#{row.rank}</td>
                    <td className="py-3 px-4 font-sans text-slate-900 dark:text-white">
                      {row.displayName}
                      {row.isCurrentUser && (
                        <span className="ml-1.5 text-[11px] font-semibold text-blue-700 dark:text-blue-400">
                          (You)
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold">
                      ₹{row.totalEquityValue.toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 px-4 text-right hidden md:table-cell text-slate-600 dark:text-slate-300">
                      ₹{row.investedAmount.toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 px-4 text-right hidden md:table-cell text-slate-600 dark:text-slate-300">
                      ₹{row.availableBalance.toLocaleString('en-IN')}
                    </td>
                    <td
                      className={`py-3 px-4 text-right ${
                        row.totalPnl >= 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {row.totalPnl >= 0 ? '+' : ''}₹{row.totalPnl.toLocaleString('en-IN')}
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-bold ${
                        pos
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {pos ? '+' : ''}
                      {row.returnPct.toFixed(2)}%
                    </td>
                    <td className="py-3 px-4 text-right">{row.tradesCount}</td>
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
