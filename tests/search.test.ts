import { describe, expect, it } from 'vitest';
import {
  SEARCH_ADDRESS_MIN_KEYWORDS,
  SEARCH_ADDRESS_SIZE,
  SEARCH_KEYWORD_SIZE,
  SEARCH_QUERY_MAX_LEN,
  SEARCH_RESULT_MAX,
  addressDocToResult,
  addressSearchUrl,
  buildSearchResults,
  keywordDocToResult,
  keywordSearchUrl,
  needsAddressLookup,
  normalizeSearchQuery,
  parseSearchQuery,
  type KakaoAddressDoc,
  type KakaoKeywordDoc,
} from '@/lib/search/core';

function kw(over: Partial<KakaoKeywordDoc> = {}): KakaoKeywordDoc {
  return {
    id: '1852962598',
    place_name: '망리단길',
    category_name: '여행 > 관광,명소 > 테마거리',
    category_group_name: '관광명소',
    address_name: '서울 마포구 망원동',
    road_address_name: '',
    place_url: 'http://place.map.kakao.com/1852962598',
    x: '126.905914457472',
    y: '37.5536575185624',
    ...over,
  };
}

function regionDoc(name: string, lat: number, lng: number): KakaoAddressDoc {
  return {
    address_name: name,
    address_type: 'REGION',
    x: String(lng),
    y: String(lat),
    address: { address_name: name },
    road_address: null,
  };
}

describe('검색어 정규화 · 검증', () => {
  it('normalizeSearchQuery: 앞뒤·연속 공백을 정리한다', () => {
    expect(normalizeSearchQuery('  망원동  ')).toBe('망원동');
    expect(normalizeSearchQuery('서울   마포구\t망원동')).toBe('서울 마포구 망원동');
    expect(normalizeSearchQuery(null)).toBe('');
    expect(normalizeSearchQuery(undefined)).toBe('');
  });

  it('parseSearchQuery: 빈 검색어·너무 긴 검색어는 400 사유를 돌려준다', () => {
    expect(parseSearchQuery(new URLSearchParams(''))).toEqual({ ok: false, error: '검색어(q)를 입력해 주세요' });
    expect(parseSearchQuery(new URLSearchParams('q=%20%20')).ok).toBe(false);
    const long = parseSearchQuery(new URLSearchParams({ q: '가'.repeat(SEARCH_QUERY_MAX_LEN + 1) }));
    expect(long.ok).toBe(false);
    if (!long.ok) expect(long.error).toContain(`${SEARCH_QUERY_MAX_LEN}자`);
    expect(parseSearchQuery(new URLSearchParams({ q: ' 망원동 ' }))).toEqual({ ok: true, query: '망원동' });
  });
});

describe('카카오 로컬 검색 URL', () => {
  it('keywordSearchUrl: keyword.json · query · size', () => {
    const url = new URL(keywordSearchUrl('망원동'));
    expect(url.origin + url.pathname).toBe('https://dapi.kakao.com/v2/local/search/keyword.json');
    expect(url.searchParams.get('query')).toBe('망원동');
    expect(url.searchParams.get('size')).toBe(String(SEARCH_KEYWORD_SIZE));
    expect(SEARCH_KEYWORD_SIZE).toBe(7);
  });

  it('addressSearchUrl: address.json · query · size', () => {
    const url = new URL(addressSearchUrl('서울 마포구 월드컵로 100'));
    expect(url.origin + url.pathname).toBe('https://dapi.kakao.com/v2/local/search/address.json');
    expect(url.searchParams.get('query')).toBe('서울 마포구 월드컵로 100');
    expect(url.searchParams.get('size')).toBe(String(SEARCH_ADDRESS_SIZE));
  });
});

describe('needsAddressLookup — 필요시에만 address.json 1회', () => {
  const docs = (n: number) => Array.from({ length: n }, (_, i) => kw({ id: String(100 + i) }));

  it('키워드 결과가 적으면(<3) 주소 검색으로 채운다', () => {
    expect(SEARCH_ADDRESS_MIN_KEYWORDS).toBe(3);
    expect(needsAddressLookup(docs(0))).toBe(true);
    expect(needsAddressLookup(docs(2))).toBe(true);
    expect(needsAddressLookup(docs(3))).toBe(false);
  });

  it('지역 이름(same_name.selected_region·region)이면 주소 검색을 부른다', () => {
    expect(needsAddressLookup(docs(7), { selected_region: '서울 마포구 망원동', region: [], keyword: '' })).toBe(true);
    expect(needsAddressLookup(docs(7), { selected_region: '', region: ['강원 홍천군 서면'], keyword: '' })).toBe(true);
    expect(needsAddressLookup(docs(7), { selected_region: '', region: [], keyword: '성수역' })).toBe(false);
    expect(needsAddressLookup(docs(7), null)).toBe(false);
  });
});

