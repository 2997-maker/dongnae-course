import type { TrustReason, TrustResult, TrustTier, Verdict } from '@/lib/types';

export const SIGNAL_WEIGHTS = { surface: 30, citationDomains: 25, singleSourceType: 15, retention: 20, map: 20, volatility: 10 };

export const TIER_LABELS: Record<TrustTier, string> = {
  common: 'AI 공통 추천',
  hidden: '취향·숨은 후보',
  limited: '근거 부족',
};

export type TrustInput = {
  surfaceCount: number | null; panelSize: number | null; meanRank?: number | null;
  distinctDomains: number | null; topDomainShare: number | null; topDomainType?: string | null; topDomainDomain?: string | null;
  weeksMentioned: number | null; inclusionRate4w: number | null; rankSpread: number | null;
  kakaoMatched: boolean | null; kakaoNameSimilarity?: number | null; kakaoCategoryMatch?: boolean | null; kakaoMatchedName?: string | null;
  surfaceNames?: string[]; citationDomains?: string[];
};

export function verdictFor(trustScore: number): Verdict {
  return trustScore >= 75 ? 'verified' : trustScore >= 50 ? 'neutral' : 'hype';
}

/**
 * Transparent 3-tier classification (never a binary "suspicious" flag):
 * - common: multiple AI surfaces agree (3+), or 2+ surfaces across 2+ citation domains that held for weeks and matched the map.
 * - limited: no map match, or a single AI surface with no citation domain and no weekly retention.
 * - hidden: everything else — single/low-surface mentions with citations or map confirmation, framed as a hidden candidate.
 */
export function classifyTier(input: {
  surfaceCount: number | null; distinctDomains: number | null; weeksMentioned: number | null; kakaoMatched: boolean | null;
}): TrustTier {
  const { surfaceCount, distinctDomains, weeksMentioned, kakaoMatched } = input;
  if (kakaoMatched === false) return 'limited';
  if (surfaceCount === null) return 'hidden';
  if (surfaceCount === 1 && (distinctDomains ?? 0) === 0 && (weeksMentioned ?? 0) <= 1) return 'limited';
  if (surfaceCount >= 3) return 'common';
  if (surfaceCount >= 2 && (distinctDomains ?? 0) >= 2 && (weeksMentioned ?? 4) >= 2) return 'common';
  return 'hidden';
}

/** Resolves the tier for older payloads and test fixtures that predate the explicit tier field. */
export function resolveTier(trust: Pick<TrustResult, 'tier' | 'verdict'> | null | undefined): TrustTier | null {
  if (!trust) return null;
  if (trust.tier) return trust.tier;
  return trust.verdict === 'hype' ? 'limited' : trust.verdict === 'verified' ? 'common' : 'hidden';
}

export function tierLabelOf(trust: Pick<TrustResult, 'tier' | 'tierLabel' | 'verdict'> | null | undefined): string | null {
  const tier = resolveTier(trust);
  return tier ? trust?.tierLabel ?? TIER_LABELS[tier] : null;
}

