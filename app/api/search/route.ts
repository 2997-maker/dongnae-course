import { NextResponse } from 'next/server';
import type { SearchResponse } from '@/lib/anboin/types';
import {
  addressSearchUrl,
  buildSearchResults,
  keywordSearchUrl,
  needsAddressLookup,
  parseSearchQuery,
  type KakaoAddressDoc,
  type KakaoKeywordDoc,
  type KakaoSameName,
} from '@/lib/search/core';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const CACHE_HEADER = 'public, s-maxage=3600, stale-while-revalidate=86400';
const VERCEL_CDN_HEADER = 'public, s-maxage=3600, stale-while-revalidate=86400';
const MEM_TTL_MS = 10 * 60 * 1000;
const MEM_MAX_ENTRIES = 200;

function cachedHeaders(): Record<string, string> {
  return { 'Cache-Control': CACHE_HEADER, 'Vercel-CDN-Cache-Control': VERCEL_CDN_HEADER };
}

type MemEntry = { at: number; body: SearchResponse };
const memCache = new Map<string, MemEntry>();

type KakaoKeywordJson = { meta?: { same_name?: KakaoSameName }; documents?: KakaoKeywordDoc[] };
type KakaoAddressJson = { documents?: KakaoAddressDoc[] };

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

async function fetchJson<T>(url: string, key: string): Promise<T | null> {
  const res = await fetch(url, {
    headers: { Authorization: `KakaoAK ${key}` },
    signal: timeoutSignal(6000),
    cache: 'no-store',
  });
  if (!res.ok) return null;
  try {
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

/** 역·동네·주소 검색 — 카카오 로컬 keyword.json + 필요시 address.json 1회 조회 → 상위 5~7개 */
export async function GET(request: Request): Promise<NextResponse> {
  const url = new URL(request.url);
  const parsed = parseSearchQuery(url.searchParams);
  if (!parsed.ok) return errorJson(parsed.error, 400);
  const query = parsed.query;

  const cacheKey = query.toLowerCase();
  const hit = memCache.get(cacheKey);
  if (hit && Date.now() - hit.at < MEM_TTL_MS) {
    return NextResponse.json({ ...hit.body, cached: true }, { headers: cachedHeaders() });
  }

  const key = process.env.KAKAO_REST_API_KEY?.trim();
  if (!key) return errorJson('카카오 로컬 키가 설정되지 않았습니다', 503);

  let keywordDocs: KakaoKeywordDoc[] = [];
  let sameName: KakaoSameName | null = null;
  try {
    const json = await fetchJson<KakaoKeywordJson>(keywordSearchUrl(query), key);
    if (!json) return errorJson('카카오 장소 조회에 실패했습니다', 502);
    keywordDocs = Array.isArray(json.documents) ? json.documents : [];
    sameName = json.meta?.same_name ?? null;
  } catch {
    return errorJson('카카오 장소 조회에 실패했습니다', 502);
  }

  // 주소 후보는 보충용 — 실패해도 키워드 결과로 답한다
  let addressDocs: KakaoAddressDoc[] = [];
  if (needsAddressLookup(keywordDocs, sameName)) {
    try {
      const json = await fetchJson<KakaoAddressJson>(addressSearchUrl(query), key);
      if (json && Array.isArray(json.documents)) addressDocs = json.documents;
    } catch {
      addressDocs = [];
    }
  }

  const results = buildSearchResults(keywordDocs, addressDocs);
  const body: SearchResponse = { ok: true, query, results, cached: false };

  memCache.set(cacheKey, { at: Date.now(), body });
  if (memCache.size > MEM_MAX_ENTRIES) {
    const oldest = memCache.keys().next().value;
    if (oldest !== undefined) memCache.delete(oldest);
  }
  return NextResponse.json(body, { headers: cachedHeaders() });
}
