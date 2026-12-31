import { FormEvent, useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { CheckCircle2, Lock, Target, X } from 'lucide-react';
import { WeeklyGoal } from '../types/tracker';
import { formatReadableDate } from '../utils/date';

export interface GoalCheckInSubmission {
  goalId: string;
  dateKey: string;
  workDone: string;
  progressDelta: number;
}

interface GoalCheckInModalProps {
  dateKey: string;
  todayKey: string;
  goals: WeeklyGoal[];
  isMandatory: boolean;
  triggerReason: 'previous_day' | 'tasks_done' | 'end_of_day';
  privacyBlur?: boolean;
  onSubmitLogs: (entries: GoalCheckInSubmission[]) => void;
  onDismiss?: () => void;
  onOpenSettings?: () => void;
}

export function GoalCheckInModal({
  dateKey,
  todayKey,
  goals,
  isMandatory,
  triggerReason,
  privacyBlur = false,
  onSubmitLogs,
  onDismiss,
  onOpenSettings,
}: GoalCheckInModalProps) {
  const [notesByGoal, setNotesByGoal] = useState<Record<string, string>>({});
  const [progressByGoal, setProgressByGoal] = useState<Record<string, boolean>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const dateLabel = formatReadableDate(dateKey, todayKey);

  useEffect(() => {
    setNotesByGoal((prev) => {
      const next = { ...prev };
      for (const g of goals) {
        if (next[g.id] === undefined) next[g.id] = '';
      }
      return next;
    });
  }, [goals]);

  useEffect(() => {
    if (isMandatory || !onDismiss) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onDismiss();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isMandatory, onDismiss]);

  const allFilled =
    goals.length > 0 && goals.every((g) => (notesByGoal[g.id] ?? '').trim().length >= 2);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const missing = goals.find((g) => (notesByGoal[g.id] ?? '').trim().length < 2);
    if (missing) {
      setErrorMsg(`Please write what you did for "${missing.title}" (or tap "No work done").`);
      return;
    }
    setErrorMsg(null);
    const submissions: GoalCheckInSubmission[] = goals.map((g) => ({
      goalId: g.id,
      dateKey,
      workDone: (notesByGoal[g.id] ?? '').trim(),
      progressDelta: progressByGoal[g.id] ? 1 : 0,
    }));
    onSubmitLogs(submissions);
  };

  const titleText =
    triggerReason === 'previous_day'
      ? `Log ${dateLabel} Goal Check-In`
      : triggerReason === 'tasks_done'
      ? 'Daily Tasks Complete — Goal Check-In'
      : 'End-of-Day Goal Check-In';

  const subtitleText =
    triggerReason === 'previous_day'
      ? `Before continuing, briefly record what you did on ${dateLabel} for each active goal.`
      : `What did you work on ${dateKey === todayKey ? 'today' : `on ${dateLabel}`} for your active goals?`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#060B10]/60 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="goal-checkin-title"
      onClick={(e) => {
        if (!isMandatory && onDismiss && e.target === e.currentTarget) {
          onDismiss();
        }
      }}
    >
      <motion.form
        onSubmit={handleSubmit}
        initial={{ opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 8, scale: 0.98 }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        className="flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-[#DCE5EE] dark:bg-[#17212B] dark:ring-[#263647]"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 bg-[#0E4E7B] px-5 py-4 text-white">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Target className="h-4 w-4 shrink-0 text-white/90" aria-hidden="true" />
              <h2 id="goal-checkin-title" className="text-[15px] font-bold leading-snug">
                {titleText}
              </h2>
            </div>
            <p className="mt-1 text-xs text-white/80">{subtitleText}</p>
          </div>
          {!isMandatory && onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Close goal check-in"
              className="rounded-lg p-1 text-white/75 hover:bg-white/15 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Goals List */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {goals.map((goal) => {
            const val = notesByGoal[goal.id] ?? '';
            const didProgress = Boolean(progressByGoal[goal.id]);
            return (
              <div
                key={goal.id}
                className="rounded-xl border border-[#DCE5EE] bg-[#F7FAFC] p-3.5 dark:border-[#263647] dark:bg-[#121B24]"
              >
                <div className="flex items-start justify-between gap-2">
                  <p
                    className={`text-[13.5px] font-semibold text-[#12263A] dark:text-[#E6EDF5] ${
                      privacyBlur ? 'blur-[4px] select-none' : ''
                    }`}
                  >
                    {goal.title}
                  </p>
                  <span className="shrink-0 rounded-md bg-[#EBF3F9] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[#0E4E7B] dark:bg-[#193A56] dark:text-[#7EB2D4]">
                    {goal.currentCount}/{goal.targetCount}
                  </span>
                </div>

                <textarea
                  rows={2}
                  value={val}
                  onChange={(e) => {
                    setNotesByGoal((prev) => ({ ...prev, [goal.id]: e.target.value }));
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder={`What did you do for this goal on ${dateLabel}?`}
                  className="mt-2.5 w-full resize-none rounded-lg border border-[#DCE5EE] bg-white px-3 py-2 text-[13px] text-[#12263A] placeholder:text-[#7D90A4] focus:border-[#0E4E7B] focus:outline-none dark:border-[#2A3B4E] dark:bg-[#1B2632] dark:text-[#E6EDF5]"
                />

                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setProgressByGoal((prev) => ({ ...prev, [goal.id]: !prev[goal.id] }))
                    }
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
                      didProgress
                        ? 'bg-[#0E4E7B] text-white'
                        : 'border border-[#DCE5EE] bg-white text-[#3B526B] hover:border-[#0E4E7B]/50 hover:text-[#0E4E7B] dark:border-[#2A3B4E] dark:bg-[#1B2632] dark:text-[#A3B8CC]'
                    }`}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{didProgress ? 'Progress counted (+1)' : 'Count +1 progress'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setNotesByGoal((prev) => ({
                        ...prev,
                        [goal.id]: `No progress made on ${dateLabel}.`,
                      }));
                      setProgressByGoal((prev) => ({ ...prev, [goal.id]: false }));
                      if (errorMsg) setErrorMsg(null);
                    }}
                    className="text-[11px] font-medium text-[#60758B] hover:text-[#0E4E7B] hover:underline dark:text-[#8CA3B8]"
                  >
                    No work done
                  </button>
                </div>
              </div>
            );
          })}

          {errorMsg && (
            <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
              {errorMsg}
            </p>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#DCE5EE] bg-[#F5F8FB] px-5 py-3.5 dark:border-[#263647] dark:bg-[#121B24]">
          {isMandatory ? (
            <p className="inline-flex items-center gap-1.5 text-[11px] text-[#60758B] dark:text-[#8CA3B8]">
              <Lock className="h-3.5 w-3.5 shrink-0 text-[#0E4E7B] dark:text-[#66B2E2]" aria-hidden="true" />
              <span>
                Required ·{' '}
                {onOpenSettings ? (
                  <button
                    type="button"
                    onClick={onOpenSettings}
                    className="font-semibold text-[#0E4E7B] hover:underline dark:text-[#66B2E2]"
                  >
                    Turn off in Settings
                  </button>
                ) : (
                  'Turn off in Settings'
                )}
              </span>
            </p>
          ) : (
            <button
              type="button"
              onClick={onDismiss}
              className="rounded-full px-3.5 py-1.5 text-xs font-medium text-[#4F647A] hover:bg-[#EBF3F9] hover:text-[#12263A] dark:text-[#98AFC4] dark:hover:bg-[#1F2E3D]"
            >
              Later
            </button>
          )}

          <button
            type="submit"
            disabled={!allFilled}
            className="rounded-full bg-[#0E4E7B] px-5 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#135D90] disabled:opacity-45 disabled:cursor-not-allowed"
          >
            Save Goal Log
          </button>
        </div>
      </motion.form>
    </div>
  );
}
