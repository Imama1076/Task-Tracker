import { useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  ListTodo,
  Plus,
  Target,
} from 'lucide-react';
import {
  DailyHistoryEntry,
  StatusFilter,
  UnifiedTaskView,
  WeeklyGoal,
} from '../types/tracker';
import {
  formatDateRangeLabel,
  formatReadableDate,
  getRecentDateKeys,
  parseDateKey,
  shiftDateKey,
} from '../utils/date';
import { computePerformanceSummary, formatShortHoursMinutes } from '../utils/storage';

interface DashboardOverviewProps {
  todayKey: string;
  selectedDateKey: string;
  tasks: UnifiedTaskView[];
  goals: WeeklyGoal[];
  historyByDate: Record<string, DailyHistoryEntry>;
  selectedDayFocusSeconds: number;
  activeTimerTaskTitle?: string;
  privacyBlur?: boolean;
  onSelectDateKey: (dateKey: string) => void;
  onOpenTasksTab: () => void;
  onOpenTasksWithStatus: (status: StatusFilter) => void;
  onOpenCalendarTab: () => void;
  onOpenGoalsTab: () => void;
  onOpenHistoryTab: () => void;
  onOpenNewTask: () => void;
}

interface MiniRingProps {
  pct: number;
  strokeColor: string;
  label: string;
}

function MiniProgressRing({ pct, strokeColor, label }: MiniRingProps) {
  const clamped = Math.min(100, Math.max(0, pct));
  const r = 17;
  const circumference = 2 * Math.PI * r;
  const offset = circumference * (1 - clamped / 100);
  return (
    <div
      className="relative flex h-11 w-11 shrink-0 items-center justify-center"
      role="img"
      aria-label={`${label}: ${clamped}%`}
    >
      <svg viewBox="0 0 42 42" className="h-full w-full -rotate-90">
        <circle
          cx="21"
          cy="21"
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth="3.8"
          className="text-slate-200/90 dark:text-slate-800"
        />
        <motion.circle
          cx="21"
          cy="21"
          r={r}
          fill="none"
          stroke={strokeColor}
          strokeWidth="3.8"
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
        />
      </svg>
      <span className="absolute font-mono text-[10px] font-semibold tabular-nums text-slate-800 dark:text-slate-100">
        {clamped}%
      </span>
    </div>
  );
}

/** Smooth cubic bezier SVG path generator (Tasky.io style curve) */
function buildSmoothPath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const curr = points[i];
    const next = points[i + 1];
    const cpx = (curr.x + next.x) / 2;
    d += ` C ${cpx.toFixed(1)} ${curr.y.toFixed(1)}, ${cpx.toFixed(1)} ${next.y.toFixed(1)}, ${next.x.toFixed(1)} ${next.y.toFixed(1)}`;
  }
  return d;
}

