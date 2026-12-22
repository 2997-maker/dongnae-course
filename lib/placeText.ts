import type { Spot, TrustTier } from '@/lib/types';
import { resolveTier, TIER_LABELS } from '@/lib/course/scoring';

const SECTOR_FALLBACK: Record<Spot['sector'], string> = {
  food: '음식',
  hobby: '취미',
  walk: '산책',
  other: '장소',
};

/**
 * Turns a Kakao category path such as `음식점 > 카페 > 테마카페 > 디저트카페` into a short,
 * readable label for cards (`카페`). Comma-grouped middle segments fall back to the leaf.
 */
export function shortCategory(category: string | null | undefined, fallback = '장소'): string {
  if (!category) return fallback;
  const parts = category.split('>').map((part) => part.trim()).filter(Boolean);
  if (!parts.length) return fallback;
  const generic = parts.length >= 2 ? parts[1] : parts[0];
  if (generic.includes(',')) return parts[parts.length - 1];
  return generic;
}

/** Extracts the neighbourhood (`성내동`) from a jibun/road address. Empty string when absent. */
export function neighborhoodOf(address: string | null | undefined, roadAddress?: string | null): string {
  for (const value of [address, roadAddress]) {
    if (!value) continue;
    const match = value.match(/([가-힣]{1,8}(?:동|가|읍|면))(?:\s|$)/);
    if (match) return match[1];
  }
  return '';
}

/** `카페 · 성내동` — short category plus neighbourhood when the address carries one. */
export function placeSubtitle(spot: Pick<Spot, 'category' | 'kakao' | 'sector'>): string {
  const category = shortCategory(spot.category, SECTOR_FALLBACK[spot.sector] ?? '장소');
  const dong = neighborhoodOf(spot.kakao?.address, spot.kakao?.roadAddress);
  return dong ? `${category} · ${dong}` : category;
}

/** First applied-chip badge in short form, e.g. `일식 선택 반영` → `일식 반영`. */
export function chipBadge(spot: Pick<Spot, 'badges'>): string | null {
  const found = spot.badges.find((badge) => badge.endsWith('선택 반영') || badge.endsWith('포함'));
  return found ? found.replace(/ 선택 반영$/, ' 반영') : null;
}

/** A spot is "limited" only when its transparent tier is 근거 부족 (no map match, or a single uncited surface). */
export function isLimitedSpot(spot: Pick<Spot, 'trust'>): boolean {
  return resolveTier(spot.trust) === 'limited';
}

export type SpotMeta = { tone: 'ok' | 'warn'; tier: TrustTier | null; text: string };

/** One restrained meta line for a place card — tier label first, then evidence, no badge boxes. */
export function spotMeta(spot: Spot): SpotMeta {
  const tier = resolveTier(spot.trust);
  const parts: string[] = [];
  const chip = chipBadge(spot);
  if (chip) parts.push(chip);
  if (spot.source === 'ai') {
    if (tier) parts.push(TIER_LABELS[tier]);
    if (spot.ai) parts.push(`AI ${spot.ai.surfaceCount}곳`);
    parts.push(spot.kakao ? '지도 확인' : spot.trust?.mapStatus === 'unverified' ? '지도 미검증' : '지도 미확인');
  } else {
    parts.push(spot.localRealtime ? '이 동네 실시간' : '지도 실시간 확인');
  }
  return { tone: tier === 'limited' ? 'warn' : 'ok', tier, text: parts.join(' · ') };
}

/** First evidence note for a 근거 부족 candidate — the actual reason, never a score. */
export function checkHint(spot: Pick<Spot, 'trust'>): string | null {
  const reason = spot.trust?.reasons[0];
  if (reason) return `${reason.label} · ${reason.detail}`;
  return spot.trust?.summary ?? null;
}
