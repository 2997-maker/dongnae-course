export type Verdict = 'verified' | 'neutral' | 'hype';
/** Transparent 3-tier AI consensus classification: 공통 추천 / 취향·숨은 후보 / 근거 부족. */
export type TrustTier = 'common' | 'hidden' | 'limited';
export type TrustReason = { code: string; points: number; label: string; detail: string };
export type MapStatus = 'verified' | 'not_found' | 'unverified';
export type TrustResult = {
  trustScore: number; riskScore: number; verdict: Verdict; tier: TrustTier; tierLabel: string;
  /** Whether the Kakao map match was verified, attempted-but-unmatched, or skipped (budget). */
  mapStatus?: MapStatus;
  reasons: TrustReason[]; positives: string[]; summary: string; disclaimer: string;
};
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
export type SpotSector = 'food' | 'hobby' | 'walk' | 'other';
export type Spot = {
  id: string; name: string; category: string; sector: SpotSector; source: 'ai' | 'kakao';
  chips: string[]; badges: string[]; trust: TrustResult | null; kakao: KakaoPlace | null;
  ai: AiEvidence | null; lat: number | null; lng: number | null;
  /** Kakao realtime place fetched around the neighborhood anchor to fill the walking radius (`이 동네 실시간`). */
  localRealtime?: boolean;
};
export type Leg = { fromId: string; toId: string; meters: number; minutes: number };
export type QuotaState = { limit: number | null; remaining: number | null; monthLimit: number | null; monthRemaining: number | null; nearLimit: boolean; exhausted: boolean; updatedAt: string | null };
export type WarningItem = { code: string; message: string };
export type ChipsState = { situation: string[]; food: string[]; hobby: string[]; mood: string[] };
export type CoursePlanId = 'balanced' | 'common' | 'discovery';
export type CoursePlan = {
  id: CoursePlanId; title: string; subtitle: string;
  stops: Spot[]; legs: Leg[]; totalWalkingMin: number; totalMeters: number; avgTrust: number | null;
  appliedRules: string[]; warnings: WarningItem[];
};
export type CourseResponse = {
  region: { slug: string; name: string; parentName: string | null; hasLeaves: boolean };
  /** Selected sub-area (from region aliases, e.g. 성수) — AI index stays gu-level, the route centers on this neighborhood. */
  subarea: string | null;
  /** Selected outing purpose preset ("오늘 뭐 하러 나가세요?"), e.g. `care` (꾸미기·볼일). */
  purpose: string | null;
  /** Calm 1-line note when local Kakao realtime places were mixed in around the anchor. */
  localNote: string | null;
  chips: ChipsState; seed: number; generatedAt: string; updatedAt: string | null; weekStart: string | null;
  attribution: '출처: GenRank.com'; stops: Spot[]; legs: Leg[]; totalWalkingMin: number; totalMeters: number;
  avgTrust: number | null; appliedRules: string[]; warnings: WarningItem[]; candidates: Spot[];
  /** 2~3 distinct recommended plans (balanced, common, discovery). Plan 0 equals the top-level stops/legs. */
  plans: CoursePlan[];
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
