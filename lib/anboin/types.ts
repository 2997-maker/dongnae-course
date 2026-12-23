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
  /** GenRank 지역 slug (예: seoul-seongdong) — 현재 화면 지역과 표의 행을 맞출 때 쓴다 */
  regionSlug: string;
  kind: Kind;
  kindLabel: string;
  total: number;
  aiCount: number;
  pct: number;
  fwPct: number | null;
};

/* ── 지도에 그리는 공통 핀 ──────────────────────────────────────────────── */
export type StageAiPin = {
  id: string;
  name: string;
  lat: number;
  lng: number;
  models: number;
  rank: number | null;
  cat: string;
  entityId: string;
  dist?: number;
};

export type StageFogPin = {
  id: string;
  name: string;
  lat: number;
  lng: number;
  cat: string;
  dist?: number;
  nearest?: { name: string; dist: number; inRadius?: boolean } | null;
};

/* ── 지도 화면(팬·줌·검색) 실시간 /api/places 응답 ─────────────────────────── */
export type LiveAiPin = StageAiPin & {
  dist: number;
  regionSlug: string | null;
};

export type LivePlace = {
  id: string;
  name: string;
  cat: string;
  lat: number;
  lng: number;
  /** 현재 화면 중심에서의 거리(m) */
  dist: number;
  address: string;
  ai: { models: number; rank: number | null; entityId: string; name: string } | null;
  nearestAI: { name: string; dist: number } | null;
};

export type LiveNearest = {
  name: string;
  dist: number;
  lat: number;
  lng: number;
  regionSlug: string | null;
};

export type LiveRegion = {
  slug: string;
  name: string;
  sido: string;
  /** GenRank 지역 질문 (예: "마포 카페 추천해 줘") — 방법 모달에 보여 준다 */
  question: string | null;
  /** GenRank 질문 leaf (places-cafes / places-dining) */
  leaf: string | null;
};

export type LivePlacesResponse = {
  ok: true;
  kind: Kind;
  week: string;
  source: string;
  spanM: { w: number; h: number };
  tooWide: boolean;
  guide: string | null;
  total: number;
  /** 지도에 그린 핀 수(안개 핀 + AI 핀) — 공식 total과 함께 정직하게 병기 */
  shown: number;
  aiCount: number;
  invisible: number;
  pct: number;
  aiPins: LiveAiPin[];
  places: LivePlace[];
  nearestAI: LiveNearest | null;
  region: LiveRegion | null;
  cached: boolean;
};

export type LiveView = {
  center: { lat: number; lng: number };
  level: number;
  bounds: { sw: { lat: number; lng: number }; ne: { lat: number; lng: number } };
};

/* ── /api/search — 역·동네·주소 검색 (카카오 로컬 keyword + address) ────────── */
export type SearchResultType = 'region' | 'place' | 'address';

export type SearchResult = {
  id: string;
  name: string;
  /** 짧은 분류 — 지역 / 주소 / 테마거리 / 커피전문점 … */
  category: string;
  address: string;
  lat: number;
  lng: number;
  type: SearchResultType;
};

export type SearchResponse = {
  ok: true;
  query: string;
  results: SearchResult[];
  cached?: boolean;
};
