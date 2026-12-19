import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BRAND_CONFIG } from '../config/brand.ts';
import { SPLASH_DONE_EVENT } from '../hooks/useSplashRevealKey.ts';
import { BrandLogo } from './BrandLogo.tsx';

const SPLASH_CANDLES: Array<{
  x: number;
  bodyTop: number;
  bodyH: number;
  wickTop: number;
  wickBot: number;
  bull: boolean;
}> = [
  { x: 24, bodyTop: 74, bodyH: 14, wickTop: 68, wickBot: 94, bull: true },
  { x: 48, bodyTop: 70, bodyH: 12, wickTop: 63, wickBot: 87, bull: false },
  { x: 72, bodyTop: 62, bodyH: 18, wickTop: 55, wickBot: 84, bull: true },
  { x: 96, bodyTop: 56, bodyH: 15, wickTop: 48, wickBot: 76, bull: true },
  { x: 120, bodyTop: 60, bodyH: 11, wickTop: 54, wickBot: 77, bull: false },
  { x: 144, bodyTop: 48, bodyH: 19, wickTop: 42, wickBot: 72, bull: true },
  { x: 168, bodyTop: 44, bodyH: 13, wickTop: 37, wickBot: 63, bull: false },
  { x: 192, bodyTop: 34, bodyH: 18, wickTop: 28, wickBot: 58, bull: true },
  { x: 216, bodyTop: 28, bodyH: 15, wickTop: 21, wickBot: 49, bull: true },
  { x: 240, bodyTop: 32, bodyH: 11, wickTop: 26, wickBot: 48, bull: false },
  { x: 264, bodyTop: 20, bodyH: 19, wickTop: 14, wickBot: 44, bull: true },
  { x: 288, bodyTop: 14, bodyH: 15, wickTop: 8, wickBot: 34, bull: true },
];

const TREND_LINE_PATH =
  'M 16 86 L 28 76 L 52 79 L 76 64 L 100 57 L 124 66 L 148 50 L 172 52 L 196 36 L 220 30 L 244 37 L 268 22 L 292 14 L 316 10';
const TREND_AREA_PATH = `${TREND_LINE_PATH} L 316 102 L 16 102 Z`;

interface OpeningSplashScreenProps {
  onDone?: () => void;
}

