import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearCache,
  getCached,
  getQuestionsWeek,
  invalidateQuestionsCache,
  noteQuestionsWeek,
  setCached,
  singleFlight,
  syncCompletedWeek,
} from '@/lib/genrank/cache';
import { genrankFetch } from '@/lib/genrank/client';
import { resetQuota } from '@/lib/genrank/quota';
import { latestCompletedWeek } from '@/lib/genrank/runs';
import { getCourse } from '@/lib/course/orchestrator';
import { REGIONS_RESPONSE, cafeQuestion, diningQuestion } from './fixtures/genrank';
import { KAKAO_DOCS, jsonResponse, kakaoResponse } from './fixtures/kakao';

const QUESTION_KEY = 'questions/places-cafes--seoul-gangdong/results?language=ko';
const entry = <T,>(data: T) => ({ data, storedAt: Date.now(), ttlMs: 60_000, lastValidatedAt: Date.now() });

function runsPayload(weekStart: string, completedAt: string) {
  return {
    meta: { week_start: null, measured_at: null, generated_at: completedAt },
    runs: [{
      id: 'run-' + weekStart, week_start: weekStart, scope: 'regional', status: 'completed',
      questions_total: 10, questions_completed: 10, started_at: null, completed_at: completedAt, routes: {},
    }],
  };
}

