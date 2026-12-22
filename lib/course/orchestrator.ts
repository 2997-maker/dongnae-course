import 'server-only';
import { isGenrankConfigured, isKakaoLocalConfigured } from '@/lib/config';
import { GenrankError } from '@/lib/genrank/client';
import { getQuotaState } from '@/lib/genrank/quota';
import type { GenrankCitation, GenrankQuestionResult } from '@/lib/genrank/schema';
import { getQuestionResult, getRegions, getRuns } from '@/lib/genrank/service';
import { isValidRegionSlug } from '@/lib/genrank/slug';
import { kakaoCategorySearch, kakaoKeywordSearch } from '@/lib/places/kakaoLocal';
import { KakaoError } from '@/lib/places/kakaoSchemas';
import { matchKakaoPlace, normalizePlaceName } from '@/lib/places/matching';
import type { AiCitation, AiEvidence, AiMatrixCell, ChipsState, CourseResponse, KakaoPlace, WarningItem } from '@/lib/types';
import {
  ADMIN_SUFFIX, addressMatchesRegion, baseAnchorQueries, canTryDongOffice, canTryStation, dongQuery, guardMetersFor,
  isDongOffice, isJunkAnchor, isPublicOffice, isScheduledPlace, isStation, pickOffice, stationQuery,
} from './anchors';
import { buildCoursePlans, NEAR_RADIUS_METERS, WIDE_RADIUS_METERS, type Candidate } from './engine';
import { haversineMeters } from './geo';
import { subareasOf } from './regions';
import { scoreTrust, type TrustInput } from './scoring';
import { chipMatchesText, getChip, getPurpose, parseChipParam, SECTORS, type ChipDef, type PurposeDef } from './sectors';

const leafCategories: Record<string, string> = {
  'places-cafes': '카페·디저트',
  'places-dining': '음식점',
  'places-dining-korean': '한식',
  'places-dining-chinese': '중식',
  'places-dining-japanese': '일식',
  'places-dining-western': '양식',
  'places-study-cafes': '스터디카페',
  'places-campsites': '캠핑장',
  'places-golf-courses': '골프장',
  'services-beauty-spa': '스파·마사지',
  'services-beauty-hair': '헤어',
  'services-beauty-nails': '네일',
  'services-fitness-gyms': '헬스',
  'services-fitness-yoga': '요가',
  'services-events-florists': '꽃집',
  'services-events-photography': '사진관',
};
const leafCategory = (leaf: string) => leafCategories[leaf] ??
  (leaf.startsWith('places-dining') ? '음식점' : leaf.startsWith('services-') ? '서비스' : '장소');

/** The chip each GenRank leaf feeds primarily (so drafts answer the selected chip even when the name lacks keywords). */
const leafPrimaryChips: Record<string, string[]> = {
  'places-cafes': ['cafe'],
  'places-dining-korean': ['korean'],
  'places-dining-chinese': ['chinese'],
  'places-dining-japanese': ['japanese'],
  'places-dining-western': ['pasta'],
  'places-study-cafes': ['study'],
  'places-campsites': ['camping'],
  'places-golf-courses': ['golf'],
  'services-beauty-spa': ['spa'],
  'services-beauty-hair': ['hair'],
  'services-beauty-nails': ['nail'],
  'services-fitness-gyms': ['fitness'],
  'services-fitness-yoga': ['fitness'],
  'services-events-florists': ['flower'],
  'services-events-photography': ['photo'],
};

const foodChips = SECTORS.find(({ key }) => key === 'food')!.chips;
const hobbyChips = SECTORS.find(({ key }) => key === 'hobby')!.chips;
const placeChips = SECTORS.flatMap(({ chips }) => chips).filter((chip) => chip.matchCategories.length);

const MAX_LEAF_FETCHES = 4;
const MAX_KAKAO_ATTEMPTS = 32;
const KAKAO_CHIP_CAP = 12;

export class CourseError extends Error {
  constructor(public code: string, public status: number, message: string) {
    super(message);
    this.name = 'CourseError';
  }
}

type CourseParams = Partial<Record<keyof ChipsState | 'region' | 'subarea' | 'purpose', string>> & { seed?: string | number };

