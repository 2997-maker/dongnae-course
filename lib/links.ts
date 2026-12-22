/**
 * Public GenRank.com page URLs shown in attribution links.
 *
 * Only URL patterns that exist on genrank.com are built here — never guess paths:
 * - region hub:            https://www.genrank.com/ko-kr/r
 * - leaf × region index:   https://www.genrank.com/ko-kr/c/{leafKey}/r/{regionSlug}
 * - entity page:           https://www.genrank.com/ko-kr/e/{entityId}
 */
export const GENRANK_WEB_BASE = 'https://www.genrank.com';
export const GENRANK_REGIONS_URL = `${GENRANK_WEB_BASE}/ko-kr/r`;

export function genrankLeafRegionUrl(
  leaf: string | null | undefined,
  regionSlug: string | null | undefined,
): string {
  if (!leaf || !regionSlug) return GENRANK_REGIONS_URL;
  return `${GENRANK_WEB_BASE}/ko-kr/c/${encodeURIComponent(leaf)}/r/${encodeURIComponent(regionSlug)}`;
}

export function genrankEntityUrl(entityId: string): string {
  return `${GENRANK_WEB_BASE}/ko-kr/e/${encodeURIComponent(entityId)}`;
}

/** Kakao Map walking/route link to a located stop: `https://map.kakao.com/link/to/{encodedName},{lat},{lng}`. */
export function kakaoRouteUrl(name: string, lat: number | null | undefined, lng: number | null | undefined): string | null {
  if (lat == null || lng == null || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return `https://map.kakao.com/link/to/${encodeURIComponent(name)},${lat},${lng}`;
}
