import type { GenrankCitation, GenrankQuestionResult } from '@/lib/genrank/schema';
import type { Region } from '@/lib/types';

/** Synthetic fixtures shaped like real GenRank v2 responses (names & numbers are fictional; tests only). */

export const MODELS = [
  { model_id: 'anthropic/claude-haiku-5.5', name: 'Claude Haiku 5.5', provider: 'Anthropic', weight: 0.13 },
  { model_id: 'google/gemini-3.5-flash-lite', name: 'Gemini 3.5 Flash-Lite', provider: 'Google', weight: 0.12 },
  { model_id: 'openai/gpt-6-luna', name: 'GPT-6 Luna', provider: 'OpenAI', weight: 0.18 },
  { model_id: 'serpapi/google-ai-overview', name: 'Google AI Overviews', provider: 'Google', weight: 0.13 },
  { model_id: 'serpapi/naver-ai-mode', name: 'Naver AI Tab', provider: 'Naver', weight: 0.11 },
  { model_id: 'serpapi/naver-ai-overview', name: 'Naver AI Briefing', provider: 'Naver', weight: 0.33 },
];

const SEOUL_ID = '11111111-1111-4111-8111-111111111111';
const GYEONGGI_ID = '22222222-2222-4222-8222-222222222222';

export const REGIONS: Region[] = [
  { id: SEOUL_ID, slug: 'seoul', level: 'sido', parent_id: null, name_ko: '서울특별시', name_en: 'Seoul', aliases: ['서울'], leaves: [] },
  { id: GYEONGGI_ID, slug: 'gyeonggi', level: 'sido', parent_id: null, name_ko: '경기도', name_en: 'Gyeonggi-do', aliases: ['경기'], leaves: [] },
  {
    id: '33333333-3333-4333-8333-333333333333', slug: 'seoul-gangdong', level: 'sigungu', parent_id: SEOUL_ID,
    name_ko: '강동구', name_en: 'Gangdong-gu', aliases: ['강동', '천호', '길동'],
    leaves: [
      { key: 'places-cafes', published: true, weeks_measured: 4 },
      { key: 'places-dining', published: false, weeks_measured: 3 },
      { key: 'services-beauty-hair', published: true, weeks_measured: 4 },
    ],
  },
  {
    id: '44444444-4444-4444-8444-444444444444', slug: 'seoul-gangnam', level: 'sigungu', parent_id: SEOUL_ID,
    name_ko: '강남구', name_en: 'Gangnam-gu', aliases: ['강남'],
    leaves: [
      { key: 'places-cafes', published: true, weeks_measured: 4 },
      { key: 'places-dining-japanese', published: true, weeks_measured: 4 },
      { key: 'places-dining-western', published: true, weeks_measured: 4 },
      { key: 'places-dining-korean', published: true, weeks_measured: 4 },
      { key: 'places-dining-chinese', published: true, weeks_measured: 4 },
      { key: 'places-study-cafes', published: true, weeks_measured: 4 },
      { key: 'services-beauty-spa', published: true, weeks_measured: 4 },
      { key: 'services-events-florists', published: true, weeks_measured: 4 },
      { key: 'services-events-photography', published: true, weeks_measured: 4 },
    ],
  },
  {
    id: '55555555-5555-4555-8555-555555555555', slug: 'suwon', level: 'sigungu', parent_id: GYEONGGI_ID,
    name_ko: '수원시', name_en: 'Suwon', aliases: ['수원'], leaves: [],
  },
];

export const REGIONS_RESPONSE = {
  meta: { week_start: null, measured_at: null, generated_at: '2026-12-21T10:00:00.000Z' },
  regions: REGIONS,
};

export const MODELS_RESPONSE = {
  meta: { week_start: null, measured_at: null, generated_at: '2026-12-21T10:00:00.000Z' },
  models: MODELS,
  retired: [{ model_id: 'serpapi/google-ai-mode', name: 'Google AI Mode', provider: 'Google', weight: 0 }],
};

export const RUNS_RESPONSE = {
  meta: { week_start: null, measured_at: null, generated_at: '2026-12-21T10:00:00.000Z' },
  runs: [{
    id: 'run-1', week_start: '2026-12-20', scope: 'regional', status: 'completed', questions_total: 100,
    questions_completed: 100, started_at: '2026-12-19T19:00:00.000Z', completed_at: '2026-12-19T20:40:00.000Z', routes: { direct: 10 },
  }],
};