type Draft = {
  ai: AiEvidence;
  name: string;
  chipIds: Set<string>;
  expectedCategories: Set<string>;
  sector: 'food' | 'hobby';
  trust: TrustInput;
  kakao: KakaoPlace | null;
};

type AreaContext = { slug: string; name: string; parentName: string | null; subarea: string | null };

const dateValue = (value: string | null | undefined) => value && Number.isFinite(Date.parse(value)) ? value : null;
const latest = (values: (string | null | undefined)[]) =>
  values.map(dateValue).filter((value): value is string => value !== null).sort((a, b) => Date.parse(b) - Date.parse(a))[0] ?? null;
const updatedAt = ({ meta }: GenrankQuestionResult) => dateValue(meta.measured_at) ?? dateValue(meta.generated_at);
const mean = (values: number[]) => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
const matchedChips = (text: string) => placeChips.filter((chip) => chipMatchesText(chip, text)).map((chip) => chip.id);
function safeExcerpt(value: string | null): string {
  const text = Array.from(value ?? '', (character) => {
    const code = character.codePointAt(0)!;
    return code < 32 || (code >= 127 && code <= 159) ? ' ' : character;
  }).join('').trim();
  return Array.from(text).slice(0, 260).join('');
}

function safeCitations(citations: GenrankCitation[]): GenrankCitation[] {
  return citations.flatMap((citation) => {
    try {
      const url = new URL(citation.url);
      const domain = citation.domain.toLowerCase().trim();
      return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password && domain
        ? [{ ...citation, domain }] : [];
    } catch {
      return [];
    }
  });
}

