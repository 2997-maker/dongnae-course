import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET as healthGET } from '@/app/api/health/route';
import { GET as regionsGET } from '@/app/api/genrank/regions/route';
import { GET as proxyGET } from '@/app/api/genrank/[...path]/route';
import { GET as placesGET } from '@/app/api/places/search/route';
import { GET as courseGET } from '@/app/api/course/route';
import { clearCache } from '@/lib/genrank/cache';
import { resetQuota } from '@/lib/genrank/quota';
import { MODELS_RESPONSE, REGIONS_RESPONSE, RUNS_RESPONSE, cafeQuestion, diningQuestion } from './fixtures/genrank';
import { KAKAO_DOCS, kakaoResponse, jsonResponse } from './fixtures/kakao';

const GENRANK_KEY = 'super-secret-genrank-key';
const KAKAO_KEY = 'super-secret-kakao-key';

const ctx = (path: string[]) => ({ params: Promise.resolve({ path }) });

function stubCourseFetch() {
  const fn = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
    const url = String(input);
    if (url.includes('genrank.com')) {
      if (url.includes('/regions')) return jsonResponse(REGIONS_RESPONSE);
      if (url.includes('/models')) return jsonResponse(MODELS_RESPONSE);
      if (url.includes('/runs')) return jsonResponse(RUNS_RESPONSE);
      if (url.includes('places-cafes--seoul-gangdong/results')) return jsonResponse(cafeQuestion());
      if (url.includes('places-dining--seoul-gangdong/results')) return jsonResponse(diningQuestion());
      return jsonResponse({ error: 'not found' }, { status: 404 });
    }
    if (url.startsWith('https://dapi.kakao.com')) return jsonResponse(kakaoResponse(KAKAO_DOCS));
    throw new Error('unexpected fetch: ' + url);
  });
  vi.stubGlobal('fetch', fn);
  return fn;
}

