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
