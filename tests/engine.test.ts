import { describe, expect, it } from 'vitest';
import { buildCourse, buildCoursePlans, type Candidate } from '@/lib/course/engine';
import { bestRoute, haversineMeters, walkingMinutes } from '@/lib/course/geo';
import { TIER_LABELS } from '@/lib/course/scoring';
import { parseChipParam, SECTORS } from '@/lib/course/sectors';
import type { ChipsState, MapStatus, TrustResult, TrustTier } from '@/lib/types';

const trust = (score: number, summary = 'AI 4/6곳 추천 · 출처 3개 분산', tier?: TrustTier, mapStatus: MapStatus = 'verified'): TrustResult => {
  const resolved: TrustTier = tier ?? (score >= 75 ? 'common' : score >= 50 ? 'hidden' : 'limited');
  return {
    trustScore: score, riskScore: 100 - score, verdict: score >= 75 ? 'verified' : score >= 50 ? 'neutral' : 'hype',
    tier: resolved, tierLabel: TIER_LABELS[resolved], mapStatus,
    reasons: [], positives: [], summary, disclaimer: '추천 근거 분류는 공개 규칙 기반 휴리스틱이며 사실 판정이 아닙니다.',
  };
};

const candidate = (input: Partial<Candidate> & Pick<Candidate, 'id' | 'name' | 'category'>): Candidate => ({
  sector: 'food', source: 'ai', chips: [], trust: trust(80), kakao: null, ai: null, lat: 37.538, lng: 127.123, ...input,
});

const noChips = (over: Partial<ChipsState> = {}): ChipsState => ({ situation: [], food: [], hobby: [], mood: [], ...over });
const region = { slug: 'seoul-gangdong', name: '강동구' };
const anchor = { name: '강동구청', lat: 37.53, lng: 127.1235 };
/** ~1 degree latitude = 111,320 m — helper for exact walking-radius tests around the anchor. */
const north = (meters: number) => ({ lat: anchor.lat + meters / 111_320, lng: anchor.lng });

const POOL: Candidate[] = [
  candidate({ id: 'sushi', name: '스시 하나', category: '일식 > 초밥', chips: ['japanese'], trust: trust(92) }),
  candidate({ id: 'ramen', name: '라멘 둘', category: '일식 > 라멘', chips: ['japanese'], trust: trust(70) }),
  candidate({ id: 'cafe-a', name: '카페 알파', category: '카페', chips: ['cafe'], trust: trust(96) }),
  candidate({ id: 'cafe-b', name: '카페 베타', category: '카페', chips: ['cafe'], trust: trust(30, 'AI 1/6곳 추천 · 단일 출처', 'limited') }),
  candidate({ id: 'vinyl', name: '레코드 숍 하나', category: '음반점', sector: 'hobby', source: 'kakao', chips: ['lp'], trust: null }),
  candidate({ id: 'book', name: '책방 하나', category: '서점', sector: 'hobby', source: 'kakao', chips: ['bookstore'], trust: null }),
  candidate({ id: 'park', name: '천호 공원', category: '공원', sector: 'walk', source: 'kakao', chips: ['walk'], trust: null }),
  candidate({ id: 'brunch', name: '브런치 집', category: '브런치', chips: ['brunch'], trust: trust(85) }),
];

