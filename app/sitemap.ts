import type { MetadataRoute } from 'next';
import { getDataset } from '@/lib/anboin/data';
import { getSiteUrl } from '@/lib/site';

export const dynamic = 'force-static';

/** `/` + 4개 동네 별칭 + 8개 동네×업종 공유 URL */
export default function sitemap(): MetadataRoute.Sitemap {
  const base = getSiteUrl();
  const lastModified = new Date('2026-12-23T00:00:00.000Z');
  const dataset = getDataset();
  const entries: MetadataRoute.Sitemap = [
    { url: `${base}/`, lastModified, changeFrequency: 'daily', priority: 1 },
  ];
  for (const area of dataset.areas) {
    entries.push({ url: `${base}/${area.id}`, lastModified, changeFrequency: 'daily', priority: 0.8 });
    for (const kind of ['cafe', 'dining']) {
      entries.push({
        url: `${base}/${area.id}/${kind}`,
        lastModified,
        changeFrequency: 'daily',
        priority: 0.7,
      });
    }
  }
  return entries;
}
