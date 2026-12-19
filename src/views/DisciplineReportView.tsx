import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Flame,
  ShieldCheck,
  Target,
  TrendingUp,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import type { AppSection, JournalEntryRecord, PaperOrderRecord } from '../types/domain.ts';

interface DisciplineReportViewProps {
  onNavigate: (section: AppSection) => void;
  onRequireAuth: () => void;
}

export const DisciplineReportView: React.FC<DisciplineReportViewProps> = ({
  onNavigate,
  onRequireAuth,
}) => {
  const { firebaseUser } = useAuth();
  const [journal, setJournal] = useState<JournalEntryRecord[]>([]);
  const [orders, setOrders] = useState<PaperOrderRecord[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!firebaseUser) {
      setJournal([]);
      setOrders([]);
      return;
    }
    setLoading(true);
    Promise.all([
      authFetch('/api/journal').then((r) => (r.ok ? r.json() : { entries: [] })),
      authFetch('/api/paper/orders').then((r) => (r.ok ? r.json() : { orders: [] })),
    ])
      .then(([jData, oData]) => {
        setJournal(jData?.entries || []);
        setOrders(oData?.orders || []);
      })
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, [firebaseUser]);

  const metrics = useMemo(() => {
    const executedOrders = orders.filter((o) => o.status === 'EXECUTED');
    const closedJournal = journal.filter((e) => e.outcome !== 'OPEN');
    const wins = closedJournal.filter((e) => e.outcome === 'WIN').length;
    const losses = closedJournal.filter((e) => e.outcome === 'LOSS').length;
    const winRate =
      closedJournal.length > 0 ? Math.round((wins / closedJournal.length) * 100) : 0;

    const totalPnlFromJournal = closedJournal.reduce(
      (sum, e) => sum + (Number(e.realizedPnl) || 0),
      0,
    );
    const totalPnlFromPaper = executedOrders.reduce(
      (sum, o) => sum + (Number(o.realizedPnl) || 0),
      0,
    );
    const netPnl = closedJournal.length > 0 ? totalPnlFromJournal : totalPnlFromPaper;

    const withStopLoss = journal.filter((e) => e.stopLoss && Number(e.stopLoss) > 0).length;
    const withReason = journal.filter(
      (e) => e.entryReason && e.entryReason.trim().length > 4,
    ).length;
    const withLesson = journal.filter(
      (e) => e.lessonsLearned && e.lessonsLearned.trim().length > 4,
    ).length;

    const plannedRatio = journal.length > 0 ? withStopLoss / journal.length : 0;
    const reasonedRatio = journal.length > 0 ? withReason / journal.length : 0;
    const reviewRatio = closedJournal.length > 0 ? withLesson / closedJournal.length : 0;

    // Average planned R:R on entries with entry, SL, and target
    const rrSamples = journal
      .map((e) => {
        const entry = Number(e.entryPrice) || 0;
        const sl = Number(e.stopLoss) || 0;
        const tgt = Number(e.targetPrice) || 0;
        const risk = Math.abs(entry - sl);
        const reward = Math.abs(tgt - entry);
        return entry > 0 && sl > 0 && tgt > 0 && risk > 0 ? reward / risk : null;
      })
      .filter((v): v is number => v !== null);
    const avgRR =
      rrSamples.length > 0
        ? rrSamples.reduce((a, b) => a + b, 0) / rrSamples.length
        : 0;

    // Disciplined streak (most recent entries with SL + entryReason)
    let streak = 0;
    for (const entry of journal) {
      if (entry.stopLoss && Number(entry.stopLoss) > 0 && entry.entryReason?.trim()) {
        streak += 1;
      } else {
        break;
      }
    }

    // Mistake tags frequency
    const mistakeCounts = new Map<string, number>();
    const emotionCounts = new Map<string, number>();
    for (const entry of journal) {
      const m = entry.mistakeTag?.trim();
      if (m && m.toLowerCase() !== 'none') {
        mistakeCounts.set(m, (mistakeCounts.get(m) || 0) + 1);
      }
      const em = entry.emotionTag?.trim();
      if (em) {
        emotionCounts.set(em, (emotionCounts.get(em) || 0) + 1);
      }
    }
    const topMistakes = [...mistakeCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
    const topEmotions = [...emotionCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);

    // Weighted Discipline Score (0-100)
    const disciplineScore =
      journal.length === 0
        ? 0
        : Math.min(
            100,
            Math.round(
              plannedRatio * 40 +
                reasonedRatio * 25 +
                reviewRatio * 20 +
                (avgRR >= 1.5 ? 15 : avgRR > 0 ? 8 : 0),
            ),
          );

    const tips: string[] = [];
    if (journal.length === 0) {
      tips.push('Log your first trade thesis in Trading Journal to unlock your discipline score.');
    } else {
      if (plannedRatio < 0.8) {
        tips.push('Always record a pre-planned Stop-Loss before entering a trade (40% of your score).');
      }
      if (reasonedRatio < 0.7) {
        tips.push('Write down a clear entry reason so you can tell strategy setups from impulse trades.');
      }
      if (closedJournal.length > 0 && reviewRatio < 0.7) {
        tips.push('Add a short lesson learned after closing trades to turn mistakes into edge.');
      }
      if (avgRR > 0 && avgRR < 1.5) {
        tips.push('Aim for a planned Reward-to-Risk ratio of at least 1 : 1.5 before entering.');
      }
      if (topMistakes.length > 0) {
        tips.push(`Focus this week on reducing your #1 repeated mistake: "${topMistakes[0][0]}".`);
      }
      if (tips.length === 0) {
        tips.push('Strong consistency! Keep honoring your pre-trade plan and position-size limits.');
      }
    }

    return {
      executedOrdersCount: executedOrders.length,
      closedCount: closedJournal.length,
      wins,
      losses,
      winRate,
      netPnl,
      avgRR,
      disciplineScore,
      streak,
      withStopLoss,
      withReason,
      withLesson,
      topMistakes,
      topEmotions,
      tips,
    };
  }, [journal, orders]);

  if (!firebaseUser) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-8 text-center max-w-2xl space-y-4">
        <div className="w-12 h-12 mx-auto rounded-full bg-blue-100 dark:bg-blue-950/50 text-blue-700 dark:text-blue-400 flex items-center justify-center">
          <Target className="w-6 h-6" />
        </div>
        <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
          Trading Discipline Report Card
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Sign in with Google to analyze your real Paper Trades and Trading Journal entries—score
          your risk planning, stop-loss consistency, win rate, and top recurring mistakes.
        </p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="px-5 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
        >
          Sign In with Google
        </button>
      </div>
    );
  }

  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (metrics.disciplineScore / 100) * circumference;
  const scoreColor =
    metrics.disciplineScore >= 75
      ? 'text-emerald-500'
      : metrics.disciplineScore >= 45
        ? 'text-amber-500'
        : 'text-red-500';

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldCheck className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
            <span>Trading Discipline Report Card</span>
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Process-focused report built strictly from your own Paper Trades and Trading Journal
            entries.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('journal')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Log Trade</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('paper-trading')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>Paper Trade</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="p-8 text-center text-xs text-slate-500">
          Calculating your discipline metrics...
        </div>
      ) : (
        <>
          {/* Hero Score + KPIs */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 flex flex-col items-center justify-center text-center gap-3">
              <div className="relative w-32 h-32">
                <svg className="w-32 h-32 -rotate-90" viewBox="0 0 120 120">
                  <circle
                    cx="60"
                    cy="60"
                    r={radius}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="10"
                    className="text-slate-200 dark:text-slate-800"
                  />
                  <circle
                    cx="60"
                    cy="60"
                    r={radius}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="10"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={dashOffset}
                    className={`${scoreColor} transition-all duration-700`}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="font-mono text-3xl font-bold text-slate-900 dark:text-white">
                    {metrics.disciplineScore}
                  </span>
                  <span className="text-[10px] uppercase tracking-wider text-slate-400">
                    / 100
                  </span>
                </div>
              </div>
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-white">
                  Discipline Score
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Based on stop-loss planning, entry reasons, R:R &amp; post-trade reviews.
                </p>
              </div>
            </div>

            <div className="lg:col-span-8 grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
                <p className="text-[11px] text-slate-500">Win Rate (Journal)</p>
                <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                  {metrics.winRate}%
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400 font-mono">
                  {metrics.wins}W / {metrics.losses}L ({metrics.closedCount} closed)
                </p>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
                <p className="text-[11px] text-slate-500">Avg Planned R : R</p>
                <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-blue-700 dark:text-blue-400">
                  {metrics.avgRR > 0 ? `1 : ${metrics.avgRR.toFixed(2)}` : '—'}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400">Target ≥ 1 : 1.5</p>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
                <p className="text-[11px] text-slate-500 flex items-center gap-1">
                  <Flame className="w-3.5 h-3.5 text-amber-500" />
                  <span>Disciplined Streak</span>
                </p>
                <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                  {metrics.streak}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400">Consecutive planned trades</p>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
                <p className="text-[11px] text-slate-500">Paper Trades Executed</p>
                <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                  {metrics.executedOrdersCount}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400">{journal.length} journaled</p>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
                <p className="text-[11px] text-slate-500">Net Realized P&amp;L</p>
                <p
                  className={`mt-1 font-mono text-2xl font-bold tabular-nums ${
                    metrics.netPnl >= 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-red-600 dark:text-red-400'
                  }`}
                >
                  {metrics.netPnl >= 0 ? '+' : ''}₹{Math.round(metrics.netPnl).toLocaleString('en-IN')}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400">Simulated / logged</p>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
                <p className="text-[11px] text-slate-500">Stop-Loss Logged</p>
                <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                  {journal.length > 0 ? Math.round((metrics.withStopLoss / journal.length) * 100) : 0}%
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  {metrics.withStopLoss} of {journal.length} entries
                </p>
              </div>
            </div>
          </div>

          {/* Mistake & Emotion Breakdown */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 space-y-3">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-500" />
                <span>Top Mistake Tags</span>
              </h2>
              {metrics.topMistakes.length === 0 ? (
                <p className="text-xs text-slate-500 py-4">
                  No mistake tags logged yet. Tagging mistakes in your Trading Journal helps spot
                  costly habits fast.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {metrics.topMistakes.map(([tag, count]) => {
                    const max = metrics.topMistakes[0][1];
                    return (
                      <div key={tag} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="text-slate-700 dark:text-slate-200 font-medium">
                            {tag}
                          </span>
                          <span className="font-mono text-slate-500">{count}×</span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full bg-amber-500 rounded-full"
                            style={{ width: `${Math.round((count / max) * 100)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 space-y-3">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Emotional State Pattern
              </h2>
              {metrics.topEmotions.length === 0 ? (
                <p className="text-xs text-slate-500 py-4">
                  No emotion tags recorded yet. Track whether you felt calm, anxious, or FOMO on
                  each trade in your journal.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {metrics.topEmotions.map(([tag, count]) => {
                    const max = metrics.topEmotions[0][1];
                    return (
                      <div key={tag} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="text-slate-700 dark:text-slate-200 font-medium">
                            {tag}
                          </span>
                          <span className="font-mono text-slate-500">{count}×</span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full bg-blue-600 rounded-full"
                            style={{ width: `${Math.round((count / max) * 100)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Actionable Coaching Checklist */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Focus Actions for Next Session
            </h2>
            <ul className="space-y-2">
              {metrics.tips.map((tip) => (
                <li key={tip} className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </div>
  );
};
