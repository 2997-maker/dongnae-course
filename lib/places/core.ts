import type { Kind, LiveAiPin, LiveNearest, LivePlace, LivePlacesResponse, LiveRegion } from '@/lib/anboin/types';

/** 지도 화면이 한 번에 불러올 수 있는 최대 뷰포트 폭(가로·세로 중 큰 값, m) */
export const MAX_SPAN_M = 3000;

export type Bbox = { swLat: number; swLng: number; neLat: number; neLng: number };
export type Center = { lat: number; lng: number };

export type RegionMeta = { slug: string; name: string; sido: string; level: 'sigungu' | 'sido' | string };

export type StoreRecord = {
  id: string;
  name: string;
  placeName: string;
  lat: number;
  lng: number;
  models: number;
  rank: number | null;
  entityId: string;
  cat: string;
  regionSlug: string;
};

/** 카카오 로컬 category.json 문서를 정규화한 형태 */
export type KakaoDoc = {
  id: string;
  name: string;
  cat: string;
  address: string;
  lat: number;
  lng: number;
};

const SIDO_ALIASES: Record<string, string[]> = {
  서울: ['서울', '서울특별시'],
  부산: ['부산', '부산광역시'],
  대구: ['대구', '대구광역시'],
  인천: ['인천', '인천광역시'],
  광주: ['광주', '광주광역시', '전남광주통합특별시'],
  대전: ['대전', '대전광역시'],
  울산: ['울산', '울산광역시'],
  세종: ['세종', '세종특별자치시'],
  경기: ['경기', '경기도'],
  강원: ['강원', '강원특별자치도', '강원도'],
  충북: ['충북', '충청북도'],
  충남: ['충남', '충청남도'],
  전북: ['전북', '전북특별자치도', '전라북도'],
  전남: ['전남', '전라남도', '전남광주통합특별시'],
  경북: ['경북', '경상북도'],
  경남: ['경남', '경상남도'],
  제주: ['제주', '제주특별자치도'],
};

const METERS_PER_DEG_LAT = 110_540;
const METERS_PER_DEG_LNG = 111_320;

export function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6_371_000;
  const p1 = (lat1 * Math.PI) / 180;
  const p2 = (lat2 * Math.PI) / 180;
  const dp = ((lat2 - lat1) * Math.PI) / 180;
  const dl = ((lng2 - lng1) * Math.PI) / 180;
  const a = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** `/api/places` 의 bbox 쿼리 파라미터 검증 */
export function parseBboxParams(sp: URLSearchParams): { ok: true; bbox: Bbox } | { ok: false; error: string } {
  const num = (key: string) => {
    const raw = sp.get(key);
    if (raw === null || raw.trim() === '') return Number.NaN;
    return Number(raw);
  };
  const swLat = num('swLat');
  const swLng = num('swLng');
  const neLat = num('neLat');
  const neLng = num('neLng');
  if (![swLat, swLng, neLat, neLng].every(Number.isFinite)) {
    return { ok: false, error: 'bbox 좌표(swLat·swLng·neLat·neLng)가 필요합니다' };
  }
  if (swLat >= neLat || swLng >= neLng) {
    return { ok: false, error: 'bbox 범위가 올바르지 않습니다' };
  }
  if (swLat < 32.5 || neLat > 39.5 || swLng < 124 || neLng > 133.5) {
    return { ok: false, error: '대한민국 범위 밖의 좌표입니다' };
  }
  return { ok: true, bbox: { swLat, swLng, neLat, neLng } };
}

/** 뷰포트의 가로·세로 길이(m) */
export function spanMeters(bbox: Bbox): { w: number; h: number } {
  const midLat = (bbox.swLat + bbox.neLat) / 2;
  const w = (bbox.neLng - bbox.swLng) * METERS_PER_DEG_LNG * Math.cos((midLat * Math.PI) / 180);
  const h = (bbox.neLat - bbox.swLat) * METERS_PER_DEG_LAT;
  return { w: Math.round(w), h: Math.round(h) };
}

export function withinBbox(lat: number, lng: number, bbox: Bbox): boolean {
  return lat >= bbox.swLat && lat <= bbox.neLat && lng >= bbox.swLng && lng <= bbox.neLng;
}

/** 카카오 주소("서울 강남구 역삼동 …", "강원특별자치도 강릉시 …", "전남광주통합특별시 서구 …") → 70개 지역 */
export function resolveRegionByAddress<T extends RegionMeta>(address: string, regions: T[]): T | null {
  const toks = new Set((address ?? '').split(/\s+/).filter(Boolean));
  if (toks.size === 0) return null;
  let best: T | null = null;
  for (const r of regions) {
    const aliases = SIDO_ALIASES[r.sido] ?? [r.sido];
    if (!aliases.some((a) => toks.has(a))) continue;
    if (r.level !== 'sido') {
      const nameToks = r.name.split(/\s+/).filter(Boolean);
      if (!nameToks.every((t) => toks.has(t))) continue;
    }
    if (!best || r.name.length > best.name.length) best = r;
  }
  return best;
}

/** 카카오 카테고리 문자열 → 짧은 분류 (표기용) */
export function shortCategory(categoryName: string, kind: Kind): string {
  const parts = (categoryName ?? '')
    .split('>')
    .map((p) => p.trim())
    .filter(Boolean);
  if (kind === 'cafe') return parts.length >= 3 ? parts[2] : '카페';
  return parts.length >= 2 ? parts[1] : '음식점';
}

