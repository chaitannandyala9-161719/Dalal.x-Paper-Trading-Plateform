import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Banknote, Download, Edit3, Plus, Printer, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useMarketTicks, type MarketTicksResponse } from '../hooks/useMarketTicks.ts';
import { authFetch } from '../lib/firebase.ts';
import { DataStatusBanner } from '../components/DataStatusBanner.tsx';
import { AddVirtualFundsModal } from '../components/AddVirtualFundsModal.tsx';
import type {
  AppSection,
  IndianStockRecord,
  MarketProviderStatus,
  PaperHoldingRecord,
  PaperOptionHoldingRecord,
  PaperOrderRecord,
  PortfolioRecord,
  PortfolioTransactionRecord,
  VirtualWalletSummary,
  VirtualWalletTopupRecord,
} from '../types/domain.ts';

interface PortfolioViewProps {
  onSelectStock: (symbol: string) => void;
  onPaperTrade?: (symbol: string) => void;
  onNavigate?: (section: AppSection) => void;
  onRequireAuth: () => void;
}

interface HoldingSummary {
  symbol: string;
  companyName: string;
  exchange: 'NSE' | 'BSE';
  sector: string;
  netQty: number;
  avgBuyPrice: number;
  investedCost: number;
  realizedPnl: number;
  currentPrice: number | null;
  currentValue: number | null;
  unrealizedPnl: number | null;
  allocationPct: number;
}

