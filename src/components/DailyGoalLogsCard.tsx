import { FormEvent, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, Clock, Plus, Target, Trash2 } from 'lucide-react';
import { WeeklyGoal } from '../types/tracker';
import { formatReadableDate, getWeekStartKey, parseDateKey } from '../utils/date';

interface DailyGoalLogsCardProps {
  dateKey: string;
  todayKey: string;
  goals: WeeklyGoal[];
  privacyBlur?: boolean;
  onAddGoalDailyLog: (payload: {
    goalId: string;
    dateKey: string;
    workDone: string;
    minutesSpent?: number;
    progressDelta?: number;
  }) => void;
  onDeleteGoalDailyLog: (goalId: string, logId: string) => void;
  onOpenWeeklyGoals: () => void;
}

export function DailyGoalLogsCard({
  dateKey,
  todayKey,
  goals,
  privacyBlur = false,
  onAddGoalDailyLog,
  onDeleteGoalDailyLog,
  onOpenWeeklyGoals,
}: DailyGoalLogsCardProps) {
  const weekStartForDate = useMemo(() => getWeekStartKey(parseDateKey(dateKey)), [dateKey]);

  const weekGoals = useMemo(
    () => goals.filter((g) => g.weekStart === weekStartForDate),
    [goals, weekStartForDate]
  );

  const [selectedGoalId, setSelectedGoalId] = useState<string>('');
  const [workDone, setWorkDone] = useState('');
  const [minutesInput, setMinutesInput] = useState('');
  const [incrementProgress, setIncrementProgress] = useState(true);
  const [error, setError] = useState('');

  const effectiveGoalId =
    selectedGoalId && weekGoals.some((g) => g.id === selectedGoalId)
      ? selectedGoalId
      : weekGoals[0]?.id ?? '';

  const logsForDate = useMemo(() => {
    const items: {
      goalId: string;
      goalTitle: string;
      logId: string;
      workDone: string;
      minutesSpent?: number;
      progressDelta?: number;
      createdAt: string;
    }[] = [];

    for (const g of goals) {
      for (const l of g.dailyLogs ?? []) {
        if (l.dateKey === dateKey) {
          items.push({
            goalId: g.id,
            goalTitle: g.title,
            logId: l.id,
            workDone: l.workDone,
            minutesSpent: l.minutesSpent,
            progressDelta: l.progressDelta,
            createdAt: l.createdAt,
          });
        }
      }
    }

    return items.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  }, [goals, dateKey]);

  const totalMinutesLogged = logsForDate.reduce((sum, l) => sum + (l.minutesSpent ?? 0), 0);
  const dayLabel = formatReadableDate(dateKey, todayKey);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!effectiveGoalId) {
      setError('Select a goal first.');
      return;
    }
    const trimmed = workDone.trim();
    if (!trimmed) {
      setError('Write what you worked on for this goal.');
      return;
    }
    const mins = minutesInput.trim()
      ? Math.max(1, Math.min(1440, Math.round(Number(minutesInput) || 0)))
      : undefined;

    onAddGoalDailyLog({
      goalId: effectiveGoalId,
      dateKey,
      workDone: trimmed,
      minutesSpent: mins && mins > 0 ? mins : undefined,
      progressDelta: incrementProgress ? 1 : 0,
    });

    setWorkDone('');
    setMinutesInput('');
    setError('');
  };

  return (
    <section
      aria-label="Daily Goal Progress Log"
      className="rounded-2xl border border-slate-200/90 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#0E4E7B]/10 text-[#0E4E7B] dark:bg-sky-500/15 dark:text-sky-300">
            <Target className="h-3.5 w-3.5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
              Goal Progress Log ({dayLabel})
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Record how much you worked on each weekly goal and what you did.
              {logsForDate.length > 0 && (
                <>
                  {' '}
                  ·{' '}
                  <span className="font-mono tabular-nums">
                    {logsForDate.length} {logsForDate.length === 1 ? 'entry' : 'entries'}
                    {totalMinutesLogged > 0 ? ` · ${totalMinutesLogged}m` : ''}
                  </span>
                </>
              )}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenWeeklyGoals}
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#0E4E7B] hover:underline dark:text-sky-400 whitespace-nowrap shrink-0"
        >
          <span>Manage Goals</span>
          <ArrowRight className="h-3 w-3" aria-hidden="true" />
        </button>
      </div>

      {weekGoals.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-5 text-center dark:border-slate-800 dark:bg-slate-950/40">
          <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
            No weekly goals set for this week yet.
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Create a weekly goal so you can log daily effort and steps here.
          </p>
          <button
            type="button"
            onClick={onOpenWeeklyGoals}
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-[#0E4E7B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#135D90]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add Weekly Goal</span>
          </button>
        </div>
      ) : (
        <>
          <form
            onSubmit={handleSubmit}
            className="mt-4 space-y-2.5 border-t border-slate-100 pt-3.5 dark:border-slate-800"
          >
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
              <div className="sm:col-span-5">
                <label htmlFor="daily-goal-select" className="sr-only">
                  Select weekly goal
                </label>
                <select
                  id="daily-goal-select"
                  value={effectiveGoalId}
                  onChange={(e) => setSelectedGoalId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-900 focus:border-[#0E4E7B] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  {weekGoals.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.title} ({g.currentCount}/{g.targetCount})
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-5">
                <label htmlFor="daily-goal-work" className="sr-only">
                  What did you work on?
                </label>
                <input
                  id="daily-goal-work"
                  type="text"
                  value={workDone}
                  onChange={(e) => {
                    setWorkDone(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder="What did you do for this goal today?"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0E4E7B] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="daily-goal-minutes" className="sr-only">
                  Minutes spent
                </label>
                <input
                  id="daily-goal-minutes"
                  type="number"
                  min={0}
                  max={1440}
                  value={minutesInput}
                  onChange={(e) => setMinutesInput(e.target.value)}
                  placeholder="Min"
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-center font-mono text-xs tabular-nums text-slate-900 placeholder:text-slate-400 focus:border-[#0E4E7B] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                <input
                  type="checkbox"
                  checked={incrementProgress}
                  onChange={(e) => setIncrementProgress(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-[#0E4E7B] focus:ring-[#0E4E7B]"
                />
                <span>Also add +1 to goal progress count</span>
              </label>

              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0E4E7B] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#135D90] whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Log Goal Work</span>
              </button>
            </div>

            {error && (
              <p className="text-xs text-red-600 dark:text-red-400">{error}</p>
            )}
          </form>

          {logsForDate.length > 0 && (
            <div className="mt-4 space-y-2 border-t border-slate-100 pt-3.5 dark:border-slate-800">
              <AnimatePresence initial={false}>
                {logsForDate.map((entry) => (
                  <motion.div
                    key={entry.logId}
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.98 }}
                    transition={{ duration: 0.16 }}
                    className="flex items-start justify-between gap-3 rounded-xl bg-slate-50 px-3.5 py-2.5 dark:bg-slate-950/60"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        <span
                          className={`font-semibold text-[#0E4E7B] dark:text-sky-300 ${
                            privacyBlur ? 'blur-[4px] select-none' : ''
                          }`}
                        >
                          {entry.goalTitle}
                        </span>
                        {entry.minutesSpent && entry.minutesSpent > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                              <Clock className="h-3 w-3" aria-hidden="true" />
                              {entry.minutesSpent}m
                            </span>
                          </>
                        )}
                        {entry.progressDelta && entry.progressDelta > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                              +{entry.progressDelta} progress
                            </span>
                          </>
                        )}
                      </div>
                      <p
                        className={`mt-1 text-xs leading-relaxed text-slate-800 dark:text-slate-200 ${
                          privacyBlur ? 'blur-[4px] select-none' : ''
                        }`}
                      >
                        {entry.workDone}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => onDeleteGoalDailyLog(entry.goalId, entry.logId)}
                      aria-label="Delete goal log entry"
                      className="rounded-md p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          )}
        </>
      )}
    </section>
  );
}