function extractDrafts(leaf: string, data: GenrankQuestionResult): Draft[] {
  const panel = new Map(data.models.map((model) => [model.model_id, model]));
  const responses = new Map(data.responses.filter((response) => panel.has(response.model_id)).map((response) => [
    response.model_id, { ...response, citations: safeCitations(response.citations) },
  ]));
  const names = new Map(data.entities.map(({ id, name }) => [id, name]));
  const mentions = new Map<string, Map<string, number | null>>();
  for (const [modelId, response] of responses) {
    for (const entity of response.entities.filter(({ role }) => role === 'answer')) {
      if (!names.has(entity.id)) names.set(entity.id, entity.name);
      let entityMentions = mentions.get(entity.id);
      if (!entityMentions) {
        entityMentions = new Map();
        mentions.set(entity.id, entityMentions);
      }
      const oldRank = entityMentions.get(modelId);
      if (oldRank == null || (entity.rank !== null && entity.rank < oldRank)) entityMentions.set(modelId, entity.rank);
    }
  }
  const activeCells = (data.cells_4w?.cells ?? []).filter((cell) => panel.has(cell.model_id));
  const category = leafCategory(leaf);
  const primaryChips = leafPrimaryChips[leaf] ?? [];

  return [...mentions].map(([entityId, entityMentions]) => {
    const name = names.get(entityId)!;
    const chips = [...new Set([...primaryChips, ...matchedChips(name + ' ' + category)])];
    const expectedCategories = new Set(chips.flatMap((id) => getChip(id)?.matchCategories ?? []));
    const sector: Draft['sector'] = chips.some((id) => getChip(id)?.kind === 'hobby') ? 'hobby' : 'food';
    if (leaf === 'places-dining') {
      expectedCategories.clear();
      for (const word of ['음식점', '일식', '한식', '중식', '양식', '분식', '패스트푸드']) expectedCategories.add(word);
    }

    const citations = new Map<string, { citation: AiCitation; urls: Set<string> }>();
    const matrix: AiMatrixCell[] = [...panel.values()].map((model) => {
      const response = responses.get(model.model_id);
      const mentioned = entityMentions.has(model.model_id);
      const entries = response?.citations ?? [];
      if (mentioned) {
        for (const citation of entries) {
          let domain = citations.get(citation.domain);
          if (!domain) {
            domain = { citation: { ...citation, models: [] }, urls: new Set() };
            citations.set(citation.domain, domain);
          }
          domain.urls.add(citation.url);
          if (!domain.citation.models.includes(model.model_id)) domain.citation.models.push(model.model_id);
        }
      }
      return {
        modelId: model.model_id, name: model.name, provider: model.provider, mentioned,
        rank: entityMentions.get(model.model_id) ?? null, citationCount: entries.length,
        excerpt: safeExcerpt(response?.response_text ?? null), citations: entries,
      };
    });
    const domains = [...citations.values()].sort((a, b) => b.urls.size - a.urls.size);
    const citationCount = domains.reduce((sum, domain) => sum + domain.urls.size, 0);
    const top = domains[0];
    const topDomainShare = top ? top.urls.size / citationCount : null;

    const cells = activeCells.filter((cell) => cell.entity_id === entityId);
    const cellRanks = cells.flatMap((cell) => cell.mean_rank === null ? [] : [cell.mean_rank]);
    const trials = cells.reduce((sum, cell) => sum + cell.trials, 0);
    const inclusionRate4w = trials ? cells.reduce((sum, cell) => sum + cell.mentions, 0) / trials : null;
    const weeksMentioned = inclusionRate4w === null ? null : Math.round(inclusionRate4w * 4);
    const cellAverage = mean(cellRanks);
    const rankSpread = cellRanks.length >= 2 && cellAverage !== null
      ? Math.sqrt(mean(cellRanks.map((rank) => (rank - cellAverage) ** 2))!) : null;
    const ranks = [...entityMentions.values()].filter((rank): rank is number => rank !== null);
    const ai: AiEvidence = {
      leaf, entityId, question: data.question.text, surfaceCount: entityMentions.size, panelSize: panel.size,
      rank: ranks.length ? Math.min(...ranks) : null, meanRank: mean(ranks) ?? cellAverage,
      distinctDomains: citations.size, topDomainShare, citations: domains.map(({ citation }) => citation),
      weeks: data.cells_4w ? {
        from: data.cells_4w.from_week, to: data.cells_4w.to_week,
        cells: cells.map((cell) => ({
          modelId: cell.model_id, name: panel.get(cell.model_id)!.name, mentions: cell.mentions,
          trials: cell.trials, meanRank: cell.mean_rank,
        })),
      } : null,
      matrix, updatedAt: updatedAt(data),
    };
    return {
      ai, name, chipIds: new Set(chips), expectedCategories, sector, kakao: null,
      trust: {
        surfaceCount: ai.surfaceCount, panelSize: ai.panelSize, meanRank: ai.meanRank,
        surfaceNames: matrix.filter((entry) => entry.mentioned).map((entry) => entry.name),
        distinctDomains: ai.distinctDomains, topDomainShare, topDomainType: top?.citation.type,
        topDomainDomain: top?.citation.domain, citationDomains: ai.citations.map((citation) => citation.domain),
        rankSpread, weeksMentioned, inclusionRate4w, kakaoMatched: null,
      },
    };
  });
}

function mergeDrafts(drafts: Draft[]): Draft[] {
  const byEntity = new Map<string, Draft>();
  for (const next of drafts) {
    const previous = byEntity.get(next.ai.entityId);
    if (!previous) {
      byEntity.set(next.ai.entityId, next);
      continue;
    }
    const richer = next.ai.surfaceCount > previous.ai.surfaceCount ||
      (next.ai.surfaceCount === previous.ai.surfaceCount && next.ai.distinctDomains > previous.ai.distinctDomains)
      ? next : previous;
    byEntity.set(next.ai.entityId, {
      ...richer,
      chipIds: new Set([...previous.chipIds, ...next.chipIds]),
      expectedCategories: new Set([...previous.expectedCategories, ...next.expectedCategories]),
    });
  }
  return [...byEntity.values()].sort((a, b) =>
    b.ai.surfaceCount - a.ai.surfaceCount || b.ai.distinctDomains - a.ai.distinctDomains ||
    (a.ai.rank ?? Infinity) - (b.ai.rank ?? Infinity) || a.ai.entityId.localeCompare(b.ai.entityId),
  );
}