export const PortfolioView: React.FC<PortfolioViewProps> = ({
  onSelectStock,
  onPaperTrade,
  onNavigate,
  onRequireAuth,
}) => {
  const { firebaseUser, sandboxMode, setSandboxMode } = useAuth();
  const [portfolioTab, setPortfolioTab] = useState<'paper' | 'manual'>('paper');
  const [paperWallet, setPaperWallet] = useState<VirtualWalletSummary | null>(null);
  const [paperHoldings, setPaperHoldings] = useState<PaperHoldingRecord[]>([]);
  const [paperOrders, setPaperOrders] = useState<PaperOrderRecord[]>([]);
  const [optionHoldings, setOptionHoldings] = useState<PaperOptionHoldingRecord[]>([]);
  const [recentTopUps, setRecentTopUps] = useState<VirtualWalletTopupRecord[]>([]);
  const [addFundsOpen, setAddFundsOpen] = useState(false);
  const [portfolios, setPortfolios] = useState<PortfolioRecord[]>([]);
  const [activePortfolioId, setActivePortfolioId] = useState<number | null>(null);
  const [stocks, setStocks] = useState<IndianStockRecord[]>([]);
  const [providerStatus, setProviderStatus] = useState<MarketProviderStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Transaction form state
  const [editingTxId, setEditingTxId] = useState<number | null>(null);
  const [symbol, setSymbol] = useState('RELIANCE');
  const [exchange, setExchange] = useState<'NSE' | 'BSE'>('NSE');
  const [side, setSide] = useState<'BUY' | 'SELL'>('BUY');
  const [quantity, setQuantity] = useState('10');
  const [price, setPrice] = useState('1280');
  const [charges, setCharges] = useState('25');
  const [tradeDate, setTradeDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');

  // New portfolio name
  const [newPortfolioName, setNewPortfolioName] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const mktRes = await fetch(`/api/market/stocks?sandbox=${sandboxMode}`);
      if (mktRes.ok) {
        const mkt = await mktRes.json();
        setStocks(mkt.stocks || []);
        setProviderStatus(mkt.providerStatus);
      }
      if (firebaseUser) {
        const [pfRes, paperRes, ordersRes] = await Promise.all([
          authFetch('/api/portfolios'),
          authFetch('/api/paper/portfolio'),
          authFetch('/api/paper/orders'),
        ]);
        if (!pfRes.ok) throw new Error('Failed to load portfolios.');
        const pfData = await pfRes.json();
        const list: PortfolioRecord[] = pfData.portfolios || [];
        setPortfolios(list);
        setActivePortfolioId((prev) =>
          prev && list.some((p) => p.id === prev) ? prev : (list[0]?.id ?? null),
        );
        if (paperRes.ok) {
          const paperData = await paperRes.json();
          setPaperWallet(paperData.wallet || null);
          setPaperHoldings(paperData.holdings || []);
          setOptionHoldings(paperData.optionHoldings || []);
          setRecentTopUps(paperData.recentTopUps || []);
        }
        if (ordersRes.ok) {
          const ordData = await ordersRes.json();
          setPaperOrders(ordData.orders || []);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load portfolio.');
    } finally {
      setLoading(false);
    }
  }, [firebaseUser, sandboxMode]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useMarketTicks(
    sandboxMode,
    (snap: MarketTicksResponse) => {
      setStocks((prev) =>
        prev.map((s) => {
          const t = snap.equities[s.symbol];
          if (!t) return s;
          return {
            ...s,
            lastPrice: t.price,
            change: t.change,
            changePercent: t.changePct,
            volume: t.volume,
            asOf: snap.lastTickAt,
          };
        }),
      );
    },
    1000,
  );

  useEffect(() => {
    if (!sandboxMode || !firebaseUser) return;
    const timer = window.setInterval(async () => {
      try {
        const paperRes = await authFetch('/api/paper/portfolio');
        if (!paperRes.ok) return;
        const paperData = await paperRes.json();
        setPaperWallet(paperData.wallet || null);
        setPaperHoldings(paperData.holdings || []);
        setOptionHoldings(paperData.optionHoldings || []);
        if (paperData.autoFilledCount && paperData.autoFilledCount > 0) {
          const ordRes = await authFetch('/api/paper/orders');
          if (ordRes.ok) {
            const ordData = await ordRes.json();
            setPaperOrders(ordData.orders || []);
          }
        }
      } catch {
        // Ignore silent live refresh errors
      }
    }, 4000);
    return () => window.clearInterval(timer);
  }, [sandboxMode, firebaseUser]);

  const activePortfolio =
    portfolios.find((p) => p.id === activePortfolioId) || portfolios[0] || null;
  const stockMap = useMemo(() => new Map(stocks.map((s) => [s.symbol, s])), [stocks]);

  // FIFO Position & P&L Calculator
  const analytics = useMemo(() => {
    const txs = [...(activePortfolio?.transactions || [])].sort((a, b) =>
      a.tradeDate.localeCompare(b.tradeDate),
    );
    const bySymbol = new Map<
      string,
      {
        symbol: string;
        companyName: string;
        exchange: 'NSE' | 'BSE';
        lots: Array<{ qty: number; unitCost: number }>;
        realizedPnl: number;
      }
    >();

    for (const tx of txs) {
      const qty = Number(tx.quantity);
      const px = Number(tx.price);
      const chg = Number(tx.charges || 0);
      if (!bySymbol.has(tx.symbol)) {
        bySymbol.set(tx.symbol, {
          symbol: tx.symbol,
          companyName: tx.companyName,
          exchange: tx.exchange,
          lots: [],
          realizedPnl: 0,
        });
      }
      const pos = bySymbol.get(tx.symbol)!;
      if (tx.side === 'BUY') {
        const unitCost = (qty * px + chg) / qty;
        pos.lots.push({ qty, unitCost });
      } else {
        let remaining = qty;
        let costRemoved = 0;
        while (remaining > 0 && pos.lots.length > 0) {
          const lot = pos.lots[0];
          const take = Math.min(remaining, lot.qty);
          costRemoved += take * lot.unitCost;
          lot.qty -= take;
          remaining -= take;
          if (lot.qty <= 0.00001) pos.lots.shift();
        }
        const netProceeds = qty * px - chg;
        pos.realizedPnl += netProceeds - costRemoved;
      }
    }

    let totalInvested = 0;
    let totalRealized = 0;
    let totalEstimatedValue: number | null = 0;

    const holdings: HoldingSummary[] = [];
    for (const pos of bySymbol.values()) {
      const netQty = pos.lots.reduce((s, l) => s + l.qty, 0);
      const investedCost = pos.lots.reduce((s, l) => s + l.qty * l.unitCost, 0);
      totalInvested += investedCost;
      totalRealized += pos.realizedPnl;

      if (netQty <= 0.00001 && Math.abs(pos.realizedPnl) < 0.01) continue;

      const mkt = stockMap.get(pos.symbol);
      const currentPrice = mkt?.lastPrice ?? null;
      const currentValue = currentPrice !== null ? netQty * currentPrice : null;
      const unrealizedPnl = currentValue !== null ? currentValue - investedCost : null;

      if (netQty > 0) {
        if (currentValue === null) {
          totalEstimatedValue = null;
        } else if (totalEstimatedValue !== null) {
          totalEstimatedValue += currentValue;
        }
      }

      holdings.push({
        symbol: pos.symbol,
        companyName: mkt?.companyName || pos.companyName,
        exchange: pos.exchange,
        sector: mkt?.sector || 'Indian Equity',
        netQty,
        avgBuyPrice: netQty > 0 ? investedCost / netQty : 0,
        investedCost,
        realizedPnl: pos.realizedPnl,
        currentPrice,
        currentValue,
        unrealizedPnl,
        allocationPct: 0,
      });
    }

    for (const h of holdings) {
      h.allocationPct = totalInvested > 0 ? (h.investedCost / totalInvested) * 100 : 0;
    }

    const totalUnrealized =
      totalEstimatedValue !== null ? totalEstimatedValue - totalInvested : null;

    return {
      holdings: holdings.sort((a, b) => b.investedCost - a.investedCost),
      totalInvested,
      totalRealized,
      totalEstimatedValue,
      totalUnrealized,
    };
  }, [activePortfolio, stockMap]);

  const paperAnalytics = useMemo(() => {
    const sectorTotals = new Map<string, number>();
    let totalVal = 0;
    for (const h of paperHoldings) {
      const sec = stockMap.get(h.symbol)?.sector || 'Other';
      sectorTotals.set(sec, (sectorTotals.get(sec) || 0) + h.currentValue);
      totalVal += h.currentValue;
    }
    const sectors = Array.from(sectorTotals.entries())
      .map(([sector, value]) => ({
        sector,
        value,
        pct: totalVal > 0 ? (value / totalVal) * 100 : 0,
      }))
      .sort((a, b) => b.value - a.value);

    const closed = paperOrders.filter(
      (o) => o.status === 'EXECUTED' && o.side === 'SELL' && o.realizedPnl !== null,
    );
    const wins = closed.filter((o) => (o.realizedPnl ?? 0) > 0);
    const losses = closed.filter((o) => (o.realizedPnl ?? 0) < 0);
    const winRate = closed.length > 0 ? (wins.length / closed.length) * 100 : 0;
    const avgWin =
      wins.length > 0
        ? wins.reduce((s, o) => s + (o.realizedPnl ?? 0), 0) / wins.length
        : 0;
    const avgLoss =
      losses.length > 0
        ? Math.abs(losses.reduce((s, o) => s + (o.realizedPnl ?? 0), 0) / losses.length)
        : 0;
    const riskReward = avgLoss > 0 ? avgWin / avgLoss : 0;

    // Max drawdown estimate from chronological cumulative realized P&L curve
    const chrono = [...closed].sort((a, b) => a.executedAt.localeCompare(b.executedAt));
    let equity = paperWallet?.startingCapital ?? 1_000_000;
    let peak = equity;
    let maxDdPct = 0;
    for (const o of chrono) {
      equity += o.realizedPnl ?? 0;
      if (equity > peak) peak = equity;
      if (peak > 0) {
        const dd = ((peak - equity) / peak) * 100;
        if (dd > maxDdPct) maxDdPct = dd;
      }
    }

    const sortedHoldings = [...paperHoldings].sort(
      (a, b) => b.unrealizedPnlPct - a.unrealizedPnlPct,
    );
    const bestStock = sortedHoldings[0] || null;
    const worstStock = sortedHoldings.length > 1 ? sortedHoldings[sortedHoldings.length - 1] : null;

    return {
      sectors,
      closedCount: closed.length,
      winRate,
      avgWin,
      avgLoss,
      riskReward,
      maxDdPct,
      bestStock,
      worstStock,
    };
  }, [paperHoldings, paperOrders, paperWallet, stockMap]);

  const handleExportPaperCsv = () => {
    const headers = [
      'Symbol',
      'Exchange',
      'Sector',
      'Quantity',
      'AvgBuyPriceINR',
      'CurrentPriceINR',
      'MarketValueINR',
      'UnrealizedPnlINR',
      'UnrealizedPnlPct',
      'RealizedPnlINR',
      'PriceSource',
    ];
    const rows = paperHoldings.map((h) => [
      h.symbol,
      h.exchange,
      `"${(stockMap.get(h.symbol)?.sector || 'Other').replaceAll('"', '""')}"`,
      h.quantity,
      h.avgBuyPrice,
      h.currentPrice,
      h.currentValue,
      h.unrealizedPnl,
      h.unrealizedPnlPct.toFixed(2),
      h.realizedPnl,
      h.priceSource,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `dalalx-paper-portfolio-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  if (!firebaseUser) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-8 text-center">
        <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
          Manual Portfolio Ledger
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
          Sign in to record NSE &amp; BSE buy/sell transactions, calculate FIFO realized P&amp;L,
          and inspect your capital allocation.
        </p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="mt-5 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
        >
          Sign In to Open Portfolio
        </button>
      </div>
    );
  }

  const handleSaveTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePortfolio) return;
    setError(null);
    setFeedback(null);
    const matched = stockMap.get(symbol);
    const payload = {
      symbol,
      companyName: matched?.companyName || symbol,
      exchange,
      side,
      quantity: Number(quantity),
      price: Number(price),
      charges: Number(charges || 0),
      tradeDate,
      notes: notes.trim() || undefined,
    };

    const url = editingTxId
      ? `/api/transactions/${editingTxId}`
      : `/api/portfolios/${activePortfolio.id}/transactions`;
    const method = editingTxId ? 'PATCH' : 'POST';

    const res = await authFetch(url, { method, body: JSON.stringify(payload) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || 'Could not save transaction.');
      return;
    }

    setEditingTxId(null);
    setNotes('');
    setFeedback(
      editingTxId
        ? `Updated ${side} transaction for ${symbol}.`
        : `Recorded confirmed ${side} transaction for ${symbol}.`,
    );
    await loadData();
  };

  const handleEditTx = (tx: PortfolioTransactionRecord) => {
    setEditingTxId(tx.id);
    setSymbol(tx.symbol);
    setExchange(tx.exchange);
    setSide(tx.side);
    setQuantity(String(Number(tx.quantity)));
    setPrice(String(Number(tx.price)));
    setCharges(String(Number(tx.charges)));
    setTradeDate(tx.tradeDate);
    setNotes(tx.notes || '');
  };

  const handleDeleteTx = async (tx: PortfolioTransactionRecord) => {
    if (!window.confirm(`Delete ${tx.side} ${tx.quantity} ${tx.symbol} on ${tx.tradeDate}?`)) {
      return;
    }
    const res = await authFetch(`/api/transactions/${tx.id}`, { method: 'DELETE' });
    if (res.ok) {
      setFeedback('Transaction deleted.');
      await loadData();
    }
  };

  const handleCreatePortfolio = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPortfolioName.trim()) return;
    setError(null);
    const res = await authFetch('/api/portfolios', {
      method: 'POST',
      body: JSON.stringify({ name: newPortfolioName.trim() }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || 'Could not create portfolio.');
      return;
    }
    setNewPortfolioName('');
    await loadData();
    setActivePortfolioId(data.portfolio.id);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            My Portfolio
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Track your ₹10,00,000 Paper Trading portfolio alongside your Manual Recordkeeping
            ledger.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 text-xs">
            <button
              type="button"
              onClick={() => setPortfolioTab('paper')}
              className={`px-3 py-1.5 rounded-md font-semibold transition-colors ${
                portfolioTab === 'paper'
                  ? 'bg-white dark:bg-[#0B0F17] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Paper Trading Portfolio
            </button>
            <button
              type="button"
              onClick={() => setPortfolioTab('manual')}
              className={`px-3 py-1.5 rounded-md font-semibold transition-colors ${
                portfolioTab === 'manual'
                  ? 'bg-white dark:bg-[#0B0F17] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Manual Ledger
            </button>
          </div>

          {portfolioTab === 'manual' && (
            <>
              <select
                value={activePortfolio?.id || ''}
                onChange={(e) => setActivePortfolioId(Number(e.target.value))}
                aria-label="Select portfolio ledger"
                className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              >
                {portfolios.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>

              <form onSubmit={handleCreatePortfolio} className="hidden sm:flex items-center gap-1.5">
                <input
                  type="text"
                  value={newPortfolioName}
                  onChange={(e) => setNewPortfolioName(e.target.value)}
                  placeholder="New ledger name..."
                  className="px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 w-36"
                />
                <button
                  type="submit"
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Add Ledger
                </button>
              </form>
            </>
          )}
        </div>
      </div>

      {portfolioTab === 'paper' ? (
        <div className="space-y-6">
          {/* Paper Portfolio Action Bar */}
          <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/20 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="text-amber-900 dark:text-amber-200">
              <strong className="font-mono">{paperWallet?.priceSource || 'DEMO DATA'}</strong> —
              Virtual holdings and unrealized P&amp;L are valued using backend demo/fallback quotes
              from your ₹10,00,000 starting capital.
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setAddFundsOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap"
              >
                <Banknote className="w-3.5 h-3.5" />
                <span>+ Add Virtual Money</span>
              </button>
              <button
                type="button"
                onClick={handleExportPaperCsv}
                disabled={paperHoldings.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-900 text-xs font-medium text-slate-800 dark:text-slate-200 disabled:opacity-40 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>CSV</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-900 text-xs font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print / PDF</span>
              </button>
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate('trading-history')}
                  className="px-3 py-1.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-900 text-xs font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap"
                >
                  Trading History
                </button>
              )}
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate('paper-trading')}
                  className="px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold whitespace-nowrap"
                >
                  Place Paper Order
                </button>
              )}
            </div>
          </div>

          {/* Paper Portfolio KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 font-mono tabular-nums">
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
              <p className="font-sans text-xs text-slate-500 dark:text-slate-400">
                Available Cash
              </p>
              <p className="mt-1.5 text-lg font-bold text-slate-900 dark:text-white">
                ₹{(paperWallet?.availableBalance ?? 1_000_000).toLocaleString('en-IN', { maximumFractionDigits: 2 })}
              </p>
              <p className="font-sans mt-1 text-[11px] text-slate-500">
                Of ₹{(paperWallet?.startingCapital ?? 1_000_000).toLocaleString('en-IN')} capital
              </p>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
              <p className="font-sans text-xs text-slate-500 dark:text-slate-400">
                Invested Amount
              </p>
              <p className="mt-1.5 text-lg font-bold text-slate-900 dark:text-white">
                ₹{(paperWallet?.investedAmount ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}
              </p>
              <p className="font-sans mt-1 text-[11px] text-slate-500">Cost basis in shares</p>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
              <p className="font-sans text-xs text-slate-500 dark:text-slate-400">
                Portfolio Market Value
              </p>
              <p className="mt-1.5 text-lg font-bold text-slate-900 dark:text-white">
                ₹{(paperWallet?.portfolioMarketValue ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}
              </p>
              <p className="font-sans mt-1 text-[11px] text-slate-500">
                Total Equity: ₹{(paperWallet?.totalEquityValue ?? 1_000_000).toLocaleString('en-IN')}
              </p>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
              <p className="font-sans text-xs text-slate-500 dark:text-slate-400">
                Unrealized P&amp;L
              </p>
              <p
                className={`mt-1.5 text-lg font-bold ${
                  (paperWallet?.unrealizedPnl ?? 0) >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-red-600 dark:text-red-400'
                }`}
              >
                {(paperWallet?.unrealizedPnl ?? 0) >= 0 ? '+' : ''}₹
                {(paperWallet?.unrealizedPnl ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}
              </p>
              <p className="font-sans mt-1 text-[11px] text-slate-500">Open positions mark-to-market</p>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
              <p className="font-sans text-xs text-slate-500 dark:text-slate-400">
                Realized P&amp;L &amp; Return
              </p>
              <p
                className={`mt-1.5 text-lg font-bold ${
                  (paperWallet?.realizedPnl ?? 0) >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-red-600 dark:text-red-400'
                }`}
              >
                {(paperWallet?.realizedPnl ?? 0) >= 0 ? '+' : ''}₹
                {(paperWallet?.realizedPnl ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}
              </p>
              <p className="font-sans mt-1 text-[11px] text-slate-500">
                Overall Return:{' '}
                <span className="font-mono font-semibold">
                  {(paperWallet?.totalReturnPct ?? 0) >= 0 ? '+' : ''}
                  {(paperWallet?.totalReturnPct ?? 0).toFixed(2)}%
                </span>
              </p>
            </div>
          </div>

          {/* Performance, Risk & Sector Allocation Strip */}
          {(paperAnalytics.closedCount > 0 || paperAnalytics.sectors.length > 0) && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono tabular-nums text-xs">
                <div>
                  <p className="font-sans text-[11px] text-slate-500">Win Rate</p>
                  <p className="mt-1 text-sm font-bold text-slate-900 dark:text-white">
                    {paperAnalytics.closedCount > 0
                      ? `${paperAnalytics.winRate.toFixed(1)}%`
                      : '—'}
                  </p>
                  <p className="font-sans text-[10px] text-slate-400">
                    {paperAnalytics.closedCount} closed sell(s)
                  </p>
                </div>
                <div>
                  <p className="font-sans text-[11px] text-slate-500">Avg Win / Loss</p>
                  <p className="mt-1 text-xs font-bold">
                    <span className="text-emerald-600 dark:text-emerald-400">
                      +₹{paperAnalytics.avgWin.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                    </span>{' '}
                    /{' '}
                    <span className="text-red-600 dark:text-red-400">
                      -₹{paperAnalytics.avgLoss.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                    </span>
                  </p>
                  <p className="font-sans text-[10px] text-slate-400">
                    R:R {paperAnalytics.riskReward > 0 ? `${paperAnalytics.riskReward.toFixed(2)}` : '—'}
                  </p>
                </div>
                <div>
                  <p className="font-sans text-[11px] text-slate-500">Max Drawdown (Est.)</p>
                  <p className="mt-1 text-sm font-bold text-red-600 dark:text-red-400">
                    -{paperAnalytics.maxDdPct.toFixed(2)}%
                  </p>
                  <p className="font-sans text-[10px] text-slate-400">Realized curve</p>
                </div>
                <div>
                  <p className="font-sans text-[11px] text-slate-500">Best / Worst</p>
                  <p className="mt-1 text-[11px] font-bold">
                    <span className="text-emerald-600 dark:text-emerald-400">
                      {paperAnalytics.bestStock
                        ? `${paperAnalytics.bestStock.symbol} (${paperAnalytics.bestStock.unrealizedPnlPct >= 0 ? '+' : ''}${paperAnalytics.bestStock.unrealizedPnlPct.toFixed(1)}%)`
                        : '—'}
                    </span>
                  </p>
                  <p className="text-[11px] font-bold text-red-600 dark:text-red-400">
                    {paperAnalytics.worstStock
                      ? `${paperAnalytics.worstStock.symbol} (${paperAnalytics.worstStock.unrealizedPnlPct >= 0 ? '+' : ''}${paperAnalytics.worstStock.unrealizedPnlPct.toFixed(1)}%)`
                      : '—'}
                  </p>
                </div>
              </div>

              <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-4 space-y-2">
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Sector Allocation
                </p>
                {paperAnalytics.sectors.length === 0 ? (
                  <p className="text-[11px] text-slate-500">No open equity holdings yet.</p>
                ) : (
                  <div className="space-y-1.5">
                    {paperAnalytics.sectors.slice(0, 5).map((s) => (
                      <div key={s.sector} className="space-y-0.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-slate-700 dark:text-slate-300 truncate pr-2">
                            {s.sector}
                          </span>
                          <span className="font-mono tabular-nums text-slate-500">
                            {s.pct.toFixed(1)}%
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full bg-blue-600 dark:bg-blue-500"
                            style={{ width: `${Math.min(100, s.pct)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Paper Holdings & Allocation Table */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-x-auto">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Virtual Paper Holdings ({paperHoldings.length})
              </h2>
              <span className="font-mono text-[11px] text-amber-700 dark:text-amber-400">
                {paperWallet?.priceSource || 'DEMO DATA'}
              </span>
            </div>

            {paperHoldings.length > 0 && (
              <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#0E1420] space-y-2">
                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span>Equity Holdings Allocation (by Current Market Value)</span>
                  <span className="font-mono tabular-nums">100.0%</span>
                </div>
                <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-slate-200 dark:bg-slate-800">
                  {paperHoldings.map((h, i) => {
                    const palette = [
                      'bg-blue-600 dark:bg-blue-500',
                      'bg-emerald-600 dark:bg-emerald-500',
                      'bg-violet-600 dark:bg-violet-500',
                      'bg-cyan-600 dark:bg-cyan-500',
                      'bg-amber-600 dark:bg-amber-500',
                      'bg-slate-500 dark:bg-slate-400',
                    ];
                    return (
                      <div
                        key={h.id}
                        style={{ width: `${h.allocationPct}%` }}
                        title={`${h.symbol}: ${h.allocationPct.toFixed(1)}%`}
                        className={`${palette[i % palette.length]} h-full border-r last:border-r-0 border-white/60 dark:border-slate-900/60`}
                      />
                    );
                  })}
                </div>
              </div>
            )}

            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4 font-semibold">Stock</th>
                  <th className="py-3 px-4 font-semibold text-right">Qty Owned</th>
                  <th className="py-3 px-4 font-semibold text-right">Avg Buy Price</th>
                  <th className="py-3 px-4 font-semibold text-right">Current Price</th>
                  <th className="py-3 px-4 font-semibold text-right">Market Value</th>
                  <th className="py-3 px-4 font-semibold text-right">Unrealized P&amp;L</th>
                  <th className="py-3 px-4 font-semibold text-right">Realized P&amp;L</th>
                  <th className="py-3 px-4 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 font-mono tabular-nums">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center font-sans text-slate-500">
                      Loading virtual holdings...
                    </td>
                  </tr>
                ) : paperHoldings.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center font-sans text-slate-500">
                      You have ₹10,00,000 cash ready in your Virtual Wallet. Open Paper Trading to
                      execute your first virtual equity order.
                    </td>
                  </tr>
                ) : (
                  paperHoldings.map((h) => {
                    const pos = h.unrealizedPnl >= 0;
                    return (
                      <tr key={h.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-3 px-4 font-sans">
                          <button
                            type="button"
                            onClick={() => onSelectStock(h.symbol)}
                            className="font-mono font-bold text-blue-700 dark:text-blue-400 hover:underline"
                          >
                            {h.symbol}
                          </button>
                          <span className="ml-1.5 font-mono text-[11px] text-slate-400">
                            {h.exchange}
                          </span>
                          <p className="text-[11px] text-slate-500 truncate max-w-[180px]">
                            {h.companyName}
                          </p>
                        </td>
                        <td className="py-3 px-4 text-right">{h.quantity.toLocaleString('en-IN')}</td>
                        <td className="py-3 px-4 text-right">
                          ₹{h.avgBuyPrice.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div>
                            ₹{h.currentPrice.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                          </div>
                          <div className="text-[10px] text-amber-700 dark:text-amber-400">
                            {h.priceSource}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right font-semibold">
                          ₹{h.currentValue.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                        </td>
                        <td
                          className={`py-3 px-4 text-right ${
                            pos
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-red-600 dark:text-red-400'
                          }`}
                        >
                          {pos ? '+' : ''}₹
                          {h.unrealizedPnl.toLocaleString('en-IN', { maximumFractionDigits: 2 })} (
                          {h.unrealizedPnlPct.toFixed(2)}%)
                        </td>
                        <td
                          className={`py-3 px-4 text-right ${
                            h.realizedPnl >= 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-red-600 dark:text-red-400'
                          }`}
                        >
                          {h.realizedPnl >= 0 ? '+' : ''}₹
                          {h.realizedPnl.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                        </td>
                        <td className="py-3 px-4 text-right font-sans">
                          {onPaperTrade && (
                            <button
                              type="button"
                              onClick={() => onPaperTrade(h.symbol)}
                              className="px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 text-[11px] font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
                            >
                              Trade
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Virtual F&O Option Positions Table */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-x-auto">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Virtual F&amp;O Option Positions ({optionHoldings.length})
              </h2>
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate('paper-trading')}
                  className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline"
                >
                  Open Option Chain
                </button>
              )}
            </div>
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4 font-semibold">Contract</th>
                  <th className="py-3 px-4 font-semibold">Side</th>
                  <th className="py-3 px-4 font-semibold text-right">Lots (Qty)</th>
                  <th className="py-3 px-4 font-semibold text-right">Avg Price</th>
                  <th className="py-3 px-4 font-semibold text-right">Current LTP</th>
                  <th className="py-3 px-4 font-semibold text-right">Equity / Blocked</th>
                  <th className="py-3 px-4 font-semibold text-right">Unrealized P&amp;L</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 font-mono tabular-nums">
                {optionHoldings.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-7 text-center font-sans text-slate-500">
                      No open Call/Put option positions. Switch to Options (NFO F&amp;O) in the
                      Paper Trading Terminal to buy or sell contracts.
                    </td>
                  </tr>
                ) : (
                  optionHoldings.map((opt) => {
                    const pos = opt.unrealizedPnl >= 0;
                    return (
                      <tr key={opt.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">
                          {opt.contractSymbol}
                          <span className="block font-sans text-[10px] font-normal text-slate-500">
                            {opt.underlying} · Exp {opt.expiry}
                          </span>
                        </td>
                        <td
                          className={`py-3 px-4 font-bold ${
                            opt.positionSide === 'LONG'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-red-600 dark:text-red-400'
                          }`}
                        >
                          {opt.positionSide}
                        </td>
                        <td className="py-3 px-4 text-right">
                          {opt.lots}L ({Math.abs(opt.quantity)})
                        </td>
                        <td className="py-3 px-4 text-right">
                          ₹{opt.avgPrice.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                        </td>
                        <td className="py-3 px-4 text-right">
                          ₹{opt.currentPrice.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                        </td>
                        <td className="py-3 px-4 text-right font-semibold">
                          ₹{opt.currentValue.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                        </td>
                        <td
                          className={`py-3 px-4 text-right font-semibold ${
                            pos
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-red-600 dark:text-red-400'
                          }`}
                        >
                          {pos ? '+' : ''}₹
                          {opt.unrealizedPnl.toLocaleString('en-IN', { maximumFractionDigits: 2 })}{' '}
                          ({opt.unrealizedPnlPct.toFixed(1)}%)
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <DataStatusBanner
            providerStatus={providerStatus}
            sandboxMode={sandboxMode}
            onToggleSandbox={setSandboxMode}
          />

      {error && (
        <div className="p-3 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}
      {feedback && (
        <div className="p-3 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 text-xs text-emerald-800 dark:text-emerald-300">
          {feedback}
        </div>
      )}

      {/* Portfolio KPI Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 font-mono tabular-nums">
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
          <p className="font-sans text-xs text-slate-500 dark:text-slate-400">
            Confirmed Invested Cost
          </p>
          <p className="mt-1.5 text-xl font-bold text-slate-900 dark:text-white">
            ₹{analytics.totalInvested.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
          </p>
          <p className="font-sans mt-1 text-[11px] text-slate-500">
            From confirmed transaction records
          </p>
        </div>

        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
          <p className="font-sans text-xs text-slate-500 dark:text-slate-400">
            Confirmed Realized P&amp;L
          </p>
          <p
            className={`mt-1.5 text-xl font-bold ${
              analytics.totalRealized >= 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-red-600 dark:text-red-400'
            }`}
          >
            {analytics.totalRealized >= 0 ? '+' : ''}₹
            {analytics.totalRealized.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
          </p>
          <p className="font-sans mt-1 text-[11px] text-slate-500">FIFO closed lots net of fees</p>
        </div>

        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
          <p className="font-sans text-xs text-slate-500 dark:text-slate-400">
            {sandboxMode ? 'Estimated Value (Demo Ref)' : 'Current Market Value'}
          </p>
          <p className="mt-1.5 text-xl font-bold text-slate-900 dark:text-white">
            {analytics.totalEstimatedValue !== null
              ? `₹${analytics.totalEstimatedValue.toLocaleString('en-IN', {
                  maximumFractionDigits: 2,
                })}`
              : 'Unavailable'}
          </p>
          <p className="font-sans mt-1 text-[11px] text-slate-500">
            {sandboxMode
              ? 'Estimated using Demo Reference prices'
              : 'Live market feed required'}
          </p>
        </div>

        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
          <p className="font-sans text-xs text-slate-500 dark:text-slate-400">
            {sandboxMode ? 'Estimated Unrealized P&L' : 'Unrealized P&L'}
          </p>
          <p
            className={`mt-1.5 text-xl font-bold ${
              analytics.totalUnrealized === null
                ? 'text-slate-500'
                : analytics.totalUnrealized >= 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-red-600 dark:text-red-400'
            }`}
          >
            {analytics.totalUnrealized !== null
              ? `${analytics.totalUnrealized >= 0 ? '+' : ''}₹${analytics.totalUnrealized.toLocaleString(
                  'en-IN',
                  { maximumFractionDigits: 2 },
                )}`
              : 'Unavailable'}
          </p>
          <p className="font-sans mt-1 text-[11px] text-slate-500">
            {analytics.totalUnrealized !== null && analytics.totalInvested > 0
              ? `${((analytics.totalUnrealized / analytics.totalInvested) * 100).toFixed(2)}% return`
              : 'Enable Demo Sandbox to preview'}
          </p>
        </div>
      </div>

      {/* Add / Edit Transaction Form */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {editingTxId ? 'Edit Transaction Record' : 'Record New Transaction'}
          </h2>
          {editingTxId && (
            <button
              type="button"
              onClick={() => setEditingTxId(null)}
              className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white"
            >
              Cancel Edit
            </button>
          )}
        </div>

        <form onSubmit={handleSaveTransaction} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Stock</label>
            <select
              value={symbol}
              onChange={(e) => setSymbol(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              {stocks.map((st) => (
                <option key={st.symbol} value={st.symbol}>
                  {st.symbol} — {st.companyName}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Exchange</label>
              <select
                value={exchange}
                onChange={(e) => setExchange(e.target.value as 'NSE' | 'BSE')}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              >
                <option value="NSE">NSE</option>
                <option value="BSE">BSE</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Type</label>
              <select
                value={side}
                onChange={(e) => setSide(e.target.value as 'BUY' | 'SELL')}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              >
                <option value="BUY">BUY</option>
                <option value="SELL">SELL</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Quantity</label>
              <input
                type="number"
                step="0.0001"
                min="0.0001"
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full px-2.5 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Price (₹)</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="w-full px-2.5 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Charges (₹)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={charges}
                onChange={(e) => setCharges(e.target.value)}
                className="w-full px-2.5 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Trade Date</label>
              <input
                type="date"
                required
                value={tradeDate}
                onChange={(e) => setTradeDate(e.target.value)}
                className="w-full px-2.5 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>
          </div>

          <div className="sm:col-span-2 lg:col-span-3">
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Transaction notes (e.g., Core long-term accumulation tranche)..."
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
            />
          </div>

          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{editingTxId ? 'Update Record' : 'Save Transaction'}</span>
          </button>
        </form>
      </div>

      {/* Holdings & Allocation Breakdown */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-x-auto">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Holdings &amp; Allocation Summary
          </h2>
          {analytics.holdings.length > 0 && (
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {analytics.holdings.length} active position(s)
            </span>
          )}
        </div>

        {analytics.holdings.length > 0 && analytics.totalInvested > 0 && (
          <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#0E1420] space-y-2.5">
            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span>Capital Allocation Weight (by Confirmed Invested Cost)</span>
              <span className="font-mono tabular-nums">100.0%</span>
            </div>
            <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-slate-200 dark:bg-slate-800">
              {analytics.holdings
                .filter((h) => h.allocationPct > 0)
                .map((h, i) => {
                  const palette = [
                    'bg-blue-600 dark:bg-blue-500',
                    'bg-emerald-600 dark:bg-emerald-500',
                    'bg-violet-600 dark:bg-violet-500',
                    'bg-cyan-600 dark:bg-cyan-500',
                    'bg-amber-600 dark:bg-amber-500',
                    'bg-slate-500 dark:bg-slate-400',
                  ];
                  return (
                    <div
                      key={h.symbol}
                      style={{ width: `${h.allocationPct}%` }}
                      title={`${h.symbol}: ${h.allocationPct.toFixed(1)}%`}
                      className={`${palette[i % palette.length]} h-full border-r last:border-r-0 border-white/60 dark:border-slate-900/60`}
                    />
                  );
                })}
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] font-mono tabular-nums">
              {analytics.holdings
                .filter((h) => h.allocationPct > 0)
                .slice(0, 6)
                .map((h, i) => {
                  const swatch = [
                    'bg-blue-600 dark:bg-blue-500',
                    'bg-emerald-600 dark:bg-emerald-500',
                    'bg-violet-600 dark:bg-violet-500',
                    'bg-cyan-600 dark:bg-cyan-500',
                    'bg-amber-600 dark:bg-amber-500',
                    'bg-slate-500 dark:bg-slate-400',
                  ];
                  return (
                    <span
                      key={h.symbol}
                      className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300"
                    >
                      <span
                        className={`w-2 h-2 rounded-xs ${swatch[i % swatch.length]}`}
                        aria-hidden="true"
                      />
                      <span className="font-semibold">{h.symbol}</span>
                      <span className="text-slate-500 dark:text-slate-400">
                        {h.allocationPct.toFixed(1)}%
                      </span>
                    </span>
                  );
                })}
            </div>
          </div>
        )}

        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
              <th className="py-3 px-4 font-semibold">Stock</th>
              <th className="py-3 px-4 font-semibold text-right">Net Qty</th>
              <th className="py-3 px-4 font-semibold text-right">Avg Cost (₹)</th>
              <th className="py-3 px-4 font-semibold text-right">Invested (₹)</th>
              <th className="py-3 px-4 font-semibold text-right">Allocation</th>
              <th className="py-3 px-4 font-semibold text-right">Realized P&amp;L</th>
              <th className="py-3 px-4 font-semibold text-right">Est. Unrealized</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 font-mono tabular-nums">
            {loading ? (
              <tr>
                <td colSpan={7} className="py-8 text-center font-sans text-slate-500">
                  Calculating portfolio holdings...
                </td>
              </tr>
            ) : analytics.holdings.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-8 text-center font-sans text-slate-500">
                  No holdings recorded yet. Use the form above to log your first buy transaction.
                </td>
              </tr>
            ) : (
              analytics.holdings.map((h) => (
                <tr key={h.symbol} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-3 px-4 font-sans">
                    <button
                      type="button"
                      onClick={() => onSelectStock(h.symbol)}
                      className="font-mono font-bold text-blue-700 dark:text-blue-400 hover:underline"
                    >
                      {h.symbol}
                    </button>
                    <p className="text-[11px] text-slate-500 truncate max-w-[200px]">
                      {h.companyName}
                    </p>
                  </td>
                  <td className="py-3 px-4 text-right">{h.netQty.toLocaleString('en-IN')}</td>
                  <td className="py-3 px-4 text-right">
                    ₹{h.avgBuyPrice.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                  </td>
                  <td className="py-3 px-4 text-right font-semibold">
                    ₹{h.investedCost.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <div className="inline-flex items-center justify-end gap-2">
                      <div className="hidden sm:block w-14 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-blue-600 dark:bg-blue-500"
                          style={{ width: `${Math.min(100, h.allocationPct)}%` }}
                        />
                      </div>
                      <span>{h.allocationPct.toFixed(1)}%</span>
                    </div>
                  </td>
                  <td
                    className={`py-3 px-4 text-right ${
                      h.realizedPnl >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {h.realizedPnl >= 0 ? '+' : ''}₹
                    {h.realizedPnl.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                  </td>
                  <td
                    className={`py-3 px-4 text-right ${
                      h.unrealizedPnl === null
                        ? 'text-slate-400'
                        : h.unrealizedPnl >= 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {h.unrealizedPnl !== null
                      ? `${h.unrealizedPnl >= 0 ? '+' : ''}₹${h.unrealizedPnl.toLocaleString(
                          'en-IN',
                          { maximumFractionDigits: 2 },
                        )}`
                      : 'Unavailable'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Transaction History */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-x-auto">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Confirmed Transaction History ({activePortfolio?.transactions.length || 0})
          </h2>
        </div>

        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
              <th className="py-3 px-4 font-semibold">Date</th>
              <th className="py-3 px-4 font-semibold">Stock</th>
              <th className="py-3 px-4 font-semibold">Side</th>
              <th className="py-3 px-4 font-semibold text-right">Qty</th>
              <th className="py-3 px-4 font-semibold text-right">Price (₹)</th>
              <th className="py-3 px-4 font-semibold text-right">Charges</th>
              <th className="py-3 px-4 font-semibold">Notes</th>
              <th className="py-3 px-4 font-semibold text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 font-mono tabular-nums">
            {(activePortfolio?.transactions || []).length === 0 ? (
              <tr>
                <td colSpan={8} className="py-6 text-center font-sans text-slate-500">
                  No confirmed transactions recorded in this ledger yet.
                </td>
              </tr>
            ) : (
              (activePortfolio?.transactions || []).map((tx) => (
                <tr key={tx.id}>
                  <td className="py-2.5 px-4">{tx.tradeDate}</td>
                  <td className="py-2.5 px-4 font-bold">
                    {tx.symbol} <span className="font-normal text-slate-400">{tx.exchange}</span>
                  </td>
                  <td
                    className={`py-2.5 px-4 font-bold ${
                      tx.side === 'BUY'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {tx.side}
                  </td>
                  <td className="py-2.5 px-4 text-right">{Number(tx.quantity)}</td>
                  <td className="py-2.5 px-4 text-right">
                    ₹{Number(tx.price).toLocaleString('en-IN')}
                  </td>
                  <td className="py-2.5 px-4 text-right">
                    ₹{Number(tx.charges).toLocaleString('en-IN')}
                  </td>
                  <td className="py-2.5 px-4 font-sans text-slate-500 max-w-[200px] truncate">
                    {tx.notes || '—'}
                  </td>
                  <td className="py-2.5 px-4 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleEditTx(tx)}
                        aria-label="Edit transaction"
                        className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteTx(tx)}
                        aria-label="Delete transaction"
                        className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-red-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
        </div>
      )}

      <AddVirtualFundsModal
        isOpen={addFundsOpen}
        onClose={() => setAddFundsOpen(false)}
        currentBalance={paperWallet?.availableBalance ?? 1_000_000}
        startingCapital={paperWallet?.startingCapital ?? 1_000_000}
        recentTopUps={recentTopUps}
        onSuccess={(data) => {
          setPaperWallet(data.wallet);
          if (data.holdings) setPaperHoldings(data.holdings);
          if (data.optionHoldings) setOptionHoldings(data.optionHoldings);
          if (data.recentTopUps) setRecentTopUps(data.recentTopUps);
        }}
      />
    </div>
  );
};
