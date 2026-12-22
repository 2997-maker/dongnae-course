import 'server-only';

export type CacheEntry<T = unknown> = {
  data: T;
  etag?: string;
  storedAt: number;
  ttlMs: number;
  lastValidatedAt: number;
};

const MAX_ENTRIES = 200;
const entries = new Map<string, CacheEntry>();
const flights = new Map<string, Promise<unknown>>();
let generation = 0;

/** The measurement week the cached `questions/*` entries were fetched for (null until known). */
let questionsWeek: string | null = null;

export function ttlForPath(path: string): number {
  if (path === 'regions') return 24 * 60 * 60_000;
  if (path === 'runs') return 60_000;
  if (/^questions\/[^/]+\/results$/.test(path)) return 6 * 60 * 60_000;
  return 60 * 60_000;
}

export function peekCached<T>(key: string): CacheEntry<T> | undefined {
  const entry = entries.get(key);
  if (entry) {
    entries.delete(key);
    entries.set(key, entry);
  }
  return entry as CacheEntry<T> | undefined;
}

export function getCached<T>(key: string): CacheEntry<T> | undefined {
  const entry = peekCached<T>(key);
  return entry && Date.now() - entry.lastValidatedAt < entry.ttlMs ? entry : undefined;
}

export function setCached<T>(key: string, entry: CacheEntry<T>, expectedGeneration = generation): void {
  if (expectedGeneration !== generation) return;
  entries.delete(key);
  entries.set(key, entry);
  if (entries.size > MAX_ENTRIES) entries.delete(entries.keys().next().value!);
}

export function clearCache(): void {
  generation++;
  entries.clear();
  flights.clear();
  questionsWeek = null;
}

export const getCacheInfo = () => ({ size: entries.size, inFlight: flights.size, maxEntries: MAX_ENTRIES });

export function singleFlight<T>(key: string, load: (generation: number) => Promise<T>): Promise<T> {
  const pending = flights.get(key);
  if (pending) return pending as Promise<T>;
  const currentGeneration = generation;
  const flight = Promise.resolve().then(() => load(currentGeneration)).finally(() => {
    if (flights.get(key) === flight) flights.delete(key);
  });
  flights.set(key, flight);
  return flight;
}

/**
 * Drops every cached `questions/*` entry (and any in-flight question load) so the next request
 * re-reads the new measurement week from GenRank. Other cached endpoints (`regions`, `runs`, …) stay.
 * The generation bump stops loads that started before this call from writing stale data back.
 */
export function invalidateQuestionsCache(): number {
  let removed = 0;
  for (const key of [...entries.keys()]) {
    if (key.startsWith('questions/')) {
      entries.delete(key);
      removed += 1;
    }
  }
  for (const key of [...flights.keys()]) {
    if (key.startsWith('questions/')) flights.delete(key);
  }
  generation += 1;
  return removed;
}

export const getQuestionsWeek = () => questionsWeek;

/** Remembers the measurement week of freshly fetched question results (never moves backwards). */
export function noteQuestionsWeek(weekStart: string | null | undefined): void {
  if (!weekStart) return;
  if (questionsWeek === null || weekStart > questionsWeek) questionsWeek = weekStart;
}

export type WeekSyncResult = { changed: boolean; invalidated: number; week: string | null };

/**
 * Compares the latest completed run week (from `/runs`) with the week the question cache belongs to.
 * When a newer week is detected, existing `questions/*` cache entries are invalidated so the new
 * data is fetched again.
 */
export function syncCompletedWeek(weekStart: string | null | undefined): WeekSyncResult {
  if (!weekStart) return { changed: false, invalidated: 0, week: questionsWeek };
  if (questionsWeek === null) {
    // First time we learn the completed week. If question results were cached before we knew
    // which week they belonged to, drop them so they are refetched under the known week.
    const hasCachedQuestions = [...entries.keys()].some((key) => key.startsWith('questions/'));
    const invalidated = hasCachedQuestions ? invalidateQuestionsCache() : 0;
    questionsWeek = weekStart;
    return { changed: false, invalidated, week: weekStart };
  }
  if (weekStart <= questionsWeek) return { changed: false, invalidated: 0, week: questionsWeek };
  const invalidated = invalidateQuestionsCache();
  questionsWeek = weekStart;
  return { changed: true, invalidated, week: weekStart };
}
