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
