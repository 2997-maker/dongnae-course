import type { Spot } from '@/lib/types';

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

export function isHypeSpot(spot: Pick<Spot, 'trust'>): boolean {
  return spot.trust?.verdict === 'hype';
}

export type SpotMeta = { tone: 'ok' | 'warn'; text: string };

/** One restrained meta line for a place card — no badge boxes. */
export function spotMeta(spot: Spot): SpotMeta {
  if (isHypeSpot(spot)) return { tone: 'warn', text: '출처가 적어 한 번 더 확인해 보세요' };
  const parts: string[] = [];
  const chip = chipBadge(spot);
  if (chip) parts.push(chip);
  if (spot.source === 'ai') {
    if (spot.ai) parts.push(`AI ${spot.ai.surfaceCount}곳 추천`);
    parts.push(spot.kakao ? '지도 확인' : '지도 미확인');
  } else {
    parts.push('지도 실시간 확인');
  }
  return { tone: 'ok', text: parts.join(' · ') };
}

/** First evidence note for a candidate that needs a second check. */
export function checkHint(spot: Pick<Spot, 'trust'>): string | null {
  const reason = spot.trust?.reasons[0];
  return reason ? `${reason.label} · ${reason.detail}` : null;
}