describe('buildCourse engine', () => {
  it('always includes a place matching each selected food chip and does not substitute other foods', () => {
    const result = buildCourse({ region, chips: noChips({ food: ['japanese'] }), seed: 0, candidates: POOL, anchor });
    expect(result.stops.length).toBe(3);
    expect(result.stops.some((s) => s.id === 'sushi' || s.id === 'ramen')).toBe(true);
    expect(result.stops.some((s) => s.id === 'cafe-a' || s.id === 'brunch')).toBe(false);
    expect(result.appliedRules).toContain('일식 선택 반영');
    expect(result.stops.find((s) => s.id === 'sushi')?.badges).toContain('일식 선택 반영');
    expect(result.stops.find((s) => s.id === 'sushi')?.badges).toContain('AI 공통 추천');
  });

  it('includes a place for a selected hobby chip', () => {
    const result = buildCourse({ region, chips: noChips({ hobby: ['lp'] }), seed: 0, candidates: POOL, anchor });
    const vinyl = result.stops.find((s) => s.id === 'vinyl');
    expect(vinyl).toBeDefined();
    expect(vinyl?.badges).toContain('LP·음반샵 선택 반영');
    expect(vinyl?.badges).toContain('지도 실시간 후보');
    expect(result.appliedRules).toContain('LP·음반샵 선택 반영');
  });

  it('includes a park when 산책하기 좋은 is selected', () => {
    const result = buildCourse({ region, chips: noChips({ mood: ['walk'] }), seed: 0, candidates: POOL, anchor });
    expect(result.stops.some((s) => s.id === 'park')).toBe(true);
    expect(result.appliedRules).toContain('산책하기 좋은 → 공원 1곳 포함');
  });

  it('uses situation rules for stop count: solo 2~3, date/friends 3~4, default 3', () => {
    const count = (situation: string[], seed: number) =>
      buildCourse({ region, chips: noChips({ situation }), seed, candidates: POOL, anchor }).stops.length;
    expect(count(['solo'], 0)).toBe(3);
    expect(count(['solo'], 1)).toBe(2);
    expect(count(['date'], 0)).toBe(4);
    expect(count(['date'], 1)).toBe(3);
    expect(count(['friends'], 0)).toBe(4);
    expect(count(['friends'], 1)).toBe(3);
    expect(count([], 0)).toBe(3);
    expect(count([], 1)).toBe(3);
  });

  it('parses at most two chips per sector and ignores unknown ids', () => {
    expect(parseChipParam('japanese,cafe,pasta', 'food')).toEqual(['japanese', 'cafe']);
    expect(parseChipParam('japanese,unknown,japanese', 'food')).toEqual(['japanese']);
    expect(parseChipParam(undefined, 'food')).toEqual([]);
    expect(parseChipParam('solo,date', 'situation')).toEqual(['solo', 'date']);
  });

  it('exposes the expanded taste chips including 헤어·네일·헬스·요가 with their GenRank leaves', () => {
    const food = SECTORS.find((sector) => sector.key === 'food')!.chips;
    const hobby = SECTORS.find((sector) => sector.key === 'hobby')!.chips;
    expect(food.map((chip) => chip.id)).toEqual(['korean', 'chinese', 'japanese', 'pasta', 'brunch', 'cafe', 'bunsik', 'grill']);
    expect(hobby.map((chip) => chip.id)).toEqual([
      'study', 'photo', 'flower', 'spa', 'hair', 'nail', 'fitness', 'camping', 'golf', 'lp', 'bookstore', 'vintage', 'exhibition',
    ]);
    expect(food.find((chip) => chip.id === 'korean')).toMatchObject({ dataSource: 'genrank', genrankLeaves: ['places-dining-korean', 'places-dining'] });
    expect(food.find((chip) => chip.id === 'bunsik')).toMatchObject({ dataSource: 'kakao' });
    expect(hobby.find((chip) => chip.id === 'hair')).toMatchObject({ label: '헤어', dataSource: 'genrank', genrankLeaves: ['services-beauty-hair'] });
    expect(hobby.find((chip) => chip.id === 'nail')).toMatchObject({ label: '네일', genrankLeaves: ['services-beauty-nails'] });
    expect(hobby.find((chip) => chip.id === 'fitness')).toMatchObject({ label: '헬스·요가', genrankLeaves: ['services-fitness-gyms', 'services-fitness-yoga'] });
    expect(hobby.find((chip) => chip.id === 'lp')).toMatchObject({ dataSource: 'kakao' });
    expect(hobby.find((chip) => chip.id === 'lp')?.genrankLeaves).toBeUndefined();
  });

  it('deduplicates by id, normalized name and Kakao place id', () => {
    const dupes: Candidate[] = [
      candidate({ id: 'a1', name: '카페 알파', category: '카페', chips: ['cafe'] }),
      candidate({ id: 'a2', name: '카페  알파', category: '카페', chips: ['cafe'] }),
      candidate({ id: 'k1', name: '다른 이름', category: '카페', chips: ['cafe'], source: 'kakao', trust: null, kakao: { id: 'same-kakao', name: '다른 이름', category: '카페', categoryGroupCode: 'CE7', phone: '', address: '', roadAddress: '', url: '', lat: 37.5, lng: 127.1, distanceMeters: null } }),
      candidate({ id: 'k2', name: '또 다른 이름', category: '카페', chips: ['cafe'], source: 'kakao', trust: null, kakao: { id: 'same-kakao', name: '또 다른 이름', category: '카페', categoryGroupCode: 'CE7', phone: '', address: '', roadAddress: '', url: '', lat: 37.5, lng: 127.1, distanceMeters: null } }),
    ];
    const result = buildCourse({ region, chips: noChips({ food: ['cafe'] }), seed: 0, candidates: dupes, anchor });
    expect(result.candidates).toHaveLength(2);
  });

  it('is deterministic for the same seed and varies with another seed', () => {
    const pool: Candidate[] = Array.from({ length: 6 }, (_, i) =>
      candidate({ id: `p${i}`, name: `장소 ${i}`, category: `카테고리${i}`, sector: i < 5 ? 'hobby' : 'food', source: i < 5 ? 'kakao' : 'ai', trust: i < 5 ? null : trust(80) }));
    const a = buildCourse({ region, chips: noChips(), seed: 0, candidates: pool, anchor });
    const b = buildCourse({ region, chips: noChips(), seed: 0, candidates: pool, anchor });
    expect(b).toEqual(a);
    const c = buildCourse({ region, chips: noChips(), seed: 1, candidates: pool, anchor });
    expect(c.stops.map((s) => s.id)).not.toEqual(a.stops.map((s) => s.id));
  });

  it('estimates walking time as straight distance × 1.25 / 75 m per minute and optimises the route', () => {
    const a = { id: 'a', lat: 37.538, lng: 127.123, category: '카페', sector: 'hobby' as const, source: 'kakao' as const, chips: [], trust: null, kakao: null, ai: null };
    const b = { id: 'b', lat: 37.54, lng: 127.13, category: '서점', sector: 'hobby' as const, source: 'kakao' as const, chips: [], trust: null, kakao: null, ai: null };
    const c = { id: 'c', lat: 37.532, lng: 127.12, category: '공원', sector: 'walk' as const, source: 'kakao' as const, chips: [], trust: null, kakao: null, ai: null };
    const route = bestRoute(anchor, [b, c, a]);
    expect(route.totalMinutes).toBeCloseTo(
      [route.order[0], route.order[1], route.order[2]].reduce((sum, index, i) => {
        const from = i === 0 ? anchor : [b, c, a][route.order[i - 1]];
        return sum + walkingMinutes(haversineMeters(from, [b, c, a][index]));
      }, 0), 6);
    // Brute-force optimal order from the anchor
    const perm = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]].map((order) => {
      const pts = [b, c, a];
      const total = order.reduce((sum, idx, i) => sum + haversineMeters(i === 0 ? anchor : pts[order[i - 1]], pts[idx]), 0);
      return { order, total };
    }).sort((x, y) => x.total - y.total)[0].total;
    expect(route.totalMeters).toBeCloseTo(perm, 3);
    expect(route.legs).toHaveLength(3);
    expect(route.legs[0].fromId).toBe('anchor');

    const course = buildCourse({ region, chips: noChips({ hobby: ['bookstore'] }), seed: 0, candidates: POOL, anchor });
    expect(course.totalWalkingMin).toBeGreaterThan(0);
    expect(course.legs.length).toBeGreaterThan(0);
  });

  it('ranks 근거 부족 candidates last and excludes them when safer candidates exist', () => {
    const pool: Candidate[] = [
      candidate({ id: 'good1', name: '좋은 곳 1', category: '카페', chips: ['cafe'], trust: trust(90, undefined, 'common') }),
      candidate({ id: 'good2', name: '좋은 곳 2', category: '일식', chips: ['japanese'], trust: trust(85, undefined, 'common') }),
      candidate({ id: 'good3', name: '좋은 곳 3', category: '서점', sector: 'hobby', source: 'kakao', chips: ['bookstore'], trust: null }),
      candidate({ id: 'limited1', name: '근거 하나', category: '카페', chips: ['cafe'], trust: trust(20, 'AI 1/6곳 추천 · 단일 출처', 'limited') }),
      candidate({ id: 'limited2', name: '근거 둘', category: '일식', chips: ['japanese'], trust: trust(30, 'AI 1/6곳 추천 · 단일 출처', 'limited') }),
    ];
    const result = buildCourse({ region, chips: noChips(), seed: 0, candidates: pool, anchor });
    expect(result.stops.some((s) => s.id.startsWith('limited'))).toBe(false);
    expect(result.appliedRules).toContain('근거 부족 후보 제외');
    expect(result.candidates.find((s) => s.id === 'limited1')?.badges).toContain('근거 부족');
    expect(result.candidates.find((s) => s.id === 'limited1')?.badges).not.toContain('허수 주의');
  });

  it('never silently drops 근거 부족 candidates when they are the only options', () => {
    const onlyLimited: Candidate[] = [
      candidate({ id: 'l1', name: '근거 하나', category: '카페', chips: ['cafe'], trust: trust(20, 'AI 1/6곳 추천 · 단일 출처', 'limited') }),
      candidate({ id: 'l2', name: '근거 둘', category: '일식', chips: ['japanese'], trust: trust(30, 'AI 1/6곳 추천 · 단일 출처', 'limited') }),
      candidate({ id: 'l3', name: '근거 셋', category: '한식', chips: ['korean'], trust: trust(25, 'AI 1/6곳 추천 · 단일 출처', 'limited') }),
    ];
    const result = buildCourse({ region, chips: noChips(), seed: 0, candidates: onlyLimited, anchor });
    expect(result.stops.length).toBe(3);
    expect(result.stops.every((s) => s.trust?.tier === 'limited')).toBe(true);
  });

  it('warns when a selected chip has no candidates and never silently substitutes', () => {
    const result = buildCourse({ region, chips: noChips({ food: ['pasta'] }), seed: 0, candidates: POOL, anchor });
    expect(result.warnings.some((w) => w.code === 'MISSING_CATEGORY' && w.message.includes('후보가 없어'))).toBe(true);
    expect(result.appliedRules).not.toContain('양식·파스타 선택 반영');
    expect(result.stops.some((s) => s.sector === 'food' && s.chips.includes('pasta'))).toBe(false);
  });

  it('computes avgTrust only from AI stops and handles an empty candidate list', () => {
    const result = buildCourse({ region, chips: noChips({ food: ['japanese'] }), seed: 0, candidates: POOL, anchor });
    const scores = result.stops.flatMap((s) => (s.trust ? [s.trust.trustScore] : []));
    expect(result.avgTrust).toBe(Math.round(scores.reduce((x, y) => x + y, 0) / scores.length));
    const empty = buildCourse({ region, chips: noChips(), seed: 0, candidates: [], anchor: null });
    expect(empty.stops).toEqual([]);
    expect(empty.avgTrust).toBeNull();
    expect(empty.totalWalkingMin).toBe(0);
  });
});

