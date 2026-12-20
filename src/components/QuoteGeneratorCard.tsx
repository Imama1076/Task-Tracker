import { FormEvent, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bookmark,
  BookmarkCheck,
  Check,
  Copy,
  Plus,
  Quote,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { CustomQuote, QuoteCategory } from '../types/tracker';
import {
  CURATED_QUOTES,
  getDailyDefaultQuote,
  pickNextRandomQuote,
  QUOTE_CATEGORIES,
} from '../utils/quotes';

interface QuoteGeneratorCardProps {
  dateKey: string;
  activeQuoteId?: string;
  favoriteQuoteIds: string[];
  customQuotes: CustomQuote[];
  variant?: 'dashboard' | 'compact';
  onSelectQuote: (quoteId: string) => void;
  onToggleFavorite: (quoteId: string) => void;
  onAddCustomQuote: (payload: { text: string; author: string; category: QuoteCategory }) => void;
  onDeleteCustomQuote: (quoteId: string) => void;
}

const CATEGORY_LABEL: Record<QuoteCategory, string> = {
  focus: 'Focus',
  consistency: 'Consistency',
  learning: 'Learning',
  goals: 'Goals',
  resilience: 'Resilience',
};

export function QuoteGeneratorCard({
  dateKey,
  activeQuoteId,
  favoriteQuoteIds,
  customQuotes,
  variant = 'dashboard',
  onSelectQuote,
  onToggleFavorite,
  onAddCustomQuote,
  onDeleteCustomQuote,
}: QuoteGeneratorCardProps) {
  const [selectedCategory, setSelectedCategory] = useState<'all' | QuoteCategory | 'favorites'>('all');
  const [copied, setCopied] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  const [newText, setNewText] = useState('');
  const [newAuthor, setNewAuthor] = useState('');
  const [newCategory, setNewCategory] = useState<QuoteCategory>('focus');

  const allQuotes = useMemo(() => [...customQuotes, ...CURATED_QUOTES], [customQuotes]);

  const filteredPool = useMemo(() => {
    if (selectedCategory === 'all') return allQuotes;
    if (selectedCategory === 'favorites') {
      return allQuotes.filter((q) => favoriteQuoteIds.includes(q.id));
    }
    return allQuotes.filter((q) => q.category === selectedCategory);
  }, [allQuotes, selectedCategory, favoriteQuoteIds]);

  const currentQuote = useMemo(() => {
    const foundActive = activeQuoteId
      ? filteredPool.find((q) => q.id === activeQuoteId)
      : undefined;
    if (foundActive) return foundActive;
    if (filteredPool.length > 0) {
      return getDailyDefaultQuote(dateKey, filteredPool);
    }
    return getDailyDefaultQuote(dateKey, allQuotes);
  }, [activeQuoteId, filteredPool, dateKey, allQuotes]);

  const isFavorite = favoriteQuoteIds.includes(currentQuote.id);
  const isCustom = customQuotes.some((q) => q.id === currentQuote.id);

  const handleGenerate = () => {
    const pool = filteredPool.length > 0 ? filteredPool : allQuotes;
    const next = pickNextRandomQuote(pool, currentQuote.id);
    if (next) {
      onSelectQuote(next.id);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(`“${currentQuote.text}” — ${currentQuote.author}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be restricted in some sandbox contexts
    }
  };

  const handleSaveCustom = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = newText.trim();
    if (!cleaned) return;
    onAddCustomQuote({
      text: cleaned,
      author: newAuthor.trim() || 'Personal Quote',
      category: newCategory,
    });
    setNewText('');
    setNewAuthor('');
    setComposerOpen(false);
    setSelectedCategory('all');
  };

  const isCompact = variant === 'compact';

  return (
    <section
      aria-label="Daily Quote Generator"
      className={`rounded-2xl border border-slate-200/90 bg-white dark:border-slate-800 dark:bg-slate-900 ${
        isCompact ? 'p-4' : 'p-5'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#0E4E7B]/10 text-[#0E4E7B] dark:bg-sky-500/15 dark:text-sky-300">
            <Quote className="h-3.5 w-3.5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 leading-tight">
              Daily Quote
            </h2>
            {!isCompact && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {CATEGORY_LABEL[currentQuote.category]} · {allQuotes.length} quotes
                {favoriteQuoteIds.length > 0 ? ` · ${favoriteQuoteIds.length} saved` : ''}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onToggleFavorite(currentQuote.id)}
            aria-label={isFavorite ? 'Remove quote from saved' : 'Save quote'}
            title={isFavorite ? 'Saved' : 'Save quote'}
            className={`inline-flex items-center justify-center rounded-lg border p-1.5 transition-colors ${
              isFavorite
                ? 'border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800'
            }`}
          >
            {isFavorite ? (
              <BookmarkCheck className="h-3.5 w-3.5" />
            ) : (
              <Bookmark className="h-3.5 w-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={handleCopy}
            aria-label="Copy quote"
            title="Copy quote"
            className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
          </button>

          {!isCompact && (
            <button
              type="button"
              onClick={() => setComposerOpen((o) => !o)}
              aria-label="Add your own quote"
              title="Add your own quote"
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                composerOpen
                  ? 'border-[#0E4E7B] bg-[#0E4E7B] text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Add Own</span>
            </button>
          )}

          {isCustom && (
            <button
              type="button"
              onClick={() => onDeleteCustomQuote(currentQuote.id)}
              aria-label="Delete custom quote"
              title="Delete custom quote"
              className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-red-950/40"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={handleGenerate}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0E4E7B] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#135D90] active:scale-[0.98] whitespace-nowrap shrink-0"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>New Quote</span>
          </button>
        </div>
      </div>

      {/* Category Filter Bar */}
      <div className={`flex flex-wrap items-center gap-1 ${isCompact ? 'mt-2.5' : 'mt-3.5'}`}>
        {QUOTE_CATEGORIES.map((cat) => {
          const active = selectedCategory === cat.id;
          const isEmptyFav = cat.id === 'favorites' && favoriteQuoteIds.length === 0;
          return (
            <button
              key={cat.id}
              type="button"
              disabled={isEmptyFav}
              onClick={() => {
                setSelectedCategory(cat.id);
                const nextPool =
                  cat.id === 'all'
                    ? allQuotes
                    : cat.id === 'favorites'
                    ? allQuotes.filter((q) => favoriteQuoteIds.includes(q.id))
                    : allQuotes.filter((q) => q.category === cat.id);
                if (nextPool.length > 0 && !nextPool.some((q) => q.id === currentQuote.id)) {
                  onSelectQuote(nextPool[0].id);
                }
              }}
              className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 ${
                active
                  ? 'bg-[#0E4E7B]/12 text-[#0E4E7B] font-semibold dark:bg-sky-500/20 dark:text-sky-300'
                  : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200'
              }`}
            >
              {cat.label}
              {cat.id === 'favorites' && favoriteQuoteIds.length > 0
                ? ` (${favoriteQuoteIds.length})`
                : ''}
            </button>
          );
        })}
      </div>

      {/* Quote Body */}
      <div className={isCompact ? 'mt-2.5' : 'mt-4'}>
        <AnimatePresence mode="wait">
          <motion.div
            key={currentQuote.id}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className={`rounded-xl bg-slate-50/90 dark:bg-slate-950/60 ${
              isCompact ? 'px-3.5 py-2.5' : 'px-4 py-4'
            }`}
          >
            <p
              className={`font-display leading-relaxed text-slate-900 dark:text-slate-50 ${
                isCompact ? 'text-sm font-medium' : 'text-base font-medium sm:text-[17px]'
              }`}
            >
              &ldquo;{currentQuote.text}&rdquo;
            </p>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              {currentQuote.author}
              <span className="mx-1.5" aria-hidden="true">
                ·
              </span>
              {CATEGORY_LABEL[currentQuote.category]}
              {isCustom && (
                <>
                  <span className="mx-1.5" aria-hidden="true">
                    ·
                  </span>
                  <span>Your quote</span>
                </>
              )}
            </p>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Add Personal Quote Form */}
      <AnimatePresence initial={false}>
        {composerOpen && (
          <motion.form
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16 }}
            onSubmit={handleSaveCustom}
            className="mt-3 space-y-2.5 border-t border-slate-100 pt-3 dark:border-slate-800"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Add your own motivational quote
              </span>
              <button
                type="button"
                onClick={() => setComposerOpen(false)}
                aria-label="Close quote form"
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <textarea
              rows={2}
              value={newText}
              onChange={(e) => setNewText(e.target.value)}
              placeholder="Write a quote or personal reminder..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0E4E7B] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={newAuthor}
                onChange={(e) => setNewAuthor(e.target.value)}
                placeholder="Author (optional)"
                className="min-w-[140px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0E4E7B] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              <select
                aria-label="Quote category"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as QuoteCategory)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="focus">Focus</option>
                <option value="consistency">Consistency</option>
                <option value="learning">Learning</option>
                <option value="goals">Goals</option>
                <option value="resilience">Resilience</option>
              </select>
              <button
                type="submit"
                disabled={!newText.trim()}
                className="rounded-lg bg-[#0E4E7B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#135D90] disabled:opacity-45 whitespace-nowrap shrink-0"
              >
                Save Quote
              </button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>
    </section>
  );
}
