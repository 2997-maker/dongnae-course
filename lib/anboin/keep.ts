import type { Kind } from './types';

/** 저장(찜)·가봤어요(도장)·공유 링크 — 브라우저 localStorage 영속화용 순수 함수 모음. */

export const KEEP_STORAGE_KEY = 'anboin-keep-v1';

export type KeptStore = {
  /** 카카오 장소 id */
  id: string;
  name: string;
  cat: string;
  type: 'ai' | 'fog';
  kind: Kind;
  /** 저장 당시 측정 주 (예: 2026-51) — 없는 주간 변동 수치를 지어내지 않기 위한 기준 */
  week: string;
  area?: string | null;
  models?: number;
  rank?: number | null;
  entityId?: string | null;
  lat?: number;
  lng?: number;
  savedAt?: string;
  visitedAt?: string;
};

export type KeepState = { v: 1; items: Record<string, KeptStore> };

export function emptyKeep(): KeepState {
  return { v: 1, items: {} };
}

function sanitizeItem(id: string, raw: unknown): KeptStore | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.name !== 'string' || !r.name.trim()) return null;
  const type = r.type === 'ai' ? 'ai' : 'fog';
  const kind: Kind = r.kind === 'dining' ? 'dining' : 'cafe';
  const item: KeptStore = {
    id,
    name: r.name,
    cat: typeof r.cat === 'string' ? r.cat : '',
    type,
    kind,
    week: typeof r.week === 'string' ? r.week : '',
  };
  if (typeof r.area === 'string') item.area = r.area;
  if (typeof r.models === 'number') item.models = r.models;
  if (typeof r.rank === 'number') item.rank = r.rank;
  if (typeof r.entityId === 'string') item.entityId = r.entityId;
  if (typeof r.lat === 'number' && Number.isFinite(r.lat)) item.lat = r.lat;
  if (typeof r.lng === 'number' && Number.isFinite(r.lng)) item.lng = r.lng;
  if (typeof r.savedAt === 'string') item.savedAt = r.savedAt;
  if (typeof r.visitedAt === 'string') item.visitedAt = r.visitedAt;
  return item;
}

/** 깨진 값·이전 버전이 섞여도 저장된 항목만 살려 읽는다 */
export function parseKeep(raw: string | null | undefined): KeepState {
  if (!raw) return emptyKeep();
  try {
    const data = JSON.parse(raw) as { items?: Record<string, unknown> };
    if (!data || typeof data !== 'object' || !data.items || typeof data.items !== 'object') return emptyKeep();
    const items: Record<string, KeptStore> = {};
    for (const [id, value] of Object.entries(data.items)) {
      const item = sanitizeItem(id, value);
      if (item) items[id] = item;
    }
    return { v: 1, items };
  } catch {
    return emptyKeep();
  }
}

export function serializeKeep(state: KeepState): string {
  return JSON.stringify(state);
}

function clone(state: KeepState): Record<string, KeptStore> {
  return { ...state.items };
}

export function isSaved(state: KeepState, id: string): boolean {
  return Boolean(state.items[id]?.savedAt);
}

export function isVisited(state: KeepState, id: string): boolean {
  return Boolean(state.items[id]?.visitedAt);
}

export function toggleSaved(state: KeepState, store: KeptStore, now: string = new Date().toISOString()): KeepState {
  const items = clone(state);
  const prev = items[store.id];
  if (prev?.savedAt) {
    const { savedAt: _drop, ...rest } = prev;
    if (rest.visitedAt) items[store.id] = rest;
    else delete items[store.id];
  } else {
    items[store.id] = { ...prev, ...store, savedAt: now, visitedAt: prev?.visitedAt };
  }
  return { v: 1, items };
}

export function toggleVisited(state: KeepState, store: KeptStore, now: string = new Date().toISOString()): KeepState {
  const items = clone(state);
  const prev = items[store.id];
  if (prev?.visitedAt) {
    const { visitedAt: _drop, ...rest } = prev;
    if (rest.savedAt) items[store.id] = rest;
    else delete items[store.id];
  } else {
    items[store.id] = { ...prev, ...store, visitedAt: now, savedAt: prev?.savedAt };
  }
  return { v: 1, items };
}

export function keepCounts(state: KeepState): { saved: number; visited: number } {
  let saved = 0;
  let visited = 0;
  for (const item of Object.values(state.items)) {
    if (item.savedAt) saved += 1;
    if (item.visitedAt) visited += 1;
  }
  return { saved, visited };
}

/** 저장 목록 — 최근 저장 순 */
export function savedStores(state: KeepState): KeptStore[] {
  return Object.values(state.items)
    .filter((item) => item.savedAt)
    .sort((a, b) => (b.savedAt ?? '').localeCompare(a.savedAt ?? ''));
}

/** 가봤어요 목록 — 최근 도장 순 */
export function visitedStores(state: KeepState): KeptStore[] {
  return Object.values(state.items)
    .filter((item) => item.visitedAt)
    .sort((a, b) => (b.visitedAt ?? '').localeCompare(a.visitedAt ?? ''));
}

/** 저장한 안개 너머 가게의 정직한 상태 문구 — 없는 주간 변동 수치는 지어내지 않는다 */
export function keepStatusLine(item: KeptStore): string {
  const week = item.week || '저장 당시';
  if (item.type === 'fog') return `${week}주 기준 저장됨 · 다음 주 AI 진입 비교 예정`;
  return `${item.week ? `${item.week}주` : '저장 당시'} 기준 AI가 본 가게로 저장됨`;
}

/** 공유 URL — 동네 좌표·레벨·업종·커튼 위치·가게 쿼리를 그대로 담는다 */
export function absoluteShareUrl(origin: string, query: string): string {
  const base = origin.replace(/\/+$/, '');
  return `${base}/${query.startsWith('?') ? query : `?${query}`}`;
}

/** 클립보드 복사 — Clipboard API 우선, 없으면 execCommand 대체 */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* 권한 거부 등 → 대체 경로 */
  }
  try {
    if (typeof document === 'undefined') return false;
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-1000px';
    document.body.appendChild(ta);
    ta.select();
    const ok = typeof document.execCommand === 'function' ? document.execCommand('copy') : false;
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}
