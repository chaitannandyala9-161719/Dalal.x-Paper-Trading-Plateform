import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Camera,
  CheckCircle2,
  Monitor,
  Moon,
  Phone,
  Play,
  Sun,
  ShieldCheck,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useTheme } from '../context/ThemeContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import {
  compressProfilePhoto,
  isValidMobileNumber,
  normalizeMobileInput,
} from '../lib/imageUpload.ts';
import {
  getNotificationPermission,
  getNotificationPrefs,
  requestNotificationPermission,
  sendBrowserNotification,
  subscribeNotificationPrefs,
  updateNotificationPrefs,
} from '../lib/notifications.ts';
import {
  getSoundPreferences,
  playSound,
  SOUND_PREVIEW_ITEMS,
  subscribeSoundPreferences,
  updateSoundPreferences,
  type SoundCategory,
} from '../lib/soundEngine.ts';

interface SettingsViewProps {
  onRequireAuth: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({ onRequireAuth }) => {
  const {
    firebaseUser,
    account,
    experienceMode,
    setExperienceMode,
    sandboxMode,
    setSandboxMode,
    refreshAccount,
  } = useAuth();
  const { theme, setTheme } = useTheme();

  const [displayName, setDisplayName] = useState(account?.profile.displayName || '');
  const [defaultExchange, setDefaultExchange] = useState<'NSE' | 'BSE'>(
    (account?.profile.defaultExchange as 'NSE' | 'BSE') || 'NSE',
  );
  const [bio, setBio] = useState(account?.profile.bio || '');
  const [phoneNumber, setPhoneNumber] = useState(account?.profile.phoneNumber || '');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(
    account?.profile.avatarUrl || firebaseUser?.photoURL || null,
  );
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [soundPrefs, setSoundPrefs] = useState(() => getSoundPreferences());
  const [notifPrefs, setNotifPrefs] = useState(() => getNotificationPrefs());
  const [notifPermission, setNotifPermission] = useState(() => getNotificationPermission());

  useEffect(() => {
    setDisplayName(account?.profile.displayName || '');
    setDefaultExchange((account?.profile.defaultExchange as 'NSE' | 'BSE') || 'NSE');
    setBio(account?.profile.bio || '');
    setPhoneNumber(account?.profile.phoneNumber || '');
    setAvatarUrl(account?.profile.avatarUrl || firebaseUser?.photoURL || null);
  }, [account, firebaseUser]);

  useEffect(() => {
    const unsubSound = subscribeSoundPreferences(setSoundPrefs);
    const unsubNotif = subscribeNotificationPrefs(setNotifPrefs);
    return () => {
      unsubSound();
      unsubNotif();
    };
  }, []);

  const handleThemeChange = async (next: 'light' | 'dark' | 'system') => {
    setTheme(next);
    if (firebaseUser) {
      await authFetch('/api/me/preferences', {
        method: 'PATCH',
        body: JSON.stringify({ theme: next }),
      }).catch(() => undefined);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) {
      onRequireAuth();
      return;
    }
    if (!isValidMobileNumber(phoneNumber)) {
      setError('Please enter a valid mobile number (e.g. 9876543210 or +919876543210).');
      return;
    }
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      const normalizedPhone = normalizeMobileInput(phoneNumber);
      const res = await authFetch('/api/me/preferences', {
        method: 'PATCH',
        body: JSON.stringify({
          displayName: displayName.trim() || undefined,
          defaultExchange,
          bio: bio.trim(),
          avatarUrl,
          phoneNumber: normalizedPhone || null,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Could not save profile.');
      }
      await refreshAccount();
      setMessage('Profile photo, mobile number, and settings saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const dataUrl = await compressProfilePhoto(file);
      setAvatarUrl(dataUrl);
      setMessage('Photo ready — click "Save Profile" to apply it across your account.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not process photo.');
    } finally {
      e.target.value = '';
    }
  };

  const handleEnableNotifications = async () => {
    setError(null);
    setMessage(null);
    const perm = await requestNotificationPermission();
    setNotifPermission(perm);
    if (perm === 'granted') {
      if (firebaseUser) {
        await authFetch('/api/me/preferences', {
          method: 'PATCH',
          body: JSON.stringify({ marketNotificationsEnabled: true }),
        }).catch(() => undefined);
      }
      await sendBrowserNotification(
        'DALALX Notifications Enabled',
        'You will be notified for NSE/BSE market open (09:15 IST) & close (15:30 IST).',
        { tag: 'dalalx-welcome', force: true },
      );
      setMessage('Market notifications enabled on this device.');
    } else if (perm === 'denied') {
      setError(
        'Notifications are blocked by your browser/phone settings. Allow notifications for this site to receive market alerts.',
      );
    } else {
      setError('Notifications are not supported in this browser preview. Open in Chrome on Android.');
    }
  };

  const handleSendTestBrowserNotif = async () => {
    setError(null);
    const ok = await sendBrowserNotification(
      'DALALX Test Alert',
      'Market Open (09:15 IST) & Close (15:30 IST) alerts are active on this device.',
      { tag: 'dalalx-test', force: true },
    );
    if (ok) {
      setMessage('Test notification sent to your device.');
    } else {
      setError('Please enable notification permission first.');
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Settings &amp; Subscription
        </h1>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Customize appearance, Beginner/Professional experience mode, market data sandbox, and
          account details.
        </p>
      </div>

      {message && (
        <div className="p-3 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 text-xs text-emerald-800 dark:text-emerald-300">
          {message}
        </div>
      )}
      {error && (
        <div className="p-3 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Appearance & Experience Mode */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 space-y-5">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Appearance Theme
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Updates every page, table, and chart immediately and saves across sessions.
          </p>
          <div className="mt-3 inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
            {(
              [
                { id: 'light', label: 'Light Mode', icon: Sun },
                { id: 'dark', label: 'Dark Mode', icon: Moon },
                { id: 'system', label: 'System Default', icon: Monitor },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleThemeChange(opt.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                    theme === opt.id
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="pt-5 border-t border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Experience Mode
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Switch between plain-language educational guidance and dense analytical layouts.
          </p>
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setExperienceMode('beginner')}
              className={`text-left p-4 rounded-xl border transition-colors ${
                experienceMode === 'beginner'
                  ? 'border-blue-600 bg-blue-50/60 dark:bg-blue-950/30'
                  : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <p className="text-sm font-semibold text-slate-900 dark:text-white">Beginner Mode</p>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                Simple language, ratio definitions in Research Centre, and plain-English AI
                explanations.
              </p>
            </button>
            <button
              type="button"
              onClick={() => setExperienceMode('professional')}
              className={`text-left p-4 rounded-xl border transition-colors ${
                experienceMode === 'professional'
                  ? 'border-blue-600 bg-blue-50/60 dark:bg-blue-950/30'
                  : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                Professional Mode
              </p>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                Candlestick defaults, multi-ratio comparison tables, and concise institutional AI
                tone.
              </p>
            </button>
          </div>
        </div>

        <div className="pt-5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Demo Reference Market Sandbox
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              When no live NSE/BSE feed is connected, opt in to view clearly labeled historical
              sample snapshots.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSandboxMode(!sandboxMode)}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
              sandboxMode
                ? 'bg-amber-600 text-white'
                : 'border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200'
            }`}
          >
            {sandboxMode ? 'Demo Sandbox Enabled' : 'Enable Demo Sandbox'}
          </button>
        </div>
      </div>

      {/* Sound Effects & Audio Alerts */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
              {soundPrefs.enabled ? (
                <Volume2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <VolumeX className="w-4 h-4 text-slate-400" />
              )}
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Sound Effects &amp; Audio Alerts
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Built-in synthesized terminal chimes for fills, pending triggers, alerts, and the
                NSE/BSE opening &amp; closing bells. (1-second price ticks remain silent.)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              const next = !soundPrefs.enabled;
              updateSoundPreferences({ enabled: next });
              if (next) playSound('uiClick', true);
            }}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
              soundPrefs.enabled
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                : 'border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
            }`}
          >
            {soundPrefs.enabled ? 'Sounds ON' : 'Sounds Muted'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
          <label className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-300 min-w-[220px] flex-1 max-w-sm">
            <span className="font-medium whitespace-nowrap">Volume</span>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(soundPrefs.volume * 100)}
              onChange={(e) =>
                updateSoundPreferences({ volume: Number(e.target.value) / 100 })
              }
              className="w-full accent-blue-600"
            />
            <span className="font-mono tabular-nums w-9 text-right">
              {Math.round(soundPrefs.volume * 100)}%
            </span>
          </label>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { key: 'trades', label: 'Trades & Top-Ups' },
                { key: 'orders', label: 'Orders & Errors' },
                { key: 'alerts', label: 'Price Alerts' },
                { key: 'marketBell', label: 'Market Bell' },
                { key: 'ui', label: 'Clicks & Typing' },
              ] as Array<{ key: SoundCategory; label: string }>
            ).map((cat) => {
              const on = soundPrefs.categories[cat.key];
              return (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() =>
                    updateSoundPreferences({
                      categories: { ...soundPrefs.categories, [cat.key]: !on },
                    })
                  }
                  className={`px-2.5 py-1 rounded-md border text-[11px] font-medium transition-colors ${
                    on
                      ? 'border-blue-500/50 bg-blue-50 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300'
                      : 'border-slate-200 dark:border-slate-800 text-slate-400'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
          {SOUND_PREVIEW_ITEMS.map((item) => (
            <button
              key={item.event}
              type="button"
              onClick={() => playSound(item.event, true)}
              className="group text-left px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-blue-500/60 hover:bg-slate-50 dark:hover:bg-slate-800/40 flex items-center justify-between gap-2 transition-colors"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {item.label}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {item.description}
                </p>
              </div>
              <Play className="w-3.5 h-3.5 shrink-0 text-slate-400 group-hover:text-blue-600 dark:group-hover:text-blue-400" />
            </button>
          ))}
        </div>
      </div>

      {/* Market & Device Notifications (Free Browser/Android PWA) */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-blue-600 dark:text-blue-400">
              <Bell className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Market &amp; Device Notifications
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Free permission-based alerts on your browser or installed Android app for NSE/BSE
                Market Open (09:15 IST), Market Close (15:30 IST), and Price Alerts.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {notifPermission === 'granted' ? (
              <button
                type="button"
                onClick={handleSendTestBrowserNotif}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-xs font-semibold"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Send Test Notification</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleEnableNotifications}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold transition-colors"
              >
                <Bell className="w-3.5 h-3.5" />
                <span>Enable Notifications</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
          <span className="text-slate-500 dark:text-slate-400 mr-1">Alert triggers:</span>
          {(
            [
              { key: 'marketOpen', label: 'Market Open (09:15 IST)' },
              { key: 'marketClose', label: 'Market Close (15:30 IST)' },
              { key: 'priceAlerts', label: 'Price Alerts' },
            ] as const
          ).map((item) => {
            const on = notifPrefs[item.key];
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => updateNotificationPrefs({ [item.key]: !on })}
                className={`px-3 py-1.5 rounded-lg border text-[11px] font-medium transition-colors ${
                  on
                    ? 'border-blue-500/60 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-500'
                }`}
              >
                {item.label}: {on ? 'ON' : 'OFF'}
              </button>
            );
          })}
          <span className="ml-auto text-[11px] font-mono text-slate-400">
            Permission: {notifPermission}
          </span>
        </div>
      </div>

      {/* Account Profile */}
      {firebaseUser && account && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Account &amp; Profile
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 font-mono">{account.user.email}</p>
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="w-4 h-4" />
              <span>Google Account Connected</span>
            </span>
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-4">
            {/* Profile Photo Picker */}
            <div className="flex flex-wrap items-center gap-4 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={displayName || 'Profile photo'}
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 rounded-full object-cover border border-slate-300 dark:border-slate-700 shrink-0"
                />
              ) : (
                <div className="w-16 h-16 rounded-full bg-blue-600/15 dark:bg-blue-500/20 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 flex items-center justify-center text-xl font-bold shrink-0">
                  {(displayName || account.user.email || 'U').slice(0, 1).toUpperCase()}
                </div>
              )}
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-slate-900 dark:text-white">Profile Photo</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  JPG, PNG, or WebP (automatically cropped &amp; compressed for fast mobile loading).
                </p>
                <div className="flex items-center gap-2">
                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => photoInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>{avatarUrl ? 'Change Photo' : 'Upload / Take Photo'}</span>
                  </button>
                  {avatarUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setAvatarUrl(null);
                        setMessage('Photo cleared — click "Save Profile" to confirm.');
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Display Name</label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">
                  Mobile Number (Optional — saved on profile)
                </label>
                <div className="relative">
                  <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="tel"
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full pl-8 pr-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Default Exchange</label>
                <select
                  value={defaultExchange}
                  onChange={(e) => setDefaultExchange(e.target.value as 'NSE' | 'BSE')}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                >
                  <option value="NSE">NSE (National Stock Exchange)</option>
                  <option value="BSE">BSE (Bombay Stock Exchange)</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Research Focus Bio</label>
                <input
                  type="text"
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Long-term Indian equity & financial statement learner"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
            </div>
            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
              >
                {saving ? 'Saving...' : 'Save Profile'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Subscription Tier Overview */}
      {account && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Subscription Plan ({account.subscription.tier})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Paid plan activation is disabled until a licensed payment gateway is configured.
              </p>
            </div>
            <ShieldCheck className="w-5 h-5 text-blue-700 dark:text-blue-400" />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {account.tierConfigs.map((cfg) => {
              const isCurrent = cfg.tier === account.subscription.tier;
              return (
                <div
                  key={cfg.tier}
                  className={`p-4 rounded-xl border ${
                    isCurrent
                      ? 'border-blue-600 bg-blue-50/40 dark:bg-blue-950/20'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold">{cfg.tier}</span>
                    <span className="font-mono text-xs font-semibold">
                      ₹{cfg.monthlyPriceInr}/mo
                    </span>
                  </div>
                  <p className="mt-1 text-xs font-semibold text-slate-900 dark:text-white">
                    {cfg.displayName}
                  </p>
                  <ul className="mt-3 space-y-1 text-[11px] text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                    <li>Watchlists: {cfg.maxWatchlists}</li>
                    <li>Items/list: {cfg.maxWatchlistItems}</li>
                    <li>Portfolios: {cfg.maxPortfolios}</li>
                    <li>Alerts: {cfg.maxAlerts}</li>
                    <li>AI Queries/day: {cfg.aiQueriesPerDay}</li>
                  </ul>
                  <p className="mt-3 text-[11px] font-medium text-slate-500">
                    {isCurrent
                      ? 'Current Active Plan'
                      : cfg.isEnabled
                        ? 'Available'
                        : 'Payment Gateway Required'}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
