import type { AreaId, Kind } from './types';

/** 첫 화면 실측 스냅샷의 공용 타입·문구 — 서버 스냅샷 빌더(snapshot.ts)와 클라이언트가 함께 쓴다. */

export type SnapshotStore = {
  id: string;
  name: string;
  cat: string;
  type: 'ai' | 'fog';
  models: number;
  rank: number | null;
  entityId: string | null;
  lat: number;
  lng: number;
  /** 역까지 거리(m) */
  dist: number;
  nearest: { name: string; dist: number } | null;
};

export type SnapshotKind = {
  kind: Kind;
  label: string;
  total: number;
  aiCount: number;
  invisible: number;
  pct: number;
  fourWeek: { k: number; n: number; pct: number } | null;
  question: string;
  leaf: string;
  regionSlug: string;
  regionUrl: string;
  aiStores: SnapshotStore[];
  fogStores: SnapshotStore[];
};

export type SnapshotAreaRow = {
  id: AreaId;
  name: string;
  kind: Kind;
  kindLabel: string;
  total: number;
  pct: number;
};

export type FirstSnapshot = {
  areaId: AreaId;
  areaName: string;
  station: string;
  district: string;
  center: { lat: number; lng: number };
  radiusM: number;
  week: string;
  weekStart: string;
  nModels: number;
  models: string[];
  kinds: Record<Kind, SnapshotKind>;
  areas: SnapshotAreaRow[];
};

/** 구체적 타깃 / 여는 순간 — 첫 화면 시트·메타 설명에 그대로 쓴다 */
export const TARGET_MOMENT =
  '주말에 유명 핫플 줄 대신 조용한 동네 로컬 카페·식당을 찾거나, 새로 이사·출근한 동네 골목 가게를 발굴하고 싶을 때';

export const OPENING_COPY =
  'AI는 같은 동네에서도 몇 곳만 이름을 부릅니다. 이 지도는 카카오맵에 등록된 가게와 GenRank.com 주간 AI 답변을 대조해, AI가 한 번도 부르지 않은 가게를 안개 너머로 보여 줍니다. 지도를 움직이거나 역·동네·주소를 검색하면 지금 화면 기준으로 바로 다시 셉니다.';

/** 스냅샷 기준 좌표에서 이만큼(m) 벗어나면 스냅샷을 쓰지 않는다 */
export const SNAPSHOT_ANCHOR_M = 450;

/** 스냅샷 기준 좌표에서 화면이 얼마나 벗어났는지(m) */
export function distanceFromSnapshot(snapshot: FirstSnapshot, center: { lat: number; lng: number }): number {
  const toRad = Math.PI / 180;
  const dLat = (center.lat - snapshot.center.lat) * 110_540;
  const dLng = (center.lng - snapshot.center.lng) * 111_320 * Math.cos(snapshot.center.lat * toRad);
  return Math.hypot(dLat, dLng);
}

/** 사람이 읽는 요약 한 줄 — 시트·SSR 문구에 쓴다 */
export function snapshotAreaSummary(snapshot: FirstSnapshot): string {
  return snapshot.areas
    .filter((a) => a.kind === 'cafe')
    .map((a) => `${a.name} ${a.total}곳 ${a.pct.toFixed(1)}%`)
    .join(' · ');
}
