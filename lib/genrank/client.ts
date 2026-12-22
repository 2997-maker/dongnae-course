import 'server-only';
import { getGenrankApiBase, getGenrankApiKey } from '@/lib/config';
import { isAllowedGenrankPath } from './allowlist';
import { getCached, noteQuestionsWeek, peekCached, setCached, singleFlight, syncCompletedWeek, ttlForPath, type CacheEntry } from './cache';
import { getCooldown, getQuotaState, noteCooldown, noteGenrankQuota } from './quota';
import { latestCompletedWeek } from './runs';

type ErrorCode = 'NOT_CONFIGURED' | 'RATE_LIMITED' | 'QUOTA_EXCEEDED' | 'UPSTREAM' | 'BAD_RESPONSE' | 'TIMEOUT';

const messages: Record<ErrorCode, string> = {
  NOT_CONFIGURED: '서버 환경변수 GENRANK_API_KEY가 설정되지 않았습니다',
  RATE_LIMITED: 'GenRank 요청 한도에 도달했습니다',
  QUOTA_EXCEEDED: 'GenRank 갱신 한도를 소진했습니다',
  UPSTREAM: 'GenRank에 연결하지 못했습니다',
  BAD_RESPONSE: 'GenRank 응답 형식이 올바르지 않습니다',
  TIMEOUT: 'GenRank 응답 시간이 초과됐습니다',
};

export class GenrankError extends Error {
  constructor(public code: ErrorCode, public status?: number, public retryAfter?: number) {
    super(messages[code]);
    this.name = 'GenrankError';
  }
}

type Options<T> = { ttlMs?: number; parse?: (value: unknown) => T; timeoutMs?: number; staleIfError?: boolean };
export type GenrankResult<T> = { data: T; cached: boolean; stale: boolean; updatedAt: string; etag?: string };

function output<T>(entry: CacheEntry<T>, cached: boolean, stale = false): GenrankResult<T> {
  return { data: entry.data, etag: entry.etag, cached, stale, updatedAt: new Date(entry.storedAt).toISOString() };
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch (error) {
    if (error instanceof Error && ['AbortError', 'TimeoutError'].includes(error.name)) throw error;
    throw new GenrankError('BAD_RESPONSE');
  }
}

function retryDelay(value: unknown, epoch = false): number | undefined {
  if (typeof value !== 'number' && typeof value !== 'string') return;
  const raw = String(value).trim();
  if (!raw) return;
  const number = /^\d+(?:\.\d+)?$/.test(raw) ? Number(raw) : NaN;
  const seconds = Number.isFinite(number) && !epoch ? number
    : ((Number.isFinite(number) ? number * 1000 : Date.parse(raw)) - Date.now()) / 1000;
  if (Number.isFinite(seconds)) return Math.max(0, Math.ceil(seconds));
}

export async function genrankFetch<T>(path: string, params = new URLSearchParams(), opts: Options<T> = {}): Promise<GenrankResult<T>> {
  const apiKey = getGenrankApiKey();
  if (!apiKey) throw new GenrankError('NOT_CONFIGURED', 503);
  path = path.replace(/^\//, '');
  if (!isAllowedGenrankPath(path.split('/'))) throw new GenrankError('UPSTREAM');

  const query = new URLSearchParams(params);
  query.set('language', 'ko');
  query.sort();
  const key = path + '?' + query;
  const fresh = getCached<T>(key);
  if (fresh) return output(fresh, true);
  const expired = peekCached<T>(key);

  const cooldown = getCooldown();
  if (cooldown || getQuotaState().exhausted) {
    if (expired) return output(expired, true, true);
    throw new GenrankError(cooldown?.code ?? 'QUOTA_EXCEEDED', 429, cooldown?.retryAfter);
  }

  // Keep the upstream attempt shared while applying each caller's stale policy independently.
  try {
    return await singleFlight(key, async (generation) => {
      const ttlMs = opts.ttlMs ?? ttlForPath(path);
      const headers = new Headers({ Authorization: 'Bearer ' + apiKey });
      if (expired?.etag) headers.set('If-None-Match', expired.etag);
      const response = await fetch(getGenrankApiBase().replace(/\/+$/, '') + '/' + key, {
        headers, signal: AbortSignal.timeout(opts.timeoutMs ?? 8000), cache: 'no-store', redirect: 'error',
      });
      noteGenrankQuota(response.headers);

      if (response.status === 304 && expired) {
        const entry = { ...expired, etag: response.headers.get('ETag') ?? expired.etag, ttlMs, lastValidatedAt: Date.now() };
        setCached(key, entry, generation);
        return output(entry, true);
      }
      if (response.status === 429) {
        const body = await response.json().catch(() => null) as { code?: unknown; retry_at?: unknown } | null;
        const code = body?.code === 'QUOTA_EXCEEDED' ? 'QUOTA_EXCEEDED' : 'RATE_LIMITED';
        const retryAfter = retryDelay(response.headers.get('Retry-After')) ?? retryDelay(body?.retry_at, true);
        noteCooldown(code, retryAfter ?? 60);
        throw new GenrankError(code, 429, retryAfter);
      }
      if (!response.ok) throw new GenrankError('UPSTREAM', response.status);

      const value = await readJson(response);
      let data: T;
      try {
        data = opts.parse ? opts.parse(value) : value as T;
      } catch {
        throw new GenrankError('BAD_RESPONSE');
      }
      const now = Date.now();
      const entry = { data, etag: response.headers.get('ETag') ?? undefined, storedAt: now, ttlMs, lastValidatedAt: now };
      setCached(key, entry, generation);

      // New measurement week detection: a `/runs` response that reports a newer completed week
      // invalidates cached `questions/*` results so the next read fetches the new week's data.
      if (path === 'runs') {
        const completed = latestCompletedWeek(value);
        if (completed) syncCompletedWeek(completed.weekStart);
      } else if (/^questions\/[^/]+\/results$/.test(path)) {
        const weekStart = value && typeof value === 'object' ? (value as { week_start?: unknown }).week_start : null;
        if (typeof weekStart === 'string') noteQuestionsWeek(weekStart);
      }
      return output(entry, false);
    });
  } catch (error) {
    const safeError = error instanceof GenrankError ? error : new GenrankError(
      error instanceof Error && ['AbortError', 'TimeoutError'].includes(error.name) ? 'TIMEOUT' : 'UPSTREAM',
    );
    if (expired && opts.staleIfError !== false && (safeError.status === undefined || safeError.status >= 500 || safeError.status === 429)) {
      return output(expired, true, true);
    }
    throw safeError;
  }
}
