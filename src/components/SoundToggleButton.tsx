import React, { useEffect, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import {
  getSoundPreferences,
  subscribeSoundPreferences,
  toggleSoundEnabled,
} from '../lib/soundEngine.ts';

export const SoundToggleButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const [enabled, setEnabled] = useState(() => getSoundPreferences().enabled);

  useEffect(() => {
    return subscribeSoundPreferences((prefs) => setEnabled(prefs.enabled));
  }, []);

  return (
    <button
      type="button"
      data-sound-mute-toggle="true"
      onClick={() => toggleSoundEnabled()}
      title={enabled ? 'Mute platform sounds' : 'Enable platform sounds'}
      aria-label={enabled ? 'Mute platform sounds' : 'Enable platform sounds'}
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg border transition-colors shrink-0 ${
        compact ? 'p-2' : 'px-2.5 py-1.5 text-xs font-medium'
      } ${
        enabled
          ? 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
          : 'border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300'
      }`}
    >
      {enabled ? (
        <Volume2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
      ) : (
        <VolumeX className="w-3.5 h-3.5" />
      )}
      {!compact && <span className="hidden xl:inline">{enabled ? 'Sound' : 'Muted'}</span>}
    </button>
  );
};
