import { formatMeters, formatPct } from './model';
import type { Kind, LivePlacesResponse } from './types';

/** 자유 이동 화면이 한 번에 불러올 수 있는 최대 뷰포트 폭(가로·세로 중 큰 값, m) */
export const FREE_MAX_SPAN_M = 3000;
export const FREE_DEFAULT_LEVEL = 4;
export const FREE_LEVEL_MIN = 1;
export const FREE_LEVEL_MAX = 10;
export const FREE_GUIDE_MESSAGE = '지도를 조금 더 확대해 안개 너머 가게를 확인하세요';

export type SearchValues = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export type FreeQuery = { lat: number; lng: number; level: number; kind: Kind };

/** `/?lat=..&lng=..&z=..&kind=..` — 자유 이동 공유 URL 파라미터 해석 */
export function parseFreeQuery(sp: SearchValues | undefined): FreeQuery | null {
  if (!sp) return null;
  const latRaw = first(sp.lat);
  const lngRaw = first(sp.lng);
  if (latRaw === undefined || lngRaw === undefined || latRaw === '' || lngRaw === '') return null;
  const lat = Number(latRaw);
  const lng = Number(lngRaw);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < 33 || lat > 39.5 || lng < 124 || lng > 133) return null;
  const zRaw = Number(first(sp.z));
  const level =
    Number.isFinite(zRaw) && zRaw >= FREE_LEVEL_MIN && zRaw <= FREE_LEVEL_MAX
      ? Math.round(zRaw)
      : FREE_DEFAULT_LEVEL;
  const kindRaw = first(sp.kind);
  return { lat, lng, level, kind: kindRaw === 'dining' ? 'dining' : 'cafe' };
}

/** 자유 이동 화면 URL 쿼리 — 링크 공유 시 그 동네·그 커튼 위치 그대로 열린다 */
export function freeQuery(
  center: { lat: number; lng: number },
  level: number,
  kind: Kind,
  split: number,
  placeId?: string | null,
): string {
  const params = new URLSearchParams();
  params.set('lat', center.lat.toFixed(5));
  params.set('lng', center.lng.toFixed(5));
  params.set('z', String(Math.round(level)));
  params.set('kind', kind);
  params.set('split', String(Math.round(split)));
  if (placeId) params.set('place', placeId);
  return `?${params.toString()}`;
}

/** /api/places 요청 URL (뷰포트 bbox + 중심 좌표 + 줌 레벨) */
export function placesApiUrl(
  kind: Kind,
  view: {
    center: { lat: number; lng: number };
    level: number;
    bounds: { sw: { lat: number; lng: number }; ne: { lat: number; lng: number } };
  },
): string {
  const params = new URLSearchParams();
  params.set('kind', kind);
  params.set('swLat', view.bounds.sw.lat.toFixed(6));
  params.set('swLng', view.bounds.sw.lng.toFixed(6));
  params.set('neLat', view.bounds.ne.lat.toFixed(6));
  params.set('neLng', view.bounds.ne.lng.toFixed(6));
  params.set('cx', view.center.lat.toFixed(6));
  params.set('cy', view.center.lng.toFixed(6));
  params.set('z', String(Math.round(view.level)));
  return `/api/places?${params.toString()}`;
}

export type LiveStatus = 'idle' | 'loading' | 'ready' | 'error';

export type LiveDescription = {
  pctText: string | null;
  bigtext: string;
  insight: string;
  aiTag: string | null;
  fogTag: string | null;
  eyebrow: string;
};

/** 자유 이동 화면 상단 패널 문구 — 응답으로 바로 만든다. */
export function describeLive(
  resp: LivePlacesResponse | null,
  status: LiveStatus,
  kindLabel: string,
  week: string,
  nModels: number,
): LiveDescription {
  if (status === 'error') {
    return {
      pctText: null,
      bigtext: '이 동네를 불러오지 못했어요',
      insight: '잠시 뒤 지도를 조금 움직여 다시 불러오거나, 카페·음식점을 다시 눌러 주세요.',
      aiTag: null,
      fogTag: null,
      eyebrow: `자유 이동 · ${week}주`,
    };
  }
  if (!resp) {
    return {
      pctText: null,
      bigtext: `${kindLabel}를 불러오는 중…`,
      insight: '현재 화면의 카카오 장소와 GenRank AI 언급을 대조하고 있습니다.',
      aiTag: null,
      fogTag: null,
      eyebrow: `자유 이동 · 현재 화면 · ${week}주`,
    };
  }
  if (resp.tooWide) {
    return {
      pctText: null,
      bigtext: '지도를 조금 더 확대해 주세요',
      insight: resp.guide ?? FREE_GUIDE_MESSAGE,
      aiTag: null,
      fogTag: null,
      eyebrow: `자유 이동 · 현재 화면 약 ${Math.max(resp.spanM.w, resp.spanM.h).toLocaleString('ko-KR')}m · ${week}주`,
    };
  }
  const where = resp.region ? `${resp.region.sido} ${resp.region.name}` : '현재 화면';
  const eyebrow = `자유 이동 · ${where} · ${week}주`;
  const aiTag = `AI가 본 곳 ${resp.aiCount}곳`;
  const fogTag = `안개 너머 ${resp.invisible}곳`;
  const pins = `지도 핀 ${resp.shown}곳 · 전체 ${resp.total}곳`;
  if (resp.total === 0) {
    return {
      pctText: null,
      bigtext: `이 화면엔 ${kindLabel}가 없어요`,
      insight: '지도를 조금 움직이거나 확대해 보세요.',
      aiTag: null,
      fogTag: null,
      eyebrow,
    };
  }
  if (resp.aiCount === 0) {
    const near = resp.nearestAI;
    const tail = near
      ? ` 가장 가까운 AI 언급 가게는 ${formatMeters(near.dist)} 밖(${near.name})입니다.`
      : '';
    return {
      pctText: formatPct(resp.pct),
      bigtext: `현재 화면 ${kindLabel} ${resp.total}곳 중`,
      insight: `이 구역엔 AI가 부른 곳이 0곳입니다.${tail} ${pins}.`,
      aiTag,
      fogTag,
      eyebrow,
    };
  }
  return {
    pctText: formatPct(resp.pct),
    bigtext: `현재 화면 ${kindLabel} ${resp.total}곳 중`,
    insight: `${nModels}개 모델이 이번 주 이름을 부른 곳은 이 화면에 ${resp.aiCount}곳. 나머지 ${resp.invisible}곳은 안개 너머에 있습니다. ${pins}.`,
    aiTag,
    fogTag,
    eyebrow,
  };
}
