import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Copy, Quote, RefreshCw } from 'lucide-react';
import { CustomQuote } from '../types/tracker';
import {
  CURATED_QUOTES,
  getDailyDefaultQuote,
  pickNextRandomQuote,
} from '../utils/quotes';

interface QuoteGeneratorCardProps {
  dateKey: string;
  activeQuoteId?: string;
  customQuotes: CustomQuote[];
  onSelectQuote: (quoteId: string) => void;
}

export function QuoteGeneratorCard({
  dateKey,
  activeQuoteId,
  customQuotes,
  onSelectQuote,
}: QuoteGeneratorCardProps) {
  const [copied, setCopied] = useState(false);

  const allQuotes = useMemo(() => [...customQuotes, ...CURATED_QUOTES], [customQuotes]);

  const currentQuote = useMemo(() => {
    const foundActive = activeQuoteId
      ? allQuotes.find((q) => q.id === activeQuoteId)
      : undefined;
    if (foundActive) return foundActive;
    return getDailyDefaultQuote(dateKey, allQuotes);
  }, [activeQuoteId, allQuotes, dateKey]);

  const handleGenerate = () => {
    const next = pickNextRandomQuote(allQuotes, currentQuote.id);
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

  return (
    <section
      aria-label="Daily Quote"
      className="relative overflow-hidden rounded-2xl border border-[#135D90]/40 bg-gradient-to-r from-[#06080D] via-[#0E4E7B] to-[#135D90] px-5 py-4 text-white shadow-sm sm:px-6 sm:py-5"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
        <div className="flex min-w-0 flex-1 items-start gap-3.5">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/12 text-amber-300">
            <Quote className="h-4.5 w-4.5" aria-hidden="true" />
          </div>

          <div className="min-w-0 flex-1">
            <AnimatePresence mode="wait">
              <motion.div
                key={currentQuote.id}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              >
                <p className="font-display text-sm font-medium leading-relaxed text-white sm:text-base">
                  &ldquo;{currentQuote.text}&rdquo;
                </p>
                <p className="mt-1 text-xs font-medium text-sky-200/85">
                  — {currentQuote.author}
                </p>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2 sm:self-center">
          <button
            type="button"
            onClick={handleCopy}
            aria-label="Copy quote"
            title="Copy quote"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/20 bg-white/10 text-white transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
          >
            {copied ? (
              <Check className="h-4 w-4 text-emerald-300" />
            ) : (
              <Copy className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={handleGenerate}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-amber-400 px-4 text-xs font-bold text-[#06080D] transition-colors hover:bg-amber-300 active:scale-[0.98] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Generate Quote</span>
          </button>
        </div>
      </div>
    </section>
  );
}
