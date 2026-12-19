import React, { useCallback, useEffect, useState } from 'react';
import { Bell, Check, Pause, Play, Plus, Trash2, AlertTriangle } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import { playSound } from '../lib/soundEngine.ts';
import type { NotificationRecord, PriceAlertRecord } from '../types/domain.ts';

interface AlertsViewProps {
  onRequireAuth: () => void;
}

export const AlertsView: React.FC<AlertsViewProps> = ({ onRequireAuth }) => {
  const { firebaseUser } = useAuth();
  const [alerts, setAlerts] = useState<PriceAlertRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [monitoringActive, setMonitoringActive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [symbol, setSymbol] = useState('RELIANCE');
  const [exchange, setExchange] = useState<'NSE' | 'BSE'>('NSE');
  const [alertType, setAlertType] = useState('PRICE_ABOVE');
  const [targetValue, setTargetValue] = useState('1350');
  const [note, setNote] = useState('');

  const loadAlerts = useCallback(async () => {
    if (!firebaseUser) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch('/api/alerts');
      if (!res.ok) throw new Error('Failed to load alerts.');
      const data = await res.json();
      setAlerts(data.alerts || []);
      setNotifications(data.notifications || []);
      setMonitoringActive(Boolean(data.monitoringServiceActive));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load alerts.');
    } finally {
      setLoading(false);
    }
  }, [firebaseUser]);

  useEffect(() => {
    loadAlerts();
  }, [loadAlerts]);

  if (!firebaseUser) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-8 text-center">
        <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
          Alerts &amp; Notifications
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
          Sign in to configure stock price rules, percentage movement alerts, and in-app
          notifications.
        </p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="mt-5 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
        >
          Sign In to Manage Alerts
        </button>
      </div>
    );
  }

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    const res = await authFetch('/api/alerts', {
      method: 'POST',
      body: JSON.stringify({
        symbol: symbol.trim().toUpperCase(),
        exchange,
        alertType,
        targetValue: Number(targetValue),
        note: note.trim() || undefined,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      playSound('orderRejected');
      setError(data.error || 'Could not create alert.');
      return;
    }
    playSound('alertBell');
    setNote('');
    setFeedback(`Alert rule saved for ${symbol.toUpperCase()}.`);
    await loadAlerts();
  };

  const handleTogglePause = async (alert: PriceAlertRecord) => {
    const res = await authFetch(`/api/alerts/${alert.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !alert.isActive }),
    });
    if (res.ok) await loadAlerts();
  };

  const handleDelete = async (alert: PriceAlertRecord) => {
    if (!window.confirm(`Delete alert for ${alert.symbol}?`)) return;
    const res = await authFetch(`/api/alerts/${alert.id}`, { method: 'DELETE' });
    if (res.ok) await loadAlerts();
  };

  const handleMarkAllRead = async () => {
    await authFetch('/api/notifications/read-all', { method: 'POST' });
    await loadAlerts();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Alerts &amp; Notifications
        </h1>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Manage in-app price thresholds, movement triggers, and event reminders.
        </p>
      </div>

      {/* Honest Monitoring Service Status Banner */}
      <div
        className={`flex items-start gap-3 p-4 rounded-xl border text-xs ${
          monitoringActive
            ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/25 text-emerald-900 dark:text-emerald-200'
            : 'border-amber-200 dark:border-amber-900/70 bg-amber-50/70 dark:bg-amber-950/25 text-amber-950 dark:text-amber-200'
        }`}
      >
        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
        <div>
          <p className="font-semibold">
            {monitoringActive
              ? 'Alert Evaluation Worker Active'
              : 'Live Alert Evaluation Paused — Market Feed Not Connected'}
          </p>
          <p className="mt-0.5 opacity-90">
            {monitoringActive
              ? 'Rules are actively checked against your connected market data provider.'
              : 'Your alert rules are safely persisted in PostgreSQL, but live price evaluation will remain paused until an authorized NSE/BSE market data provider is configured.'}
          </p>
        </div>
      </div>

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

      {/* Create Alert Form */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
          Create Price or Event Alert Rule
        </h2>
        <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <input
            type="text"
            required
            value={symbol}
            onChange={(e) => setSymbol(e.target.value)}
            placeholder="Symbol (e.g., TCS)"
            className="px-3 py-2 text-xs font-mono uppercase rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
          <select
            value={exchange}
            onChange={(e) => setExchange(e.target.value as 'NSE' | 'BSE')}
            className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          >
            <option value="NSE">NSE</option>
            <option value="BSE">BSE</option>
          </select>
          <select
            value={alertType}
            onChange={(e) => setAlertType(e.target.value)}
            className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          >
            <option value="PRICE_ABOVE">Price Above (₹)</option>
            <option value="PRICE_BELOW">Price Below (₹)</option>
            <option value="PCT_CHANGE_UP">% Gain Above</option>
            <option value="PCT_CHANGE_DOWN">% Drop Below</option>
            <option value="EVENT_REMINDER">Corporate Event Reminder</option>
          </select>
          <input
            type="number"
            step="0.01"
            min="0.01"
            required
            value={targetValue}
            onChange={(e) => setTargetValue(e.target.value)}
            placeholder="Target Value"
            className="px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Save Alert</span>
          </button>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Optional reminder note (e.g., Re-evaluate valuation near support)"
            className="sm:col-span-2 lg:col-span-5 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
        </form>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Alert Rules */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Configured Alert Rules ({alerts.length})
            </h2>
          </div>

          {loading ? (
            <div className="p-6 text-center text-xs text-slate-500">Loading alerts...</div>
          ) : alerts.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              No alert rules saved yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {alerts.map((al) => (
                <div key={al.id} className="p-4 flex items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-mono font-bold text-slate-900 dark:text-white">
                        {al.symbol} ({al.exchange})
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">
                        {al.alertType} {Number(al.targetValue)}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500">
                      Status: {al.status === 'PROVIDER_UNCONFIGURED' ? 'Saved (Provider Not Connected)' : al.status}
                      {al.note ? ` · ${al.note}` : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleTogglePause(al)}
                      aria-label={al.isActive ? 'Pause alert' : 'Resume alert'}
                      className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      {al.isActive ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(al)}
                      aria-label="Delete alert"
                      className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-red-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* In-App Notifications */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-slate-500" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                In-App Notifications
              </h2>
            </div>
            {notifications.some((n) => !n.isRead) && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="inline-flex items-center gap-1 text-xs text-blue-700 dark:text-blue-400 hover:underline"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Mark all read</span>
              </button>
            )}
          </div>

          {notifications.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              No notifications yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80 max-h-96 overflow-y-auto">
              {notifications.map((n) => (
                <div
                  key={n.id}
                  className={`p-4 text-xs ${
                    n.isRead ? 'opacity-70' : 'bg-blue-50/40 dark:bg-blue-950/20'
                  }`}
                >
                  <p className="font-semibold text-slate-900 dark:text-white">{n.title}</p>
                  <p className="mt-1 text-slate-600 dark:text-slate-300">{n.message}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
