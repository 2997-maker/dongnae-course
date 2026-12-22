import type { ApiError, ChipsState, CourseResponse, HealthResponse, RegionsResponse } from '@/lib/types';

export class ApiRequestError extends Error {
  code: string;
  status: number;
  retryAfter?: number;
  constructor(status: number, code: string, message: string, retryAfter?: number) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

async function getJson<T>(url: string, signal?: AbortSignal, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, { ...init, signal, cache: 'no-store' });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new ApiRequestError(0, 'NETWORK', '네트워크에 연결하지 못했어요');
  }
  if (!response.ok) {
    let payload: ApiError | null = null;
    try {
      payload = (await response.json()) as ApiError;
    } catch {
      payload = null;
    }
    throw new ApiRequestError(
      response.status,
      payload?.error?.code ?? 'UPSTREAM',
      payload?.error?.message ?? '요청을 처리하지 못했어요',
      payload?.error?.retryAfter,
    );
  }
  return (await response.json()) as T;
}

export function fetchHealth(signal?: AbortSignal): Promise<HealthResponse> {
  return getJson<HealthResponse>('/api/health', signal);
}

export function fetchRegions(signal?: AbortSignal): Promise<RegionsResponse> {
  return getJson<RegionsResponse>('/api/genrank/regions', signal);
}

export type CourseQuery = { region: string; seed: number; subarea?: string | null; purpose?: string | null } & ChipsState;

export function buildCourseQueryString(query: CourseQuery): string {
  const params = new URLSearchParams();
  params.set('region', query.region);
  if (query.subarea) params.set('subarea', query.subarea);
  if (query.purpose) params.set('purpose', query.purpose);
  for (const sector of ['situation', 'food', 'hobby', 'mood'] as const) {
    if (query[sector].length) params.set(sector, query[sector].join(','));
  }
  if (query.seed > 0) params.set('seed', String(query.seed));
  return params.toString();
}

export function fetchCourse(query: CourseQuery, signal?: AbortSignal): Promise<CourseResponse> {
  return getJson<CourseResponse>('/api/course?' + buildCourseQueryString(query), signal);
}
