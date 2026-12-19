import React, { useEffect, useRef, useState } from 'react';
import {
  Award,
  Bell,
  BookOpen,
  Briefcase,
  Calculator,
  CandlestickChart,
  Compass,
  Eye,
  FileSearch,
  GraduationCap,
  History,
  Info,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Newspaper,
  Scale,
  Search,
  Settings,
  Shield,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
  X,
} from 'lucide-react';
import { BRAND_CONFIG } from '../config/brand.ts';
import { BrandLogo } from './BrandLogo.tsx';
import { ThemeSwitcher } from './ThemeSwitcher.tsx';
import { MarketTimelineClock } from './MarketTimelineClock.tsx';
import { CompanyLogo } from './CompanyLogo.tsx';
import { SoundToggleButton } from './SoundToggleButton.tsx';
import { PWAInstallButton } from './PWAInstallButton.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useSplashRevealKey } from '../hooks/useSplashRevealKey.ts';
import type { AppSection, IndianStockRecord } from '../types/domain.ts';

interface WorkspaceShellProps {
  activeSection: AppSection;
  onNavigate: (section: AppSection) => void;
  onSelectStock: (symbol: string) => void;
  onBackToLanding: () => void;
  onOpenAuth: (mode: 'login' | 'register') => void;
  onOpenDisclaimer?: () => void;
  children: React.ReactNode;
}

