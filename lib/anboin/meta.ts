import type { Metadata } from 'next';
import { getKindData } from './data';
import { insightFor } from './model';
import { getSiteUrl, SITE_DESCRIPTION, SITE_NAME } from '@/lib/site';
import type { AreaId, Kind } from './types';

export function buildViewMetadata(areaId: AreaId, kind: Kind): Metadata {
  const found = getKindData(areaId, kind);
  if (!found) return { title: SITE_NAME, description: SITE_DESCRIPTION };
  const { area, kind: k } = found;
  const siteUrl = getSiteUrl();
  const path = `/${areaId}/${kind}`;
  const title = `${area.name} ${k.label} — ${k.total}곳 중 ${k.pct.toFixed(1)}% 안 보임`;
  const description = insightFor(area, k);
  const ogImage = `/api/og?area=${areaId}&kind=${kind}`;
  return {
    metadataBase: new URL(siteUrl),
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: 'website',
      locale: 'ko_KR',
      siteName: SITE_NAME,
      title: `${title} · ${SITE_NAME}`,
      description,
      url: path,
      images: [{ url: ogImage, width: 1200, height: 630, alt: `${SITE_NAME} — ${area.name} ${k.label}` }],
    },
    twitter: {
      card: 'summary_large_image',
      title: `${title} · ${SITE_NAME}`,
      description,
      images: [ogImage],
    },
  };
}
