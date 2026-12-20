import { FormEvent, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowLeftRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  MessageSquare,
  MessageSquareWarning,
  Minus,
  Plus,
  RotateCcw,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import { Priority, TaskCategory, WeeklyGoal } from '../types/tracker';
import { formatReadableDate, getWeekRangeLabel, getWeekStartKey, shiftWeekStartKey } from '../utils/date';
import { CommentsThread } from './CommentsThread';

interface WeeklyGoalsViewProps {
  currentWeekStart: string;
  todayKey: string;
  goals: WeeklyGoal[];
  privacyBlur?: boolean;
  minJustificationLength: number;
  onAddGoal: (payload: {
    title: string;
    weekStart: string;
    priority: Priority;
    category: TaskCategory;
    targetCount: number;
  }) => void;
  onUpdateProgress: (goalId: string, delta: number) => void;
  onMarkAchieved: (goalId: string) => void;
  onMarkAlternative: (goalId: string, alternativeText: string) => void;
  onMarkMissedWithJustification: (goalId: string, justification: string) => void;
  onAddGoalComment: (goalId: string, text: string) => void;
  onEditGoalComment: (goalId: string, commentId: string, text: string) => void;
  onDeleteGoalComment: (goalId: string, commentId: string) => void;
  onAddGoalDailyLog: (payload: {
    goalId: string;
    dateKey: string;
    workDone: string;
    minutesSpent?: number;
    progressDelta?: number;
  }) => void;
  onDeleteGoalDailyLog: (goalId: string, logId: string) => void;
  onReopenGoal: (goalId: string) => void;
  onEditGoal: (
    goalId: string,
    updates: { title: string; priority: Priority; targetCount: number }
  ) => void;
  onDeleteGoal: (goalId: string) => void;
  onCarryToCurrentWeek: (goal: WeeklyGoal) => void;
}

const WEEKLY_QUICK_REASONS = [
  'High-priority client work took precedence',
  'Scope shifted mid-week',
  'Underestimated time required',
  'Paused intentionally to recover',
];

const WEEKLY_ALT_REASONS = [
  'Completed a smaller substitute milestone instead',
  'Switched to lower-intensity routine this week',
];

export function WeeklyGoalsView({
  currentWeekStart,
  todayKey,
  goals,
  privacyBlur = false,
  minJustificationLength,
  onAddGoal,
  onUpdateProgress,
  onMarkAchieved,
  onMarkAlternative,
  onMarkMissedWithJustification,
  onAddGoalComment,
  onEditGoalComment,
  onDeleteGoalComment,
  onAddGoalDailyLog,
  onDeleteGoalDailyLog,
  onReopenGoal,
  onEditGoal,
  onDeleteGoal,
  onCarryToCurrentWeek,
}: WeeklyGoalsViewProps) {
  const [selectedWeek, setSelectedWeek] = useState(currentWeekStart);
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState<Priority>('high');
  const [category, setCategory] = useState<TaskCategory>('general');
  const [targetCount, setTargetCount] = useState<number>(3);
  const [formError, setFormError] = useState('');

  const [drawerGoalId, setDrawerGoalId] = useState<string | null>(null);
  const [drawerMode, setDrawerMode] = useState<'alternative' | 'justify'>('justify');
  const [drawerText, setDrawerText] = useState('');
  const [drawerError, setDrawerError] = useState('');
  const [commentGoalId, setCommentGoalId] = useState<string | null>(null);
  const [logComposerGoalId, setLogComposerGoalId] = useState<string | null>(null);
  const [logDateInput, setLogDateInput] = useState<string>(todayKey);
  const [logWorkInput, setLogWorkInput] = useState('');
  const [logMinutesInput, setLogMinutesInput] = useState('');
  const [logIncrement, setLogIncrement] = useState(true);

  const [editingGoalId, setEditingGoalId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editPriority, setEditPriority] = useState<Priority>('medium');
  const [editTarget, setEditTarget] = useState<number>(1);

  const weekGoals = goals.filter((g) => g.weekStart === selectedWeek);
  const achievedCount = weekGoals.filter((g) => g.status === 'achieved').length;
  const altCount = weekGoals.filter((g) => g.status === 'alternative').length;
  const missedCount = weekGoals.filter((g) => g.status === 'missed').length;
  const isCurrentWeek = selectedWeek === currentWeekStart;
  const isPastWeek = selectedWeek < getWeekStartKey();

  const handleCreate = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      setFormError('Enter a clear weekly goal title.');
      return;
    }
    onAddGoal({
      title: trimmed,
      weekStart: selectedWeek,
      priority,
      category,
      targetCount: Math.max(1, targetCount),
    });
    setTitle('');
    setFormError('');
  };

  const openDrawer = (goal: WeeklyGoal, mode: 'alternative' | 'justify') => {
    setEditingGoalId(null);
    if (drawerGoalId === goal.id && drawerMode === mode) {
      setDrawerGoalId(null);
      return;
    }
    setDrawerGoalId(goal.id);
    setDrawerMode(mode);
    setDrawerText(mode === 'alternative' ? goal.alternativeText ?? '' : goal.justification ?? '');
    setDrawerError('');
  };

  const handleSaveDrawer = (e: FormEvent, goalId: string) => {
    e.preventDefault();
    const cleaned = drawerText.trim();
    if (cleaned.length < minJustificationLength) {
      setDrawerError(
        drawerMode === 'alternative'
          ? `Describe what you did instead (at least ${minJustificationLength} characters).`
          : `Please enter a valid justification (at least ${minJustificationLength} characters).`
      );
      return;
    }
    if (drawerMode === 'alternative') {
      onMarkAlternative(goalId, cleaned);
    } else {
      onMarkMissedWithJustification(goalId, cleaned);
    }
    setDrawerGoalId(null);
    setDrawerText('');
    setDrawerError('');
  };

  return (
    <div className="space-y-6">
      {/* Header & Week Navigation */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-end sm:justify-between dark:border-slate-800">
        <div>
          <h2 className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Weekly Goals
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Set weekly targets, log alternatives if plans adapt, or record valid justifications if missed.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setSelectedWeek((w) => shiftWeekStartKey(w, -1))}
              aria-label="Previous week"
              className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="px-3 font-mono text-xs font-medium tabular-nums text-slate-800 dark:text-slate-200 whitespace-nowrap shrink-0">
              {getWeekRangeLabel(selectedWeek)}
            </span>
            <button
              type="button"
              onClick={() => setSelectedWeek((w) => shiftWeekStartKey(w, 1))}
              aria-label="Next week"
              className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          {!isCurrentWeek && (
            <button
              type="button"
              onClick={() => setSelectedWeek(currentWeekStart)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-[#0E4E7B] hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              This Week
            </button>
          )}
        </div>
      </div>

      {/* Add Weekly Goal Form */}
      <form
        onSubmit={handleCreate}
        className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12 md:items-end">
          <div className="md:col-span-5">
            <label
              htmlFor="weekly-goal-title"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Goal title
            </label>
            <input
              id="weekly-goal-title"
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (formError) setFormError('');
              }}
              placeholder="e.g., 4 gym sessions or ship client redesign"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0E4E7B] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div className="md:col-span-2">
            <label
              htmlFor="weekly-goal-target"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Target
            </label>
            <input
              id="weekly-goal-target"
              type="number"
              min={1}
              max={999}
              value={targetCount}
              onChange={(e) => setTargetCount(Math.max(1, Number(e.target.value) || 1))}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-[#0E4E7B] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div className="md:col-span-2">
            <label
              htmlFor="weekly-goal-category"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Category
            </label>
            <select
              id="weekly-goal-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as TaskCategory)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0E4E7B] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              <option value="general">General</option>
              <option value="client">Client Work</option>
            </select>
          </div>

          <div className="md:col-span-1">
            <label
              htmlFor="weekly-goal-priority"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Priority
            </label>
            <select
              id="weekly-goal-priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value as Priority)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm text-slate-900 focus:border-[#0E4E7B] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              <option value="high">High</option>
              <option value="medium">Med</option>
              <option value="low">Low</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#0E4E7B] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#135D90] active:scale-[0.98] whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add Goal</span>
            </button>
          </div>
        </div>
        {formError && <p className="mt-2 text-xs text-red-600 dark:text-red-400">{formError}</p>}
      </form>

      {/* Summary line */}
      <div className="text-xs text-slate-600 dark:text-slate-400">
        <span className="font-mono font-semibold tabular-nums">{weekGoals.length}</span> goals for{' '}
        {getWeekRangeLabel(selectedWeek)} ·{' '}
        <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
          {achievedCount} achieved
        </span>
        {altCount > 0 && (
          <>
            {' · '}
            <span className="font-mono tabular-nums text-cyan-700 dark:text-cyan-400">
              {altCount} alternative
            </span>
          </>
        )}
        {missedCount > 0 && (
          <>
            {' · '}
            <span className="font-mono tabular-nums text-amber-700 dark:text-amber-400">
              {missedCount} justified
            </span>
          </>
        )}
      </div>

      {/* Goals Grid */}
      {weekGoals.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white/70 px-6 py-12 text-center dark:border-slate-800 dark:bg-slate-900/50">
          <Target className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
          <h3 className="mt-3 font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            No weekly goals added yet
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Add your own weekly milestones or habit targets above.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <AnimatePresence initial={false}>
            {weekGoals.map((goal) => {
              const pct = Math.min(
                100,
                Math.round((goal.currentCount / Math.max(1, goal.targetCount)) * 100)
              );
              const isAchieved = goal.status === 'achieved';
              const isAlt = goal.status === 'alternative';
              const isMissed = goal.status === 'missed';
              const isDrawerOpen = drawerGoalId === goal.id;
              const isEditing = editingGoalId === goal.id;

              return (
                <motion.article
                  key={goal.id}
                  layout="position"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.97 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className={`rounded-xl border p-5 transition-colors ${
                    isAchieved
                      ? 'border-emerald-200 bg-emerald-50/40 dark:border-emerald-900/50 dark:bg-emerald-950/15'
                      : isAlt
                      ? 'border-cyan-200 bg-cyan-50/40 dark:border-cyan-900/50 dark:bg-cyan-950/15'
                      : isMissed
                      ? 'border-amber-200 bg-amber-50/40 dark:border-amber-900/50 dark:bg-amber-950/15'
                      : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
                  }`}
                >
                  {isEditing ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!editTitle.trim()) return;
                        onEditGoal(goal.id, {
                          title: editTitle.trim(),
                          priority: editPriority,
                          targetCount: Math.max(1, editTarget),
                        });
                        setEditingGoalId(null);
                      }}
                      className="space-y-3"
                    >
                      <input
                        type="text"
                        autoFocus
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        className="w-full rounded-lg border border-[#0E4E7B] bg-white px-3 py-2 text-sm dark:bg-slate-950"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            min={1}
                            max={999}
                            value={editTarget}
                            onChange={(e) => setEditTarget(Math.max(1, Number(e.target.value) || 1))}
                            className="w-20 rounded-md border border-slate-300 bg-white px-2.5 py-1 font-mono text-xs tabular-nums dark:border-slate-700 dark:bg-slate-950"
                          />
                          <select
                            value={editPriority}
                            onChange={(e) => setEditPriority(e.target.value as Priority)}
                            className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-950"
                          >
                            <option value="high">High</option>
                            <option value="medium">Medium</option>
                            <option value="low">Low</option>
                          </select>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingGoalId(null)}
                            className="rounded-md px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-100 dark:text-slate-400"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            className="rounded-md bg-[#0E4E7B] px-3 py-1 text-xs font-semibold text-white"
                          >
                            Save
                          </button>
                        </div>
                      </div>
                    </form>
                  ) : (
                    <>
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3
                            className={`font-display text-base font-semibold leading-snug text-slate-900 dark:text-slate-100 transition-[filter] duration-150 ${
                              privacyBlur ? 'blur-[5px] select-none' : ''
                            }`}
                          >
                            {goal.title}
                          </h3>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                            {goal.category === 'client' && (
                              <>
                                <span className="font-medium text-sky-700 dark:text-sky-400">
                                  Client Work
                                </span>
                                <span aria-hidden="true">·</span>
                              </>
                            )}
                            <span
                              className={
                                goal.priority === 'high'
                                  ? 'font-medium text-red-700 dark:text-red-400'
                                  : goal.priority === 'medium'
                                  ? 'font-medium text-amber-700 dark:text-amber-400'
                                  : ''
                              }
                            >
                              {goal.priority.charAt(0).toUpperCase() + goal.priority.slice(1)} priority
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              {goal.currentCount} / {goal.targetCount} ({pct}%)
                            </span>
                            {isAchieved && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-medium text-emerald-700 dark:text-emerald-400">
                                  Achieved
                                </span>
                              </>
                            )}
                            {isAlt && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-medium text-cyan-700 dark:text-cyan-400">
                                  Alternative logged
                                </span>
                              </>
                            )}
                            {isMissed && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-medium text-amber-700 dark:text-amber-400">
                                  Justified
                                </span>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              setCommentGoalId((cur) => (cur === goal.id ? null : goal.id))
                            }
                            aria-label={`Comment on goal "${goal.title}"`}
                            title="Add a comment or progress note"
                            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors ${
                              commentGoalId === goal.id || (goal.comments?.length ?? 0) > 0
                                ? 'bg-sky-50 text-[#0E4E7B] dark:bg-sky-950/50 dark:text-sky-300'
                                : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200'
                            }`}
                          >
                            <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                            <span className="hidden sm:inline">
                              Comment
                              {goal.comments && goal.comments.length > 0
                                ? ` (${goal.comments.length})`
                                : ''}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDrawerGoalId(null);
                              setEditingGoalId(goal.id);
                              setEditTitle(goal.title);
                              setEditPriority(goal.priority);
                              setEditTarget(goal.targetCount);
                            }}
                            aria-label={`Edit goal "${goal.title}"`}
                            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteGoal(goal.id)}
                            aria-label={`Delete goal "${goal.title}"`}
                            className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="mt-3.5 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <motion.div
                          initial={false}
                          animate={{ width: `${pct}%` }}
                          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                          className={`h-full ${
                            isAchieved
                              ? 'bg-emerald-600'
                              : isAlt
                              ? 'bg-cyan-500'
                              : isMissed
                              ? 'bg-amber-500'
                              : 'bg-[#0E4E7B]'
                          }`}
                        />
                      </div>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onUpdateProgress(goal.id, -1)}
                            disabled={goal.currentCount <= 0}
                            aria-label="Decrease progress"
                            className="rounded-md border border-slate-200 bg-slate-50 p-1.5 text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="min-w-[3.5rem] text-center font-mono text-xs font-semibold tabular-nums text-slate-800 dark:text-slate-200">
                            {goal.currentCount} / {goal.targetCount}
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateProgress(goal.id, 1)}
                            aria-label="Increase progress"
                            className="rounded-md border border-slate-200 bg-slate-50 p-1.5 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {goal.status === 'active' ? (
                            <>
                              <button
                                type="button"
                                onClick={() => onMarkAchieved(goal.id)}
                                className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Achieved</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => openDrawer(goal, 'alternative')}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:border-cyan-300 hover:bg-cyan-50 hover:text-cyan-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                              >
                                <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Alternative</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => openDrawer(goal, 'justify')}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                              >
                                <MessageSquareWarning className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Did Not Do</span>
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => onReopenGoal(goal.id)}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                              >
                                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                                <span>Reopen</span>
                              </button>
                              {isPastWeek && (
                                <button
                                  type="button"
                                  onClick={() => onCarryToCurrentWeek(goal)}
                                  className="rounded-md bg-sky-50 px-2.5 py-1 text-xs font-medium text-sky-700 hover:bg-sky-100 dark:bg-sky-950/60 dark:text-sky-300"
                                >
                                  Move to This Week
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </div>

                      {/* Alternative / Justification Saved Callout */}
                      {(isAlt || isMissed) && !isDrawerOpen && (
                        <div className="mt-3.5 rounded-lg border border-slate-200/80 bg-white/85 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-950/60">
                          <div className="flex items-start justify-between gap-2">
                            <p
                              className={`leading-relaxed text-slate-700 dark:text-slate-300 transition-[filter] duration-150 ${
                                privacyBlur ? 'blur-[5px] select-none' : ''
                              }`}
                            >
                              <span
                                className={`font-semibold ${
                                  isAlt
                                    ? 'text-cyan-800 dark:text-cyan-300'
                                    : 'text-amber-800 dark:text-amber-300'
                                }`}
                              >
                                {isAlt ? 'Alternative done: ' : 'Justification: '}
                              </span>
                              {isAlt ? goal.alternativeText : goal.justification}
                            </p>
                            <button
                              type="button"
                              onClick={() => openDrawer(goal, isAlt ? 'alternative' : 'justify')}
                              className="shrink-0 font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400"
                            >
                              Edit
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Daily Work Logs for this Goal */}
                      <div className="mt-3.5 border-t border-slate-100 pt-3 dark:border-slate-800/80">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                            Daily work log
                            {goal.dailyLogs && goal.dailyLogs.length > 0
                              ? ` · ${goal.dailyLogs.length} ${
                                  goal.dailyLogs.length === 1 ? 'day entry' : 'entries'
                                }`
                              : ''}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              if (logComposerGoalId === goal.id) {
                                setLogComposerGoalId(null);
                              } else {
                                setLogComposerGoalId(goal.id);
                                setLogDateInput(todayKey);
                                setLogWorkInput('');
                                setLogMinutesInput('');
                              }
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-[#0E4E7B] hover:bg-sky-50 dark:border-slate-700 dark:bg-slate-800 dark:text-sky-300"
                          >
                            <Plus className="h-3 w-3" aria-hidden="true" />
                            <span>Log Daily Work</span>
                          </button>
                        </div>

                        {logComposerGoalId === goal.id && (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              const cleaned = logWorkInput.trim();
                              if (!cleaned) return;
                              const mins = logMinutesInput.trim()
                                ? Math.max(1, Math.min(1440, Math.round(Number(logMinutesInput) || 0)))
                                : undefined;
                              onAddGoalDailyLog({
                                goalId: goal.id,
                                dateKey: logDateInput || todayKey,
                                workDone: cleaned,
                                minutesSpent: mins && mins > 0 ? mins : undefined,
                                progressDelta: logIncrement ? 1 : 0,
                              });
                              setLogWorkInput('');
                              setLogMinutesInput('');
                              setLogComposerGoalId(null);
                            }}
                            className="mt-2 space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950"
                          >
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                              <input
                                type="date"
                                value={logDateInput}
                                max={todayKey}
                                onChange={(e) => setLogDateInput(e.target.value)}
                                aria-label="Log date"
                                className="rounded-md border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs text-slate-900 sm:col-span-3 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                              />
                              <input
                                type="text"
                                value={logWorkInput}
                                onChange={(e) => setLogWorkInput(e.target.value)}
                                placeholder="What did you work on for this goal?"
                                className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 sm:col-span-7 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                              />
                              <input
                                type="number"
                                min={0}
                                max={1440}
                                value={logMinutesInput}
                                onChange={(e) => setLogMinutesInput(e.target.value)}
                                placeholder="Min"
                                aria-label="Minutes spent"
                                className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-center font-mono text-xs tabular-nums text-slate-900 sm:col-span-2 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                              />
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-400">
                                <input
                                  type="checkbox"
                                  checked={logIncrement}
                                  onChange={(e) => setLogIncrement(e.target.checked)}
                                  className="h-3.5 w-3.5 rounded border-slate-300 text-[#0E4E7B]"
                                />
                                <span>Add +1 to goal count</span>
                              </label>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setLogComposerGoalId(null)}
                                  className="rounded px-2 py-1 text-[11px] font-medium text-slate-500 hover:bg-slate-200 dark:text-slate-400"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="submit"
                                  disabled={!logWorkInput.trim()}
                                  className="rounded-md bg-[#0E4E7B] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#135D90] disabled:opacity-45"
                                >
                                  Save Entry
                                </button>
                              </div>
                            </div>
                          </form>
                        )}

                        {goal.dailyLogs && goal.dailyLogs.length > 0 && (
                          <div className="mt-2 space-y-1.5">
                            {[...goal.dailyLogs]
                              .sort((a, b) => (a.dateKey < b.dateKey ? 1 : a.createdAt < b.createdAt ? 1 : -1))
                              .map((log) => (
                                <div
                                  key={log.id}
                                  className="flex items-start justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs dark:bg-slate-950/60"
                                >
                                  <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-slate-500 dark:text-slate-400">
                                      <span className="font-mono font-semibold text-[#0E4E7B] dark:text-sky-300">
                                        {formatReadableDate(log.dateKey, todayKey)}
                                      </span>
                                      {log.minutesSpent && log.minutesSpent > 0 && (
                                        <>
                                          <span aria-hidden="true">·</span>
                                          <span className="inline-flex items-center gap-0.5 font-mono tabular-nums">
                                            <Clock className="h-2.5 w-2.5" aria-hidden="true" />
                                            {log.minutesSpent}m
                                          </span>
                                        </>
                                      )}
                                      {log.progressDelta && log.progressDelta > 0 && (
                                        <>
                                          <span aria-hidden="true">·</span>
                                          <span className="font-mono text-emerald-700 dark:text-emerald-400">
                                            +{log.progressDelta}
                                          </span>
                                        </>
                                      )}
                                    </div>
                                    <p
                                      className={`mt-0.5 text-slate-700 dark:text-slate-300 ${
                                        privacyBlur ? 'blur-[4px] select-none' : ''
                                      }`}
                                    >
                                      {log.workDone}
                                    </p>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => onDeleteGoalDailyLog(goal.id, log.id)}
                                    aria-label="Delete daily log entry"
                                    className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                </div>
                              ))}
                          </div>
                        )}
                      </div>

                      <CommentsThread
                        comments={goal.comments}
                        composerOpen={commentGoalId === goal.id}
                        privacyBlur={privacyBlur}
                        placeholder="Write what you accomplished or notes for this weekly goal..."
                        onCloseComposer={() => setCommentGoalId(null)}
                        onAddComment={(text) => onAddGoalComment(goal.id, text)}
                        onEditComment={(commentId, text) =>
                          onEditGoalComment(goal.id, commentId, text)
                        }
                        onDeleteComment={(commentId) =>
                          onDeleteGoalComment(goal.id, commentId)
                        }
                      />

                      {/* Drawer */}
                      <AnimatePresence initial={false}>
                        {isDrawerOpen && (
                          <motion.form
                            initial={{ opacity: 0, y: -4 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -4 }}
                            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                            onSubmit={(e) => handleSaveDrawer(e, goal.id)}
                            className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950"
                          >
                            <div className="flex items-center justify-between">
                              <label
                                htmlFor={`wg-drawer-${goal.id}`}
                                className="text-xs font-semibold text-slate-800 dark:text-slate-200"
                              >
                                {drawerMode === 'alternative'
                                  ? 'What alternative goal/action did you complete instead?'
                                  : 'Valid justification for missing this weekly goal'}
                              </label>
                              <button
                                type="button"
                                onClick={() => setDrawerGoalId(null)}
                                aria-label="Close drawer"
                                className="text-slate-400 hover:text-slate-700"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>

                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {(drawerMode === 'alternative'
                                ? WEEKLY_ALT_REASONS
                                : WEEKLY_QUICK_REASONS
                              ).map((reason) => (
                                <button
                                  key={reason}
                                  type="button"
                                  onClick={() => {
                                    setDrawerText((prev) =>
                                      prev.trim() ? `${prev.trim()}. ${reason}` : reason
                                    );
                                    setDrawerError('');
                                  }}
                                  className="rounded border border-slate-200 bg-white px-2 py-0.5 text-xs text-slate-600 hover:border-[#0E4E7B] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                                >
                                  + {reason}
                                </button>
                              ))}
                            </div>

                            <textarea
                              id={`wg-drawer-${goal.id}`}
                              rows={3}
                              autoFocus
                              value={drawerText}
                              onChange={(e) => {
                                setDrawerText(e.target.value);
                                if (drawerError) setDrawerError('');
                              }}
                              placeholder={
                                drawerMode === 'alternative'
                                  ? 'Write what you accomplished instead...'
                                  : 'Write your valid justification...'
                              }
                              className="mt-2.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0E4E7B] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                            />

                            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                              {drawerError ? (
                                <span className="inline-flex items-center gap-1 text-xs text-red-600 dark:text-red-400">
                                  <AlertCircle className="h-3.5 w-3.5" />
                                  {drawerError}
                                </span>
                              ) : (
                                <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                                  {drawerText.trim().length}/{minJustificationLength} min chars
                                </span>
                              )}

                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setDrawerGoalId(null)}
                                  className="rounded-md px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-200 dark:text-slate-400"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="submit"
                                  className={`rounded-md px-3 py-1.5 text-xs font-semibold text-white ${
                                    drawerMode === 'alternative'
                                      ? 'bg-cyan-600 hover:bg-cyan-700'
                                      : 'bg-amber-600 hover:bg-amber-700'
                                  }`}
                                >
                                  {drawerMode === 'alternative'
                                    ? 'Save Alternative'
                                    : 'Save Justification'}
                                </button>
                              </div>
                            </div>
                          </motion.form>
                        )}
                      </AnimatePresence>
                    </>
                  )}
                </motion.article>
              );
            })}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
