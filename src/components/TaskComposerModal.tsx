import { FormEvent, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Briefcase, Calendar, CheckSquare, Repeat, X } from 'lucide-react';
import { Priority, TaskCategory, TaskType } from '../types/tracker';

interface TaskComposerModalProps {
  open: boolean;
  defaultDate: string;
  onClose: () => void;
  onSubmit: (payload: {
    title: string;
    type: TaskType;
    priority: Priority;
    category: TaskCategory;
    scheduledDate: string;
    targetMinutes?: number;
    initialComment?: string;
    autoAdjustLowerTasks: boolean;
  }) => void;
}

export function TaskComposerModal({
  open,
  defaultDate,
  onClose,
  onSubmit,
}: TaskComposerModalProps) {
  const [title, setTitle] = useState('');
  const [type, setType] = useState<TaskType>('one-off');
  const [priority, setPriority] = useState<Priority>('medium');
  const [category, setCategory] = useState<TaskCategory>('general');
  const [scheduledDate, setScheduledDate] = useState(defaultDate);
  const [targetMinutes, setTargetMinutes] = useState<string>('');
  const [customMinutes, setCustomMinutes] = useState<string>('25');
  const [initialComment, setInitialComment] = useState('');
  const [autoAdjustLowerTasks, setAutoAdjustLowerTasks] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setTitle('');
    setScheduledDate(defaultDate);
    setTargetMinutes('');
    setCustomMinutes('25');
    setInitialComment('');
    setAutoAdjustLowerTasks(false);
    setError('');
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, defaultDate, onClose]);

  const showClientAdjustOption =
    priority === 'high' && category === 'client' && scheduledDate === defaultDate;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      setError('Enter a task description before saving.');
      return;
    }
    const resolvedTarget =
      targetMinutes === 'custom'
        ? Math.max(1, Math.min(1440, Math.round(Number(customMinutes) || 0))) || undefined
        : targetMinutes
        ? Number(targetMinutes)
        : undefined;

    onSubmit({
      title: trimmed,
      type,
      priority,
      category,
      scheduledDate,
      targetMinutes: resolvedTarget,
      initialComment: initialComment.trim() || undefined,
      autoAdjustLowerTasks: showClientAdjustOption ? autoAdjustLowerTasks : false,
    });
    onClose();
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-task-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between">
              <h2
                id="new-task-modal-title"
                className="font-display text-lg font-bold text-slate-900 dark:text-slate-100"
              >
                Create New Task
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close modal"
                className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="modal-task-title"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Task title
                </label>
                <input
                  id="modal-task-title"
                  type="text"
                  autoFocus
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder="e.g., 45 min strength workout or Deliver client landing page"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0E4E7B] focus:outline-none focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
                />
                {error && <p className="mt-1.5 text-xs text-red-600 dark:text-red-400">{error}</p>}
              </div>

              {/* Cadence */}
              <div>
                <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Schedule cadence
                </span>
                <div className="mt-1.5 grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setType('recurring')}
                    className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-xs font-medium transition-colors ${
                      type === 'recurring'
                        ? 'border-[#0E4E7B] bg-sky-50 text-sky-800 dark:border-sky-400 dark:bg-sky-950/60 dark:text-sky-200'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Repeat className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Recurring Daily</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setType('one-off')}
                    className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-xs font-medium transition-colors ${
                      type === 'one-off'
                        ? 'border-[#0E4E7B] bg-sky-50 text-sky-800 dark:border-sky-400 dark:bg-sky-950/60 dark:text-sky-200'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400 dark:hover:bg-slate-800'
                    }`}
                  >
                    <CheckSquare className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Specific / One-Time</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {type === 'one-off' && (
                  <div>
                    <label
                      htmlFor="modal-task-date"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Scheduled date
                    </label>
                    <div className="relative mt-1.5">
                      <Calendar
                        className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                        aria-hidden="true"
                      />
                      <input
                        id="modal-task-date"
                        type="date"
                        value={scheduledDate}
                        onChange={(e) => setScheduledDate(e.target.value || defaultDate)}
                        className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 font-mono text-xs text-slate-900 focus:border-[#0E4E7B] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </div>
                  </div>
                )}

                <div className={type === 'recurring' ? 'sm:col-span-2' : ''}>
                  <label
                    htmlFor="modal-task-target-min"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Target timer duration (optional)
                  </label>
                  <select
                    id="modal-task-target-min"
                    value={targetMinutes}
                    onChange={(e) => setTargetMinutes(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#0E4E7B] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="">Open timer (no limit)</option>
                    <option value="15">15 minutes</option>
                    <option value="30">30 minutes</option>
                    <option value="45">45 minutes</option>
                    <option value="60">60 minutes</option>
                    <option value="90">90 minutes</option>
                    <option value="custom">Custom minutes...</option>
                  </select>
                  {targetMinutes === 'custom' && (
                    <div className="mt-2 flex items-center gap-2">
                      <input
                        type="number"
                        min={1}
                        max={1440}
                        value={customMinutes}
                        onChange={(e) => setCustomMinutes(e.target.value)}
                        aria-label="Custom target timer minutes"
                        placeholder="e.g. 25"
                        className="w-28 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs tabular-nums text-slate-900 focus:border-[#0E4E7B] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        minutes
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Category + Priority */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Task type
                  </span>
                  <div className="mt-1.5 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setCategory('general')}
                      className={`rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors ${
                        category === 'general'
                          ? 'border-[#0E4E7B] bg-sky-50 text-sky-800 dark:border-sky-400 dark:bg-sky-950/60 dark:text-sky-200'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400'
                      }`}
                    >
                      General
                    </button>
                    <button
                      type="button"
                      onClick={() => setCategory('client')}
                      className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors ${
                        category === 'client'
                          ? 'border-[#0E4E7B] bg-sky-50 text-sky-800 dark:border-sky-400 dark:bg-sky-950/60 dark:text-sky-200'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400'
                      }`}
                    >
                      <Briefcase className="h-3 w-3" aria-hidden="true" />
                      <span>Client Work</span>
                    </button>
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Priority level
                  </span>
                  <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                    {(['high', 'medium', 'low'] as Priority[]).map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setPriority(p)}
                        className={`rounded-lg border px-2 py-2 text-xs font-medium capitalize transition-colors ${
                          priority === p
                            ? 'border-[#0E4E7B] bg-sky-50 text-sky-800 dark:border-sky-400 dark:bg-sky-950/60 dark:text-sky-200'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400'
                        }`}
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Client Priority Adjustment Callout */}
              {showClientAdjustOption && (
                <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-sky-200 bg-sky-50/70 p-3 text-xs text-sky-900 dark:border-sky-900/60 dark:bg-sky-950/30 dark:text-sky-200">
                  <input
                    type="checkbox"
                    checked={autoAdjustLowerTasks}
                    onChange={(e) => setAutoAdjustLowerTasks(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-sky-400 text-[#0E4E7B] focus:ring-sky-500"
                  />
                  <span>
                    <strong className="font-semibold">Adjust today&apos;s schedule automatically:</strong>{' '}
                    Excuse active Medium and Low priority tasks today so your completion rate reflects this urgent client focus.
                  </span>
                </label>
              )}

              {/* Optional Initial Comment */}
              <div>
                <label
                  htmlFor="modal-task-comment"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Comment / details (optional)
                </label>
                <textarea
                  id="modal-task-comment"
                  rows={2}
                  value={initialComment}
                  onChange={(e) => setInitialComment(e.target.value)}
                  placeholder="Write what you did, notes, or details for this task..."
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0E4E7B] focus:outline-none focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#0E4E7B] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#135D90] active:scale-[0.98]"
                >
                  Add Task
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
