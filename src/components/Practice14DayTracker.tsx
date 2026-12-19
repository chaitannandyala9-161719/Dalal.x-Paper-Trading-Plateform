import React, { useEffect, useState } from 'react';
import { ArrowRight, Bell, CheckCircle2, Circle, RotateCcw } from 'lucide-react';
import type { AppSection } from '../types/domain.ts';
import { requestNotificationPermission, sendBrowserNotification } from '../lib/notifications.ts';
import { playSound } from '../lib/soundEngine.ts';

interface PracticeStep {
  id: string;
  days: string;
  task: string;
  evidence: string;
  targetSection: AppSection;
  ctaLabel: string;
}

const PRACTICE_STEPS: PracticeStep[] = [
  {
    id: 'd1-2',
    days: 'Days 1–2',
    task: 'Learn shares, exchanges, SEBI, broker, demat and trading accounts.',
    evidence: 'Explain the role of each in your own words.',
    targetSection: 'academy',
    ctaLabel: 'Open Stage 1 Guide',
  },
  {
    id: 'd3-4',
    days: 'Days 3–4',
    task: 'Explore a market watchlist; learn symbol, LTP, bid, ask and volume.',
    evidence: 'Read a quote screen without placing an order.',
    targetSection: 'watchlists',
    ctaLabel: 'Open Watchlists',
  },
  {
    id: 'd5-6',
    days: 'Days 5–6',
    task: 'Study candle open, high, low and close on daily charts.',
    evidence: 'Label 10 candles correctly.',
    targetSection: 'flashcards',
    ctaLabel: 'Practice Flashcards',
  },
  {
    id: 'd7-8',
    days: 'Days 7–8',
    task: 'Study trend, support, resistance and volume.',
    evidence: 'Mark zones on 3 historical charts.',
    targetSection: 'explorer',
    ctaLabel: 'Open Market Explorer',
  },
  {
    id: 'd9-10',
    days: 'Days 9–10',
    task: 'Learn market, limit and stop orders using a simulator.',
    evidence: 'Explain what can and cannot be guaranteed.',
    targetSection: 'paper-trading',
    ctaLabel: 'Open Paper Trading',
  },
  {
    id: 'd11-12',
    days: 'Days 11–12',
    task: 'Create a written paper-trading plan and risk rules.',
    evidence: 'Define entry, invalidation, exit and position size.',
    targetSection: 'risk-calculator',
    ctaLabel: 'Open Risk Calculator',
  },
  {
    id: 'd13-14',
    days: 'Days 13–14',
    task: 'Review at least 5 paper trades and journal mistakes.',
    evidence: 'Write what you learned; do not judge only by profit.',
    targetSection: 'discipline-report',
    ctaLabel: 'Open Discipline Report',
  },
];

const STORAGE_KEY = 'dalalx_14day_practice_v1';

interface Practice14DayTrackerProps {
  onNavigate: (section: AppSection) => void;
}

export const Practice14DayTracker: React.FC<Practice14DayTrackerProps> = ({ onNavigate }) => {
  const [completed, setCompleted] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw) as string[];
    } catch {
      // ignore
    }
    return [];
  });
  const [reminderNotice, setReminderNotice] = useState<string | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(completed));
    } catch {
      // ignore
    }
  }, [completed]);

  const toggle = (id: string) => {
    setCompleted((prev) => {
      const exists = prev.includes(id);
      if (!exists) playSound('profitGain');
      return exists ? prev.filter((item) => item !== id) : [...prev, id];
    });
  };

  const handleReminder = async () => {
    const perm = await requestNotificationPermission();
    if (perm === 'granted') {
      const nextStep = PRACTICE_STEPS.find((s) => !completed.includes(s.id));
      await sendBrowserNotification(
        'DALALX 14-Day Practice Plan',
        nextStep
          ? `Next milestone (${nextStep.days}): ${nextStep.task}`
          : 'All 7 milestones complete! Great learning discipline.',
        { tag: 'dalalx-14day', force: true },
      );
      setReminderNotice('Practice reminder sent to this device.');
    } else {
      setReminderNotice('Allow browser notifications to receive study reminders.');
    }
  };

  const pct = Math.round((completed.length / PRACTICE_STEPS.length) * 100);
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (pct / 100) * circumference;

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="relative w-20 h-20 shrink-0">
            <svg className="w-20 h-20 -rotate-90" viewBox="0 0 80 80">
              <circle
                cx="40"
                cy="40"
                r={radius}
                fill="none"
                stroke="currentColor"
                strokeWidth="7"
                className="text-slate-200 dark:text-slate-800"
              />
              <circle
                cx="40"
                cy="40"
                r={radius}
                fill="none"
                stroke="currentColor"
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                className="text-emerald-500 transition-all duration-500"
              />
            </svg>
            <span className="absolute inset-0 flex items-center justify-center font-mono text-sm font-bold text-slate-900 dark:text-white">
              {pct}%
            </span>
          </div>

          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              14-Day Beginner Practice Challenge
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Adapted directly from Page 9 of the NCSR Stage 1 Guide · {completed.length} of{' '}
              {PRACTICE_STEPS.length} milestones completed.
            </p>
            {reminderNotice && (
              <p className="mt-1 text-[11px] text-emerald-600 dark:text-emerald-400">
                {reminderNotice}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleReminder}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Bell className="w-3.5 h-3.5" />
            <span>Remind Me</span>
          </button>
          {completed.length > 0 && (
            <button
              type="button"
              onClick={() => setCompleted([])}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-lg text-xs text-slate-500 hover:text-red-500"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      <div className="space-y-2.5">
        {PRACTICE_STEPS.map((step) => {
          const done = completed.includes(step.id);
          return (
            <div
              key={step.id}
              className={`p-3.5 rounded-xl border transition-colors flex flex-wrap sm:flex-nowrap items-start justify-between gap-3 ${
                done
                  ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/20'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0E1420]'
              }`}
            >
              <button
                type="button"
                onClick={() => toggle(step.id)}
                className="flex items-start gap-3 text-left flex-1 min-w-[220px]"
              >
                {done ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <Circle className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
                )}
                <div>
                  <p className="font-mono text-[11px] font-bold text-blue-700 dark:text-blue-400">
                    {step.days}
                  </p>
                  <p
                    className={`text-xs sm:text-sm font-semibold ${
                      done
                        ? 'text-slate-600 dark:text-slate-300 line-through'
                        : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {step.task}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    Evidence: {step.evidence}
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onNavigate(step.targetSection)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-blue-500 shrink-0"
              >
                <span>{step.ctaLabel}</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
