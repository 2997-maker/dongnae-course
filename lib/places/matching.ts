import type { KakaoPlace } from '@/lib/types';

const generic = ['카페', '커피', '스시', '초밥', '식당', '베이커리', '공원', 'cafe', 'coffee'];

function tokens(name: string): string[] {
  return name.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
}

export function normalizePlaceName(name: string): string {
  return tokens(name).join('');
}

export function similarity(a: string, b: string): number {
  const left = Array.from(normalizePlaceName(a));
  const right = Array.from(normalizePlaceName(b));
  const width = Math.max(left.length, right.length);
  if (!width) return 1;
  let previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (const [i, character] of left.entries()) {
    const current = [i + 1];
    for (const [j, target] of right.entries()) {
      current.push(Math.min(current[j] + 1, previous[j + 1] + 1, previous[j] + Number(character !== target)));
    }
    previous = current;
  }
  return 1 - previous[right.length] / width;
}

function core(name: string): string {
  return tokens(name)
    .map((token) => {
      const prefix = generic.find((word) => token.startsWith(word));
      return prefix ? token.slice(prefix.length) : token;
    })
    .join('');
}

function includesCore(a: string, b: string): boolean {
  return Math.min(a.length, b.length) >= 2 && (a.includes(b) || b.includes(a));
}

/** Category mismatches and conflicting distinctive name tokens are rejected. */
export function matchKakaoPlace(candidateName: string, docs: KakaoPlace[], opts: { expectedCategories?: string[] } = {}) {
  const name = normalizePlaceName(candidateName);
  const candidateCore = core(candidateName);
  if (!name) return null;

  let best: { place: KakaoPlace; similarity: number; nameMatch: boolean; categoryMatch: boolean | null } | null = null;
  for (const place of docs) {
    const target = normalizePlaceName(place.name);
    const placeCore = core(place.name);
    const categoryMatch = opts.expectedCategories?.length
      ? opts.expectedCategories.some((keyword) => place.category.toLowerCase().includes(keyword.toLowerCase()))
      : null;
    if (categoryMatch === false || !target) continue;

    const exact = name === target;
    const contained = includesCore(name, target) && includesCore(candidateCore, placeCore);
    const ratio = similarity(name, target);
    const coreRatio = candidateCore && placeCore ? similarity(candidateCore, placeCore) : 0;
    const coreAgrees = Boolean(candidateCore && placeCore &&
      (includesCore(candidateCore, placeCore) || coreRatio >= 0.72));
    if (!(exact || contained || (ratio >= 0.72 && coreAgrees))) continue;

    // A generic prefix (카페/커피…) should not lower confidence when the distinctive core matches.
    const score = exact ? 1 : Math.max(ratio, coreAgrees ? coreRatio : 0);
    if (!best || score > best.similarity) best = { place, similarity: score, nameMatch: true, categoryMatch };
  }
  return best;
}
