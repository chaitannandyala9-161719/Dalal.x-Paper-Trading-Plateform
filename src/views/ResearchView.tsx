import React, { useCallback, useEffect, useState } from 'react';
import { Edit3, Plus, Trash2, GitCompare } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import { DataStatusBanner } from '../components/DataStatusBanner.tsx';
import type {
  IndianStockRecord,
  MarketProviderStatus,
  ResearchNoteRecord,
} from '../types/domain.ts';

interface ResearchViewProps {
  onRequireAuth: () => void;
}

const BEGINNER_DEFINITIONS = [
  { term: 'P/E Ratio', def: 'Price-to-Earnings: how many rupees you pay for ₹1 of annual company profit.' },
  { term: 'P/B Ratio', def: 'Price-to-Book: compares market price against net accounting asset value per share.' },
  { term: 'ROE (%)', def: 'Return on Equity: profit generated as a percentage of shareholders’ equity.' },
  { term: 'ROCE (%)', def: 'Return on Capital Employed: operating efficiency across both equity and debt capital.' },
  { term: 'Debt / Equity', def: 'Financial leverage showing total borrowings relative to shareholders’ capital.' },
];

export const ResearchView: React.FC<ResearchViewProps> = ({ onRequireAuth }) => {
  const { firebaseUser, experienceMode, sandboxMode, setSandboxMode } = useAuth();
  const [stocks, setStocks] = useState<IndianStockRecord[]>([]);
  const [providerStatus, setProviderStatus] = useState<MarketProviderStatus | null>(null);
  const [primarySymbol, setPrimarySymbol] = useState('TCS');
  const [compareSymbol, setCompareSymbol] = useState('INFY');
  const [notes, setNotes] = useState<ResearchNoteRecord[]>([]);
  const [savedCompanies, setSavedCompanies] = useState<
    Array<{ id: number; symbol: string; companyName: string; sector: string | null }>
  >([]);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Note form
  const [editingId, setEditingId] = useState<number | null>(null);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [thesisType, setThesisType] = useState<'BULL' | 'BEAR' | 'NEUTRAL' | 'EDUCATION'>('NEUTRAL');
  const [isSavedReport, setIsSavedReport] = useState(false);

  const loadData = useCallback(async () => {
    setError(null);
    const mktRes = await fetch(`/api/market/stocks?sandbox=${sandboxMode}`);
    if (mktRes.ok) {
      const mkt = await mktRes.json();
      setStocks(mkt.stocks || []);
      setProviderStatus(mkt.providerStatus);
    }
    if (firebaseUser) {
      const rsRes = await authFetch('/api/research');
      if (rsRes.ok) {
        const rs = await rsRes.json();
        setNotes(rs.notes || []);
        setSavedCompanies(rs.savedCompanies || []);
      }
    }
  }, [firebaseUser, sandboxMode]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const primaryStock = stocks.find((s) => s.symbol === primarySymbol) || stocks[0] || null;
  const compareStock = stocks.find((s) => s.symbol === compareSymbol) || stocks[1] || null;

  const formatVal = (val: number | null | undefined, suffix = '') =>
    val !== null && val !== undefined ? `${val.toLocaleString('en-IN')}${suffix}` : 'Data unavailable';

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) {
      onRequireAuth();
      return;
    }
    setError(null);
    setFeedback(null);
    const url = editingId ? `/api/research/${editingId}` : '/api/research';
    const method = editingId ? 'PATCH' : 'POST';
    const res = await authFetch(url, {
      method,
      body: JSON.stringify({
        symbol: primarySymbol,
        exchange: primaryStock?.exchanges[0] || 'NSE',
        title: noteTitle.trim(),
        content: noteContent.trim(),
        thesisType,
        isSavedReport,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || 'Could not save research note.');
      return;
    }
    setEditingId(null);
    setNoteTitle('');
    setNoteContent('');
    setIsSavedReport(false);
    setFeedback(editingId ? 'Research note updated.' : 'Research note saved.');
    await loadData();
  };

  const handleDeleteNote = async (id: number) => {
    if (!window.confirm('Delete this research note?')) return;
    const res = await authFetch(`/api/research/${id}`, { method: 'DELETE' });
    if (res.ok) await loadData();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Research Centre
        </h1>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Financial statements, key ratios, side-by-side company comparison, and organized research
          theses. Missing metrics display &ldquo;Data unavailable&rdquo; rather than fabricated
          figures.
        </p>
      </div>

      <DataStatusBanner
        providerStatus={providerStatus}
        sandboxMode={sandboxMode}
        onToggleSandbox={setSandboxMode}
      />

      {experienceMode === 'beginner' && (
        <div className="rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/60 dark:bg-blue-950/20 p-4">
          <h2 className="text-xs font-semibold text-blue-900 dark:text-blue-200 mb-2">
            Beginner Guide: Understanding Core Financial Ratios
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            {BEGINNER_DEFINITIONS.map((item) => (
              <div key={item.term}>
                <span className="font-mono font-semibold text-slate-900 dark:text-white">
                  {item.term}:
                </span>{' '}
                <span className="text-slate-600 dark:text-slate-300">{item.def}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Company Comparison Selector */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <GitCompare className="w-4 h-4 text-blue-700 dark:text-blue-400" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Company Fundamentals &amp; Peer Comparison
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={primarySymbol}
              onChange={(e) => setPrimarySymbol(e.target.value)}
              aria-label="Primary company"
              className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              {stocks.map((st) => (
                <option key={st.symbol} value={st.symbol}>
                  Primary: {st.symbol}
                </option>
              ))}
            </select>
            <span className="text-xs text-slate-400">vs</span>
            <select
              value={compareSymbol}
              onChange={(e) => setCompareSymbol(e.target.value)}
              aria-label="Comparison company"
              className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              {stocks.map((st) => (
                <option key={st.symbol} value={st.symbol}>
                  Peer: {st.symbol}
                </option>
              ))}
            </select>
          </div>
        </div>

        {primaryStock && compareStock && (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-2.5 pr-4 font-semibold">Metric / Statement Line</th>
                  <th className="py-2.5 px-4 font-semibold font-mono">{primaryStock.symbol}</th>
                  <th className="py-2.5 px-4 font-semibold font-mono">{compareStock.symbol}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 font-mono tabular-nums">
                <tr>
                  <td className="py-2.5 pr-4 font-sans text-slate-600 dark:text-slate-300">
                    Sector &amp; Cap
                  </td>
                  <td className="py-2.5 px-4 font-sans">
                    {primaryStock.sector} ({primaryStock.marketCapCategory})
                  </td>
                  <td className="py-2.5 px-4 font-sans">
                    {compareStock.sector} ({compareStock.marketCapCategory})
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 font-sans text-slate-600 dark:text-slate-300">
                    P/E Ratio
                  </td>
                  <td className="py-2.5 px-4">{formatVal(primaryStock.financials?.peRatio)}</td>
                  <td className="py-2.5 px-4">{formatVal(compareStock.financials?.peRatio)}</td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 font-sans text-slate-600 dark:text-slate-300">
                    P/B Ratio
                  </td>
                  <td className="py-2.5 px-4">{formatVal(primaryStock.financials?.pbRatio)}</td>
                  <td className="py-2.5 px-4">{formatVal(compareStock.financials?.pbRatio)}</td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 font-sans text-slate-600 dark:text-slate-300">
                    EPS (₹)
                  </td>
                  <td className="py-2.5 px-4">{formatVal(primaryStock.financials?.eps)}</td>
                  <td className="py-2.5 px-4">{formatVal(compareStock.financials?.eps)}</td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 font-sans text-slate-600 dark:text-slate-300">
                    ROE (%)
                  </td>
                  <td className="py-2.5 px-4">
                    {formatVal(primaryStock.financials?.roePercent, '%')}
                  </td>
                  <td className="py-2.5 px-4">
                    {formatVal(compareStock.financials?.roePercent, '%')}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 font-sans text-slate-600 dark:text-slate-300">
                    ROCE (%)
                  </td>
                  <td className="py-2.5 px-4">
                    {formatVal(primaryStock.financials?.rocePercent, '%')}
                  </td>
                  <td className="py-2.5 px-4">
                    {formatVal(compareStock.financials?.rocePercent, '%')}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 font-sans text-slate-600 dark:text-slate-300">
                    Debt-to-Equity
                  </td>
                  <td className="py-2.5 px-4">{formatVal(primaryStock.financials?.debtToEquity)}</td>
                  <td className="py-2.5 px-4">{formatVal(compareStock.financials?.debtToEquity)}</td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 font-sans text-slate-600 dark:text-slate-300">
                    Dividend Yield
                  </td>
                  <td className="py-2.5 px-4">
                    {formatVal(primaryStock.financials?.dividendYieldPercent, '%')}
                  </td>
                  <td className="py-2.5 px-4">
                    {formatVal(compareStock.financials?.dividendYieldPercent, '%')}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 font-sans text-slate-600 dark:text-slate-300">
                    Total Assets (₹ Cr)
                  </td>
                  <td className="py-2.5 px-4">
                    {formatVal(primaryStock.financials?.balanceSheetSummary.totalAssetsCr)}
                  </td>
                  <td className="py-2.5 px-4">
                    {formatVal(compareStock.financials?.balanceSheetSummary.totalAssetsCr)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 font-sans text-slate-600 dark:text-slate-300">
                    Operating Cash Flow (₹ Cr)
                  </td>
                  <td className="py-2.5 px-4">
                    {formatVal(primaryStock.financials?.cashFlowSummary.operatingCashFlowCr)}
                  </td>
                  <td className="py-2.5 px-4">
                    {formatVal(compareStock.financials?.cashFlowSummary.operatingCashFlowCr)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 font-sans text-slate-600 dark:text-slate-300">
                    Free Cash Flow (₹ Cr)
                  </td>
                  <td className="py-2.5 px-4">
                    {formatVal(primaryStock.financials?.cashFlowSummary.freeCashFlowCr)}
                  </td>
                  <td className="py-2.5 px-4">
                    {formatVal(compareStock.financials?.cashFlowSummary.freeCashFlowCr)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        )}

        {/* Revenue & Profit History for Primary */}
        {primaryStock?.financials && (
          <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-3">
              {primaryStock.symbol} Income Statement Trajectory (₹ Crore ·{' '}
              {primaryStock.financials.asOf})
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono tabular-nums text-xs">
              {(() => {
                const maxRev = Math.max(
                  1,
                  ...primaryStock.financials.revenueHistoryCr.map((r) => r.revenue || 0),
                );
                return primaryStock.financials.revenueHistoryCr.map((fy) => {
                  const revPct = fy.revenue ? Math.min(100, (fy.revenue / maxRev) * 100) : 0;
                  const profitPct = fy.netProfit ? Math.min(100, (fy.netProfit / maxRev) * 100) : 0;
                  const marginPct =
                    fy.revenue && fy.netProfit !== null
                      ? ((fy.netProfit / fy.revenue) * 100).toFixed(1)
                      : null;
                  return (
                    <div
                      key={fy.fiscalYear}
                      className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <p className="font-semibold text-slate-700 dark:text-slate-200">
                          {fy.fiscalYear}
                        </p>
                        {marginPct && (
                          <span className="text-[11px] text-emerald-700 dark:text-emerald-400">
                            {marginPct}% NPM
                          </span>
                        )}
                      </div>
                      <div className="space-y-1.5">
                        <div>
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-sans text-slate-500">Revenue</span>
                            <span>{formatVal(fy.revenue, ' Cr')}</span>
                          </div>
                          <div className="mt-1 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                            <div
                              className="h-full bg-blue-600 dark:bg-blue-500"
                              style={{ width: `${revPct}%` }}
                            />
                          </div>
                        </div>
                        <div>
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-sans text-slate-500">Net Profit</span>
                            <span className="text-emerald-700 dark:text-emerald-400">
                              {formatVal(fy.netProfit, ' Cr')}
                            </span>
                          </div>
                          <div className="mt-1 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                            <div
                              className="h-full bg-emerald-600 dark:bg-emerald-500"
                              style={{ width: `${profitPct}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                });
              })()}
            </div>
          </div>
        )}
      </div>

      {/* Research Notes & Saved Reports */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
            {editingId ? 'Edit Research Note' : `Write Research Note (${primarySymbol})`}
          </h2>

          {error && <p className="mb-3 text-xs text-red-600">{error}</p>}
          {feedback && <p className="mb-3 text-xs text-emerald-600">{feedback}</p>}

          <form onSubmit={handleSaveNote} className="space-y-3">
            <input
              type="text"
              required
              value={noteTitle}
              onChange={(e) => setNoteTitle(e.target.value)}
              placeholder="Note title or thesis headline..."
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
            />
            <div className="flex items-center justify-between gap-2">
              <select
                value={thesisType}
                onChange={(e) =>
                  setThesisType(e.target.value as 'BULL' | 'BEAR' | 'NEUTRAL' | 'EDUCATION')
                }
                className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              >
                <option value="BULL">Bull Case Thesis</option>
                <option value="BEAR">Bear / Risk Thesis</option>
                <option value="NEUTRAL">Neutral Observation</option>
                <option value="EDUCATION">Educational Concept</option>
              </select>

              <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={isSavedReport}
                  onChange={(e) => setIsSavedReport(e.target.checked)}
                />
                <span>Mark as Saved Report</span>
              </label>
            </div>
            <textarea
              rows={5}
              required
              value={noteContent}
              onChange={(e) => setNoteContent(e.target.value)}
              placeholder="Record moat analysis, capital allocation quality, and key valuation triggers..."
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>
                {!firebaseUser
                  ? 'Sign in to Save Note'
                  : editingId
                    ? 'Update Note'
                    : 'Save Research Note'}
              </span>
            </button>
          </form>

          {savedCompanies.length > 0 && (
            <div className="mt-6 pt-4 border-t border-slate-200 dark:border-slate-800">
              <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                Saved Companies ({savedCompanies.length})
              </h3>
              <div className="flex flex-wrap gap-2">
                {savedCompanies.map((sc) => (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => setPrimarySymbol(sc.symbol)}
                    className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 font-mono text-xs hover:border-blue-500"
                  >
                    {sc.symbol}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Your Saved Research Notes &amp; Reports ({notes.length})
            </h2>
          </div>

          {!firebaseUser ? (
            <div className="p-8 text-center text-xs text-slate-500">
              Sign in to access your persistent research notebook.
            </div>
          ) : notes.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No research notes created yet. Draft your first thesis on the left.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {notes.map((n) => (
                <div key={n.id} className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 text-[11px] text-slate-500">
                        <span className="font-mono font-bold text-slate-900 dark:text-white">
                          {n.symbol}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{n.thesisType}</span>
                        {n.isSavedReport && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-blue-700 dark:text-blue-400 font-medium">
                              Saved Report
                            </span>
                          </>
                        )}
                      </div>
                      <h3 className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                        {n.title}
                      </h3>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(n.id);
                          setPrimarySymbol(n.symbol);
                          setNoteTitle(n.title);
                          setNoteContent(n.content);
                          setThesisType(n.thesisType);
                          setIsSavedReport(n.isSavedReport);
                        }}
                        aria-label="Edit note"
                        className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteNote(n.id)}
                        aria-label="Delete note"
                        className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-red-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="mt-2 text-xs text-slate-600 dark:text-slate-300 whitespace-pre-line leading-relaxed">
                    {n.content}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
