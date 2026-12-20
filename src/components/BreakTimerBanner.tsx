import { motion } from 'motion/react';
import { Coffee, Minus, Pause, Play, Plus, Sparkles, X } from 'lucide-react';
import { formatShortHoursMinutes } from '../utils/storage';

export interface ActiveBreakSession {
  mode?: 'reminder' | 'break';
  totalSeconds: number;
  remainingSeconds: number;
  paused: boolean;
  completed: boolean;
  workIntervalMinutes: number;
  elapsedSinceBreakStarted: number;
  pausedTaskId?: string;
  pausedTaskType?: 'recurring' | 'one-off';
  pausedTaskDateKey?: string;
  pausedTaskTitle?: string;
  wasGeneralTimer?: boolean;
}

export function playBreakChime(kind: 'start' | 'end'): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = kind === 'start' ? [523.25, 659.25, 783.99] : [659.25, 783.99, 1046.5];

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);

      gain.gain.setValueAtTime(0.001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.11, now + idx * 0.14 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.34);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.36);
    });

    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 1200);
  } catch {
    // Ignore audio context restrictions cleanly
  }
}

interface BreakTimerBannerProps {
  session: ActiveBreakSession;
  privacyBlur?: boolean;
  onAdjustBreakSeconds: (deltaSeconds: number) => void;
  onTogglePauseBreak: () => void;
  onStartBreakFromReminder: () => void;
  onSnoozeReminder: (snoozeMinutes: number) => void;
  onResumeWork: () => void;
  onCreditElapsedAndResume: () => void;
  onDismissBreak: () => void;
}

