import type { CoursePlan, CourseResponse, Leg, Spot, TrustTier } from '@/lib/types';
import { bestRoute } from './geo';
import { resolveTier } from './scoring';

export type CourseTab = 'plans' | 'builder' | 'limited';
export type BuilderGroup = '음식' | '카페·디저트' | '취미·활동' | '산책·공간';
export const BUILDER_GROUPS: BuilderGroup[] = ['음식', '카페·디저트', '취미·활동', '산책·공간'];
const TIER_ORDER: Record<TrustTier, number> = { common: 0, hidden: 1, limited: 2 };

/** Builder grouping: 음식 / 카페·디저트 / 취미·활동 / 산책·공간. */
export function builderGroupOf(spot: Spot): BuilderGroup {
  if (spot.sector === 'walk') return '산책·공간';
  if (spot.sector === 'hobby') return '취미·활동';
  if (spot.chips.includes('cafe') || spot.chips.includes('brunch') || /카페|디저트|베이커리/.test(spot.category)) return '카페·디저트';
  return '음식';
}

export type CourseView = {
  tab: CourseTab;
  plans: CoursePlan[];
  planIndex: number;
  /** Displayed course stops in walking order for the map and timeline. */
  stops: Spot[];
  legs: Leg[];
  totalMinutes: number;
  totalMeters: number;
  limited: Spot[];
  builder: { group: BuilderGroup; spots: Spot[] }[];
  customIds: string[];
  /** Selected custom stops in optimal walking order (live client-side bestRoute). */
  customStops: Spot[];
  customMinutes: number;
  customMeters: number;
  consensusOnly: boolean;
};

export type CourseViewState = { tab: CourseTab; planIndex: number; customIds: string[]; consensusOnly: boolean };

const categoryOf = (spot: Spot) => spot.category.split('>').at(-1)?.trim() ?? '';

/** Re-orders stops from the anchor with the same estimator the server uses (straight-line × 1.25 / 75 m·min). */
export function routeStops(anchor: CourseResponse['anchor'], stops: Spot[]): { stops: Spot[]; legs: Leg[]; totalMinutes: number; totalMeters: number } {
  const route = bestRoute(anchor, stops, (index) => categoryOf(stops[index]));
  return {
    stops: route.order.map((index) => stops[index]),
    legs: route.legs,
    totalMinutes: route.totalMinutes,
    totalMeters: route.totalMeters,
  };
}

export function limitedSpots(course: CourseResponse | null): Spot[] {
  if (!course) return [];
  return course.candidates
    .filter((spot) => resolveTier(spot.trust) === 'limited')
    .sort((a, b) => (a.trust?.trustScore ?? 0) - (b.trust?.trustScore ?? 0) || a.name.localeCompare(b.name, 'ko'));
}

export function plansOf(course: CourseResponse): CoursePlan[] {
  if (course.plans?.length) return course.plans;
  return [{
    id: 'balanced', title: '균형 코스', subtitle: '', stops: course.stops, legs: course.legs,
    totalWalkingMin: course.totalWalkingMin, totalMeters: course.totalMeters, avgTrust: course.avgTrust,
    appliedRules: course.appliedRules, warnings: course.warnings,
  }];
}

export function allSpotsOf(course: CourseResponse): Map<string, Spot> {
  const byId = new Map<string, Spot>();
  for (const spot of [...course.stops, ...course.candidates, ...plansOf(course).flatMap((plan) => plan.stops)]) {
    if (!byId.has(spot.id)) byId.set(spot.id, spot);
  }
  return byId;
}

function builderGroups(course: CourseResponse, consensusOnly: boolean): { group: BuilderGroup; spots: Spot[] }[] {
  const seen = new Set<string>();
  const candidates = course.candidates.filter((spot) => {
    if (seen.has(spot.id)) return false;
    seen.add(spot.id);
    return !consensusOnly || resolveTier(spot.trust) === 'common';
  });
  const order = (spot: Spot) => TIER_ORDER[resolveTier(spot.trust) ?? 'hidden'];
  return BUILDER_GROUPS.map((group) => ({
    group,
    spots: candidates.filter((spot) => builderGroupOf(spot) === group).sort((a, b) =>
      order(a) - order(b) || (b.trust?.trustScore ?? -1) - (a.trust?.trustScore ?? -1) ||
      (b.ai?.surfaceCount ?? 0) - (a.ai?.surfaceCount ?? 0) || a.name.localeCompare(b.name, 'ko')),
  })).filter((entry) => entry.spots.length > 0);
}

export function buildCourseView(course: CourseResponse | null, state: CourseViewState): CourseView | null {
  if (!course) return null;
  const plans = plansOf(course);
  const planIndex = Math.min(Math.max(0, state.planIndex), Math.max(0, plans.length - 1));
  const plan = plans[planIndex];
  const limited = limitedSpots(course);
  const consensus = (spot: Spot) => !state.consensusOnly || resolveTier(spot.trust) === 'common';

  // Limited tab keeps the full plan on the map; plans/builder respect the "AI 공통만" toggle.
  const planSource = state.tab === 'limited' ? plan?.stops ?? [] : (plan?.stops ?? []).filter(consensus);
  const planRoute = routeStops(course.anchor, [...planSource]);
  const byId = allSpotsOf(course);
  const customRaw = state.customIds
    .map((id) => byId.get(id))
    .filter((spot): spot is Spot => Boolean(spot))
    .filter(consensus);
  const customRoute = routeStops(course.anchor, customRaw);

  const useCustom = state.tab === 'builder';
  return {
    tab: state.tab, plans, planIndex,
    stops: useCustom ? customRoute.stops : planRoute.stops,
    legs: useCustom ? customRoute.legs : planRoute.legs,
    totalMinutes: useCustom ? customRoute.totalMinutes : planRoute.totalMinutes,
    totalMeters: useCustom ? customRoute.totalMeters : planRoute.totalMeters,
    limited, builder: builderGroups(course, state.consensusOnly),
    customIds: state.customIds, customStops: customRoute.stops,
    customMinutes: customRoute.totalMinutes, customMeters: customRoute.totalMeters,
    consensusOnly: state.consensusOnly,
  };
}
