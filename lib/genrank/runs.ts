/**
 * Pure helpers for the GenRank `/runs` payload (raw JSON or parsed `GenrankRunsResponse`).
 * Used to detect a newly completed measurement week without depending on the schema parser.
 */
export type LatestCompletedRun = { weekStart: string; completedAt: string | null };

export function latestCompletedWeek(payload: unknown): LatestCompletedRun | null {
  const runs = payload && typeof payload === 'object' && Array.isArray((payload as { runs?: unknown }).runs)
    ? (payload as { runs: unknown[] }).runs
    : [];
  let best: { weekStart: string; completedAt: string | null; time: number } | null = null;
  for (const item of runs) {
    if (!item || typeof item !== 'object') continue;
    const run = item as { week_start?: unknown; status?: unknown; completed_at?: unknown };
    if (run.status !== 'completed' || typeof run.week_start !== 'string' || !run.week_start) continue;
    const completedAt = typeof run.completed_at === 'string' && run.completed_at ? run.completed_at : null;
    const parsedCompleted = completedAt ? Date.parse(completedAt) : NaN;
    const parsedWeek = Date.parse(run.week_start);
    const time = Number.isFinite(parsedCompleted) ? parsedCompleted : Number.isFinite(parsedWeek) ? parsedWeek : 0;
    if (!best || time > best.time || (time === best.time && run.week_start > best.weekStart)) {
      best = { weekStart: run.week_start, completedAt, time };
    }
  }
  return best ? { weekStart: best.weekStart, completedAt: best.completedAt } : null;
}
