import { FormEvent, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowLeftRight,
  Briefcase,
  Check,
  ChevronDown,
  Clock,
  Edit3,
  EyeOff,
  MessageSquare,
  MessageSquareWarning,
  Minus,
  Pause,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  Sparkles,
  TimerReset,
  Trash2,
  X,
} from 'lucide-react';
import {
  Priority,
  TaskCategory,
  TaskPerformanceRating,
  TaskType,
  UnifiedTaskView,
} from '../types/tracker';
import {
  formatFocusDuration,
  getPerformanceMeta,
  PERFORMANCE_OPTIONS,
} from '../utils/storage';
import { CommentsThread } from './CommentsThread';

interface TaskItemProps {
  task: UnifiedTaskView;
  privacyBlur?: boolean;
  isPastDay?: boolean;
  isTimerRunning: boolean;
  activeClientTasks: UnifiedTaskView[];
  minJustificationLength: number;
  onToggleComplete: (task: UnifiedTaskView) => void;
  onToggleTaskTimer: (task: UnifiedTaskView) => void;
  onResetTaskTimer: (task: UnifiedTaskView) => void;
  onAdjustTaskTimer: (task: UnifiedTaskView, deltaSeconds: number) => void;
  onSetTaskTimerSeconds: (task: UnifiedTaskView, totalSeconds: number) => void;
  onSetTaskTargetMinutes: (task: UnifiedTaskView, targetMinutes?: number) => void;
  onSaveAlternative: (task: UnifiedTaskView, alternativeText: string) => void;
  onSaveJustification: (task: UnifiedTaskView, justification: string) => void;
  onAddComment: (task: UnifiedTaskView, text: string) => void;
  onEditComment: (task: UnifiedTaskView, commentId: string, text: string) => void;
  onDeleteComment: (task: UnifiedTaskView, commentId: string) => void;
  onRestoreActive: (task: UnifiedTaskView) => void;
  onSetPerformanceRating: (
    task: UnifiedTaskView,
    rating: TaskPerformanceRating | undefined
  ) => void;
  onUpdateTask: (
    task: UnifiedTaskView,
    updates: {
      title: string;
      priority: Priority;
      category: TaskCategory;
      type: TaskType;
      scope: 'today-only' | 'template';
    }
  ) => void;
  onHideRecurringForToday: (task: UnifiedTaskView) => void;
  onDeleteTask: (task: UnifiedTaskView) => void;
}

const ALTERNATIVE_SUGGESTIONS = [
  'Did a shorter walk / stretch instead of full exercise',
  'Completed an alternative high-value task',
  'Did a light review session instead',
];

const BASE_SKIP_REASONS = [
  'Rescheduled to tomorrow',
  'Blocked waiting on dependency',
  'Ran out of time today',
  'Needed rest / low energy',
];

const PRIORITY_TEXT: Record<Priority, { label: string; className: string }> = {
  high: {
    label: 'High priority',
    className: 'text-red-700 dark:text-red-400 font-semibold',
  },
  medium: {
    label: 'Medium priority',
    className: 'text-amber-700 dark:text-amber-400 font-medium',
  },
  low: {
    label: 'Low priority',
    className: 'text-slate-600 dark:text-slate-400',
  },
};

