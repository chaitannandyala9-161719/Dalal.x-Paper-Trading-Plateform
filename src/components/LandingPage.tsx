import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  ArrowDownRight,
  BookOpen,
  Briefcase,
  ChevronDown,
  Database,
  LineChart,
  Lock,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { BRAND_CONFIG } from '../config/brand.ts';
import { BrandLogo } from './BrandLogo.tsx';
import { ThemeSwitcher } from './ThemeSwitcher.tsx';
import { MarketTimelineClock } from './MarketTimelineClock.tsx';
import { PWAInstallButton } from './PWAInstallButton.tsx';
import { FinancialChart } from './FinancialChart.tsx';
import { useSplashRevealKey } from '../hooks/useSplashRevealKey.ts';
import type { OhlcBar } from '../types/domain.ts';

interface LandingPageProps {
  onOpenAuth: (mode: 'login' | 'register') => void;
  onExploreGuest: () => void;
  onOpenDisclaimer?: () => void;
}

const PREVIEW_SYMBOLS = [
  { symbol: 'NIFTY50', label: 'NIFTY 50', price: 24385.6, changePct: 0.64, pe: '22.8', sector: 'NSE Benchmark' },
  { symbol: 'RELIANCE', label: 'RELIANCE', price: 1284.5, changePct: 1.42, pe: '26.8', sector: 'Energy & Retail' },
  { symbol: 'TCS', label: 'TCS', price: 4118.25, changePct: 0.88, pe: '30.4', sector: 'IT Services' },
  { symbol: 'HDFCBANK', label: 'HDFCBANK', price: 1798.4, changePct: -0.64, pe: '20.1', sector: 'Banking' },
];

