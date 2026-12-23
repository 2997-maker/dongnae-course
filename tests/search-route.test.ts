import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

function kwDoc(id: string, place_name: string, category_name: string, x: number, y: number, road = '') {
  return {
    id,
    place_name,
    category_name,
    category_group_name: '기타',
    address_name: '서울 마포구 망원동',
    road_address_name: road,
    place_url: `http://place.map.kakao.com/${id}`,
    x: String(x),
    y: String(y),
  };
}

function keywordResponse(docs: unknown[], sameName: Record<string, unknown> | null = null) {
  return {
    ok: true,
    status: 200,
    json: async () => ({
      meta: { total_count: docs.length, pageable_count: docs.length, is_end: true, same_name: sameName },
      documents: docs,
    }),
  };
}

function addressResponse(docs: unknown[]) {
  return {
    ok: true,
    status: 200,
    json: async () => ({ meta: { total_count: docs.length, pageable_count: docs.length, is_end: true }, documents: docs }),
  };
}

function regionAddress(name: string, x: number, y: number) {
  return { address_name: name, address_type: 'REGION', x: String(x), y: String(y), address: { address_name: name }, road_address: null };
}

async function loadRoute(): Promise<(req: Request) => Promise<Response>> {
  vi.resetModules();
  const mod = await import('@/app/api/search/route');
  return mod.GET as unknown as (req: Request) => Promise<Response>;
}

function makeRequest(query: string): Request {
  return new Request(`http://localhost:3000/api/search?${query}`);
}

const MAPO_KEYWORDS = [
  kwDoc('1', '망리단길', '여행 > 관광,명소 > 테마거리', 126.905914, 37.553658),
  kwDoc('2', '망원 초록길', '여행 > 관광,명소 > 도보여행', 126.902609, 37.551405),
  kwDoc('3', '브라이트룸', '여행 > 관광,명소 > 도자기,도예촌', 126.903338, 37.55749),
  kwDoc('4', '망원시장', '가정,생활 > 시장', 126.906266, 37.555886),
  kwDoc('5', '망원한강공원', '여행 > 공원 > 도시근린공원', 126.900028, 37.551725),
  kwDoc('6', '망원역 6호선', '교통,수송 > 지하철,전철 > 수도권6호선', 126.910094, 37.556083),
  kwDoc('7', '망원동 즉석우동 전문돈까스 본점', '음식점 > 일식 > 돈까스,우동', 126.911133, 37.554245),
];

const MAPO_ADDRESSES = [
  regionAddress('서울 마포구 망원동', 126.901347, 37.556786),
  regionAddress('서울 마포구 망원1동', 126.905604, 37.555596),
  regionAddress('서울 마포구 망원2동', 126.902325, 37.560311),
];

