import type { Region } from '@/lib/types';

/** Metropolitan-first sido order (Seoul → Gyeonggi → Incheon → metros → provinces → Jeju). */
export const SIDO_ORDER = [
  'seoul', 'gyeonggi', 'incheon', 'busan', 'daegu', 'daejeon', 'gwangju', 'ulsan', 'sejong',
  'gangwon', 'chungbuk', 'chungnam', 'jeonbuk', 'jeonnam', 'gyeongbuk', 'gyeongnam', 'jeju',
] as const;

export function sidoRank(slug: string): number {
  const index = (SIDO_ORDER as readonly string[]).indexOf(slug);
  return index === -1 ? SIDO_ORDER.length : index;
}

type NameSlug = { slug: string; name_ko: string };

/** Sido groups sort by SIDO_ORDER; unknown slugs follow in Korean name order. */
export function compareSido(a: NameSlug, b: NameSlug): number {
  return sidoRank(a.slug) - sidoRank(b.slug) || a.name_ko.localeCompare(b.name_ko, 'ko');
}

/** Sigungu children sort in Korean locale order. */
export function compareRegionName(a: Pick<Region, 'name_ko'>, b: Pick<Region, 'name_ko'>): number {
  return a.name_ko.localeCompare(b.name_ko, 'ko');
}

const ADMIN_SUFFIX = /(특별자치시|특별자치도|광역시|특별시|시|군|구)$/u;

/**
 * Clean sub-area chips from a sigungu's GenRank aliases.
 * Drops the region's own name/stem (성동구·성동) and redundant administrative prefixes (성남시 분당구 → 성남),
 * and keeps the shorter base when both `성수` and `성수동` exist.
 * e.g. 성동구 aliases [성수, 성동구, 성수동, 왕십리, 옥수, 금호] → ['성수', '왕십리', '옥수', '금호']
 */
export function subareasOf(region: Pick<Region, 'name_ko' | 'aliases'>): string[] {
  const name = region.name_ko.trim();
  const blocked = new Set<string>([name]);
  for (const word of name.split(/\s+/)) {
    if (!word) continue;
    blocked.add(word);
    const stem = word.replace(ADMIN_SUFFIX, '');
    if (stem) blocked.add(stem);
  }
  const cleaned = [...new Set(region.aliases.map((alias) => alias.trim()).filter(Boolean))]
    .filter((alias) => alias.length >= 2 && !blocked.has(alias))
    .filter((alias) => !(alias.length > name.length && alias.includes(name)))
    .filter((alias) => !blocked.has(alias.replace(/(동|가)$/u, '')));
  const withoutDistrictDuplicates = cleaned.filter((alias) =>
    !/(동|가)$/u.test(alias) || !cleaned.some((other) => other !== alias && alias === other + '동' || alias === other + '가'));
  // Redundant aliases where one is a prefix of another (건대 / 건대입구, 가산 / 가산디지털단지, 일산 / 일산동구) keep the shorter base only.
  return withoutDistrictDuplicates.filter((alias) =>
    !withoutDistrictDuplicates.some((other) => other !== alias && alias.length > other.length && alias.startsWith(other)));
}