function formatBreakCountdown(totalSeconds: number): string {
  const clamped = Math.max(0, totalSeconds);
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function BreakTimerBanner({
  session,
  privacyBlur = false,
  onAdjustBreakSeconds,
  onTogglePauseBreak,
  onStartBreakFromReminder,
  onSnoozeReminder,
  onResumeWork,
  onCreditElapsedAndResume,
  onDismissBreak,
}: BreakTimerBannerProps) {
  const isReminder = session.mode === 'reminder';
  const elapsed = Math.max(0, session.totalSeconds - session.remainingSeconds);
  const progressPct =
    session.totalSeconds > 0
      ? Math.min(100, Math.round((elapsed / session.totalSeconds) * 100))
      : 100;

  const canRecoverKeptWorking =
    !isReminder &&
    session.elapsedSinceBreakStarted >= 60 &&
    Boolean(session.pausedTaskId || session.wasGeneralTimer);

  const breakMins = Math.max(1, Math.round(session.totalSeconds / 60));

  if (isReminder) {
    return (
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -8 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        role="region"
        aria-label="Optional break reminder"
        className="relative overflow-hidden border-b border-sky-300/60 bg-gradient-to-r from-[#06080D] via-[#0E4E7B] to-[#135D90] px-4 py-3 text-white shadow-sm sm:px-6 lg:px-8 dark:border-sky-800"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15 text-amber-300">
              <Coffee className="h-4.5 w-4.5" aria-hidden="true" />
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <span className="font-display text-sm font-bold tracking-tight text-white">
                  {session.workIntervalMinutes}m Focus Block Complete
                </span>
                <span className="text-xs text-amber-300">Optional break reminder</span>
              </div>
              <p className="truncate text-xs text-sky-100/90">
                Your timer is still running. Take a {breakMins}m break if you like, or keep working.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onStartBreakFromReminder}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-bold text-[#06080D] transition-colors hover:bg-amber-300 whitespace-nowrap shrink-0"
            >
              <Coffee className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Take {breakMins}m Break</span>
            </button>

            <button
              type="button"
              onClick={() => onSnoozeReminder(10)}
              className="inline-flex items-center rounded-lg border border-white/25 bg-white/10 px-2.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/20 whitespace-nowrap shrink-0"
            >
              Remind in 10m
            </button>

            <button
              type="button"
              onClick={onDismissBreak}
              className="inline-flex items-center gap-1 rounded-lg border border-white/20 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-sky-100 transition-colors hover:bg-white/15 hover:text-white whitespace-nowrap shrink-0"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Keep Working</span>
            </button>
          </div>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      role="region"
      aria-label="Break timer"
      className="relative overflow-hidden border-b border-amber-200/90 bg-gradient-to-r from-[#06080D] via-[#0E4E7B] to-[#135D90] px-4 py-3 text-white shadow-sm sm:px-6 lg:px-8 dark:border-sky-800"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15 text-amber-300">
            {session.completed ? (
              <Sparkles className="h-4.5 w-4.5 animate-pulse" aria-hidden="true" />
            ) : (
              <Coffee className="h-4.5 w-4.5 animate-ambient-float" aria-hidden="true" />
            )}
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              <span className="font-display text-sm font-bold tracking-tight text-white">
                {session.completed ? 'Break Complete — Ready to Focus' : 'Scheduled Break Time'}
              </span>
              <span className="font-mono text-base font-bold tabular-nums text-amber-300">
                {formatBreakCountdown(session.remainingSeconds)}
              </span>
              {!session.completed && session.paused && (
                <span className="text-[11px] font-medium text-sky-200">(Paused)</span>
              )}
            </div>

            <p className="text-xs text-sky-100/90 truncate">
              {session.pausedTaskTitle ? (
                <>
                  Paused{' '}
                  <span
                    className={
                      privacyBlur ? 'blur-[4px] select-none font-medium' : 'font-medium text-white'
                    }
                  >
                    &ldquo;{session.pausedTaskTitle}&rdquo;
                  </span>{' '}
                  after your {session.workIntervalMinutes}m focus block
                  {session.elapsedSinceBreakStarted >= 60
                    ? ` · ${formatShortHoursMinutes(session.elapsedSinceBreakStarted)} ago`
                    : ''}
                </>
              ) : session.wasGeneralTimer ? (
                `Focus timer paused after ${session.workIntervalMinutes}m.`
              ) : (
                'Step away, stretch, and hydrate before your next block.'
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {!session.completed && (
            <>
              <button
                type="button"
                onClick={() => onAdjustBreakSeconds(-60)}
                disabled={session.remainingSeconds <= 60}
                title="Shorten break by 1 minute"
                className="inline-flex items-center gap-0.5 rounded-lg border border-white/20 bg-white/10 px-2 py-1.5 font-mono text-xs font-medium text-white transition-colors hover:bg-white/20 disabled:opacity-35"
              >
                <Minus className="h-3 w-3" aria-hidden="true" />
                <span>1m</span>
              </button>
              <button
                type="button"
                onClick={() => onAdjustBreakSeconds(60)}
                title="Add 1 minute to break"
                className="inline-flex items-center gap-0.5 rounded-lg border border-white/20 bg-white/10 px-2 py-1.5 font-mono text-xs font-medium text-white transition-colors hover:bg-white/20"
              >
                <Plus className="h-3 w-3" aria-hidden="true" />
                <span>1m</span>
              </button>
              <button
                type="button"
                onClick={() => onAdjustBreakSeconds(300)}
                title="Add 5 minutes to break"
                className="inline-flex items-center gap-0.5 rounded-lg border border-white/20 bg-white/10 px-2 py-1.5 font-mono text-xs font-medium text-white transition-colors hover:bg-white/20"
              >
                <Plus className="h-3 w-3" aria-hidden="true" />
                <span>5m</span>
              </button>
              <button
                type="button"
                onClick={onTogglePauseBreak}
                aria-label={session.paused ? 'Resume break countdown' : 'Pause break countdown'}
                className="inline-flex items-center gap-1 rounded-lg border border-white/20 bg-white/10 px-2.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/20"
              >
                {session.paused ? (
                  <>
                    <Play className="h-3 w-3" aria-hidden="true" />
                    <span>Resume Break</span>
                  </>
                ) : (
                  <>
                    <Pause className="h-3 w-3" aria-hidden="true" />
                    <span>Pause</span>
                  </>
                )}
              </button>
            </>
          )}

          {canRecoverKeptWorking && (
            <button
              type="button"
              onClick={onCreditElapsedAndResume}
              title="Add the elapsed time since break started if you kept working instead of taking a break"
              className="inline-flex items-center gap-1 rounded-lg border border-white/30 bg-white/15 px-2.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-white/25"
            >
              <Plus className="h-3 w-3" aria-hidden="true" />
              <span>
                Add {formatShortHoursMinutes(session.elapsedSinceBreakStarted)} &amp; Resume
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={onResumeWork}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-bold text-[#06080D] transition-colors hover:bg-amber-300 active:scale-[0.98]"
          >
            <Play className="h-3 w-3 fill-current" aria-hidden="true" />
            <span>
              {session.pausedTaskTitle || session.wasGeneralTimer
                ? 'Resume Work'
                : 'Done with Break'}
            </span>
          </button>

          <button
            type="button"
            onClick={onDismissBreak}
            aria-label="End break without resuming timer"
            title="Dismiss break"
            className="rounded-lg p-1.5 text-sky-200 hover:bg-white/15 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Bottom animated progress strip */}
      <div className="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-white/15">
        <motion.div
          initial={false}
          animate={{ width: `${progressPct}%` }}
          transition={{ duration: 0.4, ease: 'linear' }}
          className="h-full bg-amber-400"
        />
      </div>
    </motion.div>
  );
}
