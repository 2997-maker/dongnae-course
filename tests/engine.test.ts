import { describe, expect, it } from 'vitest';
import { buildCourse, type Candidate } from '@/lib/course/engine';
import { bestRoute, haversineMeters, walkingMinutes } from '@/lib/course/geo';
import { parseChipParam } from '@/lib/course/sectors';
import type { ChipsState, TrustResult } from '@/lib/types';

const trust = (score: number, summary = 'AI 4/6곳 추천 · 출처 3개 분산'): TrustResult => ({
  trustScore: score, riskScore: 100 - score, verdict: score >= 75 ? 'verified' : score >= 50 ? 'neutral' : 'hype',
  reasons: [], positives: [], summary, disclaimer: '허수 판독은 공개 규칙 기반 휴리스틱이며 사실 판정이 아닙니다.',
});

const candidate = (input: Partial<Candidate> & Pick<Candidate, 'id' | 'name' | 'category'>): Candidate => ({
  sector: 'food', source: 'ai', chips: [], trust: trust(80), kakao: null, ai: null, lat: 37.538, lng: 127.123, ...input,
});

const noChips = (over: Partial<ChipsState> = {}): ChipsState => ({ situation: [], food: [], hobby: [], mood: [], ...over });
const region = { slug: 'seoul-gangdong', name: '강동구' };
const anchor = { name: '강동구청', lat: 37.53, lng: 127.1235 };

const POOL: Candidate[] = [
  candidate({ id: 'sushi', name: '스시 하나', category: '일식 > 초밥', chips: ['japanese'], trust: trust(92) }),
  candidate({ id: 'ramen', name: '라멘 둘', category: '일식 > 라멘', chips: ['japanese'], trust: trust(70) }),
  candidate({ id: 'cafe-a', name: '카페 알파', category: '카페', chips: ['cafe'], trust: trust(96) }),
  candidate({ id: 'cafe-b', name: '카페 베타', category: '카페', chips: ['cafe'], trust: trust(30, 'AI 1/6곳 추천 · 단일 출처') }),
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

  it('limits 허수 candidates to one and excludes them when other candidates exist', () => {
    const pool: Candidate[] = [
      candidate({ id: 'good1', name: '좋은 곳 1', category: '카페', chips: ['cafe'], trust: trust(90) }),
      candidate({ id: 'good2', name: '좋은 곳 2', category: '일식', chips: ['japanese'], trust: trust(85) }),
      candidate({ id: 'good3', name: '좋은 곳 3', category: '서점', sector: 'hobby', source: 'kakao', chips: ['bookstore'], trust: null }),
      candidate({ id: 'hype1', name: '허수 하나', category: '카페', chips: ['cafe'], trust: trust(20, 'AI 1/6곳 추천 · 단일 출처') }),
      candidate({ id: 'hype2', name: '허수 둘', category: '일식', chips: ['japanese'], trust: trust(30, 'AI 1/6곳 추천 · 단일 출처') }),
    ];
    const result = buildCourse({ region, chips: noChips(), seed: 0, candidates: pool, anchor });
    expect(result.stops.some((s) => s.id.startsWith('hype'))).toBe(false);
    expect(result.appliedRules).toContain('허수 주의 후보 제외');
    expect(result.candidates.find((s) => s.id === 'hype1')?.badges).toContain('허수 주의');

    const onlyHype = pool.filter((c) => c.id.startsWith('hype'));
    const limited = buildCourse({ region, chips: noChips(), seed: 0, candidates: onlyHype, anchor });
    expect(limited.stops.filter((s) => s.trust && s.trust.trustScore < 50).length).toBeLessThanOrEqual(1);
  });

  it('warns when a selected chip has no candidates and never silently substitutes', () => {
    const result = buildCourse({ region, chips: noChips({ food: ['pasta'] }), seed: 0, candidates: POOL, anchor });
    expect(result.warnings.some((w) => w.code === 'MISSING_CATEGORY' && w.message.includes('후보가 없어'))).toBe(true);
    expect(result.appliedRules).not.toContain('파스타 선택 반영');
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
