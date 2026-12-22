import type { ChipsState, CoursePlan, CoursePlanId, Spot, TrustTier, WarningItem } from '@/lib/types';
import { normalizePlaceName } from '@/lib/places/matching';
import { bestRoute, haversineMeters } from './geo';
import { resolveTier, tierLabelOf } from './scoring';
import { getChip, MOOD_PREFERENCES } from './sectors';

export type Candidate = Omit<Spot, 'badges'>;

export type CoursePurpose = { id: string; label: string; chips: string[]; requiredChips?: string[] };

export type CourseInput = {
  region: { slug: string; name: string }; chips: ChipsState; seed: number; candidates: Candidate[];
  anchor: { name: string; lat: number; lng: number } | null;
  /** Outing purpose preset (「오늘 뭐 하러 나가세요?」) — matching candidates rank first and become the main stop. */
  purpose?: CoursePurpose | null;
};

export type CourseResult = {
  stops: Spot[]; legs: ReturnType<typeof bestRoute>['legs']; totalWalkingMin: number; totalMeters: number;
  avgTrust: number | null; appliedRules: string[]; warnings: WarningItem[];
  anchor: CourseInput['anchor']; candidates: Spot[];
};

export type CoursePlansResult = CourseResult & { plans: CoursePlan[] };

/** Walking radius around the main anchor stop (soft-expands to 1200m only when fewer than 3 stops are inside). */
export const NEAR_RADIUS_METERS = 800;
export const WIDE_RADIUS_METERS = 1200;

function seededHash(id: string, seed: number): number {
  let hash = 2166136261;
  for (const character of id + ':' + seed) {
    hash = Math.imul(hash ^ character.codePointAt(0)!, 16777619);
  }
  return hash >>> 0;
}

const tierOf = (candidate: Candidate): TrustTier | null => resolveTier(candidate.trust);
const isLimited = (candidate: Candidate) => tierOf(candidate) === 'limited';
const categoryOf = (candidate: Candidate) => candidate.category.split('>').at(-1)!.trim();

type LocatedCandidate = Candidate & { lat: number; lng: number };
const isLocated = (candidate: Candidate): candidate is LocatedCandidate =>
  candidate.lat !== null && candidate.lng !== null && Number.isFinite(candidate.lat) && Number.isFinite(candidate.lng);

function spot(candidate: Candidate, selectedChips: ReadonlySet<string>): Spot {
  const badges = candidate.chips.flatMap((id) => {
    const chip = getChip(id);
    return chip && selectedChips.has(id) ? [chip.label + ' 선택 반영'] : [];
  });
  if (candidate.trust) {
    badges.push(candidate.trust.summary);
    const tierLabel = tierLabelOf(candidate.trust);
    if (tierLabel) badges.push(tierLabel);
  }
  if (candidate.source === 'ai') {
    if (candidate.kakao) badges.push('지도 실시간 검증');
    else if (candidate.trust?.mapStatus === 'unverified') badges.push('지도 미검증');
    else badges.push('지도 미확인');
  } else {
    badges.push('지도 실시간 후보');
    if (candidate.localRealtime) badges.push('이 동네 실시간');
  }
  return { ...candidate, badges };
}

const PLAN_META: Record<CoursePlanId, { title: string; subtitle: string }> = {
  balanced: { title: '균형 코스', subtitle: '나간 김에 한 번에 · 도보 15분 동네 코스' },
  common: { title: 'AI 공통 중심', subtitle: '여러 AI가 함께 꼽은 곳부터' },
  discovery: { title: '취향·숨은 조합', subtitle: '덜 알려진 후보·취미 위주' },
};

type PlanContext = { balancedIds?: ReadonlySet<string> };

