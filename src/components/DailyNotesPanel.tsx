import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Eraser, NotebookPen } from 'lucide-react';
import { DailyNoteEntry } from '../types/tracker';
import { formatReadableDate, formatTimeAgoOrClock, shiftDateKey } from '../utils/date';
import { ConfirmDialog } from './ConfirmDialog';

interface DailyNotesPanelProps {
  todayKey: string;
  notesByDate: Record<string, DailyNoteEntry>;
  privacyBlur?: boolean;
  onUpdateNote: (dateKey: string, content: string) => void;
  onClearNote: (dateKey: string) => void;
}

export function DailyNotesPanel({
  todayKey,
  notesByDate,
  privacyBlur = false,
  onUpdateNote,
  onClearNote,
}: DailyNotesPanelProps) {
  const [selectedDateKey, setSelectedDateKey] = useState(todayKey);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [, setTick] = useState(0);

  // Sync back to todayKey if midnight rollover occurs while viewing yesterday/today
  useEffect(() => {
    setSelectedDateKey(todayKey);
  }, [todayKey]);

  const note = notesByDate[selectedDateKey];
  const content = note?.content ?? '';

  // Refresh relative "Saved Xs ago" text gently
  useEffect(() => {
    if (!note?.updatedAt) return;
    const id = window.setInterval(() => setTick((t) => t + 1), 15000);
    return () => window.clearInterval(id);
  }, [note?.updatedAt]);

  const savedLabel = note?.updatedAt ? formatTimeAgoOrClock(note.updatedAt) : 'Empty note';
  const charCount = content.length;

  return (
    <section className="pt-1">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <NotebookPen className="h-4 w-4 text-[#0E4E7B] dark:text-sky-400" aria-hidden="true" />
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
            Daily Scratchpad
          </h2>
        </div>

        {/* Date switcher */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setSelectedDateKey((d) => shiftDateKey(d, -1))}
            aria-label="Previous day's note"
            className="rounded-md p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setSelectedDateKey(todayKey)}
            className="rounded-md px-2 py-0.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            {formatReadableDate(selectedDateKey, todayKey)}
          </button>
          <button
            type="button"
            onClick={() => setSelectedDateKey((d) => shiftDateKey(d, 1))}
            disabled={selectedDateKey >= todayKey}
            aria-label="Next day's note"
            className="rounded-md p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30 disabled:pointer-events-none dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <textarea
        aria-label={`Daily notes for ${selectedDateKey}`}
        rows={7}
        value={content}
        onChange={(e) => onUpdateNote(selectedDateKey, e.target.value)}
        placeholder="Jot down thoughts, blockers, reminders, or quick notes..."
        className={`mt-3.5 w-full resize-y rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm leading-relaxed text-slate-800 placeholder:text-slate-400 focus:border-[#0E4E7B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0E4E7B]/15 dark:border-slate-800 dark:bg-slate-950/70 dark:text-slate-200 dark:placeholder:text-slate-500 dark:focus:border-sky-400 dark:focus:bg-slate-950 transition-[filter] duration-150 ${
          privacyBlur ? 'blur-[5px] select-none' : ''
        }`}
      />

      <div className="mt-2.5 flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
        <span className="truncate">{savedLabel}</span>
        <div className="flex items-center gap-3 shrink-0">
          <span className="font-mono tabular-nums">{charCount} chars</span>
          {content.trim().length > 0 && (
            <button
              type="button"
              onClick={() => setConfirmClearOpen(true)}
              className="inline-flex items-center gap-1 font-medium text-slate-500 transition-colors hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400"
            >
              <Eraser className="h-3 w-3" aria-hidden="true" />
              <span>Clear</span>
            </button>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={confirmClearOpen}
        title="Clear this daily note?"
        description={`This will erase your scratchpad note for ${formatReadableDate(
          selectedDateKey,
          todayKey
        )}.`}
        confirmLabel="Clear Note"
        onConfirm={() => {
          onClearNote(selectedDateKey);
          setConfirmClearOpen(false);
        }}
        onCancel={() => setConfirmClearOpen(false)}
      />
    </section>
  );
}
