import type { MetadataRoute } from 'next';
import { getDataset } from '@/lib/anboin/data';
import { placePath } from '@/lib/anboin/place';
import { representativePlaceIds } from '@/lib/anboin/places';
import { getSiteUrl } from '@/lib/site';

export const dynamic = 'force-static';

/** `/` + 4개 동네 별칭 + 8개 동네×업종 공유 URL + 대표 가게 개별 페이지(/place/[id]) */
export default function sitemap(): MetadataRoute.Sitemap {
  const base = getSiteUrl();
  const lastModified = new Date('2026-12-24T00:00:00.000Z');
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
  for (const id of representativePlaceIds()) {
    entries.push({
      url: `${base}${placePath(id)}`,
      lastModified,
      changeFrequency: 'weekly',
      priority: 0.6,
    });
  }
  return entries;
}
