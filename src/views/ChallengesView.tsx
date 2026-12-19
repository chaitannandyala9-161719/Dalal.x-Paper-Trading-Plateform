import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Calendar, CheckCircle2, Trophy, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import type { AppSection, CompetitionRecord } from '../types/domain.ts';

interface ChallengesViewProps {
  onNavigate: (section: AppSection) => void;
  onRequireAuth: () => void;
}

export const ChallengesView: React.FC<ChallengesViewProps> = ({
  onNavigate,
  onRequireAuth,
}) => {
  const { firebaseUser } = useAuth();
  const [competitions, setCompetitions] = useState<CompetitionRecord[]>([]);
  const [filter, setFilter] = useState<'ALL' | 'WEEKLY' | 'MONTHLY' | 'COMPLETED'>('ALL');
  const [loading, setLoading] = useState(true);
  const [joiningId, setJoiningId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadCompetitions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = firebaseUser
        ? await authFetch('/api/competitions')
        : await fetch('/api/competitions');
      if (!res.ok) throw new Error('Failed to load trading challenges.');
      const data = await res.json();
      setCompetitions(data.competitions || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load challenges.');
    } finally {
      setLoading(false);
    }
  }, [firebaseUser]);

  useEffect(() => {
    loadCompetitions();
  }, [loadCompetitions]);

  const filtered = useMemo(() => {
    return competitions.filter((c) => {
      if (filter === 'WEEKLY') return c.cadence === 'WEEKLY' && c.status !== 'COMPLETED';
      if (filter === 'MONTHLY') return c.cadence === 'MONTHLY' && c.status !== 'COMPLETED';
      if (filter === 'COMPLETED') return c.status === 'COMPLETED';
      return true;
    });
  }, [competitions, filter]);

  const handleJoin = async (comp: CompetitionRecord) => {
    if (!firebaseUser) {
      onRequireAuth();
      return;
    }
    setJoiningId(comp.id);
    setError(null);
    setFeedback(null);
    try {
      const res = await authFetch(`/api/competitions/${comp.id}/join`, {
        method: 'POST',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Could not join competition.');
        return;
      }
      setFeedback(`Successfully entered "${comp.title}". Trades executed in Paper Trading now track toward your challenge standing.`);
      await loadCompetitions();
    } catch {
      setError('Unable to join competition.');
    } finally {
      setJoiningId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Weekly &amp; Monthly Trading Challenges
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Compete in structured virtual trading rounds, benchmark portfolio returns, and inspect
            historical competition standings.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('leaderboard')}
            className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium"
          >
            Global Leaderboard
          </button>
          <button
            type="button"
            onClick={() => onNavigate('paper-trading')}
            className="px-3 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
          >
            Open Paper Trading
          </button>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 text-xs">
        {(
          [
            { id: 'ALL', label: 'All Challenges' },
            { id: 'WEEKLY', label: 'Active Weekly' },
            { id: 'MONTHLY', label: 'Active Monthly' },
            { id: 'COMPLETED', label: 'Past & Completed' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
              filter === tab.id
                ? 'bg-white dark:bg-[#0B0F17] text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="p-3 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}
      {feedback && (
        <div className="p-3 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {loading ? (
        <div className="p-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-center text-xs text-slate-500">
          Loading trading challenges...
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-center text-xs text-slate-500">
          No competitions match the selected filter.
        </div>
      ) : (
        <div className="space-y-6">
          {filtered.map((comp) => (
            <div
              key={comp.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-hidden"
            >
              <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-start justify-between gap-4">
                <div className="max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-mono font-semibold text-blue-700 dark:text-blue-400">
                      {comp.cadence}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={`font-mono font-semibold ${
                        comp.status === 'ACTIVE'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-500'
                      }`}
                    >
                      {comp.status}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 font-mono">
                      <Calendar className="w-3.5 h-3.5" />
                      {comp.startDate} to {comp.endDate}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 font-mono">
                      <Users className="w-3.5 h-3.5" />
                      {comp.participantCount} participant(s)
                    </span>
                  </div>

                  <h2 className="mt-1.5 font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Trophy className="w-4 h-4 text-amber-500 shrink-0" />
                    <span>{comp.title}</span>
                  </h2>
                  <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {comp.description}
                  </p>
                  <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
                    Rules: {comp.rules}
                  </p>
                </div>

                <div className="flex flex-col items-end gap-2 shrink-0">
                  {comp.joined && comp.myStanding ? (
                    <div className="p-3 rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 text-right font-mono tabular-nums">
                      <p className="text-[11px] font-sans font-semibold text-emerald-800 dark:text-emerald-300">
                        Joined · Rank #{comp.myStanding.rank}
                      </p>
                      <p className="text-sm font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">
                        {comp.myStanding.returnPct >= 0 ? '+' : ''}
                        {comp.myStanding.returnPct.toFixed(2)}%
                      </p>
                    </div>
                  ) : comp.status === 'ACTIVE' ? (
                    <button
                      type="button"
                      disabled={joiningId === comp.id}
                      onClick={() => handleJoin(comp)}
                      className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold disabled:opacity-50"
                    >
                      {joiningId === comp.id ? 'Joining...' : 'Join Challenge'}
                    </button>
                  ) : (
                    <span className="font-mono text-xs text-slate-400">Round Closed</span>
                  )}
                </div>
              </div>

              {/* Standings Table */}
              <div className="overflow-x-auto">
                {comp.standings.length === 0 ? (
                  <p className="p-5 text-xs text-slate-500 dark:text-slate-400">
                    No participants have entered this challenge yet. Click Join Challenge above to
                    record your starting portfolio baseline.
                  </p>
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                        <th className="py-2.5 px-4 font-semibold">Rank</th>
                        <th className="py-2.5 px-4 font-semibold">Participant</th>
                        <th className="py-2.5 px-4 font-semibold text-right">Baseline Equity</th>
                        <th className="py-2.5 px-4 font-semibold text-right">Current Equity</th>
                        <th className="py-2.5 px-4 font-semibold text-right">Challenge Return</th>
                        <th className="py-2.5 px-4 font-semibold text-right">Trades</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 font-mono tabular-nums">
                      {comp.standings.map((st) => {
                        const pos = st.returnPct >= 0;
                        return (
                          <tr
                            key={st.userId}
                            className={
                              st.isCurrentUser
                                ? 'bg-blue-50/70 dark:bg-blue-950/30 font-semibold'
                                : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                            }
                          >
                            <td className="py-2.5 px-4 font-bold">#{st.rank}</td>
                            <td className="py-2.5 px-4 font-sans text-slate-900 dark:text-white">
                              {st.displayName}
                              {st.isCurrentUser && (
                                <span className="ml-1.5 text-[11px] text-blue-700 dark:text-blue-400">
                                  (You)
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-4 text-right text-slate-500">
                              ₹{st.baselinePortfolioValue.toLocaleString('en-IN')}
                            </td>
                            <td className="py-2.5 px-4 text-right font-semibold">
                              ₹{st.currentPortfolioValue.toLocaleString('en-IN')}
                            </td>
                            <td
                              className={`py-2.5 px-4 text-right font-bold ${
                                pos
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-red-600 dark:text-red-400'
                              }`}
                            >
                              {pos ? '+' : ''}
                              {st.returnPct.toFixed(2)}%
                            </td>
                            <td className="py-2.5 px-4 text-right">{st.tradesCount}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
