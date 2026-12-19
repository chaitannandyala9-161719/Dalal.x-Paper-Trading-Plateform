import React, { useEffect, useRef, useState } from 'react';
import { Clock } from 'lucide-react';
import { playSound } from '../lib/soundEngine.ts';
import { getNotificationPrefs, sendBrowserNotification } from '../lib/notifications.ts';

interface MarketTimelineState {
  status: 'OPEN' | 'PRE_OPEN' | 'CLOSED';
  statusLabel: string;
  countdownLabel: string;
  countdownText: string;
  dateText: string;
  timeText: string;
}

const IST_OFFSET_MS = 5.5 * 3600_000;
const MONTH_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];
const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

function formatDuration(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  if (days > 0) {
    return `${days}d ${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}`;
  }
  return `${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}`;
}

function getNextSessionTargetMs(istNowMs: number, hour: number, minute: number): number {
  const d = new Date(istNowMs);
  d.setUTCHours(hour, minute, 0, 0);
  while (
    d.getTime() <= istNowMs ||
    d.getUTCDay() === 0 ||
    d.getUTCDay() === 6
  ) {
    d.setUTCDate(d.getUTCDate() + 1);
    d.setUTCHours(hour, minute, 0, 0);
  }
  return d.getTime();
}

function computeMarketTimeline(nowMs: number): MarketTimelineState {
  const istMs = nowMs + IST_OFFSET_MS;
  const ist = new Date(istMs);

  const day = ist.getUTCDay();
  const minutesOfDay = ist.getUTCHours() * 60 + ist.getUTCMinutes();
  const dateText = `${DAY_SHORT[day]} ${pad2(ist.getUTCDate())} ${MONTH_SHORT[ist.getUTCMonth()]} ${ist.getUTCFullYear()}`;
  const timeText = `${pad2(ist.getUTCHours())}:${pad2(ist.getUTCMinutes())}:${pad2(ist.getUTCSeconds())} IST`;

  const isWeekday = day >= 1 && day <= 5;

  if (isWeekday && minutesOfDay >= 555 && minutesOfDay < 930) {
    // 09:15 - 15:30 IST Regular Trading
    const closeTarget = new Date(istMs);
    closeTarget.setUTCHours(15, 30, 0, 0);
    return {
      status: 'OPEN',
      statusLabel: 'NSE/BSE Live',
      countdownLabel: 'Closes in',
      countdownText: formatDuration(closeTarget.getTime() - istMs),
      dateText,
      timeText,
    };
  }

  if (isWeekday && minutesOfDay >= 540 && minutesOfDay < 555) {
    // 09:00 - 09:15 IST Pre-Open
    const openTarget = new Date(istMs);
    openTarget.setUTCHours(9, 15, 0, 0);
    return {
      status: 'PRE_OPEN',
      statusLabel: 'Pre-Open',
      countdownLabel: 'Opens in',
      countdownText: formatDuration(openTarget.getTime() - istMs),
      dateText,
      timeText,
    };
  }

  // Closed — countdown to next weekday 09:15 IST market open
  const nextOpenMs = getNextSessionTargetMs(istMs, 9, 15);
  return {
    status: 'CLOSED',
    statusLabel: 'Market Closed',
    countdownLabel: 'Opens in',
    countdownText: formatDuration(nextOpenMs - istMs),
    dateText,
    timeText,
  };
}

export const MarketTimelineClock: React.FC = () => {
  const [timeline, setTimeline] = useState<MarketTimelineState>(() =>
    computeMarketTimeline(Date.now()),
  );
  const lastBellKeyRef = useRef<string>('');
  const prevStatusRef = useRef<'OPEN' | 'PRE_OPEN' | 'CLOSED'>(timeline.status);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const next = computeMarketTimeline(Date.now());
      const prev = prevStatusRef.current;
      prevStatusRef.current = next.status;
      setTimeline(next);

      const notifPrefs = getNotificationPrefs();

      if (prev === 'PRE_OPEN' && next.status === 'OPEN') {
        const key = `open:${next.dateText}`;
        if (lastBellKeyRef.current !== key) {
          lastBellKeyRef.current = key;
          playSound('marketOpenBell');
          if (notifPrefs.enabled && notifPrefs.marketOpen) {
            void sendBrowserNotification(
              'NSE & BSE Market Open (09:15 IST)',
              'Regular trading hours have started on DALALX.',
              { tag: 'dalalx-market-open', dedupeDailyKey: key },
            );
          }
        }
      } else if (prev === 'OPEN' && next.status === 'CLOSED') {
        const key = `close:${next.dateText}`;
        if (lastBellKeyRef.current !== key) {
          lastBellKeyRef.current = key;
          playSound('marketCloseBell');
          if (notifPrefs.enabled && notifPrefs.marketClose) {
            void sendBrowserNotification(
              'NSE & BSE Market Closed (15:30 IST)',
              'Regular trading hours have ended. Review your journal and positions.',
              { tag: 'dalalx-market-close', dedupeDailyKey: key },
            );
          }
        }
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const dotClass =
    timeline.status === 'OPEN'
      ? 'bg-emerald-500 animate-pulse'
      : timeline.status === 'PRE_OPEN'
        ? 'bg-amber-500 animate-pulse'
        : 'bg-slate-400 dark:bg-slate-500';

  const statusTextClass =
    timeline.status === 'OPEN'
      ? 'text-emerald-700 dark:text-emerald-400'
      : timeline.status === 'PRE_OPEN'
        ? 'text-amber-700 dark:text-amber-400'
        : 'text-slate-600 dark:text-slate-400';

  return (
    <div
      className="hidden sm:flex flex-col items-end justify-center leading-tight px-2.5 py-1 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-[#111827]/90 font-mono tabular-nums shrink-0"
      title={`${timeline.statusLabel} · ${timeline.countdownLabel} ${timeline.countdownText} (${timeline.dateText}, ${timeline.timeText})`}
    >
      <div className="flex items-center gap-1.5 text-[10px] whitespace-nowrap">
        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotClass}`} />
        <span className={`font-semibold ${statusTextClass}`}>
          {timeline.countdownLabel} {timeline.countdownText}
        </span>
      </div>
      <div className="mt-0.5 flex items-center gap-1 text-[9.5px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
        <Clock className="w-2.5 h-2.5 shrink-0 opacity-75" />
        <span>{timeline.dateText}</span>
        <span aria-hidden="true">·</span>
        <span>{timeline.timeText}</span>
      </div>
    </div>
  );
};
