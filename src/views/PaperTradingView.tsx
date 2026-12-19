import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Banknote,
  CheckCircle2,
  History,
  Info,
  Layers,
  Minus,
  Pause,
  Play,
  Plus,
  Search,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useMarketTicks, type MarketTicksResponse } from '../hooks/useMarketTicks.ts';
import { useSplashRevealKey } from '../hooks/useSplashRevealKey.ts';
import { authFetch } from '../lib/firebase.ts';
import { FinancialChart } from '../components/FinancialChart.tsx';
import { FnOStrategyBuilder } from '../components/FnOStrategyBuilder.tsx';
import { FuturesChainPanel } from '../components/FuturesChainPanel.tsx';
import { AddVirtualFundsModal } from '../components/AddVirtualFundsModal.tsx';
import { CompanyLogo } from '../components/CompanyLogo.tsx';
import {
  MarketDepthModal,
  type MarketDepthTarget,
} from '../components/MarketDepthModal.tsx';
import {
  calculateEquityCharges,
  calculateOptionCharges,
  type EquityOrderType,
  type EquityProductType,
} from '../lib/charges.ts';
import { playSound } from '../lib/soundEngine.ts';
import type {
  AppSection,
  OhlcBar,
  OptionChainResponse,
  PaperFuturesHoldingRecord,
  PaperHoldingRecord,
  PaperOptionHoldingRecord,
  PaperOptionOrderRecord,
  PaperOrderRecord,
  VirtualWalletSummary,
  VirtualWalletTopupRecord,
} from '../types/domain.ts';

interface PaperQuoteItem {
  symbol: string;
  companyName: string;
  exchanges: Array<'NSE' | 'BSE'>;
  sector: string;
  marketCapCategory?: string;
  price: number;
  changePercent: number;
  volume: number;
  week52High: number;
  week52Low: number;
  priceSource: 'DEMO DATA' | 'DELAYED' | 'LIVE';
  asOf: string;
}

interface PaperTradingViewProps {
  initialSymbol?: string | null;
  onNavigate: (section: AppSection) => void;
  onSelectStock: (symbol: string) => void;
  onRequireAuth: () => void;
}

type TerminalSegment = 'EQUITIES' | 'OPTIONS' | 'STRATEGY' | 'FUTURES';
type DockTab = 'holdings' | 'orders' | 'fundamentals';
type OptionDockTab = 'positions' | 'orders';

