import 'server-only';
import nationwideRaw from '@/lib/data/genrank-nationwide-ai.json';
import { AREA_IDS, getDataset } from './data';
import { buildSnapshot } from './snapshot';
import { placeTitle, type PlaceAreaStat, type PlaceRecord, type PlaceType } from './place';
import type { Kind } from './types';

/**
 * 가게별 개별 페이지(/place/[id]) 레지스트리 — 두 정적 JSON 을 카카오 장소 id 로 합친다.
 *  1) lib/data/anboin-v5.json — 대표 4개 동네 반경 800m 전수 표본(AI 언급 81곳 + 안개 너머 5,598곳)
 *  2) lib/data/genrank-nationwide-ai.json — 전국 70개 지역 AI 언급 가게 캐시(4,665곳, 좌표 확인분)
 * 같은 장소 id 가 여러 목록에 있으면: 표본 AI > 전국 AI(같은 업종일 때만) > 표본 안개 순으로 한 레코드로 합친다.
 */

type NationwideRawKind = {
  question: string;
  leaf: string;
  stores: [string, string, string, number, number, number, number | null, string, string][];
};
type NationwideRawRegion = {
  slug: string;
  name: string;
  sido: string;
  level: string;
  kinds: Partial<Record<Kind, NationwideRawKind>>;
};
type NationwideRaw = {
  meta: { week: string; weekStart: string; nModels: number };
  regions: NationwideRawRegion[];
};

const nationwide = nationwideRaw as unknown as NationwideRaw;

const registry = new Map<string, PlaceRecord>();
const KINDS: Kind[] = ['cafe', 'dining'];

// ── 1) 표본 4개 동네: AI 언급 먼저, 그다음 안개 너머 ─────────────────────────
{
  const dataset = getDataset();
  for (const area of dataset.areas) {
    for (const kind of KINDS) {
      const k = area.kinds[kind];
      const areaStat: PlaceAreaStat = {
        total: k.total,
        aiCount: k.aiCount,
        invisible: k.invisible,
        pct: k.pct,
        radiusM: dataset.meta.radiusM,
      };
      for (const a of k.ai) {
        if (registry.has(a.id)) continue;
        registry.set(a.id, {
          id: a.id,
          name: a.name,
          cat: a.cat || (kind === 'cafe' ? '카페' : '음식점'),
          kind,
          type: 'ai',
          lat: a.lat,
          lng: a.lng,
          models: a.models,
          rank: a.rank,
          entityId: a.entityId,
          areaId: area.id,
          areaName: area.name,
          station: area.station,
          district: area.district,
          sido: '서울',
          regionSlug: k.regionSlug,
          regionName: null,
          question: k.question,
          leaf: k.leaf,
          dist: a.dist,
          nearest: null,
          source: 'sample',
          week: dataset.meta.week,
          weekStart: dataset.meta.weekStart,
          nModels: dataset.meta.nModels,
          areaStat,
        });
      }
      for (const p of k.places) {
        const id = String(p[0]);
        if (registry.has(id)) continue; // 같은 id 가 다른 업종의 AI 목록에 있으면 AI 레코드를 남긴다
        const near = p[6] >= 0 && p[6] < k.near.length ? k.near[p[6]] : null;
        registry.set(id, {
          id,
          name: String(p[1]),
          cat: String(p[4]) || (kind === 'cafe' ? '카페' : '음식점'),
          kind,
          type: 'fog' as PlaceType,
          lat: p[2],
          lng: p[3],
          models: 0,
          rank: null,
          entityId: null,
          areaId: area.id,
          areaName: area.name,
          station: area.station,
          district: area.district,
          sido: '서울',
          regionSlug: k.regionSlug,
          regionName: null,
          question: k.question,
          leaf: k.leaf,
          dist: p[5],
          nearest: near ? { name: near.name, dist: p[7], inRadius: near.inRadius } : null,
          source: 'sample',
          week: dataset.meta.week,
          weekStart: dataset.meta.weekStart,
          nModels: dataset.meta.nModels,
          areaStat,
        });
      }
    }
  }
}

// ── 2) 전국 70개 지역 AI 언급 가게 캐시 ─────────────────────────────────────
type Candidate = { region: NationwideRawRegion; kind: Kind; k: NationwideRawKind; s: NationwideRawKind['stores'][number] };

{
  const best = new Map<string, Candidate>();
  for (const region of nationwide.regions) {
    for (const kind of KINDS) {
      const k = region.kinds[kind];
      if (!k) continue;
      for (const s of k.stores) {
        const prev = best.get(s[0]);
        if (!prev || s[5] > prev.s[5]) best.set(s[0], { region, kind, k, s });
      }
    }
  }
  for (const [id, { region, kind, k, s }] of best) {
    const existing = registry.get(id);
    if (existing) {
      // 표본 안개 너머로 잡혀 있던 곳이 전국 캐시에서 같은 업종의 AI 언급으로 확인되면 AI 로 바로잡는다
      if (existing.type === 'fog' && existing.kind === kind) {
        existing.type = 'ai';
        existing.models = s[5];
        existing.rank = s[6];
        existing.entityId = s[7];
        existing.nearest = null;
      }
      continue;
    }
    const [, name, , lat, lng, models, rank, entityId, cat] = s;
    registry.set(id, {
      id,
      name,
      cat: cat || (kind === 'cafe' ? '카페' : '음식점'),
      kind,
      type: 'ai',
      lat,
      lng,
      models,
      rank,
      entityId,
      areaId: null,
      areaName: region.name,
      station: null,
      district: region.name,
      sido: region.sido,
      regionSlug: region.slug,
      regionName: region.name,
      question: k.question,
      leaf: k.leaf,
      dist: null,
      nearest: null,
      source: 'nationwide',
      week: nationwide.meta.week,
      weekStart: nationwide.meta.weekStart,
      nModels: nationwide.meta.nModels,
      areaStat: null,
    });
  }
}

