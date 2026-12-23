import type { SearchResult } from '@/lib/anboin/types';

/**
 * 역·동네·주소 검색의 순수 로직 — 카카오 로컬 keyword.json(키워드) + 필요시 address.json(주소) 1회 조회.
 * 응답은 상위 5~7개 결과로 추린다. 키 값은 이 모듈에 들어오지 않는다(서버 라우트에서만 헤더로 사용).
 */

export const SEARCH_RESULT_MAX = 7;
export const SEARCH_KEYWORD_SIZE = 7;
export const SEARCH_ADDRESS_SIZE = 5;
export const SEARCH_QUERY_MAX_LEN = 60;
/** 키워드 결과가 이보다 적으면 주소 검색 결과로 채운다 */
export const SEARCH_ADDRESS_MIN_KEYWORDS = 3;
/** 주소 검색에서 지역(동·시군구) 결과는 최대 이만큼 앞에 둔다 */
export const SEARCH_REGION_MAX = 3;

export type KakaoKeywordDoc = {
  id?: string;
  place_name?: string;
  category_name?: string;
  category_group_name?: string;
  address_name?: string;
  road_address_name?: string;
  place_url?: string;
  x?: string;
  y?: string;
};

export type KakaoAddressDoc = {
  address_name?: string;
  address_type?: string;
  x?: string;
  y?: string;
  address?: { address_name?: string; region_3depth_name?: string } | null;
  road_address?: { address_name?: string; building_name?: string } | null;
};

export type KakaoSameName = {
  keyword?: string;
  region?: string[];
  selected_region?: string;
};

/** 검색어 정규화 — 앞뒤 공백 제거, 연속 공백은 하나로 */
export function normalizeSearchQuery(raw: string | null | undefined): string {
  return (raw ?? '').replace(/\s+/g, ' ').trim();
}

/** `/api/search?q=...` 파라미터 검증 */
export function parseSearchQuery(sp: URLSearchParams): { ok: true; query: string } | { ok: false; error: string } {
  const query = normalizeSearchQuery(sp.get('q'));
  if (!query) return { ok: false, error: '검색어(q)를 입력해 주세요' };
  if (query.length > SEARCH_QUERY_MAX_LEN) {
    return { ok: false, error: `검색어는 ${SEARCH_QUERY_MAX_LEN}자 이하로 입력해 주세요` };
  }
  return { ok: true, query };
}

/** 카카오 로컬 키워드 검색 URL — 장소·역·동네 이름 */
export function keywordSearchUrl(query: string, size = SEARCH_KEYWORD_SIZE): string {
  const url = new URL('https://dapi.kakao.com/v2/local/search/keyword.json');
  url.searchParams.set('query', query);
  url.searchParams.set('size', String(size));
  return url.toString();
}

/** 카카오 로컬 주소 검색 URL — 동(지역) 중심 좌표·도로명 주소 보충 */
export function addressSearchUrl(query: string, size = SEARCH_ADDRESS_SIZE): string {
  const url = new URL('https://dapi.kakao.com/v2/local/search/address.json');
  url.searchParams.set('query', query);
  url.searchParams.set('size', String(size));
  return url.toString();
}

/**
 * address.json 을 한 번 더 부를지 결정한다.
 * - 키워드 결과가 비었거나 적으면(<3) 주소 후보로 채운다.
 * - "망원동·연남동·서면"처럼 지역 이름이면 키워드 응답의 same_name 이 지역을 알려 준다
 *   → 주소 검색의 REGION 문서(동 중심 좌표)를 앞에 세워 지도를 바로 그 동네로 옮길 수 있다.
 */
export function needsAddressLookup(keywordDocs: KakaoKeywordDoc[], sameName?: KakaoSameName | null): boolean {
  if (keywordDocs.length < SEARCH_ADDRESS_MIN_KEYWORDS) return true;
  if (!sameName) return false;
  if ((sameName.selected_region ?? '').trim() !== '') return true;
  if (Array.isArray(sameName.region) && sameName.region.length > 0) return true;
  return false;
}

function toNum(value: string | undefined): number | null {
  if (value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function validKorea(lat: number, lng: number): boolean {
  return lat >= 32.5 && lat <= 39.5 && lng >= 124 && lng <= 133.5;
}

function lastCategory(categoryName: string | undefined, groupName: string | undefined): string {
  const parts = (categoryName ?? '')
    .split('>')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length) return parts[parts.length - 1];
  return (groupName ?? '').trim() || '장소';
}

/** 카카오 키워드 문서 → 검색 결과 */
export function keywordDocToResult(doc: KakaoKeywordDoc): SearchResult | null {
  const id = (doc.id ?? '').trim();
  const name = (doc.place_name ?? '').trim();
  const lat = toNum(doc.y);
  const lng = toNum(doc.x);
  if (!id || !name || lat === null || lng === null || !validKorea(lat, lng)) return null;
  return {
    id: `place:${id}`,
    name,
    category: lastCategory(doc.category_name, doc.category_group_name),
    address: (doc.road_address_name || doc.address_name || '').trim(),
    lat,
    lng,
    type: 'place',
  };
}

/** 카카오 주소 문서 → 검색 결과 (REGION 은 '지역', 그 외는 '주소') */
export function addressDocToResult(doc: KakaoAddressDoc): SearchResult | null {
  const lat = toNum(doc.y);
  const lng = toNum(doc.x);
  if (lat === null || lng === null || !validKorea(lat, lng)) return null;
  const isRegion = doc.address_type === 'REGION';
  const addressName = (
    doc.address_name ??
    doc.address?.address_name ??
    doc.road_address?.address_name ??
    ''
  ).trim();
  if (!addressName) return null;
  if (isRegion) {
    return {
      id: `region:${addressName}`,
      name: addressName,
      category: '지역',
      address: addressName,
      lat,
      lng,
      type: 'region',
    };
  }
  const building = (doc.road_address?.building_name ?? '').trim();
  const name = building ? `${addressName} (${building})` : addressName;
  return {
    id: `addr:${lat.toFixed(5)},${lng.toFixed(5)}`,
    name,
    category: '주소',
    address: addressName,
    lat,
    lng,
    type: 'address',
  };
}

/**
 * 키워드 + 주소 문서를 하나의 결과 목록으로 정리한다.
 * 순서: 지역(REGION, 최대 3) → 키워드 장소(카카오 관련도 순) → 주소. 중복은 빼고 최대 7개.
 */
export function buildSearchResults(
  keywordDocs: KakaoKeywordDoc[],
  addressDocs: KakaoAddressDoc[] = [],
  max = SEARCH_RESULT_MAX,
): SearchResult[] {
  const results: SearchResult[] = [];
  const seen = new Set<string>();
  const push = (r: SearchResult | null) => {
    if (!r || results.length >= max) return;
    const key = `${r.type}:${r.id}`;
    const geoName = `${r.name.replace(/\s+/g, '')}|${r.lat.toFixed(4)}|${r.lng.toFixed(4)}`;
    if (seen.has(key) || seen.has(geoName)) return;
    seen.add(key);
    seen.add(geoName);
    results.push(r);
  };

  const addressResults = addressDocs
    .map(addressDocToResult)
    .filter((r): r is SearchResult => r !== null);
  const regions = addressResults.filter((r) => r.type === 'region').slice(0, SEARCH_REGION_MAX);
  const addresses = addressResults.filter((r) => r.type !== 'region');

  for (const r of regions) push(r);
  for (const doc of keywordDocs) push(keywordDocToResult(doc));
  for (const r of addresses) push(r);
  return results.slice(0, max);
}
