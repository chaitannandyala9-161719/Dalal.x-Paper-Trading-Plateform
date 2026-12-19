import React, { useState } from 'react';
import { Send, AlertCircle, Shield } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { authFetch } from '../lib/firebase.ts';

interface AssistantViewProps {
  onRequireAuth: () => void;
}

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
}

const STARTER_PROMPTS = [
  'Explain the difference between ROE and ROCE for Indian manufacturing vs IT companies.',
  'How does FIFO accounting calculate realized profit and loss in a manual stock ledger?',
  'What risks should I look for when analyzing a company with a high Debt-to-Equity ratio?',
  'Summarize key discipline questions I should ask after a losing trade in my journal.',
];

export const AssistantView: React.FC<AssistantViewProps> = ({ onRequireAuth }) => {
  const { firebaseUser, experienceMode } = useAuth();
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      text: `Hello. I am the DALALX Educational Market Assistant, made by vedha.ai (${experienceMode === 'beginner' ? 'Beginner' : 'Professional'} mode). Ask me to explain stock-market terminology, financial ratios, portfolio math, or review your research notes. I separate established facts from opinions, do not fabricate live prices, and do not provide personalized buy/sell recommendations.`,
    },
  ]);
  const [input, setInput] = useState('');
  const [includeWorkspaceContext, setIncludeWorkspaceContext] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!firebaseUser) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-8 text-center">
        <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
          AI Market Research Assistant
        </h1>
        <p className="mt-1 text-xs font-medium text-blue-700 dark:text-blue-400">
          Made by vedha.ai
        </p>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
          Sign in to ask follow-up questions on financial statements, ratios, trading journal
          patterns, and market terminology.
        </p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="mt-5 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
        >
          Sign In to Open AI Assistant
        </button>
      </div>
    );
  }

  const buildWorkspaceContext = async (): Promise<string | undefined> => {
    if (!includeWorkspaceContext) return undefined;
    try {
      const [jnRes, rsRes] = await Promise.all([
        authFetch('/api/journal'),
        authFetch('/api/research'),
      ]);
      const parts: string[] = [];
      if (jnRes.ok) {
        const { entries = [] } = await jnRes.json();
        if (entries.length > 0) {
          const closed = entries.filter((e: { outcome: string }) => e.outcome !== 'OPEN');
          const wins = closed.filter((e: { outcome: string }) => e.outcome === 'WIN').length;
          parts.push(
            `User Trading Journal: ${entries.length} total entries, ${closed.length} closed (${wins} wins). Latest strategies: ${entries
              .slice(0, 3)
              .map((e: { symbol: string; strategy?: string; outcome: string }) => `${e.symbol} (${e.strategy || 'General'}, ${e.outcome})`)
              .join('; ')}.`,
          );
        }
      }
      if (rsRes.ok) {
        const { notes = [] } = await rsRes.json();
        if (notes.length > 0) {
          parts.push(
            `User Research Notes: ${notes
              .slice(0, 4)
              .map((n: { symbol: string; title: string; thesisType: string }) => `${n.symbol} [${n.thesisType}]: ${n.title}`)
              .join('; ')}.`,
          );
        }
      }
      return parts.join('\n');
    } catch {
      return undefined;
    }
  };

  const handleSend = async (promptText?: string) => {
    const query = (promptText ?? input).trim();
    if (!query || sending) return;

    setError(null);
    const nextHistory = [...messages, { role: 'user' as const, text: query }];
    setMessages(nextHistory);
    if (!promptText) setInput('');
    setSending(true);

    try {
      const contextSummary = await buildWorkspaceContext();
      const res = await authFetch('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({
          message: query,
          history: messages.slice(-8),
          experienceMode,
          contextSummary,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'AI Assistant could not respond.');
      }
      setMessages((prev) => [...prev, { role: 'assistant', text: data.reply }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            AI Market Research Assistant
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Made by <span className="font-semibold text-blue-700 dark:text-blue-400">vedha.ai</span>{' '}
            · Educational analysis, ratio breakdowns, and research organization adapted to{' '}
            <span className="font-semibold capitalize">{experienceMode}</span> mode.
          </p>
        </div>

        <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
          <input
            type="checkbox"
            checked={includeWorkspaceContext}
            onChange={(e) => setIncludeWorkspaceContext(e.target.checked)}
          />
          <span>Attach my journal &amp; notes context</span>
        </label>
      </div>

      {/* Guardrail Disclosure */}
      <div className="flex items-start gap-2.5 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs text-slate-600 dark:text-slate-300">
        <Shield className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0 mt-0.5" />
        <span>
          This assistant provides educational explanations and research synthesis only. It separates
          verified facts from estimates, cites source context when provided, and never issues
          investment advice or guaranteed return claims.
        </span>
      </div>

      {/* Starter Prompts */}
      <div className="flex flex-wrap gap-2">
        {STARTER_PROMPTS.map((p) => (
          <button
            key={p}
            type="button"
            disabled={sending}
            onClick={() => handleSend(p)}
            className="text-left px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] hover:border-blue-500 text-xs text-slate-700 dark:text-slate-300 transition-colors"
          >
            {p}
          </button>
        ))}
      </div>

      {error && (
        <div className="flex items-start gap-2 p-3 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Conversation Container */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] flex flex-col h-[480px]">
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.map((msg, idx) => (
            <div
              key={idx}
              className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                  msg.role === 'user'
                    ? 'bg-blue-700 text-white'
                    : 'bg-slate-100 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100'
                }`}
              >
                {msg.text}
              </div>
            </div>
          ))}
          {sending && (
            <div className="flex justify-start">
              <div className="rounded-xl px-4 py-3 text-xs bg-slate-100 dark:bg-slate-800/80 text-slate-500">
                Analyzing research query...
              </div>
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="p-3 border-t border-slate-200 dark:border-slate-800 flex gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about Indian equities, financial ratios, or your research notes..."
            className="flex-1 px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
            <span>Send</span>
          </button>
        </form>
        <div className="px-4 pb-2.5 text-[11px] text-slate-400 dark:text-slate-500 text-right">
          AI Assistant made by <span className="font-medium text-slate-600 dark:text-slate-300">vedha.ai</span>
        </div>
      </div>
    </div>
  );
};
