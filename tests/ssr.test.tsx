import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AppShell from '@/components/AppShell';
import Page from '@/app/page';
import RegionPage, { generateMetadata } from '@/app/r/[region]/page';
import robots from '@/app/robots';
import sitemap from '@/app/sitemap';
import { clearCache } from '@/lib/genrank/cache';
import { resetQuota } from '@/lib/genrank/quota';
import type { CourseResponse, HealthResponse, Spot, TrustResult } from '@/lib/types';
import { MODELS_RESPONSE, REGIONS, REGIONS_RESPONSE, RUNS_RESPONSE, cafeQuestion, diningQuestion } from './fixtures/genrank';
import { KAKAO_DOCS, jsonResponse, kakaoResponse } from './fixtures/kakao';

const TAGLINE = '나간 김에 다 끝내는 15분 도보 동네 코스';
const SOURCE_URL = 'https://www.genrank.com/ko-kr/c/places-cafes/r/seoul-gangdong';

const trust: TrustResult = {
  trustScore: 100, riskScore: 0, verdict: 'verified', tier: 'common', tierLabel: 'AI 공통 추천', reasons: [], positives: [],
  summary: 'AI 5/6곳 추천 · 출처 5개 분산', disclaimer: '허수 판독은 공개 규칙 기반 휴리스틱이며 사실 판정이 아닙니다.',
};

const spot: Spot = {
  id: 'e-alpha', name: '카페 알파', category: '음식점 > 카페', sector: 'food', source: 'ai', chips: ['cafe'], badges: [],
  trust, lat: 37.538, lng: 127.1234,
  kakao: { id: 'k-alpha', name: '카페 알파', category: '음식점 > 카페', categoryGroupCode: 'CE7', phone: '', address: '서울 강동구 테스트로 1', roadAddress: '서울 강동구 테스트대로 1', url: 'https://place.map.kakao.com/k-alpha', lat: 37.538, lng: 127.1234, distanceMeters: null },
  ai: {
    leaf: 'places-cafes', question: '강동 카페 추천해 줘', entityId: 'e-alpha', surfaceCount: 5, panelSize: 6, rank: 1, meanRank: 1,
    distinctDomains: 5, topDomainShare: 0.3, citations: [],
    weeks: { from: '2026-11-29', to: '2026-12-20', cells: [{ modelId: 'anthropic/claude-haiku-5.5', name: 'Claude Haiku 5.5', mentions: 4, trials: 4, meanRank: 1 }] },
    matrix: [{ modelId: 'anthropic/claude-haiku-5.5', name: 'Claude Haiku 5.5', provider: 'Anthropic', mentioned: true, rank: 1, citationCount: 1, excerpt: '카페 알파', citations: [] }],
    updatedAt: '2026-12-19T20:09:05.000+00:00',
  },
};

const course: CourseResponse = {
  region: { slug: 'seoul-gangdong', name: '강동구', parentName: '서울특별시', hasLeaves: true },
  subarea: null, purpose: null, localNote: null,
  chips: { situation: [], food: [], hobby: [], mood: [] }, seed: 0,
  generatedAt: '2026-12-21T11:00:00.000Z', updatedAt: '2026-12-19T20:09:05.000+00:00', weekStart: '2026-12-20',
  attribution: '출처: GenRank.com',
  stops: [spot],
  legs: [{ fromId: 'anchor', toId: 'e-alpha', meters: 300, minutes: 5 }],
  totalWalkingMin: 5, totalMeters: 300, avgTrust: 100, appliedRules: [], warnings: [],
  plans: [
    { id: 'balanced', title: '균형 코스', subtitle: '취향 반영 · 근거 고른 배치', stops: [spot], legs: [{ fromId: 'anchor', toId: 'e-alpha', meters: 300, minutes: 5 }], totalWalkingMin: 5, totalMeters: 300, avgTrust: 100, appliedRules: [], warnings: [] },
    { id: 'common', title: 'AI 공통 중심', subtitle: '여러 AI가 함께 꼽은 곳부터', stops: [spot], legs: [], totalWalkingMin: 0, totalMeters: 0, avgTrust: 100, appliedRules: [], warnings: [] },
  ],
  candidates: [spot], anchor: { name: '강동구청', lat: 37.53, lng: 127.1235 },
  aiLeaves: [{ leaf: 'places-cafes', question: '강동 카페 추천해 줘', updatedAt: '2026-12-19T20:09:05.000+00:00' }],
  quota: { limit: 1000, remaining: 900, monthLimit: 10000, monthRemaining: 9000, nearLimit: false, exhausted: false, updatedAt: null },
  live: true,
};

