export type SoundEvent =
  | 'buyFill'
  | 'sellFill'
  | 'orderPlaced'
  | 'pendingFilled'
  | 'orderCancelled'
  | 'orderRejected'
  | 'alertBell'
  | 'marketOpenBell'
  | 'marketCloseBell'
  | 'fundsAdded'
  | 'profitGain'
  | 'lossExit'
  | 'uiClick'
  | 'touchClick'
  | 'keyType';

export type SoundCategory = 'trades' | 'orders' | 'alerts' | 'marketBell' | 'ui';

export interface SoundPreferences {
  enabled: boolean;
  volume: number; // 0..1
  categories: Record<SoundCategory, boolean>;
}

const STORAGE_KEY = 'dalalx_sound_prefs';

const DEFAULT_PREFS: SoundPreferences = {
  enabled: true,
  volume: 0.75,
  categories: {
    trades: true,
    orders: true,
    alerts: true,
    marketBell: true,
    ui: true,
  },
};

const EVENT_CATEGORY: Record<SoundEvent, SoundCategory> = {
  buyFill: 'trades',
  sellFill: 'trades',
  profitGain: 'trades',
  lossExit: 'trades',
  fundsAdded: 'trades',
  orderPlaced: 'orders',
  pendingFilled: 'orders',
  orderCancelled: 'orders',
  orderRejected: 'orders',
  alertBell: 'alerts',
  marketOpenBell: 'marketBell',
  marketCloseBell: 'marketBell',
  uiClick: 'ui',
  touchClick: 'ui',
  keyType: 'ui',
};

let audioCtx: AudioContext | null = null;
let masterBus: AudioNode | null = null;
const listeners = new Set<(prefs: SoundPreferences) => void>();

function loadPrefs(): SoundPreferences {
  if (typeof window === 'undefined') return DEFAULT_PREFS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<SoundPreferences>;
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : DEFAULT_PREFS.enabled,
      volume:
        typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
          ? Math.max(0, Math.min(1, parsed.volume))
          : DEFAULT_PREFS.volume,
      categories: {
        ...DEFAULT_PREFS.categories,
        ...(parsed.categories || {}),
      },
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

let cachedPrefs: SoundPreferences = loadPrefs();

function savePrefs(next: SoundPreferences) {
  cachedPrefs = next;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }
  listeners.forEach((fn) => fn(next));
}

export function getSoundPreferences(): SoundPreferences {
  return cachedPrefs;
}

export function updateSoundPreferences(patch: Partial<SoundPreferences>) {
  savePrefs({
    ...cachedPrefs,
    ...patch,
    categories: {
      ...cachedPrefs.categories,
      ...(patch.categories || {}),
    },
  });
}

export function toggleSoundEnabled(): boolean {
  const next = !cachedPrefs.enabled;
  updateSoundPreferences({ enabled: next });
  if (next) {
    playSound('uiClick', true);
  }
  return next;
}

export function subscribeSoundPreferences(listener: (prefs: SoundPreferences) => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getContextAndBus(): { ctx: AudioContext; bus: AudioNode } | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
    const compressor = audioCtx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-16, audioCtx.currentTime);
    compressor.knee.setValueAtTime(12, audioCtx.currentTime);
    compressor.ratio.setValueAtTime(4, audioCtx.currentTime);
    compressor.attack.setValueAtTime(0.002, audioCtx.currentTime);
    compressor.release.setValueAtTime(0.12, audioCtx.currentTime);

    const makeupGain = audioCtx.createGain();
    makeupGain.gain.setValueAtTime(1.25, audioCtx.currentTime);

    compressor.connect(makeupGain);
    makeupGain.connect(audioCtx.destination);
    masterBus = compressor;
  }
  return masterBus ? { ctx: audioCtx, bus: masterBus } : null;
}

function warmUpAudio() {
  const pair = getContextAndBus();
  if (!pair) return;
  const { ctx } = pair;
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => undefined);
  }
}