export type EntitySpec = {
  id: string;
  name: string;
  /** model index → rank (only models that mention the entity in responses[]) */
  mentions: Record<number, number>;
  /** citations per model index (defaults to one directory citation) */
  citations?: Record<number, GenrankCitation[]>;
  /** 4-week mentions per model index (defaults to 4 when mentioned, 0 otherwise) */
  cells?: Record<number, number>;
  meanRanks?: Record<number, number | null>;
};

const cite = (url: string, domain: string, type: string, title = domain): GenrankCitation => ({ url, domain, title, type });

export const DEFAULT_CITATIONS: GenrankCitation[] = [
  cite('https://map.example.com/place/1', 'map.example.com', 'directory'),
  cite('https://magazine.example.com/a', 'magazine.example.com', 'media'),
];

export function makeQuestionResult(leaf: string, region: string, specs: EntitySpec[], questionText = `${region} ${leaf} 추천`): GenrankQuestionResult {
  const responses = MODELS.map((model, index) => {
    const mentioned = specs.filter((spec) => index in spec.mentions);
    return {
      model_id: model.model_id,
      measured_at: '2026-12-19T20:09:00.000+00:00',
      week_start: '2026-12-20',
      response_text: `**${mentioned[0]?.name ?? '추천'}** 관련 답변 텍스트입니다. ${'가'.repeat(40)}`,
      entities: mentioned.map((spec) => ({ id: spec.id, slug: `${spec.id}-slug`, name: spec.name, rank: spec.mentions[index], role: 'answer' })),
      citations: mentioned.length ? (specs.find((spec) => index in spec.mentions)?.citations?.[index] ?? DEFAULT_CITATIONS) : [],
      status: 'ok',
    };
  });
  const cells = specs.flatMap((spec) => MODELS.map((model, index) => ({
    entity_id: spec.id,
    model_id: model.model_id,
    trials: 4,
    mentions: spec.cells?.[index] ?? (index in spec.mentions ? 4 : 0),
    mean_rank: spec.meanRanks?.[index] ?? (index in spec.mentions ? spec.mentions[index] : null),
    cited: null,
  })));
  return {
    meta: { week_start: '2026-12-20', measured_at: '2026-12-19T20:09:05.000+00:00', generated_at: '2026-12-21T10:30:00.000Z' },
    question: { id: 'q-' + leaf, slug: `${leaf}--${region}`, text: questionText, status: 'active', region_id: '33333333-3333-4333-8333-333333333333', categories: [leaf] },
    week_start: '2026-12-20',
    methodology_version: 7.2,
    models: MODELS,
    responses,
    cells_4w: { from_week: '2026-11-29', to_week: '2026-12-20', cells },
    entities: specs.map(({ id, name }) => ({ id, slug: `${id}-slug`, name })),
  };
}

/** 카페 알파(검증) · 베타(허수) · 감마(허수) · 델타(검증) */
export function cafeQuestion(region = 'seoul-gangdong'): GenrankQuestionResult {
  return makeQuestionResult('places-cafes', region, [
    {
      id: 'e-alpha', name: '카페 알파', mentions: { 0: 1, 2: 1, 3: 2, 4: 1, 5: 2 },
      citations: {
        0: [cite('https://map.example.com/a1', 'map.example.com', 'directory'), cite('https://map.example.com/a2', 'map.example.com', 'directory')],
        2: [cite('https://dining.example.com/a', 'dining.example.com', 'directory')],
        3: [cite('https://blog.naver.com/a/1', 'blog.naver.com', 'portal')],
        4: [cite('https://mag.example.com/a', 'mag.example.com', 'media')],
        5: [cite('https://siksin.example.com/a', 'siksin.example.com', 'directory')],
      },
    },
    {
      id: 'e-beta', name: '카페 베타', mentions: { 0: 2 }, citations: {
        0: [cite('https://blog.naver.com/b/1', 'blog.naver.com', 'portal'), cite('https://blog.naver.com/b/2', 'blog.naver.com', 'portal'), cite('https://blog.naver.com/b/3', 'blog.naver.com', 'portal')],
      },
      cells: { 0: 1 },
    },
    {
      id: 'e-gamma', name: '카페 감마', mentions: { 1: 3, 4: 4 }, citations: {
        1: [cite('https://trip.example.com/g', 'trip.example.com', 'directory')],
        4: [cite('https://trip.example.com/g2', 'trip.example.com', 'directory')],
      },
      cells: { 1: 1, 4: 1 },
    },
    {
      id: 'e-delta', name: '카페 델타', mentions: { 0: 3, 2: 2, 5: 4 }, citations: {
        0: [cite('https://x.example.com/d', 'x.example.com', 'directory')],
        2: [cite('https://dining.example.com/d', 'dining.example.com', 'directory')],
        5: [cite('https://siksin.example.com/d', 'siksin.example.com', 'directory')],
      },
    },
    {
      // 4 surfaces (common tier) but a single blog domain with only 1 week of retention (low trust score).
      id: 'e-eps', name: '카페 엡실론', mentions: { 0: 1, 2: 1, 3: 1, 4: 1 }, citations: {
        0: [cite('https://blog.naver.com/e/1', 'blog.naver.com', 'portal')],
        2: [cite('https://blog.naver.com/e/2', 'blog.naver.com', 'portal')],
        3: [cite('https://blog.naver.com/e/3', 'blog.naver.com', 'portal')],
        4: [cite('https://blog.naver.com/e/4', 'blog.naver.com', 'portal')],
      },
      cells: { 0: 1, 2: 1, 3: 1, 4: 1 },
    },
  ], '강동 카페 추천해 줘');
}

