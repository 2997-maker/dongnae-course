import { NextResponse } from 'next/server';
import { FREE_GUIDE_MESSAGE } from '@/lib/anboin/live';
import type { Kind, LivePlacesResponse } from '@/lib/anboin/types';
import {
  MAX_SPAN_M,
  buildLiveResponse,
  parseBboxParams,
  spanMeters,
  tooWideResponse,
  type Bbox,
  type Center,
  type KakaoDoc,
} from '@/lib/places/core';
import {
  NATIONWIDE_META,
  NATIONWIDE_N_MODELS,
  NATIONWIDE_SOURCE,
  NATIONWIDE_WEEK,
  REGIONS,
  regionKindInfo,
  storeIndexForKind,
  storesForKind,
} from '@/lib/places/nationwide';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const CACHE_HEADER = 'public, s-maxage=3600, stale-while-revalidate=86400';
const VERCEL_CDN_HEADER = 'public, s-maxage=3600, stale-while-revalidate=86400';
const MEM_TTL_MS = 10 * 60 * 1000;
const MEM_MAX_ENTRIES = 200;

/** 성공 응답 공통 헤더 — 브라우저·Vercel 엣지·함수 메모리 3중 캐시 */
function cachedHeaders(): Record<string, string> {
  return { 'Cache-Control': CACHE_HEADER, 'Vercel-CDN-Cache-Control': VERCEL_CDN_HEADER };
}

type MemEntry = { at: number; body: LivePlacesResponse };
const memCache = new Map<string, MemEntry>();

type KakaoRawDoc = {
  id?: string;
  place_name?: string;
  category_name?: string;
  address_name?: string;
  x?: string;
  y?: string;
};

function toDoc(d: KakaoRawDoc): KakaoDoc | null {
  const lat = Number(d.y);
  const lng = Number(d.x);
  if (!d.id || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return {
    id: String(d.id),
    name: String(d.place_name ?? ''),
    cat: String(d.category_name ?? ''),
    address: String(d.address_name ?? ''),
    lat,
    lng,
  };
}

function errorJson(error: string, status: number): NextResponse {
  return NextResponse.json({ ok: false, error }, { status, headers: { 'Cache-Control': 'no-store' } });
}

function timeoutSignal(ms: number): AbortSignal | undefined {
  try {
    return typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(ms) : undefined;
  } catch {
    return undefined;
  }
}

async function fetchKakaoCategory(
  kind: Kind,
  bbox: Bbox,
  key: string,
): Promise<{ docs: KakaoDoc[]; total: number }> {
  const code = kind === 'cafe' ? 'CE7' : 'FD6';
  const rect = `${bbox.swLng.toFixed(7)},${bbox.swLat.toFixed(7)},${bbox.neLng.toFixed(7)},${bbox.neLat.toFixed(7)}`;
  const docs: KakaoDoc[] = [];
  let total = 0;
  for (let page = 1; page <= 3; page += 1) {
    const url = new URL('https://dapi.kakao.com/v2/local/search/category.json');
    url.searchParams.set('category_group_code', code);
    url.searchParams.set('rect', rect);
    url.searchParams.set('size', '15');
    url.searchParams.set('page', String(page));
    const res = await fetch(url, {
      headers: { Authorization: `KakaoAK ${key}` },
      signal: timeoutSignal(6000),
      cache: 'no-store',
    });
    if (!res.ok) throw new Error(`kakao ${res.status}`);
    const json = (await res.json()) as { meta?: { total_count?: number; is_end?: boolean }; documents?: KakaoRawDoc[] };
    total = Number(json.meta?.total_count ?? total) || 0;
    for (const d of json.documents ?? []) {
      const doc = toDoc(d);
      if (doc) docs.push(doc);
    }
    if (json.meta?.is_end !== false) break;
  }
  return { docs, total };
}

/** 지도 화면 실시간 조회 — 카카오 로컬(최대 45곳 + 공식 total_count) × 전국 GenRank AI 캐시 */
export async function GET(request: Request): Promise<NextResponse> {
  const url = new URL(request.url);
  const sp = url.searchParams;

  const kindRaw = sp.get('kind');
  if (kindRaw !== 'cafe' && kindRaw !== 'dining') {
    return errorJson('kind는 cafe 또는 dining이어야 합니다', 400);
  }
  const kind: Kind = kindRaw;

  const parsed = parseBboxParams(sp);
  if (!parsed.ok) return errorJson(parsed.error, 400);
  const bbox = parsed.bbox;
  const span = spanMeters(bbox);
  const week = NATIONWIDE_WEEK;
  const source = NATIONWIDE_SOURCE;

  // 너무 넓게 줌아웃(뷰포트 폭 3km 초과) → 카카오 호출 없이 안내만
  if (Math.max(span.w, span.h) > MAX_SPAN_M) {
    return NextResponse.json(tooWideResponse(kind, bbox, week, source, FREE_GUIDE_MESSAGE), {
      headers: cachedHeaders(),
    });
  }

  const midLat = (bbox.swLat + bbox.neLat) / 2;
  const midLng = (bbox.swLng + bbox.neLng) / 2;
  const cx = Number(sp.get('cx'));
  const cy = Number(sp.get('cy'));
  const center: Center =
    Number.isFinite(cx) && Number.isFinite(cy) && cx >= bbox.swLat && cx <= bbox.neLat && cy >= bbox.swLng && cy <= bbox.neLng
      ? { lat: cx, lng: cy }
      : { lat: midLat, lng: midLng };

  const cacheKey = `${kind}|${bbox.swLat.toFixed(5)},${bbox.swLng.toFixed(5)},${bbox.neLat.toFixed(5)},${bbox.neLng.toFixed(5)}|${center.lat.toFixed(4)},${center.lng.toFixed(4)}`;
  const hit = memCache.get(cacheKey);
  if (hit && Date.now() - hit.at < MEM_TTL_MS) {
    return NextResponse.json({ ...hit.body, cached: true }, { headers: cachedHeaders() });
  }

  const key = process.env.KAKAO_REST_API_KEY?.trim();
  if (!key) return errorJson('카카오 로컬 키가 설정되지 않았습니다', 503);

  let fetched: { docs: KakaoDoc[]; total: number };
  try {
    fetched = await fetchKakaoCategory(kind, bbox, key);
  } catch {
    return errorJson('카카오 장소 조회에 실패했습니다', 502);
  }

  const body = buildLiveResponse({
    kind,
    docs: fetched.docs,
    total: fetched.total,
    bbox,
    center,
    week,
    source,
    regions: REGIONS,
    stores: storesForKind(kind),
    storeIndex: storeIndexForKind(kind),
    regionBrief: (slug, k) => {
      const info = regionKindInfo(slug, k);
      return info ? { question: info.question, leaf: info.leaf } : null;
    },
    cached: false,
  });

  if (NATIONWIDE_N_MODELS !== NATIONWIDE_META.nModels) {
    // 데이터 세대가 어긋나면 조용히 넘기지 않는다 (타입·빌드 시점 검증용)
    return errorJson('전국 캐시 메타가 일치하지 않습니다', 500);
  }

  memCache.set(cacheKey, { at: Date.now(), body });
  if (memCache.size > MEM_MAX_ENTRIES) {
    const oldest = memCache.keys().next().value;
    if (oldest !== undefined) memCache.delete(oldest);
  }
  return NextResponse.json(body, { headers: cachedHeaders() });
}
