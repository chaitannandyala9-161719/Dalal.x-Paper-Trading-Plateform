import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  GraduationCap,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import type { AcademyProgressRecord, AppSection } from '../types/domain.ts';
import { PdfReader } from '../components/PdfReader.tsx';
import { Practice14DayTracker } from '../components/Practice14DayTracker.tsx';
import { CertificatePanel } from '../components/CertificateModal.tsx';
import ncsrStage1Promo from '../assets/images/ncsr_stage1_promo_1797672200172.jpg';

const PDF_OPENED_KEY = 'dalalx_stage1_pdf_opened_v1';

const GUIDE_STAGES = [
  { stage: 'Stage 1', title: 'Trading for Beginners (India)', pages: '10 pages', status: 'live' as const },
  { stage: 'Stage 2', title: 'Technical Analysis & Chart Structure', pages: 'Upload ready', status: 'soon' as const },
  { stage: 'Stage 3', title: 'Indicators, Backtesting & Trade Plans', pages: 'Upload ready', status: 'soon' as const },
  { stage: 'Stage 4', title: 'Advanced Risk & Trading Psychology', pages: 'Upload ready', status: 'soon' as const },
];

const STAGE_1_PDF_URL =
  '/assets/aistudio/NCSR_Stage_1_Beginner_Trading_Guide_India__2__ef4fd090.pdf';

const STAGE_1_CHAPTERS = [
  '01 · What the stock market is',
  '02 · Investing vs trading',
  '03 · How the Indian market is organised',
  '04 · Accounts and how a trade works',
  '05 · Understanding price, orders and order book',
  '06 · Reading candlestick charts',
  '07 · Trend, support, resistance and volume',
  '08 · Risk management and trading psychology',
  '09 · A safe beginner 14-day practice plan',
  '10 · Glossary, checklist and learning sources',
];

