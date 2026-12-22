import 'server-only';
import { isGenrankConfigured } from '@/lib/config';
import { getRegions } from '@/lib/genrank/service';
import { isValidRegionSlug } from '@/lib/genrank/slug';
import { REGION_SNAPSHOT, snapshotRegion } from '@/lib/regionsSnapshot';

export type RegionMeta = { slug: string; name: string; shortName: string; parentName: string | null };

function shortNameFor(name: string): string {
  if (/특별시$|광역시$|특별자치시$|특별자치도$/.test(name)) {
    const known = REGION_SNAPSHOT.find((region) => region.name === name);
    if (known) return known.short;
    return name.replace(/특별자치시$|특별자치도$|특별시$|광역시$/, '') || name;
  }
  if (name.endsWith('구') && name.length > 2) return name.slice(0, -1);
  if (name.endsWith('시') && name.length > 2) return name.slice(0, -1);
  return name;
}

/**
 * Resolves a `/r/[region]` slug to its Korean name for metadata and OG images.
 * Uses the live GenRank `/regions` catalog when configured, and falls back to the 84-region
 * snapshot when the API key is absent (e.g. builds/tests without env vars).
 * Returns null for unknown slugs.
 */
export async function resolveRegionMeta(slug: string): Promise<RegionMeta | null> {
  if (!isValidRegionSlug(slug)) return null;
  if (isGenrankConfigured()) {
    try {
      const result = await getRegions();
      const regions = result.data.regions;
      const found = regions.find((region) => region.slug === slug);
      if (!found) return null; // the live catalog is definitive when available
      const parent = found.parent_id ? regions.find((region) => region.id === found.parent_id) : null;
      return { slug, name: found.name_ko, shortName: shortNameFor(found.name_ko), parentName: parent?.name_ko ?? null };
    } catch {
      /* fall through to the snapshot */
    }
  }
  const snap = snapshotRegion(slug);
  if (!snap) return null;
  const parent = snap.parent ? snapshotRegion(snap.parent) : undefined;
  return { slug, name: snap.name, shortName: snap.short, parentName: parent?.name ?? null };
}