function playTone(
  ctx: AudioContext,
  bus: AudioNode,
  freq: number,
  startOffsetSec: number,
  durationSec: number,
  type: OscillatorType,
  gainPeak: number,
  endFreq?: number,
) {
  const t0 = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (endFreq && endFreq > 0) {
    osc.frequency.exponentialRampToValueAtTime(endFreq, t0 + durationSec);
  }

  const peak = Math.max(0.0002, Math.min(0.9, gainPeak));
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.linearRampToValueAtTime(peak, t0 + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + durationSec);

  osc.connect(gain);
  gain.connect(bus);
  osc.start(t0);
  osc.stop(t0 + durationSec + 0.025);
}

const KEY_CHIME_NOTES = [1318.51, 1479.98, 1567.98, 1760.0];
let keyChimeIdx = 0;

function playSoftBell(
  ctx: AudioContext,
  bus: AudioNode,
  freq: number,
  durationSec: number,
  gainPeak: number,
  overtoneRatio = 2,
  overtoneLevel = 0.24,
) {
  const t0 = ctx.currentTime;
  const fund = ctx.createOscillator();
  const fundGain = ctx.createGain();
  fund.type = 'sine';
  fund.frequency.setValueAtTime(freq, t0);

  const peak = Math.max(0.0002, Math.min(0.45, gainPeak));
  fundGain.gain.setValueAtTime(0.0001, t0);
  fundGain.gain.linearRampToValueAtTime(peak, t0 + 0.004);
  fundGain.gain.exponentialRampToValueAtTime(0.0001, t0 + durationSec);

  fund.connect(fundGain);
  fundGain.connect(bus);
  fund.start(t0);
  fund.stop(t0 + durationSec + 0.02);

  // Delicate harmonic shimmer for a tiny glass/handbell feel
  const over = ctx.createOscillator();
  const overGain = ctx.createGain();
  over.type = 'sine';
  over.frequency.setValueAtTime(freq * overtoneRatio, t0);

  const overPeak = Math.max(0.00015, peak * overtoneLevel);
  const overDur = durationSec * 0.55;
  overGain.gain.setValueAtTime(0.0001, t0);
  overGain.gain.linearRampToValueAtTime(overPeak, t0 + 0.003);
  overGain.gain.exponentialRampToValueAtTime(0.0001, t0 + overDur);

  over.connect(overGain);
  overGain.connect(bus);
  over.start(t0);
  over.stop(t0 + overDur + 0.02);
}

