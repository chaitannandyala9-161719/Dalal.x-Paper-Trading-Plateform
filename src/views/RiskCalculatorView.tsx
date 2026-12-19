import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Calculator,
  Info,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import type { AppSection, IndianStockRecord } from '../types/domain.ts';
import { CompanyLogo } from '../components/CompanyLogo.tsx';

interface RiskCalculatorViewProps {
  onPaperTrade: (symbol: string) => void;
  onNavigate: (section: AppSection) => void;
}

const fmtINR = (val: number) =>
  `₹${val.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const RiskCalculatorView: React.FC<RiskCalculatorViewProps> = ({
  onPaperTrade,
  onNavigate,
}) => {
  const { sandboxMode, experienceMode } = useAuth();
  const [stocks, setStocks] = useState<IndianStockRecord[]>([]);
  const [selectedSymbol, setSelectedSymbol] = useState('');
  const [productType, setProductType] = useState<'CNC' | 'MIS'>('CNC');
  const [side, setSide] = useState<'BUY' | 'SELL'>('BUY');
  const [capital, setCapital] = useState('20000');
  const [riskPct, setRiskPct] = useState('1');
  const [entryPrice, setEntryPrice] = useState('100');
  const [stopLoss, setStopLoss] = useState('98');
  const [targetPrice, setTargetPrice] = useState('106');

  useEffect(() => {
    fetch(`/api/market/stocks?sandbox=${sandboxMode ? 'true' : 'false'}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.stocks?.length) setStocks(d.stocks);
      })
      .catch(() => undefined);
  }, [sandboxMode]);

  const handlePickStock = (symbol: string) => {
    setSelectedSymbol(symbol);
    const match = stocks.find((s) => s.symbol === symbol);
    if (match?.lastPrice && match.lastPrice > 0) {
      const ltp = Math.round(match.lastPrice * 100) / 100;
      const sl = side === 'BUY' ? Math.round(ltp * 0.98 * 100) / 100 : Math.round(ltp * 1.02 * 100) / 100;
      const tgt = side === 'BUY' ? Math.round(ltp * 1.05 * 100) / 100 : Math.round(ltp * 0.95 * 100) / 100;
      setEntryPrice(String(ltp));
      setStopLoss(String(sl));
      setTargetPrice(String(tgt));
    }
  };

  const result = useMemo(() => {
    const cap = Math.max(0, Number(capital) || 0);
    const rPct = Math.max(0, Math.min(20, Number(riskPct) || 0));
    const entry = Math.max(0, Number(entryPrice) || 0);
    const sl = Math.max(0, Number(stopLoss) || 0);
    const tgt = Math.max(0, Number(targetPrice) || 0);

    const plannedRiskAmount = (cap * rPct) / 100;
    const slDiff = side === 'BUY' ? entry - sl : sl - entry;
    const tgtDiff = side === 'BUY' ? tgt - entry : entry - tgt;
    const validSl = entry > 0 && sl > 0 && slDiff > 0;
    const validTgt = entry > 0 && tgt > 0 && tgtDiff > 0;

    const rawQty = validSl ? Math.floor(plannedRiskAmount / slDiff) : 0;
    const maxAffordableQty = entry > 0 ? Math.floor((cap * (productType === 'MIS' ? 1 : 1)) / entry) : 0;
    const qty = Math.max(0, Math.min(rawQty, maxAffordableQty || rawQty));
    const cappedByCapital = rawQty > qty && maxAffordableQty > 0;

    const positionValue = qty * entry;
    const grossRisk = validSl ? qty * slDiff : 0;
    const grossReward = validTgt ? qty * tgtDiff : 0;
    const rrRatio = validSl && validTgt ? tgtDiff / slDiff : 0;

    // Illustrative NSE equity charge estimate (buy + sell combined)
    const buyTurnover = side === 'BUY' ? qty * entry : qty * tgt;
    const sellTurnover = side === 'BUY' ? qty * tgt : qty * entry;
    const totalTurnover = buyTurnover + sellTurnover;

    const brokerage =
      qty === 0
        ? 0
        : productType === 'CNC'
          ? 0
          : Math.min(20, buyTurnover * 0.0003) + Math.min(20, sellTurnover * 0.0003);
    const stt =
      productType === 'CNC' ? totalTurnover * 0.001 : sellTurnover * 0.00025;
    const exchangeCharges = totalTurnover * 0.0000325;
    const sebiCharges = totalTurnover * 0.000001;
    const stampDuty = buyTurnover * (productType === 'CNC' ? 0.00015 : 0.00003);
    const gst = (brokerage + exchangeCharges + sebiCharges) * 0.18;
    const totalCharges = brokerage + stt + exchangeCharges + sebiCharges + stampDuty + gst;

    const netProfitAtTarget = grossReward - totalCharges;
    const netLossAtStop = grossRisk + totalCharges;
    const breakevenMove = qty > 0 ? totalCharges / qty : 0;
    const breakevenPrice = side === 'BUY' ? entry + breakevenMove : entry - breakevenMove;

    return {
      cap,
      plannedRiskAmount,
      slDiff,
      tgtDiff,
      validSl,
      validTgt,
      qty,
      rawQty,
      cappedByCapital,
      positionValue,
      grossRisk,
      grossReward,
      rrRatio,
      brokerage,
      stt,
      exchangeCharges,
      sebiCharges,
      stampDuty,
      gst,
      totalCharges,
      netProfitAtTarget,
      netLossAtStop,
      breakevenPrice,
    };
  }, [capital, riskPct, entryPrice, stopLoss, targetPrice, productType, side]);

  const barTotal = Math.max(1, result.grossRisk + result.grossReward);
  const riskBarPct = result.validSl ? Math.round((result.grossRisk / barTotal) * 100) : 50;
  const rewardBarPct = result.validTgt ? 100 - riskBarPct : 50;

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Calculator className="w-6 h-6 text-blue-700 dark:text-blue-400" />
            <span>Risk &amp; Brokerage Calculator</span>
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Turn Stage 1&apos;s position-sizing formula into exact share quantity, risk/reward, and
            estimated Indian statutory charges before placing a practice trade.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('academy')}
          className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          Review Stage 1 Risk Rules
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Inputs Panel */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-900 dark:text-white">
              Trade Parameters
            </span>
            <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 text-[11px] font-semibold">
              {(['CNC', 'MIS'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setProductType(mode)}
                  className={`px-2.5 py-1 rounded-md transition-colors ${
                    productType === mode
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500'
                  }`}
                >
                  {mode === 'CNC' ? 'Delivery' : 'Intraday'}
                </button>
              ))}
            </div>
          </div>

          {/* Optional Stock Auto-Fill */}
          <div>
            <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
              Quick-Fill from NSE/BSE Stock (Optional)
            </label>
            <select
              value={selectedSymbol}
              onChange={(e) => handlePickStock(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            >
              <option value="">Custom prices (Stage 1 example: ₹100 / ₹98)</option>
              {stocks.map((s) => (
                <option key={s.symbol} value={s.symbol}>
                  {s.symbol} — {s.companyName}{' '}
                  {s.lastPrice ? `(₹${s.lastPrice.toLocaleString('en-IN')})` : ''}
                </option>
              ))}
            </select>
          </div>

          {/* Direction Toggle */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setSide('BUY')}
              className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold border transition-colors ${
                side === 'BUY'
                  ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                  : 'border-slate-200 dark:border-slate-800 text-slate-500'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5" />
              <span>BUY (Long)</span>
            </button>
            <button
              type="button"
              onClick={() => setSide('SELL')}
              className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold border transition-colors ${
                side === 'SELL'
                  ? 'border-red-600 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                  : 'border-slate-200 dark:border-slate-800 text-slate-500'
              }`}
            >
              <TrendingDown className="w-3.5 h-3.5" />
              <span>SELL (Short)</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                Account Capital (₹)
              </label>
              <input
                type="number"
                min="0"
                value={capital}
                onChange={(e) => setCapital(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                Max Risk (%)
              </label>
              <input
                type="number"
                min="0.1"
                max="20"
                step="0.25"
                value={riskPct}
                onChange={(e) => setRiskPct(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-[11px] text-slate-400 mr-1">Presets:</span>
            {['0.5', '1', '1.5', '2'].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setRiskPct(preset)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-mono border transition-colors ${
                  riskPct === preset
                    ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-semibold'
                    : 'border-slate-200 dark:border-slate-700 text-slate-500'
                }`}
              >
                {preset}%
              </button>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                Entry (₹)
              </label>
              <input
                type="number"
                min="0"
                step="0.05"
                value={entryPrice}
                onChange={(e) => setEntryPrice(e.target.value)}
                className="w-full px-2.5 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="block text-[11px] text-red-600 dark:text-red-400 mb-1">
                Stop-Loss (₹)
              </label>
              <input
                type="number"
                min="0"
                step="0.05"
                value={stopLoss}
                onChange={(e) => setStopLoss(e.target.value)}
                className="w-full px-2.5 py-2 text-xs font-mono rounded-lg border border-red-300 dark:border-red-800 bg-white dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="block text-[11px] text-emerald-600 dark:text-emerald-400 mb-1">
                Target (₹)
              </label>
              <input
                type="number"
                min="0"
                step="0.05"
                value={targetPrice}
                onChange={(e) => setTargetPrice(e.target.value)}
                className="w-full px-2.5 py-2 text-xs font-mono rounded-lg border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-slate-900"
              />
            </div>
          </div>

          {!result.validSl && (
            <div className="flex items-start gap-2 p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-[11px] text-amber-800 dark:text-amber-300">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                For a {side} trade, Stop-Loss must be {side === 'BUY' ? 'below' : 'above'} the
                Entry price.
              </span>
            </div>
          )}

          {experienceMode === 'beginner' && (
            <div className="flex items-start gap-2 p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-300">
              <Info className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
              <span>
                <strong>Stage 1 Formula:</strong> Shares = Planned Risk ₹ ÷ (Entry − Stop-Loss).
                Many beginners test 1% max risk in paper trading to avoid large single-trade losses.
              </span>
            </div>
          )}
        </div>

        {/* Outputs Panel */}
        <div className="lg:col-span-7 space-y-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                {selectedSymbol && <CompanyLogo symbol={selectedSymbol} size="md" />}
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                    Recommended Position Size
                  </p>
                  <p className="font-mono text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
                    {result.qty.toLocaleString('en-IN')}{' '}
                    <span className="text-sm font-sans font-medium text-slate-500">shares</span>
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onPaperTrade(selectedSymbol || 'RELIANCE')}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold transition-colors"
              >
                <span>Open {selectedSymbol || 'RELIANCE'} in Paper Trading</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {result.cappedByCapital && (
              <p className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-lg px-3 py-2">
                Risk formula suggested {result.rawQty} shares, capped at {result.qty} shares to fit
                within your ₹{result.cap.toLocaleString('en-IN')} cash capital (no leverage).
              </p>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#0E1420] border border-slate-200 dark:border-slate-800">
                <p className="text-[11px] text-slate-500">Position Value</p>
                <p className="mt-0.5 font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                  {fmtINR(result.positionValue)}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-red-50/70 dark:bg-red-950/20 border border-red-200 dark:border-red-900/60">
                <p className="text-[11px] text-red-600 dark:text-red-400">Planned Risk</p>
                <p className="mt-0.5 font-mono text-sm font-bold tabular-nums text-red-700 dark:text-red-300">
                  {fmtINR(result.grossRisk)}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/60">
                <p className="text-[11px] text-emerald-600 dark:text-emerald-400">Target Profit</p>
                <p className="mt-0.5 font-mono text-sm font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
                  {fmtINR(result.grossReward)}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-blue-50/70 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-900/60">
                <p className="text-[11px] text-blue-700 dark:text-blue-400">Risk : Reward</p>
                <p className="mt-0.5 font-mono text-sm font-bold tabular-nums text-blue-800 dark:text-blue-300">
                  {result.rrRatio > 0 ? `1 : ${result.rrRatio.toFixed(2)}` : '—'}
                </p>
              </div>
            </div>

            {/* Risk vs Reward Visual Ratio Bar */}
            <div>
              <div className="flex items-center justify-between text-[11px] font-mono mb-1.5">
                <span className="text-red-600 dark:text-red-400">
                  Loss at SL ({riskBarPct}%)
                </span>
                <span className="text-emerald-600 dark:text-emerald-400">
                  Gain at Target ({rewardBarPct}%)
                </span>
              </div>
              <div className="h-3 w-full rounded-full overflow-hidden flex bg-slate-200 dark:bg-slate-800">
                <div
                  className="bg-red-500 transition-all duration-300"
                  style={{ width: `${riskBarPct}%` }}
                />
                <div
                  className="bg-emerald-500 transition-all duration-300"
                  style={{ width: `${rewardBarPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* Illustrative Charges Breakdown */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Estimated Charges &amp; Net P&amp;L ({productType})
              </h2>
              <span className="text-[11px] text-slate-500">
                Breakeven: <span className="font-mono font-semibold">{fmtINR(result.breakevenPrice)}</span>
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
              {[
                { label: 'Est. Brokerage', val: result.brokerage },
                { label: 'STT', val: result.stt },
                { label: 'Exchange Txn', val: result.exchangeCharges },
                { label: 'Stamp Duty', val: result.stampDuty },
                { label: 'SEBI Charges', val: result.sebiCharges },
                { label: 'GST (18%)', val: result.gst },
              ].map((row) => (
                <div
                  key={row.label}
                  className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0E1420] border border-slate-200/80 dark:border-slate-800"
                >
                  <span className="text-slate-500">{row.label}</span>
                  <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                    {fmtINR(row.val)}
                  </span>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
              <span>
                Total Est. Charges:{' '}
                <strong className="font-mono tabular-nums">{fmtINR(result.totalCharges)}</strong>
              </span>
              <span className="text-red-600 dark:text-red-400">
                Net at SL:{' '}
                <strong className="font-mono tabular-nums">-{fmtINR(result.netLossAtStop)}</strong>
              </span>
              <span className="text-emerald-600 dark:text-emerald-400">
                Net at Target:{' '}
                <strong className="font-mono tabular-nums">
                  {result.netProfitAtTarget >= 0 ? '+' : ''}
                  {fmtINR(result.netProfitAtTarget)}
                </strong>
              </span>
            </div>

            <p className="text-[11px] text-slate-400">
              Illustrative educational estimate only. Actual broker fees, DP charges, slippage, and
              taxes vary by broker and exchange rules.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
