export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const date = parseDateKey(dateKey);
  date.setDate(date.getDate() + deltaDays);
  return getLocalDateKey(date);
}

/**
 * Returns the Monday YYYY-MM-DD of the local week containing `date`.
 */
export function getWeekStartKey(date: Date = new Date()): string {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = copy.getDay(); // 0 = Sun, 1 = Mon, ...
  const diffToMonday = day === 0 ? -6 : 1 - day;
  copy.setDate(copy.getDate() + diffToMonday);
  return getLocalDateKey(copy);
}

export function shiftWeekStartKey(weekStartKey: string, deltaWeeks: number): string {
  return shiftDateKey(weekStartKey, deltaWeeks * 7);
}

export function getWeekRangeLabel(weekStartKey: string): string {
  const start = parseDateKey(weekStartKey);
  const end = parseDateKey(shiftDateKey(weekStartKey, 6));
  const sameMonth = start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear();

  if (sameMonth) {
    const monthStr = start.toLocaleDateString('en-US', { month: 'short' });
    return `${monthStr} ${start.getDate()} – ${end.getDate()}, ${end.getFullYear()}`;
  }

  const startStr = start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const endStr = end.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  return `${startStr} – ${endStr}`;
}

export function formatReadableDate(dateKey: string, todayKey?: string): string {
  const target = parseDateKey(dateKey);
  if (todayKey) {
    if (dateKey === todayKey) return 'Today';
    if (dateKey === shiftDateKey(todayKey, -1)) return 'Yesterday';
    if (dateKey === shiftDateKey(todayKey, 1)) return 'Tomorrow';
  }
  return target.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

export function formatFullDate(dateKey: string): string {
  const target = parseDateKey(dateKey);
  return target.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatTimeAgoOrClock(isoString?: string): string {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 10) return 'Saved just now';
  if (diffSec < 60) return `Saved ${diffSec}s ago`;
  return `Saved at ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
}

export function getRecentDateKeys(count: number, endDateKey: string = getLocalDateKey()): string[] {
  const keys: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    keys.push(shiftDateKey(endDateKey, -i));
  }
  return keys;
}

/**
 * Inclusive number of calendar days between two YYYY-MM-DD keys (same day => 1).
 */
export function getInclusiveDayCount(startDateKey: string, endDateKey: string): number {
  const start = parseDateKey(startDateKey);
  const end = parseDateKey(endDateKey);
  const msPerDay = 86400000;
  const diff = Math.round((end.getTime() - start.getTime()) / msPerDay);
  return Math.max(1, diff + 1);
}

/**
 * Compact human-readable label for a custom start..end date range.
 */
export function formatDateRangeLabel(startDateKey: string, endDateKey: string): string {
  const start = parseDateKey(startDateKey);
  const end = parseDateKey(endDateKey);

  if (startDateKey === endDateKey) {
    return start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }

  const sameYear = start.getFullYear() === end.getFullYear();
  const sameMonth = sameYear && start.getMonth() === end.getMonth();

  if (sameMonth) {
    const monthStr = start.toLocaleDateString('en-US', { month: 'short' });
    return `${monthStr} ${start.getDate()} – ${end.getDate()}`;
  }

  const startStr = start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const endStr = end.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
  return `${startStr} – ${endStr}`;
}
