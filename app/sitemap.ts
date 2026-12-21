import type { MetadataRoute } from 'next';
import { isGenrankConfigured } from '@/lib/config';
import { getRegions } from '@/lib/genrank/service';
import { REGION_SLUGS } from '@/lib/regionsSnapshot';
import { getSiteUrl } from '@/lib/site';

export const dynamic = 'force-dynamic';

/** Home `/` plus the 84 dedicated region URLs `/r/{slug}`. Works without GENRANK_API_KEY via the slug snapshot. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = getSiteUrl();
  const lastModified = new Date();
  let slugs: string[] = REGION_SLUGS;
  if (isGenrankConfigured()) {
    try {
      const result = await getRegions();
      const live = result.data.regions.map((region) => region.slug);
      if (live.length) slugs = live;
    } catch {
      /* fall back to the 84-slug snapshot */
    }
  }
  return [
    { url: `${base}/`, lastModified, changeFrequency: 'daily', priority: 1 },
    ...slugs.map((slug) => ({
      url: `${base}/r/${slug}`,
      lastModified,
      changeFrequency: 'daily' as const,
      priority: 0.7,
    })),
  ];
}