export const WorkspaceShell: React.FC<WorkspaceShellProps> = ({
  activeSection,
  onNavigate,
  onSelectStock,
  onBackToLanding,
  onOpenAuth,
  onOpenDisclaimer,
  children,
}) => {
  const { firebaseUser, account, experienceMode, setExperienceMode, sandboxMode, signOutUser } =
    useAuth();
  const splashRevealKey = useSplashRevealKey();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [maintenanceNotice, setMaintenanceNotice] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/platform/config')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.maintenanceNotice) setMaintenanceNotice(d.maintenanceNotice);
      })
      .catch(() => undefined);
  }, []);

  // Global Quick Symbol Search
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<IndianStockRecord[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const searchRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(() => {
      fetch(`/api/market/stocks?query=${encodeURIComponent(q)}&sandbox=${sandboxMode}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d?.stocks) setSearchResults(d.stocks.slice(0, 10));
        })
        .catch(() => undefined);
    }, 120);
    return () => clearTimeout(timer);
  }, [searchQuery, sandboxMode]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    const handleShortcut = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        setSearchOpen(true);
      } else if (!isTyping && e.key === '/') {
        e.preventDefault();
        searchInputRef.current?.focus();
        setSearchOpen(true);
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
        searchInputRef.current?.blur();
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleShortcut);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleShortcut);
    };
  }, []);

  const userRole = account?.role.role;
  const hasConsoleAccess =
    userRole === 'developer' || userRole === 'admin' || userRole === 'super_admin';
  const consoleMenuLabel = userRole === 'developer' ? 'Developer Console' : 'Admin Console';

  const navGroups: Array<{
    label: string;
    items: Array<{
      id: AppSection;
      label: string;
      icon: React.ComponentType<{ className?: string }>;
    }>;
  }> = [
    {
      label: 'Markets',
      items: [
        { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
        { id: 'explorer', label: 'Market Explorer', icon: Compass },
        { id: 'indices', label: 'Market Indices', icon: TrendingUp },
        { id: 'compare', label: 'Compare Stocks', icon: Scale },
        { id: 'news', label: 'News & Events', icon: Newspaper },
      ],
    },
    {
      label: 'Paper Trading & Portfolio',
      items: [
        { id: 'paper-trading', label: 'Paper Trading', icon: CandlestickChart },
        { id: 'risk-calculator', label: 'Risk Calculator', icon: Calculator },
        { id: 'portfolio', label: 'My Portfolio', icon: Briefcase },
        { id: 'trading-history', label: 'Trading History', icon: History },
        { id: 'watchlists', label: 'Watchlists', icon: Eye },
      ],
    },
    {
      label: 'Learning & Competitions',
      items: [
        { id: 'academy', label: 'Trading Academy', icon: GraduationCap },
        { id: 'flashcards', label: 'Pattern Flashcards', icon: Sparkles },
        { id: 'leaderboard', label: 'Leaderboard', icon: Trophy },
        { id: 'challenges', label: 'Challenges', icon: Award },
      ],
    },
    {
      label: 'Research & Discipline',
      items: [
        { id: 'research', label: 'Research Centre', icon: FileSearch },
        { id: 'journal', label: 'Trading Journal', icon: BookOpen },
        { id: 'discipline-report', label: 'Discipline Report', icon: Target },
        { id: 'alerts', label: 'Alerts & Inbox', icon: Bell },
      ],
    },
    {
      label: 'Intelligence & System',
      items: [
        { id: 'assistant', label: 'AI Assistant', icon: MessageSquare },
        { id: 'settings', label: 'Settings & Theme', icon: Settings },
        ...(hasConsoleAccess
          ? [{ id: 'admin' as AppSection, label: consoleMenuLabel, icon: Shield }]
          : []),
        { id: 'about', label: 'About', icon: Info },
      ],
    },
  ];

  const handleSelect = (id: AppSection) => {
    onNavigate(id);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#070A11] text-slate-900 dark:text-slate-100 flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#0B0F17]">
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800/90">
          <button type="button" onClick={onBackToLanding} className="text-left">
            <BrandLogo variant="horizontal" size="sm" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Workspace Navigation">
          {navGroups.map((group) => (
            <div key={group.label}>
              <p className="px-3 mb-1.5 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                {group.label}
              </p>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = activeSection === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelect(item.id)}
                      className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-blue-600/10 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 font-semibold'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800/90 space-y-3">
          {firebaseUser ? (
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                {account?.profile.avatarUrl || firebaseUser.photoURL ? (
                  <img
                    src={account?.profile.avatarUrl || firebaseUser.photoURL || ''}
                    alt={account?.profile.displayName || 'Profile'}
                    referrerPolicy="no-referrer"
                    className="w-8 h-8 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-full bg-blue-600/15 dark:bg-blue-500/20 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 flex items-center justify-center text-xs font-bold shrink-0">
                    {(account?.profile.displayName || firebaseUser.email || 'U')
                      .slice(0, 1)
                      .toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-xs font-semibold truncate text-slate-900 dark:text-white">
                    {account?.profile.displayName || firebaseUser.email}
                  </p>
                  <p className="text-[11px] font-mono text-slate-400 truncate">
                    {account?.subscription.tier || 'FREE'} · {account?.role.role || 'user'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={signOutUser}
                aria-label="Sign out"
                title="Sign out"
                className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="w-full py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
            >
              Sign In / Register
            </button>
          )}
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 lg:pl-64 flex flex-col min-h-screen">
        {/* Top Command Header */}
        <header className="sticky top-0 z-20 h-16 px-2.5 sm:px-6 border-b border-slate-200 dark:border-slate-800/90 bg-white/95 dark:bg-[#0B0F17]/95 backdrop-blur-sm flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-1.5 sm:p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>

            <span className="hidden sm:inline-flex lg:hidden shrink-0">
              <BrandLogo variant="icon" size="sm" />
            </span>

            {/* Global Stock Search */}
            <div ref={searchRef} className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchOpen(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && searchResults.length > 0) {
                    const top = searchResults[0]!;
                    onSelectStock(top.symbol);
                    setSearchQuery('');
                    setSearchOpen(false);
                    searchInputRef.current?.blur();
                  }
                }}
                placeholder="Search NSE/BSE stock, name or BSE code... (Ctrl+K)"
                aria-label="Search NSE or BSE stocks"
                className="w-full pl-9 pr-14 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#111827] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSearchResults([]);
                    searchInputRef.current?.focus();
                  }}
                  aria-label="Clear stock search"
                  className="absolute right-2.5 top-2 p-0.5 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              ) : (
                <span className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[9px] font-mono text-slate-400 absolute right-2.5 top-2 pointer-events-none">
                  /
                </span>
              )}
              {searchOpen && searchQuery.trim() && (
                <div className="absolute left-0 right-0 mt-1.5 max-h-80 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] shadow-xl z-40">
                  {searchResults.length === 0 ? (
                    <p className="p-3 text-xs text-slate-500">
                      No matching stocks found in the 17 loaded NSE/BSE symbols.
                    </p>
                  ) : (
                    searchResults.map((st) => {
                      const pos = (st.changePercent ?? 0) >= 0;
                      return (
                        <button
                          key={st.symbol}
                          type="button"
                          onClick={() => {
                            onSelectStock(st.symbol);
                            setSearchQuery('');
                            setSearchOpen(false);
                          }}
                          className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 flex items-center justify-between gap-2 text-xs border-b last:border-b-0 border-slate-100 dark:border-slate-800"
                        >
                          <div className="min-w-0 flex items-center gap-2.5">
                            <CompanyLogo symbol={st.symbol} companyName={st.companyName} size="sm" />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono font-bold text-slate-900 dark:text-white">
                                  {st.symbol}
                                </span>
                                <span className="text-[10px] font-mono text-slate-400">
                                  {st.exchanges[0]}
                                </span>
                                <span className="text-[10px] text-slate-400 truncate hidden sm:inline">
                                  · {st.sector}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                {st.companyName}
                              </p>
                            </div>
                          </div>
                          <div className="text-right font-mono tabular-nums shrink-0">
                            <p className="text-[11px] font-semibold text-slate-900 dark:text-white">
                              {st.lastPrice !== null
                                ? `₹${st.lastPrice.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                                : st.sector}
                            </p>
                            {st.changePercent !== null && (
                              <p
                                className={`text-[10px] font-medium ${
                                  pos
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-red-600 dark:text-red-400'
                                }`}
                              >
                                {pos ? '+' : ''}
                                {st.changePercent.toFixed(2)}%
                              </p>
                            )}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Beginner / Pro Mode Switcher */}
            <div className="hidden md:inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/80 text-xs">
              <button
                type="button"
                onClick={() => setExperienceMode('beginner')}
                className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap transition-colors ${
                  experienceMode === 'beginner'
                    ? 'bg-white dark:bg-[#0B0F17] text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Beginner
              </button>
              <button
                type="button"
                onClick={() => setExperienceMode('professional')}
                className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap transition-colors ${
                  experienceMode === 'professional'
                    ? 'bg-white dark:bg-[#0B0F17] text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Pro
              </button>
            </div>

            {/* Always-Accessible Light / Dark / System Theme Switcher */}
            <div className="hidden sm:block">
              <ThemeSwitcher />
            </div>
            <div className="sm:hidden">
              <ThemeSwitcher compact />
            </div>

            <div className="hidden sm:block">
              <SoundToggleButton />
            </div>
            <div className="sm:hidden">
              <SoundToggleButton compact />
            </div>

            <div className="hidden sm:block">
              <PWAInstallButton />
            </div>
            <div className="sm:hidden">
              <PWAInstallButton compact />
            </div>

            {!firebaseUser && (
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="px-2.5 py-1.5 sm:px-3 sm:py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-[11px] sm:text-xs font-semibold whitespace-nowrap shrink-0"
              >
                Sign In
              </button>
            )}

            <MarketTimelineClock />
          </div>
        </header>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-slate-950/60"
              onClick={() => setMobileMenuOpen(false)}
            />
            <div className="relative w-72 max-w-[85vw] bg-white dark:bg-[#0B0F17] h-full flex flex-col border-r border-slate-200 dark:border-slate-800">
              <div className="h-16 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
                <BrandLogo variant="horizontal" size="sm" />
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close menu"
                  className="p-2 rounded-lg"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav className="flex-1 overflow-y-auto p-3 space-y-4">
                {navGroups.map((group) => (
                  <div key={group.label}>
                    <p className="px-3 mb-1 text-[11px] font-semibold text-slate-400">
                      {group.label}
                    </p>
                    <div className="space-y-0.5">
                      {group.items.map((item) => {
                        const Icon = item.icon;
                        const active = activeSection === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => handleSelect(item.id)}
                            className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium ${
                              active
                                ? 'bg-blue-600/10 text-blue-700 dark:text-blue-300 font-semibold'
                                : 'text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            <Icon className="w-4 h-4 shrink-0" />
                            <span>{item.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </nav>
              <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <ThemeSwitcher />
                {firebaseUser ? (
                  <button
                    type="button"
                    onClick={signOutUser}
                    className="w-full py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                  >
                    Sign Out
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onOpenAuth('login');
                    }}
                    className="w-full py-2.5 rounded-lg bg-blue-700 text-white text-xs font-semibold"
                  >
                    Sign In
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {maintenanceNotice && (
            <div className="mb-5 rounded-xl border border-amber-200 dark:border-amber-900/70 bg-amber-50/80 dark:bg-amber-950/30 px-4 py-2.5 text-xs text-amber-900 dark:text-amber-200">
              <span className="font-semibold">Platform Notice:</span> {maintenanceNotice}
            </div>
          )}
          <div key={`${activeSection}-${splashRevealKey}`} className="dalalx-page-enter">
            {children}
          </div>
        </main>

        <footer className="border-t border-slate-200 dark:border-slate-800 px-4 sm:px-6 lg:px-8 py-4 text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center justify-between gap-2">
          <span>{BRAND_CONFIG.attributionLine}</span>
          <div className="flex flex-wrap items-center gap-3">
            <span>Demo data · Not a broker or SEBI investment adviser</span>
            {onOpenDisclaimer && (
              <button
                type="button"
                onClick={onOpenDisclaimer}
                className="font-semibold text-amber-700 dark:text-amber-400 hover:underline whitespace-nowrap"
              >
                Disclaimer
              </button>
            )}
          </div>
        </footer>
      </div>
    </div>
  );
};
