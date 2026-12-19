import { useEffect, useState } from 'react';
import { ThemeProvider } from './context/ThemeContext.tsx';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { attachGlobalInteractionSounds } from './lib/soundEngine.ts';
import { LandingPage } from './components/LandingPage.tsx';
import { AuthModal } from './components/AuthModal.tsx';
import { WorkspaceShell } from './components/WorkspaceShell.tsx';
import { OpeningSplashScreen } from './components/OpeningSplashScreen.tsx';
import { OfflineIndicator } from './components/OfflineIndicator.tsx';
import { DisclaimerModal, DISCLAIMER_STORAGE_KEY } from './components/DisclaimerModal.tsx';
import { useSplashRevealKey } from './hooks/useSplashRevealKey.ts';
import { DashboardView } from './views/DashboardView.tsx';
import { MarketExplorerView } from './views/MarketExplorerView.tsx';
import { IndicesView } from './views/IndicesView.tsx';
import { WatchlistsView } from './views/WatchlistsView.tsx';
import { PortfolioView } from './views/PortfolioView.tsx';
import { JournalView } from './views/JournalView.tsx';
import { ResearchView } from './views/ResearchView.tsx';
import { NewsEventsView } from './views/NewsEventsView.tsx';
import { AlertsView } from './views/AlertsView.tsx';
import { AssistantView } from './views/AssistantView.tsx';
import { SettingsView } from './views/SettingsView.tsx';
import { AdminView } from './views/AdminView.tsx';
import { AboutView } from './views/AboutView.tsx';
import { PaperTradingView } from './views/PaperTradingView.tsx';
import { TradingHistoryView } from './views/TradingHistoryView.tsx';
import { TradingAcademyView } from './views/TradingAcademyView.tsx';
import { LeaderboardView } from './views/LeaderboardView.tsx';
import { ChallengesView } from './views/ChallengesView.tsx';
import { RiskCalculatorView } from './views/RiskCalculatorView.tsx';
import { StockCompareView } from './views/StockCompareView.tsx';
import { FlashcardsView } from './views/FlashcardsView.tsx';
import { DisciplineReportView } from './views/DisciplineReportView.tsx';
import type { AppSection } from './types/domain.ts';

