import type { ChipsState, CoursePlan, CoursePlanId, Spot, TrustTier, WarningItem } from '@/lib/types';
import { normalizePlaceName } from '@/lib/places/matching';
import { bestRoute, haversineMeters } from './geo';
import { resolveTier, tierLabelOf } from './scoring';
import { getChip, MOOD_PREFERENCES } from './sectors';

export type Candidate = Omit<Spot, 'badges'>;
export type CourseInput = {
  region: { slug: string; name: string }; chips: ChipsState; seed: number; candidates: Candidate[];
  anchor: { name: string; lat: number; lng: number } | null;
  /** When a sub-area (e.g. 성수) is active: soft proximity preference around this point (never drops anyone). */
  proximity?: { lat: number; lng: number } | null;
};

export type CourseResult = {
  stops: Spot[]; legs: ReturnType<typeof bestRoute>['legs']; totalWalkingMin: number; totalMeters: number;
  avgTrust: number | null; appliedRules: string[]; warnings: WarningItem[];
  anchor: CourseInput['anchor']; candidates: Spot[];
};

export type CoursePlansResult = CourseResult & { plans: CoursePlan[] };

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
  if (candidate.kakao) badges.push('지도 실시간 검증');
  else if (candidate.source === 'ai') badges.push('지도 미확인');
  if (candidate.source === 'kakao') badges.push('지도 실시간 후보');
  return { ...candidate, badges };
}

type Selection = { picks: number[]; priority: number; limited: number };

function requiredSelection(candidates: Candidate[], required: string[], limit: number): number[] {
  const options = new Map<string, { mask: number; selection: Selection }>();
  options.set('0:0:0', { mask: 0, selection: { picks: [], priority: 0, limited: 0 } });
  candidates.forEach((candidate, index) => {
    const coverage = required.reduce((mask, chip, i) => candidate.chips.includes(chip) ? mask | (1 << i) : mask, 0);
    if (!coverage) return;
    for (const { mask, selection } of [...options.values()]) {
      const nextMask = mask | coverage;
      const limited = selection.limited + Number(isLimited(candidate));
      if (mask === nextMask || limited > 1 || selection.picks.length >= limit) continue;
      const picks = [...selection.picks, index];
      const priority = selection.priority + index;
      const key = nextMask + ':' + limited + ':' + picks.length;
      const current = options.get(key);
      if (!current || priority < current.selection.priority) options.set(key, { mask: nextMask, selection: { picks, priority, limited } });
    }
  });
  // Earlier chips get priority when the available candidates cannot cover every slot.
  const coverageCount = (mask: number) => required.filter((_, i) => mask & (1 << i)).length;
  const chipPriority = (mask: number) => required.reduce((order, _, i) => order * 2 + Number(Boolean(mask & (1 << i))), 0);
  return [...options.values()].sort((a, b) =>
    coverageCount(b.mask) - coverageCount(a.mask) || chipPriority(b.mask) - chipPriority(a.mask) ||
    a.selection.limited - b.selection.limited || a.selection.priority - b.selection.priority ||
    a.selection.picks.length - b.selection.picks.length,
  )[0].selection.picks;
}

const PLAN_META: Record<CoursePlanId, { title: string; subtitle: string }> = {
  balanced: { title: '균형 코스', subtitle: '취향 반영 · 근거 고른 배치' },
  common: { title: 'AI 공통 중심', subtitle: '여러 AI가 함께 꼽은 곳부터' },
  discovery: { title: '취향·숨은 조합', subtitle: '덜 알려진 후보·취미 위주' },
};

type PlanContext = { balancedIds?: ReadonlySet<string> };

