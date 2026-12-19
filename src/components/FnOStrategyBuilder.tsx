import React, { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { useSplashRevealKey } from '../hooks/useSplashRevealKey.ts';
import type {
  OptionChainResponse,
  PaperFuturesHoldingRecord,
  PaperHoldingRecord,
  PaperOptionHoldingRecord,
  StrategyLegDraft,
  VirtualWalletSummary,
} from '../types/domain.ts';

interface FnOStrategyBuilderProps {
  optionChain: OptionChainResponse | null;
  underlying: string;
  expiry: string;
  availableBalance: number;
  isAuthenticated: boolean;
  onChangeUnderlying: (sym: string) => void;
  onChangeExpiry: (exp: string) => void;
  onRequireAuth: () => void;
  onExecuted: (payload: {
    wallet: VirtualWalletSummary;
    holdings: PaperHoldingRecord[];
    optionHoldings: PaperOptionHoldingRecord[];
    futuresHoldings?: PaperFuturesHoldingRecord[];
    message: string;
  }) => void;
}

type PresetId =
  | 'bull_call_spread'
  | 'bear_put_spread'
  | 'long_straddle'
  | 'short_straddle'
  | 'long_strangle'
  | 'iron_condor'
  | 'bull_put_spread'
  | 'bear_call_spread';

const PRESETS: Array<{ id: PresetId; label: string; bias: string }> = [
  { id: 'bull_call_spread', label: 'Bull Call Spread', bias: 'Bullish' },
  { id: 'bear_put_spread', label: 'Bear Put Spread', bias: 'Bearish' },
  { id: 'bull_put_spread', label: 'Bull Put Spread', bias: 'Credit Bull' },
  { id: 'bear_call_spread', label: 'Bear Call Spread', bias: 'Credit Bear' },
  { id: 'long_straddle', label: 'Long Straddle', bias: 'High Vol' },
  { id: 'short_straddle', label: 'Short Straddle', bias: 'Range Bound' },
  { id: 'long_strangle', label: 'Long Strangle', bias: 'Breakout' },
  { id: 'iron_condor', label: 'Iron Condor', bias: 'Neutral' },
];

export const FnOStrategyBuilder: React.FC<FnOStrategyBuilderProps> = ({
  optionChain,
  underlying,
  expiry,
  availableBalance,
  isAuthenticated,
  onChangeUnderlying,
  onChangeExpiry,
  onRequireAuth,
  onExecuted,
}) => {
  const splashRevealKey = useSplashRevealKey();
  const [strategyName, setStrategyName] = useState('Bull Call Spread');
  const [legs, setLegs] = useState<StrategyLegDraft[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const rows = optionChain?.rows || [];
  const atmIdx = rows.findIndex((r) => r.isAtm);
  const safeAtmIdx = atmIdx >= 0 ? atmIdx : Math.floor(rows.length / 2);
  const strikeAtOffset = (offset: number) => {
    if (rows.length === 0) return 0;
    const clamped = Math.max(0, Math.min(rows.length - 1, safeAtmIdx + offset));
    return rows[clamped]!.strikePrice;
  };

  const applyPreset = (presetId: PresetId) => {
    if (rows.length === 0) return;
    setError(null);
    setSuccess(null);
    const meta = PRESETS.find((p) => p.id === presetId);
    setStrategyName(meta?.label || 'Custom Strategy');
    const mk = (side: 'BUY' | 'SELL', optionType: 'CE' | 'PE', offset: number): StrategyLegDraft => ({
      id: `${presetId}-${side}-${optionType}-${offset}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      side,
      optionType,
      strikePrice: strikeAtOffset(offset),
      lots: 1,
    });

    if (presetId === 'bull_call_spread') setLegs([mk('BUY', 'CE', 0), mk('SELL', 'CE', 2)]);
    else if (presetId === 'bear_put_spread') setLegs([mk('BUY', 'PE', 0), mk('SELL', 'PE', -2)]);
    else if (presetId === 'bull_put_spread') setLegs([mk('SELL', 'PE', 0), mk('BUY', 'PE', -2)]);
    else if (presetId === 'bear_call_spread') setLegs([mk('SELL', 'CE', 0), mk('BUY', 'CE', 2)]);
    else if (presetId === 'long_straddle') setLegs([mk('BUY', 'CE', 0), mk('BUY', 'PE', 0)]);
    else if (presetId === 'short_straddle') setLegs([mk('SELL', 'CE', 0), mk('SELL', 'PE', 0)]);
    else if (presetId === 'long_strangle') setLegs([mk('BUY', 'CE', 2), mk('BUY', 'PE', -2)]);
    else if (presetId === 'iron_condor') {
      setLegs([
        mk('SELL', 'CE', 1),
        mk('BUY', 'CE', 3),
        mk('SELL', 'PE', -1),
        mk('BUY', 'PE', -3),
      ]);
    }
  };

  // Auto-seed default Bull Call Spread when chain loads and legs are empty
  const effectiveLegs = useMemo(() => {
    if (legs.length > 0 && rows.length > 0) {
      // Ensure strikes exist on current chain (in case user switched underlying)
      const validSet = new Set(rows.map((r) => r.strikePrice));
      if (legs.every((l) => validSet.has(l.strikePrice))) {
        return legs;
      }
    }
    if (rows.length === 0) return [];
    const atmStrike = rows[safeAtmIdx]?.strikePrice ?? rows[0]!.strikePrice;
    const otmStrike = rows[Math.min(rows.length - 1, safeAtmIdx + 2)]?.strikePrice ?? atmStrike;
    return [
      { id: 'default-buy', side: 'BUY' as const, optionType: 'CE' as const, strikePrice: atmStrike, lots: 1 },
      { id: 'default-sell', side: 'SELL' as const, optionType: 'CE' as const, strikePrice: otmStrike, lots: 1 },
    ];
  }, [legs, rows, safeAtmIdx]);

  const addLeg = () => {
    if (effectiveLegs.length >= 6 || rows.length === 0) return;
    setLegs([
      ...effectiveLegs,
      {
        id: `leg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        side: 'BUY',
        optionType: 'CE',
        strikePrice: strikeAtOffset(0),
        lots: 1,
      },
    ]);
  };

  const updateLeg = (id: string, patch: Partial<StrategyLegDraft>) => {
    setLegs(effectiveLegs.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  };

  const removeLeg = (id: string) => {
    if (effectiveLegs.length <= 1) return;
    setLegs(effectiveLegs.filter((l) => l.id !== id));
  };

  const analytics = useMemo(() => {
    if (!optionChain || effectiveLegs.length === 0) return null;
    const lotSize = optionChain.underlying.lotSize;
    const spot = optionChain.underlying.spotPrice;
    const rowMap = new Map(optionChain.rows.map((r) => [r.strikePrice, r]));

    const enrichedLegs = effectiveLegs
      .map((l) => {
        const row = rowMap.get(l.strikePrice);
        const quote = row ? (l.optionType === 'CE' ? row.ce : row.pe) : null;
        return { ...l, quote, qty: l.lots * lotSize };
      })
      .filter((l) => l.quote !== null);

    if (enrichedLegs.length === 0) return null;

    const hasBuy = enrichedLegs.some((l) => l.side === 'BUY');
    const hasSell = enrichedLegs.some((l) => l.side === 'SELL');
    const hedged = hasBuy && hasSell;
    const shortFactor = hedged ? 0.55 : 1.0;

    let netPremiumFlow = 0; // positive = net credit, negative = net debit
    let unhedgedMargin = 0;
    let hedgedMargin = 0;
    let netDelta = 0;
    let netTheta = 0;

    for (const l of enrichedLegs) {
      const q = l.quote!;
      const prem = q.ltp * l.qty;
      if (l.side === 'BUY') {
        netPremiumFlow -= prem;
        unhedgedMargin += prem;
        hedgedMargin += prem;
        netDelta += q.delta * l.lots;
        netTheta += q.theta * l.lots;
      } else {
        netPremiumFlow += prem;
        unhedgedMargin += q.marginPerLot * l.lots;
        hedgedMargin += q.marginPerLot * l.lots * shortFactor;
        netDelta -= q.delta * l.lots;
        netTheta -= q.theta * l.lots;
      }
    }

    // Payoff curve across ±14% spot range
    const minS = spot * 0.86;
    const maxS = spot * 1.14;
    const samples = 60;
    const points: Array<{ price: number; pnl: number }> = [];
    for (let i = 0; i <= samples; i++) {
      const s = minS + ((maxS - minS) * i) / samples;
      let totalPnl = 0;
      for (const l of enrichedLegs) {
        const q = l.quote!;
        const intrinsic =
          l.optionType === 'CE' ? Math.max(0, s - l.strikePrice) : Math.max(0, l.strikePrice - s);
        const legPnl =
          l.side === 'BUY' ? (intrinsic - q.ltp) * l.qty : (q.ltp - intrinsic) * l.qty;
        totalPnl += legPnl;
      }
      points.push({ price: s, pnl: totalPnl });
    }

    const pnls = points.map((p) => p.pnl);
    const maxProfit = Math.max(...pnls);
    const maxLoss = Math.min(...pnls);

    // Approximate breakevens where P&L crosses zero
    const breakevens: number[] = [];
    for (let i = 1; i < points.length; i++) {
      const prev = points[i - 1]!;
      const curr = points[i]!;
      if ((prev.pnl <= 0 && curr.pnl >= 0) || (prev.pnl >= 0 && curr.pnl <= 0)) {
        const denom = curr.pnl - prev.pnl;
        if (Math.abs(denom) > 0.001) {
          const t = (0 - prev.pnl) / denom;
          breakevens.push(Number((prev.price + t * (curr.price - prev.price)).toFixed(0)));
        }
      }
    }

    const uncappedUp =
      points[points.length - 1]!.pnl > points[points.length - 2]!.pnl + 100 &&
      points[points.length - 1]!.pnl > 0;
    const uncappedDown =
      points[0]!.pnl < points[1]!.pnl - 100 && points[0]!.pnl < 0;

    return {
      enrichedLegs,
      points,
      minS,
      maxS,
      spot,
      maxProfit,
      maxLoss,
      uncappedUp,
      uncappedDown,
      breakevens,
      netPremiumFlow,
      unhedgedMargin: Number(unhedgedMargin.toFixed(2)),
      hedgedMargin: Number(hedgedMargin.toFixed(2)),
      marginSavings: Number((unhedgedMargin - hedgedMargin).toFixed(2)),
      hedged,
      netDelta: Number(netDelta.toFixed(2)),
      netTheta: Number(netTheta.toFixed(2)),
    };
  }, [optionChain, effectiveLegs]);

  const handleExecuteStrategy = async () => {
    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }
    if (!optionChain || !analytics) return;
    setSubmitting(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await authFetch('/api/paper/options/strategy', {
        method: 'POST',
        body: JSON.stringify({
          underlying: optionChain.underlying.symbol,
          expiry: optionChain.activeExpiry,
          strategyName: strategyName.trim() || 'Custom F&O Strategy',
          legs: effectiveLegs.map((l) => ({
            side: l.side,
            optionType: l.optionType,
            strikePrice: l.strikePrice,
            lots: l.lots,
          })),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Could not execute multi-leg strategy.');
      }
      const msg = `${strategyName} executed (${data.executedLegs} legs)${data.hedged ? ' with hedged SPAN margin relief' : ''}. Margin used: ₹${Number(data.marginUsed).toLocaleString('en-IN')}.`;
      setSuccess(msg);
      onExecuted({
        wallet: data.wallet,
        holdings: data.holdings,
        optionHoldings: data.optionHoldings,
        futuresHoldings: data.futuresHoldings,
        message: msg,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Strategy execution failed.');
    } finally {
      setSubmitting(false);
    }
  };

  // SVG chart scaling
  const svgW = 540;
  const svgH = 190;
  const padX = 14;
  const padY = 18;

  const renderSvg = () => {
    if (!analytics) return null;
    const { points, minS, maxS, spot } = analytics;
    const minP = Math.min(...points.map((p) => p.pnl), -1000);
    const maxP = Math.max(...points.map((p) => p.pnl), 1000);
    const spanP = Math.max(1, maxP - minP);
    const spanS = Math.max(1, maxS - minS);

    const xOf = (s: number) => padX + ((s - minS) / spanS) * (svgW - padX * 2);
    const yOf = (p: number) => padY + ((maxP - p) / spanP) * (svgH - padY * 2);
    const zeroY = yOf(0);
    const spotX = xOf(spot);

    const pathD = points
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xOf(pt.price).toFixed(1)} ${yOf(pt.pnl).toFixed(1)}`)
      .join(' ');

    const areaProfitD = `${pathD} L ${xOf(maxS).toFixed(1)} ${zeroY.toFixed(1)} L ${xOf(minS).toFixed(1)} ${zeroY.toFixed(1)} Z`;

    return (
      <svg
        key={`strategy-payoff-${splashRevealKey}-${underlying}-${legs.length}`}
        viewBox={`0 0 ${svgW} ${svgH}`}
        className="w-full h-44 select-none animate-dalalx-chart-reveal"
      >
        <defs>
          <clipPath id="profit-clip">
            <rect x="0" y="0" width={svgW} height={Math.max(0, zeroY)} />
          </clipPath>
          <clipPath id="loss-clip">
            <rect x="0" y={zeroY} width={svgW} height={Math.max(0, svgH - zeroY)} />
          </clipPath>
        </defs>

        <path d={areaProfitD} fill="rgba(16,185,129,0.22)" clipPath="url(#profit-clip)" />
        <path d={areaProfitD} fill="rgba(239,68,68,0.22)" clipPath="url(#loss-clip)" />

        <line
          x1={padX}
          y1={zeroY}
          x2={svgW - padX}
          y2={zeroY}
          stroke="currentColor"
          className="text-slate-300 dark:text-slate-700"
          strokeWidth="1"
        />
        <line
          x1={spotX}
          y1={padY}
          x2={spotX}
          y2={svgH - padY}
          stroke="#3B82F6"
          strokeDasharray="4 3"
          strokeWidth="1.2"
        />
        <path
          d={pathD}
          fill="none"
          stroke="#0F172A"
          className="dark:stroke-slate-100 animate-dalalx-svg-draw"
          strokeWidth="2"
        />

        {analytics.breakevens.map((be, i) => (
          <circle
            key={`${be}-${i}`}
            cx={xOf(be)}
            cy={zeroY}
            r="3.5"
            fill="#F59E0B"
            stroke="#FFFFFF"
            strokeWidth="1"
          />
        ))}

        <text
          x={spotX + 4}
          y={padY + 9}
          className="fill-blue-600 dark:fill-blue-400 text-[9px] font-mono font-semibold"
        >
          Spot ₹{spot.toLocaleString('en-IN')}
        </text>
      </svg>
    );
  };

  return (
    <div className="space-y-4">
      {/* Controls Bar */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={underlying}
            onChange={(e) => {
              onChangeUnderlying(e.target.value);
              setLegs([]);
            }}
            aria-label="Strategy underlying"
            className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          >
            {(optionChain?.availableUnderlyings || []).map((u) => (
              <option key={u.symbol} value={u.symbol}>
                {u.symbol} — ₹{u.spotPrice.toLocaleString('en-IN')} (Lot {u.lotSize})
              </option>
            ))}
          </select>

          <select
            value={expiry || optionChain?.activeExpiry || ''}
            onChange={(e) => {
              onChangeExpiry(e.target.value);
              setLegs([]);
            }}
            aria-label="Strategy expiry"
            className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          >
            {(optionChain?.expiries || []).map((ex) => (
              <option key={ex.code} value={ex.code}>
                {ex.label}
              </option>
            ))}
          </select>

          <input
            type="text"
            value={strategyName}
            onChange={(e) => setStrategyName(e.target.value)}
            placeholder="Strategy label"
            className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 w-44"
          />
        </div>

        <span className="font-mono text-[11px] text-amber-700 dark:text-amber-400">
          {optionChain?.priceSource || 'DEMO DATA'} · Hedged SPAN Simulation
        </span>
      </div>

      {/* Presets Strip */}
      <div className="flex flex-wrap items-center gap-1.5">
        {PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => applyPreset(p.id)}
            className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors ${
              strategyName === p.label
                ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            {p.label}{' '}
            <span className="font-normal text-slate-400">({p.bias})</span>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Legs Editor */}
        <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
              Strategy Legs ({effectiveLegs.length}/6)
            </h3>
            <button
              type="button"
              onClick={addLeg}
              disabled={effectiveLegs.length >= 6}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 text-[11px] font-semibold disabled:opacity-40"
            >
              <Plus className="w-3 h-3" />
              <span>Add Leg</span>
            </button>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {effectiveLegs.map((leg) => {
              const row = rows.find((r) => r.strikePrice === leg.strikePrice);
              const q = row ? (leg.optionType === 'CE' ? row.ce : row.pe) : null;
              return (
                <div key={leg.id} className="p-3 flex flex-wrap items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => updateLeg(leg.id, { side: leg.side === 'BUY' ? 'SELL' : 'BUY' })}
                    className={`w-12 py-1 rounded font-mono font-bold text-[11px] ${
                      leg.side === 'BUY'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-red-600 text-white'
                    }`}
                  >
                    {leg.side}
                  </button>

                  <select
                    value={leg.strikePrice}
                    onChange={(e) => updateLeg(leg.id, { strikePrice: Number(e.target.value) })}
                    className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-[11px]"
                  >
                    {rows.map((r) => (
                      <option key={r.strikePrice} value={r.strikePrice}>
                        {r.strikePrice} {r.isAtm ? '(ATM)' : ''}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() =>
                      updateLeg(leg.id, { optionType: leg.optionType === 'CE' ? 'PE' : 'CE' })
                    }
                    className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 font-mono font-semibold text-[11px]"
                  >
                    {leg.optionType}
                  </button>

                  <input
                    type="number"
                    min={1}
                    max={200}
                    value={leg.lots}
                    onChange={(e) =>
                      updateLeg(leg.id, { lots: Math.max(1, Math.min(200, Number(e.target.value) || 1)) })
                    }
                    aria-label="Lots"
                    className="w-14 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-[11px] text-right"
                  />
                  <span className="text-[11px] text-slate-400">lot</span>

                  <span className="ml-auto font-mono tabular-nums text-[11px] text-slate-700 dark:text-slate-200">
                    LTP ₹{q?.ltp.toFixed(2) ?? '—'}
                  </span>

                  <button
                    type="button"
                    onClick={() => removeLeg(leg.id)}
                    disabled={effectiveLegs.length <= 1}
                    aria-label="Remove leg"
                    className="p-1 text-slate-400 hover:text-red-600 disabled:opacity-30"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>

          {analytics && (
            <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#0E1420] space-y-3 text-xs">
              <div className="flex items-center justify-between font-mono tabular-nums">
                <span className="font-sans text-slate-500">Est. Required Margin</span>
                <span className="font-bold text-slate-900 dark:text-white">
                  ₹{analytics.hedgedMargin.toLocaleString('en-IN')}
                </span>
              </div>
              {analytics.hedged && analytics.marginSavings > 0 && (
                <div className="flex items-center justify-between font-mono tabular-nums text-[11px] text-emerald-700 dark:text-emerald-400">
                  <span className="font-sans">Hedged SPAN Benefit (45% off short legs)</span>
                  <span>
                    Saved ₹{analytics.marginSavings.toLocaleString('en-IN')} vs ₹
                    {analytics.unhedgedMargin.toLocaleString('en-IN')}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between font-mono tabular-nums text-[11px]">
                <span className="font-sans text-slate-500">Available Virtual Cash</span>
                <span>₹{availableBalance.toLocaleString('en-IN')}</span>
              </div>

              {error && (
                <p className="text-[11px] text-red-600 dark:text-red-400">{error}</p>
              )}
              {success && (
                <p className="text-[11px] text-emerald-700 dark:text-emerald-400">{success}</p>
              )}

              <button
                type="button"
                disabled={submitting || (isAuthenticated && analytics.hedgedMargin > availableBalance)}
                onClick={handleExecuteStrategy}
                className="w-full py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold disabled:opacity-40"
              >
                {!isAuthenticated
                  ? 'Sign In to Execute Strategy'
                  : submitting
                    ? 'Executing Multi-Leg Basket...'
                    : `Execute Strategy Basket (${effectiveLegs.length} Legs)`}
              </button>
            </div>
          )}
        </div>

        {/* Combined Payoff Diagram & Greeks */}
        <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
              Combined Expiry Payoff Curve
            </h3>
            {analytics && (
              <span className="font-mono text-[11px] text-slate-500">
                Δ {analytics.netDelta >= 0 ? '+' : ''}
                {analytics.netDelta} · Θ {analytics.netTheta >= 0 ? '+' : ''}
                {analytics.netTheta}
              </span>
            )}
          </div>

          {renderSvg()}

          {analytics && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 font-mono tabular-nums text-[11px]">
              <div>
                <p className="font-sans text-[10px] text-slate-500">Max Profit</p>
                <p className="font-bold text-emerald-600 dark:text-emerald-400">
                  {analytics.uncappedUp
                    ? 'Unlimited'
                    : `+₹${analytics.maxProfit.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`}
                </p>
              </div>
              <div>
                <p className="font-sans text-[10px] text-slate-500">Max Loss</p>
                <p className="font-bold text-red-600 dark:text-red-400">
                  {analytics.uncappedDown
                    ? 'Unlimited'
                    : `₹${analytics.maxLoss.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`}
                </p>
              </div>
              <div>
                <p className="font-sans text-[10px] text-slate-500">Net Premium</p>
                <p
                  className={`font-bold ${
                    analytics.netPremiumFlow >= 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-slate-900 dark:text-white'
                  }`}
                >
                  {analytics.netPremiumFlow >= 0 ? 'Credit ' : 'Debit '}₹
                  {Math.abs(analytics.netPremiumFlow).toLocaleString('en-IN', {
                    maximumFractionDigits: 0,
                  })}
                </p>
              </div>
              <div>
                <p className="font-sans text-[10px] text-slate-500">Breakeven(s)</p>
                <p className="font-bold text-amber-600 dark:text-amber-400">
                  {analytics.breakevens.length > 0
                    ? analytics.breakevens.map((b) => `₹${b.toLocaleString('en-IN')}`).join(', ')
                    : '—'}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
