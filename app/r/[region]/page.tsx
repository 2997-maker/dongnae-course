import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import AppShell from '@/components/AppShell';
import { loadInitialPageState, type PageSearchParams } from '@/lib/server/initialPageState';
import { resolveRegionMeta } from '@/lib/server/regionMeta';
import { SITE_NAME } from '@/lib/site';

export const dynamic = 'force-dynamic';

type Props = {
  params: Promise<{ region: string }>;
  searchParams?: Promise<PageSearchParams>;
};

/** Region-specific metadata for the 84 dedicated `/r/{slug}` URLs (title, description, OG, Twitter). */
export async function generateMetadata({ params }: Pick<Props, 'params'>): Promise<Metadata> {
  const { region } = await params;
  const meta = await resolveRegionMeta(region);
  if (!meta) {
    return { title: `지역을 찾을 수 없어요 · ${SITE_NAME}`, robots: { index: false, follow: false } };
  }
  const title = `${meta.shortName} 나간김에 · 15분 도보 동네 코스`;
  const place = meta.parentName ? `${meta.parentName} ${meta.name}` : meta.name;
  const description = `${place}에서 나간 김에 다 끝내는 15분 도보 동네 코스 — GenRank.com AI 추천과 카카오 지도 실시간 정보로 밥·볼일·관리·취미를 한 번에.`;
  const ogImage = `/api/og?region=${encodeURIComponent(meta.slug)}`;
  return {
    title,
    description,
    alternates: { canonical: `/r/${meta.slug}` },
    openGraph: {
      title,
      description,
      url: `/r/${meta.slug}`,
      siteName: SITE_NAME,
      locale: 'ko_KR',
      type: 'website',
      images: [{ url: ogImage, width: 1200, height: 630, alt: title }],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [ogImage],
    },
  };
}

export default async function RegionPage({ params, searchParams }: Props) {
  const { region } = await params;
  const meta = await resolveRegionMeta(region);
  if (!meta) notFound();
  const query = (await searchParams) ?? {};
  // The path segment is the region; query params only refine chips/seed.
  const initial = await loadInitialPageState({ ...query, region: meta.slug }, { defaultRegion: meta.slug });
  return (
    <AppShell
      initialRegion={initial.region}
      initialRegions={initial.regions}
      initialCourse={initial.course}
      initialHealth={initial.health}
    />
  );
}