export function scoreTrust(input: TrustInput): TrustResult {
  const reasons: TrustReason[] = [];
  const positives: string[] = [];
  let maxAvailable = 0;
  const signal = (code: keyof typeof SIGNAL_WEIGHTS, points: number, label: string, detail: string, positive?: string) => {
    maxAvailable += SIGNAL_WEIGHTS[code];
    if (points > 0) reasons.push({ code, points, label, detail });
    else if (positive) positives.push(positive);
  };

  const { surfaceCount, panelSize, distinctDomains, topDomainShare, topDomainType, topDomainDomain,
    weeksMentioned, inclusionRate4w, kakaoMatched, kakaoNameSimilarity, kakaoCategoryMatch, rankSpread } = input;
  if (surfaceCount !== null) {
    const names = input.surfaceNames?.join(', ');
    signal('surface', surfaceCount === 1 ? 30 : surfaceCount === 2 ? 15 : 0, '표면 편중',
      '언급한 AI 표면: ' + (names ? names + ' ' : '') + surfaceCount + '곳', surfaceCount + '개 AI 표면에서 언급');
  }
  if (distinctDomains !== null) {
    const domains = input.citationDomains?.join(', ') || topDomainDomain;
    signal('citationDomains', distinctDomains === 0 ? 25 : distinctDomains === 1 ? 20 : 0, '출처 빈곤',
      '인용 도메인: ' + (domains ? domains + ' ' : '') + distinctDomains + '개', '인용 도메인 ' + distinctDomains + '개');
  }
  if (topDomainShare !== null && (topDomainShare < 0.8 || topDomainType || topDomainDomain)) {
    const social = /^(blog|community|social)$/i.test(topDomainType ?? '') ||
      /(?:^|\.)(?:blog\.|(?:tistory|velog|brunch|instagram|facebook|x\.com|threads?)(?:\.|$))/i.test(topDomainDomain ?? '');
    signal('singleSourceType', topDomainShare >= 0.8 && social ? 15 : 0, '단일 출처 유형',
      (topDomainDomain ?? topDomainType ?? '최다 인용 출처') + ' 비중 ' + Math.round(topDomainShare * 100) + '%');
  }
  if (weeksMentioned !== null || inclusionRate4w !== null) {
    const weeks = weeksMentioned ?? Infinity;
    const rate = inclusionRate4w ?? Infinity;
    const points = weeks <= 1 || rate < 0.25 ? 20 : weeks <= 2 || rate < 0.5 ? 10 : 0;
    const details = [
      weeksMentioned === null ? null : '4주 중 ' + weeksMentioned + '주 언급',
      inclusionRate4w === null ? null : '포함률 ' + Math.round(inclusionRate4w * 100) + '%',
    ].filter(Boolean).join(' · ');
    signal('retention', points, '4주 유지력 낮음', details, details);
  }
  if (kakaoMatched !== null) {
    const points = !kakaoMatched ? 20 : (kakaoNameSimilarity ?? 1) < 0.75 || kakaoCategoryMatch === false ? 10 : 0;
    const matched = '카카오 지도에서 ' + (input.kakaoMatchedName ? "'" + input.kakaoMatchedName + "'로 " : '') + '확인됨';
    const differences = [
      kakaoNameSimilarity == null ? null : '이름 유사도 ' + Math.round(kakaoNameSimilarity * 100) + '%',
      kakaoCategoryMatch === false ? '카테고리 불일치' : null,
    ].filter(Boolean);
    signal('map', points, kakaoMatched ? '지도 불일치' : '지도 미확인',
      kakaoMatched ? [matched, ...differences].join(' · ') : '카카오 지도에서 확인 안 됨', matched);
  } else {
    // Unverified (not attempted because of the request budget) is neither a bonus nor a penalty:
    // the map weight stays in the denominator so an unverified place never scores higher by omission.
    maxAvailable += SIGNAL_WEIGHTS.map;
  }
  if (rankSpread !== null) {
    signal('volatility', rankSpread >= 4 ? 10 : 0, '순위 변동 큼', '4주간 순위 편차 ' + rankSpread.toFixed(1));
  }

  const raw = reasons.reduce((total, reason) => total + reason.points, 0);
  const riskScore = maxAvailable >= 100 ? Math.min(100, raw)
    : maxAvailable > 0 ? Math.min(100, Math.round(raw * 100 / maxAvailable)) : 0;
  const trustScore = 100 - riskScore;
  const verdict = verdictFor(trustScore);
  const tier = classifyTier({ surfaceCount, distinctDomains, weeksMentioned, kakaoMatched });
  const strongest = reasons.reduce<TrustReason | undefined>((top, current) =>
    !top || current.points > top.points ? current : top, undefined);
  const evidence = surfaceCount === null ? '' : 'AI ' + surfaceCount + (panelSize === null ? '' : '/' + panelSize) + '곳 추천 · ';
  const summary = verdict === 'verified' && distinctDomains !== null
    ? '출처 ' + distinctDomains + (distinctDomains > 1 ? '개 분산' : '개')
    : verdict === 'hype' ? distinctDomains === 1 ? '단일 출처' : strongest?.label ?? '근거 부족'
      : verdict === 'verified' ? '근거 확인' : '근거 보통';

  const mapStatus = kakaoMatched === null ? 'unverified' as const : kakaoMatched ? 'verified' as const : 'not_found' as const;
  return {
    trustScore, riskScore, verdict, tier, tierLabel: TIER_LABELS[tier], mapStatus, reasons, positives, summary: evidence + summary,
    disclaimer: '추천 근거 분류는 공개 규칙 기반 휴리스틱이며 사실 판정이 아닙니다.',
  };
}