function toAiCandidate(draft: Draft): Candidate {
  const { ai, kakao } = draft;
  const category = kakao?.category || leafCategory(ai.leaf);
  const chips = [...new Set([...draft.chipIds, ...matchedChips(draft.name + ' ' + category)])];
  const sector = chips.some((id) => getChip(id)?.kind === 'hobby') ? 'hobby' : draft.sector;
  return {
    id: ai.entityId, name: draft.name, category, source: 'ai', sector,
    chips,
    lat: kakao?.lat ?? null, lng: kakao?.lng ?? null, ai, kakao, trust: scoreTrust(draft.trust),
  };
}

function chipCandidates(
  chips: { chip: ChipDef; places: KakaoPlace[] }[],
  drafts: Draft[],
): Candidate[] {
  const aiIds = new Set(drafts.flatMap(({ kakao }) => kakao ? [kakao.id] : []));
  const byKakaoId = new Map<string, Candidate>();
  for (const { chip, places } of chips) {
    const matching = places.filter((place) => chipMatchesText(chip, place.name + ' ' + place.category));
    for (const kakao of matching.filter((place) => !aiIds.has(place.id)).slice(0, KAKAO_CHIP_CAP)) {
      const previous = byKakaoId.get(kakao.id);
      const sector = chip.kind === 'rule' ? 'walk' : chip.kind;
      if (previous) {
        if (!previous.chips.includes(chip.id)) previous.chips.push(chip.id);
      } else {
        byKakaoId.set(kakao.id, {
          id: 'kakao:' + kakao.id, name: kakao.name, category: kakao.category, sector, source: 'kakao',
          chips: [...new Set([chip.id, ...matchedChips(kakao.name + ' ' + kakao.category)])],
          kakao, ai: null, trust: null, lat: kakao.lat, lng: kakao.lng,
        });
      }
    }
  }
  return [...byKakaoId.values()];
}

/** Kakao realtime places fetched around the anchor to fill the walking radius — honestly marked `이 동네 실시간`. */
function supplementCandidates(places: KakaoPlace[], drafts: Draft[], takenKakaoIds: string[]): Candidate[] {
  const aiKakaoIds = new Set(drafts.flatMap(({ kakao }) => kakao ? [kakao.id] : []));
  const aiNames = new Set(drafts.map(({ name }) => normalizePlaceName(name)));
  const taken = new Set(takenKakaoIds);
  const byKakaoId = new Map<string, Candidate>();
  for (const kakao of places) {
    if (aiKakaoIds.has(kakao.id) || taken.has(kakao.id) || byKakaoId.has(kakao.id)) continue;
    if (aiNames.has(normalizePlaceName(kakao.name))) continue;
    if (/(유흥|성인|노래방|카지노|도박|모텔)/.test(kakao.category)) continue;
    const chips = [...new Set(matchedChips(kakao.name + ' ' + kakao.category))];
    if (!chips.length && kakao.categoryGroupCode === 'CE7') chips.push('cafe');
    const sector: Candidate['sector'] = chips.some((id) => getChip(id)?.kind === 'hobby') ? 'hobby'
      : chips.includes('walk') ? 'walk' : 'food';
    byKakaoId.set(kakao.id, {
      id: 'kakao:' + kakao.id, name: kakao.name, category: kakao.category, sector, source: 'kakao',
      chips, kakao, ai: null, trust: null, lat: kakao.lat, lng: kakao.lng, localRealtime: true,
    });
  }
  return [...byKakaoId.values()];
}

type Near = { x: number; y: number; radius: number };

type EnrichResult = {
  candidates: Candidate[];
  anchor: { name: string; lat: number; lng: number } | null;
  localNote: string | null;
};