describe('v3 hybrid walking-radius engine', () => {
  it('picks one main anchor stop near the area anchor and fills within 800m — AI spots first, Kakao only to fill', () => {
    const pool: Candidate[] = [
      candidate({ id: 'ai-main', name: 'AI 메인 한식', category: '한식 > 국밥', chips: ['korean'], trust: trust(90, undefined, 'common'), ...north(100) }),
      candidate({ id: 'kakao-near', name: '가까운 카페', category: '음식점 > 카페', chips: ['cafe'], source: 'kakao', trust: null, ...north(130) }),
      candidate({ id: 'ai-second', name: 'AI 둘째 카페', category: '카페', chips: ['cafe'], trust: trust(82, undefined, 'common'), ...north(500) }),
      candidate({ id: 'ai-far', name: 'AI 먼 곳', category: '한식', chips: ['korean'], trust: trust(95, undefined, 'common'), ...north(1500) }),
    ];
    const result = buildCourse({ region, chips: noChips(), seed: 0, candidates: pool, anchor });
    // The highest-trust AI spot inside 800m becomes the main anchor stop, ahead of the closer Kakao spot.
    expect(result.appliedRules).toContain('메인 앵커 — AI 메인 한식');
    expect(result.stops.map((s) => s.id)).toEqual(expect.arrayContaining(['ai-main', 'ai-second']));
    // Kakao realtime spot fills the remaining slot but never outranks the AI spots inside the radius.
    expect(result.stops.map((s) => s.id)).toContain('kakao-near');
    expect(result.stops.find((s) => s.id === 'ai-far')).toBeUndefined();
    expect(result.appliedRules.some((rule) => rule.includes('도보 800m 반경 중심'))).toBe(true);
    expect(result.totalWalkingMin).toBeLessThanOrEqual(25);

    // When three AI spots fit inside the radius, Kakao realtime is not needed and stays out of the course.
    const aiOnly = buildCourse({
      region, chips: noChips(), seed: 0, anchor,
      candidates: [
        ...pool,
        candidate({ id: 'ai-third', name: 'AI 셋째 카페', category: '브런치', chips: ['cafe'], trust: trust(84, undefined, 'common'), ...north(400) }),
      ],
    });
    expect(aiOnly.stops.map((s) => s.id).sort()).toEqual(['ai-main', 'ai-second', 'ai-third']);
  });

  it('still honours an explicitly selected chip when its only located spot is just outside 800m', () => {
    const result = buildCourse({
      region, chips: noChips({ hobby: ['lp'] }), seed: 0, anchor,
      candidates: [
        candidate({ id: 'cafe', name: '동네 카페', category: '카페', chips: ['cafe'], trust: trust(90, undefined, 'common'), ...north(100) }),
        candidate({ id: 'vinyl-far', name: '동네 음반점', category: '음반점', sector: 'hobby', source: 'kakao', chips: ['lp'], trust: null, ...north(1300) }),
      ],
    });
    expect(result.stops.map((s) => s.id)).toContain('vinyl-far');
    expect(result.appliedRules).toContain('LP·음반샵 선택 반영');
  });

  it('soft-expands to 1200m only when fewer than 3 located stops are inside 800m', () => {
    const pool: Candidate[] = [
      candidate({ id: 'ai-main', name: 'AI 메인', category: '한식', chips: ['korean'], trust: trust(90, undefined, 'common'), ...north(300) }),
      candidate({ id: 'ai-wide', name: 'AI 1200 안', category: '카페', chips: ['cafe'], trust: trust(80, undefined, 'common'), ...north(1250) }),
      candidate({ id: 'ai-beyond', name: 'AI 1200 밖', category: '일식', chips: ['japanese'], trust: trust(85, undefined, 'common'), ...north(2000) }),
    ];
    const result = buildCourse({ region, chips: noChips(), seed: 0, candidates: pool, anchor });
    expect(result.stops.map((s) => s.id)).toEqual(['ai-main', 'ai-wide']);
    expect(result.appliedRules.some((rule) => rule.includes('1200m까지 넓힘'))).toBe(true);
    expect(result.stops.some((s) => s.id === 'ai-beyond')).toBe(false);
  });

  it('never lets coord-less places outrank located stops in map-routed courses — they stay inspectable as 지도 미검증', () => {
    const pool: Candidate[] = [
      candidate({ id: 'located', name: '지도 있는 카페', category: '카페', chips: ['cafe'], trust: trust(72, undefined, 'hidden'), ...north(200) }),
      candidate({ id: 'no-coord', name: '좌표 없는 식당', category: '한식', chips: ['korean'], trust: trust(100, undefined, 'common', 'unverified'), lat: null, lng: null }),
    ];
    const result = buildCourse({ region, chips: noChips(), seed: 0, candidates: pool, anchor });
    expect(result.stops.map((s) => s.id)).toEqual(['located']);
    const ghost = result.candidates.find((s) => s.id === 'no-coord');
    expect(ghost).toBeDefined();
    expect(ghost?.badges).toContain('지도 미검증');
    expect(ghost?.badges).not.toContain('지도 실시간 검증');
  });

  it('prefers a purpose-matching located spot as the main anchor stop and records the purpose rule', () => {
    const pool: Candidate[] = [
      candidate({ id: 'hair', name: '헤어 살롱', category: '미용실', sector: 'hobby', chips: ['hair'], trust: trust(70, undefined, 'hidden'), ...north(200) }),
      candidate({ id: 'spa', name: '스파 하우스', category: '마사지', sector: 'hobby', chips: ['spa'], trust: trust(68, undefined, 'hidden'), ...north(300) }),
      candidate({ id: 'cafe', name: '카페 인기', category: '카페', chips: ['cafe'], trust: trust(96, undefined, 'common'), ...north(650) }),
    ];
    const result = buildCourse({
      region, chips: noChips(), seed: 0, candidates: pool, anchor,
      purpose: { id: 'care', label: '꾸미기·볼일', chips: ['hair', 'nail', 'spa'] },
    });
    expect(result.stops[0]?.id).toBe('hair');
    expect(result.stops.some((s) => s.id === 'spa')).toBe(true);
    expect(result.appliedRules).toContain('오늘 뭐 하러 — 꾸미기·볼일');
    expect(result.appliedRules).toContain('메인 앵커 — 헤어 살롱');
  });

  it('keeps coord-less courses working when no located candidate exists at all', () => {
    const pool: Candidate[] = [
      candidate({ id: 'a', name: 'AI 하나', category: '카페', chips: ['cafe'], trust: trust(80), lat: null, lng: null }),
      candidate({ id: 'b', name: 'AI 둘', category: '한식', chips: ['korean'], trust: trust(70), lat: null, lng: null }),
    ];
    const result = buildCourse({ region, chips: noChips(), seed: 0, candidates: pool, anchor: null });
    expect(result.stops.length).toBe(2);
    expect(result.totalMeters).toBe(0);
  });
});

