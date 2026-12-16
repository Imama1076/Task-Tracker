import { useState } from 'react';
import { motion } from 'motion/react';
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
  Sparkles,
} from 'lucide-react';
import { DailyHistoryEntry, UnifiedTaskView } from '../types/tracker';
import {
  formatFullDate,
  formatReadableDate,
  getRecentDateKeys,
  parseDateKey,
  shiftDateKey,
} from '../utils/date';
import {
  computePerformanceSummary,
  formatShortHoursMinutes,
  PERFORMANCE_OPTIONS,
} from '../utils/storage';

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
  const [chartSpan, setChartSpan] = useState<'all' | 7 | 14>('all');
  const [chartMetric, setChartMetric] = useState<'time' | 'tasks' | 'learning'>('time');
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
  const clientDeferred = tasks.filter((t) => t.status === 'client_deferred').length;

  const taskSecondsSum = tasks.reduce((sum, t) => sum + (t.timeSpentSeconds ?? 0), 0);
  const totalTrackedSelectedSeconds = Math.max(taskSecondsSum, selectedDayFocusSeconds);

  const timedTasks = tasks.filter((t) => (t.timeSpentSeconds ?? 0) > 0);
  const selectedDenominator = assumeZeroForUntrackedTasks ? total : timedTasks.length;
  const selectedAvgSeconds =
    selectedDenominator > 0 ? Math.round(totalTrackedSelectedSeconds / selectedDenominator) : 0;

  const perfSummary = computePerformanceSummary(tasks);

  // Previous day stats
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

  // Full-timeline Line Graph
  const getDaySeconds = (dateKey: string): number => {
    if (dateKey === selectedDateKey) return totalTrackedSelectedSeconds;
    const entry = historyByDate[dateKey];
    if (!entry) return 0;
    const sumTasks = entry.tasks.reduce((s, t) => s + (t.timeSpentSeconds ?? 0), 0);
    return Math.max(entry.focusSeconds ?? 0, sumTasks);
  };

  const activeRecordedKeys = Object.keys(historyByDate)
    .filter((k) => {
      if (k > todayKey) return false;
      const entry = historyByDate[k];
      return Boolean(entry && (entry.tasks.length > 0 || (entry.focusSeconds ?? 0) > 0));
    })
    .sort();
  if (
    selectedDateKey <= todayKey &&
    (totalTrackedSelectedSeconds > 0 || total > 0) &&
    !activeRecordedKeys.includes(selectedDateKey)
  ) {
    activeRecordedKeys.push(selectedDateKey);
    activeRecordedKeys.sort();
  }

  const allTimelineKeys: string[] = (() => {
    const earliest = activeRecordedKeys[0];
    if (!earliest || earliest === todayKey) {
      return [shiftDateKey(todayKey, -1), todayKey];
    }
    const span: string[] = [];
    let cursor = earliest;
    let guard = 0;
    while (cursor <= todayKey && guard < 366) {
      span.push(cursor);
      cursor = shiftDateKey(cursor, 1);
      guard++;
    }
    return span;
  })();

  const chartKeys =
    chartSpan === 'all' ? allTimelineKeys : getRecentDateKeys(chartSpan, todayKey);

  const chartPoints = chartKeys.map((dateKey) => {
    const entry = historyByDate[dateKey];
    const isSelected = dateKey === selectedDateKey;
    const secs = getDaySeconds(dateKey);
    const exactMinutes = secs / 60;
    const doneVal = isSelected
      ? completed + alternative
      : entry
      ? entry.completedCount + entry.alternativeCount
      : 0;
    const learningVal = isSelected
      ? perfSummary.averageScore
      : entry
      ? computePerformanceSummary(entry.tasks).averageScore
      : 0;

    return {
      dateKey,
      secs,
      exactMinutes,
      doneVal,
      learningVal,
      val:
        chartMetric === 'time'
          ? exactMinutes
          : chartMetric === 'tasks'
          ? doneVal
          : learningVal,
    };
  });

  const rawMaxChartVal = Math.max(0, ...chartPoints.map((p) => p.val));
  const yAxisMax =
    chartMetric === 'learning'
      ? 100
      : chartMetric === 'time'
      ? rawMaxChartVal <= 15
        ? 15
        : rawMaxChartVal <= 30
        ? 30
        : rawMaxChartVal <= 60
        ? 60
        : rawMaxChartVal <= 120
        ? 120
        : rawMaxChartVal <= 240
        ? 240
        : Math.ceil(rawMaxChartVal / 90) * 90
      : Math.max(3, Math.ceil(rawMaxChartVal / 3) * 3);

  const yTicks =
    chartMetric === 'learning'
      ? [0, 25, 50, 75, 100]
      : [0, yAxisMax / 3, (yAxisMax * 2) / 3, yAxisMax];

  const svgWidth = 640;
  const svgHeight = 215;
  const padLeft = 48;
  const padRight = 22;
  const padTop = 22;
  const padBottom = 30;
  const plotWidth = svgWidth - padLeft - padRight;
  const plotHeight = svgHeight - padTop - padBottom;

  const plottedNodes = chartPoints.map((pt, idx) => {
    const x =
      chartPoints.length <= 1
        ? padLeft + plotWidth / 2
        : padLeft + (idx / (chartPoints.length - 1)) * plotWidth;
    const clampedRatio = yAxisMax > 0 ? Math.min(1, pt.val / yAxisMax) : 0;
    const y = padTop + plotHeight - clampedRatio * plotHeight;
    return { ...pt, x, y, idx };
  });

  const linePath = plottedNodes
    .map((n, i) => `${i === 0 ? 'M' : 'L'} ${n.x.toFixed(1)} ${n.y.toFixed(1)}`)
    .join(' ');
  const areaPath =
    plottedNodes.length > 0
      ? `${linePath} L ${plottedNodes[plottedNodes.length - 1].x.toFixed(1)} ${(
          padTop + plotHeight
        ).toFixed(1)} L ${plottedNodes[0].x.toFixed(1)} ${(padTop + plotHeight).toFixed(1)} Z`
      : '';

  const totalPeriodSeconds = chartPoints.reduce((sum, p) => sum + p.secs, 0);

  // 7-day vertical bar comparison (matching "Tasks Progress" visual)
  const last7Keys = getRecentDateKeys(7, selectedDateKey);
  const last7Bars = last7Keys.map((dk) => {
    const secs = getDaySeconds(dk);
    const d = parseDateKey(dk);
    return {
      dateKey: dk,
      secs,
      weekday: d.toLocaleDateString('en-US', { weekday: 'narrow' }),
    };
  });
  const max7Seconds = Math.max(1800, ...last7Bars.map((b) => b.secs));

  const visibleTaskBreakdown = (
    assumeZeroForUntrackedTasks ? [...tasks] : [...timedTasks]
  ).sort((a, b) => (b.timeSpentSeconds ?? 0) - (a.timeSpentSeconds ?? 0));

  const prevLabel = formatReadableDate(prevDateKey, todayKey);
  const selectedLabel = formatReadableDate(selectedDateKey, todayKey);

  return (
    <div className="space-y-5">
      {/* Unified Day Switcher & Analytics Controls */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200/90 bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-0.5 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => onSelectDateKey(shiftDateKey(selectedDateKey, -1))}
              title="Previous day"
              aria-label="Previous day"
              className="rounded-md p-1.5 text-slate-600 transition-colors hover:bg-white hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-900 dark:hover:text-white"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => onSelectDateKey(yesterdayKey)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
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
                title={`Jump to last active day (${lastRecordedPastDate})`}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  selectedDateKey === lastRecordedPastDate
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                    : 'text-[#0E4E7B] hover:bg-white dark:text-sky-400 dark:hover:bg-slate-900'
                }`}
              >
                Last Active
              </button>
            )}

            <button
              type="button"
              onClick={() => onSelectDateKey(todayKey)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                isViewingToday
                  ? 'bg-[#0E4E7B] text-white shadow-xs'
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
              title="Next day"
              aria-label="Next day"
              className="rounded-md p-1.5 text-slate-600 transition-colors hover:bg-white hover:text-slate-900 disabled:opacity-35 disabled:hover:bg-transparent dark:text-slate-300 dark:hover:bg-slate-900 dark:hover:text-white"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
            <Calendar className="h-3.5 w-3.5 text-[#0E4E7B] dark:text-sky-400" aria-hidden="true" />
            <input
              type="date"
              max={todayKey}
              value={selectedDateKey}
              onChange={(e) => {
                if (e.target.value && e.target.value <= todayKey) {
                  onSelectDateKey(e.target.value);
                }
              }}
              aria-label="Select analytics date"
              className="bg-transparent font-mono text-xs text-slate-800 focus:outline-none dark:text-slate-100"
            />
          </label>

          {!isViewingToday && (
            <span className="text-xs font-medium text-[#0E4E7B] dark:text-sky-300">
              {formatFullDate(selectedDateKey)}
            </span>
          )}
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
          <input
            type="checkbox"
            checked={assumeZeroForUntrackedTasks}
            onChange={(e) => onToggleAssumeZero(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-[#0E4E7B] accent-[#0E4E7B] focus:ring-[#0E4E7B]"
          />
          <span className="font-medium whitespace-nowrap">Assume 0m for untracked</span>
        </label>
      </div>

      {/* Welcome Focus Banner + Animated Line-Art Workspace Illustration */}
      <motion.section
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
        className="relative overflow-hidden rounded-2xl border border-slate-200/90 bg-white px-6 py-5 dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
          <div className="max-w-md space-y-2.5">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {selectedLabel} · <span className="font-mono tabular-nums">{streak.current}d</span> streak
            </p>
            <h2 className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-slate-50 text-balance">
              Your Daily Task &amp; Learning Workspace
            </h2>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              {total === 0
                ? 'Add your tasks for today, track focused time, and rate how deeply you performed each one.'
                : `${positiveDone} of ${total} tasks done · ${formatShortHoursMinutes(
                    totalTrackedSelectedSeconds
                  )} tracked · ${
                    perfSummary.ratedCount > 0
                      ? `${perfSummary.averageScore}% learning & effort depth`
                      : 'Rate your tasks to measure what you learned'
                  }`}
            </p>
            <div className="pt-1 flex flex-wrap items-center gap-3">
              <motion.button
                type="button"
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.97 }}
                onClick={onOpenTasksTab}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#0E4E7B] px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#135D90]"
              >
                <span>Open Daily Tasks</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </motion.button>

              {activeTimerTaskTitle && (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0E4E7B] dark:text-sky-300">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className={privacyBlur ? 'blur-[4px] select-none' : ''}>
                    Running: {activeTimerTaskTitle}
                  </span>
                </span>
              )}
            </div>
          </div>

          {/* Crisp Ocean-Blue & Ink Vector Scene matching reference illustration */}
          <div className="hidden sm:block shrink-0 pr-2" aria-hidden="true">
            <svg width="210" height="122" viewBox="0 0 210 122" fill="none">
              {/* Floating calendar behind */}
              <g className="animate-ambient-float">
                <rect
                  x="26"
                  y="14"
                  width="64"
                  height="46"
                  rx="6"
                  fill="#F8FAFC"
                  stroke="#CBD5E1"
                  strokeWidth="1.2"
                />
                <line x1="26" y1="27" x2="90" y2="27" stroke="#CBD5E1" strokeWidth="1" />
                <rect x="34" y="34" width="9" height="9" rx="2" fill="#0E4E7B" />
                <rect x="48" y="34" width="9" height="9" rx="2" fill="#E2E8F0" />
                <rect x="62" y="34" width="9" height="9" rx="2" fill="#E2E8F0" />
                <rect x="48" y="46" width="9" height="9" rx="2" fill="#E08E26" />
              </g>

              {/* Soft Wall Clock */}
              <circle cx="164" cy="40" r="22" stroke="#E2E8F0" strokeWidth="1.5" fill="#FFFFFF" />
              <line x1="164" y1="40" x2="164" y2="27" stroke="#94A3B8" strokeWidth="1.6" strokeLinecap="round" />
              <line x1="164" y1="40" x2="174" y2="45" stroke="#0E4E7B" strokeWidth="1.6" strokeLinecap="round" />

              {/* Desk & Laptop */}
              <path d="M56 112L70 84H126L114 112H56Z" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1.5" strokeLinejoin="round" />
              <circle cx="92" cy="98" r="3" fill="#0E4E7B" />

              {/* Person in Deep Ocean-Blue Suit */}
              <path
                d="M110 84C112 67 124 58 139 58C154 58 164 68 165 88L158 112H115L110 84Z"
                fill="#0E4E7B"
              />
              {/* Shirt & Tie */}
              <path d="M132 58L139 76L146 58H132Z" fill="#FFFFFF" />
              <path d="M139 62L142 74L139 84L136 74L139 62Z" fill="#38BDF8" />
              {/* Head & Hair */}
              <circle cx="139" cy="42" r="12" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1.5" />
              <path
                d="M126 39C126 29 135 24 146 27C152 29 154 35 151 41C146 37 136 37 126 39Z"
                fill="#06080D"
              />
              {/* Baseline */}
              <line x1="18" y1="112" x2="196" y2="112" stroke="#CBD5E1" strokeWidth="1.2" strokeLinecap="round" />
            </svg>
          </div>
        </div>
      </motion.section>

      {/* Primary Row: Full-Timeline Line Graph (8 cols) + Bold Ocean-Blue Dual Card (4 cols) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section className="rounded-2xl border border-slate-200/90 bg-white p-5 lg:col-span-8 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                  {chartMetric === 'time'
                    ? 'Tracked Time Curve'
                    : chartMetric === 'tasks'
                    ? 'Task Completion Curve'
                    : 'Learning & Quality Curve'}
                </h2>
                {chartMetric === 'time' && (
                  <span className="font-mono text-xs font-semibold tabular-nums text-[#0E4E7B] dark:text-sky-300">
                    {formatShortHoursMinutes(totalPeriodSeconds)} total
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {(() => {
                  const activeKey = hoveredDateKey ?? selectedDateKey;
                  const activeNode = plottedNodes.find((n) => n.dateKey === activeKey);
                  if (activeNode) {
                    const readable = formatReadableDate(activeNode.dateKey, todayKey);
                    if (chartMetric === 'learning') {
                      return `${readable}: ${activeNode.learningVal}% effort & learning depth`;
                    }
                    if (chartMetric === 'tasks') {
                      return `${readable}: ${activeNode.doneVal} tasks completed`;
                    }
                    return `${readable}: ${formatShortHoursMinutes(activeNode.secs)} tracked`;
                  }
                  return 'Click any point to inspect that day';
                })()}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
                {(
                  [
                    { id: 'time', label: 'Time' },
                    { id: 'tasks', label: 'Tasks' },
                    { id: 'learning', label: 'Learning' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setChartMetric(m.id)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                      chartMetric === m.id
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <div className="inline-flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
                {(['all', 7, 14] as const).map((span) => (
                  <button
                    key={String(span)}
                    type="button"
                    onClick={() => setChartSpan(span)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                      chartSpan === span
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
                    }`}
                  >
                    {span === 'all' ? 'All' : `${span}d`}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-4 w-full">
            <svg
              viewBox={`0 0 ${svgWidth} ${svgHeight}`}
              role="img"
              aria-label="Daily timeline line graph"
              className="h-52 w-full overflow-visible"
            >
              <defs>
                <linearGradient id="oceanLineAreaGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0E4E7B" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#0E4E7B" stopOpacity="0.01" />
                </linearGradient>
              </defs>

              {yTicks.map((tickVal) => {
                const ratio = yAxisMax > 0 ? tickVal / yAxisMax : 0;
                const yPos = padTop + plotHeight - ratio * plotHeight;
                const tickLabel =
                  chartMetric === 'learning'
                    ? `${Math.round(tickVal)}%`
                    : chartMetric === 'time'
                    ? tickVal === 0
                      ? '0m'
                      : formatShortHoursMinutes(Math.round(tickVal * 60))
                    : String(Math.round(tickVal));

                return (
                  <g key={tickVal}>
                    <line
                      x1={padLeft}
                      y1={yPos}
                      x2={svgWidth - padRight}
                      y2={yPos}
                      stroke="currentColor"
                      strokeDasharray={tickVal === 0 ? undefined : '4 4'}
                      className={
                        tickVal === 0
                          ? 'text-slate-200 dark:text-slate-700'
                          : 'text-slate-200/75 dark:text-slate-800'
                      }
                    />
                    <text
                      x={padLeft - 8}
                      y={yPos + 4}
                      textAnchor="end"
                      className="fill-slate-400 font-mono text-[10px] tabular-nums dark:fill-slate-500"
                    >
                      {tickLabel}
                    </text>
                  </g>
                );
              })}

              {/* Warm Amber Active Drop-Line (matching screenshot marker) */}
              {(() => {
                const focusKey = hoveredDateKey ?? selectedDateKey;
                const focusNode = plottedNodes.find((n) => n.dateKey === focusKey);
                if (!focusNode) return null;
                return (
                  <line
                    x1={focusNode.x}
                    y1={focusNode.y}
                    x2={focusNode.x}
                    y2={padTop + plotHeight}
                    stroke="#E08E26"
                    strokeWidth="1.5"
                    strokeDasharray="3 3"
                    opacity="0.8"
                  />
                );
              })()}

              {areaPath && <path d={areaPath} fill="url(#oceanLineAreaGradient)" />}

              {linePath && (
                <motion.path
                  key={`${chartMetric}-${chartSpan}-${chartPoints.length}`}
                  d={linePath}
                  fill="none"
                  stroke="#0E4E7B"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  initial={{ pathLength: 0.2, opacity: 0.7 }}
                  animate={{ pathLength: 1, opacity: 1 }}
                  transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
                />
              )}

              {plottedNodes.map((node, index) => {
                const isSelected = node.dateKey === selectedDateKey;
                const isHovered = node.dateKey === hoveredDateKey;
                const totalPts = plottedNodes.length;
                const labelStep = totalPts > 18 ? Math.ceil(totalPts / 8) : totalPts > 10 ? 2 : 1;
                const showXAxisLabel =
                  index === 0 || index === totalPts - 1 || index % labelStep === 0 || isSelected;
                const showValueAbove = totalPts <= 10 || isSelected || isHovered;

                const parsed = parseDateKey(node.dateKey);
                const xLabel =
                  totalPts <= 7
                    ? `${parsed.toLocaleDateString('en-US', { weekday: 'short' })} ${parsed.getDate()}`
                    : parsed.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

                const pointValueText =
                  chartMetric === 'learning'
                    ? `${node.learningVal}%`
                    : chartMetric === 'time'
                    ? node.secs > 0
                      ? formatShortHoursMinutes(node.secs)
                      : '0m'
                    : String(node.doneVal);

                return (
                  <g
                    key={node.dateKey}
                    className="cursor-pointer"
                    onClick={() => onSelectDateKey(node.dateKey)}
                    onMouseEnter={() => setHoveredDateKey(node.dateKey)}
                    onMouseLeave={() => setHoveredDateKey(null)}
                  >
                    <circle cx={node.x} cy={node.y} r="16" fill="transparent" />

                    {/* Continuous pulsing halo on active/selected node */}
                    {isSelected && (
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r="8"
                        fill="#E08E26"
                        className="animate-ambient-beacon"
                      />
                    )}

                    <circle
                      cx={node.x}
                      cy={node.y}
                      r={isSelected || isHovered ? 4.8 : totalPts > 18 ? 3 : 3.75}
                      fill={isSelected ? '#FFFFFF' : '#FFFFFF'}
                      stroke={isSelected || isHovered ? '#E08E26' : '#0E4E7B'}
                      strokeWidth="2.4"
                      className="dark:fill-slate-900"
                    />

                    {showValueAbove && (
                      <text
                        x={node.x}
                        y={Math.max(12, node.y - 11)}
                        textAnchor="middle"
                        className={`font-mono text-[10px] tabular-nums ${
                          isSelected || isHovered
                            ? 'fill-[#D97706] font-bold'
                            : 'fill-slate-600 font-medium dark:fill-slate-300'
                        }`}
                      >
                        {pointValueText}
                      </text>
                    )}

                    {showXAxisLabel && (
                      <text
                        x={node.x}
                        y={svgHeight - 8}
                        textAnchor="middle"
                        className={`font-mono text-[10px] tabular-nums ${
                          isSelected
                            ? 'fill-[#0E4E7B] font-bold dark:fill-sky-300'
                            : node.dateKey === todayKey
                            ? 'fill-slate-800 font-semibold dark:fill-slate-200'
                            : 'fill-slate-500 dark:fill-slate-400'
                        }`}
                      >
                        {xLabel}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
        </section>

        {/* Bold Deep Ocean-Blue Split Highlight Block (matching "50%+ / 50%+" card) */}
        <section className="relative flex flex-col justify-between overflow-hidden rounded-2xl bg-[#0E4E7B] p-6 text-white shadow-[0_14px_30px_-10px_rgba(14,78,123,0.55)] lg:col-span-4">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/10 to-transparent animate-ambient-sheen"
          />

          <div className="relative z-10 flex items-center justify-between gap-4 pb-5 border-b border-white/15">
            <div>
              <p className="font-mono text-3xl font-bold tabular-nums">{adjustedRate}%</p>
              <p className="mt-1 text-xs text-sky-100">
                Tasks completed ({positiveDone}/{effectiveDenominator})
              </p>
            </div>
            {/* Animated Equalizer Bars Motif */}
            <div className="flex items-end gap-1 h-9" aria-hidden="true">
              {[0.5, 0.9, 0.65, 1].map((h, i) => (
                <motion.span
                  key={i}
                  animate={{ scaleY: [h * 0.6, h, h * 0.7] }}
                  transition={{ duration: 2.1, repeat: Infinity, delay: i * 0.25, ease: 'easeInOut' }}
                  className="w-1.5 h-full origin-bottom rounded-full bg-white/85"
                />
              ))}
            </div>
          </div>

          <div className="relative z-10 flex items-center justify-between gap-4 pt-5">
            <div>
              <p className="font-mono text-3xl font-bold tabular-nums">
                {perfSummary.ratedCount > 0 ? `${perfSummary.averageScore}%` : '—'}
              </p>
              <p className="mt-1 text-xs text-sky-100">
                {perfSummary.ratedCount > 0
                  ? `${perfSummary.counts.good + perfSummary.counts.excellent} tasks learned deeply`
                  : 'Rate tasks to track learning'}
              </p>
            </div>
            <div className="flex items-end gap-1 h-9" aria-hidden="true">
              {[0.4, 0.75, 1, 0.6].map((h, i) => (
                <motion.span
                  key={i}
                  animate={{ scaleY: [h * 0.65, h, h * 0.55] }}
                  transition={{ duration: 2.3, repeat: Infinity, delay: i * 0.3, ease: 'easeInOut' }}
                  className="w-1.5 h-full origin-bottom rounded-full bg-sky-200/80"
                />
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Bottom Row: 7-Day Vertical Bars & Pace (6 cols) + Learning & Task Quality Breakdown (6 cols) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* 7-Day Vertical Bars + Pace Stats */}
        <section className="rounded-2xl border border-slate-200/90 bg-white p-5 lg:col-span-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                Weekly Time &amp; Pace
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Avg {formatShortHoursMinutes(selectedAvgSeconds)}/task vs{' '}
                {formatShortHoursMinutes(prevAvgSeconds)}/task on {prevLabel}
              </p>
            </div>

            {prevTotalSeconds > 0 && (
              <span
                className={`inline-flex items-center gap-1 font-mono text-xs font-semibold tabular-nums ${
                  diffVsPrevSeconds < 0
                    ? 'text-amber-700 dark:text-amber-400'
                    : diffVsPrevSeconds > 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {diffVsPrevSeconds < 0 ? (
                  <ArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" />
                ) : diffVsPrevSeconds > 0 ? (
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {pctVsPrev > 0 ? `+${pctVsPrev}%` : `${pctVsPrev}%`}
              </span>
            )}
          </div>

          <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-12 sm:items-end">
            {/* 7-Day Slim Capsule Bars */}
            <div className="flex items-end justify-between gap-2 sm:col-span-7">
              {last7Bars.map((bar) => {
                const heightPct =
                  bar.secs > 0 ? Math.max(10, Math.round((bar.secs / max7Seconds) * 100)) : 4;
                const isActiveBar = bar.dateKey === selectedDateKey;
                return (
                  <button
                    key={bar.dateKey}
                    type="button"
                    onClick={() => onSelectDateKey(bar.dateKey)}
                    title={`${formatReadableDate(bar.dateKey, todayKey)}: ${formatShortHoursMinutes(
                      bar.secs
                    )}`}
                    className="group flex flex-1 flex-col items-center gap-2 focus:outline-none"
                  >
                    <div className="relative flex h-28 w-3 items-end overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <motion.div
                        initial={false}
                        animate={{ height: `${heightPct}%` }}
                        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                        className={`w-full rounded-full transition-colors ${
                          isActiveBar
                            ? 'bg-gradient-to-t from-[#0E4E7B] to-[#38BDF8]'
                            : 'bg-[#0E4E7B]/85 group-hover:bg-[#135D90]'
                        }`}
                      />
                    </div>
                    <span
                      className={`font-mono text-[10px] ${
                        isActiveBar
                          ? 'font-bold text-[#0E4E7B] dark:text-sky-300'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {bar.weekday}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Compact Pace Comparison Side Metrics */}
            <div className="space-y-3 border-t border-slate-100 pt-3 sm:col-span-5 sm:border-t-0 sm:border-l sm:pl-4 sm:pt-0 dark:border-slate-800">
              <div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">{selectedLabel}</p>
                <p className="font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-slate-50">
                  {formatShortHoursMinutes(totalTrackedSelectedSeconds)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">{prevLabel}</p>
                <p className="font-mono text-sm font-semibold tabular-nums text-slate-700 dark:text-slate-300">
                  {formatShortHoursMinutes(prevTotalSeconds)}
                </p>
              </div>
              {prevTotalSeconds > 0 && (
                <div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                    <span>vs {prevLabel}</span>
                    <span className="font-mono tabular-nums">{progressToPrevPct}%</span>
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <motion.div
                      initial={false}
                      animate={{ width: `${progressToPrevPct}%` }}
                      transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                      className={`h-full rounded-full ${
                        diffVsPrevSeconds < 0 ? 'bg-amber-500' : 'bg-[#0E4E7B]'
                      }`}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Learning & Effort Quality Breakdown + Activity Time */}
        <section className="rounded-2xl border border-slate-200/90 bg-white p-5 lg:col-span-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#0E4E7B] dark:text-sky-400" aria-hidden="true" />
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                Effort &amp; Learning Quality ({selectedLabel})
              </h2>
            </div>
            <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold tabular-nums text-[#0E4E7B] dark:text-sky-300">
              <Flame className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
              {perfSummary.ratedCount}/{total} rated
            </span>
          </div>

          {/* 4-Level Effort Distribution */}
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[...PERFORMANCE_OPTIONS].reverse().map((opt) => {
              const count = perfSummary.counts[opt.value];
              const pct =
                perfSummary.ratedCount > 0
                  ? Math.round((count / perfSummary.ratedCount) * 100)
                  : 0;
              return (
                <div
                  key={opt.value}
                  className="rounded-xl bg-slate-50 px-3 py-2.5 dark:bg-slate-800/70"
                >
                  <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300 truncate">
                    {opt.shortLabel}
                  </p>
                  <p className="mt-1 font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-slate-50">
                    {count}
                  </p>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                    <motion.div
                      initial={false}
                      animate={{ width: `${pct}%` }}
                      transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                      style={{ backgroundColor: opt.barColor }}
                      className="h-full rounded-full"
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Top Time-Tracked Activities */}
          <div className="mt-4 border-t border-slate-100 pt-3 dark:border-slate-800">
            {visibleTaskBreakdown.length === 0 ? (
              <p className="py-2 text-xs text-slate-500 dark:text-slate-400">
                {tasks.length === 0
                  ? `No activities logged for ${selectedLabel} yet.`
                  : 'Start a timer or enable "Assume 0m for untracked" to see activity timing.'}
              </p>
            ) : (
              <div className="max-h-28 space-y-2 overflow-y-auto pr-1">
                {visibleTaskBreakdown.slice(0, 5).map((task) => (
                  <div
                    key={task.id}
                    className="flex items-center justify-between gap-3 text-xs"
                  >
                    <span
                      className={`truncate font-medium text-slate-700 dark:text-slate-200 ${
                        privacyBlur ? 'blur-[4px] select-none' : ''
                      }`}
                    >
                      {task.title}
                    </span>
                    <span className="shrink-0 font-mono font-semibold tabular-nums text-slate-800 dark:text-slate-100">
                      {(task.timeSpentSeconds ?? 0) > 0
                        ? formatShortHoursMinutes(task.timeSpentSeconds)
                        : '0m'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
