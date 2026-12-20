import { BookOpen, CheckCircle2, Sparkles } from 'lucide-react';
import { DailyReflectionEntry, UnifiedTaskView, WeeklyGoal } from '../types/tracker';
import { formatReadableDate } from '../utils/date';
import { formatShortHoursMinutes } from '../utils/storage';

interface DailyReflectionCardProps {
  dateKey: string;
  todayKey: string;
  reflection?: DailyReflectionEntry;
  tasks: UnifiedTaskView[];
  goals: WeeklyGoal[];
  privacyBlur?: boolean;
  onUpdateReflection: (
    dateKey: string,
    updates: { learned?: string; didToday?: string }
  ) => void;
}

export function DailyReflectionCard({
  dateKey,
  todayKey,
  reflection,
  tasks,
  goals,
  privacyBlur = false,
  onUpdateReflection,
}: DailyReflectionCardProps) {
  const learnedValue = reflection?.learned ?? '';
  const didValue = reflection?.didToday ?? '';
  const dayLabel = formatReadableDate(dateKey, todayKey);

  const handleAutoFillSummary = () => {
    const doneTasks = tasks.filter(
      (t) => t.status === 'completed' || t.status === 'alternative'
    );
    const goalLogs: { goalTitle: string; workDone: string; mins?: number }[] = [];
    for (const g of goals) {
      for (const l of g.dailyLogs ?? []) {
        if (l.dateKey === dateKey) {
          goalLogs.push({
            goalTitle: g.title,
            workDone: l.workDone,
            mins: l.minutesSpent,
          });
        }
      }
    }

    const lines: string[] = [];
    for (const t of doneTasks) {
      const timePart =
        (t.timeSpentSeconds ?? 0) > 0 ? ` (${formatShortHoursMinutes(t.timeSpentSeconds)})` : '';
      const altPart =
        t.status === 'alternative' && t.alternativeText ? ` — did instead: ${t.alternativeText}` : '';
      lines.push(`• ${t.title}${timePart}${altPart}`);
    }
    for (const gl of goalLogs) {
      const timePart = gl.mins && gl.mins > 0 ? ` (${gl.mins}m)` : '';
      lines.push(`• Goal [${gl.goalTitle}]: ${gl.workDone}${timePart}`);
    }

    if (lines.length === 0) return;

    const generated = lines.join('\n');
    const merged = didValue.trim() ? `${didValue.trim()}\n${generated}` : generated;
    onUpdateReflection(dateKey, { didToday: merged });
  };

  const hasAutoFillData =
    tasks.some((t) => t.status === 'completed' || t.status === 'alternative') ||
    goals.some((g) => g.dailyLogs?.some((l) => l.dateKey === dateKey));

  const updatedLabel = reflection?.updatedAt
    ? new Date(reflection.updatedAt).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  return (
    <section
      aria-label="Daily Learning and Reflection"
      className="rounded-2xl border border-slate-200/90 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#0E4E7B]/10 text-[#0E4E7B] dark:bg-sky-500/15 dark:text-sky-300">
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
              Daily Learning &amp; What I Did ({dayLabel})
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Aaj kya seekha aur aaj kya kiya — saved automatically in your browser.
              {updatedLabel ? ` · Saved ${updatedLabel}` : ''}
            </p>
          </div>
        </div>

        {hasAutoFillData && (
          <button
            type="button"
            onClick={handleAutoFillSummary}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-[#0E4E7B] transition-colors hover:border-[#0E4E7B] hover:bg-sky-50 dark:border-slate-700 dark:bg-slate-800 dark:text-sky-300 dark:hover:bg-sky-950/50 whitespace-nowrap shrink-0"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Auto-fill from Today</span>
          </button>
        )}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
        <div>
          <label
            htmlFor={`reflection-learned-${dateKey}`}
            className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200"
          >
            <BookOpen className="h-3.5 w-3.5 text-[#0E4E7B] dark:text-sky-400" aria-hidden="true" />
            <span>What I Learned Today (Aaj kya seekha)</span>
          </label>
          <textarea
            id={`reflection-learned-${dateKey}`}
            rows={4}
            value={learnedValue}
            onChange={(e) => onUpdateReflection(dateKey, { learned: e.target.value })}
            placeholder="Write new concepts, insights, mistakes you fixed, or lessons learned today..."
            className={`mt-1.5 w-full resize-y rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-[#0E4E7B] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-100 ${
              privacyBlur ? 'blur-[4px] focus:blur-none' : ''
            }`}
          />
        </div>

        <div>
          <label
            htmlFor={`reflection-did-${dateKey}`}
            className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200"
          >
            <CheckCircle2
              className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400"
              aria-hidden="true"
            />
            <span>What I Did Today (Aaj kya kiya)</span>
          </label>
          <textarea
            id={`reflection-did-${dateKey}`}
            rows={4}
            value={didValue}
            onChange={(e) => onUpdateReflection(dateKey, { didToday: e.target.value })}
            placeholder="Summarize your main work, progress, and accomplishments for the day..."
            className={`mt-1.5 w-full resize-y rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-[#0E4E7B] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-100 ${
              privacyBlur ? 'blur-[4px] focus:blur-none' : ''
            }`}
          />
        </div>
      </div>
    </section>
  );
}
