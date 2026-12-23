import type { Metadata } from 'next';
import AnboinScreen, { type SearchParams } from '@/components/AnboinScreen';
import { DEFAULT_CENTER, hasExplicitLevel, parseFreeQuery } from '@/lib/anboin/live';
import { buildSnapshot } from '@/lib/anboin/snapshot';

export const metadata: Metadata = { alternates: { canonical: '/' } };

type Props = { searchParams?: Promise<SearchParams> };

/**
 * 첫 화면 — 고정 동네 없이 순수 실시간 지도.
 * `?lat=&lng=&z=&kind=` 공유 URL 이 있으면 그 좌표에서, 없으면 성수 일대(37.5445, 127.0560)에서 시작한다.
 * 공유 URL 이 없으면 성수 일대 반경 800m 실측 스냅샷(성수 카페 317곳 중 92.7% 안 보임 · 대표 AI/안개 가게 목록)을
 * 서버에서 먼저 그려, 카카오 지도 JS 가 로드되기 전에도 첫 HTML 에 실측 내용이 보이게 한다.
 */
export default async function HomePage({ searchParams }: Props) {
  const params = (await searchParams) ?? {};
  const q = parseFreeQuery(params);
  return (
    <AnboinScreen
      initialCenter={q ? { lat: q.lat, lng: q.lng } : { lat: DEFAULT_CENTER.lat, lng: DEFAULT_CENTER.lng }}
      initialLevel={q && hasExplicitLevel(params) ? q.level : null}
      initialKind={q?.kind ?? 'cafe'}
      snapshot={q ? null : buildSnapshot('seongsu')}
      searchParams={params}
    />
  );
}
