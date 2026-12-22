import AppShell from '@/components/AppShell';
import { loadInitialPageState, type PageSearchParams } from '@/lib/server/initialPageState';

export const dynamic = 'force-dynamic';

type Props = { searchParams?: Promise<PageSearchParams> };

/**
 * Server-renders the first HTML with real GenRank + Kakao course data so search engines and
 * link previews see the course, place names, GenRank attribution and measurement week without JS.
 */
export default async function Page({ searchParams }: Props) {
  const params = (await searchParams) ?? {};
  const initial = await loadInitialPageState(params);
  return (
    <AppShell
      initialRegion={initial.region}
      initialRegions={initial.regions}
      initialCourse={initial.course}
      initialHealth={initial.health}
    />
  );
}