async function enrichWithKakao(input: {
  area: AreaContext;
  drafts: Draft[];
  selected: ChipDef[];
  purpose: PurposeDef | null;
  warnings: WarningItem[];
}): Promise<EnrichResult> {
  const { area, drafts, selected, purpose, warnings } = input;
  const { name, parentName, subarea } = area;
  let attempts = 0;
  let failures = 0;
  const remaining = () => MAX_KAKAO_ATTEMPTS - attempts;
  const takeAttempt = () => attempts < MAX_KAKAO_ATTEMPTS && ++attempts > 0;
  const options = { takeAttempt };
  const search = async (load: () => Promise<KakaoPlace[]>): Promise<KakaoPlace[] | null> => {
    try {
      return await load();
    } catch (error) {
      if (!(error instanceof KakaoError && error.code === 'BUDGET')) failures++;
      return null;
    }
  };
  const keyword = (query: string, near?: Near) =>
    search(() => kakaoKeywordSearch(near ? { query, x: near.x, y: near.y, radius: near.radius } : { query }, options));
  const category = (code: string, near: Near) =>
    search(() => kakaoCategorySearch({ code, x: near.x, y: near.y, radius: near.radius }, options));

  // ---------- 1) Normalized base anchor (gu/city office; parent-scoped, no scheduled/preview city halls) ----------
  let baseAnchor: KakaoPlace | null = null;
  for (const query of baseAnchorQueries(name, parentName)) {
    if (baseAnchor || remaining() <= 0) break;
    const places = await keyword(query);
    const valid = (places ?? []).filter((place) =>
      !isScheduledPlace(place) && isPublicOffice(place) && addressMatchesRegion(place, name, parentName));
    baseAnchor = pickOffice(valid);
  }

  // ---------- 2) Neighborhood subarea anchor: subway station → 동 주민센터/행정복지센터 → filtered area POI ----------
  let subAnchor: KakaoPlace | null = null;
  if (subarea) {
    if (canTryStation(subarea) && remaining() > 0) {
      const places = await keyword([parentName, name, stationQuery(subarea)].filter(Boolean).join(' '));
      subAnchor = (places ?? []).find((place) =>
        isStation(place) && !isScheduledPlace(place) && addressMatchesRegion(place, name, parentName)) ?? null;
    }
    if (!subAnchor && canTryDongOffice(subarea) && remaining() > 0) {
      const places = await keyword(`${name} ${dongQuery(subarea)} 주민센터`);
      subAnchor = (places ?? []).find((place) =>
        isDongOffice(place) && addressMatchesRegion(place, name, parentName)) ?? null;
    }
    if (!subAnchor && remaining() > 0) {
      const places = await keyword([parentName, name, subarea].filter(Boolean).join(' '));
      const valid = (places ?? []).filter((place) =>
        !isScheduledPlace(place) && addressMatchesRegion(place, name, parentName));
      subAnchor = valid.find((place) => isStation(place) || isPublicOffice(place))
        ?? valid.find((place) => !isJunkAnchor(place)) ?? null;
    }
  }
  const anchorPlace = subAnchor ?? baseAnchor;
  const anchorPoint = anchorPlace ? { lat: anchorPlace.lat, lng: anchorPlace.lng } : null;
  const guardMeters = guardMetersFor(parentName);
  const nearOf = (place: KakaoPlace, radius: number): Near => ({ x: place.lng, y: place.lat, radius });

  // ---------- 3) AI candidate verification: region-scoped query (`{parent} {region}`) + distance guard ----------
  const explicitQueryChips = [...selected].slice(0, 4);
  const purposeQueryChips = purpose
    ? purpose.kakaoChipIds.map((id) => getChip(id)).filter((chip): chip is ChipDef =>
      Boolean(chip) && !explicitQueryChips.some((picked) => picked.id === chip!.id)).slice(0, 3)
    : [];
  const chipQueryCount = explicitQueryChips.length + purposeQueryChips.length;
  const reserveForLater = 3 /* local supplement */ + chipQueryCount + Math.min(2, chipQueryCount);
  const verificationLimit = Math.min(14, Math.max(0, remaining() - Math.max(3, reserveForLater)));
  const regionQuery = parentName ? `${parentName} ${name}` : name;
  const verificationNear = anchorPlace ? nearOf(anchorPlace, guardMeters) : undefined;
  const relevance = (draft: Draft) => {
    const purposeHit = purpose && purpose.chips.some((id) => draft.chipIds.has(id)) ? 1_000_000 : 0;
    const selectedHit = selected.some((chip) => draft.chipIds.has(chip.id)) ? 100_000 : 0;
    return purposeHit + selectedHit + draft.ai.surfaceCount * 100 + draft.ai.distinctDomains;
  };
  const seenNames = new Set<string>();
  const verifyQueue = [...drafts]
    .map((draft, index) => ({ draft, index, score: relevance(draft) }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map(({ draft }) => draft)
    .filter((draft) => {
      const key = normalizePlaceName(draft.name);
      if (!key || seenNames.has(key)) return false;
      seenNames.add(key);
      return true;
    })
    .slice(0, verificationLimit);
  await Promise.all(verifyQueue.map(async (draft) => {
    const places = await keyword(`${draft.name} ${regionQuery}`, verificationNear);
    // No response (budget/failure) keeps kakaoMatched === null → the place is labelled `지도 미검증`, not hidden as verified.
    if (!places) return;
    const local = places.filter((place) =>
      (!anchorPoint || haversineMeters(anchorPoint, { lat: place.lat, lng: place.lng }) <= guardMeters) &&
      addressMatchesRegion(place, name, parentName));
    const match = matchKakaoPlace(draft.name, local, { expectedCategories: [...draft.expectedCategories] });
    draft.kakao = match?.place ?? null;
    Object.assign(draft.trust, {
      kakaoMatched: Boolean(match), kakaoMatchedName: match?.place.name,
      kakaoNameSimilarity: match?.similarity, kakaoCategoryMatch: match?.categoryMatch,
    });
  }));

  // ---------- 4) Subarea / sparse-radius Kakao realtime supplement around the anchor ----------
  const nearbyLocatedAi = (radius: number) => anchorPoint
    ? drafts.filter((draft) => draft.kakao && haversineMeters(anchorPoint, draft.kakao) <= radius).length
    : 0;
  const needsSupplement = Boolean(subarea) || nearbyLocatedAi(WIDE_RADIUS_METERS) < 3;
  let supplementPlaces: KakaoPlace[] = [];
  if (needsSupplement) {
    if (anchorPlace) {
      const near800 = nearOf(anchorPlace, NEAR_RADIUS_METERS);
      const food = await category('FD6', near800) ?? [];
      const cafe = await category('CE7', near800) ?? [];
      supplementPlaces = [...food, ...cafe];
      if (supplementPlaces.length < 5 && remaining() > 0) {
        supplementPlaces = [...supplementPlaces, ...(await keyword(`${subarea ?? name} 맛집`, near800) ?? [])];
      }
    } else if (remaining() > 0) {
      const label = subarea ?? name;
      supplementPlaces = [...(await keyword(`${label} 맛집`) ?? [])];
      if (remaining() > 0) supplementPlaces = [...supplementPlaces, ...(await keyword(`${label} 카페`) ?? [])];
    }
  }

  // ---------- 5) Chip + purpose Kakao queries, scoped around the anchor when it exists ----------
  const byChip: { chip: ChipDef; places: KakaoPlace[] }[] = [];
  const queryArea = subarea ?? name;
  const chipNear = anchorPlace ? nearOf(anchorPlace, 1600) : undefined;
  for (const chip of [...explicitQueryChips, ...purposeQueryChips]) {
    if (remaining() <= 0) break;
    const template = chip.kakaoQueries?.[0];
    if (template) {
      const query = template.replace('{region}', queryArea);
      let places = await keyword(query, chipNear) ?? [];
      const hasMatch = places.some((place) => chipMatchesText(chip, place.name + ' ' + place.category));
      if (!hasMatch && remaining() > 0) {
        const fallback = chip.kakaoQueries?.[1];
        if (fallback) {
          places = [...places, ...(await keyword(fallback.replace('{region}', queryArea), chipNear) ?? [])];
        } else if (chip.kakaoCategoryCode && anchorPlace) {
          places = [...places, ...(await category(chip.kakaoCategoryCode, nearOf(anchorPlace, 2500)) ?? [])];
        }
      }
      byChip.push({ chip, places });
    } else if (chip.kakaoCategoryCode && anchorPlace) {
      byChip.push({ chip, places: await category(chip.kakaoCategoryCode, nearOf(anchorPlace, 2500)) ?? [] });
    }
  }

  const aiCandidates = drafts.map(toAiCandidate);
  const chipCands = chipCandidates(byChip, drafts);
  const localCands = supplementCandidates(supplementPlaces, drafts,
    chipCands.flatMap((candidate) => candidate.kakao ? [candidate.kakao.id] : []));
  const candidates = [...aiCandidates, ...chipCands, ...localCands];

  const origin = anchorPlace ?? drafts.find((draft) => draft.kakao)?.kakao ?? candidates[0]?.kakao ?? null;
  const regionLabel = parentName && !subarea ? `${parentName.replace(ADMIN_SUFFIX, '')} ${name}` : name;
  const localNote = localCands.length
    ? (subarea
      ? `${name} AI 추천은 상권에 집중돼 있어 ${subarea} 반경 내 지도 실시간 장소를 함께 묶었어요`
      : `${regionLabel} AI 추천 반경에 장소가 적어 가까운 지도 실시간 장소를 함께 묶었어요`)
    : null;
  if (failures) warnings.push({ code: 'KAKAO_PARTIAL_FAILURE', message: '카카오 실시간 확인 일부 실패 (' + failures + '건)' });
  return {
    candidates,
    anchor: origin ? { name: origin.name, lat: origin.lat, lng: origin.lng } : null,
    localNote,
  };
}

export async function getCourse(params: CourseParams): Promise<CourseResponse> {
  const slug = params.region ?? '';
  if (!isValidRegionSlug(slug)) throw new CourseError('INVALID_REGION', 400, '지역 슬러그 형식이 올바르지 않습니다');
  const rawSeed = String(params.seed ?? '0');
  if (!/^\d{1,3}$/.test(rawSeed)) throw new CourseError('INVALID_SEED', 400, '시드는 0~999 정수여야 합니다');
  const seed = Number(rawSeed);
  const chips: ChipsState = {
    situation: parseChipParam(params.situation, 'situation'), food: parseChipParam(params.food, 'food'),
    hobby: parseChipParam(params.hobby, 'hobby'), mood: parseChipParam(params.mood, 'mood'),
  };
  const purpose = getPurpose(typeof params.purpose === 'string' ? params.purpose.trim() : null) ?? null;

  if (!isGenrankConfigured()) throw new GenrankError('NOT_CONFIGURED', 503);
  const catalog = await getRegions();
  const selectedRegion = catalog.data.regions.find((region) => region.slug === slug);
  if (!selectedRegion) throw new CourseError('UNKNOWN_REGION', 404, 'GenRank 지역 목록에서 해당 지역을 찾을 수 없습니다');
  const { name_ko: name } = selectedRegion;
  const parentName = catalog.data.regions.find((region) => region.id === selectedRegion.parent_id)?.name_ko ?? null;
  const region = { slug, name, parentName, hasLeaves: selectedRegion.leaves.length > 0 };
  // Sub-area chips come from the region's own aliases (e.g. 성동구 → 성수·왕십리·옥수·금호); anything else is ignored.
  const subareaOptions = subareasOf(selectedRegion);
  const requestedSubarea = typeof params.subarea === 'string' ? params.subarea.trim() : '';
  const subarea = requestedSubarea && subareaOptions.includes(requestedSubarea) ? requestedSubarea : null;
  const warnings: WarningItem[] = [];
  const leaves = new Set(selectedRegion.leaves.map(({ key }) => key));
  const selectedFood = foodChips.filter(({ id }) => chips.food.includes(id));
  const selectedHobby = hobbyChips.filter(({ id }) => chips.hobby.includes(id));
  const relevant: string[] = [];
  const pushLeaf = (leaf: string | undefined) => {
    if (leaf && leaves.has(leaf) && !relevant.includes(leaf)) relevant.push(leaf);
  };
  if (selectedFood.length || selectedHobby.length) {
    for (const chip of [...selectedFood, ...selectedHobby]) {
      const leaf = chip.genrankLeaves?.find((key) => leaves.has(key));
      if (leaf) pushLeaf(leaf);
      else if (chip.dataSource === 'genrank') {
        warnings.push({ code: 'NO_AI_LEAF', message: chip.label + ' 지역 AI 지수가 없어 지도 실시간 후보를 사용해요' });
      }
    }
  }
  if (purpose) {
    const purposeLeaves = purpose.leaves.filter((key) => leaves.has(key));
    for (const leaf of purposeLeaves) pushLeaf(leaf);
    if (!purposeLeaves.length && !selectedFood.length && !selectedHobby.length) {
      warnings.push({ code: 'NO_AI_LEAF', message: '이 지역은 AI 지수 데이터가 없어 지도 실시간 후보로 코스를 만들어요' });
    }
  }
  if (!selectedFood.length && !selectedHobby.length && !purpose) {
    for (const key of ['places-cafes', 'places-dining']) pushLeaf(key);
    if (!relevant.length) {
      warnings.push({ code: 'NO_AI_LEAF', message: '이 지역은 AI 지수 데이터가 없어 카카오 지도 실시간 장소로 코스를 만들어요' });
    }
  }
  // Cap total GenRank leaf fetches per course request (cache handles reuse across requests).
  const requested = relevant.slice(0, MAX_LEAF_FETCHES);
  // `/runs` (60s TTL) tells us the latest completed measurement week. When it moves to a new week,
  // genrankFetch invalidates the cached `questions/*` entries (see lib/genrank/client.ts) so the
  // results fetched just below are re-read from the new week instead of 6h-old cache.
  try {
    await getRuns();
  } catch {
    /* best-effort: a /runs failure must not block the course */
  }
  const results = await Promise.all(requested.map(async (leaf) => {
    try {
      return { leaf, result: await getQuestionResult(leaf, slug) };
    } catch (error) {
      if (error instanceof GenrankError && error.code === 'NOT_CONFIGURED') throw error;
      return { leaf, error };
    }
  }));
  const drafts = mergeDrafts(results.flatMap(({ leaf, result }) => result ? extractDrafts(leaf, result.data) : []));
  const skipped: { leaf: string; retryAfter?: number }[] = [];
  for (const { leaf, result, error } of results) {
    if (!result) {
      skipped.push({ leaf, retryAfter: error instanceof GenrankError ? error.retryAfter : undefined });
    } else if (result.stale) {
      warnings.push({ code: 'GENRANK_STALE', message: leaf + '의 마지막 저장 지수를 사용했어요' });
    }
  }
  if (skipped.length) {
    const retry = skipped.find((entry) => entry.retryAfter !== undefined)?.retryAfter;
    warnings.push({
      code: 'GENRANK_SKIPPED',
      message: 'AI 지수를 잠시 불러오지 못했어요(요청 한도)' + (retry !== undefined ? ' · 약 ' + retry + '초 후 다시 시도' : '') +
        '. 지금은 카카오 지도 실시간 장소 중심으로 코스를 만들었어요.',
    });
  }

  const walkChip = chips.mood.includes('walk') ? getChip('walk') : undefined;
  const selected = [...selectedFood, ...selectedHobby, ...(walkChip ? [walkChip] : [])];
  const kakaoEnabled = isKakaoLocalConfigured();
  const area: AreaContext = { slug, name, parentName, subarea };
  const realtime = kakaoEnabled
    ? await enrichWithKakao({ area, drafts, selected, purpose, warnings })
    : { candidates: [], anchor: null, localNote: null };
  if (!kakaoEnabled) warnings.push({
    code: 'KAKAO_NOT_CONFIGURED', message: '카카오 지도 실시간 확인 불가 — AI 지수 기반 후보만 표시',
  });

  const course = buildCoursePlans({
    region, chips, seed, anchor: realtime.anchor,
    candidates: [...drafts.map(toAiCandidate), ...realtime.candidates],
    purpose: purpose ? { id: purpose.id, label: purpose.label, chips: purpose.chips, requiredChips: purpose.requiredChips } : null,
  });
  const aiLeaves = results.flatMap(({ leaf, result }) => result
    ? [{ leaf, question: result.data.question.text, updatedAt: updatedAt(result.data) }] : []);
  return {
    ...course, region, subarea, purpose: purpose?.id ?? null, localNote: realtime.localNote,
    chips, seed, aiLeaves,
    generatedAt: new Date().toISOString(), updatedAt: latest(aiLeaves.map((leaf) => leaf.updatedAt)),
    weekStart: latest(results.map(({ result }) => result?.data.week_start)),
    attribution: '출처: GenRank.com', warnings: [...warnings, ...course.warnings], quota: getQuotaState(), live: true,
  };
}
