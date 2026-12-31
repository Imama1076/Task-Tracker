import { FormEvent, useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Clock,
  NotebookPen,
  Plus,
  Target,
} from 'lucide-react';
import {
  DailyHistoryEntry,
  DailyNoteEntry,
  DailyReflectionEntry,
  FullDayOverride,
  OneOffTask,
  Priority,
  RecurringDayOverride,
  RecurringTask,
  TaskCategory,
  TaskOutcomeStatus,
  WeeklyGoal,
} from '../types/tracker';
import {
  formatDateRangeLabel,
  formatFullDate,
  getLocalDateKey,
  parseDateKey,
  shiftDateKey,
} from '../utils/date';
import { formatShortHoursMinutes, getEffectiveRecurringTask } from '../utils/storage';
import { getGoalAccent, PRIORITY_COLORS } from '../utils/colors';

type CalendarMode = 'month' | 'week' | 'day';

interface CalendarViewProps {
  todayKey: string;
  todayTasks: {
    id: string;
    title: string;
    status: TaskOutcomeStatus;
    timeSpentSeconds: number;
    priority: Priority;
    category: TaskCategory;
    justification?: string;
    alternativeText?: string;
  }[];
  todayFocusSeconds: number;
  recurringTasks: RecurringTask[];
  oneOffTasks: OneOffTask[];
  overridesByDate: Record<string, Record<string, RecurringDayOverride>>;
  fullDayOverridesByDate?: Record<string, FullDayOverride>;
  historyByDate: Record<string, DailyHistoryEntry>;
  goals: WeeklyGoal[];
  notesByDate: Record<string, DailyNoteEntry>;
  reflectionsByDate: Record<string, DailyReflectionEntry>;
  privacyBlur?: boolean;
  onAddScheduledTask: (payload: {
    title: string;
    priority: Priority;
    category: TaskCategory;
    scheduledDate: string;
  }) => void;
  onOpenDateInTasks: (dateKey: string) => void;
  onOpenNotesTab: () => void;
  onOpenGoalsTab: () => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

interface DayItem {
  id: string;
  title: string;
  status: TaskOutcomeStatus;
  timeSpentSeconds: number;
  priority: Priority;
  category: TaskCategory;
  note?: string;
  isOneOff?: boolean;
}

interface DaySummaryData {
  dateKey: string;
  totalTasks: number;
  doneCount: number;
  rate: number;
  focusSeconds: number;
  scheduledOneOffCount: number;
  goalEndCount: number;
  hasNote: boolean;
  isFuture: boolean;
  isToday: boolean;
  items: DayItem[];
}

interface GoalSpanSegment {
  goal: WeeklyGoal;
  startCol: number; // 1..7
  endCol: number; // 1..7
  lane: number; // 0-based
  startsHere: boolean;
  endsHere: boolean;
  accentHex: string;
}

function buildGoalSpansForWeek(weekDateKeys: string[], goals: WeeklyGoal[]): GoalSpanSegment[] {
  const weekStart = weekDateKeys[0];
  const weekEnd = weekDateKeys[6];
  const overlapping = goals
    .map((goal) => {
      const start = goal.startDate ?? goal.weekStart;
      const end = goal.endDate ?? shiftDateKey(goal.weekStart, 6);
      return { goal, start, end };
    })
    .filter(({ start, end }) => start <= weekEnd && end >= weekStart)
    .sort((a, b) => {
      if (a.start !== b.start) return a.start.localeCompare(b.start);
      return b.end.localeCompare(a.end);
    });

  const laneEnds: number[] = [];
  const segments: GoalSpanSegment[] = [];

  for (const { goal, start, end } of overlapping) {
    const startCol = Math.max(1, weekDateKeys.findIndex((k) => k >= start) + 1 || 1);
    let endCol = 7;
    for (let i = 6; i >= 0; i--) {
      if (weekDateKeys[i] <= end) {
        endCol = i + 1;
        break;
      }
    }
    let lane = laneEnds.findIndex((lastCol) => lastCol < startCol);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(endCol);
    } else {
      laneEnds[lane] = endCol;
    }
    segments.push({
      goal,
      startCol,
      endCol,
      lane,
      startsHere: start >= weekStart,
      endsHere: end <= weekEnd,
      accentHex: getGoalAccent(goal.id).hex,
    });
  }

  return segments;
}

function getWeekStartSunday(dateKey: string): string {
  const d = parseDateKey(dateKey);
  const diff = d.getDay(); // 0 = Sun
  return shiftDateKey(dateKey, -diff);
}

