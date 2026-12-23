import 'server-only';
import raw from '@/lib/data/anboin-v5.json';
import type { AreaData, AreaId, AreaSummary, Dataset, Kind, KindData } from './types';

const dataset = raw as unknown as Dataset;

export const AREA_IDS: AreaId[] = ['seongsu', 'cheonho', 'gunja', 'hongdae'];
export const KINDS: Kind[] = ['cafe', 'dining'];

export function isAreaId(value: string): value is AreaId {
  return (AREA_IDS as string[]).includes(value);
}

export function isKind(value: string): value is Kind {
  return (KINDS as string[]).includes(value);
}

export function getDataset(): Dataset {
  return dataset;
}

export function getAreaSummaries(): AreaSummary[] {
  return dataset.areas.map((area) => ({ id: area.id, name: area.name, station: area.station }));
}

export function getArea(id: string): AreaData | undefined {
  return dataset.areas.find((area) => area.id === id);
}

export function getKindData(areaId: string, kind: Kind): { area: AreaData; kind: KindData } | undefined {
  const area = getArea(areaId);
  if (!area) return undefined;
  return { area, kind: area.kinds[kind] };
}