describe('문서 → 결과 정규화', () => {
  it('키워드 문서: 마지막 카테고리·도로명 우선 주소·place: id', () => {
    const r = keywordDocToResult(
      kw({
        road_address_name: '서울 마포구 월드컵로25길 79',
        category_name: '여행 > 관광,명소 > 도자기,도예촌',
      }),
    );
    expect(r).toEqual({
      id: 'place:1852962598',
      name: '망리단길',
      category: '도자기,도예촌',
      address: '서울 마포구 월드컵로25길 79',
      lat: 37.5536575185624,
      lng: 126.905914457472,
      type: 'place',
    });
  });

  it('키워드 문서: id·이름·좌표가 없거나 대한민국 밖이면 버린다', () => {
    expect(keywordDocToResult(kw({ id: '' }))).toBeNull();
    expect(keywordDocToResult(kw({ place_name: ' ' }))).toBeNull();
    expect(keywordDocToResult(kw({ x: 'abc' }))).toBeNull();
    expect(keywordDocToResult(kw({ x: '140', y: '37.5' }))).toBeNull();
    expect(keywordDocToResult(kw({ category_name: '', category_group_name: '카페' }))?.category).toBe('카페');
  });

  it('주소 문서: REGION 은 지역(동 중심), 도로명은 건물명을 덧붙여 주소로', () => {
    const region = addressDocToResult(regionDoc('서울 마포구 망원동', 37.5567856576913, 126.901347294861));
    expect(region).toEqual({
      id: 'region:서울 마포구 망원동',
      name: '서울 마포구 망원동',
      category: '지역',
      address: '서울 마포구 망원동',
      lat: 37.5567856576913,
      lng: 126.901347294861,
      type: 'region',
    });
    const road = addressDocToResult({
      address_name: '서울 마포구 월드컵로 100',
      address_type: 'ROAD_ADDR',
      x: '126.908998177329',
      y: '37.5576208098191',
      road_address: { address_name: '서울 마포구 월드컵로 100', building_name: '월드컵빌딩' },
    });
    expect(road?.type).toBe('address');
    expect(road?.name).toBe('서울 마포구 월드컵로 100 (월드컵빌딩)');
    expect(road?.category).toBe('주소');
    expect(addressDocToResult({ address_name: '', x: '126.9', y: '37.5' })).toBeNull();
  });
});

describe('buildSearchResults — 지역 → 키워드 → 주소, 최대 7개', () => {
  it('"망원동": 동 중심 3개가 앞에 서고 키워드 장소로 7개를 채운다', () => {
    const addressDocs = [
      regionDoc('서울 마포구 망원동', 37.5567856576913, 126.901347294861),
      regionDoc('서울 마포구 망원1동', 37.5555962174351, 126.905604188078),
      regionDoc('서울 마포구 망원2동', 37.5603111702013, 126.902325054916),
    ];
    const keywordDocs = [
      kw({ id: '1', place_name: '망리단길' }),
      kw({ id: '2', place_name: '망원 초록길' }),
      kw({ id: '3', place_name: '브라이트룸' }),
      kw({ id: '4', place_name: '망원시장' }),
      kw({ id: '5', place_name: '망원한강공원' }),
      kw({ id: '6', place_name: '망원역 6호선' }),
      kw({ id: '7', place_name: '망원동 즉석우동' }),
    ];
    const results = buildSearchResults(keywordDocs, addressDocs);
    expect(results.length).toBe(SEARCH_RESULT_MAX);
    expect(results.map((r) => r.name)).toEqual([
      '서울 마포구 망원동',
      '서울 마포구 망원1동',
      '서울 마포구 망원2동',
      '망리단길',
      '망원 초록길',
      '브라이트룸',
      '망원시장',
    ]);
    expect(results[0].type).toBe('region');
    expect(results[0].lat).toBeCloseTo(37.5568, 4);
    expect(results[0].lng).toBeCloseTo(126.9013, 4);
    expect(results[3].type).toBe('place');
  });

  it('중복(같은 이름·좌표)과 잘못된 문서는 빼고, 주소 결과는 뒤에 붙인다', () => {
    const addr: KakaoAddressDoc = {
      address_name: '서울 마포구 월드컵로 100',
      address_type: 'ROAD_ADDR',
      x: '126.908998177329',
      y: '37.5576208098191',
    };
    const keywordDocs = [
      kw({ id: '1', place_name: '같은곳', x: '126.908998177329', y: '37.5576208098191' }),
      kw({ id: '1', place_name: '같은곳', x: '126.908998177329', y: '37.5576208098191' }),
      kw({ id: '', place_name: '잘못된 문서' }),
      kw({ id: '2', place_name: '두번째' }),
    ];
    const results = buildSearchResults(keywordDocs, [addr]);
    expect(results.map((r) => r.name)).toEqual(['같은곳', '두번째', '서울 마포구 월드컵로 100']);
    expect(results[0].type).toBe('place');
    expect(results[2].type).toBe('address');
  });

  it('키워드가 비면 주소 결과만 담는다', () => {
    const results = buildSearchResults([], [regionDoc('서울 마포구 망원동', 37.5568, 126.9013)]);
    expect(results.map((r) => `${r.type}:${r.name}`)).toEqual(['region:서울 마포구 망원동']);
  });

  it('빈 입력은 빈 목록', () => {
    expect(buildSearchResults([], [])).toEqual([]);
  });
});