describe('cache invalidation and new-week detection', () => {
  beforeEach(() => {
    clearCache();
    resetQuota();
  });
  afterEach(() => {
    clearCache();
    resetQuota();
    delete process.env.GENRANK_API_KEY;
    delete process.env.KAKAO_REST_API_KEY;
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('invalidateQuestionsCache drops only questions/* entries and keeps other cached endpoints', () => {
    setCached('regions?language=ko', entry({ regions: [] }));
    setCached(QUESTION_KEY, entry({ week_start: '2026-12-20' }));
    expect(invalidateQuestionsCache()).toBe(1);
    expect(getCached('regions?language=ko')).toBeDefined();
    expect(getCached(QUESTION_KEY)).toBeUndefined();
  });

  it('stops an in-flight question load started before invalidation from writing stale data back', async () => {
    let resolve!: (value: string) => void;
    const pending = singleFlight(QUESTION_KEY, async (generation) => {
      const value = await new Promise<string>((r) => {
        resolve = r;
      });
      setCached(QUESTION_KEY, entry(value), generation);
      return value;
    });
    await Promise.resolve();
    expect(invalidateQuestionsCache()).toBe(0);
    resolve('old-week');
    await pending;
    expect(getCached(QUESTION_KEY)).toBeUndefined();
  });

  it('syncCompletedWeek establishes a baseline, ignores the same week, and invalidates on a newer week', () => {
    expect(syncCompletedWeek('2026-12-20')).toMatchObject({ changed: false, invalidated: 0, week: '2026-12-20' });
    noteQuestionsWeek('2026-12-20');
    setCached(QUESTION_KEY, entry({ week_start: '2026-12-20' }));

    expect(syncCompletedWeek('2026-12-20')).toMatchObject({ changed: false, invalidated: 0 });
    expect(syncCompletedWeek('2026-12-13')).toMatchObject({ changed: false, invalidated: 0 });
    expect(getCached(QUESTION_KEY)).toBeDefined();

    const synced = syncCompletedWeek('2026-12-27');
    expect(synced).toMatchObject({ changed: true, invalidated: 1, week: '2026-12-27' });
    expect(getCached(QUESTION_KEY)).toBeUndefined();
    expect(getQuestionsWeek()).toBe('2026-12-27');
  });

  it('drops question results cached before the completed week was known (baseline)', () => {
    setCached(QUESTION_KEY, entry({ week_start: '2026-12-13' }));
    const baseline = syncCompletedWeek('2026-12-20');
    expect(baseline).toMatchObject({ changed: false, invalidated: 1, week: '2026-12-20' });
    expect(getCached(QUESTION_KEY)).toBeUndefined();
  });

  it('latestCompletedWeek picks the newest completed run and ignores unfinished ones', () => {
    expect(latestCompletedWeek(runsPayload('2026-12-13', '2026-12-12T20:40:00Z'))).toEqual({
      weekStart: '2026-12-13', completedAt: '2026-12-12T20:40:00Z',
    });
    expect(latestCompletedWeek({
      runs: [
        { week_start: '2026-12-20', status: 'completed', completed_at: '2026-12-19T20:40:00Z' },
        { week_start: '2026-12-27', status: 'running', completed_at: null },
      ],
    })?.weekStart).toBe('2026-12-20');
    expect(latestCompletedWeek({
      runs: [
        { week_start: '2026-12-20', status: 'completed', completed_at: '2026-12-19T20:40:00Z' },
        { week_start: '2026-12-27', status: 'completed', completed_at: '2026-12-26T20:40:00Z' },
      ],
    })?.weekStart).toBe('2026-12-27');
    expect(latestCompletedWeek(null)).toBeNull();
    expect(latestCompletedWeek({ runs: 'nope' })).toBeNull();
  });

  it('genrankFetch invalidates cached question results when /runs reports a newer completed week', async () => {
    process.env.GENRANK_API_KEY = 'test-genrank-key';
    let runsWeek = '2026-12-20';
    const calls: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      calls.push(url);
      if (url.includes('/runs')) {
        const completedAt = runsWeek === '2026-12-20' ? '2026-12-19T20:40:00Z' : '2026-12-26T20:40:00Z';
        return jsonResponse(runsPayload(runsWeek, completedAt));
      }
      if (url.includes('places-cafes--seoul-gangdong/results')) return jsonResponse(cafeQuestion());
      throw new Error('unexpected fetch: ' + url);
    }));

    await genrankFetch('runs', new URLSearchParams({ scope: 'regional' }), { ttlMs: 20 });
    await genrankFetch('questions/places-cafes--seoul-gangdong/results');
    expect(getCached(QUESTION_KEY)).toBeDefined();
    expect(calls).toHaveLength(2);

    await new Promise((resolve) => setTimeout(resolve, 30));
    runsWeek = '2026-12-27';
    await genrankFetch('runs', new URLSearchParams({ scope: 'regional' }), { ttlMs: 20 });
    expect(getCached(QUESTION_KEY)).toBeUndefined();

    await genrankFetch('questions/places-cafes--seoul-gangdong/results');
    expect(calls.filter((url) => url.includes('places-cafes--seoul-gangdong/results'))).toHaveLength(2);
  });

  it('getCourse checks /runs and re-reads questions from the new week after the runs TTL expires', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-21T10:00:00Z'));
    process.env.GENRANK_API_KEY = 'test-genrank-key';
    process.env.KAKAO_REST_API_KEY = 'test-kakao-key';
    let runsWeek = '2026-12-20';
    const calls: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      calls.push(url);
      if (url.includes('genrank.com')) {
        if (url.includes('/regions')) return jsonResponse(REGIONS_RESPONSE);
        if (url.includes('/runs')) {
          const completedAt = runsWeek === '2026-12-20' ? '2026-12-19T20:40:00Z' : '2026-12-26T20:40:00Z';
          return jsonResponse(runsPayload(runsWeek, completedAt));
        }
        if (url.includes('places-cafes--seoul-gangdong/results')) {
          const result = cafeQuestion();
          result.week_start = runsWeek;
          result.meta.week_start = runsWeek;
          return jsonResponse(result);
        }
        if (url.includes('places-dining--seoul-gangdong/results')) return jsonResponse(diningQuestion());
        return jsonResponse({ error: 'not found' }, { status: 404 });
      }
      if (url.startsWith('https://dapi.kakao.com')) return jsonResponse(kakaoResponse(KAKAO_DOCS));
      throw new Error('unexpected fetch: ' + url);
    }));
    const questionCalls = () => calls.filter((url) => url.includes('places-cafes--seoul-gangdong/results')).length;

    const first = await getCourse({ region: 'seoul-gangdong' });
    expect(first.weekStart).toBe('2026-12-20');
    expect(calls.some((url) => url.includes('/runs'))).toBe(true);
    expect(questionCalls()).toBe(1);

    // Within the 60s /runs TTL nothing is refetched.
    const second = await getCourse({ region: 'seoul-gangdong' });
    expect(second.weekStart).toBe('2026-12-20');
    expect(questionCalls()).toBe(1);

    // A new completed week arrives after the /runs TTL → cached questions are invalidated and refetched.
    vi.advanceTimersByTime(61_000);
    runsWeek = '2026-12-27';
    const third = await getCourse({ region: 'seoul-gangdong' });
    expect(third.weekStart).toBe('2026-12-27');
    expect(questionCalls()).toBe(2);
  });
});
