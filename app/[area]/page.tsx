import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import AnboinScreen, { type SearchParams } from '@/components/AnboinScreen';
import { AREA_IDS, isAreaId, isKind } from '@/lib/anboin/data';
import { buildViewMetadata } from '@/lib/anboin/meta';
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

/** 동네 별칭 URL: /seongsu (= 카페), ?kind=dining 으로 업종 선택 */
export default async function AreaPage({ params, searchParams }: Props) {
  const { area } = await params;
  if (!isAreaId(area)) notFound();
  const sp = (await searchParams) ?? {};
  const kind = resolveKind(sp.kind);
  return <AnboinScreen areaId={area as AreaId} kind={kind} searchParams={sp} />;
}