export const PaperTradingView: React.FC<PaperTradingViewProps> = ({
  initialSymbol,
  onNavigate,
  onSelectStock,
  onRequireAuth,
}) => {
  const { firebaseUser, sandboxMode } = useAuth();
  const splashRevealKey = useSplashRevealKey();
  const [segment, setSegment] = useState<TerminalSegment>('EQUITIES');
  const [addFundsOpen, setAddFundsOpen] = useState(false);
  const [depthTarget, setDepthTarget] = useState<MarketDepthTarget | null>(null);

  // Shared virtual wallet + holdings + topups
  const [wallet, setWallet] = useState<VirtualWalletSummary | null>(null);
  const [holdings, setHoldings] = useState<PaperHoldingRecord[]>([]);
  const [recentOrders, setRecentOrders] = useState<PaperOrderRecord[]>([]);
  const [optionHoldings, setOptionHoldings] = useState<PaperOptionHoldingRecord[]>([]);
  const [futuresHoldings, setFuturesHoldings] = useState<PaperFuturesHoldingRecord[]>([]);
  const [optionOrders, setOptionOrders] = useState<PaperOptionOrderRecord[]>([]);
  const [recentTopUps, setRecentTopUps] = useState<VirtualWalletTopupRecord[]>([]);

  // Equity marketwatch & chart (plus optional 2-chart split view)
  const [quotes, setQuotes] = useState<PaperQuoteItem[]>([]);
  const [selectedSymbol, setSelectedSymbol] = useState<string>(initialSymbol || 'RELIANCE');
  const [splitChartEnabled, setSplitChartEnabled] = useState(false);
  const [secondarySymbol, setSecondarySymbol] = useState<string>('TCS');
  const [secondaryHistory, setSecondaryHistory] = useState<OhlcBar[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [watchlistFilter, setWatchlistFilter] = useState<'ALL' | 'GAINERS' | 'LOSERS'>('ALL');
  const [history, setHistory] = useState<OhlcBar[]>([]);
  const [loading, setLoading] = useState(true);
  const [dockTab, setDockTab] = useState<DockTab>('holdings');

  // Equity order ticket state
  const [side, setSide] = useState<'BUY' | 'SELL'>('BUY');
  const [exchange, setExchange] = useState<'NSE' | 'BSE'>('NSE');
  const [productType, setProductType] = useState<EquityProductType>('CNC');
  const [orderType, setOrderType] = useState<EquityOrderType>('MARKET');
  const [limitPriceInput, setLimitPriceInput] = useState('');
  const [triggerPriceInput, setTriggerPriceInput] = useState('');
  const [targetPriceInput, setTargetPriceInput] = useState('');
  const [showChargeDetails, setShowChargeDetails] = useState(false);
  const [confirmResetWallet, setConfirmResetWallet] = useState(false);
  const [quantityInput, setQuantityInput] = useState('5');
  const [notes, setNotes] = useState('');
  const [confirmStep, setConfirmStep] = useState(false);

  // Options Chain & F&O order state
  const [optionChain, setOptionChain] = useState<OptionChainResponse | null>(null);
  const [optionUnderlying, setOptionUnderlying] = useState<string>('NIFTY');
  const [optionExpiry, setOptionExpiry] = useState<string>('');
  const [optionChainLoading, setOptionChainLoading] = useState(false);
  const [selectedStrike, setSelectedStrike] = useState<number | null>(null);
  const [selectedOptionType, setSelectedOptionType] = useState<'CE' | 'PE'>('CE');
  const [optSide, setOptSide] = useState<'BUY' | 'SELL'>('BUY');
  const [optLotsInput, setOptLotsInput] = useState('1');
  const [optNotes, setOptNotes] = useState('');
  const [optConfirmStep, setOptConfirmStep] = useState(false);
  const [optionDockTab, setOptionDockTab] = useState<OptionDockTab>('positions');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [liveFeedActive, setLiveFeedActive] = useState(true);
  const [flashMap, setFlashMap] = useState<Record<string, 'UP' | 'DOWN'>>({});

  useEffect(() => {
    if (initialSymbol) {
      setSelectedSymbol(initialSymbol.toUpperCase());
      setConfirmStep(false);
    }
  }, [initialSymbol]);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    try {
      const qRes = await fetch('/api/paper/quotes');
      if (qRes.ok) {
        const qData = await qRes.json();
        setQuotes(qData.quotes || []);
      }

      if (firebaseUser) {
        const [pfRes, ordRes, optOrdRes] = await Promise.all([
          authFetch('/api/paper/portfolio'),
          authFetch('/api/paper/orders'),
          authFetch('/api/paper/options/orders'),
        ]);
        if (pfRes.ok) {
          const pfData = await pfRes.json();
          setWallet(pfData.wallet || null);
          setHoldings(pfData.holdings || []);
          setOptionHoldings(pfData.optionHoldings || []);
          setFuturesHoldings(pfData.futuresHoldings || []);
          setRecentTopUps(pfData.recentTopUps || []);
        }
        if (ordRes.ok) {
          const ordData = await ordRes.json();
          setRecentOrders((ordData.orders || []).slice(0, 12));
        }
        if (optOrdRes.ok) {
          const optOrdData = await optOrdRes.json();
          setOptionOrders((optOrdData.orders || []).slice(0, 15));
        }
      }
    } catch {
      setError('Unable to load paper trading desk.');
    } finally {
      setLoading(false);
    }
  }, [firebaseUser]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  // Fetch secondary chart history when split layout is enabled
  useEffect(() => {
    if (!splitChartEnabled) return;
    let active = true;
    fetch(`/api/market/stocks/${encodeURIComponent(secondarySymbol)}?sandbox=true`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d?.history) setSecondaryHistory(d.history);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [splitChartEnabled, secondarySymbol]);

  // Fetch equity OHLC history
  useEffect(() => {
    let active = true;
    fetch(`/api/paper/quotes/${encodeURIComponent(selectedSymbol)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d?.history) {
          setHistory(d.history);
        } else if (active) {
          setHistory([]);
        }
      })
      .catch(() => {
        if (active) setHistory([]);
      });
    return () => {
      active = false;
    };
  }, [selectedSymbol]);

  // Fetch Option Chain whenever underlying or expiry changes
  const loadOptionChain = useCallback(async (underlying: string, expiry?: string) => {
    setOptionChainLoading(true);
    try {
      const params = new URLSearchParams({ underlying });
      if (expiry) params.set('expiry', expiry);
      const res = await fetch(`/api/paper/options/chain?${params.toString()}`);
      if (!res.ok) return;
      const data: OptionChainResponse = await res.json();
      setOptionChain(data);
      setOptionExpiry(data.activeExpiry);
      setSelectedStrike((prev) => {
        if (prev && data.rows.some((r) => r.strikePrice === prev)) return prev;
        return data.underlying.atmStrike;
      });
    } catch {
      setError('Unable to load option chain.');
    } finally {
      setOptionChainLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOptionChain(optionUnderlying, optionExpiry || undefined);
  }, [optionUnderlying, optionExpiry, loadOptionChain]);

  // Apply continuous live simulated market ticks (2s interval)
  const handleMarketTick = useCallback(
    (snap: MarketTicksResponse) => {
      const nextFlash: Record<string, 'UP' | 'DOWN'> = {};

      setQuotes((prev) => {
        if (!prev.length) return prev;
        let changed = false;
        const updated = prev.map((q) => {
          const t = snap.equities[q.symbol];
          if (!t) return q;
          if (t.price !== q.price) {
            nextFlash[q.symbol] = t.price > q.price ? 'UP' : 'DOWN';
            changed = true;
          }
          if (
            t.price === q.price &&
            t.changePct === q.changePercent &&
            t.volume === q.volume
          ) {
            return q;
          }
          changed = true;
          return {
            ...q,
            price: t.price,
            changePercent: t.changePct,
            volume: t.volume,
            week52High: Math.max(q.week52High, t.price),
            week52Low: Math.min(q.week52Low, t.price),
            asOf: snap.lastTickAt,
          };
        });
        return changed ? updated : prev;
      });

      const activeTick = snap.equities[selectedSymbol];
      if (activeTick) {
        setHistory((prev) => {
          if (!prev.length) return prev;
          const last = prev[prev.length - 1]!;
          if (last.close === activeTick.price) return prev;
          const next = [...prev];
          next[next.length - 1] = {
            ...last,
            close: activeTick.price,
            high: Math.max(last.high, activeTick.price),
            low: Math.min(last.low, activeTick.price),
            volume: Math.max(last.volume, activeTick.volume),
          };
          return next;
        });
      }

      if (splitChartEnabled) {
        const secTick = snap.equities[secondarySymbol];
        if (secTick) {
          setSecondaryHistory((prev) => {
            if (!prev.length) return prev;
            const last = prev[prev.length - 1]!;
            if (last.close === secTick.price) return prev;
            const next = [...prev];
            next[next.length - 1] = {
              ...last,
              close: secTick.price,
              high: Math.max(last.high, secTick.price),
              low: Math.min(last.low, secTick.price),
            };
            return next;
          });
        }
      }

      if (Object.keys(nextFlash).length > 0) {
        setFlashMap((prev) => ({ ...prev, ...nextFlash }));
        window.setTimeout(() => {
          setFlashMap((prev) => {
            const copy = { ...prev };
            for (const sym of Object.keys(nextFlash)) {
              if (copy[sym] === nextFlash[sym]) delete copy[sym];
            }
            return copy;
          });
        }, 650);
      }
    },
    [selectedSymbol, secondarySymbol, splitChartEnabled],
  );

  useMarketTicks(liveFeedActive, handleMarketTick, 1000);

  // Periodically refresh live MTM P&L + auto-filled pending orders silently
  useEffect(() => {
    if (!liveFeedActive || !firebaseUser) return;
    const timer = window.setInterval(async () => {
      try {
        const pfRes = await authFetch('/api/paper/portfolio');
        if (!pfRes.ok) return;
        const pfData = await pfRes.json();
        setWallet(pfData.wallet || null);
        setHoldings(pfData.holdings || []);
        setOptionHoldings(pfData.optionHoldings || []);
        setFuturesHoldings(pfData.futuresHoldings || []);
        if (pfData.autoFilledCount && pfData.autoFilledCount > 0) {
          playSound('pendingFilled');
          setFeedback(
            `${pfData.autoFilledCount} resting pending order${pfData.autoFilledCount > 1 ? 's' : ''} automatically filled at live simulated price.`,
          );
          const ordRes = await authFetch('/api/paper/orders');
          if (ordRes.ok) {
            const ordData = await ordRes.json();
            setRecentOrders((ordData.orders || []).slice(0, 12));
          }
        }
      } catch {
        // Ignore silent polling errors
      }
    }, 4000);
    return () => window.clearInterval(timer);
  }, [liveFeedActive, firebaseUser]);

  // Keep option chain premiums & Greeks synced with ticking spot price
  useEffect(() => {
    if (!liveFeedActive || (segment !== 'OPTIONS' && segment !== 'STRATEGY')) return;
    const timer = window.setInterval(async () => {
      try {
        const params = new URLSearchParams({ underlying: optionUnderlying });
        if (optionExpiry) params.set('expiry', optionExpiry);
        const res = await fetch(`/api/paper/options/chain?${params.toString()}`, {
          cache: 'no-store',
        });
        if (!res.ok) return;
        const data: OptionChainResponse = await res.json();
        setOptionChain(data);
      } catch {
        // Ignore silent polling errors
      }
    }, 4000);
    return () => window.clearInterval(timer);
  }, [liveFeedActive, segment, optionUnderlying, optionExpiry]);

  const activeQuote = useMemo(
    () => quotes.find((q) => q.symbol === selectedSymbol) || quotes[0] || null,
    [quotes, selectedSymbol],
  );

  const filteredQuotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return quotes.filter((item) => {
      const matchesSearch =
        !q ||
        item.symbol.toLowerCase().includes(q) ||
        item.companyName.toLowerCase().includes(q) ||
        item.sector.toLowerCase().includes(q);
      if (!matchesSearch) return false;
      if (watchlistFilter === 'GAINERS') return item.changePercent >= 0;
      if (watchlistFilter === 'LOSERS') return item.changePercent < 0;
      return true;
    });
  }, [quotes, searchQuery, watchlistFilter]);

  const activeHolding = useMemo(
    () =>
      holdings.find(
        (h) => h.symbol === (activeQuote?.symbol || selectedSymbol) && h.exchange === exchange,
      ) || null,
    [holdings, activeQuote, selectedSymbol, exchange],
  );

  const qty = Math.max(0, Math.floor(Number(quantityInput) || 0));
  const unitPrice = activeQuote?.price ?? 0;
  const parsedLimit = Number(limitPriceInput) > 0 ? Number(limitPriceInput) : null;
  const parsedTrigger = Number(triggerPriceInput) > 0 ? Number(triggerPriceInput) : null;
  const parsedTarget = Number(targetPriceInput) > 0 ? Number(targetPriceInput) : null;
  const effectivePrice =
    (orderType === 'LIMIT' || orderType === 'SL') && parsedLimit
      ? parsedLimit
      : orderType === 'SL-M' && parsedTrigger
        ? parsedTrigger
        : unitPrice;
  const orderValue = Number((qty * effectivePrice).toFixed(2));
  const equityCharges = useMemo(
    () =>
      calculateEquityCharges({
        side,
        productType,
        quantity: qty,
        price: effectivePrice,
      }),
    [side, productType, qty, effectivePrice],
  );
  const availableBalance = wallet?.availableBalance ?? 1_000_000;
  const maxAffordableQty = effectivePrice > 0 ? Math.floor(availableBalance / effectivePrice) : 0;
  const ownedQty = activeHolding ? Math.floor(activeHolding.quantity) : 0;

  const missingLimit = (orderType === 'LIMIT' || orderType === 'SL') && !parsedLimit;
  const missingTrigger = (orderType === 'SL' || orderType === 'SL-M') && !parsedTrigger;
  const hasValidQty = Number.isInteger(qty) && qty > 0;
  const insufficientFunds = side === 'BUY' && orderValue + equityCharges.totalCharges > availableBalance;
  const insufficientShares = side === 'SELL' && qty > ownedQty;
  const canPreview = Boolean(
    firebaseUser &&
      activeQuote &&
      hasValidQty &&
      !missingLimit &&
      !missingTrigger &&
      !insufficientFunds &&
      !insufficientShares,
  );

  const range52Pct = useMemo(() => {
    if (!activeQuote || activeQuote.week52High <= activeQuote.week52Low) return 50;
    const raw =
      ((activeQuote.price - activeQuote.week52Low) /
        (activeQuote.week52High - activeQuote.week52Low)) *
      100;
    return Math.min(100, Math.max(0, raw));
  }, [activeQuote]);

  // Options derived selection & margin estimation
  const activeOptionRow = useMemo(() => {
    if (!optionChain) return null;
    return (
      optionChain.rows.find((r) => r.strikePrice === selectedStrike) ||
      optionChain.rows.find((r) => r.isAtm) ||
      optionChain.rows[0] ||
      null
    );
  }, [optionChain, selectedStrike]);

  const activeOptionQuote = useMemo(() => {
    if (!activeOptionRow) return null;
    return selectedOptionType === 'CE' ? activeOptionRow.ce : activeOptionRow.pe;
  }, [activeOptionRow, selectedOptionType]);

  const optLots = Math.max(0, Math.floor(Number(optLotsInput) || 0));
  const lotSize = optionChain?.underlying.lotSize ?? 75;
  const optTotalQty = optLots * lotSize;
  const optLtp = activeOptionQuote?.ltp ?? 0;
  const optMarginPerLot = activeOptionQuote?.marginPerLot ?? 0;
  const optPremiumValue = Number((optTotalQty * optLtp).toFixed(2));
  const optionCharges = useMemo(
    () =>
      calculateOptionCharges({
        side: optSide,
        quantity: optTotalQty,
        premium: optLtp,
      }),
    [optSide, optTotalQty, optLtp],
  );

  const existingContractPosition = useMemo(() => {
    if (!activeOptionQuote) return null;
    return (
      optionHoldings.find((p) => p.contractSymbol === activeOptionQuote.contractSymbol) || null
    );
  }, [optionHoldings, activeOptionQuote]);

  const estimatedOptionMarginOrCost = useMemo(() => {
    if (!activeOptionQuote || optLots <= 0) return { cashImpact: 0, label: 'Order Cost' };

    const curQty = existingContractPosition?.quantity ?? 0;
    if (optSide === 'BUY') {
      if (curQty >= 0) {
        return { cashImpact: -optPremiumValue, label: 'Premium Required' };
      }
      const coverQty = Math.min(optTotalQty, Math.abs(curQty));
      const newLongQty = Math.max(0, optTotalQty - coverQty);
      const releasedMargin =
        existingContractPosition && Math.abs(curQty) > 0
          ? existingContractPosition.marginBlocked * (coverQty / Math.abs(curQty))
          : 0;
      const buybackPnl = existingContractPosition
        ? (existingContractPosition.avgPrice - optLtp) * coverQty
        : 0;
      const cashDelta = releasedMargin + buybackPnl - newLongQty * optLtp;
      return {
        cashImpact: Number(cashDelta.toFixed(2)),
        label: newLongQty > 0 ? 'Net Cash Impact (Cover + Long)' : 'Margin Released + P&L',
      };
    } else {
      if (curQty <= 0) {
        return {
          cashImpact: -Number((optLots * optMarginPerLot).toFixed(2)),
          label: 'Collateral Margin Required',
        };
      }
      const closeQty = Math.min(optTotalQty, curQty);
      const newShortQty = Math.max(0, optTotalQty - closeQty);
      const newShortLots = newShortQty / lotSize;
      const cashDelta = closeQty * optLtp - newShortLots * optMarginPerLot;
      return {
        cashImpact: Number(cashDelta.toFixed(2)),
        label: newShortQty > 0 ? 'Net Margin (Exit + Short)' : 'Estimated Premium Credit',
      };
    }
  }, [
    activeOptionQuote,
    optLots,
    optSide,
    optPremiumValue,
    optTotalQty,
    optLtp,
    optMarginPerLot,
    lotSize,
    existingContractPosition,
  ]);

  const optInsufficientFunds =
    estimatedOptionMarginOrCost.cashImpact < 0 &&
    Math.abs(estimatedOptionMarginOrCost.cashImpact) > availableBalance;
  const canPreviewOption = Boolean(
    firebaseUser && activeOptionQuote && optLots > 0 && optLots <= 500 && !optInsufficientFunds,
  );

  const handleSelectInstrument = (symbol: string, targetSide?: 'BUY' | 'SELL') => {
    setSelectedSymbol(symbol);
    if (targetSide) setSide(targetSide);
    setConfirmStep(false);
    setError(null);
  };

  const handleSelectOptionContract = (
    strikePrice: number,
    optionType: 'CE' | 'PE',
    targetSide: 'BUY' | 'SELL',
  ) => {
    setSelectedStrike(strikePrice);
    setSelectedOptionType(optionType);
    setOptSide(targetSide);
    setOptConfirmStep(false);
    setError(null);
  };

  const applyAllocationPct = (pct: number) => {
    if (side === 'BUY') {
      const targetQty = Math.max(1, Math.floor((maxAffordableQty * pct) / 100));
      setQuantityInput(String(Math.min(maxAffordableQty, targetQty)));
    } else if (ownedQty > 0) {
      const targetQty = Math.max(1, Math.floor((ownedQty * pct) / 100));
      setQuantityInput(String(Math.min(ownedQty, targetQty)));
    }
    setConfirmStep(false);
  };

  const handleConfirmOrder = async () => {
    if (!firebaseUser) {
      onRequireAuth();
      return;
    }
    if (!activeQuote || !canPreview) return;

    setSubmitting(true);
    setError(null);
    setFeedback(null);

    try {
      const res = await authFetch('/api/paper/orders', {
        method: 'POST',
        body: JSON.stringify({
          symbol: activeQuote.symbol,
          exchange,
          side,
          quantity: qty,
          orderType,
          productType,
          limitPrice: orderType === 'LIMIT' || orderType === 'SL' ? parsedLimit : null,
          triggerPrice: orderType === 'SL' || orderType === 'SL-M' ? parsedTrigger : null,
          targetPrice: parsedTarget,
          notes: notes.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        playSound('orderRejected');
        setError(data.error || 'Virtual order rejected.');
        setConfirmStep(false);
        return;
      }

      setWallet(data.wallet);
      setHoldings(data.holdings || []);
      if (data.optionHoldings) setOptionHoldings(data.optionHoldings);
      setNotes('');
      setConfirmStep(false);
      const placedOrder = data.order as PaperOrderRecord | undefined;
      if (placedOrder?.status === 'PENDING') {
        playSound('orderPlaced');
      } else if (placedOrder?.realizedPnl && placedOrder.realizedPnl > 0) {
        playSound('profitGain');
      } else if (placedOrder?.realizedPnl && placedOrder.realizedPnl < 0) {
        playSound('lossExit');
      } else {
        playSound(side === 'BUY' ? 'buyFill' : 'sellFill');
      }
      setFeedback(
        placedOrder?.status === 'PENDING'
          ? `Pending ${orderType} ${side} order queued for ${qty} ${activeQuote.symbol} (${productType}) @ ₹${effectivePrice.toLocaleString('en-IN')}. Use the Orders tab to simulate fill or cancel.`
          : `Virtual ${side} order executed: ${qty} ${activeQuote.symbol} (${exchange}, ${productType}) at ₹${(placedOrder?.executionPrice ?? unitPrice).toLocaleString('en-IN')} · Charges ₹${(placedOrder?.charges ?? 0).toFixed(2)}.`,
      );

      const ordRes = await authFetch('/api/paper/orders');
      if (ordRes.ok) {
        const ordData = await ordRes.json();
        setRecentOrders((ordData.orders || []).slice(0, 20));
      }
    } catch {
      playSound('orderRejected');
      setError('Network error while executing virtual order.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePendingAction = async (orderId: number, action: 'execute' | 'cancel') => {
    setError(null);
    setFeedback(null);
    const res = await authFetch(`/api/paper/orders/${orderId}/${action}`, { method: 'POST' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      playSound('orderRejected');
      setError(data.error || `Could not ${action} order.`);
      return;
    }
    playSound(action === 'cancel' ? 'orderCancelled' : 'pendingFilled');
    setFeedback(
      action === 'cancel'
        ? `Pending order #${orderId} cancelled.`
        : `Pending order #${orderId} executed at current market price.`,
    );
    await loadWorkspace();
  };

  const handleResetOwnWallet = async () => {
    setError(null);
    setFeedback(null);
    const res = await authFetch('/api/paper/wallet/reset', { method: 'POST' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      playSound('orderRejected');
      setError(data.error || 'Could not reset virtual wallet.');
      return;
    }
    playSound('orderCancelled');
    setConfirmResetWallet(false);
    setFeedback(
      `Virtual portfolio reset to ₹${Number(data.startingCapital).toLocaleString('en-IN')} starting capital.`,
    );
    await loadWorkspace();
  };

  const handleConfirmOptionOrder = async () => {
    if (!firebaseUser) {
      onRequireAuth();
      return;
    }
    if (!optionChain || !activeOptionRow || !activeOptionQuote || !canPreviewOption) return;

    setSubmitting(true);
    setError(null);
    setFeedback(null);

    try {
      const res = await authFetch('/api/paper/options/orders', {
        method: 'POST',
        body: JSON.stringify({
          underlying: optionChain.underlying.symbol,
          expiry: optionChain.activeExpiry,
          strikePrice: activeOptionRow.strikePrice,
          optionType: selectedOptionType,
          side: optSide,
          lots: optLots,
          notes: optNotes.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        playSound('orderRejected');
        setError(data.error || 'Virtual option order rejected.');
        setOptConfirmStep(false);
        return;
      }

      setWallet(data.wallet);
      setHoldings(data.holdings || []);
      setOptionHoldings(data.optionHoldings || []);
      if (data.recentTopUps) setRecentTopUps(data.recentTopUps);
      setOptNotes('');
      setOptConfirmStep(false);
      playSound(optSide === 'BUY' ? 'buyFill' : 'sellFill');
      setFeedback(
        `Virtual Option ${optSide} executed: ${optLots} lot(s) (${optTotalQty} qty) of ${activeOptionQuote.contractSymbol} at ₹${optLtp.toLocaleString('en-IN')} (${optionChain.priceSource}).`,
      );

      const optOrdRes = await authFetch('/api/paper/options/orders');
      if (optOrdRes.ok) {
        const optOrdData = await optOrdRes.json();
        setOptionOrders((optOrdData.orders || []).slice(0, 15));
      }
    } catch {
      playSound('orderRejected');
      setError('Network error while executing virtual option order.');
    } finally {
      setSubmitting(false);
    }
  };

  const openPositionsCount = holdings.length + optionHoldings.length;

  return (
    <div className="space-y-4">
      {/* Terminal Top Header + Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Paper Trading Terminal
          </h1>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Practice Equities (NSE/BSE) &amp; NFO Options with fake INR funds ·{' '}
            <span className="font-mono font-semibold text-amber-700 dark:text-amber-400">
              {segment === 'OPTIONS'
                ? optionChain?.priceSource || 'DEMO DATA'
                : activeQuote?.priceSource || 'DEMO DATA'}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Equities vs Options Segmented Toggle */}
          <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs font-semibold">
            <button
              type="button"
              onClick={() => {
                playSound('uiClick');
                setSegment('EQUITIES');
                setError(null);
              }}
              className={`px-3 py-1.5 rounded-md whitespace-nowrap transition-colors ${
                segment === 'EQUITIES'
                  ? 'bg-white dark:bg-[#0B0F17] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Equities (NSE/BSE)
            </button>
            <button
              type="button"
              onClick={() => {
                playSound('uiClick');
                setSegment('OPTIONS');
                setError(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md whitespace-nowrap transition-colors ${
                segment === 'OPTIONS'
                  ? 'bg-blue-700 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Options</span>
            </button>
            <button
              type="button"
              onClick={() => {
                playSound('uiClick');
                setSegment('STRATEGY');
                setError(null);
              }}
              className={`px-3 py-1.5 rounded-md whitespace-nowrap transition-colors ${
                segment === 'STRATEGY'
                  ? 'bg-blue-700 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Strategy Builder
            </button>
            <button
              type="button"
              onClick={() => {
                playSound('uiClick');
                setSegment('FUTURES');
                setError(null);
              }}
              className={`px-3 py-1.5 rounded-md whitespace-nowrap transition-colors ${
                segment === 'FUTURES'
                  ? 'bg-blue-700 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Futures
            </button>
          </div>

          <button
            type="button"
            onClick={() => setLiveFeedActive((v) => !v)}
            title={liveFeedActive ? 'Pause live simulated ticks' : 'Resume live simulated ticks'}
            className={`inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
              liveFeedActive
                ? 'border-emerald-300 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400'
            }`}
          >
            {liveFeedActive ? (
              <>
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <Pause className="w-3 h-3" />
                <span>Live Sim</span>
              </>
            ) : (
              <>
                <Play className="w-3 h-3" />
                <span>Paused</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => (firebaseUser ? setAddFundsOpen(true) : onRequireAuth())}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap shrink-0"
          >
            <Banknote className="w-3.5 h-3.5" />
            <span>+ Add Virtual Money</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('portfolio')}
            className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold whitespace-nowrap shrink-0"
          >
            My Portfolio
          </button>
          <button
            type="button"
            onClick={() => onNavigate('trading-history')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold whitespace-nowrap shrink-0"
          >
            <History className="w-3.5 h-3.5" />
            <span>Order Book</span>
          </button>
        </div>
      </div>

      {/* Compact Kite-style Funds & Margin Bar */}
      {firebaseUser ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800 font-mono tabular-nums">
          <div className="px-4 py-3">
            <div className="flex items-center justify-between font-sans text-[11px] text-slate-500 dark:text-slate-400">
              <span>Available Margin (Practice Cash)</span>
              <Wallet className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            </div>
            <div className="mt-1 flex items-center justify-between gap-2">
              <p className="text-lg font-bold text-slate-900 dark:text-white">
                ₹
                {(wallet?.availableBalance ?? 1_000_000).toLocaleString('en-IN', {
                  maximumFractionDigits: 2,
                })}
              </p>
              <button
                type="button"
                onClick={() => setAddFundsOpen(true)}
                className="font-sans text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0"
              >
                + Add ₹
              </button>
            </div>
          </div>

          <div className="px-4 py-3">
            <p className="font-sans text-[11px] text-slate-500 dark:text-slate-400">
              Used Margin &amp; Invested
            </p>
            <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white">
              ₹
              {(wallet?.investedAmount ?? 0).toLocaleString('en-IN', {
                maximumFractionDigits: 2,
              })}
            </p>
            {(wallet?.optionsMarginUsed ?? 0) > 0 && (
              <p className="font-sans text-[10px] text-slate-500">
                Includes ₹{(wallet?.optionsMarginUsed ?? 0).toLocaleString('en-IN')} F&amp;O margin
              </p>
            )}
          </div>

          <div className="px-4 py-3">
            <p className="font-sans text-[11px] text-slate-500 dark:text-slate-400">
              Account Equity ({openPositionsCount} positions)
            </p>
            <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white">
              ₹
              {(wallet?.totalEquityValue ?? 1_000_000).toLocaleString('en-IN', {
                maximumFractionDigits: 2,
              })}
            </p>
          </div>

          <div className="px-4 py-3">
            <p className="font-sans text-[11px] text-slate-500 dark:text-slate-400">
              Net Virtual P&amp;L
            </p>
            <p className="mt-1 text-lg font-bold">
              <span
                className={
                  (wallet?.totalPnl ?? 0) >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-red-600 dark:text-red-400'
                }
              >
                {(wallet?.totalPnl ?? 0) >= 0 ? '+' : ''}₹
                {(wallet?.totalPnl ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}{' '}
                <span className="text-xs font-semibold">
                  ({(wallet?.totalReturnPct ?? 0) >= 0 ? '+' : ''}
                  {(wallet?.totalReturnPct ?? 0).toFixed(2)}%)
                </span>
              </span>
            </p>
            <div className="mt-1 font-sans">
              {!confirmResetWallet ? (
                <button
                  type="button"
                  onClick={() => setConfirmResetWallet(true)}
                  className="text-[10px] font-medium text-slate-400 hover:text-red-600 dark:hover:text-red-400"
                >
                  Reset Wallet
                </button>
              ) : (
                <span className="inline-flex items-center gap-2 text-[10px]">
                  <button
                    type="button"
                    onClick={handleResetOwnWallet}
                    className="font-semibold text-red-600 dark:text-red-400 hover:underline"
                  >
                    Confirm Reset
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmResetWallet(false)}
                    className="text-slate-500 hover:underline"
                  >
                    Cancel
                  </button>
                </span>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Unlock Your ₹10,00,000+ Virtual Trading Wallet (Equities &amp; Options)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Sign in to place virtual stock &amp; F&amp;O options orders, add fake practice funds
              anytime, and track realized/unrealized P&amp;L in DEMO mode.
            </p>
          </div>
          <button
            type="button"
            onClick={onRequireAuth}
            className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold whitespace-nowrap shrink-0"
          >
            Sign In to Paper Trade
          </button>
        </div>
      )}

      {error && (
        <div className="p-3 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}
      {feedback && (
        <div className="p-3 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {segment === 'EQUITIES' ? (
        /* 3-Pane Brokerage Equity Terminal Grid */
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
          {/* LEFT PANE: Marketwatch Sidebar */}
          <aside className="xl:col-span-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden flex flex-col xl:max-h-[780px]">
            <div className="p-3 border-b border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-xs font-bold text-slate-900 dark:text-white">
                  NSE / BSE Marketwatch
                </h2>
                <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                  {filteredQuotes.length} stocks
                </span>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search symbol or sector..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-3 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800/80 text-[11px] font-semibold">
                {(['ALL', 'GAINERS', 'LOSERS'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setWatchlistFilter(tab)}
                    className={`py-1 rounded-md transition-colors whitespace-nowrap ${
                      watchlistFilter === tab
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {tab === 'ALL' ? 'All' : tab === 'GAINERS' ? 'Gainers' : 'Losers'}
                  </button>
                ))}
              </div>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800/80 overflow-y-auto terminal-scroll max-h-80 xl:max-h-none xl:flex-1">
              {loading ? (
                <div className="p-5 text-xs text-slate-500">Loading marketwatch...</div>
              ) : filteredQuotes.length === 0 ? (
                <div className="p-5 text-xs text-slate-500">No matching symbols.</div>
              ) : (
                filteredQuotes.map((q) => {
                  const selected = q.symbol === activeQuote?.symbol;
                  const pos = q.changePercent >= 0;
                  return (
                    <div
                      key={q.symbol}
                      className={`group px-3 py-2.5 flex items-center justify-between gap-2 transition-colors ${
                        selected
                          ? 'bg-blue-50/80 dark:bg-blue-950/35'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleSelectInstrument(q.symbol)}
                        className="min-w-0 flex-1 text-left flex items-center gap-2"
                      >
                        <CompanyLogo symbol={q.symbol} companyName={q.companyName} size="sm" />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-xs font-bold text-slate-900 dark:text-white truncate">
                              {q.symbol}
                            </span>
                            <span className="text-[10px] font-mono text-slate-400">
                              {q.exchanges[0]}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {q.companyName}
                          </p>
                        </div>
                      </button>

                      {/* Quick B / S / Depth buttons (Zerodha Kite hover pattern) */}
                      <div className="flex items-center gap-1 shrink-0">
                        <div className="hidden group-hover:flex items-center gap-1 mr-1">
                          <button
                            type="button"
                            onClick={() => handleSelectInstrument(q.symbol, 'BUY')}
                            title={`Buy ${q.symbol}`}
                            className="w-6 h-6 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-mono text-[11px] font-bold"
                          >
                            B
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSelectInstrument(q.symbol, 'SELL')}
                            title={`Sell ${q.symbol}`}
                            className="w-6 h-6 rounded bg-red-600 hover:bg-red-700 text-white font-mono text-[11px] font-bold"
                          >
                            S
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDepthTarget({ kind: 'EQUITY', symbol: q.symbol, exchange })
                            }
                            title={`Market Depth (${q.symbol})`}
                            aria-label={`Open 5-level market depth for ${q.symbol}`}
                            className="w-6 h-6 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center"
                          >
                            <Layers className="w-3 h-3" />
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleSelectInstrument(q.symbol)}
                          className={`text-right font-mono tabular-nums px-1.5 py-0.5 rounded transition-colors duration-300 ${
                            flashMap[q.symbol] === 'UP'
                              ? 'bg-emerald-100/90 dark:bg-emerald-900/40'
                              : flashMap[q.symbol] === 'DOWN'
                                ? 'bg-red-100/90 dark:bg-red-900/40'
                                : ''
                          }`}
                        >
                          <p className="text-xs font-semibold text-slate-900 dark:text-white">
                            ₹{q.price.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </p>
                          <p
                            className={`text-[11px] font-medium ${
                              pos
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-red-600 dark:text-red-400'
                            }`}
                          >
                            {pos ? '+' : ''}
                            {q.changePercent.toFixed(2)}%
                          </p>
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </aside>

          {/* CENTER PANE: Instrument Header + Candlestick Chart + Holdings/Order Dock */}
          <div className="xl:col-span-6 space-y-4 min-w-0">
            {activeQuote && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 flex items-center gap-3">
                    <CompanyLogo symbol={activeQuote.symbol} companyName={activeQuote.companyName} size="lg" />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-mono font-bold text-slate-900 dark:text-white">
                          {activeQuote.symbol}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">{exchange}</span>
                        <span aria-hidden="true">·</span>
                        <span>{activeQuote.sector}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono font-semibold text-amber-700 dark:text-amber-400">
                          {activeQuote.priceSource}
                        </span>
                      </div>
                      <h2 className="mt-1 font-display text-lg font-bold text-slate-900 dark:text-white truncate">
                        {activeQuote.companyName}
                      </h2>
                    </div>
                  </div>

                  <div className="text-right font-mono tabular-nums shrink-0">
                    <div className="flex items-baseline justify-end gap-2">
                      <span
                        className={`text-2xl font-bold px-1.5 py-0.5 rounded transition-colors duration-300 ${
                          flashMap[activeQuote.symbol] === 'UP'
                            ? 'bg-emerald-100/80 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300'
                            : flashMap[activeQuote.symbol] === 'DOWN'
                              ? 'bg-red-100/80 dark:bg-red-900/40 text-red-700 dark:text-red-300'
                              : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        ₹{activeQuote.price.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                      <span
                        className={`inline-flex items-center gap-0.5 text-xs font-semibold ${
                          activeQuote.changePercent >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        {activeQuote.changePercent >= 0 ? (
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        ) : (
                          <ArrowDownRight className="w-3.5 h-3.5" />
                        )}
                        {activeQuote.changePercent >= 0 ? '+' : ''}
                        {activeQuote.changePercent.toFixed(2)}%
                      </span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center justify-end gap-3">
                      <button
                        type="button"
                        onClick={() =>
                          setDepthTarget({
                            kind: 'EQUITY',
                            symbol: activeQuote.symbol,
                            exchange,
                          })
                        }
                        className="inline-flex items-center gap-1 font-sans text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-blue-700 dark:hover:text-blue-400"
                      >
                        <Layers className="w-3.5 h-3.5" />
                        <span>Market Depth</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectStock(activeQuote.symbol)}
                        className="font-sans text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline"
                      >
                        Company Financials &amp; Thesis
                      </button>
                    </div>
                  </div>
                </div>

                {/* 52-Week Range Slider Bar + Volume */}
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 grid grid-cols-1 sm:grid-cols-3 gap-3 items-center text-[11px] font-mono tabular-nums">
                  <div className="sm:col-span-2 flex items-center gap-2.5">
                    <span className="text-slate-500 shrink-0">
                      52W L: ₹{activeQuote.week52Low.toLocaleString('en-IN')}
                    </span>
                    <div className="flex-1 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 relative overflow-hidden">
                      <div
                        className="absolute inset-y-0 left-0 bg-blue-600 dark:bg-blue-500 rounded-full"
                        style={{ width: `${range52Pct}%` }}
                      />
                    </div>
                    <span className="text-slate-500 shrink-0">
                      H: ₹{activeQuote.week52High.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="sm:text-right text-slate-500">
                    Vol:{' '}
                    <strong className="text-slate-800 dark:text-slate-200">
                      {activeQuote.volume.toLocaleString('en-IN')}
                    </strong>
                  </div>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800/80">
                <button
                  type="button"
                  onClick={() => setSplitChartEnabled(false)}
                  className={`px-2.5 py-1 rounded text-[11px] font-semibold ${
                    !splitChartEnabled
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500'
                  }`}
                >
                  Single Chart
                </button>
                <button
                  type="button"
                  onClick={() => setSplitChartEnabled(true)}
                  className={`px-2.5 py-1 rounded text-[11px] font-semibold ${
                    splitChartEnabled
                      ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-sm'
                      : 'text-slate-500'
                  }`}
                >
                  2-Chart Split
                </button>
              </div>
              {splitChartEnabled && (
                <select
                  value={secondarySymbol}
                  onChange={(e) => setSecondarySymbol(e.target.value)}
                  aria-label="Secondary comparison chart symbol"
                  className="px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-[11px]"
                >
                  {quotes.map((q) => (
                    <option key={q.symbol} value={q.symbol}>
                      {q.symbol} — ₹{q.price.toLocaleString('en-IN')}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {splitChartEnabled ? (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                <FinancialChart
                  data={history}
                  title={`${activeQuote?.symbol || selectedSymbol} (${exchange})`}
                  subtitle={`${activeQuote?.priceSource || 'DEMO DATA'}`}
                  height={290}
                  allowCandles={true}
                  currencyPrefix="₹"
                />
                <FinancialChart
                  data={secondaryHistory}
                  title={`${secondarySymbol} (Compare)`}
                  subtitle="DEMO DATA"
                  height={290}
                  allowCandles={true}
                  currencyPrefix="₹"
                />
              </div>
            ) : (
              <FinancialChart
                data={history}
                title={`${activeQuote?.symbol || selectedSymbol} (${exchange})`}
                subtitle={`${activeQuote?.priceSource || 'DEMO DATA'} · ${activeQuote?.asOf || ''}`}
                height={350}
                allowCandles={true}
                currencyPrefix="₹"
              />
            )}

            {/* Bottom Dock: Positions / Order Book / Snapshot Info */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden">
              <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800/80 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => setDockTab('holdings')}
                    className={`px-3 py-1.5 rounded-md whitespace-nowrap transition-colors ${
                      dockTab === 'holdings'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    Holdings ({holdings.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setDockTab('orders')}
                    className={`px-3 py-1.5 rounded-md whitespace-nowrap transition-colors ${
                      dockTab === 'orders'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    Orders ({recentOrders.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setDockTab('fundamentals')}
                    className={`px-3 py-1.5 rounded-md whitespace-nowrap transition-colors ${
                      dockTab === 'fundamentals'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    Snapshot Info
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => onNavigate(dockTab === 'orders' ? 'trading-history' : 'portfolio')}
                  className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap"
                >
                  {dockTab === 'orders' ? 'Full Order History' : 'Full Portfolio'}
                </button>
              </div>

              {dockTab === 'holdings' && (
                <div className="overflow-x-auto">
                  {!firebaseUser ? (
                    <p className="p-4 text-xs text-slate-500">
                      Sign in to view your live virtual equity holdings.
                    </p>
                  ) : holdings.length === 0 ? (
                    <p className="p-4 text-xs text-slate-500">
                      No open virtual equity positions yet. Use the order pad to place a simulated
                      BUY trade.
                    </p>
                  ) : (
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                        <tr>
                          <th className="px-3.5 py-2 text-left font-medium">Instrument</th>
                          <th className="px-3.5 py-2 text-right font-medium">Qty</th>
                          <th className="px-3.5 py-2 text-right font-medium">Avg</th>
                          <th className="px-3.5 py-2 text-right font-medium">LTP</th>
                          <th className="px-3.5 py-2 text-right font-medium">P&amp;L</th>
                          <th className="px-3.5 py-2 text-right font-medium">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 font-mono tabular-nums">
                        {holdings.map((h) => {
                          const pos = h.unrealizedPnl >= 0;
                          return (
                            <tr key={h.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                              <td className="px-3.5 py-2.5">
                                <button
                                  type="button"
                                  onClick={() => handleSelectInstrument(h.symbol)}
                                  className="font-bold text-slate-900 dark:text-white hover:underline"
                                >
                                  {h.symbol}
                                </button>
                                <span className="ml-1.5 text-[10px] text-slate-400">
                                  {h.exchange}
                                </span>
                              </td>
                              <td className="px-3.5 py-2.5 text-right">{h.quantity}</td>
                              <td className="px-3.5 py-2.5 text-right">
                                ₹{h.avgBuyPrice.toLocaleString('en-IN')}
                              </td>
                              <td className="px-3.5 py-2.5 text-right">
                                ₹{h.currentPrice.toLocaleString('en-IN')}
                              </td>
                              <td
                                className={`px-3.5 py-2.5 text-right font-semibold ${
                                  pos
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-red-600 dark:text-red-400'
                                }`}
                              >
                                {pos ? '+' : ''}₹{h.unrealizedPnl.toLocaleString('en-IN')} (
                                {h.unrealizedPnlPct.toFixed(2)}%)
                              </td>
                              <td className="px-3.5 py-2.5 text-right">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedSymbol(h.symbol);
                                    setExchange(h.exchange);
                                    setSide('SELL');
                                    setQuantityInput(String(Math.floor(h.quantity)));
                                    setConfirmStep(false);
                                  }}
                                  className="px-2 py-1 rounded bg-red-600/10 hover:bg-red-600/20 text-red-600 dark:text-red-400 font-sans text-[11px] font-semibold"
                                >
                                  Exit
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              )}

              {dockTab === 'orders' && (
                <div className="overflow-x-auto">
                  {!firebaseUser ? (
                    <p className="p-4 text-xs text-slate-500">
                      Sign in to view your virtual order book.
                    </p>
                  ) : recentOrders.length === 0 ? (
                    <p className="p-4 text-xs text-slate-500">No executed virtual orders yet.</p>
                  ) : (
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                        <tr>
                          <th className="px-3.5 py-2 text-left font-medium">Side</th>
                          <th className="px-3.5 py-2 text-left font-medium">Symbol</th>
                          <th className="px-3.5 py-2 text-right font-medium">Qty</th>
                          <th className="px-3.5 py-2 text-right font-medium">Exec Price</th>
                          <th className="px-3.5 py-2 text-right font-medium">Value</th>
                          <th className="px-3.5 py-2 text-right font-medium">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 font-mono tabular-nums">
                        {recentOrders.map((ord) => (
                          <tr key={ord.id}>
                            <td
                              className={`px-3.5 py-2 font-bold ${
                                ord.side === 'BUY'
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-red-600 dark:text-red-400'
                              }`}
                            >
                              {ord.side}
                              <span className="block text-[10px] font-normal text-slate-400">
                                {ord.productType || 'CNC'} · {ord.orderType}
                              </span>
                            </td>
                            <td className="px-3.5 py-2 font-semibold text-slate-900 dark:text-white">
                              {ord.symbol}
                            </td>
                            <td className="px-3.5 py-2 text-right">{ord.quantity}</td>
                            <td className="px-3.5 py-2 text-right">
                              ₹{ord.executionPrice.toLocaleString('en-IN')}
                            </td>
                            <td className="px-3.5 py-2 text-right">
                              ₹{ord.orderValue.toLocaleString('en-IN')}
                            </td>
                            <td className="px-3.5 py-2 text-right">
                              <span
                                className={
                                  ord.status === 'PENDING'
                                    ? 'text-amber-600 dark:text-amber-400 font-semibold'
                                    : ord.status === 'EXECUTED'
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : 'text-slate-400'
                                }
                              >
                                {ord.status}
                              </span>
                              {ord.status === 'PENDING' && (
                                <div className="mt-0.5 flex items-center justify-end gap-2 font-sans text-[10px]">
                                  <button
                                    type="button"
                                    onClick={() => handlePendingAction(ord.id, 'execute')}
                                    className="font-semibold text-blue-700 dark:text-blue-400 hover:underline"
                                  >
                                    Fill
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handlePendingAction(ord.id, 'cancel')}
                                    className="font-semibold text-red-600 dark:text-red-400 hover:underline"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}

              {dockTab === 'fundamentals' && activeQuote && (
                <div className="p-4 space-y-3 text-xs text-slate-600 dark:text-slate-300">
                  <div className="flex items-start gap-2.5 text-amber-800 dark:text-amber-300 bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/60 rounded-lg p-3">
                    <Info className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      <strong className="font-mono">{activeQuote.priceSource}</strong> — Prices use
                      authoritative backend reference snapshots ({activeQuote.asOf}) for risk-free
                      strategy practice. Zero real money or broker execution is involved.
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono tabular-nums">
                    <div>
                      <span className="font-sans text-[11px] text-slate-500 block">Sector</span>
                      <span className="font-sans font-semibold text-slate-900 dark:text-white">
                        {activeQuote.sector}
                      </span>
                    </div>
                    <div>
                      <span className="font-sans text-[11px] text-slate-500 block">Exchanges</span>
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {activeQuote.exchanges.join(' / ')}
                      </span>
                    </div>
                    <div>
                      <span className="font-sans text-[11px] text-slate-500 block">52W Low</span>
                      <span className="font-semibold text-slate-900 dark:text-white">
                        ₹{activeQuote.week52Low.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div>
                      <span className="font-sans text-[11px] text-slate-500 block">52W High</span>
                      <span className="font-semibold text-slate-900 dark:text-white">
                        ₹{activeQuote.week52High.toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* RIGHT PANE: Kite / Upstox Equity Order Pad */}
          <div className="xl:col-span-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden xl:sticky xl:top-20">
            <div
              className={`px-4 py-3 text-white flex items-center justify-between transition-colors ${
                side === 'BUY' ? 'bg-emerald-600' : 'bg-red-600'
              }`}
            >
              <div>
                <p className="font-display text-sm font-bold">
                  {side === 'BUY' ? 'Buy' : 'Sell'} {activeQuote?.symbol || selectedSymbol}
                </p>
                <p className="font-mono text-[11px] opacity-90">
                  {exchange} · ₹{unitPrice.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                </p>
              </div>
              <div className="inline-flex rounded-md bg-black/20 p-0.5 text-[11px] font-mono font-semibold">
                {(['NSE', 'BSE'] as const).map((ex) => (
                  <button
                    key={ex}
                    type="button"
                    onClick={() => {
                      setExchange(ex);
                      setConfirmStep(false);
                    }}
                    className={`px-2 py-0.5 rounded transition-colors ${
                      exchange === ex ? 'bg-white text-slate-900' : 'text-white/85 hover:text-white'
                    }`}
                  >
                    {ex}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-4 space-y-4">
              <div className="grid grid-cols-2 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80">
                <button
                  type="button"
                  onClick={() => {
                    setSide('BUY');
                    setConfirmStep(false);
                    setError(null);
                  }}
                  className={`py-2 rounded-md text-xs font-bold transition-colors ${
                    side === 'BUY'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  BUY
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSide('SELL');
                    setConfirmStep(false);
                    setError(null);
                  }}
                  className={`py-2 rounded-md text-xs font-bold transition-colors ${
                    side === 'SELL'
                      ? 'bg-red-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  SELL
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div>
                  <label className="block text-[10px] text-slate-500 mb-1">Product</label>
                  <select
                    value={productType}
                    onChange={(e) => {
                      setProductType(e.target.value as EquityProductType);
                      setConfirmStep(false);
                    }}
                    aria-label="Product type"
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 font-mono font-semibold text-slate-800 dark:text-slate-200"
                  >
                    <option value="CNC">CNC · Delivery</option>
                    <option value="MIS">MIS · Intraday</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] text-slate-500 mb-1">Order Type</label>
                  <select
                    value={orderType}
                    onChange={(e) => {
                      const next = e.target.value as EquityOrderType;
                      setOrderType(next);
                      if (next === 'LIMIT' || next === 'SL') {
                        if (!limitPriceInput && unitPrice > 0) setLimitPriceInput(String(unitPrice));
                      }
                      if (next === 'SL' || next === 'SL-M') {
                        if (!triggerPriceInput && unitPrice > 0) {
                          setTriggerPriceInput(String(unitPrice));
                        }
                      }
                      setConfirmStep(false);
                    }}
                    aria-label="Order type"
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 font-mono font-semibold text-slate-800 dark:text-slate-200"
                  >
                    <option value="MARKET">MARKET</option>
                    <option value="LIMIT">LIMIT</option>
                    <option value="SL">SL (Limit)</option>
                    <option value="SL-M">SL-M (Mkt)</option>
                  </select>
                </div>
              </div>

              {(orderType !== 'MARKET' || targetPriceInput) && (
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {(orderType === 'LIMIT' || orderType === 'SL') && (
                    <div>
                      <label className="block text-[10px] text-slate-500 mb-1">Limit Price (₹)</label>
                      <input
                        type="number"
                        step="0.05"
                        value={limitPriceInput}
                        onChange={(e) => {
                          setLimitPriceInput(e.target.value);
                          setConfirmStep(false);
                        }}
                        placeholder={String(unitPrice)}
                        className="w-full px-2.5 py-1.5 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                      />
                    </div>
                  )}
                  {(orderType === 'SL' || orderType === 'SL-M') && (
                    <div>
                      <label className="block text-[10px] text-slate-500 mb-1">Trigger Price (₹)</label>
                      <input
                        type="number"
                        step="0.05"
                        value={triggerPriceInput}
                        onChange={(e) => {
                          setTriggerPriceInput(e.target.value);
                          setConfirmStep(false);
                        }}
                        placeholder={String(unitPrice)}
                        className="w-full px-2.5 py-1.5 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                      />
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="block text-[10px] text-slate-500 mb-1">
                  Target Price (Optional ₹)
                </label>
                <input
                  type="number"
                  step="0.05"
                  value={targetPriceInput}
                  onChange={(e) => setTargetPriceInput(e.target.value)}
                  placeholder="Optional reference target"
                  className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mb-1.5">
                  <label htmlFor="paper-qty-input">Quantity</label>
                  <span className="font-mono tabular-nums">
                    {side === 'BUY'
                      ? `Max: ${maxAffordableQty.toLocaleString('en-IN')}`
                      : `Held: ${ownedQty.toLocaleString('en-IN')}`}
                  </span>
                </div>

                <div className="flex items-center rounded-lg border border-slate-300 dark:border-slate-700 overflow-hidden bg-white dark:bg-slate-900">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    onClick={() => {
                      setQuantityInput(String(Math.max(1, qty - 1)));
                      setConfirmStep(false);
                    }}
                    className="px-3 py-2.5 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <input
                    id="paper-qty-input"
                    type="number"
                    min={1}
                    step={1}
                    value={quantityInput}
                    onChange={(e) => {
                      setQuantityInput(e.target.value);
                      setConfirmStep(false);
                    }}
                    className="w-full py-2 text-center text-sm font-mono font-bold bg-transparent focus:outline-none tabular-nums"
                  />
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    onClick={() => {
                      setQuantityInput(String(qty + 1));
                      setConfirmStep(false);
                    }}
                    className="px-3 py-2.5 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="mt-2 flex flex-wrap gap-1.5">
                  {[1, 5, 10, 25, 50].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setQuantityInput(String(preset));
                        setConfirmStep(false);
                      }}
                      className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-[11px] font-mono hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      {preset}
                    </button>
                  ))}
                </div>

                <div className="mt-1.5 grid grid-cols-4 gap-1.5">
                  {[10, 25, 50, 100].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      disabled={side === 'SELL' && ownedQty === 0}
                      onClick={() => applyAllocationPct(pct)}
                      className="py-1 rounded-md bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-700 text-[10px] font-mono font-semibold text-slate-700 dark:text-slate-300 disabled:opacity-40"
                    >
                      {pct === 100 ? (side === 'BUY' ? 'MAX' : 'ALL') : `${pct}%`}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  Trade Note (Optional)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g., Pullback near SMA20"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>

              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B101B] p-3 space-y-1.5 text-xs font-mono tabular-nums">
                <div className="flex items-center justify-between">
                  <span className="font-sans text-slate-500 dark:text-slate-400">Order Value</span>
                  <span className="font-bold text-slate-900 dark:text-white">
                    ₹{orderValue.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setShowChargeDetails((v) => !v)}
                    className="font-sans text-slate-500 dark:text-slate-400 hover:underline text-left"
                  >
                    Est. Taxes &amp; Charges {showChargeDetails ? '▴' : '▾'}
                  </button>
                  <span className="text-slate-700 dark:text-slate-300 font-semibold">
                    ₹{equityCharges.totalCharges.toFixed(2)}
                  </span>
                </div>
                {showChargeDetails && (
                  <div className="pt-1.5 mt-1 border-t border-slate-200/80 dark:border-slate-800 space-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                    <div className="flex justify-between">
                      <span className="font-sans">Brokerage ({productType})</span>
                      <span>₹{equityCharges.brokerage.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="font-sans">STT</span>
                      <span>₹{equityCharges.stt.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="font-sans">Exchange + SEBI</span>
                      <span>
                        ₹{(equityCharges.exchangeTxnCharge + equityCharges.sebiCharge).toFixed(2)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="font-sans">Stamp Duty</span>
                      <span>₹{equityCharges.stampDuty.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="font-sans">GST (18%)</span>
                      <span>₹{equityCharges.gst.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between text-slate-700 dark:text-slate-200 font-semibold">
                      <span className="font-sans">Breakeven Move</span>
                      <span>+₹{equityCharges.breakevenDeltaPerUnit.toFixed(2)}/sh</span>
                    </div>
                  </div>
                )}
                {firebaseUser && (
                  <div className="flex items-center justify-between pt-1.5 border-t border-slate-200 dark:border-slate-800">
                    <span className="font-sans text-slate-500 dark:text-slate-400">
                      Margin After Order
                    </span>
                    <span
                      className={`font-semibold ${
                        insufficientFunds
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      ₹
                      {(side === 'BUY'
                        ? availableBalance - orderValue - equityCharges.totalCharges
                        : availableBalance + orderValue - equityCharges.totalCharges
                      ).toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                    </span>
                  </div>
                )}
              </div>

              {insufficientFunds && (
                <div className="text-xs text-red-600 dark:text-red-400 space-y-1">
                  <p>
                    Insufficient virtual margin for this BUY order. Reduce quantity or add fake
                    practice funds.
                  </p>
                  <button
                    type="button"
                    onClick={() => setAddFundsOpen(true)}
                    className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                  >
                    + Add Virtual Practice Money
                  </button>
                </div>
              )}
              {insufficientShares && (
                <p className="text-xs text-red-600 dark:text-red-400">
                  You hold {ownedQty} share(s) of {activeQuote?.symbol} on {exchange}. Cannot sell{' '}
                  {qty}.
                </p>
              )}

              {!firebaseUser ? (
                <button
                  type="button"
                  onClick={onRequireAuth}
                  className="w-full py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
                >
                  Sign In to Execute Trade
                </button>
              ) : !confirmStep ? (
                <button
                  type="button"
                  disabled={!canPreview}
                  onClick={() => setConfirmStep(true)}
                  className={`w-full py-2.5 rounded-lg text-white text-xs font-bold transition-opacity disabled:opacity-40 ${
                    side === 'BUY'
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-red-600 hover:bg-red-700'
                  }`}
                >
                  {side === 'BUY'
                    ? `Buy ${qty} ${activeQuote?.symbol || ''}`
                    : `Sell ${qty} ${activeQuote?.symbol || ''}`}
                </button>
              ) : (
                <div className="p-3 rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50/70 dark:bg-blue-950/30 space-y-2.5">
                  <p className="text-xs text-slate-800 dark:text-slate-200 font-medium">
                    Confirm virtual <span className="font-bold">{side}</span> of{' '}
                    <span className="font-mono font-bold">
                      {qty} {activeQuote?.symbol}
                    </span>{' '}
                    ({exchange}) for{' '}
                    <span className="font-mono font-bold">
                      ₹{orderValue.toLocaleString('en-IN')}
                    </span>
                    ?
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmStep(false)}
                      disabled={submitting}
                      className="py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={handleConfirmOrder}
                      className={`py-2 rounded-lg text-white text-xs font-bold disabled:opacity-50 ${
                        side === 'BUY'
                          ? 'bg-emerald-600 hover:bg-emerald-700'
                          : 'bg-red-600 hover:bg-red-700'
                      }`}
                    >
                      {submitting ? 'Executing...' : `Confirm ${side}`}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : segment === 'STRATEGY' ? (
        <FnOStrategyBuilder
          optionChain={optionChain}
          underlying={optionUnderlying}
          expiry={optionExpiry}
          availableBalance={wallet?.availableBalance ?? 1_000_000}
          isAuthenticated={Boolean(firebaseUser)}
          onChangeUnderlying={(sym) => {
            setOptionUnderlying(sym);
            setSelectedStrike(null);
          }}
          onChangeExpiry={(exp) => setOptionExpiry(exp)}
          onRequireAuth={onRequireAuth}
          onExecuted={(payload) => {
            playSound('buyFill');
            setWallet(payload.wallet);
            setHoldings(payload.holdings);
            setOptionHoldings(payload.optionHoldings);
            if (payload.futuresHoldings) setFuturesHoldings(payload.futuresHoldings);
            setFeedback(payload.message);
          }}
        />
      ) : segment === 'FUTURES' ? (
        <FuturesChainPanel
          futuresHoldings={futuresHoldings}
          availableBalance={wallet?.availableBalance ?? 1_000_000}
          isAuthenticated={Boolean(firebaseUser)}
          onRequireAuth={onRequireAuth}
          onExecuted={(payload) => {
            playSound('buyFill');
            setWallet(payload.wallet);
            setHoldings(payload.holdings);
            setOptionHoldings(payload.optionHoldings);
            setFuturesHoldings(payload.futuresHoldings);
            setFeedback(payload.message);
          }}
        />
      ) : (
        /* NFO OPTIONS TERMINAL (Underlying + Chain + F&O Order Pad + Open Option Positions) */
        <div className="space-y-4">
          {/* Underlying & Expiry Control Strip */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-1.5">
              {(optionChain?.availableUnderlyings || []).map((u) => {
                const active = u.symbol === optionUnderlying;
                return (
                  <button
                    key={u.symbol}
                    type="button"
                    onClick={() => {
                      setOptionUnderlying(u.symbol);
                      setSelectedStrike(null);
                      setOptConfirmStep(false);
                      setError(null);
                    }}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap ${
                      active
                        ? 'border-blue-600 bg-blue-600 text-white'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span className="font-mono">{u.symbol}</span>{' '}
                    <span className="font-mono text-[10px] opacity-85">
                      {u.spotPrice.toLocaleString('en-IN')}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs">
              {optionChain && (
                <div className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                  Spot:{' '}
                  <strong className="text-slate-900 dark:text-white">
                    {optionChain.underlying.spotPrice.toLocaleString('en-IN')}
                  </strong>{' '}
                  · Lot: <strong>{optionChain.underlying.lotSize}</strong> · ATM:{' '}
                  <strong>{optionChain.underlying.atmStrike.toLocaleString('en-IN')}</strong>
                </div>
              )}

              <select
                value={optionExpiry || optionChain?.activeExpiry || ''}
                onChange={(e) => {
                  setOptionExpiry(e.target.value);
                  setOptConfirmStep(false);
                }}
                aria-label="Select option expiry"
                className="px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              >
                {(optionChain?.expiries || []).map((ex) => (
                  <option key={ex.code} value={ex.code}>
                    {ex.label} ({ex.dte} DTE)
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
            {/* LEFT 8 COLS: Option Chain + F&O Positions Dock */}
            <div className="xl:col-span-8 space-y-4 min-w-0">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      {optionChain?.underlying.name || optionUnderlying} Option Chain
                    </h2>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Click <strong className="text-emerald-600">B</strong> (Buy Call/Put) or{' '}
                      <strong className="text-red-600">S</strong> (Sell/Write Call/Put) on any
                      strike to load the order pad
                    </p>
                  </div>
                  <span className="font-mono text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                    {optionChain?.priceSource || 'DEMO DATA'} · {optionChain?.activeExpiry || ''}
                  </span>
                </div>

                <div className="overflow-x-auto terminal-scroll">
                  {optionChainLoading && !optionChain ? (
                    <div className="p-6 text-xs text-slate-500">Loading option chain...</div>
                  ) : (
                    <table className="w-full text-[11px] font-mono tabular-nums">
                      <thead>
                        <tr className="bg-slate-50 dark:bg-slate-900/70 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-sans">
                          <th colSpan={5} className="py-2 px-2 text-center font-semibold text-emerald-700 dark:text-emerald-400 border-r border-slate-200 dark:border-slate-800">
                            CALLS (CE)
                          </th>
                          <th className="py-2 px-2 text-center font-bold text-slate-800 dark:text-slate-200 bg-slate-100/70 dark:bg-slate-800/50 border-r border-slate-200 dark:border-slate-800">
                            STRIKE
                          </th>
                          <th colSpan={5} className="py-2 px-2 text-center font-semibold text-red-700 dark:text-red-400">
                            PUTS (PE)
                          </th>
                        </tr>
                        <tr className="border-b border-slate-200 dark:border-slate-800 text-[10px] text-slate-500">
                          <th className="py-2 px-2 text-right font-medium">OI</th>
                          <th className="py-2 px-2 text-right font-medium">IV%</th>
                          <th className="py-2 px-2 text-right font-medium">Delta</th>
                          <th className="py-2 px-2 text-right font-medium">LTP</th>
                          <th className="py-2 px-2 text-center font-medium border-r border-slate-200 dark:border-slate-800">
                            Trade CE
                          </th>
                          <th className="py-2 px-2 text-center font-bold bg-slate-100/70 dark:bg-slate-800/50 border-r border-slate-200 dark:border-slate-800">
                            Price
                          </th>
                          <th className="py-2 px-2 text-center font-medium">Trade PE</th>
                          <th className="py-2 px-2 text-right font-medium">LTP</th>
                          <th className="py-2 px-2 text-right font-medium">Delta</th>
                          <th className="py-2 px-2 text-right font-medium">IV%</th>
                          <th className="py-2 px-2 text-right font-medium">OI</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                        {(optionChain?.rows || []).map((row) => {
                          const ceSelected =
                            selectedStrike === row.strikePrice && selectedOptionType === 'CE';
                          const peSelected =
                            selectedStrike === row.strikePrice && selectedOptionType === 'PE';
                          const itmCe =
                            optionChain && row.strikePrice < optionChain.underlying.spotPrice;
                          const itmPe =
                            optionChain && row.strikePrice > optionChain.underlying.spotPrice;

                          return (
                            <tr
                              key={row.strikePrice}
                              className={
                                row.isAtm
                                  ? 'bg-amber-50/60 dark:bg-amber-950/20'
                                  : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/30'
                              }
                            >
                              {/* CE Side */}
                              <td
                                className={`py-2 px-2 text-right ${
                                  ceSelected
                                    ? 'bg-blue-50 dark:bg-blue-950/40'
                                    : itmCe
                                      ? 'bg-emerald-50/30 dark:bg-emerald-950/10'
                                      : ''
                                }`}
                              >
                                {(row.ce.oi / 1000).toFixed(0)}k
                              </td>
                              <td
                                className={`py-2 px-2 text-right text-slate-500 ${
                                  ceSelected ? 'bg-blue-50 dark:bg-blue-950/40' : ''
                                }`}
                              >
                                {row.ce.iv.toFixed(1)}
                              </td>
                              <td
                                className={`py-2 px-2 text-right text-slate-500 ${
                                  ceSelected ? 'bg-blue-50 dark:bg-blue-950/40' : ''
                                }`}
                              >
                                {row.ce.delta.toFixed(2)}
                              </td>
                              <td
                                className={`py-2 px-2 text-right font-bold text-slate-900 dark:text-white ${
                                  ceSelected ? 'bg-blue-50 dark:bg-blue-950/40' : ''
                                }`}
                              >
                                ₹{row.ce.ltp.toLocaleString('en-IN')}
                              </td>
                              <td
                                className={`py-2 px-2 text-center border-r border-slate-200 dark:border-slate-800 ${
                                  ceSelected ? 'bg-blue-50 dark:bg-blue-950/40' : ''
                                }`}
                              >
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleSelectOptionContract(row.strikePrice, 'CE', 'BUY')
                                    }
                                    className="w-5 h-5 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[10px]"
                                    title={`Buy ${row.ce.contractSymbol}`}
                                  >
                                    B
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleSelectOptionContract(row.strikePrice, 'CE', 'SELL')
                                    }
                                    className="w-5 h-5 rounded bg-red-600 hover:bg-red-700 text-white font-bold text-[10px]"
                                    title={`Sell ${row.ce.contractSymbol}`}
                                  >
                                    S
                                  </button>
                                </div>
                              </td>

                              {/* Strike Center */}
                              <td className="py-2 px-2.5 text-center font-bold text-slate-900 dark:text-white bg-slate-100/70 dark:bg-slate-800/50 border-r border-slate-200 dark:border-slate-800">
                                {row.strikePrice.toLocaleString('en-IN')}
                                {row.isAtm && (
                                  <span className="ml-1 text-[9px] font-sans uppercase text-amber-700 dark:text-amber-400">
                                    ATM
                                  </span>
                                )}
                              </td>

                              {/* PE Side */}
                              <td
                                className={`py-2 px-2 text-center ${
                                  peSelected ? 'bg-blue-50 dark:bg-blue-950/40' : ''
                                }`}
                              >
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleSelectOptionContract(row.strikePrice, 'PE', 'BUY')
                                    }
                                    className="w-5 h-5 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[10px]"
                                    title={`Buy ${row.pe.contractSymbol}`}
                                  >
                                    B
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleSelectOptionContract(row.strikePrice, 'PE', 'SELL')
                                    }
                                    className="w-5 h-5 rounded bg-red-600 hover:bg-red-700 text-white font-bold text-[10px]"
                                    title={`Sell ${row.pe.contractSymbol}`}
                                  >
                                    S
                                  </button>
                                </div>
                              </td>
                              <td
                                className={`py-2 px-2 text-right font-bold text-slate-900 dark:text-white ${
                                  peSelected ? 'bg-blue-50 dark:bg-blue-950/40' : ''
                                }`}
                              >
                                ₹{row.pe.ltp.toLocaleString('en-IN')}
                              </td>
                              <td
                                className={`py-2 px-2 text-right text-slate-500 ${
                                  peSelected ? 'bg-blue-50 dark:bg-blue-950/40' : ''
                                }`}
                              >
                                {row.pe.delta.toFixed(2)}
                              </td>
                              <td
                                className={`py-2 px-2 text-right text-slate-500 ${
                                  peSelected ? 'bg-blue-50 dark:bg-blue-950/40' : ''
                                }`}
                              >
                                {row.pe.iv.toFixed(1)}
                              </td>
                              <td
                                className={`py-2 px-2 text-right ${
                                  peSelected
                                    ? 'bg-blue-50 dark:bg-blue-950/40'
                                    : itmPe
                                      ? 'bg-red-50/30 dark:bg-red-950/10'
                                      : ''
                                }`}
                              >
                                {(row.pe.oi / 1000).toFixed(0)}k
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>

              {/* Open Option Positions & Option Order Book Dock */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden">
                <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800/80 text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => setOptionDockTab('positions')}
                      className={`px-3 py-1.5 rounded-md whitespace-nowrap transition-colors ${
                        optionDockTab === 'positions'
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      Open Option Positions ({optionHoldings.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setOptionDockTab('orders')}
                      className={`px-3 py-1.5 rounded-md whitespace-nowrap transition-colors ${
                        optionDockTab === 'orders'
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      Option Orders ({optionOrders.length})
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => onNavigate('trading-history')}
                    className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap"
                  >
                    Full Options History
                  </button>
                </div>

                {optionDockTab === 'positions' ? (
                  <div className="overflow-x-auto">
                    {!firebaseUser ? (
                      <p className="p-4 text-xs text-slate-500">
                        Sign in to view and square off your F&amp;O option positions.
                      </p>
                    ) : optionHoldings.length === 0 ? (
                      <p className="p-4 text-xs text-slate-500">
                        No open option positions yet. Buy a Call/Put or write (Sell) a strike from
                        the chain above.
                      </p>
                    ) : (
                      <table className="w-full text-xs">
                        <thead className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                          <tr>
                            <th className="px-3.5 py-2 text-left font-medium">Contract</th>
                            <th className="px-3.5 py-2 text-left font-medium">Pos</th>
                            <th className="px-3.5 py-2 text-right font-medium">Lots (Qty)</th>
                            <th className="px-3.5 py-2 text-right font-medium">Avg</th>
                            <th className="px-3.5 py-2 text-right font-medium">LTP</th>
                            <th className="px-3.5 py-2 text-right font-medium">P&amp;L</th>
                            <th className="px-3.5 py-2 text-right font-medium">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 font-mono tabular-nums">
                          {optionHoldings.map((pos) => {
                            const pnlPos = pos.unrealizedPnl >= 0;
                            const exitSide = pos.positionSide === 'LONG' ? 'SELL' : 'BUY';
                            return (
                              <tr
                                key={pos.id}
                                className="hover:bg-slate-50 dark:hover:bg-slate-800/40"
                              >
                                <td className="px-3.5 py-2.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOptionUnderlying(pos.underlying);
                                      setOptionExpiry(pos.expiry);
                                      setSelectedStrike(pos.strikePrice);
                                      setSelectedOptionType(pos.optionType);
                                      setOptSide(exitSide);
                                      setOptLotsInput(String(pos.lots));
                                      setOptConfirmStep(false);
                                    }}
                                    className="font-bold text-slate-900 dark:text-white hover:underline text-left"
                                  >
                                    {pos.contractSymbol}
                                  </button>
                                  {pos.marginBlocked > 0 && (
                                    <span className="block text-[10px] text-slate-400">
                                      Blocked: ₹{pos.marginBlocked.toLocaleString('en-IN')}
                                    </span>
                                  )}
                                </td>
                                <td
                                  className={`px-3.5 py-2.5 font-bold ${
                                    pos.positionSide === 'LONG'
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : 'text-red-600 dark:text-red-400'
                                  }`}
                                >
                                  {pos.positionSide}
                                </td>
                                <td className="px-3.5 py-2.5 text-right">
                                  {pos.lots}L ({Math.abs(pos.quantity)})
                                </td>
                                <td className="px-3.5 py-2.5 text-right">
                                  ₹{pos.avgPrice.toLocaleString('en-IN')}
                                </td>
                                <td className="px-3.5 py-2.5 text-right">
                                  ₹{pos.currentPrice.toLocaleString('en-IN')}
                                </td>
                                <td
                                  className={`px-3.5 py-2.5 text-right font-semibold ${
                                    pnlPos
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : 'text-red-600 dark:text-red-400'
                                  }`}
                                >
                                  {pnlPos ? '+' : ''}₹
                                  {pos.unrealizedPnl.toLocaleString('en-IN', {
                                    maximumFractionDigits: 2,
                                  })}
                                </td>
                                <td className="px-3.5 py-2.5 text-right">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOptionUnderlying(pos.underlying);
                                      setOptionExpiry(pos.expiry);
                                      setSelectedStrike(pos.strikePrice);
                                      setSelectedOptionType(pos.optionType);
                                      setOptSide(exitSide);
                                      setOptLotsInput(String(pos.lots));
                                      setOptConfirmStep(false);
                                    }}
                                    className="px-2 py-1 rounded bg-blue-600/10 hover:bg-blue-600/20 text-blue-700 dark:text-blue-400 font-sans text-[11px] font-semibold whitespace-nowrap"
                                  >
                                    Square Off
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    )}
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    {!firebaseUser ? (
                      <p className="p-4 text-xs text-slate-500">
                        Sign in to view your virtual F&amp;O option order history.
                      </p>
                    ) : optionOrders.length === 0 ? (
                      <p className="p-4 text-xs text-slate-500">
                        No executed virtual option orders yet.
                      </p>
                    ) : (
                      <table className="w-full text-xs">
                        <thead className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                          <tr>
                            <th className="px-3.5 py-2 text-left font-medium">Side</th>
                            <th className="px-3.5 py-2 text-left font-medium">Contract</th>
                            <th className="px-3.5 py-2 text-right font-medium">Lots (Qty)</th>
                            <th className="px-3.5 py-2 text-right font-medium">Price</th>
                            <th className="px-3.5 py-2 text-right font-medium">Premium</th>
                            <th className="px-3.5 py-2 text-right font-medium">Realized P&amp;L</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 font-mono tabular-nums">
                          {optionOrders.map((ord) => (
                            <tr key={ord.id}>
                              <td
                                className={`px-3.5 py-2 font-bold ${
                                  ord.side === 'BUY'
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-red-600 dark:text-red-400'
                                }`}
                              >
                                {ord.side}
                              </td>
                              <td className="px-3.5 py-2 font-semibold text-slate-900 dark:text-white">
                                {ord.contractSymbol}
                              </td>
                              <td className="px-3.5 py-2 text-right">
                                {ord.lots}L ({ord.quantity})
                              </td>
                              <td className="px-3.5 py-2 text-right">
                                ₹{ord.executionPrice.toLocaleString('en-IN')}
                              </td>
                              <td className="px-3.5 py-2 text-right">
                                ₹{ord.premiumValue.toLocaleString('en-IN')}
                              </td>
                              <td
                                className={`px-3.5 py-2 text-right ${
                                  ord.realizedPnl === null
                                    ? 'text-slate-400'
                                    : ord.realizedPnl >= 0
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : 'text-red-600 dark:text-red-400'
                                }`}
                              >
                                {ord.realizedPnl === null
                                  ? '—'
                                  : `${ord.realizedPnl >= 0 ? '+' : ''}₹${ord.realizedPnl.toLocaleString('en-IN')}`}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* RIGHT 4 COLS: NFO F&O Options Order Pad */}
            <div className="xl:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden xl:sticky xl:top-20">
              <div
                className={`px-4 py-3 text-white flex items-center justify-between transition-colors ${
                  optSide === 'BUY' ? 'bg-emerald-600' : 'bg-red-600'
                }`}
              >
                <div className="min-w-0">
                  <p className="font-display text-sm font-bold truncate">
                    {optSide === 'BUY' ? 'Buy' : 'Sell'}{' '}
                    {activeOptionQuote?.contractSymbol || `${optionUnderlying} Option`}
                  </p>
                  <p className="font-mono text-[11px] opacity-90">
                    NFO · LTP ₹{optLtp.toLocaleString('en-IN')} · Lot Size {lotSize}
                  </p>
                </div>
              </div>

              <div className="p-4 space-y-4">
                {/* BUY (Long) vs SELL (Write/Short) */}
                <div className="grid grid-cols-2 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80">
                  <button
                    type="button"
                    onClick={() => {
                      setOptSide('BUY');
                      setOptConfirmStep(false);
                      setError(null);
                    }}
                    className={`py-2 rounded-md text-xs font-bold transition-colors ${
                      optSide === 'BUY'
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    BUY (Long)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOptSide('SELL');
                      setOptConfirmStep(false);
                      setError(null);
                    }}
                    className={`py-2 rounded-md text-xs font-bold transition-colors ${
                      optSide === 'SELL'
                        ? 'bg-red-600 text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    SELL (Write)
                  </button>
                </div>

                {/* Strike & CE/PE Selector */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                      Strike Price
                    </label>
                    <select
                      value={activeOptionRow?.strikePrice || ''}
                      onChange={(e) => {
                        setSelectedStrike(Number(e.target.value));
                        setOptConfirmStep(false);
                      }}
                      aria-label="Option strike price"
                      className="w-full px-2.5 py-2 text-xs font-mono font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                    >
                      {(optionChain?.rows || []).map((r) => (
                        <option key={r.strikePrice} value={r.strikePrice}>
                          {r.strikePrice.toLocaleString('en-IN')} {r.isAtm ? '(ATM)' : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                      Option Type
                    </label>
                    <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold">
                      {(['CE', 'PE'] as const).map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => {
                            setSelectedOptionType(t);
                            setOptConfirmStep(false);
                          }}
                          className={`py-1.5 rounded-md transition-colors ${
                            selectedOptionType === t
                              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                              : 'text-slate-500'
                          }`}
                        >
                          {t === 'CE' ? 'CALL (CE)' : 'PUT (PE)'}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Lots Stepper */}
                <div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mb-1.5">
                    <label htmlFor="option-lots-input">Lots (1 Lot = {lotSize} Qty)</label>
                    <span className="font-mono tabular-nums font-semibold text-slate-700 dark:text-slate-300">
                      Total Qty: {optTotalQty.toLocaleString('en-IN')}
                    </span>
                  </div>

                  <div className="flex items-center rounded-lg border border-slate-300 dark:border-slate-700 overflow-hidden bg-white dark:bg-slate-900">
                    <button
                      type="button"
                      aria-label="Decrease lots"
                      onClick={() => {
                        setOptLotsInput(String(Math.max(1, optLots - 1)));
                        setOptConfirmStep(false);
                      }}
                      className="px-3 py-2.5 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <input
                      id="option-lots-input"
                      type="number"
                      min={1}
                      max={500}
                      step={1}
                      value={optLotsInput}
                      onChange={(e) => {
                        setOptLotsInput(e.target.value);
                        setOptConfirmStep(false);
                      }}
                      className="w-full py-2 text-center text-sm font-mono font-bold bg-transparent focus:outline-none tabular-nums"
                    />
                    <button
                      type="button"
                      aria-label="Increase lots"
                      onClick={() => {
                        setOptLotsInput(String(Math.min(500, optLots + 1)));
                        setOptConfirmStep(false);
                      }}
                      className="px-3 py-2.5 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="mt-2 grid grid-cols-4 gap-1.5">
                    {[1, 2, 5, 10].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => {
                          setOptLotsInput(String(preset));
                          setOptConfirmStep(false);
                        }}
                        className="py-1 rounded-md border border-slate-200 dark:border-slate-700 text-[11px] font-mono hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        {preset} Lot{preset > 1 ? 's' : ''}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Option Greeks Strip + Depth Trigger */}
                {activeOptionQuote && optionChain && activeOptionRow && (
                  <div className="space-y-2">
                    <div className="grid grid-cols-4 gap-2 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B101B] text-center font-mono tabular-nums text-[11px]">
                      <div>
                        <span className="font-sans text-[10px] text-slate-500 block">IV</span>
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {activeOptionQuote.iv.toFixed(1)}%
                        </span>
                      </div>
                      <div>
                        <span className="font-sans text-[10px] text-slate-500 block">Delta</span>
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {activeOptionQuote.delta.toFixed(2)}
                        </span>
                      </div>
                      <div>
                        <span className="font-sans text-[10px] text-slate-500 block">Theta</span>
                        <span className="font-semibold text-red-600 dark:text-red-400">
                          {activeOptionQuote.theta.toFixed(1)}
                        </span>
                      </div>
                      <div>
                        <span className="font-sans text-[10px] text-slate-500 block">OI</span>
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {(activeOptionQuote.oi / 1000).toFixed(0)}k
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setDepthTarget({
                          kind: 'OPTION',
                          underlying: optionChain.underlying.symbol,
                          expiry: optionChain.activeExpiry,
                          strikePrice: activeOptionRow.strikePrice,
                          optionType: selectedOptionType,
                          contractSymbol: activeOptionQuote.contractSymbol,
                        })
                      }
                      className="w-full py-1.5 px-3 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1.5"
                    >
                      <Layers className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                      <span>View 5-Level Option Market Depth</span>
                    </button>
                  </div>
                )}

                {existingContractPosition && (
                  <div className="px-3 py-2 rounded-lg border border-blue-200 dark:border-blue-900/60 bg-blue-50/70 dark:bg-blue-950/20 text-[11px] font-mono">
                    Open Position: <strong>{existingContractPosition.positionSide}</strong>{' '}
                    {existingContractPosition.lots} lot(s) @ ₹
                    {existingContractPosition.avgPrice.toLocaleString('en-IN')}
                  </div>
                )}

                <div>
                  <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                    Strategy Note (Optional)
                  </label>
                  <input
                    type="text"
                    value={optNotes}
                    onChange={(e) => setOptNotes(e.target.value)}
                    placeholder="e.g., ATM Bull Call momentum"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>

                {/* Margin & Premium Summary */}
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B101B] p-3 space-y-1.5 text-xs font-mono tabular-nums">
                  <div className="flex items-center justify-between">
                    <span className="font-sans text-slate-500 dark:text-slate-400">
                      Notional Premium ({optTotalQty} × ₹{optLtp})
                    </span>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      ₹{optPremiumValue.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="font-sans text-slate-500 dark:text-slate-400">
                      Est. Option Charges (STT/GST/₹20)
                    </span>
                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                      ₹{optionCharges.totalCharges.toFixed(2)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="font-sans text-slate-500 dark:text-slate-400">
                      {estimatedOptionMarginOrCost.label}
                    </span>
                    <span
                      className={`font-bold ${
                        estimatedOptionMarginOrCost.cashImpact >= 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {estimatedOptionMarginOrCost.cashImpact >= 0 ? '+' : ''}₹
                      {Math.abs(estimatedOptionMarginOrCost.cashImpact).toLocaleString('en-IN', {
                        maximumFractionDigits: 2,
                      })}
                    </span>
                  </div>
                  {activeOptionRow && activeOptionQuote && optLots > 0 && (() => {
                    const strike = activeOptionRow.strikePrice;
                    const spot = optionChain?.underlying.spotPrice || strike;
                    const prem = activeOptionQuote.ltp;
                    const breakeven = selectedOptionType === 'CE' ? strike + prem : strike - prem;
                    const span = Math.max(spot * 0.08, prem * 4);
                    const points = Array.from({ length: 11 }, (_, idx) => {
                      const s = spot - span + (idx / 10) * span * 2;
                      const intrinsic =
                        selectedOptionType === 'CE' ? Math.max(0, s - strike) : Math.max(0, strike - s);
                      const pnlPerUnit = optSide === 'BUY' ? intrinsic - prem : prem - intrinsic;
                      return { s, pnl: pnlPerUnit * optTotalQty };
                    });
                    const maxPnl = Math.max(...points.map((p) => p.pnl), 1);
                    const minPnl = Math.min(...points.map((p) => p.pnl), -1);
                    const rng = Math.max(maxPnl - minPnl, 1);
                    const zeroY = 56 - ((0 - minPnl) / rng) * 48;
                    const poly = points
                      .map((p, idx) => {
                        const x = 6 + (idx / 10) * 208;
                        const y = 56 - ((p.pnl - minPnl) / rng) * 48;
                        return `${x.toFixed(1)},${y.toFixed(1)}`;
                      })
                      .join(' ');
                    return (
                      <div className="pt-2 mt-1 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
                        <div className="flex items-center justify-between text-[10px] text-slate-500">
                          <span className="font-sans font-medium">Expiry Payoff Diagram</span>
                          <span>BE: ₹{breakeven.toFixed(1)}</span>
                        </div>
                        <svg
                          key={`opt-payoff-${splashRevealKey}-${optSide}-${strike}-${selectedOptionType}`}
                          viewBox="0 0 220 62"
                          className="w-full h-16 animate-dalalx-chart-reveal"
                        >
                          <line
                            x1="6"
                            x2="214"
                            y1={zeroY}
                            y2={zeroY}
                            stroke="#64748B"
                            strokeWidth="1"
                            strokeDasharray="3 3"
                          />
                          <polyline
                            fill="none"
                            stroke={optSide === 'BUY' ? '#16A34A' : '#DC2626'}
                            strokeWidth="2"
                            points={poly}
                            className="animate-dalalx-svg-draw"
                          />
                        </svg>
                        <div className="flex items-center justify-between text-[10px] text-slate-500">
                          <span>
                            Max Profit:{' '}
                            <strong className="text-emerald-600 dark:text-emerald-400">
                              {optSide === 'BUY' ? 'Unlimited' : `₹${(prem * optTotalQty).toLocaleString('en-IN')}`}
                            </strong>
                          </span>
                          <span>
                            Max Loss:{' '}
                            <strong className="text-red-600 dark:text-red-400">
                              {optSide === 'BUY' ? `₹${(prem * optTotalQty).toLocaleString('en-IN')}` : 'Unlimited'}
                            </strong>
                          </span>
                        </div>
                      </div>
                    );
                  })()}
                  {firebaseUser && (
                    <div className="flex items-center justify-between pt-1.5 border-t border-slate-200 dark:border-slate-800">
                      <span className="font-sans text-slate-500 dark:text-slate-400">
                        Est. Cash After Order
                      </span>
                      <span
                        className={`font-semibold ${
                          optInsufficientFunds
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        ₹
                        {(availableBalance + estimatedOptionMarginOrCost.cashImpact).toLocaleString(
                          'en-IN',
                          { maximumFractionDigits: 2 },
                        )}
                      </span>
                    </div>
                  )}
                </div>

                {optInsufficientFunds && (
                  <div className="text-xs text-red-600 dark:text-red-400 space-y-1">
                    <p>
                      Insufficient virtual margin for this F&amp;O order. Reduce lots or add fake
                      practice money.
                    </p>
                    <button
                      type="button"
                      onClick={() => setAddFundsOpen(true)}
                      className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                    >
                      + Add Virtual Practice Money
                    </button>
                  </div>
                )}

                {!firebaseUser ? (
                  <button
                    type="button"
                    onClick={onRequireAuth}
                    className="w-full py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
                  >
                    Sign In to Trade Options
                  </button>
                ) : !optConfirmStep ? (
                  <button
                    type="button"
                    disabled={!canPreviewOption}
                    onClick={() => setOptConfirmStep(true)}
                    className={`w-full py-2.5 rounded-lg text-white text-xs font-bold transition-opacity disabled:opacity-40 ${
                      optSide === 'BUY'
                        ? 'bg-emerald-600 hover:bg-emerald-700'
                        : 'bg-red-600 hover:bg-red-700'
                    }`}
                  >
                    {optSide === 'BUY' ? 'Buy' : 'Sell'} {optLots} Lot{optLots !== 1 ? 's' : ''}{' '}
                    {optionUnderlying} {activeOptionRow?.strikePrice} {selectedOptionType}
                  </button>
                ) : (
                  <div className="p-3 rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50/70 dark:bg-blue-950/30 space-y-2.5">
                    <p className="text-xs text-slate-800 dark:text-slate-200 font-medium">
                      Confirm virtual Option <span className="font-bold">{optSide}</span>:{' '}
                      <span className="font-mono font-bold">
                        {optLots} lot(s) ({optTotalQty} qty) {activeOptionQuote?.contractSymbol}
                      </span>{' '}
                      @ ₹{optLtp.toLocaleString('en-IN')}?
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setOptConfirmStep(false)}
                        disabled={submitting}
                        className="py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={handleConfirmOptionOrder}
                        className={`py-2 rounded-lg text-white text-xs font-bold disabled:opacity-50 ${
                          optSide === 'BUY'
                            ? 'bg-emerald-600 hover:bg-emerald-700'
                            : 'bg-red-600 hover:bg-red-700'
                        }`}
                      >
                        {submitting ? 'Executing...' : `Confirm ${optSide}`}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add Virtual Money Modal */}
      <AddVirtualFundsModal
        isOpen={addFundsOpen}
        onClose={() => setAddFundsOpen(false)}
        currentBalance={wallet?.availableBalance ?? 1_000_000}
        startingCapital={wallet?.startingCapital ?? 1_000_000}
        recentTopUps={recentTopUps}
        onSuccess={(data) => {
          setWallet(data.wallet);
          if (data.holdings) setHoldings(data.holdings);
          if (data.optionHoldings) setOptionHoldings(data.optionHoldings);
          if (data.recentTopUps) setRecentTopUps(data.recentTopUps);
        }}
      />

      {/* Zerodha Kite / Upstox Pro 5-Level Market Depth Modal */}
      <MarketDepthModal
        isOpen={Boolean(depthTarget)}
        target={depthTarget}
        sandboxMode={sandboxMode}
        onClose={() => setDepthTarget(null)}
        onTradeAction={(chosenSide, chosenExchange) => {
          if (depthTarget?.kind === 'OPTION') {
            setOptSide(chosenSide);
            setOptConfirmStep(false);
          } else if (depthTarget?.kind === 'EQUITY') {
            setSelectedSymbol(depthTarget.symbol);
            if (chosenExchange) setExchange(chosenExchange);
            setSide(chosenSide);
            setConfirmStep(false);
          }
        }}
      />
    </div>
  );
};
