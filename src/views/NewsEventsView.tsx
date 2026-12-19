import React, { useCallback, useEffect, useState } from 'react';
import { Bookmark, Calendar, ExternalLink } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import type { MarketEventItem, MarketNewsItem, NewsBookmarkRecord } from '../types/domain.ts';

interface NewsEventsViewProps {
  onSelectStock: (symbol: string) => void;
  onRequireAuth: () => void;
}

const CATEGORIES = ['ALL', 'Market', 'Corporate', 'Economic', 'Sector'] as const;

export const NewsEventsView: React.FC<NewsEventsViewProps> = ({
  onSelectStock,
  onRequireAuth,
}) => {
  const { firebaseUser } = useAuth();
  const [category, setCategory] = useState<string>('ALL');
  const [news, setNews] = useState<MarketNewsItem[]>([]);
  const [events, setEvents] = useState<MarketEventItem[]>([]);
  const [bookmarks, setBookmarks] = useState<NewsBookmarkRecord[]>([]);
  const [showSavedOnly, setShowSavedOnly] = useState(false);

  const loadData = useCallback(async () => {
    const res = await fetch(`/api/market/news?category=${category}`);
    if (res.ok) {
      const data = await res.json();
      setNews(data.news || []);
      setEvents(data.events || []);
    }
    if (firebaseUser) {
      const bmRes = await authFetch('/api/news/bookmarks');
      if (bmRes.ok) {
        setBookmarks((await bmRes.json()).bookmarks || []);
      }
    }
  }, [category, firebaseUser]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const bookmarkedIds = new Set(bookmarks.map((b) => b.articleId));

  const handleToggleBookmark = async (item: MarketNewsItem) => {
    if (!firebaseUser) {
      onRequireAuth();
      return;
    }
    const res = await authFetch('/api/news/bookmarks/toggle', {
      method: 'POST',
      body: JSON.stringify({
        articleId: item.id,
        title: item.title,
        source: item.source,
        publishedAt: item.publishedAt,
        url: item.url,
        category: item.category,
        summary: item.summary,
      }),
    });
    if (res.ok) await loadData();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Market News &amp; Events Calendar
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Official regulatory circulars, exchange summaries, and macro releases with direct links
            to original publishers.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowSavedOnly((s) => !s)}
          className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border transition-colors ${
            showSavedOnly
              ? 'bg-blue-700 text-white border-blue-700'
              : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900'
          }`}
        >
          <Bookmark className="w-3.5 h-3.5" />
          <span>Saved Articles ({bookmarks.length})</span>
        </button>
      </div>

      {/* Category Filter */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => {
              setShowSavedOnly(false);
              setCategory(cat);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              category === cat && !showSavedOnly
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-4">
          {showSavedOnly ? (
            bookmarks.length === 0 ? (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-8 text-center text-xs text-slate-500">
                No bookmarked articles yet. Click the bookmark icon on any update to save it.
              </div>
            ) : (
              bookmarks.map((bm) => (
                <article
                  key={bm.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5"
                >
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>
                      {bm.source} · {bm.publishedAt}
                    </span>
                    <a
                      href={bm.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 hover:underline"
                    >
                      <span>Original Source</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                  <h2 className="mt-1.5 text-base font-semibold text-slate-900 dark:text-white">
                    {bm.title}
                  </h2>
                  {bm.summary && (
                    <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">
                      {bm.summary}
                    </p>
                  )}
                </article>
              ))
            )
          ) : (
            news.map((item) => {
              const saved = bookmarkedIds.has(item.id);
              return (
                <article
                  key={item.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    <div>
                      <span>{item.category}</span>
                      <span className="mx-1.5" aria-hidden="true">
                        ·
                      </span>
                      <span>{item.source}</span>
                      <span className="mx-1.5" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono">{item.publishedAt}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleBookmark(item)}
                      aria-label={saved ? 'Remove bookmark' : 'Save article'}
                      className={`p-1.5 rounded-lg border transition-colors ${
                        saved
                          ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-300 text-blue-700 dark:text-blue-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900'
                      }`}
                    >
                      <Bookmark className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <h2 className="mt-2 text-base font-semibold text-slate-900 dark:text-white">
                    {item.title}
                  </h2>
                  <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {item.summary}
                  </p>

                  <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      {item.relatedSymbols.map((sym) => (
                        <button
                          key={sym}
                          type="button"
                          onClick={() => onSelectStock(sym)}
                          className="font-mono text-[11px] font-semibold text-blue-700 dark:text-blue-400 hover:underline"
                        >
                          {sym}
                        </button>
                      ))}
                    </div>

                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline"
                    >
                      <span>Read at Publisher</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </article>
              );
            })
          )}
        </div>

        {/* Corporate & Economic Calendar */}
        <div className="lg:col-span-5">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
              <Calendar className="w-4 h-4 text-blue-700 dark:text-blue-400" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Economic &amp; Corporate Calendar
              </h2>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {events.map((evt) => (
                <div key={evt.id} className="p-4">
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>
                      {evt.category} · Impact: {evt.impact}
                    </span>
                    <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                      {evt.eventDate}
                    </span>
                  </div>
                  <h3 className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                    {evt.title}
                  </h3>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                    {evt.description}
                  </p>
                  <p className="mt-1.5 text-[11px] text-slate-400">Source: {evt.source}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