describe('buildCoursePlans (multi-course)', () => {
  const evidence = (id: string, leaf: string, surfaceCount: number, distinctDomains: number) => ({
    leaf, question: 'q', entityId: id, surfaceCount, panelSize: 6, rank: 1, meanRank: 1,
    distinctDomains, topDomainShare: 0.3, citations: [], weeks: null, matrix: [], updatedAt: null,
  });
  const PLANS_POOL: Candidate[] = [
    // High trust but only 2 surfaces (common tier)
    candidate({ id: 'trust-a', name: '신뢰 카페 A', category: '카페', chips: ['cafe'], trust: trust(95, undefined, 'common'), ai: evidence('trust-a', 'places-cafes', 2, 3) }),
    candidate({ id: 'trust-b', name: '신뢰 한식 B', category: '한식', chips: ['korean'], trust: trust(94, undefined, 'common'), ai: evidence('trust-b', 'places-dining-korean', 2, 3) }),
    // High surface count (common tier) but low trust score
    candidate({ id: 'surface-a', name: '표면 카페 C', category: '카페', chips: ['cafe'], trust: trust(55, undefined, 'common'), ai: evidence('surface-a', 'places-cafes', 8, 1) }),
    candidate({ id: 'surface-b', name: '표면 중식 D', category: '중식', chips: ['chinese'], trust: trust(54, undefined, 'common'), ai: evidence('surface-b', 'places-dining-chinese', 7, 1) }),
    // Hidden gems (1 surface with citations / map match)
    candidate({ id: 'hidden-a', name: '숨은 양식 E', category: '양식', chips: ['pasta'], trust: trust(70, undefined, 'hidden'), ai: evidence('hidden-a', 'places-dining-western', 1, 1) }),
    candidate({ id: 'hidden-b', name: '숨은 플라워 F', category: '꽃집', sector: 'hobby', source: 'kakao', chips: ['flower'], trust: trust(68, undefined, 'hidden'), ai: evidence('hidden-b', 'services-events-florists', 1, 1) }),
    candidate({ id: 'hidden-c', name: '숨은 스터디 G', category: '스터디카페', sector: 'hobby', source: 'kakao', chips: ['study'], trust: trust(66, undefined, 'hidden'), ai: evidence('hidden-c', 'places-study-cafes', 1, 1) }),
    // Limited
    candidate({ id: 'limited-h', name: '근거 부족 H', category: '카페', chips: ['cafe'], trust: trust(25, undefined, 'limited'), ai: evidence('limited-h', 'places-cafes', 1, 0) }),
  ];

  it('returns 2~3 distinct plans deduplicated by stop-ID set, with plan 0 equal to buildCourse', () => {
    const input = { region, chips: noChips({ situation: ['friends'] }), seed: 0, candidates: PLANS_POOL, anchor };
    const built = buildCoursePlans(input);
    expect(built.plans.length).toBeGreaterThanOrEqual(2);
    expect(built.plans.length).toBeLessThanOrEqual(3);
    expect(built.plans[0].id).toBe('balanced');
    expect(built.plans[0].stops.map((s) => s.id)).toEqual(built.stops.map((s) => s.id));
    expect(built.plans[0].legs).toEqual(built.legs);
    const keys = built.plans.map((plan) => plan.stops.map((s) => s.id).sort().join('|'));
    expect(new Set(keys).size).toBe(keys.length);
    const ids = built.plans.map((plan) => plan.id);
    expect(ids).toContain('common');
    expect(ids).toContain('discovery');
  });

  it('builds an AI 공통 중심 plan from common-tier, high-surface places first', () => {
    const built = buildCoursePlans({ region, chips: noChips({ situation: ['friends'] }), seed: 0, candidates: PLANS_POOL, anchor });
    const common = built.plans.find((plan) => plan.id === 'common')!;
    expect(common.title).toBe('AI 공통 중심');
    expect(common.stops.length).toBe(4);
    expect(common.stops.every((s) => s.trust?.tier === 'common')).toBe(true);
    expect(common.stops.map((s) => s.id)).toEqual(expect.arrayContaining(['surface-a', 'surface-b', 'trust-a', 'trust-b']));
    expect(common.stops.some((s) => s.id === 'limited-h')).toBe(false);
    // Balanced prefers the higher trust scores, so the two plan sets stay distinct.
    const balancedIds = built.plans[0].stops.map((s) => s.id);
    expect(balancedIds).toEqual(expect.arrayContaining(['trust-a', 'trust-b']));
    expect(common.stops.map((s) => s.id).sort().join('|')).not.toBe(balancedIds.sort().join('|'));
  });

  it('builds a 취향·숨은 조합 plan that prefers hidden AI spots the balanced plan skipped', () => {
    const built = buildCoursePlans({ region, chips: noChips({ situation: ['friends'] }), seed: 0, candidates: PLANS_POOL, anchor });
    const balanced = new Set(built.plans[0].stops.map((s) => s.id));
    const discovery = built.plans.find((plan) => plan.id === 'discovery')!;
    expect(discovery.title).toBe('취향·숨은 조합');
    expect(discovery.stops.some((s) => !balanced.has(s.id))).toBe(true);
    expect(discovery.stops.some((s) => s.id === 'hidden-a')).toBe(true);
    expect(discovery.stops.some((s) => s.id === 'limited-h')).toBe(false);
  });

  it('returns just the balanced plan when there are no candidates or no alternative sets', () => {
    const empty = buildCoursePlans({ region, chips: noChips(), seed: 0, candidates: [], anchor: null });
    expect(empty.plans).toHaveLength(1);
    expect(empty.plans[0].id).toBe('balanced');
    const single = buildCoursePlans({ region, chips: noChips(), seed: 0, candidates: [PLANS_POOL[0]], anchor });
    expect(single.plans.length).toBeGreaterThanOrEqual(1);
    expect(new Set(single.plans.map((plan) => plan.stops.map((s) => s.id).join('|'))).size).toBe(single.plans.length);
  });
});
