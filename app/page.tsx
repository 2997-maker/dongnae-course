import type { Metadata } from 'next';
import AnboinScreen, { type SearchParams } from '@/components/AnboinScreen';
import { DEFAULT_CENTER, hasExplicitLevel, parseFreeQuery } from '@/lib/anboin/live';

export const metadata: Metadata = { alternates: { canonical: '/' } };

type Props = { searchParams?: Promise<SearchParams> };

/**
 * 첫 화면 — 고정 동네 없이 순수 실시간 지도.
 * `?lat=&lng=&z=&kind=` 공유 URL 이 있으면 그 좌표에서, 없으면 성수 일대(37.5445, 127.0560)에서 시작한다.
 */
export default async function HomePage({ searchParams }: Props) {
  const params = (await searchParams) ?? {};
  const q = parseFreeQuery(params);
  return (
    <AnboinScreen
      initialCenter={q ? { lat: q.lat, lng: q.lng } : { lat: DEFAULT_CENTER.lat, lng: DEFAULT_CENTER.lng }}
      initialLevel={q && hasExplicitLevel(params) ? q.level : null}
      initialKind={q?.kind ?? 'cafe'}
      searchParams={params}
    />
  );
}