const FAQS = [
  {
    q: 'Is DALALX a stock broker, trading app, or SEBI-registered investment adviser?',
    a: 'No. DALALX is a market research, portfolio recordkeeping, trading journal, and financial education platform. It does not execute real-money trades, connect to brokerage order books, or issue personalized buy/sell recommendations.',
  },
  {
    q: 'Where does market price and financial statement data come from?',
    a: 'Market data flows through a strict server-side provider abstraction layer. When an authorized NSE/BSE or licensed data feed is not configured, prices and metrics are explicitly labeled "Unavailable" rather than fabricated. You may optionally enable the separate Demo Reference Sandbox to evaluate charts and layouts.',
  },
  {
    q: 'How is my personal portfolio and trading journal data protected?',
    a: 'All user accounts authenticate via Firebase Authentication, and every database query in PostgreSQL verifies your authenticated identity and strict row ownership. Private notes, portfolios, and watchlists are never readable by other users.',
  },
  {
    q: 'What is the difference between Beginner and Professional modes?',
    a: 'Beginner mode presents plain-English explanations, guided definitions of ratios like P/E, ROE, and ROCE, and streamlined views. Professional mode unlocks denser ratio tables, multi-company comparison matrices, candlestick overlays, and deeper journal analytics.',
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({
  onOpenAuth,
  onExploreGuest,
  onOpenDisclaimer,
}) => {
  const splashRevealKey = useSplashRevealKey();
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [previewSymbol, setPreviewSymbol] = useState('NIFTY50');
  const [previewBars, setPreviewBars] = useState<OhlcBar[]>([]);

  useEffect(() => {
    let active = true;
    const url =
      previewSymbol === 'NIFTY50'
        ? '/api/market/indices/NIFTY50/history?sandbox=true'
        : `/api/market/stocks/${encodeURIComponent(previewSymbol)}?sandbox=true`;
    fetch(url)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d?.history) setPreviewBars(d.history);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [previewSymbol]);

  const activePreview =
    PREVIEW_SYMBOLS.find((p) => p.symbol === previewSymbol) || PREVIEW_SYMBOLS[0];

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#070A11] text-slate-900 dark:text-slate-100">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800/90 bg-white/95 dark:bg-[#0B0F17]/95 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2 sm:gap-6 lg:gap-8">
          <a
            href="#top"
            className="font-display text-lg font-extrabold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0 flex items-center gap-2.5"
          >
            <BrandLogo variant="icon" size="sm" />
            <span>{BRAND_CONFIG.productName}</span>
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a
              href="#capabilities"
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Capabilities
            </a>
            <a
              href="#preview"
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Architecture
            </a>
            <a
              href="#security"
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Security
            </a>
            <a
              href="#faq"
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              FAQ
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:block">
              <PWAInstallButton />
            </div>
            <div className="sm:hidden">
              <PWAInstallButton compact />
            </div>
            <MarketTimelineClock />
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
            >
              Sign In
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section with Architectural Grid & Interactive Terminal Workbench */}
      <main id="top" key={splashRevealKey} className="dalalx-page-enter">
        <section className="terminal-grid-bg border-b border-slate-200 dark:border-slate-800/80">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-16 lg:pt-12 lg:pb-20">
            {/* Instant Theme & Market Context Utility Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-8 mb-8 border-b border-slate-200/80 dark:border-slate-800/80">
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-400">
                <span className="font-mono font-semibold text-slate-900 dark:text-slate-200">
                  NSE &amp; BSE
                </span>
                <span aria-hidden="true">·</span>
                <span>Equity Research Terminal</span>
                <span aria-hidden="true">·</span>
                <span>Manual Portfolio &amp; Trading Journal</span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="text-xs text-slate-500 dark:text-slate-400 hidden sm:inline">
                  Theme:
                </span>
                <ThemeSwitcher />
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
              {/* Left Narrative Column */}
              <div className="lg:col-span-5 flex flex-col justify-between">
                <div>
                  <div className="inline-flex items-center gap-2.5 mb-5">
                    <BrandLogo variant="square" size="lg" />
                    <div>
                      <p className="font-display text-sm font-bold text-slate-900 dark:text-white">
                        {BRAND_CONFIG.productName} Research Platform
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Built for Indian Markets · Global-Ready Architecture
                      </p>
                    </div>
                  </div>

                  <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-[1.08] [text-wrap:balance]">
                    {BRAND_CONFIG.tagline}
                  </h1>

                  <p className="mt-5 text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                    {BRAND_CONFIG.shortDescription}
                  </p>

                  <div className="mt-7 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => onOpenAuth('register')}
                      className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold whitespace-nowrap shrink-0 transition-colors"
                    >
                      <span>Create Free Workspace</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={onExploreGuest}
                      className="inline-flex items-center gap-2 px-5 py-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0E1420] hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm font-medium whitespace-nowrap shrink-0 transition-colors"
                    >
                      <Terminal className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                      <span>Open Market Explorer</span>
                    </button>
                  </div>
                </div>

                {/* Structural Proof Metrics Strip */}
                <div className="mt-10 pt-6 border-t border-slate-200 dark:border-slate-800 grid grid-cols-3 gap-4 font-mono tabular-nums">
                  <div>
                    <p className="text-xl font-bold text-slate-900 dark:text-white">NSE · BSE</p>
                    <p className="font-sans text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Dual-Exchange Coverage
                    </p>
                  </div>
                  <div>
                    <p className="text-xl font-bold text-emerald-600 dark:text-emerald-400">
                      FIFO
                    </p>
                    <p className="font-sans text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Confirmed Ledger Math
                    </p>
                  </div>
                  <div>
                    <p className="text-xl font-bold text-blue-700 dark:text-blue-400">100%</p>
                    <p className="font-sans text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Honest Feed Labeling
                    </p>
                  </div>
                </div>
              </div>

              {/* Right Interactive Terminal Workbench Preview */}
              <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420] shadow-sm overflow-hidden flex flex-col">
                <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#111827] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-1.5 overflow-x-auto">
                    {PREVIEW_SYMBOLS.map((item) => {
                      const active = item.symbol === previewSymbol;
                      const pos = item.changePct >= 0;
                      return (
                        <button
                          key={item.symbol}
                          type="button"
                          onClick={() => setPreviewSymbol(item.symbol)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-mono font-semibold whitespace-nowrap transition-colors ${
                            active
                              ? 'bg-white dark:bg-[#0B0F17] text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 shadow-sm'
                              : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          <span>{item.label}</span>
                          <span
                            className={`ml-1.5 ${
                              pos
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-red-600 dark:text-red-400'
                            }`}
                          >
                            {pos ? '+' : ''}
                            {item.changePct}%
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    Interactive Preview · Reference Data
                  </span>
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between space-y-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-4">
                    <div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {activePreview.sector}
                      </p>
                      <p className="font-display text-lg font-bold text-slate-900 dark:text-white">
                        {activePreview.label}
                      </p>
                    </div>
                    <div className="flex items-baseline gap-4 font-mono tabular-nums">
                      <span className="text-2xl font-bold text-slate-900 dark:text-white">
                        ₹{activePreview.price.toLocaleString('en-IN')}
                      </span>
                      <span
                        className={`inline-flex items-center gap-0.5 text-xs font-semibold ${
                          activePreview.changePct >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        {activePreview.changePct >= 0 ? (
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        ) : (
                          <ArrowDownRight className="w-3.5 h-3.5" />
                        )}
                        {activePreview.changePct >= 0 ? '+' : ''}
                        {activePreview.changePct}%
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        P/E {activePreview.pe}
                      </span>
                    </div>
                  </div>

                  <FinancialChart
                    data={previewBars}
                    title={`${activePreview.label} Sample Candlestick & Volume`}
                    subtitle="Demo Reference Snapshot · Switches theme instantly"
                    height={250}
                    allowCandles={true}
                  />
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Core Capabilities Bento Section */}
        <section id="capabilities" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-20">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
                Four integrated research &amp; discipline modules
              </h2>
              <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-400">
                Built around clean PostgreSQL ledgers, honest market data labeling, and modular
                analytics.
              </p>
            </div>
            <button
              type="button"
              onClick={onExploreGuest}
              className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
            >
              <span>Inspect live directory</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="mt-10 grid grid-cols-1 md:grid-cols-12 gap-5">
            <div className="md:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420] p-6">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  01. Indian Market Explorer &amp; Benchmark Indices
                </h3>
                <LineChart className="w-5 h-5 text-blue-700 dark:text-blue-400" />
              </div>
              <p className="mt-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Search NSE and BSE listed equities by symbol, company name, sector, industry, and
                market cap. Analyze NIFTY 50, SENSEX, BANK NIFTY, NIFTY IT, and MIDCAP 100 with
                interactive candlestick charts and clear source timestamps.
              </p>
            </div>

            <div className="md:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420] p-6">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  02. Manual Portfolio Ledger
                </h3>
                <Briefcase className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              </div>
              <p className="mt-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Track multiple portfolios, brokerage charges, FIFO realized gains, and asset
                allocation without brokerage lock-in or fake estimates.
              </p>
            </div>

            <div className="md:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420] p-6">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  03. Fundamental Research &amp; Journal
                </h3>
                <BookOpen className="w-5 h-5 text-violet-700 dark:text-violet-400" />
              </div>
              <p className="mt-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Compare P/E, P/B, ROE, ROCE, and Debt/Equity side-by-side, save thesis notes, and
                review win/loss journal metrics.
              </p>
            </div>

            <div className="md:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420] p-6">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  04. Educational AI Assistant &amp; Dual Experience Modes
                </h3>
                <Database className="w-5 h-5 text-cyan-700 dark:text-cyan-400" />
              </div>
              <p className="mt-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Switch seamlessly between Beginner guided explanations and Professional analytical
                density. Query the AI assistant made by vedha.ai to understand financial statements
                or review your own trading journal discipline—with strict fact-vs-opinion
                separation.
              </p>
            </div>
          </div>
        </section>

        {/* Subscription Tiers Table */}
        <section
          id="preview"
          className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B0F17] py-16 lg:py-20"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5">
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
                Transparent Tier Architecture
              </h2>
              <p className="mt-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Start immediately on the Free Research Tier with full PostgreSQL persistence.
                Premium and Advanced tiers are structurally modeled in the database and remain
                disabled until a licensed payment gateway is configured.
              </p>
              <button
                type="button"
                onClick={() => onOpenAuth('register')}
                className="mt-6 inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 transition-opacity"
              >
                <span>Start with Free Research Tier</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="lg:col-span-7 overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0E1420]">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-4 font-semibold">Capability Limit</th>
                    <th className="py-3 px-4 font-semibold">FREE</th>
                    <th className="py-3 px-4 font-semibold">PREMIUM (Planned)</th>
                    <th className="py-3 px-4 font-semibold">ADVANCED (Planned)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-mono text-xs tabular-nums">
                  <tr>
                    <td className="py-3 px-4 font-sans font-medium text-slate-900 dark:text-slate-100">
                      Custom Watchlists
                    </td>
                    <td className="py-3 px-4">2 lists (15 stocks)</td>
                    <td className="py-3 px-4">10 lists (50 stocks)</td>
                    <td className="py-3 px-4">50 lists (200 stocks)</td>
                  </tr>
                  <tr>
                    <td className="py-3 px-4 font-sans font-medium text-slate-900 dark:text-slate-100">
                      Manual Portfolios
                    </td>
                    <td className="py-3 px-4">1 ledger</td>
                    <td className="py-3 px-4">5 ledgers</td>
                    <td className="py-3 px-4">20 ledgers</td>
                  </tr>
                  <tr>
                    <td className="py-3 px-4 font-sans font-medium text-slate-900 dark:text-slate-100">
                      Price &amp; Event Alerts
                    </td>
                    <td className="py-3 px-4">5 rules</td>
                    <td className="py-3 px-4">30 rules</td>
                    <td className="py-3 px-4">150 rules</td>
                  </tr>
                  <tr>
                    <td className="py-3 px-4 font-sans font-medium text-slate-900 dark:text-slate-100">
                      AI Research Queries
                    </td>
                    <td className="py-3 px-4">15 / day</td>
                    <td className="py-3 px-4">100 / day</td>
                    <td className="py-3 px-4">500 / day</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* Security & Privacy */}
        <section
          id="security"
          className="border-t border-slate-200 dark:border-slate-800 py-16"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
            <div>
              <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                Security, Privacy &amp; Data Isolation
              </h2>
              <p className="mt-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Every user session is verified server-side using cryptographic ID tokens. Your
                personal portfolio transactions, journal reflections, and research notes are stored
                in PostgreSQL with strict user-level ownership checks on every request.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420]">
                <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                <h3 className="mt-2.5 text-sm font-semibold text-slate-900 dark:text-white">
                  Server-Verified Auth
                </h3>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                  Short-lived bearer tokens validated on every protected API endpoint.
                </p>
              </div>
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420]">
                <Lock className="w-5 h-5 text-blue-700 dark:text-blue-400" />
                <h3 className="mt-2.5 text-sm font-semibold text-slate-900 dark:text-white">
                  Private Data Ownership
                </h3>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                  API keys stay on the server; user ledgers remain isolated per account.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section
          id="faq"
          className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B0F17] py-16"
        >
          <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white text-center">
              Frequently Asked Questions
            </h2>
            <div className="mt-8 divide-y divide-slate-200 dark:divide-slate-800 border-y border-slate-200 dark:border-slate-800">
              {FAQS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={item.q} className="py-4">
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      className="w-full flex items-center justify-between gap-4 text-left text-sm font-semibold text-slate-900 dark:text-slate-100"
                    >
                      <span>{item.q}</span>
                      <ChevronDown
                        className={`w-4 h-4 shrink-0 text-slate-500 transition-transform ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <p className="mt-2.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                        {item.a}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Legal Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-[#070A11] py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <BrandLogo variant="horizontal" size="sm" />
            <div className="flex flex-wrap items-center gap-4">
              <ThemeSwitcher />
              <p className="text-xs text-slate-600 dark:text-slate-400">
                {BRAND_CONFIG.attributionLine}
              </p>
            </div>
          </div>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed max-w-4xl">
              Disclaimer: {BRAND_CONFIG.regulatoryDisclaimer} Market investments in securities are
              subject to market risks. Demo/reference prices are simulated and do not guarantee
              future performance.
            </p>
            {onOpenDisclaimer && (
              <button
                type="button"
                onClick={onOpenDisclaimer}
                className="text-xs font-semibold text-amber-700 dark:text-amber-400 hover:underline whitespace-nowrap shrink-0 self-start sm:self-center"
              >
                Read Full Disclaimer
              </button>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
};
