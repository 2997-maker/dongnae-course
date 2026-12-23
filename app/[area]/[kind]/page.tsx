import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import AnboinScreen, { type SearchParams } from '@/components/AnboinScreen';
import { AREA_IDS, KINDS, isAreaId, isKind } from '@/lib/anboin/data';
import { buildViewMetadata } from '@/lib/anboin/meta';
import type { AreaId } from '@/lib/anboin/types';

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

/** 공유용 동네×업종 페이지: /seongsu/cafe, /gunja/dining … (?split=62&place=… 로 커튼 위치·선택 가게 반영) */
export default async function AreaKindPage({ params, searchParams }: Props) {
  const { area, kind } = await params;
  if (!isAreaId(area) || !isKind(kind)) notFound();
  const sp = (await searchParams) ?? {};
  return <AnboinScreen areaId={area as AreaId} kind={kind} searchParams={sp} />;
}
