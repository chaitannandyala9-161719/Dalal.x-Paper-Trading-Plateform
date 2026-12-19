export interface BrowserNotificationPrefs {
  enabled: boolean;
  marketOpen: boolean;
  marketClose: boolean;
  priceAlerts: boolean;
}

const PREFS_KEY = 'dalalx_browser_notif_prefs_v1';
const LAST_SENT_PREFIX = 'dalalx_notif_sent_';

const DEFAULT_PREFS: BrowserNotificationPrefs = {
  enabled: false,
  marketOpen: true,
  marketClose: true,
  priceAlerts: true,
};

const listeners = new Set<(prefs: BrowserNotificationPrefs) => void>();

export function isNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getNotificationPermission(): NotificationPermission | 'unsupported' {
  if (!isNotificationSupported()) return 'unsupported';
  return Notification.permission;
}

export function getNotificationPrefs(): BrowserNotificationPrefs {
  if (typeof window === 'undefined') return DEFAULT_PREFS;
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<BrowserNotificationPrefs>;
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : DEFAULT_PREFS.enabled,
      marketOpen:
        typeof parsed.marketOpen === 'boolean' ? parsed.marketOpen : DEFAULT_PREFS.marketOpen,
      marketClose:
        typeof parsed.marketClose === 'boolean' ? parsed.marketClose : DEFAULT_PREFS.marketClose,
      priceAlerts:
        typeof parsed.priceAlerts === 'boolean' ? parsed.priceAlerts : DEFAULT_PREFS.priceAlerts,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function updateNotificationPrefs(patch: Partial<BrowserNotificationPrefs>) {
  const next = { ...getNotificationPrefs(), ...patch };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(PREFS_KEY, JSON.stringify(next));
    } catch {
      // ignore quota errors
    }
  }
  listeners.forEach((fn) => fn(next));
  return next;
}

export function subscribeNotificationPrefs(fn: (prefs: BrowserNotificationPrefs) => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export async function requestNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (!isNotificationSupported()) return 'unsupported';
  try {
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      updateNotificationPrefs({ enabled: true });
    } else if (perm === 'denied') {
      updateNotificationPrefs({ enabled: false });
    }
    return perm;
  } catch {
    return Notification.permission;
  }
}

export async function sendBrowserNotification(
  title: string,
  body: string,
  options?: { tag?: string; dedupeDailyKey?: string; force?: boolean },
): Promise<boolean> {
  if (!isNotificationSupported()) return false;
  if (Notification.permission !== 'granted') return false;
  if (!options?.force && !getNotificationPrefs().enabled) return false;

  if (options?.dedupeDailyKey) {
    try {
      const storageKey = `${LAST_SENT_PREFIX}${options.dedupeDailyKey}`;
      if (window.localStorage.getItem(storageKey) === '1') return false;
      window.localStorage.setItem(storageKey, '1');
    } catch {
      // ignore storage errors
    }
  }

  const notifOptions: NotificationOptions = {
    body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: options?.tag || 'dalalx-market',
  };

  try {
    // Prefer Service Worker notification so Android Chrome / installed PWAs show it reliably
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && 'showNotification' in reg) {
        await reg.showNotification(title, notifOptions);
        return true;
      }
    }
    new Notification(title, notifOptions);
    return true;
  } catch {
    return false;
  }
}
