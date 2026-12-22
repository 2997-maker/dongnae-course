import { describe, expect, it } from 'vitest';
import { classifyTier, resolveTier, scoreTrust, SIGNAL_WEIGHTS, TIER_LABELS, verdictFor, type TrustInput } from '@/lib/course/scoring';

const base: TrustInput = {
  surfaceCount: 5, panelSize: 6, distinctDomains: 5, topDomainShare: 0.4, topDomainType: 'directory', topDomainDomain: 'map.example.com',
  weeksMentioned: 4, inclusionRate4w: 0.9, rankSpread: 1, kakaoMatched: true, kakaoNameSimilarity: 0.95, kakaoCategoryMatch: true,
  kakaoMatchedName: '카페 알파', surfaceNames: ['Claude Haiku 5.5', 'GPT-6 Luna', 'Naver AI Briefing'],
};

describe('허수 판독 점수 (scoreTrust)', () => {
  it('exposes the documented weights', () => {
    expect(SIGNAL_WEIGHTS).toEqual({ surface: 30, citationDomains: 25, singleSourceType: 15, retention: 20, map: 20, volatility: 10 });
  });

  it('scores a well-supported place as verified', () => {
    const result = scoreTrust(base);
    expect(result.riskScore).toBe(0);
    expect(result.trustScore).toBe(100);
    expect(result.verdict).toBe('verified');
    expect(result.summary).toBe('AI 5/6곳 추천 · 출처 5개 분산');
    expect(result.disclaimer).toContain('휴리스틱');
    expect(result.positives.length).toBeGreaterThan(0);
  });

  it('adds points for every risk signal (full hype case)', () => {
    const result = scoreTrust({
      surfaceCount: 1, panelSize: 6, distinctDomains: 1, topDomainShare: 1, topDomainType: 'portal', topDomainDomain: 'blog.naver.com',
      weeksMentioned: 1, inclusionRate4w: 0.25, rankSpread: 5, kakaoMatched: false, kakaoNameSimilarity: null, kakaoCategoryMatch: null,
      surfaceNames: ['Claude Haiku 5.5'],
    });
    const points = Object.fromEntries(result.reasons.map((r) => [r.code, r.points]));
    expect(points).toEqual({ surface: 30, citationDomains: 20, singleSourceType: 15, retention: 20, map: 20, volatility: 10 });
    expect(result.riskScore).toBe(100);
    expect(result.trustScore).toBe(0);
    expect(result.verdict).toBe('hype');
    expect(result.summary).toContain('AI 1/6곳 추천');
    expect(result.summary).toContain('단일 출처');
    expect(result.reasons.find((r) => r.code === 'surface')?.detail).toContain('Claude Haiku 5.5');
    expect(result.reasons.find((r) => r.code === 'citationDomains')?.detail).toContain('blog.naver.com');
    expect(result.reasons.find((r) => r.code === 'retention')?.detail).toContain('4주 중 1주 언급');
    expect(result.reasons.find((r) => r.code === 'map')?.detail).toContain('확인 안 됨');
    expect(result.reasons.find((r) => r.code === 'volatility')?.detail).toContain('5.0');
  });

  it('applies the 2-surface and 1-domain tiers and the neutral band', () => {
    const result = scoreTrust({
      ...base, surfaceCount: 2, distinctDomains: 2, topDomainShare: 0.5, weeksMentioned: 2, inclusionRate4w: 0.5, rankSpread: 4,
    });
    expect(result.reasons.map((r) => [r.code, r.points])).toEqual([['surface', 15], ['retention', 10], ['volatility', 10]]);
    expect(result.riskScore).toBe(35);
    expect(result.trustScore).toBe(65);
    expect(result.verdict).toBe('neutral');
    expect(result.summary).toBe('AI 2/6곳 추천 · 근거 보통');
  });

  it('does not award the single-source penalty when the share is below 0.8 or the source is not blog/community', () => {
    expect(scoreTrust({ ...base, topDomainShare: 0.79, topDomainType: 'portal', topDomainDomain: 'blog.naver.com' }).reasons).toHaveLength(0);
    expect(scoreTrust({ ...base, topDomainShare: 0.9, topDomainType: 'directory', topDomainDomain: 'map.example.com' }).reasons).toHaveLength(0);
    expect(scoreTrust({ ...base, topDomainShare: 0.9, topDomainType: 'blog', topDomainDomain: 'example.com' }).reasons[0]).toMatchObject({ code: 'singleSourceType', points: 15 });
  });

  it('awards map mismatch points for low similarity or category mismatch', () => {
    const low = scoreTrust({ ...base, kakaoNameSimilarity: 0.6 });
    expect(low.reasons).toEqual([expect.objectContaining({ code: 'map', points: 10 })]);
    const category = scoreTrust({ ...base, kakaoCategoryMatch: false });
    expect(category.reasons).toEqual([expect.objectContaining({ code: 'map', points: 10 })]);
    expect(category.reasons[0].detail).toContain('카테고리 불일치');
  });

  it('awards retention tiers at boundaries', () => {
    expect(scoreTrust({ ...base, weeksMentioned: 1, inclusionRate4w: 0.9 }).reasons[0].points).toBe(20);
    expect(scoreTrust({ ...base, weeksMentioned: 4, inclusionRate4w: 0.24 }).reasons[0].points).toBe(20);
    expect(scoreTrust({ ...base, weeksMentioned: 2, inclusionRate4w: 0.9 }).reasons[0].points).toBe(10);
    expect(scoreTrust({ ...base, weeksMentioned: 3, inclusionRate4w: 0.49 }).reasons[0].points).toBe(10);
    expect(scoreTrust({ ...base, weeksMentioned: 3, inclusionRate4w: 0.5 }).reasons).toHaveLength(0);
  });

  it('redistributes weight for missing signals, but keeps the map weight for unverified (null) places', () => {
    const result = scoreTrust({
      surfaceCount: 2, panelSize: 6, distinctDomains: 1, topDomainShare: null, weeksMentioned: null, inclusionRate4w: null,
      rankSpread: null, kakaoMatched: null,
    });
    // raw 35 over available weights 30+25+20(map, unverified) = 75 → 46.7 → 47
    expect(result.riskScore).toBe(47);
    expect(result.trustScore).toBe(53);
    expect(result.verdict).toBe('neutral');
    expect(result.mapStatus).toBe('unverified');
    // Unverified must not score higher than a verified place with the same evidence (no bonus by omission).
    const verified = scoreTrust({
      surfaceCount: 2, panelSize: 6, distinctDomains: 1, topDomainShare: null, weeksMentioned: null, inclusionRate4w: null,
      rankSpread: null, kakaoMatched: true,
    });
    expect(verified.trustScore).toBe(result.trustScore);
    expect(verified.mapStatus).toBe('verified');
    expect(scoreTrust({ ...base, kakaoMatched: false }).mapStatus).toBe('not_found');
  });

  it('returns trust 100 when every signal is missing', () => {
    const result = scoreTrust({ surfaceCount: null, panelSize: null, distinctDomains: null, topDomainShare: null, weeksMentioned: null, inclusionRate4w: null, rankSpread: null, kakaoMatched: null });
    expect(result.riskScore).toBe(0);
    expect(result.trustScore).toBe(100);
    expect(result.verdict).toBe('verified');
  });

  it('maps verdict thresholds at 75 and 50', () => {
    expect(verdictFor(75)).toBe('verified');
    expect(verdictFor(74)).toBe('neutral');
    expect(verdictFor(50)).toBe('neutral');
    expect(verdictFor(49)).toBe('hype');
    // raw 25 → trust 75 verified ; raw 35 → trust 65 neutral ; raw 55 → trust 45 hype
    const verified = scoreTrust({ ...base, surfaceCount: 2, distinctDomains: 2, topDomainShare: 0.5, weeksMentioned: 2, inclusionRate4w: 1 });
    expect(verified.trustScore).toBe(75);
    expect(verified.verdict).toBe('verified');
    const hype = scoreTrust({ ...base, surfaceCount: 1, distinctDomains: 2, topDomainShare: 0.5, weeksMentioned: 2, inclusionRate4w: 1 });
    expect(hype.trustScore).toBe(60);
    expect(hype.verdict).toBe('neutral');
    const low = scoreTrust({ ...base, surfaceCount: 1, distinctDomains: 1, topDomainShare: 0.9, topDomainType: 'blog', topDomainDomain: 'blog.naver.com', weeksMentioned: 2, inclusionRate4w: 1 });
    expect(low.trustScore).toBe(25);
    expect(low.verdict).toBe('hype');
  });
});

