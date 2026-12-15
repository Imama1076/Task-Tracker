import { useState } from 'react';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  Minus,
} from 'lucide-react';
import { DailyHistoryEntry, UnifiedTaskView } from '../types/tracker';
import {
  formatFullDate,
  formatReadableDate,
  getRecentDateKeys,
  shiftDateKey,
} from '../utils/date';
import { formatShortHoursMinutes } from '../utils/storage';

interface DashboardOverviewProps {
  todayKey: string;
  selectedDateKey: string;
  tasks: UnifiedTaskView[];
  historyByDate: Record<string, DailyHistoryEntry>;
  streak: { current: number; best: number };
  selectedDayFocusSeconds: number;
  activeTimerTaskTitle?: string;
  privacyBlur?: boolean;
  assumeZeroForUntrackedTasks: boolean;
  onToggleAssumeZero: (next: boolean) => void;
  onSelectDateKey: (dateKey: string) => void;
  onOpenTasksTab: () => void;
}

export function DashboardOverview({
  todayKey,
  selectedDateKey,
  tasks,
  historyByDate,
  streak,
  selectedDayFocusSeconds,
  activeTimerTaskTitle,
  privacyBlur = false,
  assumeZeroForUntrackedTasks,
  onToggleAssumeZero,
  onSelectDateKey,
  onOpenTasksTab,
}: DashboardOverviewProps) {
  const [chartSpan, setChartSpan] = useState<7 | 14>(7);
  const [chartMetric, setChartMetric] = useState<'tasks' | 'time'>('time');
  const [hoveredDateKey, setHoveredDateKey] = useState<string | null>(null);

  const isViewingToday = selectedDateKey === todayKey;
  const yesterdayKey = shiftDateKey(todayKey, -1);
  const prevDateKey = shiftDateKey(selectedDateKey, -1);
  const lastRecordedPastDate = Object.keys(historyByDate)
    .filter((k) => {
      if (k >= todayKey) return false;
      const entry = historyByDate[k];
      return Boolean(entry && (entry.tasks.length > 0 || (entry.focusSeconds ?? 0) > 0));
    })
    .sort((a, b) => (a < b ? 1 : -1))[0];

  const total = tasks.length;
  const completed = tasks.filter((t) => t.status === 'completed').length;
  const alternative = tasks.filter((t) => t.status === 'alternative').length;
  const active = tasks.filter((t) => t.status === 'active').length;
  const skipped = tasks.filter((t) => t.status === 'skipped').length;
  const clientDeferred = tasks.filter((t) => t.status === 'client_deferred').length;
  const justifiedOrDeferred = skipped + clientDeferred;

  const taskSecondsSum = tasks.reduce((sum, t) => sum + (t.timeSpentSeconds ?? 0), 0);
  const totalTrackedSelectedSeconds = Math.max(taskSecondsSum, selectedDayFocusSeconds);

  // Untracked vs timed task breakdown (driven by assumeZeroForUntrackedTasks toggle)
  const timedTasks = tasks.filter((t) => (t.timeSpentSeconds ?? 0) > 0);
  const untrackedTasks = tasks.filter((t) => (t.timeSpentSeconds ?? 0) === 0);
  const selectedDenominator = assumeZeroForUntrackedTasks ? total : timedTasks.length;
  const selectedAvgSeconds =
    selectedDenominator > 0 ? Math.round(totalTrackedSelectedSeconds / selectedDenominator) : 0;

  // Previous day stats (for pace & graph comparison)
  const prevEntry = historyByDate[prevDateKey];
  const prevTasks = prevEntry?.tasks ?? [];
  const prevTaskSecondsSum = prevTasks.reduce((sum, t) => sum + (t.timeSpentSeconds ?? 0), 0);
  const prevTotalSeconds = Math.max(prevTaskSecondsSum, prevEntry?.focusSeconds ?? 0);
  const prevTimedCount = prevTasks.filter((t) => (t.timeSpentSeconds ?? 0) > 0).length;
  const prevDenominator = assumeZeroForUntrackedTasks ? prevTasks.length : prevTimedCount;
  const prevAvgSeconds =
    prevDenominator > 0
      ? Math.round(prevTotalSeconds / prevDenominator)
      : prevTotalSeconds > 0 && prevTasks.length === 0
      ? prevTotalSeconds
      : 0;

  const diffVsPrevSeconds = totalTrackedSelectedSeconds - prevTotalSeconds;
  const absDiffSeconds = Math.abs(diffVsPrevSeconds);
  const pctVsPrev =
    prevTotalSeconds > 0
      ? Math.round((diffVsPrevSeconds / prevTotalSeconds) * 100)
      : totalTrackedSelectedSeconds > 0
      ? 100
      : 0;
  const progressToPrevPct =
    prevTotalSeconds > 0
      ? Math.min(100, Math.round((totalTrackedSelectedSeconds / prevTotalSeconds) * 100))
      : totalTrackedSelectedSeconds > 0
      ? 100
      : 0;

  const effectiveDenominator = Math.max(0, total - clientDeferred);
  const positiveDone = completed + alternative;
  const adjustedRate =
    effectiveDenominator > 0
      ? Math.round((positiveDone / effectiveDenominator) * 100)
      : total > 0 && clientDeferred === total
      ? 100
      : 0;

  const highPriorityActive = tasks.filter(
    (t) => t.priority === 'high' && t.status === 'active'
  ).length;

  // Donut Chart geometry
  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  const segments =
    total > 0
      ? [
          { key: 'completed', value: completed, color: '#16A34A' },
          { key: 'alternative', value: alternative, color: '#06B6D4' },
          { key: 'active', value: active, color: '#0D8EFF' },
          { key: 'justified', value: justifiedOrDeferred, color: '#DC2626' },
        ].filter((s) => s.value > 0)
      : [];

  let cumulativeOffset = 0;

  // Bar Chart data (end anchored at todayKey so user can click any recent day)
  const recentKeys = getRecentDateKeys(chartSpan, todayKey);
  const maxBarValue = Math.max(
    1,
    ...recentKeys.map((k) => {
      const entry = historyByDate[k];
      if (!entry && k !== selectedDateKey) return 0;
      if (chartMetric === 'time') {
        const secs =
          k === selectedDateKey ? totalTrackedSelectedSeconds : entry?.focusSeconds ?? 0;
        return Math.ceil(secs / 60);
      }
      return k === selectedDateKey ? total : entry?.totalCount ?? 0;
    })
  );

  // Comparison chart scale (SVG dual bar comparison between Previous Day and Selected Day)
  const maxComparisonMinutes = Math.max(
    15,
    Math.ceil(Math.max(prevTotalSeconds, totalTrackedSelectedSeconds) / 60)
  );
  const prevTotalMin = Math.round(prevTotalSeconds / 60);
  const selectedTotalMin = Math.round(totalTrackedSelectedSeconds / 60);
  const prevHeightPct = Math.round((prevTotalMin / maxComparisonMinutes) * 100);
  const selectedHeightPct = Math.round((selectedTotalMin / maxComparisonMinutes) * 100);

  const visibleTaskBreakdown = (
    assumeZeroForUntrackedTasks ? [...tasks] : [...timedTasks]
  ).sort((a, b) => (b.timeSpentSeconds ?? 0) - (a.timeSpentSeconds ?? 0));
  const maxTaskSeconds = Math.max(
    60,
    ...visibleTaskBreakdown.map((t) => t.timeSpentSeconds ?? 0)
  );

  const prevLabel = formatReadableDate(prevDateKey, todayKey);
  const selectedLabel = formatReadableDate(selectedDateKey, todayKey);

  return (
    <div className="space-y-5">
      {/* Active Day Switcher & Untracked 0m Option Bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => onSelectDateKey(shiftDateKey(selectedDateKey, -1))}
              title="Go to previous day"
              aria-label="Previous day"
              className="rounded-md p-1.5 text-slate-600 transition-colors hover:bg-white hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-900 dark:hover:text-white"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => onSelectDateKey(yesterdayKey)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                selectedDateKey === yesterdayKey
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              Yesterday
            </button>

            {lastRecordedPastDate && lastRecordedPastDate !== yesterdayKey && (
              <button
                type="button"
                onClick={() => onSelectDateKey(lastRecordedPastDate)}
                title={`Jump to your last recorded day (${lastRecordedPastDate})`}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  selectedDateKey === lastRecordedPastDate
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                    : 'text-sky-700 hover:bg-white hover:text-sky-900 dark:text-sky-300 dark:hover:bg-slate-900'
                }`}
              >
                Last Active ({formatReadableDate(lastRecordedPastDate, todayKey)})
              </button>
            )}

            <button
              type="button"
              onClick={() => onSelectDateKey(todayKey)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                isViewingToday
                  ? 'bg-[#0D8EFF] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              Today
            </button>

            <button
              type="button"
              onClick={() => {
                const next = shiftDateKey(selectedDateKey, 1);
                if (next <= todayKey) onSelectDateKey(next);
              }}
              disabled={isViewingToday}
              title="Go to next day"
              aria-label="Next day"
              className="rounded-md p-1.5 text-slate-600 transition-colors hover:bg-white hover:text-slate-900 disabled:opacity-35 disabled:hover:bg-transparent dark:text-slate-300 dark:hover:bg-slate-900 dark:hover:text-white"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
            <Calendar className="h-3.5 w-3.5 text-[#0D8EFF]" aria-hidden="true" />
            <input
              type="date"
              max={todayKey}
              value={selectedDateKey}
              onChange={(e) => {
                if (e.target.value && e.target.value <= todayKey) {
                  onSelectDateKey(e.target.value);
                }
              }}
              aria-label="Select dashboard date"
              className="bg-transparent font-mono text-xs text-slate-800 focus:outline-none dark:text-slate-100"
            />
          </label>

          <span className="text-xs text-slate-500 dark:text-slate-400">
            {isViewingToday ? (
              <span>Today&apos;s Analytics</span>
            ) : (
              <span className="font-medium text-sky-700 dark:text-sky-400">
                Analytics: {formatFullDate(selectedDateKey)}
              </span>
            )}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Untracked Time Assumption Toggle (ON by default) */}
          <label className="inline-flex cursor-pointer items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs transition-colors hover:border-[#0D8EFF] dark:border-slate-700 dark:bg-slate-800/80">
            <input
              type="checkbox"
              checked={assumeZeroForUntrackedTasks}
              onChange={(e) => onToggleAssumeZero(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-[#0D8EFF] accent-[#0D8EFF] focus:ring-[#0D8EFF]"
            />
            <span className="font-medium text-slate-800 dark:text-slate-200">
              Assume 0m for untracked tasks
            </span>
            <span className="hidden xl:inline text-[11px] text-slate-500 dark:text-slate-400">
              ({assumeZeroForUntrackedTasks ? '0m included in pace' : 'Timed tasks only'})
            </span>
          </label>

          <button
            type="button"
            onClick={onOpenTasksTab}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D8EFF] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#0A7AE0] whitespace-nowrap shrink-0"
          >
            <span>Edit Tasks</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* 5-Column KPI Strip */}
      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 xl:grid-cols-5">
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Tasks</p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-50">
            {total}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-mono tabular-nums">{highPriorityActive}</span> high priority active
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Completed</p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
            {completed}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-mono tabular-nums">{adjustedRate}%</span> adjusted rate
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Alternative Done
          </p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-cyan-600 dark:text-cyan-400">
            {alternative}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Substituted tasks
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Justified / Adjusted
          </p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
            {justifiedOrDeferred}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {clientDeferred > 0 ? `${clientDeferred} client-deferred` : 'With valid reason'}
          </p>
        </div>

        <div className="col-span-2 sm:col-span-1 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Time Tracked
            </p>
            <Clock
              className={`h-3.5 w-3.5 ${
                isViewingToday && activeTimerTaskTitle ? 'text-[#0D8EFF]' : 'text-slate-400'
              }`}
              aria-hidden="true"
            />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-50">
            {formatShortHoursMinutes(totalTrackedSelectedSeconds)}
          </p>
          <p className="mt-1 truncate text-xs text-slate-500 dark:text-slate-400">
            {isViewingToday && activeTimerTaskTitle ? (
              <span className="font-medium text-[#0D8EFF]">
                Active:{' '}
                <span className={privacyBlur ? 'blur-[4px] select-none' : ''}>
                  {activeTimerTaskTitle}
                </span>
              </span>
            ) : prevTotalSeconds > 0 ? (
              <span
                className={`inline-flex items-center gap-1 font-medium ${
                  diffVsPrevSeconds < 0
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {diffVsPrevSeconds < 0 ? (
                  <ArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {diffVsPrevSeconds < 0 ? '-' : '+'}
                  {formatShortHoursMinutes(absDiffSeconds)} vs {prevLabel}
                </span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1">
                <Flame className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                <span className="font-mono tabular-nums">{streak.current}d</span> streak
              </span>
            )}
          </p>
        </div>
      </div>

      {/* Previous Day vs Selected Day Pace Comparison & Task Breakdown */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
              Time Pace vs Previous Day ({prevLabel})
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {assumeZeroForUntrackedTasks
                ? `Untracked tasks (${untrackedTasks.length}) count as 0m in your average (${formatShortHoursMinutes(
                    selectedAvgSeconds
                  )}/task vs ${formatShortHoursMinutes(prevAvgSeconds)}/task on ${prevLabel}).`
                : `Showing timed tasks only (${timedTasks.length} tracked · ${untrackedTasks.length} untracked excluded · avg ${formatShortHoursMinutes(
                    selectedAvgSeconds
                  )}/task).`}
            </p>
          </div>

          {prevTotalSeconds > 0 ? (
            <div
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                diffVsPrevSeconds < 0
                  ? 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200'
                  : diffVsPrevSeconds > 0
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200'
                  : 'border-slate-200 bg-slate-50 text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
              }`}
            >
              {diffVsPrevSeconds < 0 ? (
                <>
                  <ArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {formatShortHoursMinutes(absDiffSeconds)} less than {prevLabel} ({pctVsPrev}%)
                  </span>
                </>
              ) : diffVsPrevSeconds > 0 ? (
                <>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    +{formatShortHoursMinutes(absDiffSeconds)} ahead of {prevLabel} (+{pctVsPrev}%)
                  </span>
                </>
              ) : (
                <>
                  <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Matched {prevLabel}&apos;s total time</span>
                </>
              )}
            </div>
          ) : (
            <span className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
              No time logged on {prevLabel}
            </span>
          )}
        </div>

        <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Visual Comparison Graph (Previous Day vs Selected Day) */}
          <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-4 lg:col-span-5 dark:border-slate-800 dark:bg-slate-950/50">
            <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                Total Tracked Comparison
              </span>
              {prevTotalSeconds > 0 && (
                <span className="font-mono tabular-nums">
                  {progressToPrevPct}% of {prevLabel}
                </span>
              )}
            </div>

            <div className="relative mt-4 flex h-36 items-end justify-around gap-6 px-4 pt-4 pb-1">
              {/* Previous Day Benchmark Dashed Line */}
              {prevTotalSeconds > 0 && (
                <div
                  style={{ bottom: `calc(${Math.max(8, prevHeightPct)}% * 0.8 + 20px)` }}
                  className="pointer-events-none absolute inset-x-3 border-t border-dashed border-slate-400/70 dark:border-slate-500/70"
                >
                  <span className="absolute -top-4 right-0 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                    {prevLabel} target
                  </span>
                </div>
              )}

              {/* Previous Day Bar */}
              <button
                type="button"
                onClick={() => onSelectDateKey(prevDateKey)}
                className="group flex h-full w-24 flex-col items-center justify-end gap-1.5 focus:outline-none"
                title={`Click to view or edit ${prevLabel}`}
              >
                <span className="font-mono text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-300">
                  {formatShortHoursMinutes(prevTotalSeconds)}
                </span>
                <div className="flex w-full flex-1 items-end rounded-lg bg-slate-200/70 p-1 dark:bg-slate-800">
                  <div
                    style={{
                      height: prevTotalSeconds > 0 ? `${Math.max(8, prevHeightPct)}%` : '4%',
                    }}
                    className="w-full rounded-t-md bg-slate-400 transition-all duration-300 group-hover:bg-slate-500 dark:bg-slate-600"
                  />
                </div>
                <span className="text-[11px] font-medium text-slate-600 group-hover:text-[#0D8EFF] dark:text-slate-400">
                  {prevLabel}
                </span>
              </button>

              {/* Selected Day Bar */}
              <div className="flex h-full w-24 flex-col items-center justify-end gap-1.5">
                <span className="font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {formatShortHoursMinutes(totalTrackedSelectedSeconds)}
                </span>
                <div className="flex w-full flex-1 items-end rounded-lg bg-slate-200/70 p-1 dark:bg-slate-800">
                  <div
                    style={{
                      height:
                        totalTrackedSelectedSeconds > 0
                          ? `${Math.max(8, selectedHeightPct)}%`
                          : '4%',
                    }}
                    className={`w-full rounded-t-md transition-all duration-300 ${
                      prevTotalSeconds > 0 && diffVsPrevSeconds < 0
                        ? 'bg-amber-500'
                        : 'bg-[#0D8EFF]'
                    }`}
                  />
                </div>
                <span className="text-[11px] font-semibold text-[#0D8EFF]">{selectedLabel}</span>
              </div>
            </div>

            {prevTotalSeconds > 0 && (
              <div className="mt-3 border-t border-slate-200/80 pt-2.5 dark:border-slate-800">
                <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-400">
                  <span>Progress toward {prevLabel}&apos;s time</span>
                  <span className="font-mono font-semibold tabular-nums">
                    {diffVsPrevSeconds < 0
                      ? `${formatShortHoursMinutes(absDiffSeconds)} left to match`
                      : 'Target matched'}
                  </span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div
                    style={{ width: `${progressToPrevPct}%` }}
                    className={`h-full transition-all duration-300 ${
                      diffVsPrevSeconds < 0 ? 'bg-amber-500' : 'bg-emerald-500'
                    }`}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Right: Per-Activity Analytics Breakdown (respects Assume 0m toggle) */}
          <div className="flex flex-col justify-between lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Per-Activity Analytics ({selectedLabel})
              </h3>
              <div className="flex items-center gap-3">
                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  Avg:{' '}
                  <strong className="text-slate-800 dark:text-slate-200">
                    {formatShortHoursMinutes(selectedAvgSeconds)}
                  </strong>
                  /task
                </span>
                <button
                  type="button"
                  onClick={onOpenTasksTab}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0D8EFF] hover:underline"
                >
                  <span>Open Daily Tasks</span>
                  <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
            </div>

            {visibleTaskBreakdown.length === 0 ? (
              <div className="mt-3 flex flex-1 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <span>
                  {tasks.length === 0
                    ? `No activities logged for ${selectedLabel} yet.`
                    : 'No timed tasks yet. Check "Assume 0m for untracked tasks" or log time in Daily Tasks.'}
                </span>
                <button
                  type="button"
                  onClick={onOpenTasksTab}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-[#0D8EFF] hover:text-[#0D8EFF] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <span>Manage in Daily Tasks</span>
                  <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
            ) : (
              <div className="mt-3 max-h-56 space-y-2.5 overflow-y-auto pr-1">
                {visibleTaskBreakdown.map((task) => {
                  const secs = task.timeSpentSeconds ?? 0;
                  const pct = secs > 0 ? Math.max(4, Math.round((secs / maxTaskSeconds) * 100)) : 0;
                  const statusLabel =
                    task.status === 'completed'
                      ? 'Done'
                      : task.status === 'alternative'
                      ? 'Alternative'
                      : task.status === 'skipped'
                      ? 'Justified'
                      : task.status === 'client_deferred'
                      ? 'Adjusted'
                      : 'Active';
                  const statusTone =
                    task.status === 'completed'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : task.status === 'alternative'
                      ? 'text-cyan-600 dark:text-cyan-400'
                      : task.status === 'skipped'
                      ? 'text-amber-600 dark:text-amber-400'
                      : task.status === 'client_deferred'
                      ? 'text-sky-600 dark:text-sky-400'
                      : 'text-slate-500 dark:text-slate-400';

                  return (
                    <div key={task.id} className="space-y-1">
                      <div className="flex items-center justify-between gap-3 text-xs">
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className={`truncate font-medium text-slate-800 dark:text-slate-200 ${
                              privacyBlur ? 'blur-[4px] select-none' : ''
                            }`}
                          >
                            {task.title}
                          </span>
                          <span className={`shrink-0 text-[11px] font-medium ${statusTone}`}>
                            {statusLabel}
                          </span>
                        </div>
                        <span
                          className={`shrink-0 font-mono tabular-nums ${
                            secs > 0
                              ? 'font-semibold text-slate-800 dark:text-slate-200'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {secs > 0 ? formatShortHoursMinutes(secs) : '0m (assumed)'}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        {secs > 0 ? (
                          <div
                            style={{ width: `${pct}%` }}
                            className="h-full rounded-full bg-[#0D8EFF] transition-all duration-300"
                          />
                        ) : (
                          <div className="h-full w-2 rounded-full bg-slate-300 dark:bg-slate-700" />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 2-Column Chart Analytics Row */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Donut Chart Card */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                Task Status Overview ({selectedLabel})
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-mono font-semibold tabular-nums text-slate-800 dark:text-slate-200">
                  {adjustedRate}%
                </span>{' '}
                completion rate
              </p>
            </div>
            {clientDeferred > 0 && (
              <span className="text-xs font-medium text-sky-700 dark:text-sky-400">
                Client-adjusted
              </span>
            )}
          </div>

          <div className="mt-5 flex items-center justify-center">
            <div className="relative flex h-40 w-40 items-center justify-center">
              <svg viewBox="0 0 144 144" className="h-full w-full -rotate-90">
                <circle
                  cx="72"
                  cy="72"
                  r={radius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="16"
                  className="text-slate-100 dark:text-slate-800"
                />
                {segments.map((seg) => {
                  const pct = seg.value / total;
                  const dashLength = Math.max(0, pct * circumference - 3);
                  const dashArray = `${dashLength} ${circumference}`;
                  const dashOffset = -cumulativeOffset;
                  cumulativeOffset += pct * circumference;

                  return (
                    <circle
                      key={seg.key}
                      cx="72"
                      cy="72"
                      r={radius}
                      fill="none"
                      stroke={seg.color}
                      strokeWidth="16"
                      strokeLinecap="round"
                      strokeDasharray={dashArray}
                      strokeDashoffset={dashOffset}
                      className="transition-all duration-300"
                    />
                  );
                })}
              </svg>

              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-50">
                  {total}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {total === 1 ? 'Task' : 'Tasks'}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-4 gap-2 border-t border-slate-100 pt-4 text-center dark:border-slate-800">
            <div>
              <p className="font-mono text-sm font-bold tabular-nums text-[#0D8EFF]">{active}</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Active</p>
            </div>
            <div>
              <p className="font-mono text-sm font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                {completed}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Done</p>
            </div>
            <div>
              <p className="font-mono text-sm font-bold tabular-nums text-cyan-600 dark:text-cyan-400">
                {alternative}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Alternative</p>
            </div>
            <div>
              <p className="font-mono text-sm font-bold tabular-nums text-red-600 dark:text-red-400">
                {justifiedOrDeferred}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Justified</p>
            </div>
          </div>
        </section>

        {/* Rounded Bar Chart Card: Tasks or Time Tracking Analytics (click any bar to edit that day!) */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                {chartMetric === 'time' ? 'Time Tracking Analytics' : 'Completion Analytics'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {hoveredDateKey && (historyByDate[hoveredDateKey] || hoveredDateKey === selectedDateKey)
                  ? chartMetric === 'time'
                    ? `${formatReadableDate(hoveredDateKey, todayKey)}: ${formatShortHoursMinutes(
                        hoveredDateKey === selectedDateKey
                          ? totalTrackedSelectedSeconds
                          : historyByDate[hoveredDateKey]?.focusSeconds ?? 0
                      )} tracked (click to edit)`
                    : `${formatReadableDate(hoveredDateKey, todayKey)}: ${
                        hoveredDateKey === selectedDateKey
                          ? completed
                          : historyByDate[hoveredDateKey]?.completedCount ?? 0
                      } done, ${
                        hoveredDateKey === selectedDateKey
                          ? alternative
                          : historyByDate[hoveredDateKey]?.alternativeCount ?? 0
                      } alternative (click to edit)`
                  : 'Click any day column below to view or edit that day'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setChartMetric('tasks')}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    chartMetric === 'tasks'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
                  }`}
                >
                  Tasks
                </button>
                <button
                  type="button"
                  onClick={() => setChartMetric('time')}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    chartMetric === 'time'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
                  }`}
                >
                  Time
                </button>
              </div>

              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setChartSpan(7)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    chartSpan === 7
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
                  }`}
                >
                  7d
                </button>
                <button
                  type="button"
                  onClick={() => setChartSpan(14)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    chartSpan === 14
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
                  }`}
                >
                  14d
                </button>
              </div>
            </div>
          </div>

          <div
            className={`mt-6 grid items-end gap-2.5 h-48 ${
              chartSpan === 7 ? 'grid-cols-7' : 'grid-cols-14'
            }`}
          >
            {recentKeys.map((dateKey) => {
              const entry = historyByDate[dateKey];
              const isSelected = dateKey === selectedDateKey;
              const daySeconds = isSelected
                ? totalTrackedSelectedSeconds
                : entry?.focusSeconds ?? 0;
              const dayMinutes = Math.round(daySeconds / 60);

              const val =
                chartMetric === 'time'
                  ? dayMinutes
                  : isSelected
                  ? completed + alternative
                  : entry
                  ? entry.completedCount + entry.alternativeCount
                  : 0;

              const hasActivity =
                chartMetric === 'time'
                  ? daySeconds > 0
                  : isSelected
                  ? total > 0
                  : (entry?.totalCount ?? 0) > 0;
              const heightPct = hasActivity
                ? Math.max(8, Math.round((val / maxBarValue) * 100))
                : 0;
              const altPct =
                chartMetric === 'tasks' && val > 0
                  ? Math.round(
                      ((isSelected ? alternative : entry?.alternativeCount ?? 0) / val) * 100
                    )
                  : 0;

              const label =
                chartSpan === 7
                  ? new Date(`${dateKey}T00:00:00`).toLocaleDateString('en-US', {
                      weekday: 'short',
                    })
                  : dateKey.slice(8, 10);

              return (
                <button
                  key={dateKey}
                  type="button"
                  onClick={() => onSelectDateKey(dateKey)}
                  onMouseEnter={() => setHoveredDateKey(dateKey)}
                  onMouseLeave={() => setHoveredDateKey(null)}
                  className="group flex h-full flex-col items-center justify-end gap-2 focus:outline-none"
                >
                  <span className="font-mono text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                    {hasActivity ? (chartMetric === 'time' ? `${dayMinutes}m` : val) : ''}
                  </span>
                  <div
                    className={`flex w-full max-w-[44px] flex-1 items-end justify-center rounded-lg bg-slate-50 p-1 transition-all dark:bg-slate-800/50 ${
                      isSelected
                        ? 'ring-2 ring-[#0D8EFF] ring-offset-2 ring-offset-white dark:ring-offset-slate-900'
                        : 'group-hover:bg-slate-100 dark:group-hover:bg-slate-800'
                    }`}
                  >
                    {hasActivity ? (
                      <div
                        style={{ height: `${heightPct}%` }}
                        className={`relative flex w-full flex-col justify-end overflow-hidden rounded-t-md transition-all duration-300 ${
                          isSelected
                            ? 'bg-[#0D8EFF]'
                            : 'bg-[#0D8EFF]/80 group-hover:bg-[#0A7AE0]'
                        }`}
                      >
                        {altPct > 0 && (
                          <div
                            style={{ height: `${altPct}%` }}
                            className="w-full bg-cyan-400 dark:bg-cyan-300"
                          />
                        )}
                      </div>
                    ) : (
                      <div className="h-1 w-full rounded bg-slate-200 dark:bg-slate-700" />
                    )}
                  </div>
                  <span
                    className={`font-mono text-[11px] tabular-nums ${
                      isSelected
                        ? 'font-bold text-[#0D8EFF]'
                        : dateKey === todayKey
                        ? 'font-semibold text-slate-800 dark:text-slate-200'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {label}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
