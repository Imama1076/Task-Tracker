import { FormEvent, useState } from 'react';
import { MessageSquare, Pencil, Trash2, X } from 'lucide-react';
import { TaskComment } from '../types/tracker';

interface CommentsThreadProps {
  comments?: TaskComment[];
  composerOpen: boolean;
  privacyBlur?: boolean;
  placeholder?: string;
  onCloseComposer: () => void;
  onAddComment: (text: string) => void;
  onEditComment: (commentId: string, text: string) => void;
  onDeleteComment: (commentId: string) => void;
}

export function CommentsThread({
  comments = [],
  composerOpen,
  privacyBlur = false,
  placeholder = 'Write what you did, progress notes, or details about this item...',
  onCloseComposer,
  onAddComment,
  onEditComment,
  onDeleteComment,
}: CommentsThreadProps) {
  const [newText, setNewText] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');

  if (comments.length === 0 && !composerOpen) {
    return null;
  }

  const handleCreate = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = newText.trim();
    if (!cleaned) return;
    onAddComment(cleaned);
    setNewText('');
    onCloseComposer();
  };

  const handleSaveEdit = (e: FormEvent, commentId: string) => {
    e.preventDefault();
    const cleaned = editText.trim();
    if (!cleaned) return;
    onEditComment(commentId, cleaned);
    setEditingId(null);
    setEditText('');
  };

  const formatStamp = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  return (
    <div className="mt-2.5 space-y-2">
      {comments.length > 0 && (
        <div className="rounded-lg border border-slate-200/90 bg-slate-50/75 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-950/60">
          <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
            <MessageSquare className="h-3 w-3 text-[#0D8EFF]" aria-hidden="true" />
            <span>Comments ({comments.length})</span>
          </div>

          <ul className="divide-y divide-slate-200/70 dark:divide-slate-800">
            {comments.map((cmt) => (
              <li key={cmt.id} className="py-1.5 first:pt-0.5 last:pb-0.5">
                {editingId === cmt.id ? (
                  <form
                    onSubmit={(e) => handleSaveEdit(e, cmt.id)}
                    className="space-y-1.5"
                  >
                    <textarea
                      rows={2}
                      autoFocus
                      value={editText}
                      onChange={(e) => setEditText(e.target.value)}
                      className="w-full rounded-md border border-[#0D8EFF] bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none dark:bg-slate-900 dark:text-slate-100"
                    />
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="rounded px-2 py-0.5 text-[11px] text-slate-600 hover:bg-slate-200 dark:text-slate-400 dark:hover:bg-slate-800"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="rounded bg-[#0D8EFF] px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-[#0A7AE0]"
                      >
                        Save
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p
                        className={`whitespace-pre-wrap break-words leading-relaxed text-slate-700 dark:text-slate-300 transition-[filter] duration-150 ${
                          privacyBlur ? 'blur-[5px] select-none' : ''
                        }`}
                      >
                        {cmt.text}
                      </p>
                      <span className="font-mono text-[10px] text-slate-400 dark:text-slate-500">
                        {formatStamp(cmt.updatedAt ?? cmt.createdAt)}
                        {cmt.updatedAt ? ' (edited)' : ''}
                      </span>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(cmt.id);
                          setEditText(cmt.text);
                        }}
                        aria-label="Edit comment"
                        className="rounded p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                      >
                        <Pencil className="h-3 w-3" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteComment(cmt.id)}
                        aria-label="Delete comment"
                        className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                      >
                        <Trash2 className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {composerOpen && (
        <form
          onSubmit={handleCreate}
          className="rounded-lg border border-sky-200/80 bg-sky-50/40 p-2.5 dark:border-sky-900/60 dark:bg-sky-950/20"
        >
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-800 dark:text-slate-200">
              Add a comment (what you did, context, or details)
            </span>
            <button
              type="button"
              onClick={onCloseComposer}
              aria-label="Close comment input"
              className="rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <textarea
            rows={2}
            autoFocus
            value={newText}
            onChange={(e) => setNewText(e.target.value)}
            placeholder={placeholder}
            className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0D8EFF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
          <div className="mt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onCloseComposer}
              className="rounded-md px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!newText.trim()}
              className="rounded-md bg-[#0D8EFF] px-3 py-1 text-xs font-semibold text-white hover:bg-[#0A7AE0] disabled:opacity-40"
            >
              Save Comment
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