describe('3단계 신뢰 분류 (classifyTier / tier)', () => {
  it('labels the three tiers in calm Korean', () => {
    expect(TIER_LABELS).toEqual({ common: 'AI 공통 추천', hidden: '취향·숨은 후보', limited: '근거 부족' });
  });

  it('marks 3+ AI surfaces as common and 2 surfaces with 2+ domains, 2+ weeks and a map match as common', () => {
    expect(classifyTier({ surfaceCount: 3, distinctDomains: 1, weeksMentioned: 1, kakaoMatched: true })).toBe('common');
    expect(classifyTier({ surfaceCount: 2, distinctDomains: 2, weeksMentioned: 2, kakaoMatched: true })).toBe('common');
    expect(classifyTier({ surfaceCount: 2, distinctDomains: 2, weeksMentioned: 2, kakaoMatched: null })).toBe('common');
    // 2 surfaces but only 1 domain or 1 week are hidden gems, not 공통.
    expect(classifyTier({ surfaceCount: 2, distinctDomains: 1, weeksMentioned: 2, kakaoMatched: true })).toBe('hidden');
    expect(classifyTier({ surfaceCount: 2, distinctDomains: 2, weeksMentioned: 1, kakaoMatched: true })).toBe('hidden');
  });

  it('marks single-surface, uncited, short-lived or map-unmatched places as limited', () => {
    expect(classifyTier({ surfaceCount: 1, distinctDomains: 0, weeksMentioned: 1, kakaoMatched: true })).toBe('limited');
    expect(classifyTier({ surfaceCount: 1, distinctDomains: 0, weeksMentioned: 0, kakaoMatched: null })).toBe('limited');
    expect(classifyTier({ surfaceCount: 5, distinctDomains: 5, weeksMentioned: 4, kakaoMatched: false })).toBe('limited');
    // A single surface that has citation domains or retained over weeks is a hidden candidate, not limited.
    expect(classifyTier({ surfaceCount: 1, distinctDomains: 1, weeksMentioned: 0, kakaoMatched: true })).toBe('hidden');
    expect(classifyTier({ surfaceCount: 1, distinctDomains: 0, weeksMentioned: 2, kakaoMatched: true })).toBe('hidden');
  });

  it('exposes tier and tierLabel on scoreTrust results', () => {
    const common = scoreTrust(base);
    expect(common.tier).toBe('common');
    expect(common.tierLabel).toBe('AI 공통 추천');
    const hidden = scoreTrust({ ...base, surfaceCount: 1, distinctDomains: 1, weeksMentioned: 1, inclusionRate4w: 0.25 });
    expect(hidden.tier).toBe('hidden');
    expect(hidden.tierLabel).toBe('취향·숨은 후보');
    const limited = scoreTrust({ ...base, kakaoMatched: false });
    expect(limited.tier).toBe('limited');
    expect(limited.tierLabel).toBe('근거 부족');
  });

  it('resolveTier falls back to the legacy verdict for pre-tier payloads', () => {
    expect(resolveTier({ tier: 'common', verdict: 'hype' })).toBe('common');
    expect(resolveTier({ verdict: 'hype' } as never)).toBe('limited');
    expect(resolveTier({ verdict: 'verified' } as never)).toBe('common');
    expect(resolveTier({ verdict: 'neutral' } as never)).toBe('hidden');
    expect(resolveTier(null)).toBeNull();
  });
});