beforeAll(() => {
  process.env.KAKAO_REST_API_KEY = 'test-kakao-rest-key';
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('/api/search — 역·동네·주소 검색', () => {
  it('q 가 없거나 비었거나 60자를 넘으면 400 을 돌려준다 (카카오를 부르지 않음)', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const GET = await loadRoute();
    const missing = await GET(makeRequest(''));
    expect(missing.status).toBe(400);
    expect((await missing.json()).ok).toBe(false);
    const blank = await GET(makeRequest('q=%20%20'));
    expect(blank.status).toBe(400);
    const long = await GET(makeRequest(`q=${encodeURIComponent('가'.repeat(61))}`));
    expect(long.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('"망원동": keyword.json → same_name 이 지역을 알려 주면 address.json 1회 → 동 중심이 앞에 선 7개 결과', async () => {
    const fetchMock = vi.fn(async (input: unknown) => {
      const url = String(input);
      if (url.includes('/keyword.json')) {
        return keywordResponse(MAPO_KEYWORDS, { keyword: '', region: [], selected_region: '서울 마포구 망원동' });
      }
      if (url.includes('/address.json')) return addressResponse(MAPO_ADDRESSES);
      throw new Error(`unexpected url ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);
    const GET = await loadRoute();
    const res = await GET(makeRequest(`q=${encodeURIComponent('망원동')}`));
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toContain('s-maxage=3600');

    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.query).toBe('망원동');
    expect(body.results.length).toBe(7);
    expect(body.results[0]).toMatchObject({
      name: '서울 마포구 망원동',
      category: '지역',
      type: 'region',
    });
    expect(body.results[0].lat).toBeCloseTo(37.556786, 5);
    expect(body.results[0].lng).toBeCloseTo(126.901347, 5);
    expect(body.results[3].name).toBe('망리단길');
    expect(body.results[3].category).toBe('테마거리');
    expect(body.results.every((r: { lat: number; lng: number }) => Number.isFinite(r.lat) && Number.isFinite(r.lng))).toBe(true);

    // 호출 형태: 키워드 1회 + 주소 1회, 키는 헤더로만
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const kv = new URL(String((fetchMock.mock.calls[0] as unknown[])[0]));
    expect(kv.origin + kv.pathname).toBe('https://dapi.kakao.com/v2/local/search/keyword.json');
    expect(kv.searchParams.get('query')).toBe('망원동');
    expect(kv.searchParams.get('size')).toBe('7');
    const av = new URL(String((fetchMock.mock.calls[1] as unknown[])[0]));
    expect(av.origin + av.pathname).toBe('https://dapi.kakao.com/v2/local/search/address.json');
    expect(av.searchParams.get('query')).toBe('망원동');
    const init = (fetchMock.mock.calls[0] as unknown[])[1] as RequestInit;
    expect((init.headers as Record<string, string>).Authorization).toBe('KakaoAK test-kakao-rest-key');
    expect(JSON.stringify(body)).not.toContain('test-kakao-rest-key');
  });

  it('"성수역" 처럼 장소 이름이면 keyword.json 한 번만 부르고 7곳을 돌려준다', async () => {
    const docs = [
      kwDoc('21160626', '성수역 2호선', '교통,수송 > 지하철,전철 > 수도권2호선', 127.056067, 37.544589, '서울 성동구 아차산로 100'),
      ...MAPO_KEYWORDS.slice(0, 6).map((d) => ({ ...d })),
    ];
    const fetchMock = vi.fn(async (input: unknown) => {
      const url = String(input);
      if (url.includes('/keyword.json')) return keywordResponse(docs, { keyword: '성수역', region: [], selected_region: '' });
      throw new Error('address should not be called');
    });
    vi.stubGlobal('fetch', fetchMock);
    const GET = await loadRoute();
    const res = await GET(makeRequest(`q=${encodeURIComponent('성수역')}`));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.results.length).toBe(7);
    expect(body.results[0]).toMatchObject({
      name: '성수역 2호선',
      category: '수도권2호선',
      address: '서울 성동구 아차산로 100',
      type: 'place',
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('키워드 결과가 비면 address.json 1회로 주소 결과를 돌려준다', async () => {
    const fetchMock = vi.fn(async (input: unknown) => {
      const url = String(input);
      if (url.includes('/keyword.json')) return keywordResponse([], null);
      return addressResponse([
        {
          address_name: '서울 마포구 월드컵로 100',
          address_type: 'ROAD_ADDR',
          x: '126.908998',
          y: '37.557621',
          road_address: { address_name: '서울 마포구 월드컵로 100', building_name: '' },
        },
      ]);
    });
    vi.stubGlobal('fetch', fetchMock);
    const GET = await loadRoute();
    const res = await GET(makeRequest(`q=${encodeURIComponent('서울 마포구 월드컵로 100')}`));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.results).toHaveLength(1);
    expect(body.results[0]).toMatchObject({ name: '서울 마포구 월드컵로 100', category: '주소', type: 'address' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('주소 검색이 실패해도 키워드 결과로 200 을 답한다', async () => {
    const fetchMock = vi.fn(async (input: unknown) => {
      const url = String(input);
      if (url.includes('/keyword.json')) {
        return keywordResponse(MAPO_KEYWORDS, { keyword: '', region: [], selected_region: '서울 마포구 망원동' });
      }
      return { ok: false, status: 500, json: async () => ({}) };
    });
    vi.stubGlobal('fetch', fetchMock);
    const GET = await loadRoute();
    const res = await GET(makeRequest(`q=${encodeURIComponent('망원동')}`));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.results.length).toBe(7);
    expect(body.results[0].name).toBe('망리단길');
    expect(body.results[0].type).toBe('place');
  });

  it('키워드 검색이 실패하면 502 와 오류만 돌려준다(캐시하지 않음)', async () => {
    const fetchMock = vi.fn(async () => ({ ok: false, status: 500, json: async () => ({}) }));
    vi.stubGlobal('fetch', fetchMock);
    const GET = await loadRoute();
    const res = await GET(makeRequest(`q=${encodeURIComponent('망원동')}`));
    expect(res.status).toBe(502);
    expect(res.headers.get('cache-control')).toContain('no-store');
    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(body.error).toContain('카카오');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('같은 검색어를 다시 부르면 메모리 캐시(cached: true)를 쓰고 카카오를 다시 부르지 않는다', async () => {
    const fetchMock = vi.fn(async (input: unknown) => {
      const url = String(input);
      if (url.includes('/keyword.json')) return keywordResponse(MAPO_KEYWORDS, { keyword: '', region: [], selected_region: '서울 마포구 망원동' });
      return addressResponse(MAPO_ADDRESSES);
    });
    vi.stubGlobal('fetch', fetchMock);
    const GET = await loadRoute();
    const first = await GET(makeRequest(`q=${encodeURIComponent('망원동')}`));
    const second = await GET(makeRequest(`q=${encodeURIComponent(' 망원동 ')}`));
    expect((await first.json()).cached).toBe(false);
    const body2 = await second.json();
    expect(body2.cached).toBe(true);
    expect(body2.results[0].name).toBe('서울 마포구 망원동');
    expect(fetchMock).toHaveBeenCalledTimes(2); // 첫 요청의 keyword + address 만
  });

  it('카카오 로컬 키가 없으면 503 을 돌려준다', async () => {
    const saved = process.env.KAKAO_REST_API_KEY;
    delete process.env.KAKAO_REST_API_KEY;
    try {
      const GET = await loadRoute();
      const res = await GET(makeRequest(`q=${encodeURIComponent('망원동')}`));
      expect(res.status).toBe(503);
      const body = await res.json();
      expect(body.ok).toBe(false);
      expect(body.error).not.toContain('test-kakao-rest-key');
    } finally {
      process.env.KAKAO_REST_API_KEY = saved;
    }
  });
});