// ── 같은 제목이 겹치면 id 로 구분 표기를 붙인다 ──────────────────────────────
{
  const counts = new Map<string, number>();
  for (const place of registry.values()) {
    const t = placeTitle(place);
    counts.set(t, (counts.get(t) ?? 0) + 1);
  }
  for (const place of registry.values()) {
    if ((counts.get(placeTitle(place)) ?? 0) > 1) place.titleNote = ` (가게 ID ${place.id})`;
  }
}

/** 카카오 장소 id 로 가게 한 곳 — 없으면 null (→ notFound) */
export function getPlace(id: string): PlaceRecord | null {
  if (!/^\d{1,20}$/.test(id)) return null;
  return registry.get(id) ?? null;
}

export function hasPlace(id: string): boolean {
  return getPlace(id) !== null;
}

export function placeCount(): number {
  return registry.size;
}

export function allPlaces(): PlaceRecord[] {
  return Array.from(registry.values());
}

/**
 * 대표 가게 id — 정적 생성(generateStaticParams) · sitemap.xml 용.
 * 대표 4개 동네×업종 스냅샷의 AI 대표 5 + 안개 대표 5, 그리고 전국 70개 지역에서 가장 많이 언급된 가게 1곳씩(상위 20).
 */
export function representativePlaceIds(): string[] {
  const ids: string[] = [];
  const seen = new Set<string>();
  const push = (id: string) => {
    if (!seen.has(id) && registry.has(id)) {
      seen.add(id);
      ids.push(id);
    }
  };
  for (const areaId of AREA_IDS) {
    const snap = buildSnapshot(areaId);
    for (const kind of KINDS) {
      const sk = snap.kinds[kind];
      if (!sk) continue;
      for (const s of sk.aiStores) push(s.id);
      for (const s of sk.fogStores) push(s.id);
    }
  }
  // 전국: 지역별 최다 언급 1곳 → 상위 20개 지역
  const perRegion = new Map<string, PlaceRecord>();
  for (const place of registry.values()) {
    if (place.source !== 'nationwide' || !place.regionSlug) continue;
    const prev = perRegion.get(place.regionSlug);
    if (!prev || place.models > prev.models || (place.models === prev.models && (place.rank ?? 99) < (prev.rank ?? 99))) {
      perRegion.set(place.regionSlug, place);
    }
  }
  const top = [...perRegion.values()].sort((a, b) => b.models - a.models || (a.rank ?? 99) - (b.rank ?? 99) || a.name.localeCompare(b.name));
  for (const place of top.slice(0, 20)) push(place.id);
  return ids;
}

/** 같은 동네 다른 가게 — 개별 페이지끼리 이어 주는 내부 링크 */
export function nearbyPlaces(place: PlaceRecord, limit = 6): PlaceRecord[] {
  const out: PlaceRecord[] = [];
  const seen = new Set<string>([place.id]);
  const push = (p: PlaceRecord) => {
    if (out.length >= limit || seen.has(p.id)) return;
    seen.add(p.id);
    out.push(p);
  };

  if (place.source === 'sample' && place.areaId) {
    const sameArea = allPlaces().filter(
      (p) => p.source === 'sample' && p.areaId === place.areaId && p.kind === place.kind && p.id !== place.id,
    );
    const ai = sameArea
      .filter((p) => p.type === 'ai')
      .sort((a, b) => b.models - a.models || (a.rank ?? 99) - (b.rank ?? 99) || (a.dist ?? 0) - (b.dist ?? 0));
    const fog = sameArea
      .filter((p) => p.type === 'fog')
      .sort((a, b) => (a.dist ?? 9999) - (b.dist ?? 9999) || a.name.localeCompare(b.name));
    ai.slice(0, 3).forEach(push);
    fog.slice(0, 3).forEach(push);
    ai.slice(3).forEach(push);
    fog.slice(3).forEach(push);
    return out;
  }

  if (place.regionSlug) {
    const sameRegion = allPlaces().filter(
      (p) => p.regionSlug === place.regionSlug && p.type === 'ai' && p.kind === place.kind && p.id !== place.id,
    );
    sameRegion
      .sort((a, b) => b.models - a.models || (a.rank ?? 99) - (b.rank ?? 99) || a.name.localeCompare(b.name))
      .forEach(push);
    if (out.length < limit) {
      allPlaces()
        .filter((p) => p.regionSlug === place.regionSlug && p.type === 'ai' && p.kind !== place.kind && p.id !== place.id)
        .sort((a, b) => b.models - a.models || (a.rank ?? 99) - (b.rank ?? 99) || a.name.localeCompare(b.name))
        .forEach(push);
    }
  }
  return out;
}
