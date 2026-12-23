import 'server-only';
import raw from '@/lib/data/genrank-nationwide-ai.json';
import type { Kind } from '@/lib/anboin/types';
import { resolveRegionByAddress, type RegionMeta, type StoreRecord } from './core';

type RawStore = [string, string, string, number, number, number, number | null, string, string];
type RawKind = { question: string; leaf: string; mentioned: number; matched: number; stores: RawStore[] };
type RawRegion = { slug: string; name: string; sido: string; level: string; kinds: Partial<Record<Kind, RawKind>> };
type RawData = {
  meta: {
    week: string;
    weekStart: string;
    measuredAt: string;
    nModels: number;
    models: string[];
    methodology: string;
    source: string;
    regionCount: number;
    sigunguCount: number;
    regionKindPairs: number;
    mentions: number;
    matched: number;
    boundaryMatched: number;
    generatedAt: string;
    note: string;
  };
  regions: RawRegion[];
};

const data = raw as unknown as RawData;

export const NATIONWIDE_WEEK = data.meta.week;
export const NATIONWIDE_SOURCE = data.meta.source;
export const NATIONWIDE_N_MODELS = data.meta.nModels;
export const NATIONWIDE_MODELS = data.meta.models;
export const NATIONWIDE_METHODOLOGY = data.meta.methodology;
export const NATIONWIDE_WEEK_START = data.meta.weekStart;
export const NATIONWIDE_MEASURED_AT = data.meta.measuredAt;

export const NATIONWIDE_META = data.meta;

export const REGIONS: RegionMeta[] = data.regions.map((r) => ({
  slug: r.slug,
  name: r.name,
  sido: r.sido,
  level: r.level,
}));

export const REGION_BY_SLUG: Map<string, RegionMeta> = new Map(REGIONS.map((r) => [r.slug, r]));

export type RegionKindInfo = {
  slug: string;
  name: string;
  sido: string;
  question: string;
  leaf: string;
  mentioned: number;
  matched: number;
};

const REGION_KIND_INFO = new Map<string, RegionKindInfo>();
for (const region of data.regions) {
  for (const kind of ['cafe', 'dining'] as Kind[]) {
    const k = region.kinds[kind];
    if (!k) continue;
    REGION_KIND_INFO.set(`${region.slug}|${kind}`, {
      slug: region.slug,
      name: region.name,
      sido: region.sido,
      question: k.question,
      leaf: k.leaf,
      mentioned: k.mentioned,
      matched: k.matched,
    });
  }
}

/** 지역 slug × 업종의 GenRank 질문·leaf — 없으면 null */
export function regionKindInfo(slug: string | null | undefined, kind: Kind): RegionKindInfo | null {
  if (!slug) return null;
  return REGION_KIND_INFO.get(`${slug}|${kind}`) ?? null;
}

const STORES: Record<Kind, StoreRecord[]> = { cafe: [], dining: [] };
const STORE_INDEX: Record<Kind, Map<string, StoreRecord>> = { cafe: new Map(), dining: new Map() };

for (const region of data.regions) {
  for (const kind of ['cafe', 'dining'] as Kind[]) {
    const k = region.kinds[kind];
    if (!k) continue;
    for (const s of k.stores) {
      const record: StoreRecord = {
        id: s[0],
        name: s[1],
        placeName: s[2],
        lat: s[3],
        lng: s[4],
        models: s[5],
        rank: s[6],
        entityId: s[7],
        cat: s[8],
        regionSlug: region.slug,
      };
      STORES[kind].push(record);
      if (!STORE_INDEX[kind].has(record.id)) STORE_INDEX[kind].set(record.id, record);
    }
  }
}

export function storesForKind(kind: Kind): StoreRecord[] {
  return STORES[kind];
}

export function storeIndexForKind(kind: Kind): Map<string, StoreRecord> {
  return STORE_INDEX[kind];
}

export function resolveNationwideRegion(address: string): RegionMeta | null {
  return resolveRegionByAddress(address, REGIONS);
}

export function nationwideStats() {
  return {
    week: data.meta.week,
    weekStart: data.meta.weekStart,
    nModels: data.meta.nModels,
    regions: data.meta.regionCount,
    sigungu: data.meta.sigunguCount,
    regionKindPairs: data.meta.regionKindPairs,
    mentions: data.meta.mentions,
    matched: data.meta.matched,
    boundaryMatched: data.meta.boundaryMatched,
  };
}