export function CalendarView({
  todayKey,
  todayTasks,
  todayFocusSeconds,
  recurringTasks,
  oneOffTasks,
  overridesByDate,
  fullDayOverridesByDate,
  historyByDate,
  goals,
  notesByDate,
  reflectionsByDate,
  privacyBlur = false,
  onAddScheduledTask,
  onOpenDateInTasks,
  onOpenNotesTab,
  onOpenGoalsTab,
}: CalendarViewProps) {
  const initialDate = parseDateKey(todayKey);
  const [viewMode, setViewMode] = useState<CalendarMode>('month');
  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth());
  const [selectedDateKey, setSelectedDateKey] = useState(todayKey);

  // Inline quick-add task state
  const [newTitle, setNewTitle] = useState('');
  const [newPriority, setNewPriority] = useState<Priority>('medium');
  const [newCategory, setNewCategory] = useState<TaskCategory>('general');

  // Build week rows starting on Sunday (matches reference calendar layout)
  const monthWeeks = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    const startWeekday = firstOfMonth.getDay(); // Sun = 0 .. Sat = 6
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const totalWeeks = Math.ceil((startWeekday + daysInMonth) / 7);

    const weeks: { dateKey: string; dayNumber: number; inMonth: boolean }[][] = [];
    for (let w = 0; w < totalWeeks; w++) {
      const row: { dateKey: string; dayNumber: number; inMonth: boolean }[] = [];
      for (let d = 0; d < 7; d++) {
        const idx = w * 7 + d;
        const cellDate = new Date(viewYear, viewMonth, 1 - startWeekday + idx);
        row.push({
          dateKey: getLocalDateKey(cellDate),
          dayNumber: cellDate.getDate(),
          inMonth: cellDate.getMonth() === viewMonth,
        });
      }
      weeks.push(row);
    }
    return weeks;
  }, [viewYear, viewMonth]);

  const activeWeekKeys = useMemo(() => {
    const start = getWeekStartSunday(selectedDateKey);
    return Array.from({ length: 7 }, (_, i) => shiftDateKey(start, i));
  }, [selectedDateKey]);

  const headerTitle = useMemo(() => {
    if (viewMode === 'month') {
      return new Date(viewYear, viewMonth, 1)
        .toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
        .toUpperCase();
    }
    if (viewMode === 'week') {
      return formatDateRangeLabel(activeWeekKeys[0], activeWeekKeys[6]).toUpperCase();
    }
    return formatFullDate(selectedDateKey).toUpperCase();
  }, [viewMode, viewYear, viewMonth, activeWeekKeys, selectedDateKey]);

  const getDayData = (dateKey: string): DaySummaryData => {
    const isToday = dateKey === todayKey;
    const isFuture = dateKey > todayKey;
    const hasNote = Boolean(
      notesByDate[dateKey]?.content.trim() ||
        reflectionsByDate[dateKey]?.learned.trim() ||
        reflectionsByDate[dateKey]?.didToday.trim()
    );
    const goalEndCount = goals.filter((g) => {
      const endKey = g.endDate ?? shiftDateKey(g.weekStart, 6);
      return endKey === dateKey;
    }).length;

    if (isToday) {
      const done = todayTasks.filter(
        (t) => t.status === 'completed' || t.status === 'alternative'
      ).length;
      const deferred = todayTasks.filter((t) => t.status === 'client_deferred').length;
      const denom = Math.max(0, todayTasks.length - deferred);
      const taskSecs = todayTasks.reduce((s, t) => s + t.timeSpentSeconds, 0);
      const oneOffIds = new Set(
        oneOffTasks.filter((t) => !t.archived && t.scheduledDate <= dateKey).map((t) => t.id)
      );
      return {
        dateKey,
        totalTasks: todayTasks.length,
        doneCount: done,
        rate:
          denom > 0
            ? Math.round((done / denom) * 100)
            : todayTasks.length > 0 && deferred === todayTasks.length
            ? 100
            : 0,
        focusSeconds: Math.max(todayFocusSeconds, taskSecs),
        scheduledOneOffCount: oneOffTasks.filter(
          (t) => !t.archived && t.scheduledDate === dateKey
        ).length,
        goalEndCount,
        hasNote,
        isFuture: false,
        isToday: true,
        items: todayTasks.map((t) => ({
          id: t.id,
          title: t.title,
          status: t.status,
          timeSpentSeconds: t.timeSpentSeconds,
          priority: t.priority,
          category: t.category,
          note: t.justification || t.alternativeText,
          isOneOff: oneOffIds.has(t.id),
        })),
      };
    }

    if (isFuture) {
      const fullOv = fullDayOverridesByDate?.[dateKey];
      const scheduled = oneOffTasks.filter((t) => !t.archived && t.scheduledDate === dateKey);

      if (fullOv && !fullOv.includeDailyTasks) {
        const items: DayItem[] =
          fullOv.mode === 'task'
            ? scheduled
                .filter((t) =>
                  fullOv.taskId ? t.id === fullOv.taskId : t.title === fullOv.content
                )
                .map((t) => ({
                  id: t.id,
                  title: t.title,
                  status: 'active',
                  timeSpentSeconds: 0,
                  priority: t.priority,
                  category: t.category,
                  isOneOff: true,
                }))
            : [];
        return {
          dateKey,
          totalTasks: items.length,
          doneCount: 0,
          rate: 0,
          focusSeconds: 0,
          scheduledOneOffCount: items.length,
          goalEndCount,
          hasNote,
          isFuture: true,
          isToday: false,
          items,
        };
      }

      const effRecurring = recurringTasks
        .map((t) => getEffectiveRecurringTask(t, dateKey, overridesByDate))
        .filter((e) => !e.hiddenForDay);

      const items: DayItem[] = [
        ...scheduled.map((t) => ({
          id: t.id,
          title: t.title,
          status: 'active' as TaskOutcomeStatus,
          timeSpentSeconds: 0,
          priority: t.priority,
          category: t.category,
          isOneOff: true,
        })),
        ...effRecurring.map((e) => ({
          id: e.id,
          title: e.title,
          status: 'active' as TaskOutcomeStatus,
          timeSpentSeconds: 0,
          priority: e.priority,
          category: e.category,
          isOneOff: false,
        })),
      ];

      return {
        dateKey,
        totalTasks: items.length,
        doneCount: 0,
        rate: 0,
        focusSeconds: 0,
        scheduledOneOffCount: scheduled.length,
        goalEndCount,
        hasNote,
        isFuture: true,
        isToday: false,
        items,
      };
    }

    const entry = historyByDate[dateKey];
    const dayOverrides = overridesByDate[dateKey];
    const items: DayItem[] = (entry?.tasks ?? [])
      .filter((t) => !(t.type === 'recurring' && dayOverrides?.[t.id]?.hiddenForDay))
      .map((t) => {
        const ov = t.type === 'recurring' ? dayOverrides?.[t.id] : undefined;
        return {
          id: t.id,
          title: ov?.title ?? t.title,
          status: t.status,
          timeSpentSeconds: t.timeSpentSeconds ?? 0,
          priority: ov?.priority ?? t.priority,
          category: ov?.category ?? t.category,
          note: t.justification || t.alternativeText,
          isOneOff: t.type === 'one-off',
        };
      });
    const taskSecs = items.reduce((s, t) => s + t.timeSpentSeconds, 0);
    const hasDayOverride = Boolean(dayOverrides && Object.keys(dayOverrides).length > 0);
    const doneFromItems = items.filter(
      (t) => t.status === 'completed' || t.status === 'alternative'
    ).length;
    const deferredFromItems = items.filter((t) => t.status === 'client_deferred').length;
    const denom = Math.max(0, items.length - deferredFromItems);
    const rateFromItems =
      denom > 0
        ? Math.round((doneFromItems / denom) * 100)
        : items.length > 0 && deferredFromItems === items.length
        ? 100
        : 0;

    return {
      dateKey,
      totalTasks: hasDayOverride ? items.length : entry?.totalCount ?? items.length,
      doneCount: hasDayOverride
        ? doneFromItems
        : entry
        ? entry.completedCount + entry.alternativeCount
        : 0,
      rate: hasDayOverride ? rateFromItems : entry?.completionRate ?? 0,
      focusSeconds: Math.max(entry?.focusSeconds ?? 0, taskSecs),
      scheduledOneOffCount: oneOffTasks.filter((t) => !t.archived && t.scheduledDate === dateKey)
        .length,
      goalEndCount,
      hasNote,
      isFuture: false,
      isToday: false,
      items,
    };
  };

  const monthSummary = useMemo(() => {
    let activeDays = 0;
    let totalSecs = 0;
    let totalDone = 0;
    for (const row of monthWeeks) {
      for (const cell of row) {
        if (!cell.inMonth) continue;
        const d = getDayData(cell.dateKey);
        if (d.focusSeconds > 0 || d.doneCount > 0) activeDays++;
        totalSecs += d.focusSeconds;
        totalDone += d.doneCount;
      }
    }
    return { activeDays, totalSecs, totalDone };
  }, [monthWeeks, todayTasks, todayFocusSeconds, historyByDate, recurringTasks, oneOffTasks, overridesByDate, fullDayOverridesByDate]);

  const selectedDay = getDayData(selectedDateKey);
  const selectedFullOverride = fullDayOverridesByDate?.[selectedDateKey];
  const selectedGoals = goals.filter((g) => {
    const startKey = g.startDate ?? g.weekStart;
    const endKey = g.endDate ?? shiftDateKey(g.weekStart, 6);
    return selectedDateKey >= startKey && selectedDateKey <= endKey;
  });
  const selectedNote = notesByDate[selectedDateKey]?.content.trim();
  const selectedReflection = reflectionsByDate[selectedDateKey];

  const syncMonthFromKey = (dateKey: string) => {
    const d = parseDateKey(dateKey);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
  };

  const handlePrev = () => {
    if (viewMode === 'month') {
      if (viewMonth === 0) {
        setViewYear((y) => y - 1);
        setViewMonth(11);
      } else {
        setViewMonth((m) => m - 1);
      }
    } else if (viewMode === 'week') {
      const next = shiftDateKey(selectedDateKey, -7);
      setSelectedDateKey(next);
      syncMonthFromKey(next);
    } else {
      const next = shiftDateKey(selectedDateKey, -1);
      setSelectedDateKey(next);
      syncMonthFromKey(next);
    }
  };

  const handleNext = () => {
    if (viewMode === 'month') {
      if (viewMonth === 11) {
        setViewYear((y) => y + 1);
        setViewMonth(0);
      } else {
        setViewMonth((m) => m + 1);
      }
    } else if (viewMode === 'week') {
      const next = shiftDateKey(selectedDateKey, 7);
      setSelectedDateKey(next);
      syncMonthFromKey(next);
    } else {
      const next = shiftDateKey(selectedDateKey, 1);
      setSelectedDateKey(next);
      syncMonthFromKey(next);
    }
  };

  const handleJumpToday = () => {
    syncMonthFromKey(todayKey);
    setSelectedDateKey(todayKey);
  };

  const handleQuickAdd = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newTitle.trim();
    if (!trimmed) return;
    onAddScheduledTask({
      title: trimmed,
      priority: newPriority,
      category: newCategory,
      scheduledDate: selectedDateKey,
    });
    setNewTitle('');
  };

  const activeWeekSpans = useMemo(
    () => buildGoalSpansForWeek(activeWeekKeys, goals),
    [activeWeekKeys, goals]
  );

  const monthLegendBar = (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-4 text-[11px] font-medium text-[#4F647A] dark:text-[#98AFC4]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-5 rounded-[3px] bg-[#0E4E7B]" aria-hidden="true" />
          Goal Timeline
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#2E7D60]" aria-hidden="true" />
          80%+ Done
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#0E4E7B]" aria-hidden="true" />
          40–79% Done
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#C4841D]" aria-hidden="true" />
          Under 40%
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#C2543B]" aria-hidden="true" />
          Missed
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#7D5368]" aria-hidden="true" />
          Override
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#3B7A9E]" aria-hidden="true" />
          Note
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-4 text-[11px] text-[#60758B] dark:text-[#8CA3B8]">
        <span>
          <strong className="font-semibold tabular-nums text-[#12263A] dark:text-white">
            {monthSummary.activeDays}
          </strong>{' '}
          active days
        </span>
        <span>
          <strong className="font-semibold tabular-nums text-[#0E4E7B] dark:text-[#66B2E2]">
            {monthSummary.totalSecs > 0 ? formatShortHoursMinutes(monthSummary.totalSecs) : '0m'}
          </strong>{' '}
          tracked
        </span>
        <span>
          <strong className="font-semibold tabular-nums text-[#2E7D60] dark:text-[#6CC4A2]">
            {monthSummary.totalDone}
          </strong>{' '}
          done
        </span>
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-[#DCE5EE] bg-white p-4 shadow-[0_4px_20px_rgba(14,78,123,0.04)] sm:p-5 dark:border-[#263647] dark:bg-[#1B2632]">
        {/* Top Color Legend */}
        {monthLegendBar}

        {/* Toolbar: Prev/Next/Today | Centered Title | Month/Week/Day Toggle */}
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <div className="inline-flex overflow-hidden rounded-lg border border-[#DCE5EE] dark:border-[#2A3B4E]">
              <button
                type="button"
                onClick={handlePrev}
                aria-label="Previous"
                className="bg-white px-2.5 py-1.5 text-[#4F647A] transition-colors hover:bg-[#F3F7FB] hover:text-[#0E4E7B] dark:bg-[#141E28] dark:text-[#A3B8CC] dark:hover:bg-[#1E3A54]"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleNext}
                aria-label="Next"
                className="border-l border-[#DCE5EE] bg-[#0E4E7B] px-2.5 py-1.5 text-white transition-colors hover:bg-[#135D90] dark:border-[#2A3B4E]"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
            <button
              type="button"
              onClick={handleJumpToday}
              className="rounded-lg border border-[#DCE5EE] bg-[#F5F8FB] px-3 py-1.5 text-xs font-semibold text-[#12263A] transition-colors hover:border-[#0E4E7B]/40 hover:text-[#0E4E7B] dark:border-[#2A3B4E] dark:bg-[#141E28] dark:text-[#E6EDF5]"
            >
              Today
            </button>
          </div>

          <h2 className="text-center text-sm font-bold tracking-wide text-[#12263A] sm:text-base dark:text-white">
            {headerTitle}
          </h2>

          <div className="inline-flex self-start overflow-hidden rounded-lg border border-[#DCE5EE] sm:self-auto dark:border-[#2A3B4E]">
            {(['month', 'week', 'day'] as const).map((mode, idx) => (
              <button
                key={mode}
                type="button"
                onClick={() => setViewMode(mode)}
                className={`px-3 py-1.5 text-xs font-semibold capitalize transition-colors ${
                  idx > 0 ? 'border-l border-[#DCE5EE] dark:border-[#2A3B4E]' : ''
                } ${
                  viewMode === mode
                    ? 'bg-[#0E4E7B] text-white'
                    : 'bg-white text-[#4F647A] hover:bg-[#F3F7FB] hover:text-[#12263A] dark:bg-[#141E28] dark:text-[#A3B8CC]'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>

        {/* MONTH VIEW: Bordered grid with horizontal spanning Goal bars */}
        {viewMode === 'month' && (
          <div className="mt-4 overflow-x-auto">
            <div className="min-w-[680px] overflow-hidden rounded-xl border border-[#DCE5EE] dark:border-[#2A3B4E]">
              {/* Weekday Header */}
              <div className="grid grid-cols-7 border-b border-[#DCE5EE] bg-[#F8FAFC] text-center text-[11px] font-bold text-[#12263A] dark:border-[#2A3B4E] dark:bg-[#141E28] dark:text-[#E6EDF5]">
                {WEEKDAYS.map((day, idx) => (
                  <div
                    key={day}
                    className={`py-2.5 ${idx > 0 ? 'border-l border-[#DCE5EE] dark:border-[#2A3B4E]' : ''}`}
                  >
                    {day}
                  </div>
                ))}
              </div>

              {/* Week Rows */}
              {monthWeeks.map((week, wIdx) => {
                const weekDateKeys = week.map((c) => c.dateKey);
                const goalSpans = buildGoalSpansForWeek(weekDateKeys, goals);
                const maxLane = goalSpans.reduce((m, s) => Math.max(m, s.lane), -1);
                const visibleLanes = Math.min(5, maxLane + 1);
                const laneCount = Math.max(0, visibleLanes);

                return (
                  <div
                    key={`week-${wIdx}`}
                    className={`relative grid grid-cols-7 ${
                      wIdx > 0 ? 'border-t border-[#DCE5EE] dark:border-[#2A3B4E]' : ''
                    }`}
                  >
                    {/* Day Cells: clean daily status mark + spanning Goal lines only */}
                    {week.map((cell, cIdx) => {
                      const info = getDayData(cell.dateKey);
                      const isSelected = cell.dateKey === selectedDateKey;
                      const fullOv = fullDayOverridesByDate?.[cell.dateKey];
                      const hasPastTasks = !info.isFuture && info.totalTasks > 0;
                      const isMissed = !info.isToday && hasPastTasks && info.doneCount === 0;
                      const isPartialLow = hasPastTasks && !isMissed && info.rate < 40;
                      const isMid = hasPastTasks && info.rate >= 40 && info.rate < 80;
                      const isStrong = hasPastTasks && info.rate >= 80;

                      const statusColor = isStrong
                        ? '#2E7D60'
                        : isMid
                        ? '#0E4E7B'
                        : isMissed
                        ? '#C2543B'
                        : isPartialLow
                        ? '#C4841D'
                        : undefined;

                      const statusTintClass = isSelected
                        ? 'bg-[#EBF3F9]/85 ring-1 ring-inset ring-[#0E4E7B] dark:bg-[#193A56]/60 dark:ring-[#66B2E2]'
                        : !cell.inMonth
                        ? 'bg-[#F8FAFC]/70 text-[#98AFC4] dark:bg-[#141E28]/60'
                        : isStrong
                        ? 'bg-[#F1F8F4] hover:bg-[#E7F3EC] dark:bg-[#192A23] dark:hover:bg-[#1F352C]'
                        : isMissed
                        ? 'bg-[#FBF3F1] hover:bg-[#F6E8E5] dark:bg-[#2C1E1B] dark:hover:bg-[#362420]'
                        : isPartialLow
                        ? 'bg-[#FBF7EE] hover:bg-[#F6EEDF] dark:bg-[#2B2519] dark:hover:bg-[#342C1E]'
                        : 'bg-white hover:bg-[#F8FAFC] dark:bg-[#1B2632] dark:hover:bg-[#202E3C]';

                      return (
                        <button
                          key={cell.dateKey}
                          type="button"
                          onClick={() => {
                            setSelectedDateKey(cell.dateKey);
                            if (!cell.inMonth) syncMonthFromKey(cell.dateKey);
                          }}
                          style={{
                            minHeight: `${Math.max(96, 62 + laneCount * 22)}px`,
                          }}
                          className={`relative flex flex-col justify-between p-1.5 text-left transition-colors ${
                            cIdx > 0 ? 'border-l border-[#DCE5EE] dark:border-[#2A3B4E]' : ''
                          } ${statusTintClass}`}
                        >
                          {/* Top row: subtle status/note/override dots (left) + Day Number (right) */}
                          <div className="flex w-full items-center justify-between gap-1">
                            <div className="flex items-center gap-1">
                              {statusColor && (
                                <span
                                  title={
                                    isMissed
                                      ? `Missed (0/${info.totalTasks})`
                                      : `${info.doneCount}/${info.totalTasks} done (${info.rate}%)`
                                  }
                                  style={{ backgroundColor: statusColor }}
                                  className="h-2 w-2 rounded-full"
                                />
                              )}
                              {fullOv && (
                                <span
                                  title={`Day Override: ${fullOv.content}`}
                                  className="h-2 w-2 rounded-full bg-[#7D5368]"
                                />
                              )}
                              {info.hasNote && (
                                <span
                                  title="Notes saved"
                                  className="h-2 w-2 rounded-full bg-[#3B7A9E]"
                                />
                              )}
                            </div>

                            <span
                              className={`inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-[11px] font-semibold tabular-nums ${
                                info.isToday
                                  ? 'bg-[#0E4E7B] text-white'
                                  : cell.inMonth
                                  ? 'text-[#4F647A] dark:text-[#C5D4E2]'
                                  : 'text-[#98AFC4] dark:text-[#5C7288]'
                              }`}
                            >
                              {cell.dayNumber}
                            </span>
                          </div>

                          {/* Spacer reserving room strictly for horizontal spanning Goal lines */}
                          {laneCount > 0 && <div style={{ height: `${laneCount * 22 + 4}px` }} />}

                          {/* Bottom daily completion / missed mark (no task bars cluttering the cell) */}
                          <div className="mt-1 w-full">
                            {hasPastTasks && (
                              <div className="space-y-1">
                                <div className="flex items-center justify-between gap-1 text-[10px] font-semibold tabular-nums">
                                  <span style={{ color: statusColor }}>
                                    {isMissed ? 'Missed' : `${info.doneCount}/${info.totalTasks}`}
                                  </span>
                                  {info.focusSeconds > 0 && (
                                    <span className="truncate font-medium text-[#60758B] dark:text-[#8CA3B8]">
                                      {formatShortHoursMinutes(info.focusSeconds)}
                                    </span>
                                  )}
                                </div>
                                <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/8 dark:bg-white/10">
                                  <div
                                    style={{
                                      width: `${isMissed ? 100 : Math.min(100, info.rate)}%`,
                                      backgroundColor: statusColor,
                                      opacity: isMissed ? 0.55 : 1,
                                    }}
                                    className="h-full rounded-full"
                                  />
                                </div>
                              </div>
                            )}

                            {!hasPastTasks && !info.isFuture && info.focusSeconds > 0 && (
                              <p className="text-[10px] font-semibold tabular-nums text-[#0E4E7B] dark:text-[#66B2E2]">
                                {formatShortHoursMinutes(info.focusSeconds)}
                              </p>
                            )}

                            {info.isFuture && info.scheduledOneOffCount > 0 && (
                              <p className="text-[10px] font-medium text-[#60758B] dark:text-[#8CA3B8]">
                                {info.scheduledOneOffCount} planned
                              </p>
                            )}
                          </div>
                        </button>
                      );
                    })}

                    {/* Spanning Horizontal Goal Lines Overlay (ONLY Goals) */}
                    {laneCount > 0 && (
                      <div
                        className="pointer-events-none absolute inset-x-0 top-[31px] grid grid-cols-7 gap-y-[3px]"
                        aria-hidden="false"
                      >
                        {goalSpans
                          .filter((seg) => seg.lane < 5)
                          .map((seg) => (
                            <button
                              key={`${seg.goal.id}-w${wIdx}`}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                const endKey =
                                  seg.goal.endDate ?? shiftDateKey(seg.goal.weekStart, 6);
                                setSelectedDateKey(
                                  endKey >= weekDateKeys[0] && endKey <= weekDateKeys[6]
                                    ? endKey
                                    : weekDateKeys[seg.startCol - 1]
                                );
                              }}
                              style={{
                                gridColumn: `${seg.startCol} / ${seg.endCol + 1}`,
                                gridRow: seg.lane + 1,
                                backgroundColor: seg.accentHex,
                              }}
                              title={`${seg.goal.title} (${seg.goal.currentCount}/${seg.goal.targetCount})`}
                              className={`pointer-events-auto mx-[2px] flex h-[19px] items-center gap-1.5 px-2 text-left text-[10px] font-semibold text-white shadow-[0_1px_2px_rgba(0,0,0,0.08)] transition-opacity hover:opacity-90 ${
                                seg.startsHere ? 'rounded-l-[4px]' : 'rounded-l-none'
                              } ${seg.endsHere ? 'rounded-r-[4px]' : 'rounded-r-none'}`}
                            >
                              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-white/85" />
                              <span
                                className={`truncate ${
                                  privacyBlur ? 'blur-[3px] select-none' : ''
                                }`}
                              >
                                {seg.goal.title}
                              </span>
                              <span className="ml-auto hidden shrink-0 text-[9px] tabular-nums opacity-85 sm:inline">
                                {seg.goal.currentCount}/{seg.goal.targetCount}
                              </span>
                            </button>
                          ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* WEEK VIEW: 7-column bordered layout with spanning goals across top */}
        {viewMode === 'week' && (
          <div className="mt-4 overflow-x-auto">
            <div className="min-w-[680px] overflow-hidden rounded-xl border border-[#DCE5EE] dark:border-[#2A3B4E]">
              <div className="grid grid-cols-7 border-b border-[#DCE5EE] bg-[#F8FAFC] dark:border-[#2A3B4E] dark:bg-[#141E28]">
                {activeWeekKeys.map((dk, idx) => {
                  const d = parseDateKey(dk);
                  const isToday = dk === todayKey;
                  const isSelected = dk === selectedDateKey;
                  return (
                    <button
                      key={dk}
                      type="button"
                      onClick={() => setSelectedDateKey(dk)}
                      className={`flex flex-col items-center py-2.5 text-center transition-colors ${
                        idx > 0 ? 'border-l border-[#DCE5EE] dark:border-[#2A3B4E]' : ''
                      } ${isSelected ? 'bg-[#EBF3F9] dark:bg-[#193A56]/60' : ''}`}
                    >
                      <span className="text-[10px] font-bold uppercase text-[#60758B] dark:text-[#8CA3B8]">
                        {WEEKDAYS[d.getDay()]}
                      </span>
                      <span
                        className={`mt-1 inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold tabular-nums ${
                          isToday ? 'bg-[#0E4E7B] text-white' : 'text-[#12263A] dark:text-white'
                        }`}
                      >
                        {d.getDate()}
                      </span>
                    </button>
                  );
                })}
              </div>

              {activeWeekSpans.length > 0 && (
                <div className="grid grid-cols-7 gap-y-1 border-b border-[#DCE5EE] bg-[#F8FAFC]/50 px-0.5 py-2 dark:border-[#2A3B4E] dark:bg-[#141E28]/50">
                  {activeWeekSpans.map((seg) => (
                    <div
                      key={`wk-${seg.goal.id}`}
                      style={{
                        gridColumn: `${seg.startCol} / ${seg.endCol + 1}`,
                        gridRow: seg.lane + 1,
                        backgroundColor: seg.accentHex,
                      }}
                      className={`mx-[2px] flex items-center gap-1.5 px-2 py-1 text-[11px] font-semibold text-white ${
                        seg.startsHere ? 'rounded-l-[4px]' : ''
                      } ${seg.endsHere ? 'rounded-r-[4px]' : ''}`}
                    >
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-white/85" />
                      <span className={`truncate ${privacyBlur ? 'blur-[3px] select-none' : ''}`}>
                        {seg.goal.title}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="grid min-h-[240px] grid-cols-7">
                {activeWeekKeys.map((dk, idx) => {
                  const info = getDayData(dk);
                  const fullOv = fullDayOverridesByDate?.[dk];
                  const isSelected = dk === selectedDateKey;
                  return (
                    <div
                      key={`col-${dk}`}
                      onClick={() => setSelectedDateKey(dk)}
                      className={`cursor-pointer space-y-1.5 p-2 ${
                        idx > 0 ? 'border-l border-[#DCE5EE] dark:border-[#2A3B4E]' : ''
                      } ${isSelected ? 'bg-[#EBF3F9]/45 dark:bg-[#193A56]/25' : ''}`}
                    >
                      {fullOv && (
                        <div className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#7D5368] dark:text-[#C89AB1]">
                          <span className="h-1.5 w-1.5 rounded-full bg-[#7D5368]" />
                          <span className="truncate">{fullOv.content}</span>
                        </div>
                      )}
                      {!info.isFuture && info.totalTasks > 0 && (
                        <div className="mb-1.5 space-y-1">
                          <span
                            className={`text-[10px] font-bold tabular-nums ${
                              info.rate >= 80
                                ? 'text-[#2E7D60] dark:text-[#6CC4A2]'
                                : info.rate >= 40
                                ? 'text-[#0E4E7B] dark:text-[#66B2E2]'
                                : !info.isToday && info.doneCount === 0
                                ? 'text-[#C2543B] dark:text-[#E5927D]'
                                : 'text-[#C4841D] dark:text-[#E6B862]'
                            }`}
                          >
                            {!info.isToday && info.doneCount === 0
                              ? 'Missed'
                              : `${info.doneCount}/${info.totalTasks} done`}
                          </span>
                          <div className="h-1 w-full overflow-hidden rounded-full bg-[#EDF2F7] dark:bg-[#243445]">
                            <div
                              style={{
                                width: `${!info.isToday && info.doneCount === 0 ? 100 : Math.min(100, info.rate)}%`,
                                backgroundColor:
                                  info.rate >= 80
                                    ? '#2E7D60'
                                    : info.rate >= 40
                                    ? '#0E4E7B'
                                    : !info.isToday && info.doneCount === 0
                                    ? '#C2543B'
                                    : '#C4841D',
                              }}
                              className="h-full rounded-full"
                            />
                          </div>
                        </div>
                      )}
                      {info.items.length === 0 ? (
                        <p className="pt-2 text-center text-[10px] text-[#98AFC4]">—</p>
                      ) : (
                        info.items.map((it) => {
                          const dotBg =
                            it.status === 'completed' || it.status === 'alternative'
                              ? '#2E7D60'
                              : it.status === 'skipped'
                              ? '#C2543B'
                              : PRIORITY_COLORS[it.priority].hex;
                          return (
                            <div
                              key={it.id}
                              className={`flex items-center gap-1.5 text-[10px] text-[#3B526B] dark:text-[#C5D4E2] ${
                                privacyBlur ? 'blur-[3px] select-none' : ''
                              }`}
                            >
                              <span
                                className="h-1.5 w-1.5 shrink-0 rounded-full"
                                style={{ backgroundColor: dotBg }}
                              />
                              <span
                                className={`truncate ${
                                  it.status === 'completed' ? 'line-through opacity-60' : ''
                                }`}
                              >
                                {it.title}
                              </span>
                            </div>
                          );
                        })
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* DAY VIEW: Focused single-day schedule */}
        {viewMode === 'day' && (
          <div className="mt-4 space-y-3 rounded-xl border border-[#DCE5EE] bg-[#F8FAFC]/50 p-4 dark:border-[#2A3B4E] dark:bg-[#141E28]/50">
            {selectedGoals.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#60758B] dark:text-[#8CA3B8]">
                  Active Goals
                </p>
                {selectedGoals.map((g) => {
                  const accent = getGoalAccent(g.id);
                  return (
                    <div
                      key={g.id}
                      style={{ backgroundColor: accent.hex }}
                      className="flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-white"
                    >
                      <span className="inline-flex items-center gap-2 truncate">
                        <Target className="h-3.5 w-3.5 shrink-0" />
                        <span className={privacyBlur ? 'blur-[4px] select-none' : ''}>{g.title}</span>
                      </span>
                      <span className="shrink-0 tabular-nums opacity-90">
                        {g.currentCount}/{g.targetCount}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            {selectedFullOverride && (
              <div className="rounded-lg bg-[#7D5368] px-3 py-2 text-xs font-semibold text-white">
                Day Override: {selectedFullOverride.content}
              </div>
            )}

            <div className="space-y-2">
              {selectedDay.items.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#60758B] dark:text-[#8CA3B8]">
                  No tasks scheduled for {formatFullDate(selectedDateKey)}.
                </p>
              ) : (
                selectedDay.items.map((item) => {
                  const barBg =
                    item.status === 'completed' || item.status === 'alternative'
                      ? '#2E7D60'
                      : PRIORITY_COLORS[item.priority].hex;
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 rounded-lg border border-[#DCE5EE] bg-white px-3 py-2.5 dark:border-[#263647] dark:bg-[#1B2632]"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className="h-6 w-1 shrink-0 rounded-full"
                          style={{ backgroundColor: barBg }}
                        />
                        <div className="min-w-0">
                          <p
                            className={`truncate text-xs font-semibold text-[#12263A] dark:text-white ${
                              item.status === 'completed' ? 'line-through opacity-60' : ''
                            } ${privacyBlur ? 'blur-[4px] select-none' : ''}`}
                          >
                            {item.title}
                          </p>
                          {item.note && (
                            <p className="truncate text-[11px] text-[#60758B] dark:text-[#8CA3B8]">
                              {item.note}
                            </p>
                          )}
                        </div>
                      </div>
                      <span className="shrink-0 text-[11px] font-semibold uppercase text-[#60758B] dark:text-[#98AFC4]">
                        {item.timeSpentSeconds > 0
                          ? formatShortHoursMinutes(item.timeSpentSeconds)
                          : item.status === 'client_deferred'
                          ? 'adjusted'
                          : item.status}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>

      {/* Selected Day Inspector + Quick Add Task strip (fills bottom neatly with zero dead space) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <section className="rounded-2xl border border-[#DCE5EE] bg-white p-4 shadow-[0_4px_20px_rgba(14,78,123,0.04)] lg:col-span-7 dark:border-[#263647] dark:bg-[#1B2632]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EDF2F7] pb-2.5 dark:border-[#263647]">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wide text-[#0E4E7B] dark:text-[#66B2E2]">
                {selectedDay.isToday
                  ? 'Today'
                  : selectedDay.isFuture
                  ? 'Upcoming'
                  : 'Recorded Day'}
              </p>
              <h3 className="text-sm font-bold text-[#12263A] dark:text-white">
                {formatFullDate(selectedDateKey)}
              </h3>
            </div>

            <div className="flex items-center gap-3">
              {!selectedDay.isFuture && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold tabular-nums text-[#0E4E7B] dark:text-[#66B2E2]">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  {selectedDay.focusSeconds > 0
                    ? formatShortHoursMinutes(selectedDay.focusSeconds)
                    : '0m'}
                </span>
              )}
              {!selectedDay.isFuture && (
                <button
                  type="button"
                  onClick={() => onOpenDateInTasks(selectedDateKey)}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#EBF3F9] px-2.5 py-1 text-[11px] font-semibold text-[#0E4E7B] hover:bg-[#D8E9F4] dark:bg-[#1E3A54] dark:text-white"
                >
                  Open Tasks <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          {selectedDay.items.length === 0 ? (
            <p className="py-4 text-xs text-[#60758B] dark:text-[#8CA3B8]">
              No tasks on this date yet. Add one using the form on the right.
            </p>
          ) : (
            <ul className="mt-2.5 max-h-48 divide-y divide-[#EDF2F7] overflow-y-auto pr-1 dark:divide-[#263647]">
              {selectedDay.items.map((item) => {
                const pColor = PRIORITY_COLORS[item.priority];
                return (
                  <li key={item.id} className="flex items-center justify-between gap-2 py-2">
                    <span className="inline-flex min-w-0 items-center gap-2">
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${pColor.dotClass}`}
                        aria-hidden="true"
                      />
                      <span
                        className={`truncate text-xs font-medium text-[#12263A] dark:text-[#E6EDF5] ${
                          item.status === 'completed' ? 'line-through opacity-60' : ''
                        } ${privacyBlur ? 'blur-[4px] select-none' : ''}`}
                      >
                        {item.title}
                      </span>
                    </span>
                    <span
                      className={`shrink-0 text-[10px] font-semibold uppercase ${
                        item.status === 'completed'
                          ? 'text-[#2E7D60] dark:text-[#6CC4A2]'
                          : item.status === 'alternative'
                          ? 'text-[#3A6E7A] dark:text-[#7EB9C6]'
                          : item.status === 'skipped' || item.status === 'client_deferred'
                          ? 'text-[#B58428] dark:text-[#DFB664]'
                          : 'text-[#60758B] dark:text-[#8CA3B8]'
                      }`}
                    >
                      {item.timeSpentSeconds > 0
                        ? formatShortHoursMinutes(item.timeSpentSeconds)
                        : item.status === 'client_deferred'
                        ? 'adjusted'
                        : item.status}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="space-y-4 rounded-2xl border border-[#DCE5EE] bg-white p-4 shadow-[0_4px_20px_rgba(14,78,123,0.04)] lg:col-span-5 dark:border-[#263647] dark:bg-[#1B2632]">
          <form onSubmit={handleQuickAdd} className="space-y-2.5">
            <h3 className="text-xs font-bold text-[#12263A] dark:text-white">
              Schedule task for {selectedDateKey}
            </h3>
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Write a task title..."
              aria-label="Add task for selected calendar date"
              className="w-full rounded-lg border border-[#DCE5EE] bg-[#F8FAFC] px-3 py-2 text-xs text-[#12263A] placeholder:text-[#8CA3B8] focus:border-[#0E4E7B] focus:bg-white focus:outline-none dark:border-[#2A3B4E] dark:bg-[#141E28] dark:text-white"
            />
            <div className="flex items-center gap-2">
              <select
                value={newPriority}
                onChange={(e) => setNewPriority(e.target.value as Priority)}
                aria-label="Priority"
                className="flex-1 rounded-lg border border-[#DCE5EE] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#12263A] dark:border-[#2A3B4E] dark:bg-[#141E28] dark:text-[#E6EDF5]"
              >
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as TaskCategory)}
                aria-label="Category"
                className="flex-1 rounded-lg border border-[#DCE5EE] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#12263A] dark:border-[#2A3B4E] dark:bg-[#141E28] dark:text-[#E6EDF5]"
              >
                <option value="general">General</option>
                <option value="client">Client</option>
              </select>
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-lg bg-[#0E4E7B] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#135D90]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add
              </button>
            </div>
          </form>

          {(selectedGoals.length > 0 ||
            selectedNote ||
            selectedReflection?.learned.trim() ||
            selectedReflection?.didToday.trim()) && (
            <div className="space-y-3 border-t border-[#EDF2F7] pt-3 dark:border-[#263647]">
              {selectedGoals.length > 0 && (
                <div>
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#12263A] dark:text-white">
                      <Target className="h-3.5 w-3.5 text-[#0E4E7B] dark:text-[#66B2E2]" />
                      Active Goals
                    </span>
                    <button
                      type="button"
                      onClick={onOpenGoalsTab}
                      className="text-[11px] font-semibold text-[#0E4E7B] hover:underline dark:text-[#66B2E2]"
                    >
                      Manage
                    </button>
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {selectedGoals.slice(0, 4).map((g) => {
                      const accent = getGoalAccent(g.id);
                      return (
                        <span
                          key={g.id}
                          style={{ backgroundColor: accent.hex }}
                          className={`inline-flex items-center gap-1.5 rounded-[4px] px-2 py-0.5 text-[10px] font-semibold text-white ${
                            privacyBlur ? 'blur-[3px] select-none' : ''
                          }`}
                        >
                          {g.title}
                        </span>
                      );
                    })}
                  </div>
                </div>
              )}

              {(selectedNote ||
                selectedReflection?.learned.trim() ||
                selectedReflection?.didToday.trim()) && (
                <div>
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#12263A] dark:text-white">
                      <NotebookPen className="h-3.5 w-3.5 text-[#0E4E7B] dark:text-[#66B2E2]" />
                      Notes
                    </span>
                    <button
                      type="button"
                      onClick={onOpenNotesTab}
                      className="text-[11px] font-semibold text-[#0E4E7B] hover:underline dark:text-[#66B2E2]"
                    >
                      Open Notes
                    </button>
                  </div>
                  <p
                    className={`mt-1 line-clamp-2 text-xs text-[#60758B] dark:text-[#98AFC4] ${
                      privacyBlur ? 'blur-[4px] select-none' : ''
                    }`}
                  >
                    {selectedNote || selectedReflection?.didToday || selectedReflection?.learned}
                  </p>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