function AppRoot() {
  const { firebaseUser, loading } = useAuth();
  const splashRevealKey = useSplashRevealKey();
  const [inWorkspace, setInWorkspace] = useState(false);
  const [section, setSection] = useState<AppSection>('dashboard');
  const [selectedStock, setSelectedStock] = useState<string | null>(null);
  const [paperTradeSymbol, setPaperTradeSymbol] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [disclaimerAccepted, setDisclaimerAccepted] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(DISCLAIMER_STORAGE_KEY) === 'accepted';
    } catch {
      return false;
    }
  });
  const [disclaimerOpen, setDisclaimerOpen] = useState(false);

  useEffect(() => {
    return attachGlobalInteractionSounds();
  }, []);

  const handleAcceptDisclaimer = () => {
    try {
      window.localStorage.setItem(DISCLAIMER_STORAGE_KEY, 'accepted');
    } catch {
      // Ignore storage errors
    }
    setDisclaimerAccepted(true);
    setDisclaimerOpen(false);
  };

  const openAuth = (mode: 'login' | 'register' = 'login') => {
    setAuthMode(mode);
    setAuthModalOpen(true);
  };

  const handleSelectStock = (symbol: string) => {
    setSelectedStock(symbol);
    setSection('explorer');
    setInWorkspace(true);
  };

  const handlePaperTrade = (symbol: string) => {
    setPaperTradeSymbol(symbol);
    setSection('paper-trading');
    setInWorkspace(true);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white dark:bg-[#0B0F17] text-slate-600 dark:text-slate-300 text-sm">
        Loading workspace...
      </div>
    );
  }

  const showWorkspace = Boolean(firebaseUser) || inWorkspace;

  return (
    <>
      {!showWorkspace ? (
        <LandingPage
          onOpenAuth={(mode) => openAuth(mode)}
          onExploreGuest={() => {
            setSection('dashboard');
            setInWorkspace(true);
          }}
          onOpenDisclaimer={() => setDisclaimerOpen(true)}
        />
      ) : (
        <WorkspaceShell
          activeSection={section}
          onNavigate={(next) => {
            setSection(next);
            if (next !== 'explorer') setSelectedStock(null);
          }}
          onSelectStock={handleSelectStock}
          onBackToLanding={() => setInWorkspace(false)}
          onOpenAuth={(mode) => openAuth(mode)}
          onOpenDisclaimer={() => setDisclaimerOpen(true)}
        >
          {section === 'dashboard' && (
            <DashboardView
              onNavigate={(next) => setSection(next)}
              onSelectStock={handleSelectStock}
              onRequireAuth={() => openAuth('login')}
            />
          )}
          {section === 'explorer' && (
            <MarketExplorerView
              selectedSymbol={selectedStock}
              onSelectSymbol={setSelectedStock}
              onPaperTrade={handlePaperTrade}
              onRequireAuth={() => openAuth('login')}
            />
          )}
          {section === 'indices' && <IndicesView onSelectStock={handleSelectStock} />}
          {section === 'paper-trading' && (
            <PaperTradingView
              initialSymbol={paperTradeSymbol}
              onNavigate={(next) => setSection(next)}
              onSelectStock={handleSelectStock}
              onRequireAuth={() => openAuth('login')}
            />
          )}
          {section === 'watchlists' && (
            <WatchlistsView
              onSelectStock={handleSelectStock}
              onPaperTrade={handlePaperTrade}
              onRequireAuth={() => openAuth('login')}
            />
          )}
          {section === 'portfolio' && (
            <PortfolioView
              onSelectStock={handleSelectStock}
              onPaperTrade={handlePaperTrade}
              onNavigate={(next) => setSection(next)}
              onRequireAuth={() => openAuth('login')}
            />
          )}
          {section === 'trading-history' && (
            <TradingHistoryView
              onNavigate={(next) => setSection(next)}
              onSelectStock={handleSelectStock}
              onRequireAuth={() => openAuth('login')}
            />
          )}
          {section === 'academy' && (
            <TradingAcademyView
              onNavigate={(next) => setSection(next)}
              onRequireAuth={() => openAuth('login')}
            />
          )}
          {section === 'leaderboard' && (
            <LeaderboardView
              onNavigate={(next) => setSection(next)}
              onRequireAuth={() => openAuth('login')}
            />
          )}
          {section === 'challenges' && (
            <ChallengesView
              onNavigate={(next) => setSection(next)}
              onRequireAuth={() => openAuth('login')}
            />
          )}
          {section === 'journal' && <JournalView onRequireAuth={() => openAuth('login')} />}
          {section === 'discipline-report' && (
            <DisciplineReportView
              onNavigate={(next) => setSection(next)}
              onRequireAuth={() => openAuth('login')}
            />
          )}
          {section === 'risk-calculator' && (
            <RiskCalculatorView
              onPaperTrade={handlePaperTrade}
              onNavigate={(next) => setSection(next)}
            />
          )}
          {section === 'compare' && (
            <StockCompareView
              onSelectStock={handleSelectStock}
              onPaperTrade={handlePaperTrade}
            />
          )}
          {section === 'flashcards' && <FlashcardsView />}
          {section === 'research' && <ResearchView onRequireAuth={() => openAuth('login')} />}
          {section === 'news' && (
            <NewsEventsView
              onSelectStock={handleSelectStock}
              onRequireAuth={() => openAuth('login')}
            />
          )}
          {section === 'alerts' && <AlertsView onRequireAuth={() => openAuth('login')} />}
          {section === 'assistant' && <AssistantView onRequireAuth={() => openAuth('login')} />}
          {section === 'settings' && <SettingsView onRequireAuth={() => openAuth('login')} />}
          {section === 'admin' && <AdminView />}
          {section === 'about' && <AboutView />}
        </WorkspaceShell>
      )}

      <AuthModal
        isOpen={authModalOpen}
        initialMode={authMode}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={() => setInWorkspace(true)}
      />

      <DisclaimerModal
        isOpen={disclaimerOpen || (!disclaimerAccepted && splashRevealKey > 0)}
        requireAccept={!disclaimerAccepted}
        onAccept={handleAcceptDisclaimer}
        onClose={() => setDisclaimerOpen(false)}
      />

      <OfflineIndicator />
    </>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <OpeningSplashScreen />
        <AppRoot />
      </AuthProvider>
    </ThemeProvider>
  );
}