function buildPlan(input: CourseInput, planId: CoursePlanId, context: PlanContext = {}) {
  const { chips, seed, candidates, anchor, proximity = null } = input;
  const warnings: WarningItem[] = [];
  const appliedRules: string[] = [];
  const required = [...new Set([...chips.food, ...chips.hobby, ...chips.mood.filter((id) => id === 'walk')])];
  const selectedChips = new Set(required);
  const moodChips = chips.mood.flatMap((id) => MOOD_PREFERENCES[id] ?? []);
  const moodWeight = (candidate: Candidate) => moodChips.filter((id) => candidate.chips.includes(id)).length;
  const together = chips.situation.find((id) => id === 'date' || id === 'friends');
  const situation = together ?? (chips.situation.includes('solo') ? 'solo' : undefined);
  const odd = seed % 2;
  const base = together ? 4 - odd : situation === 'solo' ? 3 - odd : 3;
  const limit = Math.min(4, Math.max(base, required.length));

  // Soft proximity: candidates near the active sub-area anchor get up to +30, far ones 0 (none are dropped).
  const proximityBoost = (candidate: Candidate) => {
    if (!proximity || candidate.lat === null || candidate.lng === null) return 0;
    const meters = haversineMeters(proximity, { lat: candidate.lat, lng: candidate.lng });
    return Math.max(-15, Math.min(30, 30 * (1 - meters / 1500)));
  };
  const trustScore = (candidate: Candidate) => candidate.trust?.trustScore ?? 50;
  const surfaceCount = (candidate: Candidate) => candidate.ai?.surfaceCount ?? 0;
  const distinctDomains = (candidate: Candidate) => candidate.ai?.distinctDomains ?? 0;
  const balancedIds = context.balancedIds ?? new Set<string>();
  const tierRank = (candidate: Candidate) => {
    const tier = tierOf(candidate);
    if (tier === 'limited') return 3;
    // discovery favors hidden gems; common favors AI consensus; Kakao-only spots sit in the middle.
    if (planId === 'discovery') return tier === 'hidden' ? 0 : tier === 'common' ? 1 : 2;
    return tier === 'common' ? 0 : tier === 'hidden' ? 1 : 2;
  };
  const hashDiff = (a: Candidate, b: Candidate) =>
    (odd ? -1 : 1) * (seededHash(a.id, seed - odd) - seededHash(b.id, seed - odd));

  const compare = (a: Candidate, b: Candidate): number => {
    if (planId === 'common') {
      return tierRank(a) - tierRank(b) || surfaceCount(b) - surfaceCount(a) || distinctDomains(b) - distinctDomains(a) ||
        (trustScore(b) + proximityBoost(b)) - (trustScore(a) + proximityBoost(a)) ||
        Number(b.source === 'ai') - Number(a.source === 'ai') || moodWeight(b) - moodWeight(a) ||
        hashDiff(a, b) || a.id.localeCompare(b.id);
    }
    if (planId === 'discovery') {
      return Number(balancedIds.has(a.id)) - Number(balancedIds.has(b.id)) ||
        tierRank(a) - tierRank(b) || Number(b.sector === 'hobby') - Number(a.sector === 'hobby') ||
        (trustScore(b) + proximityBoost(b)) - (trustScore(a) + proximityBoost(a)) ||
        Number(b.source === 'ai') - Number(a.source === 'ai') || moodWeight(b) - moodWeight(a) ||
        hashDiff(a, b) || a.id.localeCompare(b.id);
    }
    return Number(isLimited(a)) - Number(isLimited(b)) ||
      (trustScore(b) + proximityBoost(b)) - (trustScore(a) + proximityBoost(a)) ||
      Number(b.source === 'ai') - Number(a.source === 'ai') || moodWeight(b) - moodWeight(a) ||
      hashDiff(a, b) || a.id.localeCompare(b.id);
  };

  // Adjacent seeds alternate hash order among otherwise equivalent candidates.
  const ranked = [...candidates].sort(compare);
  const ids = new Set<string>();
  const kakaoIds = new Set<string>();
  const names = new Set<string>();
  const unique = ranked.filter((candidate) => {
    const name = normalizePlaceName(candidate.name);
    if (ids.has(candidate.id) || (name && names.has(name)) || (candidate.kakao && kakaoIds.has(candidate.kakao.id))) return false;
    ids.add(candidate.id);
    if (name) names.add(name);
    if (candidate.kakao) kakaoIds.add(candidate.kakao.id);
    return true;
  });

  const picks = new Set(requiredSelection(unique, required, limit));
  const hasFoodFilter = chips.food.length > 0;
  const filler = (candidate: Candidate) => !hasFoodFilter || candidate.sector !== 'food' ||
    chips.food.some((chip) => candidate.chips.includes(chip));
  while (picks.size < limit) {
    const usedCategories = new Set([...picks].map((index) => categoryOf(unique[index])));
    const eligible = unique.map((candidate, index) => ({ candidate, index })).filter(({ candidate, index }) =>
      !picks.has(index) && filler(candidate));
    const safe = eligible.filter(({ candidate }) => !isLimited(candidate));
    // Limited candidates are never silently dropped: when they are the only options left, the course still fills.
    const pool = safe.length ? safe : eligible;
    // The AI 공통 plan stays tier-first (consensus over category variety); the others prefer a new category.
    const next = planId === 'common' ? pool[0] : (pool.find(({ candidate }) => !usedCategories.has(categoryOf(candidate))) ?? pool[0]);
    if (!next) break;
    picks.add(next.index);
  }

  const selected = [...picks].map((index) => unique[index]);
  if (situation) appliedRules.push(getChip(situation)!.label + ' 선택 → ' + selected.length + '곳 코스');
  for (const id of required) {
    const chip = getChip(id);
    if (!chip) continue;
    if (selected.some((candidate) => candidate.chips.includes(id))) {
      appliedRules.push(id === 'walk' ? chip.label + ' → 공원 1곳 포함' : chip.label + ' 선택 반영');
      continue;
    }
    const missing = !unique.some((candidate) => candidate.chips.includes(id));
    const alternative = missing && chip.kind === 'food' &&
      unique.find((candidate) => candidate.sector === 'food' && !isLimited(candidate) && !filler(candidate));
    const message = missing ? "이 지역은 '" + chip.label + "' 후보가 없어 반영하지 못했어요"
      : "'" + chip.label + "' 선택을 코스 정거장 수 또는 근거 부족 후보 제한으로 반영하지 못했어요";
    warnings.push({ code: missing ? 'MISSING_CATEGORY' : 'SLOT_LIMIT', message: message +
      (alternative ? ' · 인접 카테고리 ' + alternative.category + ' 후보를 확인해 보세요' : '') });
  }
  for (const id of chips.mood.filter((id) => id in MOOD_PREFERENCES)) {
    appliedRules.push(getChip(id)!.label + ' → ' + MOOD_PREFERENCES[id].map((chip) => getChip(chip)!.label).join('·') + ' 선호');
  }
  if (unique.some((candidate, index) => isLimited(candidate) && !picks.has(index))) appliedRules.push('근거 부족 후보 제외');

  const route = bestRoute(anchor, selected, (index) => categoryOf(selected[index]));
  const stops = route.order.map((index) => spot(selected[index], selectedChips));
  const scores = stops.flatMap((stop) => stop.source === 'ai' && stop.trust ? [stop.trust.trustScore] : []);
  const result: CourseResult = {
    stops, legs: route.legs, totalWalkingMin: route.totalMinutes, totalMeters: route.totalMeters,
    avgTrust: scores.length ? Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length) : null,
    appliedRules, warnings, anchor, candidates: unique.map((candidate) => spot(candidate, selectedChips)),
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
