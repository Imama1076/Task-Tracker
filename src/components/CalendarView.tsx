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

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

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
  items: {
    id: string;
    title: string;
    status: TaskOutcomeStatus;
    timeSpentSeconds: number;
    priority: Priority;
    category: TaskCategory;
    note?: string;
  }[];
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
  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth()); // 0-indexed
  const [selectedDateKey, setSelectedDateKey] = useState(todayKey);

  // Inline quick-add task state for the selected date
  const [newTitle, setNewTitle] = useState('');
  const [newPriority, setNewPriority] = useState<Priority>('medium');
  const [newCategory, setNewCategory] = useState<TaskCategory>('general');

  const monthLabel = useMemo(() => {
    const d = new Date(viewYear, viewMonth, 1);
    return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  }, [viewYear, viewMonth]);

  // Build 35 or 42 calendar cells starting on Monday
  const calendarCells = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    const startWeekday = (firstOfMonth.getDay() + 6) % 7; // Mon = 0 .. Sun = 6
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const totalSlots = Math.ceil((startWeekday + daysInMonth) / 7) * 7;

    const cells: { dateKey: string; dayNumber: number; inMonth: boolean }[] = [];
    for (let i = 0; i < totalSlots; i++) {
      const cellDate = new Date(viewYear, viewMonth, 1 - startWeekday + i);
      cells.push({
        dateKey: getLocalDateKey(cellDate),
        dayNumber: cellDate.getDate(),
        inMonth: cellDate.getMonth() === viewMonth,
      });
    }
    return cells;
  }, [viewYear, viewMonth]);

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
        })),
      };
    }

    if (isFuture) {
      const fullOv = fullDayOverridesByDate?.[dateKey];
      const scheduled = oneOffTasks.filter((t) => !t.archived && t.scheduledDate === dateKey);

      if (fullOv && !fullOv.includeDailyTasks) {
        const items =
          fullOv.mode === 'task'
            ? scheduled
                .filter((t) =>
                  fullOv.taskId ? t.id === fullOv.taskId : t.title === fullOv.content
                )
                .map((t) => ({
                  id: t.id,
                  title: t.title,
                  status: 'active' as TaskOutcomeStatus,
                  timeSpentSeconds: 0,
                  priority: t.priority,
                  category: t.category,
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

      const items = [
        ...scheduled.map((t) => ({
          id: t.id,
          title: t.title,
          status: 'active' as TaskOutcomeStatus,
          timeSpentSeconds: 0,
          priority: t.priority,
          category: t.category,
        })),
        ...effRecurring.map((e) => ({
          id: e.id,
          title: e.title,
          status: 'active' as TaskOutcomeStatus,
          timeSpentSeconds: 0,
          priority: e.priority,
          category: e.category,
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
    const items = (entry?.tasks ?? [])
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

  let activeDays = 0;
  let totalSecs = 0;
  let totalDone = 0;
  let goalDeadlines = 0;
  for (const cell of calendarCells) {
    if (!cell.inMonth) continue;
    const d = getDayData(cell.dateKey);
    if (d.focusSeconds > 0 || d.doneCount > 0) activeDays++;
    totalSecs += d.focusSeconds;
    totalDone += d.doneCount;
    goalDeadlines += d.goalEndCount;
  }
  const monthSummary = { activeDays, totalSecs, totalDone, goalDeadlines };

  const selectedDay = getDayData(selectedDateKey);
  const selectedFullOverride = fullDayOverridesByDate?.[selectedDateKey];
  const selectedGoals = goals.filter((g) => {
    const startKey = g.startDate ?? g.weekStart;
    const endKey = g.endDate ?? shiftDateKey(g.weekStart, 6);
    return selectedDateKey >= startKey && selectedDateKey <= endKey;
  });
  const selectedNote = notesByDate[selectedDateKey]?.content.trim();
  const selectedReflection = reflectionsByDate[selectedDateKey];

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleJumpToday = () => {
    const d = parseDateKey(todayKey);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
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

  return (
    <div className="space-y-5">
      {/* Month Navigation & Monthly Summary Strip */}
      <div className="flex flex-col gap-3 border-b border-slate-200/80 pb-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
            <button
              type="button"
              onClick={handlePrevMonth}
              aria-label="Previous month"
              className="rounded-md p-1.5 text-slate-600 transition-colors hover:bg-white hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-900 dark:hover:text-white"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="min-w-[140px] px-2 text-center font-display text-sm font-bold text-slate-900 dark:text-slate-100">
              {monthLabel}
            </span>
            <button
              type="button"
              onClick={handleNextMonth}
              aria-label="Next month"
              className="rounded-md p-1.5 text-slate-600 transition-colors hover:bg-white hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-900 dark:hover:text-white"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleJumpToday}
            className="rounded-lg bg-[#0E4E7B] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#135D90]"
          >
            Today
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-5 text-xs text-slate-600 dark:text-slate-400">
          <span>
            <strong className="font-mono font-bold text-slate-900 dark:text-slate-100">
              {monthSummary.activeDays}
            </strong>{' '}
            active days
          </span>
          <span>
            <strong className="font-mono font-bold text-[#0E4E7B] dark:text-sky-300">
              {monthSummary.totalSecs > 0
                ? formatShortHoursMinutes(monthSummary.totalSecs)
                : '0m'}
            </strong>{' '}
            tracked
          </span>
          <span>
            <strong className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
              {monthSummary.totalDone}
            </strong>{' '}
            done
          </span>
          {monthSummary.goalDeadlines > 0 && (
            <span>
              <strong className="font-mono font-bold text-amber-600 dark:text-amber-400">
                {monthSummary.goalDeadlines}
              </strong>{' '}
              goal deadlines
            </span>
          )}
        </div>
      </div>

      {/* Main Split: Calendar Grid (8 cols) + Selected Day Inspector (4 cols) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        <section className="lg:col-span-8">
          <div className="grid grid-cols-7 border-b border-slate-200 pb-2 text-center text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:text-slate-400">
            {WEEKDAYS.map((day) => (
              <div key={day}>{day}</div>
            ))}
          </div>

          <div className="mt-1.5 grid grid-cols-7 gap-1.5">
            {calendarCells.map((cell) => {
              const info = getDayData(cell.dateKey);
              const isSelected = cell.dateKey === selectedDateKey;
              const barColor =
                info.rate >= 80
                  ? 'bg-emerald-500'
                  : info.rate >= 40
                  ? 'bg-[#0E4E7B]'
                  : 'bg-amber-500';

              return (
                <button
                  key={cell.dateKey}
                  type="button"
                  onClick={() => {
                    setSelectedDateKey(cell.dateKey);
                    if (!cell.inMonth) {
                      const d = parseDateKey(cell.dateKey);
                      setViewYear(d.getFullYear());
                      setViewMonth(d.getMonth());
                    }
                  }}
                  className={`group flex min-h-[76px] flex-col justify-between rounded-xl border p-2 text-left transition-colors sm:min-h-[84px] ${
                    isSelected
                      ? 'border-[#0E4E7B] bg-sky-50/90 ring-1 ring-[#0E4E7B]/30 dark:border-sky-400 dark:bg-sky-950/40'
                      : info.isToday
                      ? 'border-[#0E4E7B]/60 bg-white dark:border-sky-600 dark:bg-slate-900'
                      : cell.inMonth
                      ? 'border-slate-200/80 bg-white hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900/50 dark:hover:bg-slate-800/70'
                      : 'border-transparent bg-slate-50/50 opacity-45 hover:opacity-80 dark:bg-slate-900/20'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className={`inline-flex h-5 w-5 items-center justify-center rounded-full font-mono text-[11px] font-semibold tabular-nums ${
                        info.isToday
                          ? 'bg-[#0E4E7B] text-white'
                          : isSelected
                          ? 'text-[#0E4E7B] dark:text-sky-300'
                          : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {cell.dayNumber}
                    </span>

                    <div className="flex items-center gap-1">
                      {fullDayOverridesByDate?.[cell.dateKey] && (
                        <span
                          title={`Day override: ${fullDayOverridesByDate[cell.dateKey].content}`}
                          className="h-1.5 w-1.5 rounded-full bg-[#0E4E7B] dark:bg-sky-300"
                        />
                      )}
                      {info.goalEndCount > 0 && (() => {
                        const deadlineGoal = goals.find((g) => (g.endDate ?? shiftDateKey(g.weekStart, 6)) === cell.dateKey);
                        const accent = getGoalAccent(deadlineGoal?.id ?? cell.dateKey);
                        return (
                          <span
                            title={`${info.goalEndCount} goal deadline`}
                            style={{ backgroundColor: accent.hex }}
                            className="h-2 w-2 rounded-full"
                          />
                        );
                      })()}
                      {info.hasNote && (
                        <span
                          title="Has note or reflection"
                          className="h-1.5 w-1.5 rounded-full bg-sky-500"
                        />
                      )}
                    </div>
                  </div>

                  <div className="space-y-1">
                    {!info.isFuture && info.focusSeconds > 0 && (
                      <p className="font-mono text-[10px] font-semibold tabular-nums text-[#0E4E7B] dark:text-sky-300 truncate">
                        {formatShortHoursMinutes(info.focusSeconds)}
                      </p>
                    )}

                    {info.isFuture && info.scheduledOneOffCount > 0 && (
                      <p className="font-mono text-[10px] font-medium text-slate-600 dark:text-slate-300 truncate">
                        +{info.scheduledOneOffCount} planned
                      </p>
                    )}

                    {!info.isFuture && info.totalTasks > 0 && (
                      <div className="space-y-0.5">
                        <div className="h-1 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-700">
                          <div
                            className={`h-full rounded-full ${barColor}`}
                            style={{ width: `${Math.min(100, info.rate)}%` }}
                          />
                        </div>
                        <p className="font-mono text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                          {info.doneCount}/{info.totalTasks}
                        </p>
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-4 text-[11px] text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#2E7D60]" />
              80%+ done
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#0E4E7B]" />
              40–79% done
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#C4841D]" />
              Goal deadline / under 40%
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#3B7A9E]" />
              Notes saved
            </span>
          </div>

          {/* Monthly Active Goals & Priorities Strip (fills empty space cleanly) */}
          {(() => {
            const monthStartKey = getLocalDateKey(new Date(viewYear, viewMonth, 1));
            const monthEndKey = getLocalDateKey(new Date(viewYear, viewMonth + 1, 0));
            const monthGoals = goals.filter((g) => {
              const s = g.startDate ?? g.weekStart;
              const e = g.endDate ?? shiftDateKey(g.weekStart, 6);
              return s <= monthEndKey && e >= monthStartKey;
            });
            if (monthGoals.length === 0) return null;
            return (
              <div className="mt-4 rounded-xl border border-[#DCE5EE] bg-white p-4 dark:border-[#263647] dark:bg-[#1B2632]">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#12263A] dark:text-[#E6EDF5]">
                    <Target className="h-3.5 w-3.5 text-[#0E4E7B] dark:text-[#66B2E2]" aria-hidden="true" />
                    Goals in {monthLabel}
                  </h3>
                  <button
                    type="button"
                    onClick={onOpenGoalsTab}
                    className="text-[11px] font-semibold text-[#0E4E7B] hover:underline dark:text-[#66B2E2]"
                  >
                    Manage
                  </button>
                </div>
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {monthGoals.slice(0, 6).map((g) => {
                    const accent = getGoalAccent(g.id);
                    const s = g.startDate ?? g.weekStart;
                    const e = g.endDate ?? shiftDateKey(g.weekStart, 6);
                    const pct = g.targetCount > 0 ? Math.min(100, Math.round((g.currentCount / g.targetCount) * 100)) : 0;
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => {
                          setSelectedDateKey(e >= monthStartKey && e <= monthEndKey ? e : todayKey);
                        }}
                        className="rounded-lg border border-[#E4ECF3] bg-[#F8FAFC] p-2.5 text-left transition-colors hover:border-[#0E4E7B]/35 dark:border-[#263647] dark:bg-[#141E28]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex min-w-0 items-center gap-1.5">
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: accent.hex }}
                              aria-hidden="true"
                            />
                            <span
                              className={`truncate text-xs font-semibold text-[#12263A] dark:text-[#E6EDF5] ${
                                privacyBlur ? 'blur-[4px] select-none' : ''
                              }`}
                            >
                              {g.title}
                            </span>
                          </span>
                          <span className={`shrink-0 text-[10px] font-semibold tabular-nums ${accent.labelClass}`}>
                            {pct}%
                          </span>
                        </div>
                        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#E6EEF5] dark:bg-[#243445]">
                          <div
                            className="h-full rounded-full transition-all"
                            style={{ width: `${pct}%`, backgroundColor: accent.hex }}
                          />
                        </div>
                        <p className="mt-1.5 text-[10px] tabular-nums text-[#60758B] dark:text-[#8CA3B8]">
                          {formatDateRangeLabel(s, e)} · {g.currentCount}/{g.targetCount}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })()}
        </section>

        {/* Selected Day Inspector */}
        <aside className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-4 space-y-4 lg:col-span-4 dark:border-slate-800 dark:bg-slate-900/50">
          <div className="border-b border-slate-200/80 pb-3 dark:border-slate-800">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#0E4E7B] dark:text-sky-400">
              {selectedDay.isToday ? 'Today' : selectedDay.isFuture ? 'Upcoming' : 'Recorded Day'}
            </p>
            <h2 className="mt-0.5 font-display text-sm font-bold text-slate-900 dark:text-slate-100">
              {formatFullDate(selectedDateKey)}
            </h2>
            {!selectedDay.isFuture && (
              <div className="mt-2 flex items-center gap-4 font-mono text-xs text-slate-600 dark:text-slate-300">
                <span>
                  {selectedDay.doneCount}/{selectedDay.totalTasks} done ({selectedDay.rate}%)
                </span>
                <span className="inline-flex items-center gap-1 text-[#0E4E7B] dark:text-sky-300">
                  <Clock className="h-3 w-3" aria-hidden="true" />
                  {selectedDay.focusSeconds > 0
                    ? formatShortHoursMinutes(selectedDay.focusSeconds)
                    : '0m'}
                </span>
              </div>
            )}
          </div>

          {selectedFullOverride && (
            <div className="rounded-lg border border-[#0E4E7B]/30 bg-sky-50/90 px-3 py-2 text-xs dark:border-sky-700/60 dark:bg-sky-950/40">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-[#0E4E7B] dark:text-sky-300">
                Day Override ({selectedFullOverride.mode === 'text' ? 'Note Only' : 'Task'}
                {selectedFullOverride.includeDailyTasks ? ' + Daily' : ' Only'})
              </p>
              <p
                className={`mt-0.5 font-medium text-slate-800 dark:text-slate-100 ${
                  privacyBlur ? 'blur-[4px] select-none' : ''
                }`}
              >
                {selectedFullOverride.content}
              </p>
            </div>
          )}

          {/* Tasks for selected day */}
          <div>
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200">
                {selectedDay.isFuture ? 'Planned Tasks' : 'Tasks'} ({selectedDay.items.length})
              </h3>
              {!selectedDay.isFuture && (
                <button
                  type="button"
                  onClick={() => onOpenDateInTasks(selectedDateKey)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0E4E7B] hover:underline dark:text-sky-400"
                >
                  <span>Open</span>
                  <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </button>
              )}
            </div>

            {selectedDay.items.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                No tasks on this date yet.
              </p>
            ) : (
              <ul className="mt-2 max-h-52 divide-y divide-slate-200/70 overflow-y-auto pr-1 dark:divide-slate-800">
                {selectedDay.items.map((item) => {
                  const pColor = PRIORITY_COLORS[item.priority];
                  return (
                  <li key={item.id} className="py-2 first:pt-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex min-w-0 items-center gap-2">
                        <span
                          title={`${pColor.label} priority`}
                          className={`h-2 w-2 shrink-0 rounded-full ${pColor.dotClass}`}
                          aria-hidden="true"
                        />
                        <span
                          className={`truncate text-xs font-medium text-slate-800 dark:text-slate-100 ${
                            item.status === 'completed' ? 'line-through opacity-65' : ''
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
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {item.timeSpentSeconds > 0
                          ? formatShortHoursMinutes(item.timeSpentSeconds)
                          : item.status === 'client_deferred'
                          ? 'adjusted'
                          : item.status}
                      </span>
                    </div>
                    {item.note && (
                      <p
                        className={`mt-0.5 line-clamp-1 text-[11px] text-slate-500 dark:text-slate-400 ${
                          privacyBlur ? 'blur-[4px] select-none' : ''
                        }`}
                      >
                        {item.note}
                      </p>
                    )}
                  </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Inline quick-add task for selected date */}
          <form onSubmit={handleQuickAdd} className="space-y-2 border-t border-slate-200/80 pt-3 dark:border-slate-800">
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder={`Add task for ${selectedDateKey}...`}
              aria-label="Add task for selected calendar date"
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0E4E7B] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
            <div className="flex items-center gap-2">
              <select
                value={newPriority}
                onChange={(e) => setNewPriority(e.target.value as Priority)}
                aria-label="Priority"
                className="flex-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
              >
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as TaskCategory)}
                aria-label="Category"
                className="flex-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
              >
                <option value="general">General</option>
                <option value="client">Client</option>
              </select>
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-lg bg-[#0E4E7B] px-3 py-1 text-xs font-semibold text-white hover:bg-[#135D90]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add</span>
              </button>
            </div>
          </form>

          {/* Active Goals spanning selected date */}
          {selectedGoals.length > 0 && (
            <div className="border-t border-slate-200/80 pt-3 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <h3 className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                  <Target className="h-3.5 w-3.5 text-[#0E4E7B] dark:text-sky-400" aria-hidden="true" />
                  Goals
                </h3>
                <button
                  type="button"
                  onClick={onOpenGoalsTab}
                  className="text-[11px] font-semibold text-[#0E4E7B] hover:underline dark:text-sky-400"
                >
                  Manage
                </button>
              </div>
              <ul className="mt-2 space-y-1.5">
                {selectedGoals.slice(0, 3).map((g) => {
                  const s = g.startDate ?? g.weekStart;
                  const e = g.endDate ?? shiftDateKey(g.weekStart, 6);
                  const accent = getGoalAccent(g.id);
                  return (
                    <li key={g.id} className="text-xs">
                      <p className="inline-flex items-center gap-1.5">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: accent.hex }}
                          aria-hidden="true"
                        />
                        <span
                          className={`font-semibold ${accent.labelClass} ${
                            privacyBlur ? 'blur-[4px] select-none' : ''
                          }`}
                        >
                          {g.title}
                        </span>
                      </p>
                      <p className="pl-3.5 text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                        {formatDateRangeLabel(s, e)} · {g.currentCount}/{g.targetCount}
                      </p>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {/* Notes & Reflection snippet */}
          {(selectedNote ||
            selectedReflection?.learned.trim() ||
            selectedReflection?.didToday.trim()) && (
            <div className="border-t border-slate-200/80 pt-3 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <h3 className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                  <NotebookPen className="h-3.5 w-3.5 text-[#0E4E7B] dark:text-sky-400" aria-hidden="true" />
                  Notes
                </h3>
                <button
                  type="button"
                  onClick={onOpenNotesTab}
                  className="text-[11px] font-semibold text-[#0E4E7B] hover:underline dark:text-sky-400"
                >
                  Open Notes
                </button>
              </div>
              <p
                className={`mt-1.5 line-clamp-2 text-xs text-slate-600 dark:text-slate-300 ${
                  privacyBlur ? 'blur-[4px] select-none' : ''
                }`}
              >
                {selectedNote || selectedReflection?.didToday || selectedReflection?.learned}
              </p>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
