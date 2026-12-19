import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';
import { BRAND_CONFIG } from '../config/brand.ts';
import { BrandLogo } from './BrandLogo.tsx';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [guideOpen, setGuideOpen] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setGuideOpen(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        title={`Install ${BRAND_CONFIG.productName} as an Android/mobile app`}
        aria-label={`Install ${BRAND_CONFIG.productName} app`}
        className={
          compact
            ? 'inline-flex items-center justify-center p-2 rounded-lg border border-emerald-300/80 dark:border-emerald-700/70 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition-colors'
            : 'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-emerald-300/80 dark:border-emerald-700/70 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors'
        }
      >
        <Download className="w-3.5 h-3.5" />
        {!compact && <span>Install App</span>}
      </button>

      {guideOpen && (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Install ${BRAND_CONFIG.productName} App`}
          onClick={() => setGuideOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <BrandLogo variant="square" size="md" />
                <div>
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Smartphone className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span>Install {BRAND_CONFIG.productName} App</span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Add to your phone home screen for a full-screen app experience.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                aria-label="Close install guide"
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-2.5 text-xs text-slate-700 dark:text-slate-300 leading-relaxed list-decimal list-inside bg-slate-50 dark:bg-slate-900/70 rounded-xl p-4 border border-slate-200/80 dark:border-slate-800">
                <li>Open this link in <strong>Safari</strong> on your iPhone or iPad.</li>
                <li>Tap the <strong>Share</strong> button at the bottom toolbar.</li>
                <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
                <li>Tap <strong>Add</strong> to launch {BRAND_CONFIG.productName} like an app.</li>
              </ol>
            ) : (
              <div className="space-y-3">
                <div className="bg-slate-50 dark:bg-slate-900/70 rounded-xl p-4 border border-slate-200/80 dark:border-slate-800 space-y-2">
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    {isAndroid ? 'Install on Android (Chrome)' : 'Android Phone Install Steps'}
                  </p>
                  <ol className="space-y-2 text-xs text-slate-700 dark:text-slate-300 leading-relaxed list-decimal list-inside">
                    <li>Open the shared app link in <strong>Google Chrome</strong> on Android.</li>
                    <li>Tap the <strong>three-dot menu (⋮)</strong> in the top-right corner.</li>
                    <li>Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.</li>
                    <li>Confirm <strong>Install</strong> — {BRAND_CONFIG.productName} will appear in your app drawer.</li>
                  </ol>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  Tip: Open the standalone shared URL directly in Chrome (outside an embedded preview) so Android enables the one-tap install prompt.
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={() => setGuideOpen(false)}
              className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold transition-colors"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};