/** 최단 거리 AI 언급 가게 (제외 id 허용) */
export function nearestStore(stores: StoreRecord[], lat: number, lng: number, excludeId?: string): { store: StoreRecord; dist: number } | null {
  let best: { store: StoreRecord; dist: number } | null = null;
  // 대략 0.2도(≈20km) 밖은 먼저 거른다 — 제주처럼 먼 곳에서도 동작하도록 0.5도까지 허용
  for (const s of stores) {
    if (excludeId && s.id === excludeId) continue;
    if (Math.abs(s.lat - lat) > 0.6 || Math.abs(s.lng - lng) > 0.7) continue;
    const dist = haversineMeters(lat, lng, s.lat, s.lng);
    if (!best || dist < best.dist) best = { store: s, dist };
  }
  return best;
}

export type BuildLiveArgs = {
  kind: Kind;
  docs: KakaoDoc[];
  total: number;
  bbox: Bbox;
  center: Center;
  week: string;
  source: string;
  regions: RegionMeta[];
  /** kind 에 해당하는 전국 AI 언급 가게(좌표 확인분) */
  stores: StoreRecord[];
  /** placeId → store (같은 kind) */
  storeIndex: Map<string, StoreRecord>;
  /** 판정한 지역(slug)의 GenRank 질문·leaf — 방법 모달의 원문 링크에 쓴다 */
  regionBrief?: (slug: string, kind: Kind) => { question: string; leaf: string } | null;
  cached?: boolean;
};

export type LivePayload = LivePlacesResponse;

/** 카카오 뷰포트 결과 + 전국 GenRank 캐시 → 실시간 화면 응답 */
export function buildLiveResponse(args: BuildLiveArgs): LivePayload {
  const { kind, docs, total, bbox, center, week, source, regions, stores, storeIndex } = args;

  // 1) 뷰포트 안 AI 언급 가게(전국 캐시 좌표 기준)
  const aiStores = stores.filter((s) => withinBbox(s.lat, s.lng, bbox));
  const aiPins: LiveAiPin[] = aiStores
    .map((s) => ({
      id: s.id,
      name: s.name,
      lat: s.lat,
      lng: s.lng,
      models: s.models,
      rank: s.rank,
      cat: s.cat,
      entityId: s.entityId,
      dist: Math.round(haversineMeters(center.lat, center.lng, s.lat, s.lng)),
      regionSlug: s.regionSlug,
    }))
    .sort((a, b) => b.models - a.models || (a.rank ?? 999) - (b.rank ?? 999) || a.dist - b.dist);

  // 2) 카카오 문서 ↔ AI 언급 매칭(placeId) + 가장 가까운 AI 가게
  const places: LivePlace[] = docs.map((doc) => {
    const store = storeIndex.get(doc.id);
    const near = nearestStore(stores, doc.lat, doc.lng, doc.id);
    return {
      id: doc.id,
      name: doc.name,
      cat: shortCategory(doc.cat, kind),
      lat: doc.lat,
      lng: doc.lng,
      dist: Math.round(haversineMeters(center.lat, center.lng, doc.lat, doc.lng)),
      address: doc.address,
      ai: store
        ? { models: store.models, rank: store.rank, entityId: store.entityId, name: store.name }
        : null,
      nearestAI: near ? { name: near.store.name, dist: Math.round(near.dist) } : null,
    };
  });

  // 3) 지역 판정 — 문서 주소에서 가장 많이 나온 시군구
  const counts = new Map<string, { region: RegionMeta; n: number }>();
  for (const doc of docs) {
    const r = resolveRegionByAddress(doc.address, regions);
    if (!r) continue;
    const cur = counts.get(r.slug);
    if (cur) cur.n += 1;
    else counts.set(r.slug, { region: r, n: 1 });
  }
  let region: LiveRegion | null = null;
  let maxN = 0;
  for (const { region: r, n } of counts.values()) {
    if (n > maxN) {
      maxN = n;
      region = { slug: r.slug, name: r.name, sido: r.sido, question: null, leaf: null };
    }
  }
  if (region) {
    const brief = args.regionBrief?.(region.slug, kind) ?? null;
    if (brief) region = { ...region, question: brief.question, leaf: brief.leaf };
  }

  const aiCount = aiPins.length;
  const invisible = Math.max(total - aiCount, 0);
  const pct = total > 0 ? Math.round((1 - Math.min(aiCount, total) / total) * 1000) / 10 : 0;
  const fogShown = places.filter((p) => !p.ai).length;
  const shown = aiPins.length + fogShown;
  const nearCenter = nearestStore(stores, center.lat, center.lng);
  const nearestAI: LiveNearest | null = nearCenter
    ? {
        name: nearCenter.store.name,
        dist: Math.round(nearCenter.dist),
        lat: nearCenter.store.lat,
        lng: nearCenter.store.lng,
        regionSlug: nearCenter.store.regionSlug,
      }
    : null;

  return {
    ok: true,
    kind,
    week,
    source,
    spanM: spanMeters(bbox),
    tooWide: false,
    guide: null,
    total,
    shown,
    aiCount,
    invisible,
    pct,
    aiPins,
    places,
    nearestAI,
    region,
    cached: args.cached ?? false,
  };
}

/** 너무 넓게 줌아웃했을 때의 응답 (카카오 호출 없음) */
export function tooWideResponse(kind: Kind, bbox: Bbox, week: string, source: string, guide: string): LivePlacesResponse {
  return {
    ok: true,
    kind,
    week,
    source,
    spanM: spanMeters(bbox),
    tooWide: true,
    guide,
    total: 0,
    shown: 0,
    aiCount: 0,
    invisible: 0,
    pct: 0,
    aiPins: [],
    places: [],
    nearestAI: null,
    region: null,
    cached: false,
  };
}
