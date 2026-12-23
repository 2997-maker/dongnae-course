import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import AnboinScreen, { type SearchParams } from '@/components/AnboinScreen';
import { AREA_IDS, KINDS, getArea, isAreaId, isKind } from '@/lib/anboin/data';
import { buildViewMetadata } from '@/lib/anboin/meta';
import { buildSnapshot } from '@/lib/anboin/snapshot';
import type { AreaId, Kind } from '@/lib/anboin/types';

export const dynamicParams = false;

export function generateStaticParams() {
  return AREA_IDS.flatMap((area) => KINDS.map((kind) => ({ area, kind })));
}

type Params = Promise<{ area: string; kind: string }>;
type Props = { params: Params; searchParams?: Promise<SearchParams> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { area, kind } = await params;
  if (!isAreaId(area) || !isKind(kind)) return {};
  return buildViewMetadata(area, kind);
}

/**
 * 옛 공유 URL(/seongsu/cafe, /gunja/dining …) — 정적 SEO 메타를 유지하고
 * 화면은 그 동네 좌표에서 바로 열리는 같은 순수 실시간 지도다.
 */
export default async function AreaKindPage({ params, searchParams }: Props) {
  const { area, kind } = await params;
  if (!isAreaId(area) || !isKind(kind)) notFound();
  const sp = (await searchParams) ?? {};
  const areaData = getArea(area as AreaId);
  if (!areaData) notFound();
  return (
    <AnboinScreen
      initialCenter={{ lat: areaData.lat, lng: areaData.lng }}
      initialLevel={null}
      initialKind={kind as Kind}
      seo={{ areaId: area as AreaId, kind: kind as Kind }}
      snapshot={buildSnapshot(area as AreaId)}
      searchParams={sp}
    />
  );
}
