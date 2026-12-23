/** 「안개 너머 가게」 정적 데이터 타입 — public/data/anboin-v5.json (빌더: scripts/build-anboin-data.py). */

export type AreaId = 'seongsu' | 'cheonho' | 'gunja' | 'hongdae';
export type Kind = 'cafe' | 'dining';

/** 화면에 그리는 핀: [id, 이름, 위도, 경도, 분류, 역까지 m, 가장 가까운 AI 가게 인덱스, 그 거리 m] */
export type PlaceTuple = [string, string, number, number, string, number, number, number];

export type AiPlace = {
  id: string;
  name: string;
  placeName: string;
  cat: string;
  models: number;
  rank: number | null;
  lat: number;
  lng: number;
  dist: number;
  entityId: string;
};

export type NearPlace = {
  name: string;
  lat: number;
  lng: number;
  models: number;
  dist: number;
  inRadius: boolean;
};

export type KindData = {
  label: string;
  code: string;
  question: string;
  leaf: string;
  regionSlug: string;
  genrankUrl: string;
  /** 카카오 반경 800m 검색 total_count 실측 */
  total: number;
  /** 2026-51주 6개 모델이 이름을 부른 반경 800m 안 가게 수(보수적 매칭) */
  aiCount: number;
  /** AI가 부르지 않은 가게 수 = 화면 핀 수 */
  invisible: number;
  pinsShown: number;
  /** AI가 부르지 않은 비율(%) */
  pct: number;
  /** 6개 모델이 이번 주 이름을 부른 고유 가게 수 */
  mentioned: number;
  aiOutside: number;
  nearestOutside: { name: string; dist: number } | null;
  /** 4주 누적(2026-11-29~12-20) — 방법 안내용 */
  fourWeek: { k: number; n: number; pct: number } | null;
  near: NearPlace[];
  ai: AiPlace[];
  places: PlaceTuple[];
};

export type AreaData = {
  id: AreaId;
  name: string;
  station: string;
  district: string;
  lat: number;
  lng: number;
  kinds: Record<Kind, KindData>;
};

export type DatasetMeta = {
  service: string;
  subtitle: string;
  week: string;
  weekStart: string;
  measuredAt: string;
  nModels: number;
  models: string[];
  methodology: string;
  radiusM: number;
  kakaoFetchedAt: string;
  generatedAt: string;
  source: string;
};

export type Dataset = {
  meta: DatasetMeta;
  areas: AreaData[];
};

export type AreaSummary = { id: AreaId; name: string; station: string };

export type MethodRow = {
  areaId: AreaId;
  areaName: string;
  kind: Kind;
  kindLabel: string;
  total: number;
  aiCount: number;
  pct: number;
  fwPct: number | null;
};
