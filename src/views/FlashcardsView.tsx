import React, { useMemo, useState } from 'react';
import { Award, CheckCircle2, Flame, RotateCcw, Sparkles, XCircle } from 'lucide-react';
import { playSound } from '../lib/soundEngine.ts';

interface Flashcard {
  id: string;
  title: string;
  category: 'Candlestick' | 'Trend' | 'Levels' | 'Volume';
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  renderSvg: () => React.ReactNode;
}

const STORAGE_KEY = 'dalalx_flashcard_stats_v1';

interface Stats {
  xp: number;
  bestStreak: number;
  totalAnswered: number;
  totalCorrect: number;
}

const readStats = (): Stats => {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as Stats;
  } catch {
    // ignore
  }
  return { xp: 0, bestStreak: 0, totalAnswered: 0, totalCorrect: 0 };
};

const saveStats = (stats: Stats) => {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // ignore
  }
};

const Candle: React.FC<{ x: number; o: number; c: number; h: number; l: number; w?: number }> = ({
  x,
  o,
  c,
  h,
  l,
  w = 18,
}) => {
  const bull = c <= o; // SVG y grows downward (lower y = higher price)
  const color = bull ? '#10B981' : '#EF4444';
  const top = Math.min(o, c);
  const height = Math.max(2, Math.abs(o - c));
  return (
    <g>
      <line x1={x} y1={h} x2={x} y2={l} stroke={color} strokeWidth="2.5" strokeLinecap="round" />
      <rect x={x - w / 2} y={top} width={w} height={height} rx="2" fill={color} />
    </g>
  );
};

