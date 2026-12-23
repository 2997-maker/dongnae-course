import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import AnboinScreen, { type SearchParams } from '@/components/AnboinScreen';
import { AREA_IDS, getArea, isAreaId, isKind } from '@/lib/anboin/data';
import { buildViewMetadata } from '@/lib/anboin/meta';
import { buildSnapshot } from '@/lib/anboin/snapshot';
import type { AreaId, Kind } from '@/lib/anboin/types';

export const dynamicParams = false;

export function generateStaticParams() {
  return AREA_IDS.map((area) => ({ area }));
}

type Params = Promise<{ area: string }>;
type Props = { params: Params; searchParams?: Promise<SearchParams> };

function resolveKind(raw: string | string[] | undefined): Kind {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value === 'dining' ? 'dining' : 'cafe';
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { area } = await params;
  if (!isAreaId(area)) return {};
  const sp = (await searchParams) ?? {};
  const kind = resolveKind(sp.kind);
  return buildViewMetadata(area, isKind(kind) ? kind : 'cafe');
}

/** 옛 동네 별칭 URL(/seongsu) — 정적 SEO 메타를 유지하고, 화면은 그 동네 좌표에서 열리는 같은 순수 지도 */
export default async function AreaPage({ params, searchParams }: Props) {
  const { area } = await params;
  if (!isAreaId(area)) notFound();
  const sp = (await searchParams) ?? {};
  const kind = resolveKind(sp.kind);
  const areaData = getArea(area as AreaId);
  if (!areaData) notFound();
  return (
    <AnboinScreen
      initialCenter={{ lat: areaData.lat, lng: areaData.lng }}
      initialLevel={null}
      initialKind={kind}
      seo={{ areaId: area as AreaId, kind }}
      snapshot={buildSnapshot(area as AreaId)}
      searchParams={sp}
    />
  );
}
