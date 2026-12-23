import type { AreaData, Kind, KindData, PlaceTuple } from './types';

/** 커튼(안개 경계선) 위치 — 화면 폭 대비 % */
export const SPLIT_DEFAULT = 42;
export const SPLIT_MIN = 4;
export const SPLIT_MAX = 100;
export const RADIUS_M = 800;

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function clampSplit(value: number): number {
  if (!Number.isFinite(value)) return SPLIT_DEFAULT;
  return Math.round(clamp(value, SPLIT_MIN, SPLIT_MAX) * 10) / 10;
}

/** URL `split` 파라미터 → 커튼 위치. 없거나 이상하면 기본값. */
export function parseSplit(raw: string | string[] | undefined): { split: number; explicit: boolean } {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (value === undefined || value === '') return { split: SPLIT_DEFAULT, explicit: false };
  const n = Number(value);
  if (!Number.isFinite(n)) return { split: SPLIT_DEFAULT, explicit: false };
  return { split: clampSplit(n), explicit: true };
}

export type FogState = { reveal: number; alpha: number; blur: number };

/**
 * 커튼 위치에 따른 안개 농도.
 * - 기본(42%)에서는 실제 동네 쪽이 옅은 안개(alpha .30, blur 1.6px)에 덮여 있어 대비가 읽힌다.
 * - 커튼을 왼쪽으로 밀수록(4%에 가까울수록) 안개가 걷히며 핀이 또렷해진다.
 */
export function fogForSplit(split: number): FogState {
  const s = clampSplit(split);
  const reveal = clamp((SPLIT_DEFAULT - s) / (SPLIT_DEFAULT - SPLIT_MIN), 0, 1);
  const alpha = Math.round((0.3 - 0.25 * reveal) * 1000) / 1000;
  const blur = Math.round((1.6 - 1.4 * reveal) * 100) / 100;
  return { reveal, alpha, blur };
}

/** 키보드 한 번에 움직이는 폭(%p) */
export function stepSplit(split: number, key: 'ArrowLeft' | 'ArrowRight' | 'Home' | 'End', coarse = false): number {
  if (key === 'Home') return SPLIT_MIN;
  if (key === 'End') return SPLIT_MAX;
  const step = coarse ? 10 : 4;
  return clampSplit(split + (key === 'ArrowLeft' ? -step : step));
}

export function formatMeters(m: number): string {
  if (!Number.isFinite(m)) return '';
  if (m >= 1000) return `${(m / 1000).toFixed(2)}km`;
  return `${Math.round(m)}m`;
}

export function formatPct(pct: number): string {
  return `${pct.toFixed(1)}%`;
}

/** 첫 화면 한 줄 핵심 숫자 — "성수역 800m 카페 317곳 중 92.7% 안 보임" */
export function headlineLine(area: AreaData, kind: KindData): string {
  return `${area.station} 800m ${kind.label} ${kind.total}곳 중 ${formatPct(kind.pct)} 안 보임`;
}

/** 패널의 설명 문장 — 데이터에서 바로 만든다. */
export function insightFor(area: AreaData, kind: KindData): string {
  if (kind.aiCount === 0) {
    const near = kind.nearestOutside;
    const tail = near
      ? ` 가장 가까운 AI 언급 가게도 ${formatMeters(near.dist)} 밖(${near.name})입니다.`
      : '';
    return `GenRank의 ${area.district} 질문은 “${kind.question}”. ${area.station} 800m 안 ${kind.total}곳 중 AI가 이름을 부른 곳은 0곳입니다.${tail}`;
  }
  return `6개 모델이 이번 주 이름을 부른 ${area.name} ${kind.label} ${kind.mentioned}곳 중 800m 안은 ${kind.aiCount}곳. 나머지 ${kind.invisible}곳은 안개 너머에 있습니다.`;
}

export function viewPath(areaId: string, kind: Kind): string {
  return `/${areaId}/${kind}`;
}

/** 현재 커튼 위치·선택 가게를 공유 URL 쿼리로 */
export function shareQuery(split: number, placeId: string | null | undefined): string {
  const params = new URLSearchParams();
  params.set('split', String(Math.round(clampSplit(split))));
  if (placeId) params.set('place', placeId);
  return `?${params.toString()}`;
}

/** 안개 너머 가게 한 곳의 정보 */
export function fogPlaceInfo(kind: KindData, place: PlaceTuple) {
  const [id, name, lat, lng, cat, dist, nearIdx, nearDist] = place;
  const near = kind.near[nearIdx];
  return {
    id,
    name,
    lat,
    lng,
    cat,
    dist,
    nearest: near ? { name: near.name, dist: nearDist, inRadius: near.inRadius } : null,
  };
}

export const FOG_PIN_COLORS = {
  paper: '#F1EEE7',
  ink: '#161616',
  ember: '#DE3F1A',
} as const;
