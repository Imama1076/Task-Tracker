import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Eraser,
  Pencil,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { DailyNoteEntry, StickyNote, StickyNoteColor } from '../types/tracker';
import { formatReadableDate, formatTimeAgoOrClock, shiftDateKey } from '../utils/date';
import { ConfirmDialog } from './ConfirmDialog';

interface DailyNotesPanelProps {
  todayKey: string;
  notesByDate: Record<string, DailyNoteEntry>;
  stickyNotes: StickyNote[];
  privacyBlur?: boolean;
  onUpdateNote: (dateKey: string, content: string) => void;
  onClearNote: (dateKey: string) => void;
  onAddStickyNote: (payload: { title: string; content: string; color: StickyNoteColor }) => void;
  onUpdateStickyNote: (
    id: string,
    payload: { title: string; content: string; color: StickyNoteColor }
  ) => void;
  onDeleteStickyNote: (id: string) => void;
}

const STICKY_THEMES: Record<
  StickyNoteColor,
  {
    label: string;
    cardClass: string;
    dividerClass: string;
    swatchHex: string;
    accentIconClass: string;
  }
> = {
  default: {
    label: 'Paper',
    cardClass:
      'bg-white border-[#DCE5EE] dark:bg-[#1B2632] dark:border-[#2A3B4E]',
    dividerClass: 'border-[#CFDCE8] dark:border-[#34495E]',
    swatchHex: '#CBD5E1',
    accentIconClass: 'text-[#0E4E7B] dark:text-[#66B2E2]',
  },
  sage: {
    label: 'Sage',
    cardClass:
      'bg-[#EAF4EE] border-[#C9E2D4] dark:bg-[#1C3028] dark:border-[#2C4A3D]',
    dividerClass: 'border-[#B6D6C4] dark:border-[#365B4B]',
    swatchHex: '#2E7D60',
    accentIconClass: 'text-[#256B51] dark:text-[#6CC4A2]',
  },
  sky: {
    label: 'Sky',
    cardClass:
      'bg-[#E6F1FA] border-[#C4DCED] dark:bg-[#182B3B] dark:border-[#28455D]',
    dividerClass: 'border-[#B1D0E6] dark:border-[#335775]',
    swatchHex: '#0E4E7B',
    accentIconClass: 'text-[#0E4E7B] dark:text-[#66B2E2]',
  },
  sand: {
    label: 'Sand',
    cardClass:
      'bg-[#FBF3E2] border-[#E8D7B2] dark:bg-[#31291B] dark:border-[#4D4029]',
    dividerClass: 'border-[#DEC99A] dark:border-[#5D4E32]',
    swatchHex: '#C4841D',
    accentIconClass: 'text-[#946A1A] dark:text-[#E6B862]',
  },
  terracotta: {
    label: 'Clay',
    cardClass:
      'bg-[#F9ECE6] border-[#E6C7BA] dark:bg-[#35231E] dark:border-[#54372F]',
    dividerClass: 'border-[#DCBAAB] dark:border-[#68453B]',
    swatchHex: '#B85C38',
    accentIconClass: 'text-[#9F4B2B] dark:text-[#E29373]',
  },
  plum: {
    label: 'Plum',
    cardClass:
      'bg-[#F3ECF0] border-[#DECBD6] dark:bg-[#2E2229] dark:border-[#4B3742]',
    dividerClass: 'border-[#D1BAC7] dark:border-[#5F4754]',
    swatchHex: '#7D5368',
    accentIconClass: 'text-[#6A4357] dark:text-[#C89AB1]',
  },
};

const COLOR_ORDER: StickyNoteColor[] = ['sage', 'sky', 'sand', 'terracotta', 'plum', 'default'];

function formatNoteTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }) +
    ', ' +
    d.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
}