describe('API routes', () => {
  beforeEach(() => {
    clearCache();
    resetQuota();
    delete process.env.GENRANK_API_KEY;
    delete process.env.KAKAO_REST_API_KEY;
    delete process.env.NEXT_PUBLIC_KAKAO_MAP_KEY;
  });
  afterEach(() => {
    delete process.env.GENRANK_API_KEY;
    delete process.env.KAKAO_REST_API_KEY;
    delete process.env.NEXT_PUBLIC_KAKAO_MAP_KEY;
    vi.unstubAllGlobals();
  });

  describe('/api/health', () => {
    it('reports booleans only and never leaks key values', async () => {
      let response = await healthGET();
      expect(response.headers.get('Cache-Control')).toBe('no-store');
      expect(await response.json()).toMatchObject({ genrank: false, kakaoLocal: false, kakaoMap: false });

      process.env.GENRANK_API_KEY = GENRANK_KEY;
      process.env.KAKAO_REST_API_KEY = KAKAO_KEY;
      process.env.NEXT_PUBLIC_KAKAO_MAP_KEY = 'public-js-key';
      response = await healthGET();
      const text = await response.text();
      expect(JSON.parse(text)).toMatchObject({ genrank: true, kakaoLocal: true, kakaoMap: true });
      expect(text).not.toContain(GENRANK_KEY);
      expect(text).not.toContain(KAKAO_KEY);
    });
  });

  describe('/api/genrank/*', () => {
    it('returns 503 with a clear message when GENRANK_API_KEY is missing', async () => {
      const response = await regionsGET();
      expect(response.status).toBe(503);
      const body = await response.json();
      expect(body.error.code).toBe('NOT_CONFIGURED');
      expect(body.error.message).toContain('GENRANK_API_KEY');
    });

    it('serves the cached region catalog', async () => {
      process.env.GENRANK_API_KEY = GENRANK_KEY;
      const fetchMock = stubCourseFetch();
      const response = await regionsGET();
      expect(response.status).toBe(200);
      const body = await response.json();
      expect(body.regions).toHaveLength(REGIONS_RESPONSE.regions.length);
      expect(body.attribution).toBe('출처: GenRank.com');
      expect(fetchMock).toHaveBeenCalledTimes(1);
      await regionsGET();
      expect(fetchMock).toHaveBeenCalledTimes(1); // cache hit
    });

    it('rejects paths outside the whitelist and malformed paths', async () => {
      process.env.GENRANK_API_KEY = GENRANK_KEY;
      const notAllowed = await proxyGET(new Request('http://localhost/api/genrank/admin'), ctx(['admin']));
      expect(notAllowed.status).toBe(403);
      expect((await notAllowed.json()).error.code).toBe('PATH_NOT_ALLOWED');

      const invalid = await proxyGET(new Request('http://localhost/api/genrank/bad%20path'), ctx(['bad path']));
      expect(invalid.status).toBe(400);
      expect((await invalid.json()).error.code).toBe('INVALID_PATH');
    });

    it('validates query parameters and forces language=ko on the upstream call', async () => {
      process.env.GENRANK_API_KEY = GENRANK_KEY;
      const fetchMock = stubCourseFetch();
      const response = await proxyGET(new Request('http://localhost/api/genrank/models?scope=regional&evil=1&language=en'), ctx(['models']));
      expect(response.status).toBe(200);
      const upstream = String(fetchMock.mock.calls[0][0]);
      expect(upstream).toContain('language=ko');
      expect(upstream).toContain('scope=regional');
      expect(upstream).not.toContain('evil');

      const badQuery = await proxyGET(new Request('http://localhost/api/genrank/questions/results'), ctx(['questions', 'results']));
      expect(badQuery.status).toBe(400);
      expect((await badQuery.json()).error.code).toBe('INVALID_QUERY');

      const badWeeks = await proxyGET(new Request('http://localhost/api/genrank/questions/places-cafes--seoul-gangdong/history?entity=00000000-0000-4000-8000-000000000001&weeks=99'), ctx(['questions', 'places-cafes--seoul-gangdong', 'history']));
      expect(badWeeks.status).toBe(400);
    });

    it('maps upstream 429 to a JSON error with retryAfter and no secret leakage', async () => {
      process.env.GENRANK_API_KEY = GENRANK_KEY;
      vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ error: 'slow', code: 'RATE_LIMITED' }, { status: 429, headers: { 'Retry-After': '9' } })));
      const response = await proxyGET(new Request('http://localhost/api/genrank/models'), ctx(['models']));
      expect(response.status).toBe(429);
      expect(response.headers.get('Retry-After')).toBe('9');
      const text = await response.text();
      expect(text).not.toContain(GENRANK_KEY);
      expect(JSON.parse(text).error).toMatchObject({ code: 'RATE_LIMITED', retryAfter: 9 });
    });

    it('rejects non-GET methods with 405', async () => {
      const { POST } = await import('@/app/api/genrank/[...path]/route');
      const response = await POST();
      expect(response.status).toBe(405);
    });
  });

  describe('/api/places/search', () => {
    it('validates the query and requires KAKAO_REST_API_KEY', async () => {
      const missing = await placesGET(new Request('http://localhost/api/places/search'));
      expect(missing.status).toBe(400);
      expect(missing.headers.get('Cache-Control')).toBe('no-store');

      const noKey = await placesGET(new Request('http://localhost/api/places/search?query=' + encodeURIComponent('강동구 카페')));
      expect(noKey.status).toBe(503);
      const body = await noKey.json();
      expect(body.error.message).toContain('KAKAO_REST_API_KEY');
      expect(noKey.headers.get('Cache-Control')).toBe('no-store');

      const badRegion = await placesGET(new Request('http://localhost/api/places/search?query=x&region=BAD SLUG'));
      expect(badRegion.status).toBe(400);
    });

    it('returns live Kakao places with no-store and without caching or leaking keys', async () => {
      process.env.KAKAO_REST_API_KEY = KAKAO_KEY;
      const fetchMock = vi.fn(async () => jsonResponse(kakaoResponse()));
      vi.stubGlobal('fetch', fetchMock);
      const response = await placesGET(new Request('http://localhost/api/places/search?query=' + encodeURIComponent('강동구 카페')));
      expect(response.status).toBe(200);
      expect(response.headers.get('Cache-Control')).toBe('no-store');
      const text = await response.text();
      expect(text).not.toContain(KAKAO_KEY);
      expect(JSON.parse(text).places[0]).toMatchObject({ id: 'k-alpha', name: '카페 알파' });
      expect(JSON.parse(text)).not.toHaveProperty('rating');
      await placesGET(new Request('http://localhost/api/places/search?query=' + encodeURIComponent('강동구 카페')));
      expect(fetchMock).toHaveBeenCalledTimes(2); // live every time, never cached
    });
  });

  describe('/api/course', () => {
    it('validates region and seed', async () => {
      const badRegion = await courseGET(new Request('http://localhost/api/course?region=BAD%20SLUG'));
      expect(badRegion.status).toBe(400);
      expect(badRegion.headers.get('Cache-Control')).toBe('no-store');
      const badSeed = await courseGET(new Request('http://localhost/api/course?region=seoul-gangdong&seed=1000'));
      expect(badSeed.status).toBe(400);
      expect((await badSeed.json()).error.code).toBe('INVALID_SEED');
    });

    it('returns 503 with the setup message when GenRank is not configured', async () => {
      const response = await courseGET(new Request('http://localhost/api/course?region=seoul-gangdong'));
      expect(response.status).toBe(503);
      const body = await response.json();
      expect(body.error.code).toBe('NOT_CONFIGURED');
      expect(body.error.message).toContain('GENRANK_API_KEY');
    });

    it('returns 404 for an unknown region', async () => {
      process.env.GENRANK_API_KEY = GENRANK_KEY;
      stubCourseFetch();
      const response = await courseGET(new Request('http://localhost/api/course?region=nowhere'));
      expect(response.status).toBe(404);
      expect((await response.json()).error.code).toBe('UNKNOWN_REGION');
    });

    it('builds a real course response with attribution, hype detection and no-store', async () => {
      process.env.GENRANK_API_KEY = GENRANK_KEY;
      process.env.KAKAO_REST_API_KEY = KAKAO_KEY;
      stubCourseFetch();
      const response = await courseGET(new Request('http://localhost/api/course?region=seoul-gangdong'));
      expect(response.status).toBe(200);
      expect(response.headers.get('Cache-Control')).toBe('no-store');
      const body = await response.json();
      expect(body.attribution).toBe('출처: GenRank.com');
      expect(body.region).toMatchObject({ slug: 'seoul-gangdong', name: '강동구', parentName: '서울특별시', hasLeaves: true });
      expect(body.updatedAt).toBe('2026-12-19T20:09:05.000+00:00');
      expect(body.stops.length).toBeGreaterThanOrEqual(2);
      expect(body.live).toBe(true);
      expect(body.anchor?.name).toBe('강동구청');

      const hype = body.candidates.filter((s: { trust: { verdict: string } | null }) => s.trust?.verdict === 'hype');
      expect(hype.length).toBeGreaterThanOrEqual(1);
      expect(hype[0].badges).toContain('허수 주의');
      const alpha = body.candidates.find((s: { name: string }) => s.name === '카페 알파');
      expect(alpha.trust.verdict).toBe('verified');
      expect(alpha.kakao.id).toBe('k-alpha');
      expect(alpha.badges).toContain('지도 실시간 검증');
      expect(alpha.ai.matrix).toHaveLength(6);
      expect(alpha.ai.citations.length).toBeGreaterThan(1);

      const text = JSON.stringify(body);
      expect(text).not.toContain(GENRANK_KEY);
      expect(text).not.toContain(KAKAO_KEY);
      expect(text).not.toContain('별점');
      expect(text).not.toContain('리뷰 수');
    });

    it('applies chips, hobby Kakao search and warnings through the full pipeline', async () => {
      process.env.GENRANK_API_KEY = GENRANK_KEY;
      process.env.KAKAO_REST_API_KEY = KAKAO_KEY;
      stubCourseFetch();
      const response = await courseGET(new Request('http://localhost/api/course?region=seoul-gangdong&food=japanese&hobby=lp&mood=walk&seed=1'));
      expect(response.status).toBe(200);
      const body = await response.json();
      expect(body.chips).toEqual({ situation: [], food: ['japanese'], hobby: ['lp'], mood: ['walk'] });
      expect(body.appliedRules.some((rule: string) => rule.includes('일식'))).toBe(true);
      expect(body.appliedRules.some((rule: string) => rule.includes('산책하기 좋은'))).toBe(true);
      const names = body.stops.map((s: { name: string }) => s.name);
      expect(names).toEqual(expect.arrayContaining(['레코드 숍 하나']));
    });

    it('continues with AI-only candidates and a warning when Kakao is not configured', async () => {
      process.env.GENRANK_API_KEY = GENRANK_KEY;
      stubCourseFetch();
      const response = await courseGET(new Request('http://localhost/api/course?region=seoul-gangdong'));
      expect(response.status).toBe(200);
      const body = await response.json();
      expect(body.warnings.some((w: { code: string }) => w.code === 'KAKAO_NOT_CONFIGURED')).toBe(true);
      expect(body.stops.length).toBeGreaterThan(0);
      expect(body.stops.every((s: { kakao: unknown }) => s.kakao === null)).toBe(true);
      expect(body.candidates.some((s: { badges: string[] }) => s.badges.includes('지도 미확인'))).toBe(true);
    });
  });
});