const FLASHCARDS: Flashcard[] = [
  {
    id: 'bullish-marubozu',
    title: 'Strong Green Body',
    category: 'Candlestick',
    question: 'What does this tall green candle with tiny wicks usually indicate?',
    options: [
      'Strong buying pressure from open to close',
      'Market closed much lower than open',
      'Complete indecision between buyers and sellers',
      'Trading was halted',
    ],
    correctIndex: 0,
    explanation:
      'Close is near the high and open is near the low (Bullish Marubozu), showing buyers controlled the session. Still verify context and risk rules.',
    renderSvg: () => (
      <svg viewBox="0 0 260 130" className="w-full h-36">
        <line x1="20" y1="30" x2="240" y2="30" stroke="#334155" strokeDasharray="3 4" strokeOpacity="0.3" />
        <line x1="20" y1="100" x2="240" y2="100" stroke="#334155" strokeDasharray="3 4" strokeOpacity="0.3" />
        <Candle x={80} o={95} c={82} h={75} l={102} />
        <Candle x={130} o={84} c={24} h={20} l={88} w={26} />
        <Candle x={180} o={32} c={26} h={18} l={40} />
      </svg>
    ),
  },
  {
    id: 'hammer',
    title: 'Long Lower Wick',
    category: 'Candlestick',
    question: 'After a short drop, what does a small body with a long lower wick suggest?',
    options: [
      'Buyers rejected lower prices before the close',
      'Strong breakdown confirmed',
      'Zero volume traded',
      'Gap-down opening only',
    ],
    correctIndex: 0,
    explanation:
      'A Hammer shows price fell sharply intraday, then buyers pushed it back up before close—worth watching near support, though never a standalone guarantee.',
    renderSvg: () => (
      <svg viewBox="0 0 260 130" className="w-full h-36">
        <line x1="20" y1="105" x2="240" y2="105" stroke="#10B981" strokeDasharray="4 3" strokeOpacity="0.6" />
        <Candle x={70} o={30} c={58} h={22} l={65} />
        <Candle x={115} o={56} c={80} h={50} l={86} />
        <Candle x={165} o={70} c={58} h={54} l={108} w={22} />
      </svg>
    ),
  },
  {
    id: 'doji',
    title: 'Open ≈ Close',
    category: 'Candlestick',
    question: 'What does a candle where Open and Close are nearly equal indicate?',
    options: [
      'Indecision / balance between buyers and sellers',
      'Guaranteed rally next day',
      'Guaranteed crash next day',
      'Stock split',
    ],
    correctIndex: 0,
    explanation:
      'A Doji signals equilibrium/indecision during that period. Its real meaning depends on whether it appears at support, resistance, or mid-trend.',
    renderSvg: () => (
      <svg viewBox="0 0 260 130" className="w-full h-36">
        <Candle x={75} o={90} c={62} h={56} l={95} />
        <g>
          <line x1="130" y1="26" x2="130" y2="96" stroke="#64748B" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="112" y1="60" x2="148" y2="60" stroke="#64748B" strokeWidth="4" strokeLinecap="round" />
        </g>
        <Candle x={185} o={64} c={50} h={42} l={72} />
      </svg>
    ),
  },
  {
    id: 'shooting-star',
    title: 'Long Upper Wick',
    category: 'Candlestick',
    question: 'What does this candle near a high price area tell you?',
    options: [
      'Sellers rejected higher prices before close',
      'Unlimited upward momentum',
      'High dividend declared',
      'Flat sideways market',
    ],
    correctIndex: 0,
    explanation:
      'Price pushed higher but closed back down near the open, showing supply/rejection at upper levels (often called a Shooting Star near resistance).',
    renderSvg: () => (
      <svg viewBox="0 0 260 130" className="w-full h-36">
        <line x1="20" y1="24" x2="240" y2="24" stroke="#EF4444" strokeDasharray="4 3" strokeOpacity="0.6" />
        <Candle x={75} o={98} c={70} h={65} l={104} />
        <Candle x={120} o={72} c={48} h={42} l={76} />
        <Candle x={170} o={62} c={72} h={20} l={76} w={22} />
      </svg>
    ),
  },
  {
    id: 'uptrend',
    title: 'Higher Highs & Higher Lows',
    category: 'Trend',
    question: 'Which market structure is shown by this line chart?',
    options: ['Uptrend', 'Downtrend', 'Sideways Range', 'Illiquid Flatline'],
    correctIndex: 0,
    explanation:
      'Stage 1 Ch. 7: An uptrend generally forms progressively higher highs and higher lows as demand leads supply.',
    renderSvg: () => (
      <svg viewBox="0 0 260 130" className="w-full h-36">
        <line x1="20" y1="108" x2="240" y2="28" stroke="#3B82F6" strokeWidth="1.5" strokeDasharray="5 4" />
        <polyline
          fill="none"
          stroke="#10B981"
          strokeWidth="3"
          strokeLinejoin="round"
          points="20,105 55,80 85,92 125,58 155,70 195,38 220,48 242,20"
        />
      </svg>
    ),
  },
  {
    id: 'downtrend',
    title: 'Lower Highs & Lower Lows',
    category: 'Trend',
    question: 'How would you classify this sequence of swings?',
    options: ['Downtrend', 'Uptrend', 'Bullish Breakout', 'Support Bounce'],
    correctIndex: 0,
    explanation:
      'Repeated lower highs and lower lows define a downtrend—selling pressure dominates rallies until structure changes.',
    renderSvg: () => (
      <svg viewBox="0 0 260 130" className="w-full h-36">
        <line x1="20" y1="22" x2="240" y2="104" stroke="#94A3B8" strokeWidth="1.5" strokeDasharray="5 4" />
        <polyline
          fill="none"
          stroke="#EF4444"
          strokeWidth="3"
          strokeLinejoin="round"
          points="20,25 55,55 85,42 125,75 155,62 195,95 220,82 242,112"
        />
      </svg>
    ),
  },
  {
    id: 'support-zone',
    title: 'Repeated Floor Touches',
    category: 'Levels',
    question: 'What is the shaded lower blue zone where buyers keep stepping in?',
    options: ['Support Zone', 'Resistance Zone', 'Brokerage Band', 'Circuit Limit'],
    correctIndex: 0,
    explanation:
      'Support is an area—not an exact single rupee—where buying interest previously halted declines. Prices can still break below it.',
    renderSvg: () => (
      <svg viewBox="0 0 260 130" className="w-full h-36">
        <rect x="18" y="88" width="224" height="16" fill="#3B82F6" fillOpacity="0.18" />
        <line x1="18" y1="96" x2="242" y2="96" stroke="#3B82F6" strokeDasharray="4 4" />
        <polyline
          fill="none"
          stroke="#60A5FA"
          strokeWidth="2.8"
          strokeLinejoin="round"
          points="22,40 60,94 102,48 144,96 184,52 218,92 240,56"
        />
      </svg>
    ),
  },
  {
    id: 'resistance-zone',
    title: 'Repeated Ceiling Rejections',
    category: 'Levels',
    question: 'What is the upper zone where rallies keep stalling?',
    options: ['Resistance Zone', 'Support Zone', 'Stop-Loss Zone', 'IPO Band'],
    correctIndex: 0,
    explanation:
      'Resistance is an area where selling pressure repeatedly slows or reverses upward moves. Always think in zones, not guarantees.',
    renderSvg: () => (
      <svg viewBox="0 0 260 130" className="w-full h-36">
        <rect x="18" y="24" width="224" height="16" fill="#EF4444" fillOpacity="0.18" />
        <line x1="18" y1="32" x2="242" y2="32" stroke="#EF4444" strokeDasharray="4 4" />
        <polyline
          fill="none"
          stroke="#F87171"
          strokeWidth="2.8"
          strokeLinejoin="round"
          points="22,96 62,34 104,88 146,31 186,84 218,36 240,78"
        />
      </svg>
    ),
  },
  {
    id: 'sideways-range',
    title: 'Flat Consolidation',
    category: 'Trend',
    question: 'When price moves between broadly similar upper and lower areas, it is a:',
    options: ['Sideways Range', 'Vertical Breakout', 'Parabolic Rally', 'Bearish Crash'],
    correctIndex: 0,
    explanation:
      'In a sideways range, neither buyers nor sellers have pushed price cleanly into a new trend.',
    renderSvg: () => (
      <svg viewBox="0 0 260 130" className="w-full h-36">
        <line x1="18" y1="34" x2="242" y2="34" stroke="#94A3B8" strokeDasharray="4 4" />
        <line x1="18" y1="92" x2="242" y2="92" stroke="#94A3B8" strokeDasharray="4 4" />
        <polyline
          fill="none"
          stroke="#F59E0B"
          strokeWidth="2.8"
          strokeLinejoin="round"
          points="20,62 50,38 82,88 118,40 152,86 188,36 220,90 242,58"
        />
      </svg>
    ),
  },
  {
    id: 'bearish-engulfing',
    title: 'Red Candle Overcomes Green',
    category: 'Candlestick',
    question: 'After a rally, a large red candle completely engulfs the prior small green body. This warns of:',
    options: [
      'Potential seller takeover / short-term weakness',
      'Guaranteed gap-up tomorrow',
      'Low volatility',
      'Zero market participation',
    ],
    correctIndex: 0,
    explanation:
      'A Bearish Engulfing candle suggests sellers overwhelmed recent buying momentum. Confirm with nearby resistance and risk plan.',
    renderSvg: () => (
      <svg viewBox="0 0 260 130" className="w-full h-36">
        <Candle x={80} o={88} c={64} h={58} l={92} />
        <Candle x={125} o={64} c={44} h={38} l={68} w={16} />
        <Candle x={165} o={34} c={82} h={28} l={88} w={26} />
      </svg>
    ),
  },
  {
    id: 'volume-confirm',
    title: 'Rising Price + High Volume',
    category: 'Volume',
    question: 'What does a green breakout bar accompanied by tall volume bars usually tell you?',
    options: [
      'Stronger market participation behind the move',
      'Nobody was trading that stock',
      'Guaranteed 100% profit',
      'The stock is delisting',
    ],
    correctIndex: 0,
    explanation:
      'Volume measures how many shares traded during the period. High volume shows wider participation, though continuation is never guaranteed.',
    renderSvg: () => (
      <svg viewBox="0 0 260 130" className="w-full h-36">
        <line x1="20" y1="54" x2="240" y2="54" stroke="#64748B" strokeDasharray="4 4" />
        <polyline fill="none" stroke="#10B981" strokeWidth="2.5" points="24,78 72,68 118,62 162,56 196,26 236,18" />
        <rect x="28" y="108" width="18" height="16" fill="#64748B" rx="2" />
        <rect x="68" y="104" width="18" height="20" fill="#64748B" rx="2" />
        <rect x="108" y="102" width="18" height="22" fill="#64748B" rx="2" />
        <rect x="148" y="96" width="18" height="28" fill="#10B981" rx="2" />
        <rect x="188" y="76" width="20" height="48" fill="#10B981" rx="2" />
        <rect x="224" y="84" width="18" height="40" fill="#10B981" rx="2" />
      </svg>
    ),
  },
  {
    id: 'low-volume-move',
    title: 'Small Move + Shrinking Volume',
    category: 'Volume',
    question: 'Why do experienced traders stay cautious on a price rise with shrinking volume?',
    options: [
      'Fewer participants are supporting the move',
      'Volume never matters on NSE/BSE',
      'Price must double instantly',
      'Taxes are waived',
    ],
    correctIndex: 0,
    explanation:
      'Lower participation means a breakout may lack conviction and can reverse more easily back into the range.',
    renderSvg: () => (
      <svg viewBox="0 0 260 130" className="w-full h-36">
        <polyline fill="none" stroke="#F59E0B" strokeWidth="2.5" points="24,76 74,64 124,52 174,44 224,38" />
        <rect x="28" y="82" width="18" height="42" fill="#64748B" rx="2" />
        <rect x="78" y="94" width="18" height="30" fill="#64748B" rx="2" />
        <rect x="128" y="104" width="18" height="20" fill="#94A3B8" rx="2" />
        <rect x="178" y="110" width="18" height="14" fill="#CBD5E1" rx="2" />
        <rect x="218" y="114" width="18" height="10" fill="#CBD5E1" rx="2" />
      </svg>
    ),
  },
];