export const OpeningSplashScreen: React.FC<OpeningSplashScreenProps> = ({ onDone }) => {
  const [phase, setPhase] = useState<'enter' | 'exit' | 'gone'>('enter');
  const dispatchedRef = useRef(false);
  const skipTimerRef = useRef<number | null>(null);

  const signalRevealStart = useCallback(() => {
    if (dispatchedRef.current) return;
    dispatchedRef.current = true;
    if (typeof window !== 'undefined') {
      window.__dalalxSplashDone = true;
      window.dispatchEvent(new Event(SPLASH_DONE_EVENT));
    }
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.__dalalxSplashDone = false;
    }
    const exitTimer = window.setTimeout(() => {
      setPhase('exit');
      signalRevealStart();
    }, 1700);
    const doneTimer = window.setTimeout(() => {
      setPhase('gone');
      onDone?.();
    }, 2180);
    return () => {
      window.clearTimeout(exitTimer);
      window.clearTimeout(doneTimer);
      if (skipTimerRef.current !== null) {
        window.clearTimeout(skipTimerRef.current);
      }
    };
  }, [onDone, signalRevealStart]);

  const handleSkip = () => {
    if (phase === 'gone') return;
    setPhase('exit');
    signalRevealStart();
    if (skipTimerRef.current !== null) {
      window.clearTimeout(skipTimerRef.current);
    }
    skipTimerRef.current = window.setTimeout(() => {
      setPhase('gone');
      onDone?.();
    }, 260);
  };

  if (phase === 'gone') return null;

  return (
    <div
      onClick={handleSkip}
      role="status"
      aria-label={`Loading ${BRAND_CONFIG.productName}`}
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center px-6 cursor-pointer select-none terminal-grid-bg bg-[#F8FAFC] dark:bg-[#070A11] transition-all duration-500 ease-out ${
        phase === 'exit' ? 'opacity-0 -translate-y-4 pointer-events-none' : 'opacity-100 translate-y-0'
      }`}
    >
      {/* Subtle Ambient Accent Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute w-[360px] h-[360px] rounded-full bg-emerald-500/10 dark:bg-emerald-500/12 blur-3xl"
      />

      <div className="relative flex flex-col items-center text-center max-w-md w-full">
        {/* Emblem */}
        <div className="relative animate-dalalx-logo">
          <div
            aria-hidden="true"
            className="absolute -inset-2 rounded-2xl border border-emerald-500/25 dark:border-emerald-400/25 animate-pulse"
          />
          <BrandLogo variant="square" size="xl" className="shadow-xl shadow-slate-900/10 dark:shadow-black/50" />
        </div>

        {/* Product Name */}
        <h1 className="mt-5 font-display text-4xl sm:text-5xl font-extrabold text-slate-900 dark:text-white animate-dalalx-wordmark">
          {BRAND_CONFIG.productName}
        </h1>

        <p className="mt-1.5 text-xs sm:text-sm font-medium text-slate-500 dark:text-slate-400 animate-dalalx-fade-up">
          {BRAND_CONFIG.tagline}
        </p>

        {/* Live Animated Candlestick + Trendline Chart */}
        <div className="mt-7 w-full max-w-xs sm:max-w-sm rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-[#0F1623]/85 backdrop-blur-sm p-3 shadow-sm animate-dalalx-fade-up">
          <svg
            viewBox="0 0 330 106"
            className="w-full h-24 overflow-visible"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="dalalxSplashArea" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#16A34A" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#16A34A" stopOpacity="0" />
              </linearGradient>
            </defs>

            {/* Subtle horizontal reference gridlines */}
            <line x1="8" y1="24" x2="322" y2="24" className="stroke-slate-200 dark:stroke-slate-800" strokeWidth="1" strokeDasharray="3 3" />
            <line x1="8" y1="54" x2="322" y2="54" className="stroke-slate-200 dark:stroke-slate-800" strokeWidth="1" strokeDasharray="3 3" />
            <line x1="8" y1="84" x2="322" y2="84" className="stroke-slate-200 dark:stroke-slate-800" strokeWidth="1" strokeDasharray="3 3" />

            {/* Soft green area under trendline */}
            <path d={TREND_AREA_PATH} fill="url(#dalalxSplashArea)" className="animate-dalalx-area" />

            {/* Staggered rising candlesticks */}
            {SPLASH_CANDLES.map((c, idx) => {
              const color = c.bull ? '#16A34A' : '#E53935';
              return (
                <g
                  key={c.x}
                  className="animate-dalalx-candle"
                  style={{ animationDelay: `${0.08 + idx * 0.065}s` }}
                >
                  <line
                    x1={c.x + 4}
                    y1={c.wickTop}
                    x2={c.x + 4}
                    y2={c.wickBot}
                    stroke={color}
                    strokeWidth="1.6"
                    strokeLinecap="round"
                  />
                  <rect
                    x={c.x}
                    y={c.bodyTop}
                    width="8"
                    height={c.bodyH}
                    rx="1.5"
                    fill={color}
                  />
                </g>
              );
            })}

            {/* Rising bullish line drawing smoothly left-to-right */}
            <path
              d={TREND_LINE_PATH}
              fill="none"
              stroke="#16A34A"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="animate-dalalx-line"
            />

            {/* Pulsing live beacon dot at tip */}
            <g className="animate-dalalx-area" style={{ animationDelay: '0.95s' }}>
              <circle cx="316" cy="10" r="7" fill="#16A34A" fillOpacity="0.25" className="animate-ping" />
              <circle cx="316" cy="10" r="3.8" fill="#16A34A" />
            </g>
          </svg>

          <div className="mt-2 h-1 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div className="h-full w-full rounded-full bg-gradient-to-r from-blue-600 via-emerald-500 to-emerald-400 animate-dalalx-progress" />
          </div>

          <div className="mt-2 flex items-center justify-between text-[10px] font-mono text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              <span>Initializing Market Terminal…</span>
            </span>
            <span>Click to skip</span>
          </div>
        </div>

        <p className="mt-5 text-[10px] text-slate-400 dark:text-slate-500 tracking-wide">
          {BRAND_CONFIG.technologyDivision} · {BRAND_CONFIG.parentOrganization}
        </p>
      </div>
    </div>
  );
};
