import React from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';
import { useTheme } from '../context/ThemeContext.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import type { ThemePreference } from '../types/domain.ts';

interface ThemeSwitcherProps {
  compact?: boolean;
}

export const ThemeSwitcher: React.FC<ThemeSwitcherProps> = ({ compact = false }) => {
  const { theme, setTheme } = useTheme();
  const { firebaseUser } = useAuth();

  const handleSelect = async (next: ThemePreference) => {
    setTheme(next);
    if (firebaseUser) {
      await authFetch('/api/me/preferences', {
        method: 'PATCH',
        body: JSON.stringify({ theme: next }),
      }).catch(() => undefined);
    }
  };

  const options: Array<{
    id: ThemePreference;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'light', label: 'Light', icon: Sun },
    { id: 'dark', label: 'Dark', icon: Moon },
    { id: 'system', label: 'System', icon: Monitor },
  ];

  return (
    <div
      role="group"
      aria-label="Theme appearance"
      className="inline-flex items-center gap-0.5 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/80"
    >
      {options.map((opt) => {
        const Icon = opt.icon;
        const active = theme === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => handleSelect(opt.id)}
            title={`Switch to ${opt.label} theme`}
            aria-pressed={active}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              active
                ? 'bg-white dark:bg-[#0B0F17] text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            {!compact && <span>{opt.label}</span>}
          </button>
        );
      })}
    </div>
  );
};