interface QuizQuestion {
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

interface AcademyLesson {
  slug: string;
  category: string;
  title: string;
  readTime: string;
  level: 'Beginner' | 'Intermediate' | 'Core Discipline';
  summary: string;
  keyTakeaways: string[];
  sections: Array<{ heading: string; body: string }>;
  visualType?: 'candlesticks';
  quiz: QuizQuestion[];
}

const CURRICULUM: AcademyLesson[] = [
  {
    slug: 'stock-market-basics',
    category: 'Foundations',
    title: 'Beginner Stock Market Lessons',
    readTime: '6 min read',
    level: 'Beginner',
    summary:
      'Understand equity ownership, primary vs secondary markets, bid-ask spreads, order types, and how market capitalization classifies companies.',
    keyTakeaways: [
      'A share represents fractional equity ownership in a listed business, not just a ticker price.',
      'Market orders prioritize immediate execution; limit orders control your exact maximum buy or minimum sell price.',
      'Large-cap, mid-cap, and small-cap companies carry distinct liquidity and volatility profiles.',
    ],
    sections: [
      {
        heading: 'How Buyers and Sellers Meet on an Exchange',
        body: 'Stock exchanges maintain a transparent electronic order book. Buyers submit bids (highest price they are willing to pay) and sellers submit asks (lowest price they will accept). When a buyer agrees to the best ask price—or a seller accepts the best bid—a trade executes and determines the Last Traded Price (LTP).',
      },
      {
        heading: 'Liquidity, Spread, and Order Discipline',
        body: 'Highly liquid blue-chip stocks have tight bid-ask spreads (often ₹0.05 to ₹0.50), meaning low hidden friction on entry and exit. Thinly traded stocks can suffer wide spreads and slippage, which is why practicing order sizing in paper trading builds execution discipline before committing real capital.',
      },
    ],
    quiz: [
      {
        prompt: 'What determines the Last Traded Price (LTP) on a stock exchange?',
        options: [
          'The price set each morning by the company board',
          'The most recent price at which a buyer bid and seller ask matched',
          'The average of the 52-week high and low',
          'The book value per share divided by P/E',
        ],
        correctIndex: 1,
        explanation:
          'LTP always reflects the latest executed transaction where a buyer and seller agreed on price in the order book.',
      },
      {
        prompt: 'Which order type guarantees price control rather than guaranteed instant fill?',
        options: ['Market Order', 'Limit Order', 'After-Market Basket', 'Index Tracker'],
        correctIndex: 1,
        explanation:
          'A Limit Order specifies the exact price ceiling (for buys) or floor (for sells), preventing unexpected slippage.',
      },
      {
        prompt: 'Why is tight bid-ask spread desirable for active equity traders?',
        options: [
          'It eliminates corporate earnings risk',
          'It reduces implicit transaction cost when entering and exiting positions',
          'It guarantees dividend payouts every quarter',
          'It prevents circuit filters from applying',
        ],
        correctIndex: 1,
        explanation:
          'A narrow spread minimizes the immediate cost gap between the best available buy and sell prices.',
      },
    ],
  },
  {
    slug: 'nse-bse-basics',
    category: 'Indian Markets',
    title: 'NSE and BSE Basics',
    readTime: '6 min read',
    level: 'Beginner',
    summary:
      'Learn how India’s two premier exchanges operate: NIFTY 50 vs SENSEX, market timings (IST), T+1 settlement, depositories (CDSL/NSDL), and SEBI oversight.',
    keyTakeaways: [
      'NSE (NIFTY 50) and BSE (SENSEX) operate regular equity sessions Monday–Friday, 09:15 to 15:30 IST.',
      'Pre-open session (09:00–09:08 order collection) helps discover equilibrium opening prices cleanly.',
      'India operates on a fast T+1 settlement cycle backed by SEBI-regulated depositories NSDL and CDSL.',
    ],
    sections: [
      {
        heading: 'Comparing NSE and BSE Infrastructure',
        body: 'The Bombay Stock Exchange (BSE, est. 1875) tracks 30 blue-chip companies via the BSE SENSEX, while the National Stock Exchange (NSE, est. 1992) tracks 50 leaders via the NIFTY 50. Most major Indian companies are dual-listed on both exchanges with unique NSE ticker symbols and 6-digit BSE scrips.',
      },
      {
        heading: 'Market Hours, T+1 Settlement, and Circuit Limits',
        body: 'Pre-open runs 09:00–09:15 IST, continuous trading runs 09:15–15:30 IST, and closing prices reflect the volume-weighted average of the final 30 minutes. Shares settle into your CDSL or NSDL demat account on T+1 (next business day), while exchange price bands curb disorderly intraday spikes.',
      },
    ],
    quiz: [
      {
        prompt: 'What are the regular continuous equity trading hours on NSE & BSE (IST)?',
        options: ['09:00 – 15:00 IST', '09:15 – 15:30 IST', '10:00 – 16:00 IST', '09:30 – 15:45 IST'],
        correctIndex: 1,
        explanation:
          'Regular equity market trading in India runs from 09:15 AM to 03:30 PM IST following the 09:00–09:15 pre-open.',
      },
      {
        prompt: 'How many constituent companies comprise the NIFTY 50 and BSE SENSEX respectively?',
        options: ['30 and 50', '50 and 30', '100 and 50', '50 and 100'],
        correctIndex: 1,
        explanation:
          'NIFTY 50 tracks 50 large NSE-listed companies across sectors, while BSE SENSEX tracks 30 bellwether BSE stocks.',
      },
      {
        prompt: 'Under India’s T+1 equity settlement cycle, when do purchased shares settle into a demat account?',
        options: [
          'Immediately within 5 seconds',
          'One business day after the trade date',
          'Five calendar days after the trade date',
          'At the end of the financial quarter',
        ],
        correctIndex: 1,
        explanation:
          'T+1 settlement completes transfer of securities and funds on the next clearing business day.',
      },
    ],
  },
  {
    slug: 'candlestick-patterns',
    category: 'Price Action',
    title: 'Candlestick Patterns',
    readTime: '7 min read',
    level: 'Beginner',
    visualType: 'candlesticks',
    summary:
      'Read Open-High-Low-Close (OHLC) psychology directly from candles—spot Hammer reversals, Bullish/Bearish Engulfing bars, and Doji indecision.',
    keyTakeaways: [
      'The thick body spans Open to Close; thin wicks reveal intraday rejection at Highs and Lows.',
      'A long lower shadow (Hammer) after a decline signals buyers stepped in aggressively near lows.',
      'Always evaluate candlestick patterns at key support/resistance zones rather than in isolation.',
    ],
    sections: [
      {
        heading: 'Anatomy of Bullish & Bearish Candles',
        body: 'Every OHLC bar tells a battle story between buyers and sellers during that timeframe. A green candle closes above its open; a red candle closes below. Long upper wicks show supply rejection at higher prices, whereas long lower wicks indicate demand absorbing selling pressure.',
      },
      {
        heading: 'High-Probability Context Rules',
        body: 'A Doji (nearly equal open and close) shows equilibrium and indecision. An Engulfing candle completely wraps the prior candle’s real body, signaling a sharp shift in momentum. Context matters most: a Bullish Engulfing candle at multi-week support with rising volume carries far more weight than one mid-range.',
      },
    ],
    quiz: [
      {
        prompt: 'What does a long lower shadow on a Hammer candlestick primarily indicate?',
        options: [
          'Trading was halted for the afternoon',
          'Sellers pushed price down intraday, but buyers rejected lows and drove close higher',
          'A stock split occurred on that day',
          'Volume dropped to zero',
        ],
        correctIndex: 1,
        explanation:
          'Long lower wicks reveal strong demand absorbing selling pressure below the body.',
      },
      {
        prompt: 'Which candlestick pattern reflects nearly identical opening and closing prices (indecision)?',
        options: ['Marubozu', 'Doji', 'Bearish Engulfing', 'Gap Up'],
        correctIndex: 1,
        explanation:
          'A Doji has a razor-thin or flat body because buyers and sellers finished nearly balanced.',
      },
      {
        prompt: 'When is a Bullish Engulfing candle most meaningful?',
        options: [
          'After an extended downtrend right near a major support level with strong volume',
          'Inside a flat, ultra-low-volume lunch hour',
          'Immediately before a company delisting',
          'Only on 1-minute charts with zero volume',
        ],
        correctIndex: 0,
        explanation:
          'Structural location (support) and volume confirmation turn a raw candle shape into an actionable signal.',
      },
    ],
  },
  {
    slug: 'technical-analysis',
    category: 'Chart Structure',
    title: 'Technical Analysis',
    readTime: '7 min read',
    level: 'Intermediate',
    summary:
      'Map market structure using Support & Resistance zones, trendlines (Higher Highs / Higher Lows), breakouts, and volume confirmation.',
    keyTakeaways: [
      'Uptrends form consecutive Higher Highs (HH) and Higher Lows (HL); downtrends form Lower Highs and Lower Lows.',
      'Previous resistance zones frequently flip into support after a decisive breakout (role reversal).',
      'Volume expansion distinguishes genuine institutional breakouts from low-conviction false moves.',
    ],
    sections: [
      {
        heading: 'Support, Resistance & Role Reversal',
        body: 'Support is a price zone where historical demand repeatedly halted declines; resistance is a ceiling where supply overwhelmed buyers. Rather than treating levels as single razor-thin lines, experienced analysts treat them as zones. Once price breaks cleanly above resistance, trapped sellers and sidelined buyers often defend that zone as new support.',
      },
      {
        heading: 'Breakout Confirmation Checklist',
        body: 'Before acting on a chart breakout, check three elements: (1) Clean multi-touch level or consolidation base, (2) Wide-bodied closing bar above the zone rather than just an intraday wick poke, and (3) Above-average volume confirming institutional participation.',
      },
    ],
    quiz: [
      {
        prompt: 'How is a healthy structural uptrend defined on a price chart?',
        options: [
          'Lower highs and lower lows',
          'Higher highs and higher lows',
          'Constant sideways movement',
          'Falling volume with vertical spikes',
        ],
        correctIndex: 1,
        explanation:
          'An uptrend persists as long as buyers keep defending progressively higher swing lows and pushing past prior highs.',
      },
      {
        prompt: 'What helps differentiate a genuine resistance breakout from a false breakout (bull trap)?',
        options: [
          'Closing decisively above resistance accompanied by expanding volume',
          'Touching the level for 10 seconds on minimal volume',
          'Ignoring the daily close entirely',
          'Buying blindly during pre-market rumors',
        ],
        correctIndex: 0,
        explanation:
          'Strong closing conviction and above-average volume reflect real institutional commitment.',
      },
    ],
  },
  {
    slug: 'trading-indicators',
    category: 'Quantitative Tools',
    title: 'Trading Indicators',
    readTime: '7 min read',
    level: 'Intermediate',
    summary:
      'Use Moving Averages (SMA/EMA), Relative Strength Index (RSI), and MACD as objective confluence tools—without lagging-indicator overload.',
    keyTakeaways: [
      '20/50/200-day moving averages smooth noise and act as dynamic trend filters.',
      'RSI measures momentum speed (0–100); >70 indicates stretched upside, <30 stretched downside, and divergences warn of slowing trend strength.',
      'Indicators lag price; combine at most 2–3 complementary tools with clean price structure.',
    ],
    sections: [
      {
        heading: 'Trend vs Momentum Indicators',
        body: 'Trend-following tools like 50-EMA and 200-SMA tell you the prevailing direction and whether a Golden Cross or pullback to dynamic support is occurring. Momentum oscillators like the 14-period RSI and MACD histogram quantify whether buying pressure is accelerating or diverging negatively as price makes marginal new highs.',
      },
      {
        heading: 'Avoiding Indicator Clutter',
        body: 'Placing five momentum oscillators on one chart creates false confidence because most derive from the exact same closing prices. Pair one trend filter (e.g., 50 EMA) with one momentum gauge (e.g., RSI) and prioritize price action and risk levels first.',
      },
    ],
    quiz: [
      {
        prompt: 'How does an Exponential Moving Average (EMA) differ from a Simple Moving Average (SMA)?',
        options: [
          'EMA places greater weight on the most recent closing prices',
          'EMA only tracks weekly highs',
          'SMA ignores the last 10 trading sessions',
          'EMA predicts exact earnings per share',
        ],
        correctIndex: 0,
        explanation:
          'EMA responds faster to recent price changes by weighting newer bars more heavily than older bars.',
      },
      {
        prompt: 'What is a bearish RSI divergence?',
        options: [
          'Price makes a lower low while RSI makes a lower low',
          'Price pushes to a higher high while RSI forms a lower high, signaling fading upside momentum',
          'RSI stays above 50 during an uptrend',
          'Volume equals zero',
        ],
        correctIndex: 1,
        explanation:
          'When price stretches higher but momentum fails to confirm, underlying buying thrust may be weakening.',
      },
    ],
  },
  {
    slug: 'risk-management',
    category: 'Core Discipline',
    title: 'Risk Management',
    readTime: '8 min read',
    level: 'Core Discipline',
    summary:
      'Master the math that separates surviving traders from blown accounts: 1%–2% risk per trade, position sizing formula, stop-loss placement, and asymmetric Risk-to-Reward.',
    keyTakeaways: [
      'Never risk more than 1%–2% of total equity on a single trade idea.',
      'Position Size = (Max Rupee Risk Allowed) ÷ (Entry Price − Stop-Loss Price).',
      'Even a 40% win rate is profitable with a consistent 1:2.5 Risk-to-Reward ratio.',
    ],
    sections: [
      {
        heading: 'Position Sizing Math in Practice',
        body: 'On a ₹10,00,000 portfolio, risking 1% means your maximum acceptable loss if wrong is ₹10,000. If you plan to enter a stock at ₹1,000 with an invalidation stop-loss at ₹950 (₹50 risk per share), your disciplined position size is ₹10,000 ÷ ₹50 = 200 shares (₹2,00,000 allocation)—not random round numbers.',
      },
      {
        heading: 'Drawdown Asymmetry',
        body: 'Losses hurt mathematically more than gains help: a 10% drawdown requires an 11.1% gain to break even, whereas a 50% drawdown demands a 100% gain just to recover to flat. Protecting capital during losing streaks ensures you remain solvent for high-conviction opportunities.',
      },
    ],
    quiz: [
      {
        prompt:
          'With a ₹10,00,000 virtual wallet and a 1% max risk rule (₹10,000), entry at ₹500 and stop-loss at ₹475 (₹25 risk/share), how many shares should you buy?',
        options: ['100 shares', '250 shares', '400 shares', '1,000 shares'],
        correctIndex: 2,
        explanation:
          '₹10,000 max risk ÷ ₹25 per-share risk = 400 shares. If stopped out at ₹475, portfolio loss stays capped at 1%.',
      },
      {
        prompt: 'If a portfolio suffers a 50% loss, what percentage gain is required to get back to breakeven?',
        options: ['50%', '75%', '100%', '150%'],
        correctIndex: 2,
        explanation:
          'Dropping from ₹100 to ₹50 (-50%) requires doubling from ₹50 to ₹100 (+100%) to recover.',
      },
    ],
  },
  {
    slug: 'trading-psychology',
    category: 'Core Discipline',
    title: 'Trading Psychology',
    readTime: '6 min read',
    level: 'Core Discipline',
    summary:
      'Overcome FOMO, revenge trading, loss aversion, and overtrading by converting every paper trade into a rule-based process.',
    keyTakeaways: [
      'Revenge trading right after a loss turns a normal statistical drawdown into an emotional spiral.',
      'FOMO (Fear Of Missing Out) causes late entries far from invalidation stops with poor Risk-to-Reward.',
      'Pre-trade checklists and post-trade journals build repeatable emotional neutrality.',
    ],
    sections: [
      {
        heading: 'Recognizing Cognitive Traps in Real Time',
        body: 'Markets trigger primal emotions: greed makes traders size up right before reversals, while fear prompts cutting winning trades prematurely and letting losers run in hope of a bounce. Accepting before entry that any single setup can lose removes ego from the outcome.',
      },
      {
        heading: 'Building a Repeatable Pre-Trade Routine',
        body: 'Write your entry thesis, invalidation level, and target before clicking Confirm in Paper Trading. Review your Trading History alongside your Trading Journal weekly to spot whether losses come from market randomness or breaking your own rules.',
      },
    ],
    quiz: [
      {
        prompt: 'What is "revenge trading"?',
        options: [
          'Reviewing your quarterly tax statement',
          'Impulsively entering larger or unplanned trades right after a loss to win money back fast',
          'Waiting patiently for your predefined setup',
          'Using a stop-loss order on every trade',
        ],
        correctIndex: 1,
        explanation:
          'Revenge trading replaces objective edge with emotional urgency, typically compounding losses.',
      },
      {
        prompt: 'What is the most effective habit to curb FOMO entries?',
        options: [
          'Chasing stocks already extended far past their setup base',
          'Requiring a written entry trigger, stop-loss, and minimum Risk-to-Reward before placing any order',
          'Doubling position size on social media tips',
          'Checking stock quotes every 5 seconds',
        ],
        correctIndex: 1,
        explanation:
          'A structured pre-trade checklist filters out impulsive chases when price has already moved away from low-risk entries.',
      },
    ],
  },
];

interface TradingAcademyViewProps {
  onNavigate: (section: AppSection) => void;
  onRequireAuth: () => void;
}

export const TradingAcademyView: React.FC<TradingAcademyViewProps> = ({
  onNavigate,
  onRequireAuth,
}) => {
  const { firebaseUser, account } = useAuth();
  const [selectedSlug, setSelectedSlug] = useState<string>(CURRICULUM[0].slug);
  const [progress, setProgress] = useState<AcademyProgressRecord[]>([]);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [quizResult, setQuizResult] = useState<{
    score: number;
    total: number;
    pct: number;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [showPdfReader, setShowPdfReader] = useState(false);
  const [showChapters, setShowChapters] = useState(false);
  const [activeTab, setActiveTab] = useState<'guides' | 'practice' | 'certificate'>('guides');
  const [pdfOpened, setPdfOpened] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(PDF_OPENED_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const loadProgress = useCallback(async () => {
    if (!firebaseUser) return;
    try {
      const res = await authFetch('/api/academy/progress');
      if (res.ok) {
        const data = await res.json();
        setProgress(data.progress || []);
      }
    } catch {
      // Ignore transient error
    }
  }, [firebaseUser]);

  useEffect(() => {
    loadProgress();
  }, [loadProgress]);

  const activeLesson = useMemo(
    () => CURRICULUM.find((l) => l.slug === selectedSlug) || CURRICULUM[0],
    [selectedSlug],
  );

  const progressMap = useMemo(
    () => new Map(progress.map((p) => [p.lessonSlug, p])),
    [progress],
  );

  const completedCount = CURRICULUM.filter((l) => progressMap.get(l.slug)?.completed).length;
  const masteryPct = Math.round((completedCount / CURRICULUM.length) * 100);

  const selectLesson = (slug: string) => {
    setSelectedSlug(slug);
    setAnswers({});
    setQuizResult(null);
    setFeedback(null);
  };

  const handleSubmitQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    const total = activeLesson.quiz.length;
    const score = activeLesson.quiz.reduce(
      (acc, q, idx) => (answers[idx] === q.correctIndex ? acc + 1 : acc),
      0,
    );
    const pct = Math.round((score / total) * 100);
    setQuizResult({ score, total, pct });

    const passed = pct >= 60;
    if (!firebaseUser) {
      setFeedback(
        passed
          ? `Quiz passed (${score}/${total}). Sign in to permanently save your Academy progress.`
          : `Scored ${score}/${total}. Score at least 60% to mark this lesson complete.`,
      );
      return;
    }

    setSaving(true);
    try {
      const res = await authFetch('/api/academy/progress', {
        method: 'POST',
        body: JSON.stringify({
          lessonSlug: activeLesson.slug,
          moduleCategory: activeLesson.category,
          quizScore: score,
          quizTotal: total,
          completed: passed,
        }),
      });
      if (res.ok) {
        await loadProgress();
        setFeedback(
          passed
            ? `Lesson completed & saved (${score}/${total} · ${pct}%).`
            : `Quiz scored ${score}/${total} (${pct}%). Review explanations above and retry to reach 60%+.`,
        );
      }
    } finally {
      setSaving(false);
    }
  };

  const handleMarkCompleted = async () => {
    if (!firebaseUser) {
      onRequireAuth();
      return;
    }
    setSaving(true);
    try {
      const res = await authFetch('/api/academy/progress', {
        method: 'POST',
        body: JSON.stringify({
          lessonSlug: activeLesson.slug,
          moduleCategory: activeLesson.category,
          quizScore: activeLesson.quiz.length,
          quizTotal: activeLesson.quiz.length,
          completed: true,
        }),
      });
      if (res.ok) {
        await loadProgress();
        setFeedback(`Marked "${activeLesson.title}" as completed.`);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Trading Academy
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Structured stock market curriculum covering NSE &amp; BSE mechanics, candlesticks,
            indicators, position sizing, and trader psychology.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('paper-trading')}
          className="px-3.5 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
        >
          Practice in Paper Trading
        </button>
      </div>

      {/* Academy Mode Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        {(
          [
            { id: 'guides', label: 'Guides & Curriculum' },
            { id: 'practice', label: '14-Day Practice Plan' },
            { id: 'certificate', label: 'Completion Certificate' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
              activeTab === tab.id
                ? 'bg-blue-700 text-white shadow-sm'
                : 'border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-slate-600 dark:text-slate-300 hover:border-blue-400'
            }`}
          >
            {tab.label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => onNavigate('flashcards')}
          className="sm:ml-auto px-3.5 py-2 rounded-lg border border-amber-300 dark:border-amber-700/70 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 text-xs font-semibold hover:bg-amber-100 dark:hover:bg-amber-950/50 transition-colors"
        >
          Play Pattern Flashcards
        </button>
      </div>

      {activeTab === 'practice' && <Practice14DayTracker onNavigate={onNavigate} />}

      {activeTab === 'certificate' && (
        <CertificatePanel
          defaultName={account?.profile.displayName || firebaseUser?.displayName || 'DALALX Learner'}
          completedModules={completedCount}
          totalModules={CURRICULUM.length}
          pdfOpened={pdfOpened}
        />
      )}

      {activeTab === 'guides' && (
        <>
          {/* Multi-Stage Library Shelf */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {GUIDE_STAGES.map((st) => (
              <div
                key={st.stage}
                className={`p-3.5 rounded-xl border transition-colors ${
                  st.status === 'live'
                    ? 'border-emerald-500/70 bg-emerald-50/60 dark:bg-emerald-950/20'
                    : 'border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-[#111827]/60 opacity-80'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                  <span
                    className={
                      st.status === 'live'
                        ? 'text-emerald-700 dark:text-emerald-400 font-bold'
                        : 'text-slate-400 font-semibold'
                    }
                  >
                    {st.stage}
                  </span>
                  <span className="text-slate-400">
                    {st.status === 'live' ? 'Available' : 'Coming Soon'}
                  </span>
                </div>
                <p className="mt-1.5 text-xs font-semibold text-slate-900 dark:text-white leading-snug">
                  {st.title}
                </p>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{st.pages}</p>
              </div>
            ))}
          </div>

          {/* Featured Stage 1 Beginner Trading Guide PDF Showcase */}
          <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] shadow-sm">
            <div className="relative min-h-[248px] flex flex-col justify-between">
          <img
            src={ncsrStage1Promo}
            alt="Indian Stock Market Trading for Beginners Stage 1 Guide"
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#070D19] via-[#070D19]/75 to-[#070D19]/35" />
          <div className="relative z-10 p-5 sm:p-6 flex flex-col justify-between gap-6 flex-1 text-white">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[11px] font-semibold tracking-wide uppercase">
                <FileText className="w-3.5 h-3.5" />
                <span>Stage 1 · 10-Page PDF Guide</span>
              </span>
              <span className="text-[11px] text-slate-200/90 font-medium">
                Prepared by NCSR Group of Companies Pvt. Ltd.
              </span>
            </div>

            <div className="space-y-3">
              <div>
                <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white">
                  The Indian Stock Market: Trading for Beginners
                </h2>
                <p className="mt-1 text-xs sm:text-sm text-slate-200/90 max-w-2xl">
                  Understand the market before placing a trade — Learn shares, exchanges &amp;
                  orders, Read candlestick charts &amp; volume, and Protect capital with risk rules
                  and a 14-day practice plan.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setShowPdfReader((prev) => {
                      const next = !prev;
                      if (next && !pdfOpened) {
                        setPdfOpened(true);
                        try {
                          window.localStorage.setItem(PDF_OPENED_KEY, 'true');
                        } catch {
                          // ignore
                        }
                      }
                      return next;
                    });
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition-colors"
                >
                  {showPdfReader ? (
                    <>
                      <X className="w-3.5 h-3.5" />
                      <span>Close Reader</span>
                    </>
                  ) : (
                    <>
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>Read Guide Here</span>
                    </>
                  )}
                </button>
                <a
                  href={STAGE_1_PDF_URL}
                  download="NCSR_Stage_1_Beginner_Trading_Guide_India.pdf"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs font-semibold backdrop-blur-sm transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download PDF</span>
                </a>
                <a
                  href={STAGE_1_PDF_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900/50 hover:bg-slate-900/80 border border-white/15 text-slate-200 text-xs font-medium transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open Full Screen</span>
                </a>
                <button
                  type="button"
                  onClick={() => setShowChapters((prev) => !prev)}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-lg text-slate-200 hover:text-white text-xs font-medium transition-colors"
                >
                  <span>{showChapters ? 'Hide Chapters' : 'View 10 Chapters'}</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${showChapters ? 'rotate-180' : ''}`}
                  />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* 3 Pillar Summary Strip + Disclaimer */}
        <div className="px-5 py-3 bg-slate-50 dark:bg-[#0E1420] border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span>
              <strong className="text-slate-900 dark:text-white">LEARN</strong> · Shares, exchanges
              &amp; orders
            </span>
            <span>
              <strong className="text-slate-900 dark:text-white">READ</strong> · Charts &amp; price
              movement
            </span>
            <span>
              <strong className="text-slate-900 dark:text-white">PROTECT</strong> · Risk controls
              &amp; discipline
            </span>
          </div>
          <span className="text-slate-500 dark:text-slate-400">
            Educational material only · No stock tips · No guaranteed returns
          </span>
        </div>

        {/* Expandable 10-Chapter Map */}
        {showChapters && (
          <div className="p-5 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
            <p className="text-xs font-semibold text-slate-900 dark:text-white mb-3">
              Learning Map (10 Chapters)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-600 dark:text-slate-300">
              {STAGE_1_CHAPTERS.map((chapter) => (
                <div
                  key={chapter}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40"
                >
                  {chapter}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Inline Canvas PDF Reader (works inside iframes & Android PWAs) */}
        {showPdfReader && (
          <PdfReader
            url={STAGE_1_PDF_URL}
            title="NCSR Stage 1 Beginner Trading Guide (India)"
            downloadFilename="NCSR_Stage_1_Beginner_Trading_Guide_India.pdf"
          />
        )}
      </div>

      {/* Overall Progress Banner */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-blue-600/10 dark:bg-blue-500/15 flex items-center justify-center text-blue-700 dark:text-blue-400">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Curriculum Mastery Progress
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {firebaseUser
                  ? `${completedCount} of ${CURRICULUM.length} modules completed`
                  : 'Complete interactive quizzes to test your knowledge — sign in to persist progress'}
              </p>
            </div>
          </div>
          <span className="font-mono text-lg font-bold tabular-nums text-blue-700 dark:text-blue-400">
            {masteryPct}%
          </span>
        </div>
        <div className="mt-3 h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <div
            className="h-full bg-blue-600 dark:bg-blue-500 transition-all duration-300"
            style={{ width: `${masteryPct}%` }}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Curriculum Sidebar */}
        <div className="lg:col-span-4 space-y-2">
          {CURRICULUM.map((lesson, idx) => {
            const p = progressMap.get(lesson.slug);
            const active = lesson.slug === activeLesson.slug;
            return (
              <button
                key={lesson.slug}
                type="button"
                onClick={() => selectLesson(lesson.slug)}
                className={`w-full text-left p-3.5 rounded-xl border transition-colors flex items-start justify-between gap-3 ${
                  active
                    ? 'border-blue-600 dark:border-blue-500 bg-blue-50/70 dark:bg-blue-950/30'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="font-mono">0{idx + 1}</span>
                    <span aria-hidden="true">·</span>
                    <span>{lesson.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{lesson.readTime}</span>
                  </div>
                  <p className="mt-1 text-xs font-semibold text-slate-900 dark:text-white">
                    {lesson.title}
                  </p>
                  {p && (
                    <p className="mt-1 font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                      {p.completed ? 'Completed' : 'Attempted'} · Best {p.bestScorePct}%
                    </p>
                  )}
                </div>
                {p?.completed ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-1" />
                ) : (
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
                )}
              </button>
            );
          })}
        </div>

        {/* Active Lesson Content + Quiz */}
        <div className="lg:col-span-8 space-y-5">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>{activeLesson.category}</span>
                  <span aria-hidden="true">·</span>
                  <span>{activeLesson.level}</span>
                  <span aria-hidden="true">·</span>
                  <span>{activeLesson.readTime}</span>
                </div>
                <h2 className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-white">
                  {activeLesson.title}
                </h2>
              </div>

              {!progressMap.get(activeLesson.slug)?.completed && (
                <button
                  type="button"
                  onClick={handleMarkCompleted}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Mark Lesson Read</span>
                </button>
              )}
            </div>

            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {activeLesson.summary}
            </p>

            {/* Key Takeaways Box */}
            <div className="rounded-xl bg-slate-50 dark:bg-[#0E1420] border border-slate-200 dark:border-slate-800 p-4">
              <p className="text-xs font-semibold text-slate-900 dark:text-white mb-2">
                Key Takeaways
              </p>
              <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300 list-disc pl-4">
                {activeLesson.keyTakeaways.map((point) => (
                  <li key={point}>{point}</li>
                ))}
              </ul>
            </div>

            {/* Candlestick Diagram if relevant */}
            {activeLesson.visualType === 'candlesticks' && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F17] p-4">
                <p className="text-xs font-semibold text-slate-900 dark:text-white mb-3">
                  Core Candlestick Archetypes
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-center">
                  {[
                    {
                      name: 'Bullish Marubozu',
                      desc: 'Strong Close > Open',
                      svg: (
                        <svg viewBox="0 0 60 80" className="w-12 h-16 mx-auto" aria-hidden="true">
                          <line x1="30" y1="8" x2="30" y2="72" stroke="#16A34A" strokeWidth="2.5" />
                          <rect x="19" y="14" width="22" height="52" rx="2" fill="#16A34A" />
                        </svg>
                      ),
                    },
                    {
                      name: 'Bearish Candle',
                      desc: 'Close < Open Supply',
                      svg: (
                        <svg viewBox="0 0 60 80" className="w-12 h-16 mx-auto" aria-hidden="true">
                          <line x1="30" y1="6" x2="30" y2="74" stroke="#E53935" strokeWidth="2.5" />
                          <rect x="19" y="18" width="22" height="44" rx="2" fill="#E53935" />
                        </svg>
                      ),
                    },
                    {
                      name: 'Hammer Reversal',
                      desc: 'Long Lower Rejection Wick',
                      svg: (
                        <svg viewBox="0 0 60 80" className="w-12 h-16 mx-auto" aria-hidden="true">
                          <line x1="30" y1="12" x2="30" y2="74" stroke="#16A34A" strokeWidth="2.5" />
                          <rect x="19" y="14" width="22" height="16" rx="2" fill="#16A34A" />
                        </svg>
                      ),
                    },
                    {
                      name: 'Doji Indecision',
                      desc: 'Open ≈ Close Equilibrium',
                      svg: (
                        <svg viewBox="0 0 60 80" className="w-12 h-16 mx-auto" aria-hidden="true">
                          <line x1="30" y1="10" x2="30" y2="70" stroke="#64748B" strokeWidth="2.5" />
                          <line x1="16" y1="40" x2="44" y2="40" stroke="#64748B" strokeWidth="3.5" />
                        </svg>
                      ),
                    },
                  ].map((item) => (
                    <div
                      key={item.name}
                      className="p-3 rounded-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800"
                    >
                      {item.svg}
                      <p className="mt-2 text-xs font-semibold text-slate-900 dark:text-white">
                        {item.name}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">{item.desc}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Detailed Sections */}
            <div className="space-y-4">
              {activeLesson.sections.map((sec) => (
                <div key={sec.heading}>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    {sec.heading}
                  </h3>
                  <p className="mt-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {sec.body}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Interactive Module Quiz */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6">
            <div className="flex items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-2">
                <Award className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Interactive Knowledge Check ({activeLesson.quiz.length} Questions)
                </h3>
              </div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Pass threshold: 60%
              </span>
            </div>

            <form onSubmit={handleSubmitQuiz} className="space-y-5">
              {activeLesson.quiz.map((q, qIdx) => {
                const chosen = answers[qIdx];
                return (
                  <div
                    key={q.prompt}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0E1420] space-y-2.5"
                  >
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">
                      {qIdx + 1}. {q.prompt}
                    </p>
                    <div className="space-y-1.5">
                      {q.options.map((opt, optIdx) => {
                        const isSelected = chosen === optIdx;
                        const isRight = quizResult && optIdx === q.correctIndex;
                        const isWrongSelection =
                          quizResult && isSelected && optIdx !== q.correctIndex;
                        return (
                          <label
                            key={opt}
                            className={`flex items-start gap-2.5 p-2.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                              isRight
                                ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
                                : isWrongSelection
                                  ? 'border-red-500 bg-red-50 dark:bg-red-950/30 text-red-900 dark:text-red-200'
                                  : isSelected
                                    ? 'border-blue-600 bg-blue-50/80 dark:bg-blue-950/30 text-slate-900 dark:text-white'
                                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            <input
                              type="radio"
                              name={`quiz-${activeLesson.slug}-${qIdx}`}
                              checked={isSelected}
                              onChange={() =>
                                setAnswers((prev) => ({
                                  ...prev,
                                  [qIdx]: optIdx,
                                }))
                              }
                              className="mt-0.5"
                            />
                            <span>{opt}</span>
                          </label>
                        );
                      })}
                    </div>
                    {quizResult && (
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 pt-1">
                        {q.explanation}
                      </p>
                    )}
                  </div>
                );
              })}

              {feedback && (
                <div className="p-3 rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/30 text-xs text-blue-800 dark:text-blue-200">
                  {feedback}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="submit"
                  disabled={
                    saving || Object.keys(answers).length < activeLesson.quiz.length
                  }
                  className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold disabled:opacity-40"
                >
                  {saving ? 'Saving Score...' : 'Check Answers & Save Progress'}
                </button>
                {quizResult && (
                  <span className="font-mono text-xs font-bold tabular-nums text-slate-900 dark:text-white">
                    Score: {quizResult.score} / {quizResult.total} ({quizResult.pct}%)
                  </span>
                )}
              </div>
            </form>
          </div>
        </div>
      </div>
        </>
      )}
    </div>
  );
};
