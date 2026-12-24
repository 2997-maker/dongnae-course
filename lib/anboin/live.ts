import { formatMeters, formatPct } from './model';
import type { Kind, LivePlacesResponse } from './types';

/** 한 번에 불러올 수 있는 최대 뷰포트 폭(가로·세로 중 큰 값, m) */
export const FREE_MAX_SPAN_M = 3000;
export const FREE_DEFAULT_LEVEL = 4;
export const FREE_LEVEL_MIN = 1;
export const FREE_LEVEL_MAX = 10;
export const FREE_GUIDE_MESSAGE = '지도를 조금 더 확대해 안개 너머 가게를 확인하세요';

/* ── 빈 결과 · 느린 응답 · 오류 상태 문구 (지도·검색 공통) ──────────────────── */
/** 이보다 오래 기다리면(ms) 기존 데이터를 유지한 채 얇은 안내 배너를 띄운다 */
export const SLOW_RESPONSE_MS = 1200;
export const SLOW_RESPONSE_TEXT = '주변 가게 정보를 불러오는 중이에요… (잠시만 기다려 주세요)';
export const SLOW_SEARCH_TEXT = '검색 결과를 찾는 중이에요… (잠시만 기다려 주세요)';
export const LIVE_ERROR_TITLE = '가게 정보를 가져오지 못했어요';
export const LIVE_ERROR_BODY = '네트워크 연결이나 서버 응답이 잠시 원활하지 않아요. 잠시 뒤 다시 시도해 주세요.';
export const RETRY_LABEL = '다시 시도';
export const SEARCH_ERROR_TITLE = '가게 정보를 가져오지 못했어요';
export const SEARCH_EMPTY_TITLE = '검색 결과가 없어요';
export const SEARCH_EMPTY_BODY = '역·동네·주소 이름을 조금 더 길게 입력하거나 다른 이름으로 검색해 보세요.';
export const CLEAR_QUERY_LABEL = '검색어 지우기';
export const BACK_TO_SEONGSU_LABEL = '성수로 돌아가기';
export const ZOOM_OUT_LABEL = '지도 축소';

/** 느린 응답 판정 — loading 이고 elapsedMs 가 1.2초를 넘으면 안내 문구, 아니면 null */
export function slowNoticeText(loading: boolean, elapsedMs: number, search = false): string | null {
  if (!loading) return null;
  if (!(elapsedMs >= SLOW_RESPONSE_MS)) return null;
  return search ? SLOW_SEARCH_TEXT : SLOW_RESPONSE_TEXT;
}

/** 빈 결과 판정 — 응답이 ready 이고 화면 안 총곳이 0 */
export function isEmptyLive(resp: Pick<LivePlacesResponse, 'total' | 'tooWide'> | null, status: LiveStatus): boolean {
  return Boolean(resp && status === 'ready' && !resp.tooWide && resp.total === 0);
}

/** 첫 화면 기본 중심 — 서울 성수 일대(성수역 부근). 고정 동네 없이 이 좌표에서 순수 지도로 시작한다. */
export const DEFAULT_CENTER = { lat: 37.5445, lng: 127.056 } as const;
/** 좁은 화면(모바일·일반 데스크톱) 기본 레벨 — 카카오맵 레벨 4는 약 2m/px (390px 폭 ≈ 780m) */
export const AUTO_LEVEL_NARROW = 4;
/** 아주 넓은 화면 기본 레벨 — 레벨 4로 두면 화면 폭이 3km를 넘되므로 한 단계 확대(레벨 3 = 약 1m/px) */
export const AUTO_LEVEL_WIDE = 3;
export const AUTO_LEVEL_WIDE_WIDTH = 1450;

/** 화면(지도 영역) 폭에 맞는 기본 레벨 — 3km 초과 조회 제한에 걸리지 않게 */
export function autoLevelForWidth(width: number): number {
  return width >= AUTO_LEVEL_WIDE_WIDTH ? AUTO_LEVEL_WIDE : AUTO_LEVEL_NARROW;
}

export type SearchValues = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export type FreeQuery = { lat: number; lng: number; level: number; kind: Kind };

/** `/?lat=..&lng=..&z=..&kind=..` — 지도 화면 공유 URL 파라미터 해석 */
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