export function DailyNotesPanel({
  todayKey,
  notesByDate,
  stickyNotes,
  privacyBlur = false,
  onUpdateNote,
  onClearNote,
  onAddStickyNote,
  onUpdateStickyNote,
  onDeleteStickyNote,
}: DailyNotesPanelProps) {
  // Sticky note composer state
  const [draftTitle, setDraftTitle] = useState('');
  const [draftContent, setDraftContent] = useState('');
  const [draftColor, setDraftColor] = useState<StickyNoteColor>('sage');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Editing state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');
  const [editColor, setEditColor] = useState<StickyNoteColor>('sage');
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);

  // Scratchpad (existing per-date notes) state
  const [showScratchpad, setShowScratchpad] = useState(false);
  const [selectedDateKey, setSelectedDateKey] = useState(todayKey);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [, setTick] = useState(0);

  useEffect(() => {
    setSelectedDateKey(todayKey);
  }, [todayKey]);

  useEffect(() => {
    if (!statusNotice) return;
    const t = window.setTimeout(() => setStatusNotice(null), 2600);
    return () => window.clearTimeout(t);
  }, [statusNotice]);

  const dateNote = notesByDate[selectedDateKey];
  const dateContent = dateNote?.content ?? '';

  useEffect(() => {
    if (!dateNote?.updatedAt) return;
    const id = window.setInterval(() => setTick((t) => t + 1), 15000);
    return () => window.clearInterval(id);
  }, [dateNote?.updatedAt]);

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const sorted = [...stickyNotes].sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
    if (!q) return sorted;
    return sorted.filter(
      (n) =>
        n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q)
    );
  }, [stickyNotes, searchQuery]);

  const handleSaveNew = () => {
    const t = draftTitle.trim();
    const c = draftContent.trim();
    if (!t && !c) return;
    onAddStickyNote({
      title: t || 'Untitled note',
      content: c,
      color: draftColor,
    });
    setDraftTitle('');
    setDraftContent('');
    // Rotate next suggested tint softly so cards feel naturally varied
    const idx = COLOR_ORDER.indexOf(draftColor);
    setDraftColor(COLOR_ORDER[(idx + 1) % (COLOR_ORDER.length - 1)]);
    setStatusNotice('Note added successfully!');
  };

  const handleClearComposer = () => {
    setDraftTitle('');
    setDraftContent('');
  };

  const startEdit = (note: StickyNote) => {
    setEditingId(note.id);
    setEditTitle(note.title);
    setEditContent(note.content);
    setEditColor(note.color);
  };

  const saveEdit = () => {
    if (!editingId) return;
    const t = editTitle.trim();
    const c = editContent.trim();
    if (!t && !c) return;
    onUpdateStickyNote(editingId, {
      title: t || 'Untitled note',
      content: c,
      color: editColor,
    });
    setEditingId(null);
    setStatusNotice('Note updated.');
  };

  const todayDisplay = useMemo(() => {
    const d = new Date(`${todayKey}T12:00:00`);
    return d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
  }, [todayKey]);

  const savedLabel = dateNote?.updatedAt ? formatTimeAgoOrClock(dateNote.updatedAt) : 'Empty note';

  return (
    <div className="space-y-6">
      {/* Main Sticky Notes Board Card (inspired by attached Notes screenshot) */}
      <section className="rounded-2xl border border-[#DCE5EE] bg-white p-5 shadow-[0_4px_20px_rgba(14,78,123,0.04)] dark:border-[#263647] dark:bg-[#1B2632]">
        {/* Top Row: Status message (left) + Search input & #0E4E7B Search button (right) */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-h-[20px]">
            {statusNotice ? (
              <p className="text-xs font-semibold text-[#2E7D60] dark:text-[#6CC4A2]">
                {statusNotice}
              </p>
            ) : (
              <p className="text-xs font-medium text-[#60758B] dark:text-[#8CA3B8]">
                {stickyNotes.length} {stickyNotes.length === 1 ? 'note' : 'notes'} saved
              </p>
            )}
          </div>

          <div className="flex w-full max-w-xs items-stretch overflow-hidden rounded-lg border border-[#DCE5EE] bg-white dark:border-[#2A3B4E] dark:bg-[#141E28]">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search for..."
              aria-label="Search notes"
              className="flex-1 bg-transparent px-3 py-1.5 text-xs text-[#12263A] placeholder:text-[#8CA3B8] focus:outline-none dark:text-white"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="px-2 text-[#8CA3B8] hover:text-[#12263A] dark:hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
            <span className="inline-flex items-center justify-center bg-[#0E4E7B] px-3 text-white">
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          </div>
        </div>

        {/* Sticky Note Grid: First card is inline composer, followed by tinted note cards */}
        <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {/* Composer Card */}
          <div className="flex min-h-[290px] flex-col justify-between rounded-xl border border-[#DCE5EE] bg-white p-4 shadow-[0_6px_18px_rgba(14,78,123,0.06)] dark:border-[#2A3B4E] dark:bg-[#141E28]">
            <div className="space-y-2.5">
              <textarea
                rows={2}
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                placeholder="Enter Title"
                aria-label="New note title"
                className="w-full resize-none rounded-lg border border-[#DCE5EE] bg-[#F8FAFC] px-3 py-2 text-sm font-semibold text-[#12263A] placeholder:font-normal placeholder:text-[#8CA3B8] focus:border-[#0E4E7B] focus:bg-white focus:outline-none dark:border-[#2A3B4E] dark:bg-[#1B2632] dark:text-white"
              />

              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-[#7D90A4] dark:text-[#8CA3B8]">
                  {todayDisplay}
                </span>
                <div className="flex items-center gap-1.5" role="group" aria-label="Note color">
                  {COLOR_ORDER.map((c) => {
                    const theme = STICKY_THEMES[c];
                    const active = draftColor === c;
                    return (
                      <button
                        key={c}
                        type="button"
                        title={theme.label}
                        onClick={() => setDraftColor(c)}
                        style={{ backgroundColor: theme.swatchHex }}
                        className={`h-3.5 w-3.5 rounded-full transition-transform ${
                          active
                            ? 'scale-110 ring-2 ring-[#0E4E7B] ring-offset-1 dark:ring-[#66B2E2] dark:ring-offset-[#141E28]'
                            : 'opacity-70 hover:opacity-100'
                        }`}
                        aria-label={`Choose ${theme.label} color`}
                      />
                    );
                  })}
                </div>
              </div>

              <div className="border-t border-dashed border-[#CFDCE8] dark:border-[#34495E]" />

              <textarea
                rows={5}
                value={draftContent}
                onChange={(e) => setDraftContent(e.target.value)}
                placeholder="Enter Note"
                aria-label="New note content"
                className="w-full resize-y rounded-lg border border-[#DCE5EE] bg-[#F8FAFC] px-3 py-2 text-xs leading-relaxed text-[#12263A] placeholder:text-[#8CA3B8] focus:border-[#0E4E7B] focus:bg-white focus:outline-none dark:border-[#2A3B4E] dark:bg-[#1B2632] dark:text-[#E6EDF5]"
              />
            </div>

            <div className="mt-4 flex items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={handleSaveNew}
                disabled={!draftTitle.trim() && !draftContent.trim()}
                aria-label="Save note"
                title="Save note"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#DCE5EE] bg-white text-[#2E7D60] shadow-xs transition-colors hover:border-[#2E7D60] hover:bg-[#EAF4EE] disabled:opacity-40 dark:border-[#2A3B4E] dark:bg-[#1B2632] dark:text-[#6CC4A2]"
              >
                <Check className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleClearComposer}
                aria-label="Clear draft"
                title="Clear draft"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#DCE5EE] bg-white text-[#60758B] shadow-xs transition-colors hover:border-[#B85C38] hover:text-[#B85C38] dark:border-[#2A3B4E] dark:bg-[#1B2632] dark:text-[#98AFC4]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Existing Sticky Note Cards */}
          {filteredNotes.map((note) => {
            const theme = STICKY_THEMES[note.color] ?? STICKY_THEMES.default;
            const isEditing = editingId === note.id;

            if (isEditing) {
              const editTheme = STICKY_THEMES[editColor] ?? STICKY_THEMES.default;
              return (
                <div
                  key={note.id}
                  className={`flex min-h-[290px] flex-col justify-between rounded-xl border p-4 shadow-[0_6px_18px_rgba(14,78,123,0.06)] ${editTheme.cardClass}`}
                >
                  <div className="space-y-2.5">
                    <input
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      placeholder="Note title"
                      className="w-full rounded-lg border border-black/10 bg-white/80 px-2.5 py-1.5 text-sm font-semibold text-[#12263A] focus:border-[#0E4E7B] focus:outline-none dark:border-white/10 dark:bg-black/20 dark:text-white"
                    />
                    <div className="flex items-center gap-1.5">
                      {COLOR_ORDER.map((c) => {
                        const t = STICKY_THEMES[c];
                        return (
                          <button
                            key={c}
                            type="button"
                            onClick={() => setEditColor(c)}
                            style={{ backgroundColor: t.swatchHex }}
                            className={`h-3.5 w-3.5 rounded-full ${
                              editColor === c ? 'ring-2 ring-[#0E4E7B] ring-offset-1' : 'opacity-70'
                            }`}
                            aria-label={`Set ${t.label} color`}
                          />
                        );
                      })}
                    </div>
                    <div className={`border-t border-dashed ${editTheme.dividerClass}`} />
                    <textarea
                      rows={6}
                      value={editContent}
                      onChange={(e) => setEditContent(e.target.value)}
                      className="w-full resize-y rounded-lg border border-black/10 bg-white/80 px-2.5 py-2 text-xs leading-relaxed text-[#12263A] focus:border-[#0E4E7B] focus:outline-none dark:border-white/10 dark:bg-black/20 dark:text-[#E6EDF5]"
                    />
                  </div>
                  <div className="mt-4 flex items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={saveEdit}
                      aria-label="Save changes"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#0E4E7B] text-white hover:bg-[#135D90]"
                    >
                      <Check className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      aria-label="Cancel edit"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-black/15 bg-white/80 text-[#4F647A] hover:bg-white dark:border-white/15 dark:bg-black/20 dark:text-[#C5D4E2]"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            }

            return (
              <article
                key={note.id}
                className={`flex min-h-[290px] flex-col justify-between rounded-xl border p-4 shadow-[0_4px_14px_rgba(14,78,123,0.05)] transition-shadow hover:shadow-[0_8px_22px_rgba(14,78,123,0.09)] ${theme.cardClass}`}
              >
                <div className="flex flex-1 flex-col">
                  <h3
                    className={`break-words text-sm font-bold text-[#12263A] dark:text-white ${
                      privacyBlur ? 'blur-[4px] select-none' : ''
                    }`}
                  >
                    {note.title}
                  </h3>
                  <p className="mt-3 text-[11px] font-medium tabular-nums text-[#60758B] dark:text-[#98AFC4]">
                    {formatNoteTimestamp(note.updatedAt)}
                  </p>
                  <div className={`my-2 border-t border-dashed ${theme.dividerClass}`} />
                  <p
                    className={`max-h-[148px] flex-1 overflow-y-auto whitespace-pre-wrap break-words pr-1 text-xs leading-relaxed text-[#253B52] dark:text-[#DCE6F0] ${
                      privacyBlur ? 'blur-[5px] select-none' : ''
                    }`}
                  >
                    {note.content}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => startEdit(note)}
                    aria-label={`Edit ${note.title}`}
                    title="Edit note"
                    className={`rounded-md p-1.5 transition-colors hover:bg-black/5 dark:hover:bg-white/10 ${theme.accentIconClass}`}
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTargetId(note.id)}
                    aria-label={`Delete ${note.title}`}
                    title="Delete note"
                    className="rounded-md p-1.5 text-[#0E4E7B] transition-colors hover:bg-[#B85C38]/12 hover:text-[#B85C38] dark:text-[#66B2E2] dark:hover:text-[#E29373]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </article>
            );
          })}

          {filteredNotes.length === 0 && searchQuery.trim() !== '' && (
            <div className="flex min-h-[140px] items-center justify-center rounded-xl border border-dashed border-[#DCE5EE] p-4 text-center text-xs text-[#60758B] sm:col-span-1 dark:border-[#2A3B4E] dark:text-[#8CA3B8]">
              No notes match “{searchQuery}”.
            </div>
          )}
        </div>
      </section>

      {/* Collapsible Date-wise Scratchpad (keeps existing notesByDate accessible) */}
      <section className="rounded-2xl border border-[#DCE5EE] bg-white px-5 py-3.5 dark:border-[#263647] dark:bg-[#1B2632]">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setShowScratchpad((v) => !v)}
            className="text-xs font-semibold text-[#12263A] hover:text-[#0E4E7B] dark:text-[#E6EDF5]"
          >
            {showScratchpad ? 'Hide' : 'Open'} Date Scratchpad ({formatReadableDate(selectedDateKey, todayKey)})
          </button>

          {showScratchpad && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setSelectedDateKey((d) => shiftDateKey(d, -1))}
                aria-label="Previous day's note"
                className="rounded-md p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setSelectedDateKey(todayKey)}
                className="rounded-md px-2 py-0.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                {formatReadableDate(selectedDateKey, todayKey)}
              </button>
              <button
                type="button"
                onClick={() => setSelectedDateKey((d) => shiftDateKey(d, 1))}
                disabled={selectedDateKey >= todayKey}
                aria-label="Next day's note"
                className="rounded-md p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30 dark:hover:bg-slate-800"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        {showScratchpad && (
          <div className="mt-3">
            <textarea
              aria-label={`Daily notes for ${selectedDateKey}`}
              rows={5}
              value={dateContent}
              onChange={(e) => onUpdateNote(selectedDateKey, e.target.value)}
              placeholder="Write a quick scratchpad note for this date..."
              className={`w-full resize-y rounded-xl border border-[#DCE5EE] bg-[#F8FAFC] px-3.5 py-2.5 text-sm leading-relaxed text-[#12263A] placeholder:text-[#8CA3B8] focus:border-[#0E4E7B] focus:bg-white focus:outline-none dark:border-[#2A3B4E] dark:bg-[#141E28] dark:text-[#E6EDF5] ${
                privacyBlur ? 'blur-[5px] select-none' : ''
              }`}
            />
            <div className="mt-2 flex items-center justify-between text-xs text-[#60758B] dark:text-[#8CA3B8]">
              <span>{savedLabel}</span>
              <div className="flex items-center gap-3">
                <span className="tabular-nums">{dateContent.length} chars</span>
                {dateContent.trim().length > 0 && (
                  <button
                    type="button"
                    onClick={() => setConfirmClearOpen(true)}
                    className="inline-flex items-center gap-1 font-medium hover:text-[#B85C38]"
                  >
                    <Eraser className="h-3 w-3" />
                    Clear
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(deleteTargetId)}
        title="Delete this note?"
        description="This sticky note will be removed permanently."
        confirmLabel="Delete"
        onConfirm={() => {
          if (deleteTargetId) onDeleteStickyNote(deleteTargetId);
          setDeleteTargetId(null);
        }}
        onCancel={() => setDeleteTargetId(null)}
      />

      <ConfirmDialog
        open={confirmClearOpen}
        title="Clear this daily scratchpad?"
        description={`This will erase your scratchpad note for ${formatReadableDate(
          selectedDateKey,
          todayKey
        )}.`}
        confirmLabel="Clear"
        onConfirm={() => {
          onClearNote(selectedDateKey);
          setConfirmClearOpen(false);
        }}
        onCancel={() => setConfirmClearOpen(false)}
      />
    </div>
  );
}