export const FlashcardsView: React.FC = () => {
  const [stats, setStats] = useState<Stats>(() => readStats());
  const [deckSize, setDeckSize] = useState<6 | 12>(6);
  const [shuffleSeed, setShuffleSeed] = useState(0);
  const [index, setIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [streak, setStreak] = useState(0);
  const [sessionScore, setSessionScore] = useState(0);
  const [finished, setFinished] = useState(false);

  const deck = useMemo(() => {
    const arr = [...FLASHCARDS];
    // Deterministic Fisher-Yates shuffle based on shuffleSeed
    let s = (shuffleSeed + 1) * 9301 + 49297;
    for (let i = arr.length - 1; i > 0; i--) {
      s = (s * 9301 + 49297) % 233280;
      const j = Math.floor((s / 233280) * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr.slice(0, deckSize);
  }, [deckSize, shuffleSeed]);

  const card = deck[index];

  const handleAnswer = (optIdx: number) => {
    if (selectedOption !== null) return;
    setSelectedOption(optIdx);
    const correct = optIdx === card.correctIndex;
    const nextStreak = correct ? streak + 1 : 0;
    setStreak(nextStreak);
    if (correct) {
      setSessionScore((sc) => sc + 1);
      playSound('profitGain');
    } else {
      playSound('lossExit');
    }
    const nextStats: Stats = {
      xp: stats.xp + (correct ? 15 + Math.min(20, nextStreak * 3) : 2),
      bestStreak: Math.max(stats.bestStreak, nextStreak),
      totalAnswered: stats.totalAnswered + 1,
      totalCorrect: stats.totalCorrect + (correct ? 1 : 0),
    };
    setStats(nextStats);
    saveStats(nextStats);
  };

  const handleNext = () => {
    if (index + 1 >= deck.length) {
      setFinished(true);
      playSound('alertBell');
    } else {
      setIndex((i) => i + 1);
      setSelectedOption(null);
    }
  };

  const restart = (nextSize: 6 | 12 = deckSize) => {
    setDeckSize(nextSize);
    setShuffleSeed((s) => s + 1);
    setIndex(0);
    setSelectedOption(null);
    setSessionScore(0);
    setStreak(0);
    setFinished(false);
  };

  const accuracy =
    stats.totalAnswered > 0 ? Math.round((stats.totalCorrect / stats.totalAnswered) * 100) : 0;

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Sparkles className="w-6 h-6 text-amber-500" />
            <span>Candlestick &amp; Pattern Flashcards</span>
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Practice reading candles, trends, support/resistance, and volume in quick mobile-ready
            rounds.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => restart(6)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
              deckSize === 6
                ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            Quick 6
          </button>
          <button
            type="button"
            onClick={() => restart(12)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
              deckSize === 12
                ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            Full 12
          </button>
        </div>
      </div>

      {/* Stats Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
          <p className="text-[11px] text-slate-500">Total XP</p>
          <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-blue-700 dark:text-blue-400">
            {stats.xp} XP
          </p>
        </div>
        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
          <p className="text-[11px] text-slate-500 flex items-center gap-1">
            <Flame className="w-3.5 h-3.5 text-amber-500" />
            <span>Current Streak</span>
          </p>
          <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-white">
            {streak}
          </p>
        </div>
        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
          <p className="text-[11px] text-slate-500">Best Streak</p>
          <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
            {stats.bestStreak}
          </p>
        </div>
        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
          <p className="text-[11px] text-slate-500">Lifetime Accuracy</p>
          <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-white">
            {accuracy}%
          </p>
        </div>
      </div>

      {finished ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-8 text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <Award className="w-7 h-7" />
          </div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Round Complete!
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            You scored{' '}
            <strong className="font-mono text-emerald-600 dark:text-emerald-400">
              {sessionScore} / {deck.length}
            </strong>{' '}
            ({Math.round((sessionScore / deck.length) * 100)}%). Every correct card reinforces chart
            literacy before placing real trades.
          </p>
          <button
            type="button"
            onClick={() => restart()}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Shuffle &amp; Play Again</span>
          </button>
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-blue-700 dark:text-blue-400">
              {card.category} · Card {index + 1} of {deck.length}
            </span>
            <span className="font-mono text-slate-400">Score: {sessionScore}</span>
          </div>

          <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-blue-600 dark:bg-blue-400 transition-all duration-300"
              style={{ width: `${((index + (selectedOption !== null ? 1 : 0)) / deck.length) * 100}%` }}
            />
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F17] p-4 flex flex-col items-center">
            {card.renderSvg()}
            <p className="mt-2 text-[11px] text-slate-500 font-mono">
              Illustrative teaching chart — not live NSE/BSE prices
            </p>
          </div>

          <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
            {card.question}
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {card.options.map((opt, optIdx) => {
              const chosen = selectedOption === optIdx;
              const isCorrect = optIdx === card.correctIndex;
              let cls =
                'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420] hover:border-blue-500 text-slate-800 dark:text-slate-200';
              if (selectedOption !== null) {
                if (isCorrect) {
                  cls =
                    'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 font-semibold';
                } else if (chosen) {
                  cls =
                    'border-red-500 bg-red-50 dark:bg-red-950/40 text-red-900 dark:text-red-200';
                } else {
                  cls = 'border-slate-200 dark:border-slate-800 opacity-50';
                }
              }

              return (
                <button
                  key={opt}
                  type="button"
                  disabled={selectedOption !== null}
                  onClick={() => handleAnswer(optIdx)}
                  className={`text-left px-4 py-3 rounded-xl border text-xs sm:text-sm transition-colors flex items-start justify-between gap-2 ${cls}`}
                >
                  <span>{opt}</span>
                  {selectedOption !== null && isCorrect && (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  )}
                  {selectedOption !== null && chosen && !isCorrect && (
                    <XCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  )}
                </button>
              );
            })}
          </div>

          {selectedOption !== null && (
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed flex-1 min-w-[220px]">
                <strong className="text-slate-900 dark:text-white">{card.title}:</strong>{' '}
                {card.explanation}
              </p>
              <button
                type="button"
                onClick={handleNext}
                className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold shrink-0"
              >
                {index + 1 >= deck.length ? 'See Final Score' : 'Next Card'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