/** URL 에 z 가 명시됐는지 (명시가 없으면 화면 폭에 맞는 기본 레벨을 쓴다) */
export function hasExplicitLevel(sp: SearchValues | undefined): boolean {
  const zRaw = Number(first(sp?.z));
  return Number.isFinite(zRaw) && zRaw >= FREE_LEVEL_MIN && zRaw <= FREE_LEVEL_MAX;
}

/** 지도 화면 URL 쿼리 — 링크 공유 시 그 동네·그 커튼 위치 그대로 열린다 */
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

/** /api/search 요청 URL (역·동네·주소 검색) */
export function searchApiUrl(query: string): string {
  const params = new URLSearchParams();
  params.set('q', query);
  return `/api/search?${params.toString()}`;
}

export type LiveStatus = 'idle' | 'loading' | 'ready' | 'error';

export type LiveDescription = {
  pctText: string | null;
  bigtext: string;
  insight: string;
  /** 작고 투명하게 병기하는 표본 표기 — "지도 핀 45곳 · 전체 184곳" */
  pinsNote: string | null;
  aiTag: string | null;
  fogTag: string | null;
  eyebrow: string;
};

/** 상단 패널 문구 — 응답으로 바로 만든다. 어디서든 같은 문장: "현재 화면 카페 N곳 중 X% 안 보임" */
export function describeLive(
  resp: LivePlacesResponse | null,
  status: LiveStatus,
  kindLabel: string,
  week: string,
  nModels: number,
): LiveDescription {
  const objectParticle = kindLabel.endsWith('점') ? '을' : '를';
  if (status === 'error') {
    return {
      pctText: null,
      bigtext: LIVE_ERROR_TITLE,
      insight: LIVE_ERROR_BODY,
      pinsNote: null,
      aiTag: null,
      fogTag: null,
      eyebrow: `현재 화면 · ${week}주`,
    };
  }
  if (!resp) {
    return {
      pctText: null,
      bigtext: `${kindLabel}${objectParticle} 불러오는 중…`,
      insight: '현재 화면의 카카오 장소와 GenRank AI 언급을 대조하고 있습니다.',
      pinsNote: null,
      aiTag: null,
      fogTag: null,
      eyebrow: `현재 화면 · ${week}주`,
    };
  }
  if (resp.tooWide) {
    return {
      pctText: null,
      bigtext: '지도를 조금 더 확대해 주세요',
      insight: resp.guide ?? FREE_GUIDE_MESSAGE,
      pinsNote: null,
      aiTag: null,
      fogTag: null,
      eyebrow: `현재 화면 약 ${Math.max(resp.spanM.w, resp.spanM.h).toLocaleString('ko-KR')}m · ${week}주`,
    };
  }
  const eyebrow = resp.region ? `${resp.region.sido} ${resp.region.name} · ${week}주` : `현재 화면 · ${week}주`;
  const aiTag = `AI가 본 곳 ${resp.aiCount}곳`;
  const fogTag = `안개 너머 ${resp.invisible}곳`;
  if (resp.total === 0) {
    return {
      pctText: null,
      bigtext: `이 화면엔 ${kindLabel}가 없어요`,
      insight: `현재 화면 안에 카카오맵에 등록된 ${kindLabel}가 없습니다. 지도를 더 넓게 줄이거나 성수로 돌아가 보세요.`,
      pinsNote: null,
      aiTag: null,
      fogTag: null,
      eyebrow,
    };
  }
  const pinsNote = `지도 핀 ${resp.shown}곳 · 전체 ${resp.total}곳`;
  if (resp.aiCount === 0) {
    const near = resp.nearestAI;
    const tail = near
      ? ` 가장 가까운 AI 언급 가게는 ${formatMeters(near.dist)} 밖(${near.name})입니다.`
      : '';
    return {
      pctText: formatPct(resp.pct),
      bigtext: `현재 화면 ${kindLabel} ${resp.total}곳 중`,
      insight: `이 구역엔 AI가 부른 곳이 0곳입니다.${tail}`,
      pinsNote,
      aiTag,
      fogTag,
      eyebrow,
    };
  }
  return {
    pctText: formatPct(resp.pct),
    bigtext: `현재 화면 ${kindLabel} ${resp.total}곳 중`,
    insight: `${nModels}개 모델이 이번 주 이름을 부른 곳은 이 화면에 ${resp.aiCount}곳. 나머지 ${resp.invisible}곳은 안개 너머에 있습니다.`,
    pinsNote,
    aiTag,
    fogTag,
    eyebrow,
  };
}
