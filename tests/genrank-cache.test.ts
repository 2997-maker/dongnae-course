import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearCache, getCached, getCacheInfo, peekCached, setCached, singleFlight, ttlForPath } from '@/lib/genrank/cache';

describe('GenRank server cache', () => {
  beforeEach(() => clearCache());

  it('returns entries only within their TTL', () => {
    vi.useFakeTimers();
    try {
      const now = Date.now();
      setCached('regions?language=ko', { data: { regions: [] }, storedAt: now, ttlMs: 1000, lastValidatedAt: now });
      expect(getCached('regions?language=ko')).toBeDefined();
      vi.advanceTimersByTime(999);
      expect(getCached('regions?language=ko')).toBeDefined();
      vi.advanceTimersByTime(2);
      expect(getCached('regions?language=ko')).toBeUndefined();
      expect(peekCached('regions?language=ko')).toBeDefined(); // expired entries stay for ETag revalidation
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps the ETag on stored entries', () => {
    const now = Date.now();
    setCached('questions/places-cafes--seoul-gangdong/results?language=ko', { data: {}, etag: '"abc"', storedAt: now, ttlMs: 60_000, lastValidatedAt: now });
    expect(peekCached('questions/places-cafes--seoul-gangdong/results?language=ko')?.etag).toBe('"abc"');
  });

  it('uses the documented TTLs per endpoint', () => {
    expect(ttlForPath('regions')).toBe(24 * 60 * 60_000);
    expect(ttlForPath('questions/places-cafes--seoul-gangdong/results')).toBe(6 * 60 * 60_000);
    expect(ttlForPath('runs')).toBe(60_000);
    expect(ttlForPath('models')).toBe(60 * 60_000);
  });

  it('coalesces concurrent loads with the same key (single-flight)', async () => {
    const load = vi.fn(async () => 'value');
    const [a, b] = await Promise.all([singleFlight('key', load), singleFlight('key', load)]);
    expect(load).toHaveBeenCalledTimes(1);
    expect(a).toBe('value');
    expect(b).toBe('value');
    expect(getCacheInfo().inFlight).toBe(0);
    await singleFlight('key', load);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('drops results from a load started before clearCache()', async () => {
    let resolve!: (value: string) => void;
    const pending = singleFlight('key', () => new Promise<string>((r) => { resolve = r; }));
    await Promise.resolve();
    clearCache();
    resolve('stale');
    await pending;
    const entry = { data: 'x', storedAt: 0, ttlMs: 1000, lastValidatedAt: 0 };
    // A generation captured before clearCache() must not write.
    setCached('key', entry, 0);
    expect(getCacheInfo().size).toBe(0);
  });
});
