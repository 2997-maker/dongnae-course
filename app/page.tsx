import AnboinScreen, { type SearchParams } from '@/components/AnboinScreen';
import { buildViewMetadata } from '@/lib/anboin/meta';

export const metadata = buildViewMetadata('seongsu', 'cafe');

type Props = { searchParams?: Promise<SearchParams> };

/** 첫 화면 — 성동구 성수 · 카페 (기본 동네) */
export default async function HomePage({ searchParams }: Props) {
  const params = (await searchParams) ?? {};
  return <AnboinScreen areaId="seongsu" kind="cafe" searchParams={params} />;
}