function renderSoundEvent(ctx: AudioContext, bus: AudioNode, event: SoundEvent, vol: number) {
  switch (event) {
    case 'buyFill':
      playTone(ctx, bus, 523.25, 0, 0.16, 'triangle', vol * 0.55);
      playTone(ctx, bus, 783.99, 0.08, 0.28, 'sine', vol * 0.62);
      break;

    case 'sellFill':
      playTone(ctx, bus, 698.46, 0, 0.15, 'triangle', vol * 0.55);
      playTone(ctx, bus, 523.25, 0.08, 0.28, 'sine', vol * 0.58);
      break;

    case 'orderPlaced':
      playTone(ctx, bus, 520, 0, 0.14, 'triangle', vol * 0.48, 660);
      break;

    case 'pendingFilled':
      playTone(ctx, bus, 659.25, 0, 0.14, 'sine', vol * 0.54);
      playTone(ctx, bus, 880.0, 0.08, 0.16, 'sine', vol * 0.58);
      playTone(ctx, bus, 1108.73, 0.16, 0.3, 'triangle', vol * 0.56);
      break;

    case 'orderCancelled':
      playTone(ctx, bus, 340, 0, 0.14, 'triangle', vol * 0.5, 210);
      break;

    case 'orderRejected':
      playTone(ctx, bus, 220, 0, 0.14, 'sawtooth', vol * 0.32, 165);
      playTone(ctx, bus, 185, 0.15, 0.2, 'sawtooth', vol * 0.32, 130);
      break;

    case 'alertBell':
      playTone(ctx, bus, 880, 0, 0.46, 'sine', vol * 0.58);
      playTone(ctx, bus, 1760, 0, 0.3, 'sine', vol * 0.28);
      playTone(ctx, bus, 1318.5, 0.14, 0.42, 'sine', vol * 0.5);
      break;

    case 'marketOpenBell':
      for (let i = 0; i < 3; i++) {
        const offset = i * 0.22;
        playTone(ctx, bus, 1046.5, offset, 0.4, 'sine', vol * 0.52);
        playTone(ctx, bus, 2093, offset, 0.24, 'sine', vol * 0.24);
      }
      break;

    case 'marketCloseBell':
      for (let i = 0; i < 2; i++) {
        const offset = i * 0.34;
        playTone(ctx, bus, 783.99, offset, 0.58, 'sine', vol * 0.54);
        playTone(ctx, bus, 1567.98, offset, 0.32, 'sine', vol * 0.25);
      }
      break;

    case 'fundsAdded':
      playTone(ctx, bus, 783.99, 0, 0.14, 'triangle', vol * 0.48);
      playTone(ctx, bus, 987.77, 0.07, 0.16, 'triangle', vol * 0.52);
      playTone(ctx, bus, 1174.66, 0.14, 0.3, 'sine', vol * 0.56);
      break;

    case 'profitGain':
      playTone(ctx, bus, 587.33, 0, 0.16, 'triangle', vol * 0.52);
      playTone(ctx, bus, 880, 0.09, 0.3, 'sine', vol * 0.56);
      break;

    case 'lossExit':
      playTone(ctx, bus, 330, 0, 0.22, 'triangle', vol * 0.46, 220);
      break;

    case 'uiClick':
      // Gentle little bell chime for tab switches
      playSoftBell(ctx, bus, 1046.5, 0.22, vol * 0.18, 2, 0.28);
      break;

    case 'touchClick': {
      // Soft, pleasant little bell ding on every click/tap (zero harsh noise)
      const jitter = 0.99 + Math.random() * 0.02;
      playSoftBell(ctx, bus, 1318.51 * jitter, 0.19, vol * 0.17, 2, 0.26);
      break;
    }

    case 'keyType': {
      // Tiny, sparkling pentatonic bell droplet while typing in search/inputs
      const base = KEY_CHIME_NOTES[keyChimeIdx % KEY_CHIME_NOTES.length]!;
      keyChimeIdx += 1;
      playSoftBell(ctx, bus, base, 0.1, vol * 0.1, 2, 0.18);
      break;
    }
  }
}

/**
 * Plays a synthesized broker-terminal sound effect using Web Audio API.
 * Awaits AudioContext resume so even the very first click/keypress is audible.
 */
export function playSound(event: SoundEvent, forcePreview = false) {
  if (!forcePreview) {
    if (!cachedPrefs.enabled) return;
    const cat = EVENT_CATEGORY[event];
    if (!cachedPrefs.categories[cat]) return;
  }

  const vol = forcePreview ? Math.max(0.65, cachedPrefs.volume) : cachedPrefs.volume;
  if (vol <= 0.005) return;
  const pair = getContextAndBus();
  if (!pair) return;
  const { ctx, bus } = pair;

  if (ctx.state === 'suspended') {
    ctx
      .resume()
      .then(() => {
        renderSoundEvent(ctx, bus, event, vol);
      })
      .catch(() => undefined);
    return;
  }

  renderSoundEvent(ctx, bus, event, vol);
}

const IGNORED_KEYS = new Set([
  'Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Tab',
  'Escape', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'Home', 'End', 'PageUp', 'PageDown', 'Insert',
  'F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11', 'F12',
]);

/**
 * Attaches lightweight global listeners for touchpad clicks on every interactive
 * element and soft typing sounds inside search bars / text inputs.
 */
