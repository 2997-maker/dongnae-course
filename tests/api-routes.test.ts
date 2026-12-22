import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET as healthGET } from '@/app/api/health/route';
import { GET as regionsGET } from '@/app/api/genrank/regions/route';
import { GET as proxyGET } from '@/app/api/genrank/[...path]/route';
import { GET as placesGET } from '@/app/api/places/search/route';
import { GET as courseGET } from '@/app/api/course/route';
import { clearCache } from '@/lib/genrank/cache';
import { resetQuota } from '@/lib/genrank/quota';
import type { TrustResult } from '@/lib/types';
import { MODELS_RESPONSE, REGIONS_RESPONSE, RUNS_RESPONSE, cafeQuestion, diningQuestion, floristQuestion, koreanQuestion, makeQuestionResult, spaQuestion } from './fixtures/genrank';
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
      if (url.includes('places-dining-korean--seoul-gangnam/results')) return jsonResponse(koreanQuestion());
      if (url.includes('places-dining-japanese--seoul-gangnam/results')) return jsonResponse(makeQuestionResult('places-dining-japanese', 'seoul-gangnam', []));
      if (url.includes('places-cafes--seoul-gangnam/results')) return jsonResponse(makeQuestionResult('places-cafes', 'seoul-gangnam', []));
      if (url.includes('services-beauty-spa--seoul-gangnam/results')) return jsonResponse(spaQuestion());
      if (url.includes('services-events-florists--seoul-gangnam/results')) return jsonResponse(floristQuestion());
      if (url.includes('services-beauty-hair--seoul-gangdong/results')) return jsonResponse(makeQuestionResult('services-beauty-hair', 'seoul-gangdong', [
        { id: 'e-hair', name: '헤어 하나', mentions: { 0: 1, 3: 1 }, citations: { 0: [{ url: 'https://map.example.com/h', domain: 'map.example.com', title: 'map.example.com', type: 'directory' }] } },
      ], '강동 헤어 추천해 줘'));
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

    it('builds a real course response with attribution, tier classification, multi-plans and no-store', async () => {
      process.env.GENRANK_API_KEY = GENRANK_KEY;
      process.env.KAKAO_REST_API_KEY = KAKAO_KEY;
      stubCourseFetch();
      const response = await courseGET(new Request('http://localhost/api/course?region=seoul-gangdong'));
      expect(response.status).toBe(200);
      expect(response.headers.get('Cache-Control')).toBe('no-store');
      const body = await response.json();
      expect(body.attribution).toBe('출처: GenRank.com');
      expect(body.region).toMatchObject({ slug: 'seoul-gangdong', name: '강동구', parentName: '서울특별시', hasLeaves: true });
      expect(body.subarea).toBeNull();
      expect(body.updatedAt).toBe('2026-12-19T20:09:05.000+00:00');
      expect(body.stops.length).toBeGreaterThanOrEqual(2);
      expect(body.live).toBe(true);
      expect(body.anchor?.name).toBe('강동구청');

      // 3-tier classification: transparent labels, never the old "허수 주의" badge.
      const tiers = body.candidates.filter((s: { trust: TrustResult | null }) => s.trust).map((s: { trust: TrustResult }) => s.trust.tier);
      expect(tiers).toContain('common');
      expect(tiers).toContain('hidden');
      expect(tiers.every((tier: string) => ['common', 'hidden', 'limited'].includes(tier))).toBe(true);
      const alpha = body.candidates.find((s: { name: string }) => s.name === '카페 알파');
      expect(alpha.trust.verdict).toBe('verified');
      expect(alpha.trust.tier).toBe('common');
      expect(alpha.trust.tierLabel).toBe('AI 공통 추천');
      expect(alpha.kakao.id).toBe('k-alpha');
      expect(alpha.badges).toContain('지도 실시간 검증');
      expect(alpha.badges).toContain('AI 공통 추천');
      const beta = body.candidates.find((s: { name: string }) => s.name === '카페 베타');
      expect(beta.trust.tier).toBe('hidden');
      expect(beta.badges).toContain('취향·숨은 후보');
      expect(JSON.stringify(body)).not.toContain('허수 주의');
      expect(alpha.ai.matrix).toHaveLength(6);
      expect(alpha.ai.citations.length).toBeGreaterThan(1);

      // Multi-course plans: 2~3 distinct plans, plan 0 equals the top-level stops.
      expect(Array.isArray(body.plans)).toBe(true);
      expect(body.plans.length).toBeGreaterThanOrEqual(2);
      expect(body.plans.length).toBeLessThanOrEqual(3);
      expect(body.plans[0].id).toBe('balanced');
      expect(body.plans[0].stops.map((s: { id: string }) => s.id)).toEqual(body.stops.map((s: { id: string }) => s.id));
      const keys = body.plans.map((plan: { stops: { id: string }[] }) => plan.stops.map((s) => s.id).sort().join('|'));
      expect(new Set(keys).size).toBe(keys.length);
      expect(body.plans.map((plan: { id: string }) => plan.id)).toEqual(expect.arrayContaining(['common', 'discovery']));

      const text = JSON.stringify(body);
      expect(text).not.toContain(GENRANK_KEY);
      expect(text).not.toContain(KAKAO_KEY);
      expect(text).not.toContain('별점');
      expect(text).not.toContain('리뷰 수');
    });

    it('shows 근거 부족 candidates with their tier and reason instead of silently dropping them', async () => {
      process.env.GENRANK_API_KEY = GENRANK_KEY;
      const onlyLimited = makeQuestionResult('places-cafes', 'seoul-gangdong', [
        { id: 'e-lim', name: '카페 제한', mentions: { 0: 1 }, citations: { 0: [] }, cells: { 0: 0 } },
      ]);
      vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/regions')) return jsonResponse(REGIONS_RESPONSE);
        if (url.includes('/runs')) return jsonResponse(RUNS_RESPONSE);
        if (url.includes('places-cafes--seoul-gangdong/results')) return jsonResponse(onlyLimited);
        if (url.includes('places-dining--seoul-gangdong/results')) return jsonResponse(makeQuestionResult('places-dining', 'seoul-gangdong', []));
        return jsonResponse({ error: 'not found' }, { status: 404 });
      }));
      const response = await courseGET(new Request('http://localhost/api/course?region=seoul-gangdong'));
      expect(response.status).toBe(200);
      const body = await response.json();
      const lim = body.candidates.find((s: { name: string }) => s.name === '카페 제한');
      expect(lim.trust.tier).toBe('limited');
      expect(lim.trust.tierLabel).toBe('근거 부족');
      expect(lim.badges).toContain('근거 부족');
      expect(lim.trust.reasons.length).toBeGreaterThan(0);
      // Only option → not silently dropped from the course.
      expect(body.stops.some((s: { name: string }) => s.name === '카페 제한')).toBe(true);
    });

    it('accepts a valid subarea, shifts Kakao queries/anchor to it and ignores unknown subareas', async () => {
      process.env.GENRANK_API_KEY = GENRANK_KEY;
      process.env.KAKAO_REST_API_KEY = KAKAO_KEY;
      const fetchMock = stubCourseFetch();
      const response = await courseGET(new Request('http://localhost/api/course?region=seoul-gangdong&subarea=' + encodeURIComponent('천호') + '&food=japanese'));
      expect(response.status).toBe(200);
      const body = await response.json();
      expect(body.subarea).toBe('천호');
      expect(body.anchor).not.toBeNull();
      const kakaoQueries = fetchMock.mock.calls
        .map(([input]) => String(input))
        .filter((url) => url.startsWith('https://dapi.kakao.com'))
        .map((url) => new URL(url).searchParams.get('query') ?? '');
      // Normalized anchor resolution: parent-scoped office, then the neighborhood subway station.
      expect(kakaoQueries).toContain('서울특별시 강동구청');
      expect(kakaoQueries).toContain('서울특별시 강동구 천호역');
      expect(kakaoQueries).toContain('천호 일식');
      // AI verification is region-scoped (`{parent} {region}`), never the subarea string alone.
      expect(kakaoQueries.some((query) => query.endsWith(' 서울특별시 강동구'))).toBe(true);
      // Transparent local supplement note + honest `이 동네 실시간` badges.
      expect(body.localNote).toContain('강동구 AI 추천은 상권에 집중돼 있어 천호 반경 내 지도 실시간 장소를 함께 묶었어요');
      const local = body.candidates.filter((spot: { localRealtime?: boolean }) => spot.localRealtime);
      expect(local.length).toBeGreaterThan(0);
      expect(local[0].source).toBe('kakao');
      expect(local[0].badges).toContain('이 동네 실시간');
      // Kakao realtime data stays no-store only.
      expect(response.headers.get('Cache-Control')).toBe('no-store');

      const invalid = await courseGET(new Request('http://localhost/api/course?region=seoul-gangdong&subarea=' + encodeURIComponent('없는동')));
      expect(invalid.status).toBe(200);
      expect((await invalid.json()).subarea).toBeNull();
    });

    it('fetches GenRank leaves for selected GenRank-backed hobby chips and caps leaf fetches at 4', async () => {
      process.env.GENRANK_API_KEY = GENRANK_KEY;
      process.env.KAKAO_REST_API_KEY = KAKAO_KEY;
      const fetchMock = stubCourseFetch();
      const response = await courseGET(new Request('http://localhost/api/course?region=seoul-gangnam&food=korean&hobby=spa'));
      expect(response.status).toBe(200);
      const body = await response.json();
      expect(body.aiLeaves.map((leaf: { leaf: string }) => leaf.leaf)).toEqual(expect.arrayContaining(['places-dining-korean', 'services-beauty-spa']));
      const hansik = body.candidates.find((s: { name: string }) => s.name === '한식 하나');
      expect(hansik).toMatchObject({ sector: 'food' });
      expect(hansik.chips).toContain('korean');
      expect(hansik.trust.tier).toBe('common');
      const spa = body.candidates.find((s: { name: string }) => s.name === '스파 하나');
      expect(spa).toMatchObject({ sector: 'hobby' });
      expect(spa.chips).toContain('spa');
      expect(spa.trust.tier).toBe('hidden');
      const spaTwo = body.candidates.find((s: { name: string }) => s.name === '스파 둘');
      expect(spaTwo.trust.tier).toBe('limited');
      expect(body.appliedRules).toEqual(expect.arrayContaining(['한식 선택 반영', '스파·마사지 선택 반영']));

      const many = await courseGET(new Request('http://localhost/api/course?region=seoul-gangnam&food=japanese,cafe&hobby=spa,flower'));
      expect(many.status).toBe(200);
      const manyBody = await many.json();
      expect(manyBody.aiLeaves.length).toBeLessThanOrEqual(4);
      expect(fetchMock).toHaveBeenCalled();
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
      expect(body.candidates.some((s: { badges: string[] }) => s.badges.includes('지도 미검증'))).toBe(true);
    });
    it('supports the purpose preset flow (purpose=care) with GenRank services-* leaves and Kakao outing chips', async () => {
      process.env.GENRANK_API_KEY = GENRANK_KEY;
      process.env.KAKAO_REST_API_KEY = KAKAO_KEY;
      const fetchMock = stubCourseFetch();
      const response = await courseGET(new Request('http://localhost/api/course?region=seoul-gangdong&purpose=care'));
      expect(response.status).toBe(200);
      const body = await response.json();
      expect(body.purpose).toBe('care');
      expect(body.appliedRules).toContain('오늘 뭐 하러 — 꾸미기·볼일');
      expect(body.aiLeaves.map((leaf: { leaf: string }) => leaf.leaf)).toContain('services-beauty-hair');
      const hair = body.candidates.find((s: { name: string }) => s.name === '헤어 하나');
      expect(hair).toBeDefined();
      expect(hair.chips).toContain('hair');
      expect(hair.kakao.id).toBe('k-hair');
      expect(body.stops.some((s: { name: string }) => s.name === '헤어 하나')).toBe(true);
      const kakaoQueries = fetchMock.mock.calls
        .map(([input]) => String(input))
        .filter((url) => url.startsWith('https://dapi.kakao.com'))
        .map((url) => new URL(url).searchParams.get('query') ?? '');
      expect(kakaoQueries).toContain('강동구 헤어');

      // hobby=hair directly (without the purpose preset) works too.
      const direct = await courseGET(new Request('http://localhost/api/course?region=seoul-gangdong&hobby=hair'));
      expect(direct.status).toBe(200);
      const directBody = await direct.json();
      expect(directBody.appliedRules).toContain('헤어 선택 반영');
      expect(directBody.candidates.some((s: { name: string }) => s.name === '헤어 하나')).toBe(true);
    });

    it('rejects a far cross-city homonym match (distance guard) and verifies AI candidates with the region-scoped query', async () => {
      process.env.GENRANK_API_KEY = GENRANK_KEY;
      process.env.KAKAO_REST_API_KEY = KAKAO_KEY;
      const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('genrank.com')) {
          if (url.includes('/regions')) return jsonResponse(REGIONS_RESPONSE);
          if (url.includes('/runs')) return jsonResponse(RUNS_RESPONSE);
          if (url.includes('places-cafes--seoul-gangdong/results')) return jsonResponse(cafeQuestion());
          if (url.includes('places-dining--seoul-gangdong/results')) return jsonResponse(diningQuestion());
          return jsonResponse({ error: 'not found' }, { status: 404 });
        }
        if (url.startsWith('https://dapi.kakao.com')) {
          const query = new URL(url).searchParams.get('query') ?? '';
          // The same-name shop exists only in 전남광주 북구 (271km away from the 강동구 anchor).
          if (query.includes('카페 알파')) {
            return jsonResponse(kakaoResponse([{ id: 'k-far-homonym', name: '카페 알파', category: '음식점 > 카페', lng: 126.892, lat: 35.154, address: '전남광주통합특별시 북구 용봉동 1' }]));
          }
          return jsonResponse(kakaoResponse(KAKAO_DOCS));
        }
        throw new Error('unexpected fetch: ' + url);
      });
      vi.stubGlobal('fetch', fetchMock);
      const response = await courseGET(new Request('http://localhost/api/course?region=seoul-gangdong'));
      expect(response.status).toBe(200);
      const body = await response.json();
      const alpha = body.candidates.find((s: { name: string }) => s.name === '카페 알파');
      expect(alpha).toBeDefined();
      expect(alpha.kakao).toBeNull();
      expect(alpha.lat).toBeNull();
      expect(alpha.trust.mapStatus).toBe('not_found');
      expect(alpha.badges).toContain('지도 미확인');
      expect(body.stops.some((s: { name: string }) => s.name === '카페 알파')).toBe(false);

      const kakaoQueries = fetchMock.mock.calls
        .map(([input]) => String(input))
        .filter((url) => url.startsWith('https://dapi.kakao.com'))
        .map((url) => new URL(url).searchParams.get('query') ?? '');
      // Region-scoped verification query: `{name} {parent} {region}` — not just the shop name.
      expect(kakaoQueries).toContain('카페 알파 서울특별시 강동구');
      // The verification call also carries the anchor coordinates + 5km metro guard radius for Kakao.
      const verifyUrl = fetchMock.mock.calls
        .map(([input]) => new URL(String(input)))
        .filter((url) => url.hostname === 'dapi.kakao.com')
        .find((url) => url.searchParams.get('query') === '카페 알파 서울특별시 강동구');
      expect(verifyUrl).toBeTruthy();
      expect(verifyUrl!.searchParams.get('radius')).toBe('5000');
    });

    it('shows a calm honest notice when GenRank is rate-limited (GENRANK_SKIPPED) instead of failing silently', async () => {
      process.env.GENRANK_API_KEY = GENRANK_KEY;
      process.env.KAKAO_REST_API_KEY = KAKAO_KEY;
      vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/regions')) return jsonResponse(REGIONS_RESPONSE);
        if (url.includes('/runs')) return jsonResponse(RUNS_RESPONSE);
        if (url.includes('genrank.com')) return jsonResponse({ code: 'RATE_LIMITED' }, { status: 429, headers: { 'Retry-After': '20' } });
        if (url.startsWith('https://dapi.kakao.com')) return jsonResponse(kakaoResponse(KAKAO_DOCS));
        throw new Error('unexpected fetch: ' + url);
      }));
      const response = await courseGET(new Request('http://localhost/api/course?region=seoul-gangdong'));
      expect(response.status).toBe(200);
      const body = await response.json();
      const notice = body.warnings.find((w: { code: string }) => w.code === 'GENRANK_SKIPPED');
      expect(notice).toBeDefined();
      expect(notice.message).toContain('AI 지수를 잠시 불러오지 못했어요');
      expect(notice.message).toContain('카카오 지도 실시간 장소')
      expect(notice.message).toContain('20초 후');
      // The course still fills with the local Kakao realtime supplement instead of collapsing to 5 cafeteria-only spots.
      expect(body.stops.length).toBeGreaterThanOrEqual(2);
    });
  });
});