function buildPlan(input: CourseInput, planId: CoursePlanId, context: PlanContext = {}) {
  const { chips, seed, candidates, anchor, purpose = null } = input;
  const warnings: WarningItem[] = [];
  const appliedRules: string[] = [];
  const purposeChips = purpose?.chips ?? [];
  const required = [...new Set([
    ...chips.food, ...chips.hobby, ...chips.mood.filter((id) => id === 'walk'),
    ...(purpose?.requiredChips ?? []),
  ])];
  const selectedChips = new Set<string>([...chips.food, ...chips.hobby, ...chips.mood.filter((id) => id === 'walk')]);
  const moodChips = chips.mood.flatMap((id) => MOOD_PREFERENCES[id] ?? []);
  const moodWeight = (candidate: Candidate) => moodChips.filter((id) => candidate.chips.includes(id)).length;
  const purposeWeight = (candidate: Candidate) => purposeChips.filter((id) => candidate.chips.includes(id)).length;
  const together = chips.situation.find((id) => id === 'date' || id === 'friends');
  const situation = together ?? (chips.situation.includes('solo') ? 'solo' : undefined);
  const odd = seed % 2;
  const base = together ? 4 - odd : situation === 'solo' ? 3 - odd : 3;
  const limit = Math.min(4, Math.max(base, required.length));

  const anchorCoords = anchor && Number.isFinite(anchor.lat) && Number.isFinite(anchor.lng)
    ? { lat: anchor.lat, lng: anchor.lng } : null;
  const located = candidates.filter(isLocated);
  // Map-routed mode: coord-less AI spots stay inspectable in builder/drawer (위치 미확인) but never take a stop slot.
  const mapMode = located.length > 0;
  const selectable = mapMode ? located : candidates;

  const trustScore = (candidate: Candidate) => candidate.trust?.trustScore ?? 50;
  const surfaceCount = (candidate: Candidate) => candidate.ai?.surfaceCount ?? 0;
  const distinctDomains = (candidate: Candidate) => candidate.ai?.distinctDomains ?? 0;
  const balancedIds = context.balancedIds ?? new Set<string>();
  const hashDiff = (a: Candidate, b: Candidate) =>
    (odd ? -1 : 1) * (seededHash(a.id, seed - odd) - seededHash(b.id, seed - odd));
  // Priority 1: located AI 추천 (common → hidden) · Priority 2: located 카카오 실시간 (sourceRank 2)
  const sourceRank = (candidate: Candidate) => {
    if (candidate.source !== 'ai') return 2;
    const tier = tierOf(candidate);
    if (planId === 'discovery') return tier === 'hidden' ? 0 : 1;
    return tier === 'common' ? 0 : 1;
  };
  const makeCompare = (proximity?: (candidate: Candidate) => number) => (a: Candidate, b: Candidate): number => {
    const limitedDiff = Number(isLimited(a)) - Number(isLimited(b));
    if (limitedDiff) return limitedDiff;
    const purposeDiff = purposeWeight(b) - purposeWeight(a);
    if (purposeDiff) return purposeDiff;
    const sourceDiff = sourceRank(a) - sourceRank(b);
    if (sourceDiff) return sourceDiff;
    const score = (candidate: Candidate) => trustScore(candidate) + (proximity ? proximity(candidate) : 0);
    if (planId === 'common') {
      return surfaceCount(b) - surfaceCount(a) || distinctDomains(b) - distinctDomains(a) ||
        score(b) - score(a) || Number(b.source === 'ai') - Number(a.source === 'ai') ||
        moodWeight(b) - moodWeight(a) || hashDiff(a, b) || a.id.localeCompare(b.id);
    }
    if (planId === 'discovery') {
      return Number(balancedIds.has(a.id)) - Number(balancedIds.has(b.id)) ||
        Number(b.sector === 'hobby') - Number(a.sector === 'hobby') ||
        score(b) - score(a) || Number(b.source === 'ai') - Number(a.source === 'ai') ||
        moodWeight(b) - moodWeight(a) || hashDiff(a, b) || a.id.localeCompare(b.id);
    }
    return score(b) - score(a) || Number(b.source === 'ai') - Number(a.source === 'ai') ||
      moodWeight(b) - moodWeight(a) || hashDiff(a, b) || a.id.localeCompare(b.id);
  };
  const baseCompare = makeCompare();

  const metersFrom = (point: { lat: number; lng: number }, candidate: Candidate) =>
    haversineMeters(point, { lat: candidate.lat as number, lng: candidate.lng as number });

  const dedupe = (sorted: Candidate[]) => {
    const ids = new Set<string>();
    const kakaoIds = new Set<string>();
    const names = new Set<string>();
    return sorted.filter((candidate) => {
      const name = normalizePlaceName(candidate.name);
      if (ids.has(candidate.id) || (name && names.has(name)) || (candidate.kakao && kakaoIds.has(candidate.kakao.id))) return false;
      ids.add(candidate.id);
      if (name) names.add(name);
      if (candidate.kakao) kakaoIds.add(candidate.kakao.id);
      return true;
    });
  };

  const sortedSelectable = dedupe([...selectable].sort(baseCompare));

  // 1) Pick ONE main anchor stop: purpose/required match first, then highest-trust located AI spot near the area anchor.
  let main: Candidate | undefined;
  if (mapMode) {
    const rings = anchorCoords ? [NEAR_RADIUS_METERS, WIDE_RADIUS_METERS, 2400, Infinity] : [Infinity];
    for (const radius of rings) {
      const ring = sortedSelectable.filter((candidate) => !anchorCoords || metersFrom(anchorCoords, candidate) <= radius);
      if (!ring.length) continue;
      const safe = ring.filter((candidate) => !isLimited(candidate));
      const tierList = safe.length ? safe : ring;
      const withRequired = required.length ? tierList.filter((candidate) => required.some((id) => candidate.chips.includes(id))) : [];
      const list = [...(withRequired.length ? withRequired : tierList)].sort(baseCompare);
      main = list[0];
      if (main) break;
    }
  } else {
    main = sortedSelectable[0];
  }

  // 2) Fill the remaining stops inside 800m of the main stop (soft-expand to 1200m only when <3 located stops exist).
  const center = mapMode && main && isLocated(main) ? { lat: main.lat, lng: main.lng } : anchorCoords;
  let pool = sortedSelectable;
  let radiusUsed: number | null = null;
  if (mapMode && center) {
    let near = sortedSelectable.filter((candidate) => metersFrom(center, candidate) <= NEAR_RADIUS_METERS);
    radiusUsed = NEAR_RADIUS_METERS;
    if (near.length < 3) {
      near = sortedSelectable.filter((candidate) => metersFrom(center, candidate) <= WIDE_RADIUS_METERS);
      radiusUsed = WIDE_RADIUS_METERS;
    }
    if (!near.length && main) near = [main];
    pool = near;
  }
  const proximity = (candidate: Candidate) => mapMode && center
    ? Math.max(0, 30 * (1 - metersFrom(center, candidate) / WIDE_RADIUS_METERS))
    : 0;
  const compare = makeCompare(proximity);
  const ranked = dedupe([...pool].sort(compare));

  const picks = new Set<number>();
  if (main) {
    const mainIndex = ranked.findIndex((candidate) => candidate.id === main!.id);
    if (mainIndex >= 0) picks.add(mainIndex);
  }

  // Required chips (selected food/hobby/walk chips) always get a slot when a candidate exists.
  // The walking pool is preferred; an explicit chip whose only located spot is a bit farther still gets one slot.
  for (const chip of required) {
    if ([...picks].some((index) => ranked[index].chips.includes(chip))) continue;
    if (picks.size >= limit) break;
    const safeAvailable = ranked.some((candidate) => candidate.chips.includes(chip) && !isLimited(candidate));
    let found = ranked.findIndex((candidate, index) =>
      !picks.has(index) && candidate.chips.includes(chip) && (!safeAvailable || !isLimited(candidate)));
    if (found < 0) {
      const extra = sortedSelectable.find((candidate) =>
        candidate.chips.includes(chip) && !ranked.some((existing) => existing.id === candidate.id));
      if (extra) {
        ranked.push(extra);
        found = ranked.length - 1;
      }
    }
    if (found >= 0) picks.add(found);
  }

  const hasFoodFilter = chips.food.length > 0;
  const filler = (candidate: Candidate) => !hasFoodFilter || candidate.sector !== 'food' ||
    chips.food.some((chip) => candidate.chips.includes(chip));
  while (picks.size < limit) {
    const usedCategories = new Set([...picks].map((index) => categoryOf(ranked[index])));
    const eligible = ranked.map((candidate, index) => ({ candidate, index })).filter(({ candidate, index }) =>
      !picks.has(index) && filler(candidate));
    const safe = eligible.filter(({ candidate }) => !isLimited(candidate));
    // Limited candidates are never silently dropped: when they are the only options left, the course still fills.
    const nextPool = safe.length ? safe : eligible;
    if (!nextPool.length) break;
    // The AI 공통 plan stays tier-first (consensus over category variety); the others prefer a new category.
    const next = planId === 'common' ? nextPool[0]
      : (nextPool.find(({ candidate }) => !usedCategories.has(categoryOf(candidate))) ?? nextPool[0]);
    picks.add(next.index);
  }

  const selected = [...picks].sort((a, b) => a - b).map((index) => ranked[index]);

  if (situation) appliedRules.push(getChip(situation)!.label + ' 선택 → ' + selected.length + '곳 코스');
  if (purpose) appliedRules.push('오늘 뭐 하러 — ' + purpose.label);
  if (main) appliedRules.push('메인 앵커 — ' + main.name);
  for (const id of required) {
    const chip = getChip(id);
    if (!chip) continue;
    if (selected.some((candidate) => candidate.chips.includes(id))) {
      appliedRules.push(id === 'walk' ? chip.label + ' → 공원 1곳 포함' : chip.label + ' 선택 반영');
      continue;
    }
    const anywhere = candidates.some((candidate) => candidate.chips.includes(id));
    const inPool = ranked.some((candidate) => candidate.chips.includes(id));
    const alternative = anywhere && chip.kind === 'food'
      ? candidates.find((candidate) => candidate.sector === 'food' && !isLimited(candidate) && !filler(candidate))
      : undefined;
    const message = !anywhere ? "이 지역은 '" + chip.label + "' 후보가 없어 반영하지 못했어요"
      : !inPool ? "'" + chip.label + "' 후보가 도보 반경 밖이라 반영하지 못했어요"
        : "'" + chip.label + "' 선택을 코스 정거장 수 또는 근거 부족 후보 제한으로 반영하지 못했어요";
    warnings.push({ code: !anywhere ? 'MISSING_CATEGORY' : 'SLOT_LIMIT', message: message +
      (alternative ? ' · 인접 카테고리 ' + alternative.category + ' 후보를 확인해 보세요' : '') });
  }
  for (const id of chips.mood.filter((id) => id in MOOD_PREFERENCES)) {
    appliedRules.push(getChip(id)!.label + ' → ' + MOOD_PREFERENCES[id].map((chip) => getChip(chip)!.label).join('·') + ' 선호');
  }
  if (ranked.some((candidate, index) => isLimited(candidate) && !picks.has(index))) appliedRules.push('근거 부족 후보 제외');
  if (mapMode && radiusUsed !== null) {
    appliedRules.push('도보 ' + radiusUsed + 'm 반경 중심' + (radiusUsed > NEAR_RADIUS_METERS ? ' · 후보가 적어 1200m까지 넓힘' : ''));
  }

  const route = bestRoute(anchor, selected, (index) => categoryOf(selected[index]));
  const stops = route.order.map((index) => spot(selected[index], selectedChips));
  const scores = stops.flatMap((stop) => stop.source === 'ai' && stop.trust ? [stop.trust.trustScore] : []);
  const catalog = dedupe([...candidates].sort(baseCompare)).map((candidate) => spot(candidate, selectedChips));
  const result: CourseResult = {
    stops, legs: route.legs, totalWalkingMin: route.totalMinutes, totalMeters: route.totalMeters,
    avgTrust: scores.length ? Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length) : null,
    appliedRules, warnings, anchor, candidates: catalog,
  };
  const plan: CoursePlan = {
    id: planId, title: PLAN_META[planId].title, subtitle: PLAN_META[planId].subtitle,
    stops: result.stops, legs: result.legs, totalWalkingMin: result.totalWalkingMin, totalMeters: result.totalMeters,
    avgTrust: result.avgTrust, appliedRules: result.appliedRules, warnings: result.warnings,
  };
  return { result, plan };
}

/** Single recommended course (plan 0 = 균형 코스). Kept for backward compatibility. */
export function buildCourse(input: CourseInput): CourseResult {
  return buildPlan(input, 'balanced').result;
}

/**
 * Multi-plan course builder: 균형(balanced) + AI 공통 중심(common) + 취향·숨은 조합(discovery).
 * Plans are deduplicated by their stop-ID set; plan 0 always equals the classic buildCourse result.
 */
export function buildCoursePlans(input: CourseInput): CoursePlansResult {
  const balanced = buildPlan(input, 'balanced');
  const balancedIds = new Set(balanced.result.stops.map((stop) => stop.id));
  const plans: CoursePlan[] = [balanced.plan];
  const seen = new Set([[...balancedIds].sort().join('|')]);
  for (const planId of ['common', 'discovery'] as const) {
    if (!input.candidates.length) break;
    const built = buildPlan(input, planId, { balancedIds });
    const key = built.result.stops.map((stop) => stop.id).sort().join('|');
    if (seen.has(key)) continue;
    seen.add(key);
    plans.push(built.plan);
  }
  return { ...balanced.result, plans };
}
