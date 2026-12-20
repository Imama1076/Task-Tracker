import { motion } from 'motion/react';
import { ArrowRight, CheckCircle2, Clock, TrendingUp } from 'lucide-react';
import { TaskPerformanceRating, UnifiedTaskView } from '../types/tracker';
import { formatReadableDate } from '../utils/date';
import {
  computePerformanceSummary,
  formatShortHoursMinutes,
  getPerformanceMeta,
  PERFORMANCE_OPTIONS,
} from '../utils/storage';

interface DaySummaryRailProps {
  todayKey: string;
  selectedDateKey: string;
  tasks: UnifiedTaskView[];
  totalFocusSeconds: number;
  activeTimerTaskId?: string;
  privacyBlur?: boolean;
  onSetTaskPerformance: (task: UnifiedTaskView, rating: TaskPerformanceRating) => void;
  onOpenTasksTab: () => void;
}

export function DaySummaryRail({
  todayKey,
  selectedDateKey,
  tasks,
  totalFocusSeconds,
  activeTimerTaskId,
  privacyBlur = false,
  onSetTaskPerformance,
  onOpenTasksTab,
}: DaySummaryRailProps) {
  const total = tasks.length;
  const doneCount = tasks.filter(
    (t) => t.status === 'completed' || t.status === 'alternative'
  ).length;
  const deferredCount = tasks.filter((t) => t.status === 'client_deferred').length;
  const denom = Math.max(0, total - deferredCount);
  const completionPct =
    denom > 0 ? Math.round((doneCount / denom) * 100) : total > 0 && deferredCount === total ? 100 : 0;

  const taskSecondsSum = tasks.reduce((s, t) => s + (t.timeSpentSeconds ?? 0), 0);
  const trackedSeconds = Math.max(taskSecondsSum, totalFocusSeconds);

  const perfSummary = computePerformanceSummary(tasks);
  const dayLabel = formatReadableDate(selectedDateKey, todayKey);

  // Outer completion arc geometry
  const ringR = 46;
  const ringCirc = 2 * Math.PI * ringR;
  const ringDash = (completionPct / 100) * ringCirc;

  return (
    <aside
      aria-label="Full day summary panel"
      className="w-full shrink-0 border-t border-slate-200/80 bg-[#EBEEF2] p-5 lg:w-[295px] xl:w-[320px] lg:border-t-0 lg:border-l dark:border-slate-800 dark:bg-slate-900/90"
    >
      <div className="space-y-6">
        {/* Top Day Summary Header + Circular Progress Ring */}
        <div>
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
              Full Day Progress
            </h2>
            <span className="font-mono text-xs font-semibold tabular-nums text-[#0E4E7B] dark:text-sky-300">
              {dayLabel}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
            <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {doneCount}
            </span>{' '}
            of{' '}
            <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {total}
            </span>{' '}
            tasks completed · {formatShortHoursMinutes(trackedSeconds)}
          </p>

          {/* Animated Circular Progress Ring */}
          <div className="mt-5 flex flex-col items-center">
            <div className="relative flex h-32 w-32 items-center justify-center">
              <svg viewBox="0 0 120 120" className="h-full w-full">
                {/* Ambient rotating dashed outer guide track */}
                <circle
                  cx="60"
                  cy="60"
                  r="54"
                  fill="none"
                  stroke="#0E4E7B"
                  strokeOpacity="0.22"
                  strokeWidth="1.5"
                  strokeDasharray="4 6"
                  className="animate-ambient-orbit"
                />

                {/* Base ring track */}
                <circle
                  cx="60"
                  cy="60"
                  r={ringR}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="10"
                  className="text-white/90 dark:text-slate-800"
                />

                {/* Animated completion arc */}
                <motion.circle
                  cx="60"
                  cy="60"
                  r={ringR}
                  fill="none"
                  stroke="#0E4E7B"
                  strokeWidth="10"
                  strokeLinecap="round"
                  transform="rotate(-90 60 60)"
                  strokeDasharray={ringCirc}
                  initial={false}
                  animate={{ strokeDashoffset: ringCirc - ringDash }}
                  transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
                />
              </svg>

              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-50">
                  {completionPct}%
                </span>
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {doneCount}/{total} done
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Dual Proportion Fill Cards (Tasks Completed vs Learning & Effort Depth) */}
        <div>
          <div className="mb-2.5 flex items-center justify-between text-xs">
            <span className="font-display font-bold text-slate-900 dark:text-slate-100">
              Tasks &amp; Learning
            </span>
            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
              {perfSummary.ratedCount}/{total} rated
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {/* Left Vertical Fill Card: Completion */}
            <motion.div
              whileHover={{ y: -2 }}
              transition={{ duration: 0.18 }}
              className="relative flex h-40 flex-col justify-between overflow-hidden rounded-2xl bg-[#D8DDE3] p-3.5 dark:bg-slate-800"
            >
              <motion.div
                initial={false}
                animate={{ height: `${Math.max(18, completionPct)}%` }}
                transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
                className="absolute inset-x-0 bottom-0 overflow-hidden rounded-t-2xl bg-[#0E4E7B]"
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/15 to-transparent animate-ambient-sheen"
                />
              </motion.div>

              <div className="relative z-10">
                <p
                  className={`text-xs font-bold ${
                    completionPct >= 82
                      ? 'text-white'
                      : 'text-slate-900 dark:text-slate-100'
                  }`}
                >
                  Completed
                </p>
                <p
                  className={`text-[11px] font-mono tabular-nums ${
                    completionPct >= 72
                      ? 'text-sky-100'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {doneCount} of {total} tasks
                </p>
              </div>

              <div className="relative z-10 flex justify-center">
                <span className="rounded-xl bg-white px-3 py-1 font-mono text-xs font-bold tabular-nums text-slate-900 shadow-xs">
                  {completionPct}%
                </span>
              </div>
            </motion.div>

            {/* Right Vertical Fill Card: Learning & Effort Depth */}
            <motion.div
              whileHover={{ y: -2 }}
              transition={{ duration: 0.18 }}
              className="relative flex h-40 flex-col justify-between overflow-hidden rounded-2xl bg-[#D8DDE3] p-3.5 dark:bg-slate-800"
            >
              <motion.div
                initial={false}
                animate={{ height: `${Math.max(18, perfSummary.averageScore)}%` }}
                transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
                className="absolute inset-x-0 bottom-0 overflow-hidden rounded-t-2xl bg-[#135D90]"
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/15 to-transparent animate-ambient-sheen"
                />
              </motion.div>

              <div className="relative z-10">
                <p
                  className={`text-xs font-bold ${
                    perfSummary.averageScore >= 82
                      ? 'text-white'
                      : 'text-slate-900 dark:text-slate-100'
                  }`}
                >
                  Learned
                </p>
                <p
                  className={`text-[11px] ${
                    perfSummary.averageScore >= 72
                      ? 'text-sky-100'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {perfSummary.ratedCount > 0 ? 'Execution score' : 'Not rated yet'}
                </p>
              </div>

              <div className="relative z-10 flex justify-center">
                <span className="rounded-xl bg-white px-3 py-1 font-mono text-xs font-bold tabular-nums text-slate-900 shadow-xs">
                  {perfSummary.ratedCount > 0 ? `${perfSummary.averageScore}%` : '—'}
                </span>
              </div>
            </motion.div>
          </div>

          <p className="mt-2.5 flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-400">
            <TrendingUp className="h-3.5 w-3.5 shrink-0 text-[#0E4E7B] dark:text-sky-400" aria-hidden="true" />
            <span>{perfSummary.insightLabel}</span>
          </p>
        </div>

        {/* Interactive Day Task & Performance Feed */}
        <div>
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <h3 className="font-display text-xs font-bold text-slate-900 dark:text-slate-100">
              Task &amp; Learning Check
            </h3>
            <button
              type="button"
              onClick={onOpenTasksTab}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0E4E7B] hover:underline dark:text-sky-400"
            >
              <span>All Tasks</span>
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>

          {tasks.length === 0 ? (
            <div className="rounded-xl bg-white/80 p-4 text-center text-xs text-slate-500 dark:bg-slate-800/70 dark:text-slate-400">
              No tasks scheduled for {dayLabel} yet.
            </div>
          ) : (
            <div className="max-h-72 space-y-2 overflow-y-auto pr-0.5">
              {tasks.map((task) => {
                const isRunning = activeTimerTaskId === task.id;
                const isDone = task.status === 'completed' || task.status === 'alternative';
                const perfMeta = getPerformanceMeta(task.performanceRating);

                return (
                  <div
                    key={task.id}
                    className={`rounded-xl px-3 py-2.5 transition-colors ${
                      isRunning
                        ? 'bg-[#0E4E7B] text-white shadow-sm'
                        : 'bg-white text-slate-900 dark:bg-slate-800/90 dark:text-slate-100'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <CheckCircle2
                          className={`h-3.5 w-3.5 shrink-0 ${
                            isRunning
                              ? 'text-sky-200'
                              : isDone
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-slate-300 dark:text-slate-600'
                          }`}
                          aria-hidden="true"
                        />
                        <span
                          className={`truncate text-xs font-semibold ${
                            privacyBlur ? 'blur-[4px] select-none' : ''
                          }`}
                        >
                          {task.title}
                        </span>
                      </div>

                      {(task.timeSpentSeconds ?? 0) > 0 && (
                        <span
                          className={`inline-flex shrink-0 items-center gap-1 font-mono text-[10px] tabular-nums ${
                            isRunning ? 'text-sky-100' : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          <Clock className="h-2.5 w-2.5" aria-hidden="true" />
                          {formatShortHoursMinutes(task.timeSpentSeconds)}
                        </span>
                      )}
                    </div>

                    {/* Quick 1-Click Learning / Effort Rating Strip */}
                    <div className="mt-2 flex items-center justify-between gap-1.5">
                      <span
                        className={`text-[10px] font-medium ${
                          isRunning
                            ? 'text-sky-100'
                            : perfMeta
                            ? perfMeta.textClass
                            : 'text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        {perfMeta ? perfMeta.label : 'Rate effort:'}
                      </span>

                      <div className="inline-flex items-center gap-1">
                        {PERFORMANCE_OPTIONS.map((opt) => {
                          const selected = task.performanceRating === opt.value;
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              title={`${opt.label} — ${opt.hint}`}
                              onClick={() => onSetTaskPerformance(task, opt.value)}
                              className={`rounded-md px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
                                selected
                                  ? isRunning
                                    ? 'bg-white text-[#0E4E7B] font-semibold'
                                    : `${opt.activeClass} font-semibold`
                                  : isRunning
                                  ? 'bg-white/10 text-sky-100 hover:bg-white/25'
                                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-700'
                              }`}
                            >
                              {opt.shortLabel}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
