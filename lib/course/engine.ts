import type { ChipsState, Spot, WarningItem } from '@/lib/types';
import { normalizePlaceName } from '@/lib/places/matching';
import { bestRoute } from './geo';
import { getChip, MOOD_PREFERENCES } from './sectors';

export type Candidate = Omit<Spot, 'badges'>;
export type CourseInput = {
  region: { slug: string; name: string }; chips: ChipsState; seed: number; candidates: Candidate[];
  anchor: { name: string; lat: number; lng: number } | null;
};

function seededHash(id: string, seed: number): number {
  let hash = 2166136261;
  for (const character of id + ':' + seed) {
    hash = Math.imul(hash ^ character.codePointAt(0)!, 16777619);
  }
  return hash >>> 0;
}

const isHype = (candidate: Candidate) => (candidate.trust?.trustScore ?? 50) < 50;
const categoryOf = (candidate: Candidate) => candidate.category.split('>').at(-1)!.trim();

function spot(candidate: Candidate, selectedChips: ReadonlySet<string>): Spot {
  const badges = candidate.chips.flatMap((id) => {
    const chip = getChip(id);
    return chip && selectedChips.has(id) ? [chip.label + ' 선택 반영'] : [];
  });
  if (candidate.trust) badges.push(candidate.trust.summary);
  if (candidate.kakao) badges.push('지도 실시간 검증');
  else if (candidate.source === 'ai') badges.push('지도 미확인');
  if (isHype(candidate)) badges.push('허수 주의');
  if (candidate.source === 'kakao') badges.push('지도 실시간 후보');
  return { ...candidate, badges };
}

type Selection = { picks: number[]; priority: number; hype: number };

function requiredSelection(candidates: Candidate[], required: string[], limit: number): number[] {
  const options = new Map<string, { mask: number; selection: Selection }>();
  options.set('0:0:0', { mask: 0, selection: { picks: [], priority: 0, hype: 0 } });
  candidates.forEach((candidate, index) => {
    const coverage = required.reduce((mask, chip, i) => candidate.chips.includes(chip) ? mask | (1 << i) : mask, 0);
    if (!coverage) return;
    for (const { mask, selection } of [...options.values()]) {
      const nextMask = mask | coverage;
      const hype = selection.hype + Number(isHype(candidate));
      if (mask === nextMask || hype > 1 || selection.picks.length >= limit) continue;
      const picks = [...selection.picks, index];
      const priority = selection.priority + index;
      const key = nextMask + ':' + hype + ':' + picks.length;
      const current = options.get(key);
      if (!current || priority < current.selection.priority) options.set(key, { mask: nextMask, selection: { picks, priority, hype } });
    }
  });
  // Earlier chips get priority when the available candidates cannot cover every slot.
  const coverageCount = (mask: number) => required.filter((_, i) => mask & (1 << i)).length;
  const chipPriority = (mask: number) => required.reduce((order, _, i) => order * 2 + Number(Boolean(mask & (1 << i))), 0);
  return [...options.values()].sort((a, b) =>
    coverageCount(b.mask) - coverageCount(a.mask) || chipPriority(b.mask) - chipPriority(a.mask) ||
    a.selection.hype - b.selection.hype || a.selection.priority - b.selection.priority ||
    a.selection.picks.length - b.selection.picks.length,
  )[0].selection.picks;
}

export function buildCourse({ chips, seed, candidates, anchor }: CourseInput) {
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

  // Adjacent seeds alternate hash order among otherwise equivalent candidates.
  const ranked = [...candidates].sort((a, b) =>
    Number(isHype(a)) - Number(isHype(b)) ||
    (b.trust?.trustScore ?? 50) - (a.trust?.trustScore ?? 50) ||
    Number(b.source === 'ai') - Number(a.source === 'ai') || moodWeight(b) - moodWeight(a) ||
    (odd ? -1 : 1) * (seededHash(a.id, seed - odd) - seededHash(b.id, seed - odd)) ||
    a.id.localeCompare(b.id),
  );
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
    const chosen = [...picks].map((index) => unique[index]);
    const usedCategories = new Set(chosen.map(categoryOf));
    const eligible = unique.map((candidate, index) => ({ candidate, index })).filter(({ candidate, index }) =>
      !picks.has(index) && filler(candidate) && (!isHype(candidate) || !chosen.some(isHype)));
    const safe = eligible.filter(({ candidate }) => !isHype(candidate));
    const pool = safe.length ? safe : eligible;
    const next = pool.find(({ candidate }) => !usedCategories.has(categoryOf(candidate))) ?? pool[0];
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
      unique.find((candidate) => candidate.sector === 'food' && !isHype(candidate) && !filler(candidate));
    const message = missing ? "이 지역은 '" + chip.label + "' 후보가 없어 반영하지 못했어요"
      : "'" + chip.label + "' 선택을 코스 정거장 수 또는 허수 주의 제한으로 반영하지 못했어요";
    warnings.push({ code: missing ? 'MISSING_CATEGORY' : 'SLOT_LIMIT', message: message +
      (alternative ? ' · 인접 카테고리 ' + alternative.category + ' 후보를 확인해 보세요' : '') });
  }
  for (const id of chips.mood.filter((id) => id in MOOD_PREFERENCES)) {
    appliedRules.push(getChip(id)!.label + ' → ' + MOOD_PREFERENCES[id].map((chip) => getChip(chip)!.label).join('·') + ' 선호');
  }
  if (unique.some((candidate, index) => isHype(candidate) && !picks.has(index))) appliedRules.push('허수 주의 후보 제외');

  const route = bestRoute(anchor, selected, (index) => categoryOf(selected[index]));
  const stops = route.order.map((index) => spot(selected[index], selectedChips));
  const scores = stops.flatMap((stop) => stop.source === 'ai' && stop.trust ? [stop.trust.trustScore] : []);
  return {
    stops, legs: route.legs, totalWalkingMin: route.totalMinutes, totalMeters: route.totalMeters,
    avgTrust: scores.length ? Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length) : null,
    appliedRules, warnings, anchor, candidates: unique.map((candidate) => spot(candidate, selectedChips)),
  };
}