export function TaskItem({
  task,
  privacyBlur = false,
  isPastDay = false,
  isTimerRunning,
  activeClientTasks,
  minJustificationLength,
  onToggleComplete,
  onToggleTaskTimer,
  onResetTaskTimer,
  onAdjustTaskTimer,
  onSetTaskTimerSeconds,
  onSetTaskTargetMinutes,
  onSaveAlternative,
  onSaveJustification,
  onAddComment,
  onEditComment,
  onDeleteComment,
  onRestoreActive,
  onSetPerformanceRating,
  onUpdateTask,
  onHideRecurringForToday,
  onDeleteTask,
}: TaskItemProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [commentComposerOpen, setCommentComposerOpen] = useState(false);
  const [ratingOpen, setRatingOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(task.title);
  const [editPriority, setEditPriority] = useState<Priority>(task.priority);
  const [editCategory, setEditCategory] = useState<TaskCategory>(task.category);
  const [editType, setEditType] = useState<TaskType>(task.type);
  const [editScope, setEditScope] = useState<'today-only' | 'template'>('today-only');

  const [manualHours, setManualHours] = useState('');
  const [manualMinutes, setManualMinutes] = useState('');
  const [customTargetInput, setCustomTargetInput] = useState(
    task.targetMinutes && ![15, 30, 45, 60, 90].includes(task.targetMinutes)
      ? String(task.targetMinutes)
      : ''
  );
  const [showCustomTarget, setShowCustomTarget] = useState(
    Boolean(task.targetMinutes && ![15, 30, 45, 60, 90].includes(task.targetMinutes))
  );

  const [drawerMode, setDrawerMode] = useState<'none' | 'alternative' | 'justify'>('none');
  const [drawerText, setDrawerText] = useState('');
  const [drawerError, setDrawerError] = useState('');

  const isCompleted = task.status === 'completed';
  const isAlternative = task.status === 'alternative';
  const isSkipped = task.status === 'skipped';
  const isDeferred = task.status === 'client_deferred';

  const seconds = task.timeSpentSeconds ?? 0;
  const completed15mBlocks = Math.floor(seconds / 900);
  const currentBlockSeconds = seconds % 900;
  const currentBlockPct = Math.round((currentBlockSeconds / 900) * 100);
  const targetPct =
    task.targetMinutes && task.targetMinutes > 0
      ? Math.min(100, Math.round((seconds / (task.targetMinutes * 60)) * 100))
      : null;

  const openDrawer = (mode: 'alternative' | 'justify') => {
    setIsEditing(false);
    if (drawerMode === mode) {
      setDrawerMode('none');
      return;
    }
    setDrawerMode(mode);
    setDrawerText(
      mode === 'alternative' ? task.alternativeText ?? '' : task.justification ?? ''
    );
    setDrawerError('');
  };

  const handleSaveEdit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = editTitle.trim();
    if (!trimmed) return;
    onUpdateTask(task, {
      title: trimmed,
      priority: editPriority,
      category: editCategory,
      type: editType,
      scope: task.type === 'recurring' && editType === 'recurring' ? editScope : 'template',
    });
    setIsEditing(false);
  };

  const handleSubmitDrawer = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = drawerText.trim();
    if (cleaned.length < minJustificationLength) {
      setDrawerError(
        drawerMode === 'alternative'
          ? `Describe what you did instead (at least ${minJustificationLength} characters).`
          : `Provide a valid justification (at least ${minJustificationLength} characters).`
      );
      return;
    }
    if (drawerMode === 'alternative') {
      onSaveAlternative(task, cleaned);
    } else {
      onSaveJustification(task, cleaned);
    }
    setDrawerMode('none');
    setDrawerText('');
    setDrawerError('');
  };

  const appendSuggestion = (text: string) => {
    setDrawerText((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return text;
      if (trimmed.includes(text)) return trimmed;
      return `${trimmed}. ${text}`;
    });
    setDrawerError('');
  };

  const skipReasons = [
    ...activeClientTasks
      .filter((ct) => ct.id !== task.id)
      .slice(0, 2)
      .map((ct) => `Prioritized high-priority client work: "${ct.title}"`),
    ...BASE_SKIP_REASONS,
  ];

  const completedTime = task.completedAt
    ? new Date(task.completedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : null;

  return (
    <motion.div
      layout="position"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.98 }}
      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
      className={`group rounded-xl border transition-all duration-200 ${
        isTimerRunning
          ? 'border-[#0E4E7B] bg-sky-50/40 shadow-sm dark:border-sky-500 dark:bg-sky-950/25'
          : isCompleted
          ? 'border-slate-200/80 bg-slate-50/80 dark:border-slate-800/80 dark:bg-slate-900/50'
          : isAlternative
          ? 'border-cyan-200/90 bg-cyan-50/40 dark:border-cyan-900/50 dark:bg-cyan-950/15'
          : isDeferred
          ? 'border-sky-200/90 bg-sky-50/40 dark:border-sky-900/50 dark:bg-sky-950/15'
          : isSkipped
          ? 'border-amber-200/90 bg-amber-50/40 dark:border-amber-900/50 dark:bg-amber-950/15'
          : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700'
      }`}
    >
      <div className="flex items-start gap-3.5 px-4 py-3.5">
        {/* Completion Checkbox */}
        <button
          type="button"
          onClick={() => {
            if (!isCompleted && !task.performanceRating) {
              setRatingOpen(true);
            }
            onToggleComplete(task);
          }}
          aria-label={isCompleted ? `Mark "${task.title}" active` : `Complete "${task.title}"`}
          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0E4E7B] ${
            isCompleted
              ? 'border-[#0E4E7B] bg-[#0E4E7B] text-white dark:border-sky-500 dark:bg-sky-500'
              : 'border-slate-300 bg-white text-transparent hover:border-[#0E4E7B] dark:border-slate-600 dark:bg-slate-950 dark:hover:border-sky-400'
          }`}
        >
          <motion.span
            initial={false}
            animate={{ scale: isCompleted ? 1 : 0.4, opacity: isCompleted ? 1 : 0 }}
            transition={{ type: 'spring', stiffness: 480, damping: 28 }}
          >
            <Check className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
          </motion.span>
        </button>

        {/* Main Content */}
        <div className="min-w-0 flex-1">
          {isEditing ? (
            <form onSubmit={handleSaveEdit} className="space-y-3">
              <input
                type="text"
                autoFocus
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="w-full rounded-lg border border-[#0E4E7B] bg-white px-3 py-1.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500/20 dark:bg-slate-950 dark:text-slate-100"
              />

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Priority"
                  value={editPriority}
                  onChange={(e) => setEditPriority(e.target.value as Priority)}
                  className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <option value="high">High priority</option>
                  <option value="medium">Medium priority</option>
                  <option value="low">Low priority</option>
                </select>

                <select
                  aria-label="Work category"
                  value={editCategory}
                  onChange={(e) => setEditCategory(e.target.value as TaskCategory)}
                  className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <option value="general">General</option>
                  <option value="client">Client Work</option>
                </select>

                <select
                  aria-label="Task cadence"
                  value={editType}
                  onChange={(e) => setEditType(e.target.value as TaskType)}
                  className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <option value="recurring">Recurring Daily</option>
                  <option value="one-off">One-Time</option>
                </select>
              </div>

              {!isPastDay && task.type === 'recurring' && editType === 'recurring' && (
                <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-950">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    Apply change to:
                  </span>
                  <label className="inline-flex cursor-pointer items-center gap-1.5">
                    <input
                      type="radio"
                      name={`scope-${task.id}`}
                      checked={editScope === 'today-only'}
                      onChange={() => setEditScope('today-only')}
                    />
                    <span className="text-slate-700 dark:text-slate-300">Today only</span>
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-1.5">
                    <input
                      type="radio"
                      name={`scope-${task.id}`}
                      checked={editScope === 'template'}
                      onChange={() => setEditScope('template')}
                    />
                    <span className="text-slate-700 dark:text-slate-300">
                      All future days (template)
                    </span>
                  </label>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                {!isPastDay && task.type === 'recurring' ? (
                  <button
                    type="button"
                    onClick={() => {
                      onHideRecurringForToday(task);
                      setIsEditing(false);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                  >
                    <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Pause for today only</span>
                  </button>
                ) : (
                  <span />
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsEditing(false)}
                    className="rounded-md px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-md bg-[#0E4E7B] px-3 py-1 text-xs font-semibold text-white hover:bg-[#135D90]"
                  >
                    Save Changes
                  </button>
                </div>
              </div>
            </form>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setIsExpanded((v) => !v)}
                className="text-left focus:outline-none"
              >
                <p
                  className={`text-sm leading-snug break-words transition-[filter] duration-150 ${
                    privacyBlur ? 'blur-[5px] select-none' : ''
                  } ${
                    isCompleted
                      ? 'line-through text-slate-500 dark:text-slate-500'
                      : isAlternative
                      ? 'text-slate-800 dark:text-slate-200'
                      : isSkipped || isDeferred
                      ? 'text-slate-600 dark:text-slate-400'
                      : 'font-medium text-slate-900 dark:text-slate-100'
                  }`}
                >
                  {task.title}
                </p>
              </button>

              {/* Zero-Pill Unboxed Metadata */}
              <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1">
                  {task.type === 'recurring' && (
                    <Repeat className="h-3 w-3 text-[#0E4E7B]" aria-hidden="true" />
                  )}
                  <span>{task.type === 'recurring' ? 'Daily Routine' : 'One-Time'}</span>
                </span>

                {task.category === 'client' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 font-medium text-sky-700 dark:text-sky-400">
                      <Briefcase className="h-3 w-3" aria-hidden="true" />
                      <span>Client Work</span>
                    </span>
                  </>
                )}

                <span aria-hidden="true">·</span>
                <span className={PRIORITY_TEXT[task.priority].className}>
                  {PRIORITY_TEXT[task.priority].label}
                </span>

                {(seconds > 0 || isTimerRunning || task.targetMinutes) && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span
                      className={`inline-flex items-center gap-1 font-mono tabular-nums ${
                        isTimerRunning
                          ? 'font-semibold text-[#0E4E7B]'
                          : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      <span>{formatFocusDuration(seconds)}</span>
                      {task.targetMinutes ? (
                        <span className="text-slate-400">/ {task.targetMinutes}m</span>
                      ) : null}
                    </span>
                  </>
                )}

                {task.hasTodayOverride && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-indigo-600 dark:text-indigo-400">
                      Modified for today
                    </span>
                  </>
                )}

                {isCompleted && completedTime && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                      Done {completedTime}
                    </span>
                  </>
                )}

                {isAlternative && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-cyan-700 dark:text-cyan-400">
                      Alternative logged
                    </span>
                  </>
                )}

                {isSkipped && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-amber-700 dark:text-amber-400">
                      Not done (justified)
                    </span>
                  </>
                )}

                {isDeferred && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-sky-700 dark:text-sky-400">
                      Adjusted for client priority
                    </span>
                  </>
                )}

                {task.performanceRating &&
                  (() => {
                    const meta = getPerformanceMeta(task.performanceRating);
                    if (!meta) return null;
                    return (
                      <>
                        <span aria-hidden="true">·</span>
                        <button
                          type="button"
                          onClick={() => setRatingOpen((v) => !v)}
                          title={meta.hint}
                          className={`inline-flex items-center gap-1 font-semibold hover:underline ${meta.textClass}`}
                        >
                          <Sparkles className="h-3 w-3" aria-hidden="true" />
                          <span>{meta.label}</span>
                        </button>
                      </>
                    );
                  })()}
              </div>

              {/* Performance & Learning Quality Selector */}
              <AnimatePresence initial={false}>
                {ratingOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                    className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/90 px-3 py-2 dark:border-slate-800 dark:bg-slate-950/70"
                  >
                    <div className="flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300">
                      <Sparkles className="h-3.5 w-3.5 text-[#0E4E7B] dark:text-sky-400" aria-hidden="true" />
                      <span className="font-medium">How well did you perform &amp; learn?</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {PERFORMANCE_OPTIONS.map((opt) => {
                        const isSelected = task.performanceRating === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            title={opt.hint}
                            onClick={() => {
                              onSetPerformanceRating(task, isSelected ? undefined : opt.value);
                              setRatingOpen(false);
                            }}
                            className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                              isSelected
                                ? opt.activeClass
                                : 'border-slate-200 bg-white text-slate-700 hover:border-[#0E4E7B] hover:text-[#0E4E7B] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-sky-400'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        onClick={() => setRatingOpen(false)}
                        aria-label="Close rating selector"
                        className="rounded p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Alternative Outcome Block */}
              {isAlternative && task.alternativeText && drawerMode === 'none' && (
                <div className="mt-2.5 rounded-lg border border-cyan-200/80 bg-white/85 px-3 py-2 text-xs dark:border-cyan-900/60 dark:bg-slate-950/60">
                  <div className="flex items-start justify-between gap-3">
                    <p
                      className={`leading-relaxed text-slate-700 dark:text-slate-300 transition-[filter] duration-150 ${
                        privacyBlur ? 'blur-[5px] select-none' : ''
                      }`}
                    >
                      <span className="font-semibold text-cyan-800 dark:text-cyan-300">
                        Did instead:{' '}
                      </span>
                      {task.alternativeText}
                    </p>
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openDrawer('alternative')}
                        className="font-medium text-slate-600 hover:text-slate-900 hover:underline dark:text-slate-400 dark:hover:text-slate-100"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => onRestoreActive(task)}
                        className="inline-flex items-center gap-1 font-medium text-[#0E4E7B] hover:underline"
                      >
                        <RotateCcw className="h-3 w-3" aria-hidden="true" />
                        Reopen
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Saved Justification / Client-Deferred Block */}
              {(isSkipped || isDeferred) && task.justification && drawerMode === 'none' && (
                <div
                  className={`mt-2.5 rounded-lg border px-3 py-2 text-xs ${
                    isDeferred
                      ? 'border-sky-200/80 bg-white/85 dark:border-sky-900/60 dark:bg-slate-950/60'
                      : 'border-amber-200/80 bg-white/85 dark:border-amber-900/60 dark:bg-slate-950/60'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <p
                      className={`leading-relaxed text-slate-700 dark:text-slate-300 transition-[filter] duration-150 ${
                        privacyBlur ? 'blur-[5px] select-none' : ''
                      }`}
                    >
                      <span
                        className={`font-semibold ${
                          isDeferred
                            ? 'text-sky-800 dark:text-sky-300'
                            : 'text-amber-800 dark:text-amber-300'
                        }`}
                      >
                        {isDeferred ? 'Schedule Adjustment: ' : 'Justification: '}
                      </span>
                      {task.justification}
                    </p>
                    <div className="flex shrink-0 items-center gap-2">
                      {!isDeferred && (
                        <button
                          type="button"
                          onClick={() => openDrawer('justify')}
                          className="font-medium text-slate-600 hover:text-slate-900 hover:underline dark:text-slate-400 dark:hover:text-slate-100"
                        >
                          Edit
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onRestoreActive(task)}
                        className="inline-flex items-center gap-1 font-medium text-[#0E4E7B] hover:underline"
                      >
                        <RotateCcw className="h-3 w-3" aria-hidden="true" />
                        Reopen
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <CommentsThread
                comments={task.comments}
                composerOpen={commentComposerOpen}
                privacyBlur={privacyBlur}
                placeholder="Write what you did for this task, extra notes, or follow-up details..."
                onCloseComposer={() => setCommentComposerOpen(false)}
                onAddComment={(text) => onAddComment(task, text)}
                onEditComment={(commentId, text) => onEditComment(task, commentId, text)}
                onDeleteComment={(commentId) => onDeleteComment(task, commentId)}
              />
            </>
          )}
        </div>

        {/* Row Action Buttons */}
        {!isEditing && (
          <div className="flex shrink-0 items-center gap-1">
            {/* Live Task Timer Start / Continue / Pause (works on both Today & Previous Days) */}
            <button
              type="button"
              onClick={() => onToggleTaskTimer(task)}
              title={
                isTimerRunning
                  ? 'Pause task timer'
                  : isPastDay || isCompleted
                  ? 'Continue live timer on this task'
                  : 'Start live timer for this task'
              }
              aria-label={
                isTimerRunning
                  ? `Pause timer for ${task.title}`
                  : isPastDay || isCompleted
                  ? `Continue timer for ${task.title}`
                  : `Start timer for ${task.title}`
              }
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                isTimerRunning
                  ? 'bg-[#0E4E7B] text-white shadow-xs'
                  : 'border border-slate-200 bg-white text-slate-700 hover:border-[#0E4E7B] hover:text-[#0E4E7B] dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:border-sky-400 dark:hover:text-sky-300'
              }`}
            >
              {isTimerRunning ? (
                <span className="inline-flex items-end gap-[2px] h-3" aria-hidden="true">
                  {[0, 0.2, 0.4].map((delay, idx) => (
                    <motion.span
                      key={idx}
                      animate={{ scaleY: [0.35, 1, 0.45] }}
                      transition={{ duration: 0.85, repeat: Infinity, delay, ease: 'easeInOut' }}
                      className="w-[2px] h-full origin-bottom rounded-full bg-white"
                    />
                  ))}
                </span>
              ) : (
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>
                {isTimerRunning
                  ? 'Running'
                  : isPastDay || isCompleted
                  ? 'Continue'
                  : 'Timer'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setRatingOpen((v) => !v)}
              title="Rate how well you performed & learned this task"
              aria-label={`Rate effort for "${task.title}"`}
              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                ratingOpen || task.performanceRating
                  ? 'bg-sky-50 text-[#0E4E7B] dark:bg-sky-950/50 dark:text-sky-300'
                  : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">
                {getPerformanceMeta(task.performanceRating)?.shortLabel ?? 'Rate'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setCommentComposerOpen((v) => !v)}
              title="Comments & notes on what you did"
              aria-label={`Comment on "${task.title}"`}
              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                commentComposerOpen || (task.comments?.length ?? 0) > 0
                  ? 'bg-sky-50 text-[#0E4E7B] dark:bg-sky-950/50 dark:text-sky-300'
                  : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
              {task.comments && task.comments.length > 0 && (
                <span className="font-mono text-[11px] tabular-nums">
                  {task.comments.length}
                </span>
              )}
            </button>

            {task.status === 'active' && (
              <>
                <button
                  type="button"
                  onClick={() => openDrawer('alternative')}
                  title="Did something else instead"
                  aria-label={`Log alternative for "${task.title}"`}
                  className={`rounded-lg p-1.5 transition-colors ${
                    drawerMode === 'alternative'
                      ? 'bg-cyan-100 text-cyan-800 dark:bg-cyan-950 dark:text-cyan-300'
                      : 'text-slate-400 hover:bg-cyan-50 hover:text-cyan-700 dark:hover:bg-cyan-950/50 dark:hover:text-cyan-300'
                  }`}
                >
                  <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() => openDrawer('justify')}
                  title="Did not do (add justification)"
                  aria-label={`Justify not doing "${task.title}"`}
                  className={`rounded-lg p-1.5 transition-colors ${
                    drawerMode === 'justify'
                      ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                      : 'text-slate-400 hover:bg-amber-50 hover:text-amber-700 dark:hover:bg-amber-950/50 dark:hover:text-amber-300'
                  }`}
                >
                  <MessageSquareWarning className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setIsExpanded((v) => !v)}
              aria-expanded={isExpanded}
              aria-label={`Expand timer & details for "${task.title}"`}
              title="Manual time entry & 15m blocks"
              className={`rounded-lg p-1.5 transition-colors ${
                isExpanded
                  ? 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-slate-100'
                  : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform duration-150 ${
                  isExpanded ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            <button
              type="button"
              onClick={() => {
                setDrawerMode('none');
                setEditTitle(task.title);
                setEditPriority(task.priority);
                setEditCategory(task.category);
                setEditType(task.type);
                setEditScope('today-only');
                setIsEditing(true);
              }}
              title="Edit task"
              aria-label={`Edit "${task.title}"`}
              className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onDeleteTask(task)}
              title="Delete task"
              aria-label={`Delete "${task.title}"`}
              className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/50 dark:hover:text-red-400"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {/* Expandable Task Timer & 15-Minute Interval Panel */}
      <AnimatePresence initial={false}>
        {isExpanded && !isEditing && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="border-t border-slate-200 bg-slate-50/80 px-4 py-4 dark:border-slate-800 dark:bg-slate-950/60"
          >
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Task Focus Timer
                </p>
                <div className="mt-1 flex items-baseline gap-3">
                  <span className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-50">
                    {formatFocusDuration(seconds)}
                  </span>
                  <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                    {completed15mBlocks} × 15m blocks completed
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onToggleTaskTimer(task)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold text-white transition-colors ${
                    isTimerRunning
                      ? 'bg-slate-800 hover:bg-slate-700 dark:bg-slate-700'
                      : 'bg-[#0E4E7B] hover:bg-[#135D90]'
                  }`}
                >
                  {isTimerRunning ? (
                    <>
                      <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Pause Timer</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{isPastDay || isCompleted ? 'Continue Timer' : 'Start Timer'}</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => onAdjustTaskTimer(task, -900)}
                  disabled={seconds < 60}
                  title="Subtract 15 minutes"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-2 font-mono text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <Minus className="h-3 w-3" aria-hidden="true" />
                  <span>15m</span>
                </button>

                <button
                  type="button"
                  onClick={() => onAdjustTaskTimer(task, 900)}
                  title="Add 15 minutes"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-2 font-mono text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <Plus className="h-3 w-3" aria-hidden="true" />
                  <span>15m</span>
                </button>

                {seconds > 0 && (
                  <button
                    type="button"
                    onClick={() => onResetTaskTimer(task)}
                    title="Reset task timer to 0:00:00"
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-red-600 hover:bg-red-50 dark:border-slate-700 dark:bg-slate-900 dark:text-red-400 dark:hover:bg-red-950/40"
                  >
                    <TimerReset className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Reset</span>
                  </button>
                )}
              </div>
            </div>

            {/* Manual Timing Entry (Add or Set Timer) */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-200/80 pt-3 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Add or set timing:
                </span>
                <div className="inline-flex items-center gap-1">
                  <input
                    type="number"
                    min={0}
                    max={23}
                    value={manualHours}
                    onChange={(e) => setManualHours(e.target.value)}
                    placeholder="0"
                    aria-label="Hours to add or set"
                    className="w-14 rounded-md border border-slate-300 bg-white px-2 py-1 text-center font-mono text-xs tabular-nums text-slate-900 focus:border-[#0E4E7B] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                  <span className="text-xs text-slate-500 dark:text-slate-400">h</span>
                </div>
                <div className="inline-flex items-center gap-1">
                  <input
                    type="number"
                    min={0}
                    max={1440}
                    value={manualMinutes}
                    onChange={(e) => setManualMinutes(e.target.value)}
                    placeholder="25"
                    aria-label="Minutes to add or set"
                    className="w-16 rounded-md border border-slate-300 bg-white px-2 py-1 text-center font-mono text-xs tabular-nums text-slate-900 focus:border-[#0E4E7B] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                  <span className="text-xs text-slate-500 dark:text-slate-400">m</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const hrs = Math.max(0, Math.min(24, Number(manualHours) || 0));
                    const mins = Math.max(0, Math.min(1440, Number(manualMinutes) || 0));
                    const totalToAdd = Math.round(hrs * 3600 + mins * 60);
                    if (totalToAdd <= 0) return;
                    onAdjustTaskTimer(task, totalToAdd);
                    setManualHours('');
                    setManualMinutes('');
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-[#0E4E7B] bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-800 hover:bg-sky-100 dark:border-sky-500 dark:bg-sky-950/60 dark:text-sky-200 dark:hover:bg-sky-900/60"
                >
                  <Plus className="h-3 w-3" aria-hidden="true" />
                  <span>Add Time</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const hrs = Math.max(0, Math.min(24, Number(manualHours) || 0));
                    const mins = Math.max(0, Math.min(1440, Number(manualMinutes) || 0));
                    if (manualHours === '' && manualMinutes === '') return;
                    const exactSeconds = Math.round(hrs * 3600 + mins * 60);
                    onSetTaskTimerSeconds(task, exactSeconds);
                    setManualHours('');
                    setManualMinutes('');
                  }}
                  className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Set Exact Timer
                </button>
              </div>
            </div>

            {/* 15-Minute Checkpoint Bar & Target Selector */}
            <div className="mt-3 grid grid-cols-1 gap-3 border-t border-slate-200/80 pt-3 sm:grid-cols-2 dark:border-slate-800">
              <div>
                <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                  <span>Current 15-min interval</span>
                  <span className="font-mono tabular-nums">
                    {Math.floor(currentBlockSeconds / 60)}m / 15m
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div
                    style={{ width: `${currentBlockPct}%` }}
                    className="h-full bg-[#0E4E7B] transition-all duration-300"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
                <label
                  htmlFor={`target-${task.id}`}
                  className="text-xs text-slate-600 dark:text-slate-400"
                >
                  Target duration:
                </label>
                <select
                  id={`target-${task.id}`}
                  value={
                    showCustomTarget
                      ? 'custom'
                      : task.targetMinutes && [15, 30, 45, 60, 90].includes(task.targetMinutes)
                      ? String(task.targetMinutes)
                      : task.targetMinutes
                      ? 'custom'
                      : ''
                  }
                  onChange={(e) => {
                    if (e.target.value === 'custom') {
                      setShowCustomTarget(true);
                      setCustomTargetInput(task.targetMinutes ? String(task.targetMinutes) : '25');
                      return;
                    }
                    setShowCustomTarget(false);
                    onSetTaskTargetMinutes(
                      task,
                      e.target.value ? Number(e.target.value) : undefined
                    );
                  }}
                  className="rounded-md border border-slate-200 bg-white px-2.5 py-1 font-mono text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <option value="">Open timer</option>
                  <option value="15">15 min</option>
                  <option value="30">30 min</option>
                  <option value="45">45 min</option>
                  <option value="60">60 min</option>
                  <option value="90">90 min</option>
                  <option value="custom">Custom...</option>
                </select>
                {showCustomTarget && (
                  <div className="inline-flex items-center gap-1">
                    <input
                      type="number"
                      min={1}
                      max={1440}
                      value={customTargetInput}
                      onChange={(e) => {
                        setCustomTargetInput(e.target.value);
                        const mins = Number(e.target.value);
                        if (Number.isFinite(mins) && mins >= 1 && mins <= 1440) {
                          onSetTaskTargetMinutes(task, Math.round(mins));
                        }
                      }}
                      aria-label="Custom target minutes"
                      className="w-16 rounded-md border border-slate-300 bg-white px-2 py-1 text-center font-mono text-xs tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                    <span className="text-xs text-slate-500">m</span>
                  </div>
                )}
                {targetPct !== null && (
                  <span className="font-mono text-xs font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                    {targetPct}%
                  </span>
                )}
              </div>
            </div>

            <p className="mt-2.5 text-[11px] text-slate-500 dark:text-slate-400">
              Timer auto-checkpoints to localStorage every 15 seconds and every 15-minute block so sudden shutdowns never erase your logged work.
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Expandable Alternative / Justification Drawer */}
      <AnimatePresence initial={false}>
        {drawerMode !== 'none' && (
          <motion.form
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            onSubmit={handleSubmitDrawer}
            className="rounded-b-xl border-t border-slate-200 bg-slate-50/90 px-4 py-3.5 dark:border-slate-800 dark:bg-slate-950/70"
          >
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor={`drawer-${task.id}`}
                className="text-xs font-semibold text-slate-800 dark:text-slate-200"
              >
                {drawerMode === 'alternative'
                  ? 'What alternative activity did you do instead?'
                  : 'Provide a valid justification for not completing this task'}
              </label>
              <button
                type="button"
                onClick={() => setDrawerMode('none')}
                aria-label="Close drawer"
                className="rounded p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="mt-2 flex flex-wrap gap-1.5">
              {(drawerMode === 'alternative' ? ALTERNATIVE_SUGGESTIONS : skipReasons).map(
                (item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => appendSuggestion(item)}
                    className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-600 transition-colors hover:border-[#0E4E7B] hover:text-sky-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-sky-400 dark:hover:text-sky-300"
                  >
                    + {item}
                  </button>
                )
              )}
            </div>

            <textarea
              id={`drawer-${task.id}`}
              rows={3}
              autoFocus
              value={drawerText}
              onChange={(e) => {
                setDrawerText(e.target.value);
                if (drawerError) setDrawerError('');
              }}
              placeholder={
                drawerMode === 'alternative'
                  ? 'e.g., Skipped gym workout today, did 35 min brisk walking & stretching at home instead...'
                  : 'Explain why this task was not done today...'
              }
              className={`mt-2.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 ${
                drawerMode === 'alternative'
                  ? 'focus:border-cyan-500 focus:ring-cyan-500/20'
                  : 'focus:border-amber-500 focus:ring-amber-500/20'
              }`}
            />

            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs">
                {drawerError ? (
                  <span className="inline-flex items-center gap-1 text-red-600 dark:text-red-400">
                    <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    {drawerError}
                  </span>
                ) : (
                  <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {drawerText.trim().length}/{minJustificationLength} min characters
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDrawerMode('none')}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold text-white transition-colors active:scale-[0.98] ${
                    drawerMode === 'alternative'
                      ? 'bg-cyan-600 hover:bg-cyan-700'
                      : 'bg-amber-600 hover:bg-amber-700'
                  }`}
                >
                  {drawerMode === 'alternative' ? 'Save Alternative' : 'Save Justification'}
                </button>
              </div>
            </div>
          </motion.form>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
