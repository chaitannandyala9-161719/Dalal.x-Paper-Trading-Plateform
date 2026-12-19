import React, { useState } from 'react';
import { Banknote, CheckCircle2, Plus, X } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { playSound } from '../lib/soundEngine.ts';
import type {
  PaperHoldingRecord,
  PaperOptionHoldingRecord,
  VirtualWalletSummary,
  VirtualWalletTopupRecord,
} from '../types/domain.ts';

interface AddVirtualFundsModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentBalance: number;
  startingCapital: number;
  recentTopUps?: VirtualWalletTopupRecord[];
  onSuccess: (data: {
    wallet: VirtualWalletSummary;
    holdings: PaperHoldingRecord[];
    optionHoldings?: PaperOptionHoldingRecord[];
    recentTopUps?: VirtualWalletTopupRecord[];
  }) => void;
}

const PRESET_AMOUNTS = [50_000, 100_000, 500_000, 1_000_000];

export const AddVirtualFundsModal: React.FC<AddVirtualFundsModalProps> = ({
  isOpen,
  onClose,
  currentBalance,
  startingCapital,
  recentTopUps = [],
  onSuccess,
}) => {
  const [amountInput, setAmountInput] = useState('100000');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const parsedAmount = Math.round(Number(amountInput) || 0);
  const validAmount = parsedAmount >= 1_000 && parsedAmount <= 10_000_000;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validAmount) {
      setError('Enter an amount between ₹1,000 and ₹1,00,00,000.');
      return;
    }

    setSubmitting(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await authFetch('/api/paper/wallet/add-funds', {
        method: 'POST',
        body: JSON.stringify({
          amount: parsedAmount,
          note: note.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        playSound('orderRejected');
        setError(data.error || 'Could not add virtual practice money.');
        return;
      }
      playSound('fundsAdded');
      onSuccess(data);
      setNote('');
      setSuccessMsg(
        `Added ₹${parsedAmount.toLocaleString('en-IN')} fake practice money to your virtual wallet.`,
      );
    } catch {
      playSound('orderRejected');
      setError('Network error while updating virtual balance.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-virtual-funds-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-600/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <Banknote className="w-4 h-4" />
            </div>
            <div>
              <h2
                id="add-virtual-funds-title"
                className="font-display text-sm font-bold text-slate-900 dark:text-white"
              >
                Add Virtual Practice Money
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Fake INR capital for demo equity &amp; options trading
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close add virtual funds dialog"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {/* Current Balance Preview */}
          <div className="grid grid-cols-2 gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B101B] font-mono tabular-nums text-xs">
            <div>
              <span className="font-sans text-[11px] text-slate-500 dark:text-slate-400 block">
                Current Cash
              </span>
              <span className="font-bold text-slate-900 dark:text-white">
                ₹{currentBalance.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
              </span>
            </div>
            <div>
              <span className="font-sans text-[11px] text-slate-500 dark:text-slate-400 block">
                After Top-Up
              </span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                ₹
                {(currentBalance + (validAmount ? parsedAmount : 0)).toLocaleString('en-IN', {
                  maximumFractionDigits: 2,
                })}
              </span>
            </div>
          </div>

          {/* Preset Amounts */}
          <div>
            <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1.5">
              Quick Fake Money Presets
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {PRESET_AMOUNTS.map((amt) => {
                const active = parsedAmount === amt;
                return (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => {
                      setAmountInput(String(amt));
                      setError(null);
                      setSuccessMsg(null);
                    }}
                    className={`py-2 px-2 rounded-lg border font-mono text-[11px] font-semibold transition-colors ${
                      active
                        ? 'border-blue-600 bg-blue-600/10 text-blue-700 dark:text-blue-400'
                        : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    +₹{(amt / 1000).toLocaleString('en-IN')}k
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label
              htmlFor="virtual-topup-amount"
              className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1"
            >
              Custom Amount (₹1,000 – ₹1,00,00,000)
            </label>
            <input
              id="virtual-topup-amount"
              type="number"
              min={1000}
              max={10000000}
              step={1000}
              value={amountInput}
              onChange={(e) => {
                setAmountInput(e.target.value);
                setError(null);
                setSuccessMsg(null);
              }}
              className="w-full px-3 py-2 text-sm font-mono font-bold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 tabular-nums"
            />
          </div>

          <div>
            <label
              htmlFor="virtual-topup-note"
              className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1"
            >
              Practice Note (Optional)
            </label>
            <input
              id="virtual-topup-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g., Options expiry margin practice"
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
            />
          </div>

          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            This adds simulated funds only (no real money). Both your{' '}
            <strong className="text-slate-700 dark:text-slate-300">Available Cash</strong> and{' '}
            <strong className="text-slate-700 dark:text-slate-300">
              Starting Capital (₹{startingCapital.toLocaleString('en-IN')})
            </strong>{' '}
            adjust equally so Net P&amp;L stays accurate.
          </p>

          {error && (
            <div className="p-2.5 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          {successMsg && (
            <div className="p-2.5 rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={submitting || !validAmount}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>
                {submitting
                  ? 'Adding Funds...'
                  : `Add ₹${(validAmount ? parsedAmount : 0).toLocaleString('en-IN')}`}
              </span>
            </button>
          </div>

          {recentTopUps.length > 0 && (
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
              <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Recent Virtual Top-Ups
              </p>
              <div className="max-h-28 overflow-y-auto space-y-1 text-[11px] font-mono tabular-nums">
                {recentTopUps.slice(0, 5).map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between text-slate-600 dark:text-slate-400"
                  >
                    <span className="font-sans truncate max-w-[190px]">
                      {t.note || 'Virtual practice top-up'} ·{' '}
                      {new Date(t.createdAt).toLocaleDateString('en-IN')}
                    </span>
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                      +₹{t.amount.toLocaleString('en-IN')}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </form>
      </div>
    </div>
  );
};