export function attachGlobalInteractionSounds(): () => void {
  if (typeof window === 'undefined') return () => undefined;

  let lastClickAt = 0;
  let lastKeyAt = 0;

  const handlePointerDown = (e: PointerEvent) => {
    warmUpAudio();

    const now = performance.now();
    if (now - lastClickAt < 45) return;

    const target = e.target as HTMLElement | null;
    if (!target) return;

    const interactive = target.closest(
      'button, a, [role="button"], select, summary, tr.cursor-pointer, input, textarea',
    ) as HTMLElement | null;
    if (!interactive) return;
    if (interactive.hasAttribute('disabled') || interactive.getAttribute('aria-disabled') === 'true') {
      return;
    }
    if (interactive.dataset['soundMuteToggle'] === 'true') return;

    lastClickAt = now;
    playSound('touchClick');
  };

  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (IGNORED_KEYS.has(e.key)) return;

    const target = e.target as HTMLElement | null;
    if (!target) return;
    const isTextField =
      target.tagName === 'TEXTAREA' ||
      target.isContentEditable ||
      (target.tagName === 'INPUT' &&
        ['text', 'search', 'email', 'number', 'password', 'url', 'tel'].includes(
          ((target as HTMLInputElement).type || 'text').toLowerCase(),
        ));
    if (!isTextField) return;

    const now = performance.now();
    if (now - lastKeyAt < 32) return;
    lastKeyAt = now;

    if (e.key === 'Enter') {
      playSound('touchClick');
    } else {
      playSound('keyType');
    }
  };

  window.addEventListener('pointerdown', handlePointerDown, true);
  window.addEventListener('keydown', handleKeyDown, true);
  return () => {
    window.removeEventListener('pointerdown', handlePointerDown, true);
    window.removeEventListener('keydown', handleKeyDown, true);
  };
}

export const SOUND_PREVIEW_ITEMS: Array<{
  event: SoundEvent;
  label: string;
  description: string;
  category: SoundCategory;
}> = [
  { event: 'buyFill', label: 'Buy Fill', description: 'Warm rising chime when a BUY order executes', category: 'trades' },
  { event: 'sellFill', label: 'Sell Fill', description: 'Crisp descending chime when a SELL order executes', category: 'trades' },
  { event: 'profitGain', label: 'Profit Exit', description: 'Uplifting tone when closing a winning position', category: 'trades' },
  { event: 'lossExit', label: 'Loss Exit', description: 'Gentle muted tone when exiting at a loss', category: 'trades' },
  { event: 'fundsAdded', label: 'Virtual Top-Up', description: 'Soft sparkle chime when fake INR cash is added', category: 'trades' },
  { event: 'orderPlaced', label: 'Order Placed', description: 'Soft ping when a LIMIT / SL / SL-M order rests', category: 'orders' },
  { event: 'pendingFilled', label: 'Pending Auto-Fill', description: 'Triple ping when a resting order hits live price', category: 'orders' },
  { event: 'orderCancelled', label: 'Order Cancelled', description: 'Short muted tap when an order is cancelled', category: 'orders' },
  { event: 'orderRejected', label: 'Order Rejected', description: 'Low double thud on rejection or error', category: 'orders' },
  { event: 'alertBell', label: 'Price Alert Bell', description: 'Clear bell chime when an alert triggers', category: 'alerts' },
  { event: 'marketOpenBell', label: 'Market Open Bell', description: 'Exchange bell at 09:15 IST (weekdays)', category: 'marketBell' },
  { event: 'marketCloseBell', label: 'Market Close Bell', description: 'Exchange bell at 15:30 IST (weekdays)', category: 'marketBell' },
  { event: 'touchClick', label: 'Touch Bell', description: 'Soft little bell chime on every button/link tap', category: 'ui' },
  { event: 'keyType', label: 'Typing Chime', description: 'Tiny sparkling bell note while typing in search/inputs', category: 'ui' },
  { event: 'uiClick', label: 'Tab Bell', description: 'Gentle warm bell ding on terminal tab switches', category: 'ui' },
];
