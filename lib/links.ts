/**
 * GenRank.com 공개 페이지 URL — 실재하는 경로 패턴만 만든다.
 * - 지역×카테고리: https://www.genrank.com/ko-kr/c/{leaf}/r/{regionSlug}
 * - 가게 엔티티:   https://www.genrank.com/ko-kr/e/{entityId}
 */
export const GENRANK_WEB_BASE = 'https://www.genrank.com';

export function genrankLeafRegionUrl(leaf: string, regionSlug: string): string {
  return `${GENRANK_WEB_BASE}/ko-kr/c/${encodeURIComponent(leaf)}/r/${encodeURIComponent(regionSlug)}`;
}

export function genrankEntityUrl(entityId: string): string {
  return `${GENRANK_WEB_BASE}/ko-kr/e/${encodeURIComponent(entityId)}`;
}

/** 카카오맵 장소 페이지 (카카오 로컬 응답의 place_url 과 같은 형식) */
export function kakaoPlaceUrl(placeId: string): string {
  return `https://place.map.kakao.com/${encodeURIComponent(placeId)}`;
}
