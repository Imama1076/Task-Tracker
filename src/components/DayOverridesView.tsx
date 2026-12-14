import { FormEvent, useState } from 'react';
import {
  Briefcase,
  CalendarDays,
  Eye,
  EyeOff,
  MessageSquare,
  Plus,
  Repeat,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {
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
  recurringTasks: RecurringTask[];
  oneOffTasks: OneOffTask[];
  overridesByDate: Record<string, Record<string, RecurringDayOverride>>;
  privacyBlur?: boolean;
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
}

export function DayOverridesView({
  todayKey,
  recurringTasks,
  oneOffTasks,
  overridesByDate,
  privacyBlur = false,
  onAddScheduledOneOff,
  onSetRecurringDayOverride,
  onDeleteOneOff,
  onAddOneOffComment,
  onEditOneOffComment,
  onDeleteOneOffComment,
  onDeleteDay,
}: DayOverridesViewProps) {
  const [selectedDate, setSelectedDate] = useState<string>(todayKey);
  const [newTitle, setNewTitle] = useState('');
  const [newPriority, setNewPriority] = useState<Priority>('medium');
  const [newCategory, setNewCategory] = useState<TaskCategory>('general');
  const [commentTaskId, setCommentTaskId] = useState<string | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const [editingOverrideTaskId, setEditingOverrideTaskId] = useState<string | null>(null);
  const [overrideTitle, setOverrideTitle] = useState('');
  const [overridePriority, setOverridePriority] = useState<Priority>('medium');

  const dateOneOffs = oneOffTasks.filter(
    (t) => !t.archived && t.scheduledDate === selectedDate
  );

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
    <div className="space-y-6">
      {/* Header & Date Selector */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-end sm:justify-between dark:border-slate-800">
        <div>
          <h2 className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Day-Specific Schedule &amp; Overrides
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Add tasks for a specific calendar day or customize/pause a recurring routine for one particular date without changing future days.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedDate(shiftDateKey(todayKey, -1))}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
              selectedDate === shiftDateKey(todayKey, -1)
                ? 'border-[#0D8EFF] bg-sky-50 text-sky-800 dark:border-sky-400 dark:bg-sky-950/60 dark:text-sky-200'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
            }`}
          >
            Yesterday
          </button>
          <button
            type="button"
            onClick={() => setSelectedDate(todayKey)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
              selectedDate === todayKey
                ? 'border-[#0D8EFF] bg-sky-50 text-sky-800 dark:border-sky-400 dark:bg-sky-950/60 dark:text-sky-200'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
            }`}
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => setSelectedDate(shiftDateKey(todayKey, 1))}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
              selectedDate === shiftDateKey(todayKey, 1)
                ? 'border-[#0D8EFF] bg-sky-50 text-sky-800 dark:border-sky-400 dark:bg-sky-950/60 dark:text-sky-200'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
            }`}
          >
            Tomorrow
          </button>
          <input
            type="date"
            aria-label="Choose specific date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value || todayKey)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
          <button
            type="button"
            onClick={() => setConfirmDeleteOpen(true)}
            title={`Remove all tasks, overrides, and logs for ${selectedDate}`}
            className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50/70 px-3 py-1.5 text-xs font-medium text-red-700 transition-colors hover:bg-red-100 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300 dark:hover:bg-red-950/70"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Remove Day</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Schedule One-Off Task for Selected Date */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
            <CalendarDays className="h-4 w-4 text-[#0D8EFF]" aria-hidden="true" />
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
              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0D8EFF] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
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
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D8EFF] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0A7AE0]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Schedule for Date</span>
              </button>
            </div>
          </form>

          <div className="mt-5 divide-y divide-slate-100 dark:divide-slate-800">
            {dateOneOffs.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                No date-specific tasks scheduled for {selectedDate}.
              </p>
            ) : (
              dateOneOffs.map((t) => (
                <div key={t.id} className="py-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p
                        className={`text-sm font-medium text-slate-900 dark:text-slate-100 transition-[filter] duration-150 ${
                          privacyBlur ? 'blur-[5px] select-none' : ''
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
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setCommentTaskId((cur) => (cur === t.id ? null : t.id))}
                        aria-label={`Comment on "${t.title}"`}
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors ${
                          commentTaskId === t.id || (t.comments?.length ?? 0) > 0
                            ? 'bg-sky-50 text-[#0D8EFF] dark:bg-sky-950/50 dark:text-sky-300'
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
              ))
            )}
          </div>
        </section>

        {/* Right: Recurring Daily Routine Overrides for Selected Date */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
            <Repeat className="h-4 w-4 text-[#0D8EFF]" aria-hidden="true" />
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
              Recurring Routine Overrides ({selectedDate})
            </h3>
          </div>

          <p className="mt-2.5 text-xs text-slate-500 dark:text-slate-400">
            Adjust or pause any daily routine strictly for {selectedDate}. Tomorrow automatically reverts to your base template.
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
                          className="w-full rounded-lg border border-[#0D8EFF] bg-white px-3 py-1.5 text-sm dark:bg-slate-950"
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
                              className="rounded bg-[#0D8EFF] px-3 py-1 text-xs font-semibold text-white"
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
                              effective.hiddenForDay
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
                            {effective.hasTodayOverride && (
                              <span className="ml-1.5 font-medium text-indigo-600 dark:text-indigo-400">
                                · {effective.hiddenForDay ? 'Paused on this date' : 'Custom override active'}
                              </span>
                            )}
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
