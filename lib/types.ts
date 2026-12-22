export type Verdict = 'verified' | 'neutral' | 'hype';
export type TrustReason = { code: string; points: number; label: string; detail: string };
export type TrustResult = { trustScore: number; riskScore: number; verdict: Verdict; reasons: TrustReason[]; positives: string[]; summary: string; disclaimer: string };
export type KakaoPlace = { id: string; name: string; category: string; categoryGroupCode: string; phone: string; address: string; roadAddress: string; url: string; lat: number; lng: number; distanceMeters: number | null };
export type AiCitation = { url: string; domain: string; title: string | null; type: string | null; models: string[] };
export type AiMatrixCell = { modelId: string; name: string; provider: string; mentioned: boolean; rank: number | null; citationCount: number; excerpt: string; citations: Omit<AiCitation, 'models'>[] };
export type AiWeeksCell = { modelId: string; name: string; mentions: number; trials: number; meanRank: number | null };
export type AiEvidence = {
  leaf: string; question: string; entityId: string; surfaceCount: number; panelSize: number;
  rank: number | null; meanRank: number | null; distinctDomains: number; topDomainShare: number | null;
  citations: AiCitation[]; weeks: { from: string; to: string; cells: AiWeeksCell[] } | null;
  matrix: AiMatrixCell[]; updatedAt: string | null;
};
export type Spot = {
  id: string; name: string; category: string; sector: 'food' | 'hobby' | 'walk' | 'other'; source: 'ai' | 'kakao';
  chips: string[]; badges: string[]; trust: TrustResult | null; kakao: KakaoPlace | null;
  ai: AiEvidence | null; lat: number | null; lng: number | null;
};
export type Leg = { fromId: string; toId: string; meters: number; minutes: number };
export type QuotaState = { limit: number | null; remaining: number | null; monthLimit: number | null; monthRemaining: number | null; nearLimit: boolean; exhausted: boolean; updatedAt: string | null };
export type WarningItem = { code: string; message: string };
export type ChipsState = { situation: string[]; food: string[]; hobby: string[]; mood: string[] };
export type CourseResponse = {
  region: { slug: string; name: string; parentName: string | null; hasLeaves: boolean };
  chips: ChipsState; seed: number; generatedAt: string; updatedAt: string | null; weekStart: string | null;
  attribution: '출처: GenRank.com'; stops: Spot[]; legs: Leg[]; totalWalkingMin: number; totalMeters: number;
  avgTrust: number | null; appliedRules: string[]; warnings: WarningItem[]; candidates: Spot[];
  anchor: { name: string; lat: number; lng: number } | null;
  aiLeaves: { leaf: string; question: string; updatedAt: string | null }[]; quota: QuotaState; live: boolean;
};
export type HealthResponse = { genrank: boolean; kakaoLocal: boolean; kakaoMap: boolean; quota: QuotaState };
export type Region = {
  id: string; slug: string; level: string; parent_id: string | null; name_ko: string; name_en: string | null;
  aliases: string[]; leaves: { key: string; published: boolean; weeks_measured: number }[];
};
export type RegionsResponse = { regions: Region[]; updatedAt: string | null; cached: boolean; attribution: '출처: GenRank.com' };
export type ApiError = { error: { code: string; message: string; retryAfter?: number } };
