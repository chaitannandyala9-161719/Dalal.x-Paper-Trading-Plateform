import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, authFetch, logOut } from '../lib/firebase.ts';
import type { ExperienceMode, UserAccountData } from '../types/domain.ts';
import { useTheme } from './ThemeContext.tsx';

interface AuthContextValue {
  firebaseUser: User | null;
  account: UserAccountData | null;
  loading: boolean;
  authError: string | null;
  experienceMode: ExperienceMode;
  sandboxMode: boolean;
  setExperienceMode: (mode: ExperienceMode) => Promise<void>;
  setSandboxMode: (enabled: boolean) => Promise<void>;
  refreshAccount: () => Promise<void>;
  signOutUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const SANDBOX_STORAGE_KEY = 'dalalx_sandbox_mode';
const EXP_STORAGE_KEY = 'dalalx_experience_mode';

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [account, setAccount] = useState<UserAccountData | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const { setTheme } = useTheme();

  const [experienceMode, setExperienceModeState] = useState<ExperienceMode>(() => {
    try {
      const saved = localStorage.getItem(EXP_STORAGE_KEY);
      if (saved === 'professional' || saved === 'beginner') return saved;
    } catch {
      // ignore
    }
    return 'beginner';
  });

  // Always open the platform in DEMO mode by default so practice data is immediately available
  const [sandboxMode, setSandboxModeState] = useState<boolean>(true);

  const fetchAccount = useCallback(async () => {
    try {
      setAuthError(null);
      const [res, cfgRes] = await Promise.all([
        authFetch('/api/me'),
        fetch('/api/platform/config').catch(() => null),
      ]);
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Failed to load account profile.');
      }
      const data: UserAccountData = await res.json();
      let resolvedAccount: UserAccountData = data;
      try {
        const pendingRaw = window.sessionStorage.getItem('dalalx_pending_signup_profile');
        if (pendingRaw) {
          window.sessionStorage.removeItem('dalalx_pending_signup_profile');
          const pending = JSON.parse(pendingRaw) as Record<string, unknown>;
          const patchRes = await authFetch('/api/me/preferences', {
            method: 'PATCH',
            body: JSON.stringify(pending),
          });
          if (patchRes.ok) {
            const updated = await patchRes.json().catch(() => null);
            if (updated?.profile) {
              resolvedAccount = { ...resolvedAccount, profile: updated.profile };
            }
          }
        }
      } catch {
        // Ignore session storage / pending sync failures
      }

      const platformCfg = cfgRes && cfgRes.ok ? await cfgRes.json().catch(() => null) : null;

      setAccount(resolvedAccount);
      if (resolvedAccount.preferences?.experienceMode) {
        setExperienceModeState(resolvedAccount.preferences.experienceMode);
      }
      // Keep DEMO mode active by default whenever no live market API key is connected
      if (platformCfg?.providerApiKeyConfigured && !platformCfg?.defaultSimulatedMarketData) {
        setSandboxModeState(resolvedAccount.preferences?.marketDataMode === 'sandbox');
      } else {
        setSandboxModeState(true);
      }
      if (
        resolvedAccount.preferences?.theme === 'light' ||
        resolvedAccount.preferences?.theme === 'dark' ||
        resolvedAccount.preferences?.theme === 'system'
      ) {
        setTheme(resolvedAccount.preferences.theme);
      }
    } catch (err) {
      console.error('Account sync error:', err);
      setAuthError(err instanceof Error ? err.message : 'Account sync failed.');
    }
  }, [setTheme]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        await fetchAccount();
      } else {
        setAccount(null);
      }
      setLoading(false);
    });
    return () => unsubscribe();
  }, [fetchAccount]);

  const setExperienceMode = async (mode: ExperienceMode) => {
    setExperienceModeState(mode);
    try {
      localStorage.setItem(EXP_STORAGE_KEY, mode);
    } catch {
      // ignore
    }
    if (firebaseUser) {
      await authFetch('/api/me/preferences', {
        method: 'PATCH',
        body: JSON.stringify({ experienceMode: mode }),
      }).catch(() => undefined);
    }
  };

  const setSandboxMode = async (enabled: boolean) => {
    setSandboxModeState(enabled);
    try {
      localStorage.setItem(SANDBOX_STORAGE_KEY, enabled ? 'true' : 'false');
    } catch {
      // ignore
    }
    if (firebaseUser) {
      await authFetch('/api/me/preferences', {
        method: 'PATCH',
        body: JSON.stringify({ marketDataMode: enabled ? 'sandbox' : 'provider' }),
      }).catch(() => undefined);
    }
  };

  const signOutUser = async () => {
    await logOut();
    setAccount(null);
  };

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        account,
        loading,
        authError,
        experienceMode,
        sandboxMode,
        setExperienceMode,
        setSandboxMode,
        refreshAccount: fetchAccount,
        signOutUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