/** 스시 하나(검증) · 라멘 둘(허수) · 소바 셋(검증) */
export function diningQuestion(region = 'seoul-gangdong'): GenrankQuestionResult {
  return makeQuestionResult('places-dining', region, [
    { id: 'd-sushi', name: '스시 하나', mentions: { 0: 1, 2: 1 }, citations: {
      0: [cite('https://map.example.com/s', 'map.example.com', 'directory')],
      2: [cite('https://dining.example.com/s', 'dining.example.com', 'directory')],
    }, cells: { 0: 3, 2: 3 } },
    { id: 'd-ramen', name: '라멘 둘', mentions: { 1: 2 }, citations: {
      1: [cite('https://blog.tistory.com/r', 'blog.tistory.com', 'blog')],
    }, cells: { 1: 1 } },
    { id: 'd-soba', name: '소바 셋', mentions: { 0: 3, 1: 1, 5: 1 }, citations: {
      0: [cite('https://map.example.com/so', 'map.example.com', 'directory')],
      1: [cite('https://dining.example.com/so', 'dining.example.com', 'directory')],
      5: [cite('https://siksin.example.com/so', 'siksin.example.com', 'directory')],
    } },
  ], '강동 맛집 추천해 줘');
}

/** 한식 하나(공통 추천) — places-dining-korean leaf fixture (seoul-gangnam) */
export function koreanQuestion(region = 'seoul-gangnam'): GenrankQuestionResult {
  return makeQuestionResult('places-dining-korean', region, [
    { id: 'k-hansik', name: '한식 하나', mentions: { 0: 1, 2: 1, 3: 1 }, citations: {
      0: [cite('https://map.example.com/k', 'map.example.com', 'directory')],
      2: [cite('https://dining.example.com/k', 'dining.example.com', 'directory')],
      3: [cite('https://mag.example.com/k', 'mag.example.com', 'media')],
    } },
  ], '강남 한식 맛집 추천해 줘');
}

/** 스파 하나(숨은 후보) · 스파 둘(근거 부족) — services-beauty-spa leaf fixture (seoul-gangnam) */
export function spaQuestion(region = 'seoul-gangnam'): GenrankQuestionResult {
  return makeQuestionResult('services-beauty-spa', region, [
    { id: 'sp-one', name: '스파 하나', mentions: { 4: 2 }, citations: {
      4: [cite('https://blog.naver.com/sp', 'blog.naver.com', 'portal')],
    }, cells: { 4: 1 } },
    { id: 'sp-two', name: '스파 둘', mentions: { 1: 3 }, citations: { 1: [] }, cells: { 1: 0 } },
  ], '강남 마사지 잘하는 곳 추천해 줘');
}

/** 꽃집 하나 — services-events-florists leaf fixture (seoul-gangnam) */
export function floristQuestion(region = 'seoul-gangnam'): GenrankQuestionResult {
  return makeQuestionResult('services-events-florists', region, [
    { id: 'fl-one', name: '꽃집 하나', mentions: { 0: 1, 5: 1 }, citations: {
      0: [cite('https://map.example.com/f', 'map.example.com', 'directory')],
      5: [cite('https://siksin.example.com/f', 'siksin.example.com', 'directory')],
    } },
  ], '강남 꽃집 추천해 줘');
}
