import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { kakaoCategorySearch, kakaoKeywordSearch } from '@/lib/places/kakaoLocal';
import { KakaoError, parseKakaoSearchResponse } from '@/lib/places/kakaoSchemas';
import { matchKakaoPlace, normalizePlaceName, similarity } from '@/lib/places/matching';
import { KAKAO_DOCS, kakaoResponse, jsonResponse } from './fixtures/kakao';

const TEST_KEY = 'test-kakao-rest-key';

describe('Kakao Local wrapper', () => {
  beforeEach(() => {
    process.env.KAKAO_REST_API_KEY = TEST_KEY;
  });
  afterEach(() => {
    delete process.env.KAKAO_REST_API_KEY;
    vi.unstubAllGlobals();
  });

  it('parses documents with numeric coordinates', () => {
    const places = parseKakaoSearchResponse(kakaoResponse());
    expect(places[0]).toMatchObject({ id: 'k-alpha', name: '카페 알파', category: '음식점 > 카페 > 커피전문점', lat: 37.538, lng: 127.1234, distanceMeters: null });
    expect(typeof places[0].lat).toBe('number');
  });

  it('calls keyword search with KakaoAK auth, cache no-store and does not store results', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => jsonResponse(kakaoResponse()));
    vi.stubGlobal('fetch', fetchMock);

    const first = await kakaoKeywordSearch({ query: '강동구 카페', size: 5 });
    const second = await kakaoKeywordSearch({ query: '강동구 카페', size: 5 });

    expect(first).toHaveLength(KAKAO_DOCS.length);
    expect(second).toHaveLength(KAKAO_DOCS.length);
    expect(fetchMock).toHaveBeenCalledTimes(2); // no caching between calls

    const [url, init] = fetchMock.mock.calls[0];
    const parsed = new URL(String(url));
    expect(parsed.origin + parsed.pathname).toBe('https://dapi.kakao.com/v2/local/search/keyword.json');
    expect(parsed.searchParams.get('query')).toBe('강동구 카페');
    expect(parsed.searchParams.get('size')).toBe('5');
    expect((init?.headers as Record<string, string>).Authorization).toBe('KakaoAK ' + TEST_KEY);
    expect(init?.cache).toBe('no-store');
  });

  it('supports category search with coordinates', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => jsonResponse(kakaoResponse()));
    vi.stubGlobal('fetch', fetchMock);
    await kakaoCategorySearch({ code: 'AT4', x: 127.1235, y: 37.53, radius: 2000 });
    const url = String(fetchMock.mock.calls[0][0]);
    expect(url).toContain('/category.json?');
    expect(url).toContain('category_group_code=AT4');
    expect(url).toContain('x=127.1235');
    expect(url).toContain('y=37.53');
  });

  it('retries once on 5xx and then succeeds', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response('fail', { status: 500 }))
      .mockResolvedValueOnce(jsonResponse(kakaoResponse()));
    vi.stubGlobal('fetch', fetchMock);
    const places = await kakaoKeywordSearch({ query: '강동구 카페' });
    expect(places.length).toBeGreaterThan(0);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('throws KakaoError after the single retry fails and when the key is missing', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('fail', { status: 503 })));
    await expect(kakaoKeywordSearch({ query: 'x' })).rejects.toBeInstanceOf(KakaoError);
    delete process.env.KAKAO_REST_API_KEY;
    await expect(kakaoKeywordSearch({ query: 'x' })).rejects.toMatchObject({ code: 'NOT_CONFIGURED' });
  });

  it('rejects malformed documents', () => {
    expect(() => parseKakaoSearchResponse({ meta: { total_count: 1, pageable_count: 1, is_end: true }, documents: [{ id: 'x' }] })).toThrow(KakaoError);
    expect(() => parseKakaoSearchResponse({ documents: [] })).toThrow(KakaoError);
  });
});

describe('Kakao place name matching', () => {
  const docs = parseKakaoSearchResponse(kakaoResponse());

  it('normalizes names for comparison', () => {
    expect(normalizePlaceName('카페 알파 (천호점)')).toBe('카페알파천호점');
    expect(similarity('카페 알파', '카페  알파')).toBe(1);
  });

  it('matches exact and contained names with a compatible category', () => {
    const match = matchKakaoPlace('카페 알파', docs, { expectedCategories: ['카페'] });
    expect(match?.place.id).toBe('k-alpha');
    expect(match?.categoryMatch).toBe(true);
  });

  it('rejects look-alike names (mis-match guard)', () => {
    const others = docs.filter((doc) => doc.id !== 'k-alpha');
    expect(matchKakaoPlace('카페 오텀', others, { expectedCategories: ['카페'] })).toBeNull();
    expect(matchKakaoPlace('카페 몬트', docs.filter((doc) => doc.id !== 'k-mont'), { expectedCategories: ['카페'] })).toBeNull();
    expect(matchKakaoPlace('스시하모니', docs, { expectedCategories: ['일식'] })).toBeNull();
  });

  it('rejects category mismatches', () => {
    expect(matchKakaoPlace('카페 알파', docs, { expectedCategories: ['일식'] })).toBeNull();
  });
});