const healthOn: HealthResponse = {
  genrank: true, kakaoLocal: true, kakaoMap: false,
  quota: { limit: null, remaining: null, monthLimit: null, monthRemaining: null, nearLimit: false, exhausted: false, updatedAt: null },
};
const healthOff: HealthResponse = { ...healthOn, genrank: false, kakaoLocal: false };

function stubGenrankFetch() {
  const fn = vi.fn(async (input: RequestInfo | URL) => {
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

describe('SSR first HTML (AppShell with initial props)', () => {
  it('renders the course, place names, linked GenRank source, measurement week and tagline without a skeleton', () => {
    const html = renderToStaticMarkup(
      <AppShell initialRegion="seoul-gangdong" initialRegions={REGIONS} initialCourse={course} initialHealth={healthOn} />,
    );
    expect(html).toContain('카페 알파');
    expect(html).toContain('출처: GenRank.com');
    expect(html).toContain(`href="${SOURCE_URL}"`);
    expect(html).toContain('2026-51 주 측정');
    expect(html).toContain(TAGLINE);
    expect(html).not.toContain('sk-circle');
    expect(html).not.toContain('aria-busy');
    expect(html).not.toContain('서버 환경변수 GENRANK_API_KEY');
  });

  it('renders the setup notice safely when the server env vars are missing', () => {
    const html = renderToStaticMarkup(
      <AppShell initialRegion="seoul-gangdong" initialRegions={[]} initialCourse={null} initialHealth={healthOff} />,
    );
    expect(html).toContain('서버 환경변수 GENRANK_API_KEY / KAKAO_REST_API_KEY가 설정되지 않았습니다');
    expect(html).not.toContain('sk-circle');
    expect(html).toContain('출처: GenRank.com');
  });

  it('renders sub-area chips from region aliases and the sub-area note in the first HTML', () => {
    const seongdong = REGIONS.map((region) => region.slug === 'seoul-gangdong'
      ? { ...region, slug: 'seoul-seongdong', name_ko: '성동구', aliases: ['성수', '성동구', '성수동', '왕십리', '옥수', '금호'] }
      : region);
    const html = renderToStaticMarkup(
      <AppShell
        initialRegion="seoul-seongdong"
        initialRegions={seongdong}
        initialCourse={{ ...course, region: { ...course.region, slug: 'seoul-seongdong', name: '성동구' }, subarea: '성수' }}
        initialHealth={healthOn}
      />,
    );
    expect(html).toContain('subchips');
    expect(html).toContain('성수');
    expect(html).toContain('왕십리');
    expect(html).toContain('AI 지수는 성동구 기준 · 동선은 성수 중심');
    expect(html).toContain('직접 담기');
    expect(html).toContain('근거 부족');
  });
});

describe('server page data loading', () => {
  beforeEach(() => {
    clearCache();
    resetQuota();
    delete process.env.GENRANK_API_KEY;
    delete process.env.KAKAO_REST_API_KEY;
  });
  afterEach(() => {
    clearCache();
    resetQuota();
    delete process.env.GENRANK_API_KEY;
    delete process.env.KAKAO_REST_API_KEY;
    vi.unstubAllGlobals();
  });

  it('Page renders real course data in the first HTML with GENRANK + KAKAO keys', async () => {
    process.env.GENRANK_API_KEY = 'test-genrank-key';
    process.env.KAKAO_REST_API_KEY = 'test-kakao-key';
    stubGenrankFetch();
    const element = await Page({ searchParams: Promise.resolve({ region: 'seoul-gangdong' }) });
    const html = renderToStaticMarkup(element);
    expect(html).toMatch(/카페 알파|카페 델타|스시 하나|소바 셋/);
    expect(html).toContain('강동구청');
    expect(html).toContain(`href="${SOURCE_URL}"`);
    expect(html).toContain('2026-51 주 측정');
    expect(html).not.toContain('sk-circle');
    expect(html).not.toContain('서버 환경변수 GENRANK_API_KEY');
  });

  it('Page falls back to the default region when the query region is unknown', async () => {
    process.env.GENRANK_API_KEY = 'test-genrank-key';
    process.env.KAKAO_REST_API_KEY = 'test-kakao-key';
    stubGenrankFetch();
    const element = await Page({ searchParams: Promise.resolve({ region: 'nowhere' }) });
    const html = renderToStaticMarkup(element);
    expect(html).toMatch(/카페 알파|카페 델타|스시 하나|소바 셋/);
    expect(html).toContain(`href="${SOURCE_URL}"`);
  });

  it('Page renders the setup notice (no throw) when env vars are missing', async () => {
    const element = await Page({ searchParams: Promise.resolve({}) });
    const html = renderToStaticMarkup(element);
    expect(html).toContain('서버 환경변수 GENRANK_API_KEY / KAKAO_REST_API_KEY가 설정되지 않았습니다');
    expect(html).not.toContain('sk-circle');
  });

  it('RegionPage renders SSR course data for /r/seoul-gangdong and notFound() for unknown slugs', async () => {
    // Unknown slug is rejected even without env vars (snapshot catalog).
    await expect(RegionPage({ params: Promise.resolve({ region: 'nowhere' }) })).rejects.toThrow();
    await expect(RegionPage({ params: Promise.resolve({ region: 'Bad Slug' }) })).rejects.toThrow();

    process.env.GENRANK_API_KEY = 'test-genrank-key';
    process.env.KAKAO_REST_API_KEY = 'test-kakao-key';
    stubGenrankFetch();
    const element = await RegionPage({ params: Promise.resolve({ region: 'seoul-gangdong' }) });
    const html = renderToStaticMarkup(element);
    expect(html).toMatch(/카페 알파|카페 델타|스시 하나|소바 셋/);
    expect(html).toContain(`href="${SOURCE_URL}"`);
    expect(html).toContain('2026-51 주 측정');
  });

  it('generateMetadata returns region-specific title, description, Open Graph and Twitter tags', async () => {
    const meta = await generateMetadata({ params: Promise.resolve({ region: 'seoul-gangdong' }) });
    expect(meta.title).toBe('강동 나간김에 · 15분 도보 동네 코스');
    expect(String(meta.description)).toContain('서울특별시 강동구');
    expect(String(meta.description)).toContain('나간 김에 다 끝내는 15분 도보 동네 코스');
    expect(String(meta.description)).toContain('GenRank.com');
    expect(meta.alternates?.canonical).toBe('/r/seoul-gangdong');
    const openGraph = meta.openGraph as { title?: string; description?: string; images?: { url: string }[] };
    expect(openGraph.title).toBe('강동 나간김에 · 15분 도보 동네 코스');
    expect(openGraph.images?.[0]?.url).toBe('/api/og?region=seoul-gangdong');
    const twitter = meta.twitter as { card?: string; images?: string[] };
    expect(twitter.card).toBe('summary_large_image');
    expect(twitter.images?.[0]).toBe('/api/og?region=seoul-gangdong');
  });

  it('generateMetadata marks unknown regions as noindex', async () => {
    const meta = await generateMetadata({ params: Promise.resolve({ region: 'nowhere' }) });
    expect(String(meta.title)).toContain('지역을 찾을 수 없어요');
    expect(meta.robots).toMatchObject({ index: false, follow: false });
  });

  it('uses the live /regions catalog for metadata when the API key is configured', async () => {
    process.env.GENRANK_API_KEY = 'test-genrank-key';
    stubGenrankFetch();
    const meta = await generateMetadata({ params: Promise.resolve({ region: 'seoul-gangnam' }) });
    expect(meta.title).toBe('강남 나간김에 · 15분 도보 동네 코스');
    expect(String(meta.description)).toContain('서울특별시 강남구');
  });

  it('sitemap lists the home page plus all 84 region URLs, even without GENRANK_API_KEY', async () => {
    const entries = await sitemap();
    expect(entries).toHaveLength(85);
    expect(entries[0].url).toBe('http://localhost:3000/');
    const urls = entries.map((entry) => entry.url);
    expect(urls).toContain('http://localhost:3000/r/seoul-gangdong');
    expect(urls).toContain('http://localhost:3000/r/seoul-gangnam');
    expect(urls).toContain('http://localhost:3000/r/gg-bucheon');
  });

  it('sitemap prefers the live /regions catalog when configured', async () => {
    process.env.GENRANK_API_KEY = 'test-genrank-key';
    stubGenrankFetch();
    const entries = await sitemap();
    expect(entries).toHaveLength(REGIONS.length + 1);
    expect(entries.map((entry) => entry.url)).toContain('http://localhost:3000/r/seoul-gangnam');
  });

  it('robots.txt allows crawling and points to the sitemap', () => {
    const result = robots();
    expect(JSON.stringify(result.rules)).toContain('"/"');
    expect(String(result.sitemap)).toMatch(/\/sitemap\.xml$/);
  });
});
