import { useState } from 'react';
import {
  ArrowLeftRight,
  Briefcase,
  Calendar,
  CheckCircle2,
  Edit3,
  Flame,
  MessageSquare,
  MessageSquareWarning,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { DailyHistoryEntry, DailyNoteEntry } from '../types/tracker';
import { formatFullDate, formatReadableDate, getRecentDateKeys } from '../utils/date';
import { formatFocusDuration } from '../utils/storage';
import { CommentsThread } from './CommentsThread';
import { ConfirmDialog } from './ConfirmDialog';

interface HistoryAnalyticsViewProps {
  todayKey: string;
  historyByDate: Record<string, DailyHistoryEntry>;
  notesByDate: Record<string, DailyNoteEntry>;
  streak: { current: number; best: number };
  privacyBlur?: boolean;
  onAddHistoryTaskComment: (dateKey: string, taskId: string, text: string) => void;
  onEditHistoryTaskComment: (
    dateKey: string,
    taskId: string,
    commentId: string,
    text: string
  ) => void;
  onDeleteHistoryTaskComment: (dateKey: string, taskId: string, commentId: string) => void;
  onDeleteDay: (dateKey: string) => void;
  onOpenDateInDashboard: (dateKey: string) => void;
}

export function HistoryAnalyticsView({
  todayKey,
  historyByDate,
  notesByDate,
  streak,
  privacyBlur = false,
  onAddHistoryTaskComment,
  onEditHistoryTaskComment,
  onDeleteHistoryTaskComment,
  onDeleteDay,
  onOpenDateInDashboard,
}: HistoryAnalyticsViewProps) {
  const recent14Keys = getRecentDateKeys(14, todayKey);
  const [selectedDateKey, setSelectedDateKey] = useState<string>(todayKey);
  const [commentTargetKey, setCommentTargetKey] = useState<string | null>(null);
  const [confirmDeleteDate, setConfirmDeleteDate] = useState<string | null>(null);

  const recordedEntries = recent14Keys
    .map((k) => historyByDate[k])
    .filter((entry): entry is DailyHistoryEntry => Boolean(entry && entry.totalCount > 0));

  const avg14Rate =
    recordedEntries.length > 0
      ? Math.round(
          recordedEntries.reduce((sum, e) => sum + e.completionRate, 0) / recordedEntries.length
        )
      : 0;

  const totalCompleted14 = recordedEntries.reduce((sum, e) => sum + e.completedCount, 0);
  const totalAlt14 = recordedEntries.reduce((sum, e) => sum + (e.alternativeCount ?? 0), 0);
  const totalJustified14 = recordedEntries.reduce(
    (sum, e) => sum + e.skippedCount + (e.deferredCount ?? 0),
    0
  );

  const selectedEntry = historyByDate[selectedDateKey];
  const selectedNote = notesByDate[selectedDateKey];

  const allRecordedDatesDesc = Object.keys(historyByDate)
    .sort((a, b) => (a < b ? 1 : -1))
    .slice(0, 30);

  return (
    <div className="space-y-8">
      {/* Themed Header with Integrated 4-Column KPI Summary */}
      <section className="rounded-2xl border border-[#135D90]/40 bg-gradient-to-r from-[#06080D] via-[#0E4E7B] to-[#135D90] px-6 py-5 text-white shadow-sm">
        <div className="border-b border-white/15 pb-4">
          <h2 className="font-display text-lg font-bold tracking-tight text-white">
            Reports &amp; History
          </h2>
          <p className="mt-0.5 text-xs text-sky-100/85">
            Inspect multi-day completion trends, alternatives logged, client-priority adjustments, and past notes.
          </p>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4 lg:divide-x lg:divide-white/15">
          <div>
            <p className="text-[11px] font-medium text-sky-200/85">Current Streak</p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono text-2xl font-bold tabular-nums text-white">
                {streak.current}
              </span>
              <span className="inline-flex items-center gap-1 text-xs text-amber-300">
                <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                days
              </span>
            </div>
            <p className="mt-0.5 font-mono text-[11px] tabular-nums text-sky-200/75">
              Best: {streak.best} days
            </p>
          </div>

          <div className="lg:pl-6">
            <p className="text-[11px] font-medium text-sky-200/85">14-Day Adjusted Rate</p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono text-2xl font-bold tabular-nums text-white">
                {avg14Rate}%
              </span>
              <TrendingUp className="h-3.5 w-3.5 text-sky-200" aria-hidden="true" />
            </div>
            <p className="mt-0.5 font-mono text-[11px] tabular-nums text-sky-200/75">
              Across {recordedEntries.length} active days
            </p>
          </div>

          <div className="lg:pl-6">
            <p className="text-[11px] font-medium text-sky-200/85">Completed + Alternatives</p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono text-2xl font-bold tabular-nums text-emerald-300">
                {totalCompleted14 + totalAlt14}
              </span>
              <span className="font-mono text-xs tabular-nums text-cyan-200">
                ({totalAlt14} alt)
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-sky-200/75">Last 14 days</p>
          </div>

          <div className="lg:pl-6">
            <p className="text-[11px] font-medium text-sky-200/85">Justified / Adjusted</p>
            <div className="mt-1">
              <span className="font-mono text-2xl font-bold tabular-nums text-amber-300">
                {totalJustified14}
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-sky-200/75">Last 14 days</p>
          </div>
        </div>
      </section>

      {/* Open 14-Day Interactive Bar Chart */}
      <section>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
              Last 14 Days Breakdown
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Click any day column to inspect tasks, alternatives, justifications, and notes.
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs text-slate-600 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#0E4E7B]" />
              Done
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-cyan-400" />
              Alternative
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-amber-400" />
              Justified
            </span>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-14 gap-1.5 sm:gap-2.5 items-end h-44">
          {recent14Keys.map((dateKey) => {
            const entry = historyByDate[dateKey];
            const total = entry?.totalCount ?? 0;
            const completedPct =
              total > 0 ? Math.round(((entry?.completedCount ?? 0) / total) * 100) : 0;
            const altPct =
              total > 0 ? Math.round(((entry?.alternativeCount ?? 0) / total) * 100) : 0;
            const skippedPct =
              total > 0
                ? Math.round(
                    (((entry?.skippedCount ?? 0) + (entry?.deferredCount ?? 0)) / total) * 100
                  )
                : 0;
            const isSelected = selectedDateKey === dateKey;
            const shortDay = dateKey.slice(8, 10);

            return (
              <button
                key={dateKey}
                type="button"
                onClick={() => setSelectedDateKey(dateKey)}
                className="group flex h-full flex-col items-center justify-end gap-2 focus:outline-none"
              >
                <span className="font-mono text-[10px] tabular-nums text-slate-500 opacity-0 transition-opacity group-hover:opacity-100 dark:text-slate-400">
                  {total > 0 ? `${entry.completionRate}%` : '—'}
                </span>
                <div
                  className={`flex w-full max-w-[32px] flex-1 flex-col justify-end overflow-hidden rounded-md bg-slate-100 transition-all dark:bg-slate-800 ${
                    isSelected
                      ? 'ring-2 ring-[#0E4E7B] ring-offset-2 ring-offset-white dark:ring-offset-slate-900'
                      : 'group-hover:bg-slate-200 dark:group-hover:bg-slate-700'
                  }`}
                >
                  {skippedPct > 0 && (
                    <div style={{ height: `${skippedPct}%` }} className="w-full bg-amber-400" />
                  )}
                  {altPct > 0 && (
                    <div style={{ height: `${altPct}%` }} className="w-full bg-cyan-400" />
                  )}
                  {completedPct > 0 && (
                    <div style={{ height: `${completedPct}%` }} className="w-full bg-[#0E4E7B]" />
                  )}
                </div>
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    isSelected
                      ? 'font-semibold text-[#0E4E7B]'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {shortDay}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Detail Inspector + Performance Table (Open hairline layout) */}
      <div className="grid grid-cols-1 gap-8 border-t border-slate-200/80 pt-7 lg:grid-cols-12 dark:border-slate-800">
        <section className="lg:col-span-6">
          <div className="flex items-center justify-between gap-2 border-b border-slate-200/80 pb-3 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-[#0E4E7B]" aria-hidden="true" />
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                {formatFullDate(selectedDateKey)}
              </h3>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {selectedEntry && (
                <span className="font-mono text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-300">
                  {selectedEntry.completionRate}% · {formatFocusDuration(selectedEntry.focusSeconds ?? 0)}
                </span>
              )}
              <button
                type="button"
                onClick={() => onOpenDateInDashboard(selectedDateKey)}
                title={`Open ${selectedDateKey} in Daily Tasks to add, remove, or edit activities`}
                className="inline-flex items-center gap-1 rounded-md border border-sky-200 bg-sky-50/70 px-2.5 py-1 text-xs font-medium text-[#0E4E7B] transition-colors hover:bg-sky-100 dark:border-sky-900/60 dark:bg-sky-950/40 dark:text-sky-300 dark:hover:bg-sky-950/70"
              >
                <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Edit in Daily Tasks</span>
              </button>
              {(selectedEntry || selectedNote) && (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteDate(selectedDateKey)}
                  title={`Remove all logs and timetable for ${selectedDateKey}`}
                  className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50/70 px-2.5 py-1 text-xs font-medium text-red-700 transition-colors hover:bg-red-100 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300 dark:hover:bg-red-950/70"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Remove Day</span>
                </button>
              )}
            </div>
          </div>

          {!selectedEntry || selectedEntry.tasks.length === 0 ? (
            <p className="py-6 text-xs text-slate-500 dark:text-slate-400">
              No tasks logged on this date.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
              {selectedEntry.tasks.map((task) => (
                <li key={task.id} className="py-3 first:pt-1 last:pb-1">
                  <div className="flex items-start gap-2.5 min-w-0">
                    {task.status === 'completed' ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    ) : task.status === 'alternative' ? (
                      <ArrowLeftRight className="mt-0.5 h-4 w-4 shrink-0 text-cyan-600" />
                    ) : task.status === 'client_deferred' ? (
                      <Briefcase className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
                    ) : task.status === 'skipped' ? (
                      <MessageSquareWarning className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    ) : (
                      <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full border border-slate-400" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p
                            className={`text-sm font-medium text-slate-900 dark:text-slate-100 transition-[filter] duration-150 ${
                              privacyBlur ? 'blur-[5px] select-none' : ''
                            }`}
                          >
                            {task.title}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                            {task.type === 'recurring' ? 'Daily Routine' : 'One-Time'} ·{' '}
                            {task.category === 'client' ? 'Client Work · ' : ''}
                            {task.priority}
                            {task.timeSpentSeconds > 0
                              ? ` · ${formatFocusDuration(task.timeSpentSeconds)}`
                              : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const key = `${selectedDateKey}:${task.id}`;
                            setCommentTargetKey((cur) => (cur === key ? null : key));
                          }}
                          className={`inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors ${
                            commentTargetKey === `${selectedDateKey}:${task.id}` ||
                            (task.comments?.length ?? 0) > 0
                              ? 'bg-sky-50 text-[#0E4E7B] dark:bg-sky-950/50 dark:text-sky-300'
                              : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800'
                          }`}
                        >
                          <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            Comment
                            {task.comments && task.comments.length > 0
                              ? ` (${task.comments.length})`
                              : ''}
                          </span>
                        </button>
                      </div>
                      {task.status === 'alternative' && task.alternativeText && (
                        <p
                          className={`mt-1.5 rounded-md border border-cyan-200/70 bg-cyan-50/50 px-2.5 py-1.5 text-xs text-slate-700 dark:border-cyan-900/50 dark:bg-cyan-950/20 dark:text-slate-300 transition-[filter] duration-150 ${
                            privacyBlur ? 'blur-[5px] select-none' : ''
                          }`}
                        >
                          <span className="font-semibold text-cyan-800 dark:text-cyan-300">
                            Did instead:{' '}
                          </span>
                          {task.alternativeText}
                        </p>
                      )}
                      {(task.status === 'skipped' || task.status === 'client_deferred') &&
                        task.justification && (
                          <p
                            className={`mt-1.5 rounded-md border border-amber-200/70 bg-amber-50/50 px-2.5 py-1.5 text-xs text-slate-700 dark:border-amber-900/50 dark:bg-amber-950/20 dark:text-slate-300 transition-[filter] duration-150 ${
                              privacyBlur ? 'blur-[5px] select-none' : ''
                            }`}
                          >
                            <span className="font-semibold text-amber-800 dark:text-amber-300">
                              {task.status === 'client_deferred' ? 'Adjusted: ' : 'Justification: '}
                            </span>
                            {task.justification}
                          </p>
                        )}
                      <CommentsThread
                        comments={task.comments}
                        composerOpen={commentTargetKey === `${selectedDateKey}:${task.id}`}
                        privacyBlur={privacyBlur}
                        placeholder="Add a comment or record what you did on this task..."
                        onCloseComposer={() => setCommentTargetKey(null)}
                        onAddComment={(text) =>
                          onAddHistoryTaskComment(selectedDateKey, task.id, text)
                        }
                        onEditComment={(commentId, text) =>
                          onEditHistoryTaskComment(selectedDateKey, task.id, commentId, text)
                        }
                        onDeleteComment={(commentId) =>
                          onDeleteHistoryTaskComment(selectedDateKey, task.id, commentId)
                        }
                      />
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {selectedNote?.content && (
            <div className="mt-4 border-t border-slate-100 pt-3.5 dark:border-slate-800">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Daily Scratchpad Note
              </p>
              <p
                className={`mt-1 whitespace-pre-wrap text-xs leading-relaxed text-slate-600 dark:text-slate-400 transition-[filter] duration-150 ${
                  privacyBlur ? 'blur-[5px] select-none' : ''
                }`}
              >
                {selectedNote.content}
              </p>
            </div>
          )}
        </section>

        {/* Daily Performance Ledger Table */}
        <section className="border-t border-slate-200/80 pt-6 lg:col-span-6 lg:border-t-0 lg:border-l lg:pl-8 lg:pt-0 dark:border-slate-800">
          <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
            Daily Performance Log
          </h3>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="py-2.5 pl-3 font-medium">Date</th>
                  <th className="py-2.5 text-right font-medium">Done</th>
                  <th className="py-2.5 text-right font-medium">Alt</th>
                  <th className="py-2.5 text-right font-medium">Justified</th>
                  <th className="py-2.5 text-right font-medium">Rate</th>
                  <th className="py-2.5 pr-3 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {allRecordedDatesDesc.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 pl-3 text-slate-500">
                      No daily logs recorded yet. Add your first tasks to begin tracking.
                    </td>
                  </tr>
                ) : (
                  allRecordedDatesDesc.map((dateKey) => {
                    const row = historyByDate[dateKey];
                    const isSelected = dateKey === selectedDateKey;
                    const barColor =
                      row.completionRate >= 80
                        ? 'bg-emerald-500'
                        : row.completionRate >= 50
                        ? 'bg-amber-500'
                        : 'bg-[#0E4E7B]';

                    return (
                      <tr
                        key={dateKey}
                        onClick={() => setSelectedDateKey(dateKey)}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-sky-50/90 text-slate-900 shadow-[inset_3px_0_0_#0E4E7B] dark:bg-[#0E4E7B]/25 dark:text-slate-100 dark:shadow-[inset_3px_0_0_#38bdf8]'
                            : 'text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        <td className="py-2.5 pl-3 font-medium">
                          <span
                            className={
                              isSelected
                                ? 'font-semibold text-[#0E4E7B] dark:text-sky-300'
                                : 'text-slate-900 dark:text-slate-100'
                            }
                          >
                            {formatReadableDate(dateKey, todayKey)}
                          </span>
                          <span
                            className={`ml-1.5 font-mono text-[11px] tabular-nums ${
                              isSelected
                                ? 'text-slate-500 dark:text-sky-200/75'
                                : 'text-slate-400 dark:text-slate-500'
                            }`}
                          >
                            {dateKey}
                          </span>
                        </td>
                        <td className="py-2.5 text-right font-mono tabular-nums">
                          {row.completedCount}/{row.totalCount}
                        </td>
                        <td className="py-2.5 text-right font-mono tabular-nums">
                          {row.alternativeCount ?? 0}
                        </td>
                        <td className="py-2.5 text-right font-mono tabular-nums">
                          {row.skippedCount + (row.deferredCount ?? 0)}
                        </td>
                        <td className="py-2.5 text-right font-mono tabular-nums">
                          <div className="inline-flex items-center gap-2">
                            <div
                              className={`hidden h-1.5 w-14 overflow-hidden rounded-full sm:block ${
                                isSelected
                                  ? 'bg-sky-200/80 dark:bg-sky-900/60'
                                  : 'bg-slate-200/80 dark:bg-slate-700'
                              }`}
                            >
                              <div
                                style={{ width: `${row.completionRate}%` }}
                                className={`h-full ${barColor}`}
                              />
                            </div>
                            <span
                              className={`w-8 text-right font-semibold ${
                                isSelected ? 'text-[#0E4E7B] dark:text-sky-300' : ''
                              }`}
                            >
                              {row.completionRate}%
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 pr-3 text-right">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setConfirmDeleteDate(dateKey);
                            }}
                            aria-label={`Remove day ${dateKey}`}
                            title={`Remove ${formatReadableDate(dateKey, todayKey)} (${dateKey})`}
                            className={`rounded-md p-1.5 transition-colors ${
                              isSelected
                                ? 'text-slate-500 hover:bg-red-100 hover:text-red-600 dark:text-sky-200/75 dark:hover:bg-red-950/60 dark:hover:text-red-300'
                                : 'text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/50 dark:hover:text-red-400'
                            }`}
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <ConfirmDialog
        open={Boolean(confirmDeleteDate)}
        title={`Remove ${confirmDeleteDate ? formatReadableDate(confirmDeleteDate, todayKey) : 'this day'}?`}
        description="This permanently removes that day's history log, timetable entries, notes, hydration count, and scheduled one-off tasks. Your recurring daily templates remain intact."
        confirmLabel="Remove Day"
        variant="danger"
        onConfirm={() => {
          if (confirmDeleteDate) {
            onDeleteDay(confirmDeleteDate);
            if (confirmDeleteDate === selectedDateKey && confirmDeleteDate !== todayKey) {
              setSelectedDateKey(todayKey);
            }
          }
          setConfirmDeleteDate(null);
        }}
        onCancel={() => setConfirmDeleteDate(null)}
      />
    </div>
  );
}
