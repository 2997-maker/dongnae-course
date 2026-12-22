import 'server-only';
import { getKakaoRestKey } from '@/lib/config';
import { KakaoError, parseKakaoSearchResponse } from './kakaoSchemas';

type SearchOptions = {
  /** Called before every actual fetch, including retries. Defaults to unlimited. */
  takeAttempt?: () => boolean;
};

type Nearby = { x?: number; y?: number; radius?: number; size?: number };

async function search(endpoint: 'keyword' | 'category', params: URLSearchParams, options: SearchOptions) {
  const key = getKakaoRestKey();
  if (!key) throw new KakaoError('NOT_CONFIGURED');
  const url = 'https://dapi.kakao.com/v2/local/search/' + endpoint + '.json?' + params;

  for (let attempt = 0; ; attempt++) {
    if (options.takeAttempt && !options.takeAttempt()) throw new KakaoError('BUDGET');
    const signal = AbortSignal.timeout(8000);
    let response: Response;
    try {
      response = await fetch(url, {
        headers: { Authorization: 'KakaoAK ' + key }, signal, cache: 'no-store', redirect: 'error',
      });
    } catch (error) {
      if (signal.aborted || (error instanceof Error && ['AbortError', 'TimeoutError'].includes(error.name))) {
        throw new KakaoError('TIMEOUT');
      }
      if (attempt > 0) throw new KakaoError('UPSTREAM');
      await new Promise((resolve) => setTimeout(resolve, 100));
      continue;
    }
    if (response.status >= 500 && attempt === 0) {
      await new Promise((resolve) => setTimeout(resolve, 100));
      continue;
    }
    if (!response.ok) throw new KakaoError('UPSTREAM');
    try {
      return parseKakaoSearchResponse(await response.json());
    } catch {
      throw new KakaoError(signal.aborted ? 'TIMEOUT' : 'BAD_RESPONSE');
    }
  }
}

function nearbyParams({ size = 15, x, y, radius }: Nearby) {
  const params = new URLSearchParams({ size: String(size) });
  if (x !== undefined && y !== undefined) {
    params.set('x', String(x));
    params.set('y', String(y));
    if (radius !== undefined) params.set('radius', String(radius));
  }
  return params;
}

export function kakaoKeywordSearch(input: Nearby & { query: string }, options: SearchOptions = {}) {
  const params = nearbyParams(input);
  params.set('query', input.query);
  return search('keyword', params, options);
}

export function kakaoCategorySearch(input: Nearby & { code: string; x: number; y: number }, options: SearchOptions = {}) {
  const params = nearbyParams(input);
  params.set('category_group_code', input.code);
  return search('category', params, options);
}