export function DashboardOverview({
  todayKey,
  selectedDateKey,
  tasks,
  goals,
  historyByDate,
  selectedDayFocusSeconds,
  activeTimerTaskTitle,
  privacyBlur = false,
  onSelectDateKey,
  onOpenTasksTab,
  onOpenTasksWithStatus,
  onOpenCalendarTab,
  onOpenGoalsTab,
  onOpenHistoryTab,
  onOpenNewTask,
}: DashboardOverviewProps) {
  const [chartSpan, setChartSpan] = useState<'all' | 7 | 14>(7);
  const [chartMetric, setChartMetric] = useState<'time' | 'tasks' | 'learning'>('time');
  const [hoveredDateKey, setHoveredDateKey] = useState<string | null>(null);

  const isViewingToday = selectedDateKey === todayKey;
  const yesterdayKey = shiftDateKey(todayKey, -1);

  const total = tasks.length;
  const completed = tasks.filter((t) => t.status === 'completed').length;
  const alternative = tasks.filter((t) => t.status === 'alternative').length;
  const skipped = tasks.filter((t) => t.status === 'skipped').length;
  const clientDeferred = tasks.filter((t) => t.status === 'client_deferred').length;
  const pendingCount = tasks.filter((t) => t.status === 'active').length;
  const adjustedCount = skipped + clientDeferred;
  const positiveDone = completed + alternative;

  const highCount = tasks.filter((t) => t.priority === 'high').length;
  const mediumCount = tasks.filter((t) => t.priority === 'medium').length;
  const lowCount = tasks.filter((t) => t.priority === 'low').length;

  const taskSecondsSum = tasks.reduce((sum, t) => sum + (t.timeSpentSeconds ?? 0), 0);
  const totalTrackedSelectedSeconds = Math.max(taskSecondsSum, selectedDayFocusSeconds);
  const timedTasksCount = tasks.filter((t) => (t.timeSpentSeconds ?? 0) > 0).length;

  const effectiveDenominator = Math.max(0, total - clientDeferred);
  const adjustedRate =
    effectiveDenominator > 0
      ? Math.round((positiveDone / effectiveDenominator) * 100)
      : total > 0 && clientDeferred === total
      ? 100
      : 0;

  const doneSharePct = total > 0 ? Math.round((positiveDone / total) * 100) : 0;
  const pendingSharePct = total > 0 ? Math.round((pendingCount / total) * 100) : 0;
  const adjustedSharePct = total > 0 ? Math.round((adjustedCount / total) * 100) : 0;

  const perfSummary = computePerformanceSummary(tasks);
  const selectedLabel = formatReadableDate(selectedDateKey, todayKey);

  // Timeline curve data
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

  const allTimelineKeys: string[] = (() => {
    const earliest = activeRecordedKeys[0];
    if (!earliest || earliest === todayKey) {
      return getRecentDateKeys(7, todayKey);
    }
    const span: string[] = [];
    let cursor = earliest;
    let guard = 0;
    while (cursor <= todayKey && guard < 180) {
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
    const doneVal = isSelected
      ? positiveDone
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
      doneVal,
      learningVal,
      val:
        chartMetric === 'time'
          ? secs / 60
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
      ? rawMaxChartVal <= 30
        ? 30
        : rawMaxChartVal <= 60
        ? 60
        : rawMaxChartVal <= 120
        ? 120
        : Math.ceil(rawMaxChartVal / 60) * 60
      : Math.max(4, Math.ceil(rawMaxChartVal / 2) * 2);

  const yTicks =
    chartMetric === 'learning' ? [0, 50, 100] : [0, yAxisMax / 2, yAxisMax];

  const svgWidth = 640;
  const svgHeight = 186;
  const padLeft = 44;
  const padRight = 18;
  const padTop = 26;
  const padBottom = 26;
  const plotWidth = svgWidth - padLeft - padRight;
  const plotHeight = svgHeight - padTop - padBottom;

  const plottedNodes = chartPoints.map((pt, idx) => {
    const x =
      chartPoints.length <= 1
        ? padLeft + plotWidth / 2
        : padLeft + (idx / (chartPoints.length - 1)) * plotWidth;
    const ratio = yAxisMax > 0 ? Math.min(1, pt.val / yAxisMax) : 0;
    const y = padTop + plotHeight - ratio * plotHeight;
    return { ...pt, x, y, idx };
  });

  const linePath = buildSmoothPath(plottedNodes);
  const areaPath =
    plottedNodes.length > 0
      ? `${linePath} L ${plottedNodes[plottedNodes.length - 1].x.toFixed(1)} ${(
          padTop + plotHeight
        ).toFixed(1)} L ${plottedNodes[0].x.toFixed(1)} ${(padTop + plotHeight).toFixed(1)} Z`
      : '';

  const activeNode = plottedNodes.find(
    (n) => n.dateKey === (hoveredDateKey ?? selectedDateKey)
  );

  // Ongoing goals (top 3 soonest) rendered as Taskz-inspired bold capsule bars
  const ongoingGoals = [...goals]
    .filter((g) => g.status === 'active')
    .sort((a, b) => {
      const aEnd = a.endDate ?? shiftDateKey(a.weekStart, 6);
      const bEnd = b.endDate ?? shiftDateKey(b.weekStart, 6);
      return aEnd.localeCompare(bEnd);
    })
    .slice(0, 3);

  const getRemainingLabel = (goal: WeeklyGoal): { label: string; isUrgent: boolean } => {
    const endKey = goal.endDate ?? shiftDateKey(goal.weekStart, 6);
    const diffDays = Math.round(
      (parseDateKey(endKey).getTime() - parseDateKey(todayKey).getTime()) / 86400000
    );
    if (diffDays < 0) return { label: 'Ended', isUrgent: true };
    if (diffDays === 0) return { label: 'Last day', isUrgent: true };
    return { label: `${diffDays}d left`, isUrgent: diffDays <= 2 };
  };

  // Real follow-ups (max 3)
  const attentionTasks = tasks
    .filter(
      (t) =>
        t.status === 'skipped' ||
        t.status === 'client_deferred' ||
        t.status === 'alternative' ||
        (t.status === 'active' && t.priority === 'high')
    )
    .sort((a, b) => {
      const rank = (s: UnifiedTaskView['status']) =>
        s === 'skipped' ? 0 : s === 'client_deferred' ? 1 : s === 'alternative' ? 2 : 3;
      return rank(a.status) - rank(b.status);
    })
    .slice(0, 3);

  const GOAL_BAR_STYLES = [
    {
      track: 'bg-sky-100/85 dark:bg-sky-950/50',
      fill: 'bg-[#0E4E7B] dark:bg-sky-600',
      text: 'text-[#0E4E7B] dark:text-sky-300',
    },
    {
      track: 'bg-emerald-100/75 dark:bg-emerald-950/45',
      fill: 'bg-emerald-600 dark:bg-emerald-600',
      text: 'text-emerald-700 dark:text-emerald-300',
    },
    {
      track: 'bg-amber-100/80 dark:bg-amber-950/45',
      fill: 'bg-amber-500 dark:bg-amber-500',
      text: 'text-amber-700 dark:text-amber-300',
    },
  ];

  const activeNodeText = activeNode
    ? chartMetric === 'learning'
      ? `${activeNode.learningVal}%`
      : chartMetric === 'tasks'
      ? `${activeNode.doneVal} done`
      : activeNode.secs > 0
      ? formatShortHoursMinutes(activeNode.secs)
      : '0m'
    : '';

  return (
    <div className="space-y-4">
      {/* Compact Day Switcher & Primary Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200/80 pb-3 dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-0.5 rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => onSelectDateKey(shiftDateKey(selectedDateKey, -1))}
              title="Previous day"
              aria-label="Previous day"
              className="rounded-md p-1.5 text-slate-600 transition-colors hover:bg-white hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-900"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onSelectDateKey(yesterdayKey)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                selectedDateKey === yesterdayKey
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
              }`}
            >
              Yesterday
            </button>
            <button
              type="button"
              onClick={() => onSelectDateKey(todayKey)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                isViewingToday
                  ? 'bg-[#0E4E7B] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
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
              className="rounded-md p-1.5 text-slate-600 transition-colors hover:bg-white hover:text-slate-900 disabled:opacity-35 dark:text-slate-300 dark:hover:bg-slate-900"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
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
              aria-label="Select date"
              className="bg-transparent font-mono text-xs text-slate-800 focus:outline-none dark:text-slate-100"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {activeTimerTaskTitle && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0E4E7B] dark:text-sky-300">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              <span
                className={`max-w-[160px] truncate ${privacyBlur ? 'blur-[4px] select-none' : ''}`}
              >
                {activeTimerTaskTitle}
              </span>
            </span>
          )}

          <button
            type="button"
            onClick={onOpenCalendarTab}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-[#0E4E7B]/40 hover:text-[#0E4E7B] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:text-sky-300 whitespace-nowrap"
          >
            <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Calendar</span>
          </button>

          <button
            type="button"
            onClick={onOpenNewTask}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0E4E7B] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#135D90] active:scale-[0.98] whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add Task</span>
          </button>
        </div>
      </div>

      {/* Row 1: 4 Clean Jira-style KPI cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => onOpenTasksWithStatus('all')}
          className="flex flex-col justify-between rounded-[6px] border border-[#DFE1E6] bg-white p-4 text-left transition-colors hover:border-[#0C66E4]/45 dark:border-[#2C333A] dark:bg-[#22272B] dark:hover:border-[#579DFF]/50"
        >
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-[4px] bg-[#F1F2F4] text-[#44546F] dark:bg-[#2C333A] dark:text-[#9FADBC]">
              <ListTodo className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="text-xs font-semibold text-[#44546F] dark:text-[#9FADBC]">
              Total Tasks
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <p className="font-mono text-2xl font-bold tabular-nums text-[#172B4D] dark:text-[#DEE4EA]">
              {total}
            </p>
            <span className="text-[11px] text-[#626F86] dark:text-[#8C9BAB]">{selectedLabel}</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onOpenTasksWithStatus('completed')}
          className="flex flex-col justify-between rounded-[6px] border border-[#DFE1E6] bg-white p-4 text-left transition-colors hover:border-[#1F845A]/45 dark:border-[#2C333A] dark:bg-[#22272B] dark:hover:border-emerald-500/50"
        >
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-[4px] bg-[#DCFFF1] text-[#1F845A] dark:bg-emerald-950/60 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="text-xs font-semibold text-[#44546F] dark:text-[#9FADBC]">
              Completed
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <p className="font-mono text-2xl font-bold tabular-nums text-[#172B4D] dark:text-[#DEE4EA]">
              {positiveDone}
            </p>
            <span className="font-mono text-[11px] font-semibold tabular-nums text-[#1F845A] dark:text-emerald-400">
              {adjustedRate}% target
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onOpenTasksWithStatus('active')}
          className="flex flex-col justify-between rounded-[6px] border border-[#DFE1E6] bg-white p-4 text-left transition-colors hover:border-[#E08E26]/55 dark:border-[#2C333A] dark:bg-[#22272B] dark:hover:border-amber-500/50"
        >
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-[4px] bg-[#FFF7D6] text-[#974F0C] dark:bg-amber-950/55 dark:text-amber-300">
              <AlertCircle className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="text-xs font-semibold text-[#44546F] dark:text-[#9FADBC]">
              To Do
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <p className="font-mono text-2xl font-bold tabular-nums text-[#172B4D] dark:text-[#DEE4EA]">
              {pendingCount}
            </p>
            <span className="text-[11px] text-[#626F86] dark:text-[#8C9BAB]">
              {adjustedCount > 0 ? `${adjustedCount} adjusted` : 'remaining'}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenTasksTab}
          className="flex flex-col justify-between rounded-[6px] border border-[#0C66E4]/30 bg-[#E9F2FF] p-4 text-left transition-colors hover:border-[#0C66E4]/60 dark:border-[#579DFF]/35 dark:bg-[#1C2B41]"
        >
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-[4px] bg-[#0C66E4] text-white dark:bg-[#579DFF] dark:text-[#1D2125]">
              <Clock className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="text-xs font-semibold text-[#0C66E4] dark:text-[#85B8FF]">
              Focus Time
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <p className="font-mono text-2xl font-bold tabular-nums text-[#09326C] dark:text-white">
              {totalTrackedSelectedSeconds > 0
                ? formatShortHoursMinutes(totalTrackedSelectedSeconds)
                : '0m'}
            </p>
            <span className="text-[11px] text-[#0C66E4]/80 dark:text-[#85B8FF]/80">
              {timedTasksCount > 0 ? `${timedTasksCount} timed` : 'start timer'}
            </span>
          </div>
        </button>
      </div>

      {/* Row 2: Priority Breakdown + Smooth Focus Curve (8 cols) | Status Overview Mini-Rings (4 cols) */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12 lg:items-stretch">
        <section className="rounded-[6px] border border-[#DFE1E6] bg-white p-5 lg:col-span-8 dark:border-[#2C333A] dark:bg-[#22272B]">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                {chartMetric === 'time'
                  ? 'Focus Time Trend'
                  : chartMetric === 'tasks'
                  ? 'Completed Tasks Trend'
                  : 'Learning Score Trend'}
              </h2>
              {/* Taskbito-inspired inline Priority Breakdown counters */}
              <div className="mt-1.5 flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <Flag className="h-3 w-3 text-rose-600 dark:text-rose-400" aria-hidden="true" />
                  <strong className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {highCount}
                  </strong>
                  <span>High</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Flag className="h-3 w-3 text-amber-500" aria-hidden="true" />
                  <strong className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {mediumCount}
                  </strong>
                  <span>Medium</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Flag className="h-3 w-3 text-[#0E4E7B] dark:text-sky-400" aria-hidden="true" />
                  <strong className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {lowCount}
                  </strong>
                  <span>Low</span>
                </span>
              </div>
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
                    className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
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
                {([7, 14, 'all'] as const).map((span) => (
                  <button
                    key={String(span)}
                    type="button"
                    onClick={() => setChartSpan(span)}
                    className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                      chartSpan === span
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
                    }`}
                  >
                    {span === 'all' ? 'All' : `${span}d`}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={onOpenHistoryTab}
                className="text-[11px] font-semibold text-[#0E4E7B] hover:underline dark:text-sky-400 whitespace-nowrap"
              >
                Full Report
              </button>
            </div>
          </div>

          <div className="mt-3 w-full">
            <svg
              viewBox={`0 0 ${svgWidth} ${svgHeight}`}
              role="img"
              aria-label="Smooth daily timeline trend chart"
              className="h-44 w-full overflow-visible"
            >
              <defs>
                <linearGradient id="smoothOceanFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0C66E4" stopOpacity="0.16" />
                  <stop offset="100%" stopColor="#0C66E4" stopOpacity="0.01" />
                </linearGradient>
              </defs>

              {yTicks.map((tickVal) => {
                const ratio = yAxisMax > 0 ? tickVal / yAxisMax : 0;
                const yPos = padTop + plotHeight - ratio * plotHeight;
                const label =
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
                      {label}
                    </text>
                  </g>
                );
              })}

              {/* Tasky.io amber active drop-line */}
              {activeNode && (
                <line
                  x1={activeNode.x}
                  y1={activeNode.y}
                  x2={activeNode.x}
                  y2={padTop + plotHeight}
                  stroke="#E08E26"
                  strokeWidth="1.5"
                  strokeDasharray="3 3"
                  opacity="0.75"
                />
              )}

              {areaPath && <path d={areaPath} fill="url(#smoothOceanFill)" />}
              {linePath && (
                <motion.path
                  key={`${chartMetric}-${chartSpan}-${chartPoints.length}`}
                  d={linePath}
                  fill="none"
                  stroke="#0C66E4"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  initial={{ pathLength: 0.2, opacity: 0.7 }}
                  animate={{ pathLength: 1, opacity: 1 }}
                  transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
                />
              )}

              {plottedNodes.map((node, index) => {
                const isSelected = node.dateKey === selectedDateKey;
                const isHovered = node.dateKey === hoveredDateKey;
                const totalPts = plottedNodes.length;
                const step = totalPts > 14 ? Math.ceil(totalPts / 7) : totalPts > 8 ? 2 : 1;
                const showLabel =
                  index === 0 || index === totalPts - 1 || index % step === 0 || isSelected;
                const parsed = parseDateKey(node.dateKey);
                const xLabel = parsed.toLocaleDateString('en-US', {
                  month: 'short',
                  day: 'numeric',
                });

                return (
                  <g
                    key={node.dateKey}
                    className="cursor-pointer"
                    onClick={() => onSelectDateKey(node.dateKey)}
                    onMouseEnter={() => setHoveredDateKey(node.dateKey)}
                    onMouseLeave={() => setHoveredDateKey(null)}
                  >
                    <circle cx={node.x} cy={node.y} r="14" fill="transparent" />
                    <circle
                      cx={node.x}
                      cy={node.y}
                      r={isSelected || isHovered ? 4.8 : 3.2}
                      fill="#FFFFFF"
                      stroke={isSelected || isHovered ? '#E08E26' : '#0E4E7B'}
                      strokeWidth="2.4"
                      className="dark:fill-slate-900"
                    />
                    {showLabel && (
                      <text
                        x={node.x}
                        y={svgHeight - 6}
                        textAnchor="middle"
                        className={`font-mono text-[10px] ${
                          isSelected
                            ? 'fill-[#0E4E7B] font-bold dark:fill-sky-300'
                            : 'fill-slate-500 dark:fill-slate-400'
                        }`}
                      >
                        {xLabel}
                      </text>
                    )}
                  </g>
                );
              })}

              {/* Floating readout label above active/hovered point */}
              {activeNode && (
                <text
                  x={activeNode.x}
                  y={Math.max(12, activeNode.y - 10)}
                  textAnchor="middle"
                  className="fill-[#0E4E7B] font-mono text-[11px] font-bold tabular-nums dark:fill-sky-300"
                >
                  {activeNodeText}
                </text>
              )}
            </svg>
          </div>
        </section>

        {/* Taskbito + Taskz Status Overview Panel with 3 live SVG circular progress rings */}
        <section className="flex flex-col justify-between rounded-[6px] border border-[#DFE1E6] bg-white p-5 lg:col-span-4 dark:border-[#2C333A] dark:bg-[#22272B]">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                Status Overview
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {selectedLabel} · {total} total
              </p>
            </div>
            {perfSummary.ratedCount > 0 && (
              <span className="font-mono text-[11px] font-semibold tabular-nums text-[#0E4E7B] dark:text-sky-300">
                {perfSummary.averageScore}% depth
              </span>
            )}
          </div>

          <div className="my-3 space-y-2.5">
            <button
              type="button"
              onClick={() => onOpenTasksWithStatus('completed')}
              className="flex w-full items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/60 px-3.5 py-2.5 text-left transition-colors hover:border-[#0E4E7B]/40 hover:bg-sky-50/50 dark:border-slate-800 dark:bg-slate-950/60 dark:hover:bg-sky-950/25"
            >
              <div>
                <p className="font-display text-xs font-bold text-slate-900 dark:text-slate-100">
                  Completed
                </p>
                <p className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                  {positiveDone} {positiveDone === 1 ? 'task' : 'tasks'}
                </p>
              </div>
              <MiniProgressRing
                pct={doneSharePct}
                strokeColor="#0E4E7B"
                label="Completed tasks share"
              />
            </button>

            <button
              type="button"
              onClick={() => onOpenTasksWithStatus('active')}
              className="flex w-full items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/60 px-3.5 py-2.5 text-left transition-colors hover:border-amber-400/50 hover:bg-amber-50/40 dark:border-slate-800 dark:bg-slate-950/60 dark:hover:bg-amber-950/20"
            >
              <div>
                <p className="font-display text-xs font-bold text-slate-900 dark:text-slate-100">
                  Pending
                </p>
                <p className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                  {pendingCount} {pendingCount === 1 ? 'task' : 'tasks'}
                </p>
              </div>
              <MiniProgressRing
                pct={pendingSharePct}
                strokeColor="#E08E26"
                label="Pending tasks share"
              />
            </button>

            <button
              type="button"
              onClick={() =>
                onOpenTasksWithStatus(skipped >= clientDeferred ? 'skipped' : 'client_deferred')
              }
              className="flex w-full items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/60 px-3.5 py-2.5 text-left transition-colors hover:border-emerald-400/50 hover:bg-emerald-50/40 dark:border-slate-800 dark:bg-slate-950/60 dark:hover:bg-emerald-950/20"
            >
              <div>
                <p className="font-display text-xs font-bold text-slate-900 dark:text-slate-100">
                  Adjusted
                </p>
                <p className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                  {adjustedCount} {adjustedCount === 1 ? 'task' : 'tasks'}
                </p>
              </div>
              <MiniProgressRing
                pct={adjustedSharePct}
                strokeColor="#16A34A"
                label="Adjusted tasks share"
              />
            </button>
          </div>
        </section>
      </div>

      {/* Row 3: Taskz-inspired Bold Capsule Goals Progress Bars (7 cols) + Follow-Ups (5 cols) */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
        <section className="rounded-[6px] border border-[#DFE1E6] bg-white p-5 lg:col-span-7 dark:border-[#2C333A] dark:bg-[#22272B]">
          <div className="flex items-center justify-between gap-2">
            <h2 className="inline-flex items-center gap-1.5 font-display text-sm font-bold text-slate-900 dark:text-slate-100">
              <Target className="h-4 w-4 text-[#0E4E7B] dark:text-sky-400" aria-hidden="true" />
              Ongoing Goals
            </h2>
            <button
              type="button"
              onClick={onOpenGoalsTab}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0E4E7B] hover:underline dark:text-sky-400"
            >
              <span>{ongoingGoals.length > 0 ? 'All Goals' : 'Add Goal'}</span>
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>

          {ongoingGoals.length === 0 ? (
            <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
              No active goals yet. Create a custom-duration goal to see live capsule progress bars here.
            </p>
          ) : (
            <div className="mt-3.5 space-y-2.5">
              {ongoingGoals.map((goal, idx) => {
                const startKey = goal.startDate ?? goal.weekStart;
                const endKey = goal.endDate ?? shiftDateKey(goal.weekStart, 6);
                const pct =
                  goal.targetCount > 0
                    ? Math.min(100, Math.round((goal.currentCount / goal.targetCount) * 100))
                    : 0;
                const remaining = getRemainingLabel(goal);
                const palette = GOAL_BAR_STYLES[idx % GOAL_BAR_STYLES.length];
                return (
                  <button
                    key={goal.id}
                    type="button"
                    onClick={onOpenGoalsTab}
                    className={`relative flex h-12 w-full items-center justify-between overflow-hidden rounded-full px-4 text-left transition-transform hover:scale-[1.005] ${palette.track}`}
                  >
                    <motion.div
                      initial={false}
                      animate={{ width: `${Math.max(pct > 0 ? 10 : 0, pct)}%` }}
                      transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                      className={`absolute inset-y-0 left-0 rounded-full opacity-25 ${palette.fill}`}
                    />
                    <div className="relative z-10 min-w-0 pr-3">
                      <p
                        className={`truncate font-display text-xs font-bold text-slate-900 dark:text-white ${
                          privacyBlur ? 'blur-[4px] select-none' : ''
                        }`}
                      >
                        {goal.title}
                      </p>
                      <p className="font-mono text-[10px] text-slate-600 dark:text-slate-300">
                        {formatDateRangeLabel(startKey, endKey)} · {remaining.label} · {goal.currentCount}/{goal.targetCount}
                      </p>
                    </div>
                    <span
                      className={`relative z-10 shrink-0 font-mono text-xs font-bold tabular-nums ${palette.text}`}
                    >
                      {pct}%
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <section className="rounded-[6px] border border-[#DFE1E6] bg-white p-5 lg:col-span-5 dark:border-[#2C333A] dark:bg-[#22272B]">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
              Follow-Ups
            </h2>
            <button
              type="button"
              onClick={onOpenTasksTab}
              className="text-xs font-semibold text-[#0E4E7B] hover:underline dark:text-sky-400"
            >
              Daily Tasks
            </button>
          </div>

          {attentionTasks.length === 0 ? (
            <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
              All clear for {selectedLabel} — no skipped, adjusted, or urgent pending tasks.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
              {attentionTasks.map((item) => (
                <li
                  key={item.id}
                  className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p
                      className={`truncate font-display text-xs font-bold text-slate-900 dark:text-slate-100 ${
                        privacyBlur ? 'blur-[4px] select-none' : ''
                      }`}
                    >
                      {item.title}
                    </p>
                    <p
                      className={`line-clamp-1 text-[11px] text-slate-500 dark:text-slate-400 ${
                        privacyBlur ? 'blur-[4px] select-none' : ''
                      }`}
                    >
                      {item.justification || item.alternativeText || 'High-priority pending'}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 text-[11px] font-semibold ${
                      item.status === 'skipped'
                        ? 'text-amber-700 dark:text-amber-400'
                        : item.status === 'client_deferred'
                        ? 'text-[#0E4E7B] dark:text-sky-400'
                        : item.status === 'alternative'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {item.status === 'skipped'
                      ? 'Justified'
                      : item.status === 'client_deferred'
                      ? 'Adjusted'
                      : item.status === 'alternative'
                      ? 'Alt'
                      : 'Urgent'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
