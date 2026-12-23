import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

const BASE_QUERY = 'kind=cafe&swLat=37.492&swLng=127.0195&neLat=37.504&neLng=127.036&cx=37.4979&cy=127.0276&z=4';

function kakaoDoc(id: string, place_name: string, category_name: string, address_name: string, x: number, y: number) {
  return {
    id,
    place_name,
    category_name,
    address_name,
    road_address_name: address_name,
    x: String(x),
    y: String(y),
    place_url: `http://place.map.kakao.com/${id}`,
    phone: '',
  };
}

function kakaoResponse(docs: unknown[], total = 184, isEnd = true) {
  return {
    ok: true,
    status: 200,
    json: async () => ({ meta: { total_count: total, pageable_count: 45, is_end: isEnd }, documents: docs }),
  };
}

async function loadRoute(): Promise<(req: Request) => Promise<Response>> {
  vi.resetModules();
  const mod = await import('@/app/api/places/route');
  return mod.GET as unknown as (req: Request) => Promise<Response>;
}

function makeRequest(query: string): Request {
  return new Request(`http://localhost:3000/api/places?${query}`);
}

beforeAll(() => {
  process.env.KAKAO_REST_API_KEY = 'test-kakao-rest-key';
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('/api/places — 자유 이동 실시간 조회', () => {
  it('kind·bbox 가 잘못되면 400 을 돌려준다', async () => {
    const GET = await loadRoute();
    const badKind = await GET(makeRequest('kind=bar&swLat=37.49&swLng=127.02&neLat=37.5&neLng=127.03'));
    expect(badKind.status).toBe(400);
    expect((await badKind.json()).ok).toBe(false);
    const badBox = await GET(makeRequest('kind=cafe&swLat=37.50&swLng=127.02&neLat=37.49&neLng=127.03'));
    expect(badBox.status).toBe(400);
    const missing = await GET(makeRequest('kind=cafe&swLat=37.50&swLng=127.02'));
    expect(missing.status).toBe(400);
    const outside = await GET(makeRequest('kind=cafe&swLat=20&swLng=127&neLat=21&neLng=128'));
    expect(outside.status).toBe(400);
  });

  it('너무 넓게 줌아웃하면 카카오를 부르지 않고 확대 안내를 돌려준다', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const GET = await loadRoute();
    const res = await GET(makeRequest('kind=cafe&swLat=37.4&swLng=126.9&neLat=37.6&neLng=127.1'));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.tooWide).toBe(true);
    expect(body.guide).toContain('확대');
    expect(body.total).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('카카오 category 검색(2페이지)을 합쳐 공식 total_count·AI 매칭·92.4% 를 돌려준다', async () => {
    const pages = [
      kakaoResponse(
        [
          kakaoDoc('1466542951', '셀렉티드닉스', '음식점 > 카페 > 커피전문점', '서울 강남구 역삼동 827-13', 127.030838, 37.496222),
          kakaoDoc('999001', '안개 카페 A', '음식점 > 카페 > 테마카페', '서울 강남구 역삼동 100', 127.027, 37.4975),
        ],
        184,
        false,
      ),
      kakaoResponse(
        [
          kakaoDoc('999002', '안개 카페 B', '음식점 > 카페', '서울 강남구 역삼동 101', 127.028, 37.4995),
          kakaoDoc('999003', '안개 카페 C', '음식점 > 카페', '서울 강남구 역삼동 102', 127.029, 37.5005),
        ],
        184,
        true,
      ),
    ];
    const fetchMock = vi.fn(async () => pages.shift());
    vi.stubGlobal('fetch', fetchMock);
    const GET = await loadRoute();
    const res = await GET(makeRequest(BASE_QUERY));
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toContain('s-maxage=3600');
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.tooWide).toBe(false);
    expect(body.total).toBe(184);
    expect(body.places.length).toBe(4);
    expect(body.places[0].id).toBe('1466542951');
    expect(body.places[0].ai?.name).toBe('셀렉티드닉스');
    expect(body.places[0].ai?.models).toBe(4);
    expect(body.places[1].ai).toBeNull();
    expect(body.places[1].nearestAI?.name.length).toBeGreaterThan(0);
    expect(body.places[1].cat).toBe('테마카페');
    expect(body.aiCount).toBe(14); // 강남역 bbox 안 전국 캐시 AI 카페
    expect(body.aiCount).toBe(body.aiPins.length);
    expect(body.aiPins.some((a: { id: string }) => a.id === '1466542951')).toBe(true);
    expect(body.invisible).toBe(184 - 14);
    expect(body.pct).toBe(92.4);
    expect(body.shown).toBe(14 + 3);
    expect(body.region).toEqual({
      slug: 'seoul-gangnam',
      name: '강남구',
      sido: '서울',
      question: '강남 카페 추천해 줘',
      leaf: 'places-cafes',
    });
    expect(body.nearestAI.name.length).toBeGreaterThan(0);
    expect(body.week).toBe('2026-51');
    expect(body.source).toBe('GenRank.com');

    // 카카오 요청 형태 확인
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const first = new URL(String((fetchMock.mock.calls[0] as unknown[])[0]));
    expect(first.origin + first.pathname).toBe('https://dapi.kakao.com/v2/local/search/category.json');
    expect(first.searchParams.get('category_group_code')).toBe('CE7');
    expect(first.searchParams.get('page')).toBe('1');
    expect(first.searchParams.get('size')).toBe('15');
    expect(first.searchParams.get('rect')).toBe('127.0195000,37.4920000,127.0360000,37.5040000');
  });

  it('같은 화면을 다시 부르면 메모리 캐시(cached: true)를 쓰고 카카오를 다시 부르지 않는다', async () => {
    const fetchMock = vi.fn(async () =>
      kakaoResponse([kakaoDoc('999001', '안개 카페 A', '음식점 > 카페', '서울 강남구 역삼동 100', 127.027, 37.4975)], 184, true),
    );
    vi.stubGlobal('fetch', fetchMock);
    const GET = await loadRoute();
    const first = await GET(makeRequest(BASE_QUERY));
    const second = await GET(makeRequest(BASE_QUERY));
    expect((await first.json()).cached).toBe(false);
    const body2 = await second.json();
    expect(body2.cached).toBe(true);
    expect(body2.total).toBe(184);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    // 다른 업종은 별도 조회(FD6)
    const dining = await GET(makeRequest(BASE_QUERY.replace('kind=cafe', 'kind=dining')));
    expect(dining.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const secondUrl = new URL(String((fetchMock.mock.calls[1] as unknown[])[0]));
    expect(secondUrl.searchParams.get('category_group_code')).toBe('FD6');
  });

  it('카카오가 실패하면 502 와 함께 오류만 돌려준다(캐시하지 않음)', async () => {
    const fetchMock = vi.fn(async () => ({ ok: false, status: 500, json: async () => ({}) }));
    vi.stubGlobal('fetch', fetchMock);
    const GET = await loadRoute();
    const res = await GET(makeRequest(BASE_QUERY));
    expect(res.status).toBe(502);
    expect(res.headers.get('cache-control')).toContain('no-store');
    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(body.error).toContain('카카오');
  });
});
