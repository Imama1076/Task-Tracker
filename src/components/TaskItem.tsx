import { FormEvent, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowLeftRight,
  Award,
  Briefcase,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronsUp,
  Equal,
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
  taskKey?: string;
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

function formatCompactDuration(seconds: number, targetMinutes?: number): string {
  if (seconds <= 0) {
    return targetMinutes ? `${targetMinutes}m` : '–';
  }
  if (seconds < 60) return `${seconds}s`;
  const mins = Math.round(seconds / 60);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${hrs}h${rem}m` : `${hrs}h`;
}

function PriorityGlyph({ priority }: { priority: Priority }) {
  if (priority === 'high') {
    return (
      <span
        title="High priority"
        aria-label="High priority"
        className="inline-flex h-6 w-6 items-center justify-center rounded-[3px] text-[#E2483D] dark:text-red-400"
      >
        <ChevronsUp className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
      </span>
    );
  }
  if (priority === 'medium') {
    return (
      <span
        title="Medium priority"
        aria-label="Medium priority"
        className="inline-flex h-6 w-6 items-center justify-center rounded-[3px] text-[#E08E26] dark:text-amber-400"
      >
        <Equal className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
      </span>
    );
  }
  return (
    <span
      title="Low priority"
      aria-label="Low priority"
      className="inline-flex h-6 w-6 items-center justify-center rounded-[3px] text-[#0E4E7B] dark:text-[#66B2E2]"
    >
      <ChevronDown className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
    </span>
  );
}

export function TaskItem({
  task,
  taskKey,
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
  const [statusMenuOpen, setStatusMenuOpen] = useState(false);
  const statusMenuRef = useRef<HTMLDivElement | null>(null);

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

  useEffect(() => {
    if (!statusMenuOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (statusMenuRef.current && !statusMenuRef.current.contains(e.target as Node)) {
        setStatusMenuOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setStatusMenuOpen(false);
    };
    window.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onEsc);
    return () => {
      window.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onEsc);
    };
  }, [statusMenuOpen]);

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
    setStatusMenuOpen(false);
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

  const statusMeta = isTimerRunning
    ? {
        label: 'In Progress',
        className:
          'bg-[#EBF3F9] text-[#0E4E7B] border-[#0E4E7B]/25 dark:bg-[#193A56] dark:text-[#66B2E2] dark:border-[#66B2E2]/30',
      }
    : isCompleted
    ? {
        label: 'Done',
        className:
          'bg-[#DCFFF1] text-[#1F845A] border-[#1F845A]/25 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60',
      }
    : isAlternative
    ? {
        label: 'Alternative',
        className:
          'bg-[#E7F9FF] text-[#206A83] border-[#206A83]/25 dark:bg-cyan-950/60 dark:text-cyan-300 dark:border-cyan-800/60',
      }
    : isDeferred
    ? {
        label: 'Adjusted',
        className:
          'bg-[#EBF3F9] text-[#0E4E7B] border-[#0E4E7B]/20 dark:bg-[#193A56] dark:text-[#85B8FF] dark:border-[#66B2E2]/25',
      }
    : isSkipped
    ? {
        label: 'Justified',
        className:
          'bg-[#FFF7D6] text-[#974F0C] border-[#E08E26]/30 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/60',
      }
    : {
        label: 'To Do',
        className:
          'bg-[#F1F2F4] text-[#44546F] border-[#DFE1E6] dark:bg-[#2C333A] dark:text-[#B6C2CF] dark:border-[#38414A]',
      };

  const categorySquareClass =
    task.category === 'client'
      ? 'bg-amber-500'
      : task.type === 'recurring'
      ? 'bg-[#1F845A]'
      : 'bg-[#0E4E7B]';

  const categoryLabel =
    task.category === 'client'
      ? 'Client Work'
      : task.type === 'recurring'
      ? 'Daily Routine'
      : 'One-Time';

  const hasSavedNote =
    (isAlternative && Boolean(task.alternativeText)) ||
    ((isSkipped || isDeferred) && Boolean(task.justification));

  return (
    <motion.div
      layout="position"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.14 }}
      className={`group transition-colors ${
        isTimerRunning
          ? 'bg-[#F2F7FB] dark:bg-[#193A56]/40'
          : 'bg-white hover:bg-[#F7F8F9] dark:bg-[#22272B] dark:hover:bg-[#282E33]'
      }`}
    >
      {/* Compact Jira Backlog Row */}
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2 px-3 py-2 sm:flex-nowrap sm:py-0 sm:min-h-[44px]">
        {/* Left Cluster: Expand + Checkbox + Type Icon + Key + Title */}
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <button
            type="button"
            onClick={() => setIsExpanded((v) => !v)}
            aria-expanded={isExpanded}
            aria-label={`Toggle details for "${task.title}"`}
            className="flex h-5 w-5 shrink-0 items-center justify-center rounded-[3px] text-[#626F86] transition-colors hover:bg-[#DFE1E6]/70 hover:text-[#172B4D] dark:text-[#8C9BAB] dark:hover:bg-[#38414A]"
          >
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform duration-150 ${
                isExpanded ? '' : '-rotate-90'
              }`}
              aria-hidden="true"
            />
          </button>

          <button
            type="button"
            onClick={() => {
              if (!isCompleted && !task.performanceRating) {
                setRatingOpen(true);
              }
              onToggleComplete(task);
            }}
            aria-label={isCompleted ? `Mark "${task.title}" active` : `Complete "${task.title}"`}
            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0E4E7B] ${
              isCompleted
                ? 'border-[#0E4E7B] bg-[#0E4E7B] text-white dark:border-[#66B2E2] dark:bg-[#66B2E2] dark:text-[#1D2125]'
                : 'border-[#8590A2] bg-white text-transparent hover:border-[#0E4E7B] dark:border-[#738496] dark:bg-[#1D2125] dark:hover:border-[#66B2E2]'
            }`}
          >
            <Check className="h-3 w-3 stroke-[3]" aria-hidden="true" />
          </button>

          <span className="hidden shrink-0 sm:inline-flex" aria-hidden="true">
            {task.category === 'client' ? (
              <Briefcase className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
            ) : task.type === 'recurring' ? (
              <Repeat className="h-3.5 w-3.5 text-[#1F845A] dark:text-emerald-400" />
            ) : (
              <CheckSquare className="h-3.5 w-3.5 text-[#0E4E7B] dark:text-[#66B2E2]" />
            )}
          </span>

          {taskKey && (
            <span
              className={`hidden shrink-0 font-mono text-[11.5px] font-medium tabular-nums text-[#626F86] md:inline dark:text-[#8C9BAB] ${
                isCompleted ? 'line-through opacity-75' : ''
              }`}
            >
              {taskKey}
            </span>
          )}

          {isEditing ? (
            <form onSubmit={handleSaveEdit} className="flex flex-1 flex-wrap items-center gap-2 py-1">
              <input
                type="text"
                autoFocus
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="min-w-[180px] flex-1 rounded-[3px] border border-[#0E4E7B] bg-white px-2.5 py-1 text-[13px] text-[#172B4D] focus:outline-none dark:bg-[#1D2125] dark:text-[#DEE4EA]"
              />
              <select
                aria-label="Priority"
                value={editPriority}
                onChange={(e) => setEditPriority(e.target.value as Priority)}
                className="rounded-[3px] border border-[#DFE1E6] bg-white px-2 py-1 text-xs text-[#172B4D] dark:border-[#38414A] dark:bg-[#1D2125] dark:text-[#DEE4EA]"
              >
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
              <select
                aria-label="Work category"
                value={editCategory}
                onChange={(e) => setEditCategory(e.target.value as TaskCategory)}
                className="rounded-[3px] border border-[#DFE1E6] bg-white px-2 py-1 text-xs text-[#172B4D] dark:border-[#38414A] dark:bg-[#1D2125] dark:text-[#DEE4EA]"
              >
                <option value="general">General</option>
                <option value="client">Client Work</option>
              </select>
              <select
                aria-label="Task cadence"
                value={editType}
                onChange={(e) => setEditType(e.target.value as TaskType)}
                className="rounded-[3px] border border-[#DFE1E6] bg-white px-2 py-1 text-xs text-[#172B4D] dark:border-[#38414A] dark:bg-[#1D2125] dark:text-[#DEE4EA]"
              >
                <option value="recurring">Daily Routine</option>
                <option value="one-off">One-Time</option>
              </select>
              {!isPastDay && task.type === 'recurring' && editType === 'recurring' && (
                <select
                  aria-label="Apply change to"
                  value={editScope}
                  onChange={(e) => setEditScope(e.target.value as 'today-only' | 'template')}
                  className="rounded-[3px] border border-[#DFE1E6] bg-white px-2 py-1 text-xs text-[#172B4D] dark:border-[#38414A] dark:bg-[#1D2125] dark:text-[#DEE4EA]"
                >
                  <option value="today-only">Today only</option>
                  <option value="template">All future days</option>
                </select>
              )}
              {!isPastDay && task.type === 'recurring' && (
                <button
                  type="button"
                  onClick={() => {
                    onHideRecurringForToday(task);
                    setIsEditing(false);
                  }}
                  title="Pause for today only"
                  className="inline-flex items-center gap-1 rounded-[3px] border border-[#DFE1E6] px-2 py-1 text-xs text-[#44546F] hover:bg-[#F1F2F4] dark:border-[#38414A] dark:text-[#9FADBC]"
                >
                  <EyeOff className="h-3 w-3" aria-hidden="true" />
                  <span>Hide today</span>
                </button>
              )}
              <button
                type="submit"
                className="rounded-[3px] bg-[#0E4E7B] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#135D90]"
              >
                Save
              </button>
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                className="rounded-[3px] px-2 py-1 text-xs text-[#44546F] hover:bg-[#F1F2F4] dark:text-[#9FADBC]"
              >
                Cancel
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setIsExpanded((v) => !v)}
              className="min-w-0 flex-1 text-left focus:outline-none"
            >
              <span
                className={`block truncate text-[13.5px] leading-snug transition-[filter] duration-150 ${
                  privacyBlur ? 'blur-[5px] select-none' : ''
                } ${
                  isCompleted
                    ? 'line-through text-[#626F86] dark:text-[#738496]'
                    : isSkipped || isDeferred
                    ? 'text-[#44546F] dark:text-[#9FADBC]'
                    : 'font-medium text-[#172B4D] dark:text-[#DEE4EA]'
                }`}
              >
                {task.title}
              </span>
            </button>
          )}
        </div>

        {/* Right Columns (Jira Backlog Aligned Metadata + Controls) */}
        {!isEditing && (
          <div className="flex shrink-0 items-center gap-2">
            {/* Compact Category Tag (Jira Epic-style bordered square-dot label) */}
            <span className="hidden items-center gap-1.5 rounded-[3px] border border-[#DFE1E6] bg-white px-2 py-0.5 text-[11px] font-medium text-[#44546F] xl:inline-flex dark:border-[#38414A] dark:bg-[#1D2125] dark:text-[#9FADBC] whitespace-nowrap">
              <span className={`h-2 w-2 rounded-[1px] ${categorySquareClass}`} aria-hidden="true" />
              <span>{task.hasTodayOverride ? 'Override' : categoryLabel}</span>
            </span>

            {/* Jira Inline Status Dropdown */}
            <div ref={statusMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setStatusMenuOpen((v) => !v)}
                aria-expanded={statusMenuOpen}
                aria-haspopup="menu"
                className={`inline-flex min-w-[94px] items-center justify-between gap-1 rounded-[3px] border px-2 py-0.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${statusMeta.className}`}
              >
                <span>{statusMeta.label}</span>
                <ChevronDown className="h-3 w-3 opacity-70" aria-hidden="true" />
              </button>

              {statusMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 top-full z-40 mt-1 w-40 rounded-[4px] border border-[#DFE1E6] bg-white py-1 shadow-lg dark:border-[#38414A] dark:bg-[#22272B]"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setStatusMenuOpen(false);
                      onToggleTaskTimer(task);
                    }}
                    className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-[#172B4D] hover:bg-[#F1F2F4] dark:text-[#DEE4EA] dark:hover:bg-[#2C333A]"
                  >
                    {isTimerRunning ? (
                      <Pause className="h-3.5 w-3.5 text-[#0E4E7B]" aria-hidden="true" />
                    ) : (
                      <Play className="h-3.5 w-3.5 text-[#0E4E7B]" aria-hidden="true" />
                    )}
                    <span>{isTimerRunning ? 'Pause Timer' : 'Start Timer'}</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setStatusMenuOpen(false);
                      if (!isCompleted && !task.performanceRating) setRatingOpen(true);
                      onToggleComplete(task);
                    }}
                    className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-[#1F845A] hover:bg-[#F1F2F4] dark:text-emerald-400 dark:hover:bg-[#2C333A]"
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{isCompleted ? 'Mark To Do' : 'Mark Done'}</span>
                  </button>
                  {task.status === 'active' && (
                    <>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => openDrawer('alternative')}
                        className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-[#206A83] hover:bg-[#F1F2F4] dark:text-cyan-300 dark:hover:bg-[#2C333A]"
                      >
                        <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Log Alternative</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => openDrawer('justify')}
                        className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-[#974F0C] hover:bg-[#F1F2F4] dark:text-amber-300 dark:hover:bg-[#2C333A]"
                      >
                        <MessageSquareWarning className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Justify Skip</span>
                      </button>
                    </>
                  )}
                  {task.status !== 'active' && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setStatusMenuOpen(false);
                        onRestoreActive(task);
                      }}
                      className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-[#44546F] hover:bg-[#F1F2F4] dark:text-[#9FADBC] dark:hover:bg-[#2C333A]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Reopen To Do</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Jira Story-Point-style Time / Estimate Counter Box */}
            <button
              type="button"
              onClick={() => onToggleTaskTimer(task)}
              title={
                isTimerRunning
                  ? 'Pause timer'
                  : seconds > 0
                  ? `${formatFocusDuration(seconds)} logged — click to continue`
                  : 'Click to start timer'
              }
              className={`inline-flex min-w-[46px] items-center justify-center gap-1 rounded-[3px] px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums transition-colors ${
                isTimerRunning
                  ? 'bg-[#0E4E7B] text-white dark:bg-[#66B2E2] dark:text-[#1D2125]'
                  : 'bg-[#F1F2F4] text-[#44546F] hover:bg-[#DFE1E6] dark:bg-[#2C333A] dark:text-[#B6C2CF] dark:hover:bg-[#38414A]'
              }`}
            >
              {isTimerRunning ? (
                <Pause className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
              ) : null}
              <span>
                {isTimerRunning
                  ? formatFocusDuration(seconds)
                  : formatCompactDuration(seconds, task.targetMinutes)}
              </span>
            </button>

            {/* Jira Priority Chevron Glyph */}
            <PriorityGlyph priority={task.priority} />

            {/* Subtle Row Action Icons */}
            <div className="flex items-center gap-0.5">
              {(() => {
                const perfMeta = getPerformanceMeta(task.performanceRating);
                return (
                  <button
                    type="button"
                    onClick={() => setRatingOpen((v) => !v)}
                    aria-expanded={ratingOpen}
                    title={
                      perfMeta
                        ? `${perfMeta.label} — ${perfMeta.hint} (click to change)`
                        : 'Rate how you performed this task'
                    }
                    aria-label={
                      perfMeta
                        ? `Performance for "${task.title}": ${perfMeta.label}`
                        : `Rate performance for "${task.title}"`
                    }
                    className={`inline-flex items-center gap-0.5 rounded-[3px] p-1 transition-colors ${
                      perfMeta
                        ? `${perfMeta.textClass} hover:bg-[#DFE1E6]/70 dark:hover:bg-[#38414A]`
                        : ratingOpen
                        ? 'bg-[#E9F2FA] text-[#0E4E7B] dark:bg-[#1C3A52] dark:text-[#66B2E2]'
                        : 'text-[#626F86] hover:bg-[#DFE1E6]/70 hover:text-[#172B4D] dark:text-[#8C9BAB] dark:hover:bg-[#38414A]'
                    }`}
                  >
                    <Award className="h-3.5 w-3.5" aria-hidden="true" />
                    {perfMeta && (
                      <span className="hidden text-[10px] font-semibold leading-none sm:inline">
                        {perfMeta.shortLabel}
                      </span>
                    )}
                  </button>
                );
              })()}

              <button
                type="button"
                onClick={() => setCommentComposerOpen((v) => !v)}
                title="Notes & comments"
                aria-label={`Comment on "${task.title}"`}
                className={`inline-flex items-center gap-0.5 rounded-[3px] p-1 transition-colors ${
                  commentComposerOpen || (task.comments?.length ?? 0) > 0
                    ? 'text-[#0E4E7B] dark:text-[#66B2E2]'
                    : 'text-[#626F86] hover:bg-[#DFE1E6]/70 hover:text-[#172B4D] dark:text-[#8C9BAB] dark:hover:bg-[#38414A]'
                }`}
              >
                <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                {task.comments && task.comments.length > 0 && (
                  <span className="font-mono text-[10px] font-semibold tabular-nums">
                    {task.comments.length}
                  </span>
                )}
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
                className="rounded-[3px] p-1 text-[#626F86] transition-colors hover:bg-[#DFE1E6]/70 hover:text-[#172B4D] dark:text-[#8C9BAB] dark:hover:bg-[#38414A]"
              >
                <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => onDeleteTask(task)}
                title="Delete task"
                aria-label={`Delete "${task.title}"`}
                className="rounded-[3px] p-1 text-[#626F86] transition-colors hover:bg-red-50 hover:text-[#E2483D] dark:text-[#8C9BAB] dark:hover:bg-red-950/50 dark:hover:text-red-400"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Inline Metadata Notice (Only when Alternative / Justification / Rating prompt / Comments exist) */}
      {(ratingOpen ||
        hasSavedNote ||
        commentComposerOpen ||
        (task.comments && task.comments.length > 0)) &&
        !isEditing && (
          <div className="border-t border-[#F1F2F4] px-10 py-2 dark:border-[#2C333A]">
            <AnimatePresence initial={false}>
              {ratingOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -3 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -3 }}
                  transition={{ duration: 0.14 }}
                  className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-[4px] border border-[#DFE1E6] bg-[#F7F8F9] px-3 py-1.5 dark:border-[#38414A] dark:bg-[#1D2125]"
                >
                  <div className="flex items-center gap-1.5 text-xs text-[#172B4D] dark:text-[#DEE4EA]">
                    <Award className="h-3.5 w-3.5 text-[#0E4E7B] dark:text-[#66B2E2]" aria-hidden="true" />
                    <span className="font-medium">Rate performance &amp; learning:</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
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
                          className={`rounded-[3px] border px-2 py-0.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                            isSelected
                              ? opt.activeClass
                              : 'border-[#DFE1E6] bg-white text-[#44546F] hover:border-[#0E4E7B] hover:text-[#0E4E7B] dark:border-[#38414A] dark:bg-[#22272B] dark:text-[#9FADBC]'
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
                      className="rounded p-0.5 text-[#626F86] hover:text-[#172B4D]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {isAlternative && task.alternativeText && drawerMode === 'none' && (
              <div className="mb-1.5 flex items-start justify-between gap-3 text-xs text-[#44546F] dark:text-[#9FADBC]">
                <p className={privacyBlur ? 'blur-[5px] select-none' : ''}>
                  <span className="font-semibold text-[#206A83] dark:text-cyan-300">
                    Alternative:{' '}
                  </span>
                  {task.alternativeText}
                </p>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openDrawer('alternative')}
                    className="font-medium text-[#0E4E7B] hover:underline dark:text-[#66B2E2]"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => onRestoreActive(task)}
                    className="font-medium text-[#44546F] hover:underline dark:text-[#9FADBC]"
                  >
                    Reopen
                  </button>
                </div>
              </div>
            )}

            {(isSkipped || isDeferred) && task.justification && drawerMode === 'none' && (
              <div className="mb-1.5 flex items-start justify-between gap-3 text-xs text-[#44546F] dark:text-[#9FADBC]">
                <p className={privacyBlur ? 'blur-[5px] select-none' : ''}>
                  <span
                    className={`font-semibold ${
                      isDeferred
                        ? 'text-[#0E4E7B] dark:text-[#66B2E2]'
                        : 'text-[#974F0C] dark:text-amber-300'
                    }`}
                  >
                    {isDeferred ? 'Adjustment: ' : 'Justification: '}
                  </span>
                  {task.justification}
                </p>
                <div className="flex shrink-0 items-center gap-2">
                  {!isDeferred && (
                    <button
                      type="button"
                      onClick={() => openDrawer('justify')}
                      className="font-medium text-[#0E4E7B] hover:underline dark:text-[#66B2E2]"
                    >
                      Edit
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onRestoreActive(task)}
                    className="font-medium text-[#44546F] hover:underline dark:text-[#9FADBC]"
                  >
                    Reopen
                  </button>
                </div>
              </div>
            )}

            <CommentsThread
              comments={task.comments}
              composerOpen={commentComposerOpen}
              privacyBlur={privacyBlur}
              placeholder="Add notes, links, or progress updates..."
              onCloseComposer={() => setCommentComposerOpen(false)}
              onAddComment={(text) => onAddComment(task, text)}
              onEditComment={(commentId, text) => onEditComment(task, commentId, text)}
              onDeleteComment={(commentId) => onDeleteComment(task, commentId)}
            />
          </div>
        )}

      {/* Expandable Task Timer & Details Panel */}
      <AnimatePresence initial={false}>
        {isExpanded && !isEditing && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
            className="border-t border-[#DFE1E6] bg-[#F7F8F9] px-10 py-3.5 dark:border-[#2C333A] dark:bg-[#1D2125]"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#626F86] dark:text-[#8C9BAB]">
                  <span className="font-semibold text-[#172B4D] dark:text-[#DEE4EA]">
                    {categoryLabel}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {completed15mBlocks} × 15m blocks
                  </span>
                  {isCompleted && completedTime && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-[#1F845A] dark:text-emerald-400">
                        Done {completedTime}
                      </span>
                    </>
                  )}
                </div>
                <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-[#172B4D] dark:text-[#DEE4EA]">
                  {formatFocusDuration(seconds)}
                  {task.targetMinutes ? (
                    <span className="ml-2 text-xs font-medium text-[#626F86] dark:text-[#8C9BAB]">
                      / {task.targetMinutes}m target{targetPct !== null ? ` (${targetPct}%)` : ''}
                    </span>
                  ) : null}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onToggleTaskTimer(task)}
                  className={`inline-flex items-center gap-1.5 rounded-[4px] px-3 py-1.5 text-xs font-semibold text-white transition-colors ${
                    isTimerRunning
                      ? 'bg-[#172B4D] hover:bg-[#091E42] dark:bg-[#38414A]'
                      : 'bg-[#0E4E7B] hover:bg-[#135D90]'
                  }`}
                >
                  {isTimerRunning ? (
                    <>
                      <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Pause</span>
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
                  className="inline-flex items-center gap-1 rounded-[4px] border border-[#DFE1E6] bg-white px-2 py-1.5 font-mono text-xs text-[#44546F] hover:bg-[#F1F2F4] disabled:opacity-40 dark:border-[#38414A] dark:bg-[#22272B] dark:text-[#B6C2CF]"
                >
                  <Minus className="h-3 w-3" aria-hidden="true" />
                  <span>15m</span>
                </button>

                <button
                  type="button"
                  onClick={() => onAdjustTaskTimer(task, 900)}
                  title="Add 15 minutes"
                  className="inline-flex items-center gap-1 rounded-[4px] border border-[#DFE1E6] bg-white px-2 py-1.5 font-mono text-xs text-[#44546F] hover:bg-[#F1F2F4] dark:border-[#38414A] dark:bg-[#22272B] dark:text-[#B6C2CF]"
                >
                  <Plus className="h-3 w-3" aria-hidden="true" />
                  <span>15m</span>
                </button>

                <button
                  type="button"
                  onClick={() => setRatingOpen((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-[4px] border border-[#DFE1E6] bg-white px-2 py-1.5 text-xs font-medium text-[#44546F] hover:bg-[#F1F2F4] dark:border-[#38414A] dark:bg-[#22272B] dark:text-[#B6C2CF]"
                >
                  <Award className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Rate</span>
                </button>

                {seconds > 0 && (
                  <button
                    type="button"
                    onClick={() => onResetTaskTimer(task)}
                    title="Reset task timer to 0:00:00"
                    className="inline-flex items-center gap-1 rounded-[4px] border border-[#DFE1E6] bg-white px-2 py-1.5 text-xs font-medium text-[#E2483D] hover:bg-red-50 dark:border-[#38414A] dark:bg-[#22272B] dark:text-red-400"
                  >
                    <TimerReset className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Reset</span>
                  </button>
                )}
              </div>
            </div>

            {/* Manual Timing Entry */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5 border-t border-[#DFE1E6] pt-3 dark:border-[#2C333A]">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-[#44546F] dark:text-[#9FADBC]">
                  Add or set time:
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
                    className="w-12 rounded-[3px] border border-[#DFE1E6] bg-white px-1.5 py-1 text-center font-mono text-xs tabular-nums text-[#172B4D] focus:border-[#0E4E7B] focus:outline-none dark:border-[#38414A] dark:bg-[#22272B] dark:text-[#DEE4EA]"
                  />
                  <span className="text-xs text-[#626F86]">h</span>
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
                    className="w-14 rounded-[3px] border border-[#DFE1E6] bg-white px-1.5 py-1 text-center font-mono text-xs tabular-nums text-[#172B4D] focus:border-[#0E4E7B] focus:outline-none dark:border-[#38414A] dark:bg-[#22272B] dark:text-[#DEE4EA]"
                  />
                  <span className="text-xs text-[#626F86]">m</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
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
                  className="inline-flex items-center gap-1 rounded-[3px] border border-[#0E4E7B] bg-[#EBF3F9] px-2.5 py-1 text-xs font-semibold text-[#0E4E7B] hover:bg-[#D6E7F5] dark:border-[#66B2E2] dark:bg-[#193A56] dark:text-[#66B2E2]"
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
                  className="rounded-[3px] border border-[#DFE1E6] bg-white px-2.5 py-1 text-xs font-medium text-[#44546F] hover:bg-[#F1F2F4] dark:border-[#38414A] dark:bg-[#22272B] dark:text-[#B6C2CF]"
                >
                  Set Exact
                </button>
              </div>
            </div>

            {/* 15m progress & target selector */}
            <div className="mt-3 grid grid-cols-1 gap-3 border-t border-[#DFE1E6] pt-3 sm:grid-cols-2 dark:border-[#2C333A]">
              <div>
                <div className="flex items-center justify-between text-[11px] text-[#626F86] dark:text-[#8C9BAB]">
                  <span>Current 15m interval</span>
                  <span className="font-mono tabular-nums">
                    {Math.floor(currentBlockSeconds / 60)}m / 15m
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#DFE1E6] dark:bg-[#2C333A]">
                  <div
                    style={{ width: `${currentBlockPct}%` }}
                    className="h-full bg-[#0E4E7B] transition-all duration-300 dark:bg-[#66B2E2]"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
                <label
                  htmlFor={`target-${task.id}`}
                  className="text-[11px] text-[#626F86] dark:text-[#8C9BAB]"
                >
                  Estimate:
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
                  className="rounded-[3px] border border-[#DFE1E6] bg-white px-2 py-1 font-mono text-xs text-[#172B4D] dark:border-[#38414A] dark:bg-[#22272B] dark:text-[#DEE4EA]"
                >
                  <option value="">Open</option>
                  <option value="15">15m</option>
                  <option value="30">30m</option>
                  <option value="45">45m</option>
                  <option value="60">60m</option>
                  <option value="90">90m</option>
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
                      className="w-14 rounded-[3px] border border-[#DFE1E6] bg-white px-2 py-1 text-center font-mono text-xs tabular-nums text-[#172B4D] dark:border-[#38414A] dark:bg-[#22272B] dark:text-[#DEE4EA]"
                    />
                    <span className="text-xs text-[#626F86]">m</span>
                  </div>
                )}
              </div>
            </div>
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
            transition={{ duration: 0.14 }}
            onSubmit={handleSubmitDrawer}
            className="border-t border-[#DFE1E6] bg-[#F7F8F9] px-10 py-3 dark:border-[#2C333A] dark:bg-[#1D2125]"
          >
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor={`drawer-${task.id}`}
                className="text-xs font-semibold text-[#172B4D] dark:text-[#DEE4EA]"
              >
                {drawerMode === 'alternative'
                  ? 'What alternative activity did you do instead?'
                  : 'Justification for not completing this task'}
              </label>
              <button
                type="button"
                onClick={() => setDrawerMode('none')}
                aria-label="Close drawer"
                className="rounded p-1 text-[#626F86] hover:text-[#172B4D]"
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
                    className="rounded-[3px] border border-[#DFE1E6] bg-white px-2 py-0.5 text-[11px] text-[#44546F] hover:border-[#0E4E7B] hover:text-[#0E4E7B] dark:border-[#38414A] dark:bg-[#22272B] dark:text-[#9FADBC]"
                  >
                    + {item}
                  </button>
                )
              )}
            </div>

            <textarea
              id={`drawer-${task.id}`}
              rows={2}
              autoFocus
              value={drawerText}
              onChange={(e) => {
                setDrawerText(e.target.value);
                if (drawerError) setDrawerError('');
              }}
              placeholder={
                drawerMode === 'alternative'
                  ? 'Describe the alternative work you completed...'
                  : 'Explain why this task was skipped...'
              }
              className="mt-2 w-full rounded-[4px] border border-[#DFE1E6] bg-white px-3 py-2 text-[13px] text-[#172B4D] placeholder:text-[#626F86] focus:border-[#0E4E7B] focus:outline-none dark:border-[#38414A] dark:bg-[#22272B] dark:text-[#DEE4EA]"
            />

            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs">
                {drawerError ? (
                  <span className="inline-flex items-center gap-1 text-[#E2483D] dark:text-red-400">
                    <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    {drawerError}
                  </span>
                ) : (
                  <span className="font-mono text-[11px] tabular-nums text-[#626F86]">
                    {drawerText.trim().length}/{minJustificationLength} min characters
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDrawerMode('none')}
                  className="rounded-[3px] border border-[#DFE1E6] bg-white px-2.5 py-1 text-xs font-medium text-[#44546F] hover:bg-[#F1F2F4] dark:border-[#38414A] dark:bg-[#22272B] dark:text-[#9FADBC]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={`rounded-[3px] px-3 py-1 text-xs font-semibold text-white ${
                    drawerMode === 'alternative'
                      ? 'bg-[#206A83] hover:bg-[#165166]'
                      : 'bg-[#E08E26] hover:bg-[#C6791A]'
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
