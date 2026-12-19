import React, { useEffect } from 'react';
import { AlertTriangle, ShieldAlert, X } from 'lucide-react';
import { BRAND_CONFIG } from '../config/brand.ts';

export const DISCLAIMER_STORAGE_KEY = 'dalalx_disclaimer_accepted_v1';

interface DisclaimerModalProps {
  isOpen: boolean;
  requireAccept?: boolean;
  onAccept: () => void;
  onClose?: () => void;
}

export const DisclaimerModal: React.FC<DisclaimerModalProps> = ({
  isOpen,
  requireAccept = false,
  onAccept,
  onClose,
}) => {
  useEffect(() => {
    if (!isOpen || requireAccept || !onClose) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, requireAccept, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Important Disclaimer"
      onClick={() => {
        if (!requireAccept && onClose) onClose();
      }}
    >
      <div
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-amber-300/60 dark:border-amber-800/70 bg-white dark:bg-[#0F1623] p-6 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-950/70 border border-amber-300/70 dark:border-amber-800 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5 text-amber-700 dark:text-amber-400" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Important Disclaimer
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Please read before using {BRAND_CONFIG.productName}
              </p>
            </div>
          </div>
          {!requireAccept && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close disclaimer"
              className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="space-y-3 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
          <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 p-3.5 space-y-1">
            <p className="font-bold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
              <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
              <span>Not a Broker or SEBI-Registered Adviser</span>
            </p>
            <p>{BRAND_CONFIG.regulatoryDisclaimer}</p>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/50 p-3.5 space-y-1">
            <p className="font-bold text-slate-900 dark:text-white">
              Simulated Demo Market Data Notice
            </p>
            <p>
              Stock quotes, index levels, option chains, and 1-second price ticks displayed in Demo
              mode are <strong>simulated reference data</strong> for learning and testing only — they
              are <strong>not</strong> live real-time NSE/BSE exchange prices. Always verify actual
              market prices through an authorized exchange or licensed broker before making real
              financial decisions.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/50 p-3.5 space-y-1">
            <p className="font-bold text-slate-900 dark:text-white">Market Risk Warning</p>
            <p>
              Investments and trading in securities, equities, and Futures &amp; Options (F&amp;O)
              are subject to significant market risk and potential loss of capital. Virtual paper
              trading results do not guarantee or reflect future real-world trading performance.
            </p>
          </div>

          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            By continuing, you acknowledge that all information is provided strictly for educational,
            research, and simulation purposes &ldquo;as is&rdquo; without warranty of accuracy or
            completeness.
          </p>
        </div>

        <button
          type="button"
          onClick={onAccept}
          className="w-full py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs font-bold transition-colors"
        >
          {requireAccept ? 'I Understand & Continue' : 'Close Disclaimer'}
        </button>
      </div>
    </div>
  );
};
