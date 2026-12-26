import { FormEvent, useEffect, useState } from 'react';
import {
  ArrowRight,
  Briefcase,
  CalendarDays,
  CheckSquare,
  Eye,
  EyeOff,
  FileText,
  Layers,
  MessageSquare,
  Plus,
  Repeat,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {
  FullDayOverride,
  OneOffTask,
  Priority,
  RecurringDayOverride,
  RecurringTask,
  TaskCategory,
} from '../types/tracker';
import { formatFullDate, shiftDateKey } from '../utils/date';
import { getEffectiveRecurringTask } from '../utils/storage';
import { CommentsThread } from './CommentsThread';
import { ConfirmDialog } from './ConfirmDialog';

interface DayOverridesViewProps {
  todayKey: string;
  initialDate?: string;
  recurringTasks: RecurringTask[];
  oneOffTasks: OneOffTask[];
  overridesByDate: Record<string, Record<string, RecurringDayOverride>>;
  fullDayOverridesByDate: Record<string, FullDayOverride>;
  privacyBlur?: boolean;
  onSaveFullDayOverride: (payload: {
    dateKey: string;
    mode: 'task' | 'text';
    content: string;
    priority: Priority;
    category: TaskCategory;
    includeDailyTasks: boolean;
  }) => void;
  onClearFullDayOverride: (dateKey: string) => void;
  onAddScheduledOneOff: (payload: {
    title: string;
    priority: Priority;
    category: TaskCategory;
    scheduledDate: string;
  }) => void;
  onSetRecurringDayOverride: (
    dateKey: string,
    taskId: string,
    override: Partial<RecurringDayOverride> | null
  ) => void;
  onDeleteOneOff: (taskId: string) => void;
  onAddOneOffComment: (taskId: string, text: string) => void;
  onEditOneOffComment: (taskId: string, commentId: string, text: string) => void;
  onDeleteOneOffComment: (taskId: string, commentId: string) => void;
  onDeleteDay: (dateKey: string) => void;
  onOpenDateInTasks: (dateKey: string) => void;
}

export function DayOverridesView({
  todayKey,
  initialDate,
  recurringTasks,
  oneOffTasks,
  overridesByDate,
  fullDayOverridesByDate,
  privacyBlur = false,
  onSaveFullDayOverride,
  onClearFullDayOverride,
  onAddScheduledOneOff,
  onSetRecurringDayOverride,
  onDeleteOneOff,
  onAddOneOffComment,
  onEditOneOffComment,
  onDeleteOneOffComment,
  onDeleteDay,
  onOpenDateInTasks,
}: DayOverridesViewProps) {
  const [selectedDate, setSelectedDate] = useState<string>(initialDate ?? todayKey);
  const [newTitle, setNewTitle] = useState('');
  const [newPriority, setNewPriority] = useState<Priority>('medium');
  const [newCategory, setNewCategory] = useState<TaskCategory>('general');
  const [commentTaskId, setCommentTaskId] = useState<string | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const [editingOverrideTaskId, setEditingOverrideTaskId] = useState<string | null>(null);
  const [overrideTitle, setOverrideTitle] = useState('');
  const [overridePriority, setOverridePriority] = useState<Priority>('medium');

  // Full-Day Override form state synced to selectedDate
  const activeFullOverride = fullDayOverridesByDate[selectedDate];
  const [fullMode, setFullMode] = useState<'task' | 'text'>(activeFullOverride?.mode ?? 'task');
  const [fullContent, setFullContent] = useState(activeFullOverride?.content ?? '');
  const [fullPriority, setFullPriority] = useState<Priority>(activeFullOverride?.priority ?? 'high');
  const [fullCategory, setFullCategory] = useState<TaskCategory>(
    activeFullOverride?.category ?? 'general'
  );
  const [includeDailyTasks, setIncludeDailyTasks] = useState<boolean>(
    activeFullOverride?.includeDailyTasks ?? false
  );

  useEffect(() => {
    if (initialDate) setSelectedDate(initialDate);
  }, [initialDate]);

  useEffect(() => {
    const ov = fullDayOverridesByDate[selectedDate];
    setFullMode(ov?.mode ?? 'task');
    setFullContent(ov?.content ?? '');
    setFullPriority(ov?.priority ?? 'high');
    setFullCategory(ov?.category ?? 'general');
    setIncludeDailyTasks(ov?.includeDailyTasks ?? false);
  }, [selectedDate, fullDayOverridesByDate]);

  const handleSaveFullOverride = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = fullContent.trim();
    if (!trimmed) return;
    onSaveFullDayOverride({
      dateKey: selectedDate,
      mode: fullMode,
      content: trimmed,
      priority: fullPriority,
      category: fullCategory,
      includeDailyTasks,
    });
  };

  const dateOneOffs = oneOffTasks.filter(
    (t) => !t.archived && t.scheduledDate === selectedDate
  );

  const fullOverrideHidesRegular = Boolean(
    activeFullOverride && !activeFullOverride.includeDailyTasks
  );
  const hiddenRecurringCount = recurringTasks.filter(
    (t) => getEffectiveRecurringTask(t, selectedDate, overridesByDate).hiddenForDay
  ).length;
  const allRecurringHiddenForDate =
    recurringTasks.length > 0 && hiddenRecurringCount === recurringTasks.length;

  const handleAddForDate = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newTitle.trim();
    if (!trimmed) return;
    onAddScheduledOneOff({
      title: trimmed,
      priority: newPriority,
      category: newCategory,
      scheduledDate: selectedDate,
    });
    setNewTitle('');
  };

  return (
    <div className="space-y-7">
      {/* Themed Header & Date Selector */}
      <section className="rounded-2xl border border-[#135D90]/40 bg-gradient-to-r from-[#06080D] via-[#0E4E7B] to-[#135D90] px-6 py-5 text-white shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="font-display text-lg font-bold tracking-tight text-white">
              Day-Specific Schedule &amp; Overrides
            </h2>
            <p className="mt-0.5 text-xs text-sky-100/85">
              Schedule tasks for one date or adjust a daily routine without affecting future days.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-0.5 rounded-lg bg-white/10 p-1 backdrop-blur-xs">
              <button
                type="button"
                onClick={() => setSelectedDate(shiftDateKey(todayKey, -1))}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  selectedDate === shiftDateKey(todayKey, -1)
                    ? 'bg-white text-[#06080D] shadow-xs'
                    : 'text-sky-100 hover:bg-white/15 hover:text-white'
                }`}
              >
                Yesterday
              </button>
              <button
                type="button"
                onClick={() => setSelectedDate(todayKey)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  selectedDate === todayKey
                    ? 'bg-amber-400 font-semibold text-[#06080D] shadow-xs'
                    : 'text-sky-100 hover:bg-white/15 hover:text-white'
                }`}
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => setSelectedDate(shiftDateKey(todayKey, 1))}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  selectedDate === shiftDateKey(todayKey, 1)
                    ? 'bg-white text-[#06080D] shadow-xs'
                    : 'text-sky-100 hover:bg-white/15 hover:text-white'
                }`}
              >
                Tomorrow
              </button>
            </div>
            <input
              type="date"
              aria-label="Choose specific date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value || todayKey)}
              className="rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 font-mono text-xs text-white focus:outline-none [color-scheme:dark]"
            />
            <button
              type="button"
              onClick={() => onOpenDateInTasks(selectedDate)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-[#0E4E7B] shadow-xs transition-colors hover:bg-sky-50"
            >
              <span>View in Tasks</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setConfirmDeleteOpen(true)}
              title={`Remove all tasks, overrides, and logs for ${selectedDate}`}
              className="inline-flex items-center gap-1 rounded-lg border border-red-300/40 bg-red-500/20 px-3 py-1.5 text-xs font-medium text-red-100 transition-colors hover:bg-red-500/35"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Remove Day</span>
            </button>
          </div>
        </div>
      </section>

      {/* Full-Day Override Section (Replaces all regular tasks with a single Task or Text Note) */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/60">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3.5 dark:border-slate-800">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Layers className="h-4 w-4 text-[#0E4E7B] dark:text-sky-400" aria-hidden="true" />
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                Full-Day Override — {formatFullDate(selectedDate)}
              </h3>
              {activeFullOverride && (
                <span className="rounded-md bg-[#0E4E7B]/10 px-2 py-0.5 text-[11px] font-semibold text-[#0E4E7B] dark:bg-sky-500/20 dark:text-sky-300">
                  {activeFullOverride.includeDailyTasks
                    ? 'Active (+ Daily Tasks)'
                    : 'Active (Only This Override)'}
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Replace all regular tasks on {selectedDate} with either a single trackable task or a plain text note. Toggle below if you also want your daily tasks included.
            </p>
          </div>

          {activeFullOverride && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenDateInTasks(selectedDate)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#0E4E7B]/30 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-[#0E4E7B] transition-colors hover:bg-sky-100 dark:border-sky-700/60 dark:bg-sky-950/40 dark:text-sky-300"
              >
                <span>Open {selectedDate}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onClearFullDayOverride(selectedDate)}
                className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Clear Override</span>
              </button>
            </div>
          )}
        </div>

        <form onSubmit={handleSaveFullOverride} className="mt-4 space-y-3.5">
          {/* Mode Chooser: Override Task vs Plain Text / Note */}
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Override Type:
            </span>
            <div className="inline-flex rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setFullMode('task')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  fullMode === 'task'
                    ? 'bg-white text-[#0E4E7B] shadow-xs dark:bg-slate-900 dark:text-sky-300'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
                }`}
              >
                <CheckSquare className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Override Task</span>
              </button>
              <button
                type="button"
                onClick={() => setFullMode('text')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  fullMode === 'text'
                    ? 'bg-white text-[#0E4E7B] shadow-xs dark:bg-slate-900 dark:text-sky-300'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
                }`}
              >
                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Text / Work Note Only</span>
              </button>
            </div>
          </div>

          {fullMode === 'task' ? (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
              <input
                type="text"
                value={fullContent}
                onChange={(e) => setFullContent(e.target.value)}
                placeholder="Write the single task / work item for this day..."
                className="rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0E4E7B] focus:bg-white focus:outline-none sm:col-span-7 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              <select
                aria-label="Override task category"
                value={fullCategory}
                onChange={(e) => setFullCategory(e.target.value as TaskCategory)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 sm:col-span-2 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
              >
                <option value="general">General</option>
                <option value="client">Client Work</option>
              </select>
              <select
                aria-label="Override task priority"
                value={fullPriority}
                onChange={(e) => setFullPriority(e.target.value as Priority)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 sm:col-span-3 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
              >
                <option value="high">High priority</option>
                <option value="medium">Medium priority</option>
                <option value="low">Low priority</option>
              </select>
            </div>
          ) : (
            <textarea
              rows={2}
              value={fullContent}
              onChange={(e) => setFullContent(e.target.value)}
              placeholder="Write what this day is for (e.g., Rest day, Client launch only, Traveling, Sick leave)..."
              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0E4E7B] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={includeDailyTasks}
                onChange={(e) => setIncludeDailyTasks(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 accent-[#0E4E7B] focus:ring-[#0E4E7B]"
              />
              <span>
                Also keep regular daily tasks on {selectedDate}{' '}
                <span className="text-slate-400 dark:text-slate-500">
                  (unchecked = show only this override)
                </span>
              </span>
            </label>

            <button
              type="submit"
              disabled={!fullContent.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0E4E7B] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#135D90] disabled:opacity-45"
            >
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{activeFullOverride ? 'Update Day Override' : 'Save Day Override'}</span>
            </button>
          </div>
        </form>
      </section>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left: Schedule One-Off Task for Selected Date */}
        <section className="lg:col-span-6">
          <div className="flex items-center gap-2 border-b border-slate-200/80 pb-3 dark:border-slate-800">
            <CalendarDays className="h-4 w-4 text-[#0E4E7B]" aria-hidden="true" />
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
              Tasks Scheduled for {formatFullDate(selectedDate)}
            </h3>
          </div>

          <form onSubmit={handleAddForDate} className="mt-4 space-y-3">
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder={`Add a task specifically for ${selectedDate}...`}
              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0E4E7B] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <select
                  aria-label="Category"
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value as TaskCategory)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                >
                  <option value="general">General</option>
                  <option value="client">Client Work</option>
                </select>
                <select
                  aria-label="Priority"
                  value={newPriority}
                  onChange={(e) => setNewPriority(e.target.value as Priority)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                >
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0E4E7B] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#135D90]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Schedule for Date</span>
              </button>
            </div>
          </form>

          {fullOverrideHidesRegular && (
            <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
              {activeFullOverride?.mode === 'task'
                ? 'Only the active Full-Day Override task will show on this date.'
                : 'No tasks will show on this date — only your Full-Day Override text note.'}
            </div>
          )}

          <div className="mt-5 divide-y divide-slate-100 dark:divide-slate-800">
            {dateOneOffs.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                No date-specific tasks scheduled for {selectedDate}.
              </p>
            ) : (
              dateOneOffs.map((t) => {
                const isActiveOverrideTask =
                  activeFullOverride?.mode === 'task' &&
                  (activeFullOverride.taskId
                    ? t.id === activeFullOverride.taskId
                    : t.title === activeFullOverride.content);
                const hiddenByFullOverride = fullOverrideHidesRegular && !isActiveOverrideTask;

                return (
                <div key={t.id} className="py-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p
                        className={`text-sm font-medium transition-[filter] duration-150 ${
                          privacyBlur ? 'blur-[5px] select-none' : ''
                        } ${
                          hiddenByFullOverride
                            ? 'line-through text-slate-400 dark:text-slate-500'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {t.title}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {t.category === 'client' && (
                          <span className="inline-flex items-center gap-1 font-medium text-sky-700 dark:text-sky-400 mr-1.5">
                            <Briefcase className="h-3 w-3" aria-hidden="true" />
                            Client ·
                          </span>
                        )}
                        {t.priority.charAt(0).toUpperCase() + t.priority.slice(1)} priority · Status:{' '}
                        {t.status}
                        {isActiveOverrideTask && (
                          <span className="ml-1.5 font-medium text-[#0E4E7B] dark:text-sky-400">
                            · Active Day Override
                          </span>
                        )}
                        {hiddenByFullOverride && (
                          <span className="ml-1.5 font-medium text-slate-400 dark:text-slate-500">
                            · Hidden by Full-Day Override
                          </span>
                        )}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setCommentTaskId((cur) => (cur === t.id ? null : t.id))}
                        aria-label={`Comment on "${t.title}"`}
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors ${
                          commentTaskId === t.id || (t.comments?.length ?? 0) > 0
                            ? 'bg-sky-50 text-[#0E4E7B] dark:bg-sky-950/50 dark:text-sky-300'
                            : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800'
                        }`}
                      >
                        <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          Comment{t.comments && t.comments.length > 0 ? ` (${t.comments.length})` : ''}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteOneOff(t.id)}
                        aria-label={`Delete "${t.title}"`}
                        className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <CommentsThread
                    comments={t.comments}
                    composerOpen={commentTaskId === t.id}
                    privacyBlur={privacyBlur}
                    placeholder="Add notes or details for this scheduled task..."
                    onCloseComposer={() => setCommentTaskId(null)}
                    onAddComment={(text) => onAddOneOffComment(t.id, text)}
                    onEditComment={(commentId, text) => onEditOneOffComment(t.id, commentId, text)}
                    onDeleteComment={(commentId) => onDeleteOneOffComment(t.id, commentId)}
                  />
                </div>
                );
              })
            )}
          </div>
        </section>

        {/* Right: Recurring Daily Routine Overrides for Selected Date */}
        <section className="border-t border-slate-200/80 pt-6 lg:col-span-6 lg:border-t-0 lg:border-l lg:pl-8 lg:pt-0 dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 pb-3 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <Repeat className="h-4 w-4 text-[#0E4E7B]" aria-hidden="true" />
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                Recurring Routine Overrides ({selectedDate})
              </h3>
            </div>
            {recurringTasks.length > 0 && (
              <div className="flex items-center gap-1.5">
                {!allRecurringHiddenForDate ? (
                  <button
                    type="button"
                    onClick={() => {
                      recurringTasks.forEach((task) => {
                        onSetRecurringDayOverride(selectedDate, task.id, { hiddenForDay: true });
                      });
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    <EyeOff className="h-3 w-3" aria-hidden="true" />
                    <span>Hide All</span>
                  </button>
                ) : null}
                {hiddenRecurringCount > 0 ? (
                  <button
                    type="button"
                    onClick={() => {
                      recurringTasks.forEach((task) => {
                        const eff = getEffectiveRecurringTask(task, selectedDate, overridesByDate);
                        if (eff.hiddenForDay) {
                          onSetRecurringDayOverride(selectedDate, task.id, { hiddenForDay: false });
                        }
                      });
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-2 py-1 text-[11px] font-medium text-[#0E4E7B] hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-300"
                  >
                    <Eye className="h-3 w-3" aria-hidden="true" />
                    <span>Restore All</span>
                  </button>
                ) : null}
              </div>
            )}
          </div>

          {fullOverrideHidesRegular && (
            <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
              All regular routines below are currently hidden on {selectedDate} because Full-Day Override is set to &ldquo;Only This Override&rdquo;.
            </div>
          )}

          <p className="mt-2.5 text-xs text-slate-500 dark:text-slate-400">
            Adjust or pause any daily routine strictly for {selectedDate}. Other days automatically keep your base template.
          </p>

          <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
            {recurringTasks.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                No recurring daily tasks created yet.
              </p>
            ) : (
              recurringTasks.map((baseTask) => {
                const effective = getEffectiveRecurringTask(
                  baseTask,
                  selectedDate,
                  overridesByDate
                );
                const isEditingThis = editingOverrideTaskId === baseTask.id;

                return (
                  <div key={baseTask.id} className="py-3.5">
                    {isEditingThis ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (!overrideTitle.trim()) return;
                          onSetRecurringDayOverride(selectedDate, baseTask.id, {
                            title: overrideTitle.trim(),
                            priority: overridePriority,
                            hiddenForDay: false,
                          });
                          setEditingOverrideTaskId(null);
                        }}
                        className="space-y-2.5"
                      >
                        <input
                          type="text"
                          autoFocus
                          value={overrideTitle}
                          onChange={(e) => setOverrideTitle(e.target.value)}
                          className="w-full rounded-lg border border-[#0E4E7B] bg-white px-3 py-1.5 text-sm dark:bg-slate-950"
                        />
                        <div className="flex items-center justify-between gap-2">
                          <select
                            value={overridePriority}
                            onChange={(e) => setOverridePriority(e.target.value as Priority)}
                            className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-800"
                          >
                            <option value="high">High priority</option>
                            <option value="medium">Medium priority</option>
                            <option value="low">Low priority</option>
                          </select>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingOverrideTaskId(null)}
                              className="rounded px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-100 dark:text-slate-400"
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              className="rounded bg-[#0E4E7B] px-3 py-1 text-xs font-semibold text-white"
                            >
                              Save for {selectedDate}
                            </button>
                          </div>
                        </div>
                      </form>
                    ) : (
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p
                            className={`text-sm font-medium transition-[filter] duration-150 ${
                              privacyBlur ? 'blur-[5px] select-none' : ''
                            } ${
                              effective.hiddenForDay || fullOverrideHidesRegular
                                ? 'line-through text-slate-400 dark:text-slate-500'
                                : 'text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {effective.title}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                            {effective.priority.charAt(0).toUpperCase() +
                              effective.priority.slice(1)}{' '}
                            priority
                            {effective.hiddenForDay ? (
                              <span className="ml-1.5 font-medium text-amber-600 dark:text-amber-400">
                                · Hidden on {selectedDate}
                              </span>
                            ) : fullOverrideHidesRegular ? (
                              <span className="ml-1.5 font-medium text-slate-400 dark:text-slate-500">
                                · Hidden by Full-Day Override
                              </span>
                            ) : effective.hasTodayOverride ? (
                              <span className="ml-1.5 font-medium text-[#0E4E7B] dark:text-sky-400">
                                · Custom override active
                              </span>
                            ) : null}
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingOverrideTaskId(baseTask.id);
                              setOverrideTitle(effective.title);
                              setOverridePriority(effective.priority);
                            }}
                            className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                          >
                            Customize
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              onSetRecurringDayOverride(selectedDate, baseTask.id, {
                                hiddenForDay: !effective.hiddenForDay,
                              })
                            }
                            title={effective.hiddenForDay ? 'Restore for this date' : 'Pause for this date'}
                            className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                          >
                            {effective.hiddenForDay ? (
                              <Eye className="h-3.5 w-3.5" />
                            ) : (
                              <EyeOff className="h-3.5 w-3.5" />
                            )}
                          </button>

                          {effective.hasTodayOverride && (
                            <button
                              type="button"
                              onClick={() =>
                                onSetRecurringDayOverride(selectedDate, baseTask.id, null)
                              }
                              title="Revert to default template"
                              className="rounded-md p-1.5 text-slate-400 hover:text-slate-800 dark:hover:text-slate-100"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>

      <ConfirmDialog
        open={confirmDeleteOpen}
        title={`Remove all data for ${selectedDate}?`}
        description="This permanently deletes scheduled one-off tasks, day overrides, notes, hydration counts, and history logs for this date. Recurring daily templates are kept."
        confirmLabel="Remove Day"
        variant="danger"
        onConfirm={() => {
          onDeleteDay(selectedDate);
          setConfirmDeleteOpen(false);
        }}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </div>
  );
}
