const KST_FORMAT = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

/** Formats an ISO timestamp as `YYYY.MM.DD HH:mm` in KST. Returns an em dash for null/invalid input. */
export function formatUpdatedAt(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  const parts = Object.fromEntries(KST_FORMAT.formatToParts(date).map((part) => [part.type, part.value]));
  const hour = parts.hour === '24' ? '00' : parts.hour;
  return `${parts.year}.${parts.month}.${parts.day} ${hour}:${parts.minute}`;
}

export function formatWeekRange(from: string, to: string): string {
  const short = (value: string) => value.replaceAll('-', '.');
  return `${short(from)} ~ ${short(to)}`;
}

/** ISO-8601 week number for a UTC date (weeks start Monday). */
export function isoWeek(date: Date): { year: number; week: number } {
  const target = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNumber = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - dayNumber);
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((target.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return { year: target.getUTCFullYear(), week };
}

/**
 * Formats a GenRank measurement week (`weekStart`, e.g. `2026-12-20` → ISO week `2026-51 주`).
 * Returns null for null/invalid input.
 */
export function formatWeekLabel(weekStart: string | null | undefined): string | null {
  if (!weekStart) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(weekStart);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (Number.isNaN(date.getTime()) || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  const { year: isoYear, week } = isoWeek(date);
  return `${isoYear}-${String(week).padStart(2, '0')} 주`;
}
