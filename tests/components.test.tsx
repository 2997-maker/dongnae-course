import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import FilterChips from '@/components/FilterChips';
import FilterSheet from '@/components/FilterSheet';
import PlaceDrawer from '@/components/PlaceDrawer';
import CoursePanel from '@/components/CoursePanel';
import RegionPicker, { buildRegionGroups } from '@/components/RegionPicker';
import SubareaChips from '@/components/SubareaChips';
import SummaryTabs from '@/components/SummaryTabs';
import PurposeBar from '@/components/PurposeBar';
import { SetupNotice } from '@/components/States';
import { buildCourseView, limitedSpots, type CourseTab } from '@/lib/course/view';
import type { ChipsState, CourseResponse, Region, Spot, TrustResult } from '@/lib/types';

const trust: TrustResult = {
  trustScore: 40, riskScore: 60, verdict: 'hype', tier: 'limited', tierLabel: '근거 부족',
  reasons: [
    { code: 'surface', points: 30, label: '표면 편중', detail: "언급한 AI 표면: Claude Haiku 5.5 1곳" },
    { code: 'citationDomains', points: 20, label: '출처 빈곤', detail: '인용 도메인: blog.naver.com 1개' },
  ],
  positives: [], summary: 'AI 1/6곳 추천 · 단일 출처', disclaimer: '허수 판독은 공개 규칙 기반 휴리스틱이며 사실 판정이 아닙니다.',
};

const commonTrust: TrustResult = {
  trustScore: 100, riskScore: 0, verdict: 'verified', tier: 'common', tierLabel: 'AI 공통 추천',
  reasons: [], positives: ['AI 표면 5곳'], summary: 'AI 5/6곳 추천 · 출처 5개 분산',
  disclaimer: '허수 판독은 공개 규칙 기반 휴리스틱이며 사실 판정이 아닙니다.',
};

const betaSpot: Spot = {
  id: 'e-beta', name: '카페 베타', category: '음식점 > 카페', sector: 'food', source: 'ai', chips: ['cafe'],
  badges: ['카페·디저트 선택 반영', trust.summary, '근거 부족', '지도 실시간 검증'],
  trust, lat: 37.536, lng: 127.126,
  kakao: { id: 'k-beta', name: '카페 베타', category: '음식점 > 카페', categoryGroupCode: 'CE7', phone: '', address: '서울 강동구 테스트로 1', roadAddress: '서울 강동구 테스트대로 1', url: 'https://place.map.kakao.com/k-beta', lat: 37.536, lng: 127.126, distanceMeters: null },
  ai: {
    leaf: 'places-cafes', question: '강동 카페 추천해 줘', entityId: 'e-beta', surfaceCount: 1, panelSize: 6, rank: 2, meanRank: 2,
    distinctDomains: 1, topDomainShare: 1, citations: [{ url: 'https://blog.naver.com/b/1', domain: 'blog.naver.com', title: '블로그 후기', type: 'portal', models: ['anthropic/claude-haiku-5.5'] }],
    weeks: { from: '2026-11-29', to: '2026-12-20', cells: [{ modelId: 'anthropic/claude-haiku-5.5', name: 'Claude Haiku 5.5', mentions: 1, trials: 4, meanRank: 2 }] },
    matrix: [
      { modelId: 'anthropic/claude-haiku-5.5', name: 'Claude Haiku 5.5', provider: 'Anthropic', mentioned: true, rank: 2, citationCount: 1, excerpt: '카페 베타를 추천합니다', citations: [{ url: 'https://blog.naver.com/b/1', domain: 'blog.naver.com', title: '블로그 후기', type: 'portal' }] },
      { modelId: 'openai/gpt-6-luna', name: 'GPT-6 Luna', provider: 'OpenAI', mentioned: false, rank: null, citationCount: 0, excerpt: '', citations: [] },
    ],
    updatedAt: '2026-12-19T20:09:05.000+00:00',
  },
};

const alphaSpot: Spot = {
  ...betaSpot,
  id: 'e-alpha', name: '카페 알파', badges: [commonTrust.summary, 'AI 공통 추천', '지도 실시간 검증'], trust: commonTrust,
  ai: { ...betaSpot.ai!, entityId: 'e-alpha', surfaceCount: 5, distinctDomains: 5 },
};

const gammaSpot: Spot = {
  ...betaSpot,
  id: 'e-gamma', name: '카페 감마', badges: ['AI 3/6곳 추천 · 출처 3개 분산', 'AI 공통 추천', '지도 실시간 검증'],
  trust: { ...commonTrust, trustScore: 85, summary: 'AI 3/6곳 추천 · 출처 3개 분산' },
  ai: { ...betaSpot.ai!, entityId: 'e-gamma', surfaceCount: 3, distinctDomains: 3 },
  lat: 37.535, lng: 127.1275,
};

const courseLegs = [{ fromId: 'anchor', toId: 'e-alpha', meters: 300, minutes: 5 }];

const course: CourseResponse = {
  region: { slug: 'seoul-gangdong', name: '강동구', parentName: '서울특별시', hasLeaves: true },
  subarea: null, purpose: null, localNote: null,
  chips: { situation: [], food: [], hobby: [], mood: [] }, seed: 0,
  generatedAt: '2026-12-21T11:00:00.000Z', updatedAt: '2026-12-19T20:09:05.000+00:00', weekStart: '2026-12-20',
  attribution: '출처: GenRank.com',
  stops: [alphaSpot],
  legs: courseLegs,
  totalWalkingMin: 5, totalMeters: 300, avgTrust: 100, appliedRules: [], warnings: [],
  plans: [
    { id: 'balanced', title: '균형 코스', subtitle: '취향 반영 · 근거 고른 배치', stops: [alphaSpot], legs: courseLegs, totalWalkingMin: 5, totalMeters: 300, avgTrust: 100, appliedRules: [], warnings: [] },
    { id: 'common', title: 'AI 공통 중심', subtitle: '여러 AI가 함께 꼽은 곳부터', stops: [gammaSpot], legs: [], totalWalkingMin: 3, totalMeters: 200, avgTrust: 85, appliedRules: [], warnings: [] },
  ],
  candidates: [betaSpot, alphaSpot, gammaSpot], anchor: { name: '강동구청', lat: 37.53, lng: 127.1235 },
  aiLeaves: [{ leaf: 'places-cafes', question: '강동 카페 추천해 줘', updatedAt: '2026-12-19T20:09:05.000+00:00' }],
  quota: { limit: 1000, remaining: 900, monthLimit: 10000, monthRemaining: 9000, nearLimit: false, exhausted: false, updatedAt: null },
  live: true,
};

const EMPTY: ChipsState = { situation: [], food: [], hobby: [], mood: [] };

function nextChips(prev: ChipsState, sector: keyof ChipsState, chipId: string): ChipsState {
  const picked = prev[sector];
  const next = picked.includes(chipId) ? picked.filter((id) => id !== chipId) : picked.length >= 2 ? picked : [...picked, chipId];
  return next === picked ? prev : { ...prev, [sector]: next };
}

function ChipHarness() {
  const [chips, setChips] = useState<ChipsState>(EMPTY);
  return <FilterChips chips={chips} onToggle={(sector, chipId) => setChips((prev) => nextChips(prev, sector, chipId))} />;
}

describe('FilterChips', () => {
  it('toggles chips and allows at most two per sector (third chip is off/aria-disabled)', async () => {
    const user = userEvent.setup();
    render(<ChipHarness />);
    const japanese = screen.getByRole('button', { name: '일식' });
    const cafe = screen.getByRole('button', { name: '카페·디저트' });
    const brunch = screen.getByRole('button', { name: '브런치' });

    expect(japanese).toHaveAttribute('aria-pressed', 'false');
    await user.click(japanese);
    expect(japanese).toHaveAttribute('aria-pressed', 'true');
    await user.click(cafe);
    expect(cafe).toHaveAttribute('aria-pressed', 'true');
    expect(brunch).toHaveAttribute('aria-disabled', 'true');
    expect(brunch.className).toContain('off');

    await user.click(brunch);
    expect(brunch).toHaveAttribute('aria-pressed', 'false');

    await user.click(japanese);
    expect(japanese).toHaveAttribute('aria-pressed', 'false');
    expect(brunch).not.toHaveAttribute('aria-disabled');
  });

  it('shows the expanded GenRank-backed and Kakao-realtime chips with a subtle source legend', () => {
    render(<ChipHarness />);
    for (const label of ['한식', '중식', '일식', '양식·파스타', '브런치', '카페·디저트', '분식', '고기·구이']) {
      expect(screen.getByRole('button', { name: label })).toBeInTheDocument();
    }
    for (const label of ['스터디카페', '사진관', '꽃집', '스파·마사지', '헤어', '네일', '헬스·요가', '캠핑장', '골프', 'LP·음반샵', '독립서점', '빈티지·편집샵', '전시']) {
      expect(screen.getByRole('button', { name: label })).toBeInTheDocument();
    }
    expect(screen.getByRole('button', { name: '한식' })).toHaveAttribute('data-source', 'genrank');
    expect(screen.getByRole('button', { name: '분식' })).toHaveAttribute('data-source', 'kakao');
    expect(screen.getByRole('button', { name: '스파·마사지' })).toHaveAttribute('data-source', 'genrank');
    expect(screen.getByRole('button', { name: 'LP·음반샵' })).toHaveAttribute('data-source', 'kakao');
    expect(screen.getByRole('button', { name: '한식' }).querySelector('.csrc.genrank')).not.toBeNull();
    expect(screen.getByRole('button', { name: '분식' }).querySelector('.csrc.kakao')).not.toBeNull();
    expect(screen.getByText('AI 지수 연동')).toBeInTheDocument();
    expect(screen.getByText('지도 실시간')).toBeInTheDocument();
  });
});

function SheetHarness() {
  const [draft, setDraft] = useState<ChipsState>(EMPTY);
  const [draftPurpose, setDraftPurpose] = useState<string | null>(null);
  const [draftConsensus, setDraftConsensus] = useState(false);
  const [applied, setApplied] = useState<{ chips: ChipsState; purpose: string | null; consensus: boolean }>({ chips: EMPTY, purpose: null, consensus: false });
  const [open, setOpen] = useState(false);
  const total = (value: ChipsState) => value.situation.length + value.food.length + value.hobby.length + value.mood.length;
  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>open-filter</button>
      <output data-testid="applied">{total(applied.chips)}</output>
      <output data-testid="applied-purpose">{applied.purpose ?? 'none'}</output>
      <output data-testid="applied-consensus">{String(applied.consensus)}</output>
      {open ? (
        <FilterSheet
          draft={draft}
          purpose={draftPurpose}
          consensusOnly={draftConsensus}
          onToggle={(sector, chipId) => setDraft((prev) => nextChips(prev, sector, chipId))}
          onPurpose={setDraftPurpose}
          onConsensus={setDraftConsensus}
          onClear={() => {
            setDraft(EMPTY);
            setDraftPurpose(null);
            setDraftConsensus(false);
          }}
          onApply={() => {
            setApplied({ chips: draft, purpose: draftPurpose, consensus: draftConsensus });
            setOpen(false);
          }}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </div>
  );
}

describe('FilterSheet', () => {
  it('stages chip picks, purpose and candidate scope as a draft and applies them only on 코스 적용', async () => {
    const user = userEvent.setup();
    render(<SheetHarness />);
    await user.click(screen.getByRole('button', { name: 'open-filter' }));
    expect(screen.getByRole('dialog', { name: '필터' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '일식' }));
    expect(screen.getByRole('button', { name: '일식' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('applied')).toHaveTextContent('0');

    await user.click(screen.getByRole('button', { name: '카페·디저트' }));
    expect(screen.getByRole('button', { name: '브런치' })).toHaveAttribute('aria-disabled', 'true');

    await user.click(screen.getByRole('button', { name: '꾸미기·볼일' }));
    await user.click(screen.getByRole('button', { name: 'AI 공통만' }));
    expect(screen.getByTestId('applied-purpose')).toHaveTextContent('none');
    expect(screen.getByTestId('applied-consensus')).toHaveTextContent('false');

    await user.click(screen.getByRole('button', { name: '초기화' }));
    expect(screen.getByRole('button', { name: '일식' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: '꾸미기·볼일' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: '전체 후보' })).toHaveAttribute('aria-pressed', 'true');

    await user.click(screen.getByRole('button', { name: '양식·파스타' }));
    await user.click(screen.getByRole('button', { name: '먹고 쉬기' }));
    await user.click(screen.getByRole('button', { name: 'AI 공통만' }));
    await user.click(screen.getByRole('button', { name: '코스 적용' }));
    expect(screen.getByTestId('applied')).toHaveTextContent('1');
    expect(screen.getByTestId('applied-purpose')).toHaveTextContent('eat');
    expect(screen.getByTestId('applied-consensus')).toHaveTextContent('true');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('closes on Escape without applying the draft', async () => {
    const user = userEvent.setup();
    render(<SheetHarness />);
    await user.click(screen.getByRole('button', { name: 'open-filter' }));
    await user.click(screen.getByRole('button', { name: '일식' }));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByTestId('applied')).toHaveTextContent('0');
  });
});

describe('PlaceDrawer', () => {
  it('renders an accessible dialog with AI matrix, calm tier wording and attribution', () => {
    render(<PlaceDrawer spot={betaSpot} onClose={() => {}} />);
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAccessibleName('카페 베타');
    expect(screen.getByText('AI 6곳 비교 매트릭스')).toBeInTheDocument();
    expect(screen.getAllByText('Claude Haiku 5.5').length).toBeGreaterThan(0);
    expect(screen.getByText(/출처: GenRank.com/)).toBeInTheDocument();
    expect(screen.getByText(/휴리스틱/)).toBeInTheDocument();
    expect(screen.getByText(/실시간 · 저장 안 함/)).toBeInTheDocument();
    expect(screen.getAllByText('근거 부족').length).toBeGreaterThan(0);
    expect(screen.getByText('근거가 적어 방문 전에 한 번 더 확인해 보세요')).toBeInTheDocument();
    expect(dialog.textContent).not.toMatch(/별점|평점|리뷰 수|허수 주의/);
  });

  it('closes on Escape and on the close button', async () => {
    const onClose = vi.fn();
    render(<PlaceDrawer spot={betaSpot} onClose={onClose} />);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole('button', { name: '상세 닫기' }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('renders nothing when no spot is selected', () => {
    const { container } = render(<PlaceDrawer spot={null} onClose={() => {}} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('links the GenRank region index, entity page and attribution source', () => {
    render(<PlaceDrawer spot={betaSpot} regionSlug="seoul-gangdong" onClose={() => {}} />);
    const regionLink = screen.getByRole('link', { name: 'GenRank.com 지역 지수' });
    expect(regionLink).toHaveAttribute('href', 'https://www.genrank.com/ko-kr/c/places-cafes/r/seoul-gangdong');
    expect(regionLink).toHaveAttribute('target', '_blank');
    expect(regionLink).toHaveAttribute('rel', 'noopener noreferrer');

    const entityLink = screen.getByRole('link', { name: 'GenRank.com에서 이 장소의 AI 지수 보기' });
    expect(entityLink).toHaveAttribute('href', 'https://www.genrank.com/ko-kr/e/e-beta');
    expect(entityLink).toHaveAttribute('target', '_blank');

    const sourceLink = screen.getByRole('link', { name: '출처: GenRank.com' });
    expect(sourceLink).toHaveAttribute('href', 'https://www.genrank.com/ko-kr/c/places-cafes/r/seoul-gangdong');
    expect(sourceLink).toHaveAttribute('rel', 'noopener noreferrer');
  });
});

type PanelProps = React.ComponentProps<typeof CoursePanel>;

function renderPanel(overrides: Partial<PanelProps> & { customIds?: string[] } = {}) {
  const { customIds = [], ...rest } = overrides;
  const base: PanelProps = {
    regions: [], region: 'seoul-gangdong', onRegion: () => {}, subareas: [], subarea: null, onSubarea: () => {},
    chips: EMPTY, onToggleChip: () => {}, purpose: null, onPurpose: () => {}, consensusOnly: false, onReshuffle: () => {}, busy: false, health: null, course: null, view: null,
    status: 'loading', showSkeleton: false, error: null, onRetry: () => {}, tab: 'plans' as CourseTab, onTab: () => {},
    limited: [], selectedId: null, onSelectSpot: () => {}, onClearChips: () => {}, onPlanIndex: () => {},
    onToggleCustom: () => {}, onClearCustom: () => {}, onConsensus: () => {},
  };
  const merged: PanelProps = { ...base, ...rest };
  if (!merged.course) merged.view = null;
  else if (!('view' in rest)) {
    merged.limited = limitedSpots(merged.course);
    merged.view = buildCourseView(merged.course, { tab: merged.tab, planIndex: 0, customIds, consensusOnly: false });
  }
  const props = merged;
  return { ...render(<CoursePanel {...props} />), props };
}

describe('CoursePanel states', () => {
  it('always shows attribution and last-updated information', () => {
    renderPanel({ status: 'ready', course });
    expect(screen.getAllByText('출처: GenRank.com').length).toBeGreaterThan(0);
    expect(screen.getByText(/마지막 갱신/)).toBeInTheDocument();
    expect(screen.getByText('카페 알파')).toBeInTheDocument();
  });

  it('shows the one-line service tagline and a linked GenRank source with the measurement week', () => {
    renderPanel({ status: 'ready', course });
    expect(screen.getByText('나간 김에 다 끝내는 15분 도보 동네 코스')).toBeInTheDocument();
    expect(screen.getByText('나간김에')).toBeInTheDocument();
    const sourceLink = screen.getByRole('link', { name: '출처: GenRank.com' });
    expect(sourceLink).toHaveAttribute('href', 'https://www.genrank.com/ko-kr/c/places-cafes/r/seoul-gangdong');
    expect(sourceLink).toHaveAttribute('target', '_blank');
    expect(sourceLink).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getByText('2026-51 주 측정')).toBeInTheDocument();
  });

  it('falls back to the GenRank region hub link when the course is not loaded yet', () => {
    renderPanel({ status: 'loading' });
    const sourceLink = screen.getByRole('link', { name: '출처: GenRank.com' });
    expect(sourceLink).toHaveAttribute('href', 'https://www.genrank.com/ko-kr/r');
  });

  it('shows a human summary and three view tabs (추천 코스 / 직접 담기 / 근거 부족) without scores', () => {
    const { container } = renderPanel({ status: 'ready', course });
    expect(screen.getByText('1곳')).toBeInTheDocument();
    expect(screen.getByText(/도보 약 \d+분/)).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: '추천 코스' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: '직접 담기' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: '근거 부족 (1)' })).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/평균 AI 신뢰도|허수 주의/);
    expect(container.querySelector('.trustbar')).toBeNull();
    expect(container.querySelector('.badge')).toBeNull();
  });

  it('renders multi-plan switcher tabs and reports plan selection', async () => {
    const onPlanIndex = vi.fn();
    renderPanel({ status: 'ready', course, onPlanIndex });
    const planTabs = screen.getByRole('tablist', { name: '추천 코스 플랜' });
    const tabs = within(planTabs).getAllByRole('tab');
    expect(tabs.map((tab) => tab.textContent)).toEqual(['균형 코스1곳 · 5분', 'AI 공통 중심1곳 · 3분']);
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
    await userEvent.click(tabs[1]);
    expect(onPlanIndex).toHaveBeenCalledWith(1);
    expect(screen.getByText('카페 알파')).toBeInTheDocument();
  });

  it('switches to the 직접 담기 builder: grouped candidates, add toggles and a live selected-stops bar', async () => {
    const onToggleCustom = vi.fn();
    const onClearCustom = vi.fn();
    renderPanel({ status: 'ready', course, tab: 'builder', onToggleCustom, onClearCustom, customIds: ['e-alpha'] });
    expect(screen.getByRole('tab', { name: '직접 담기' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('담은 곳 1곳')).toBeInTheDocument();
    expect(screen.getAllByText(/도보 약 \d+분/).length).toBeGreaterThan(0);
    expect(screen.getByRole('region', { name: '카페·디저트 후보' })).toBeInTheDocument();
    const rows = screen.getAllByRole('button', { name: /상세 보기$/ });
    expect(rows.length).toBe(3);
    await userEvent.click(screen.getByRole('button', { name: '카페 베타 담기' }));
    expect(onToggleCustom).toHaveBeenCalledWith('e-beta');
    expect(screen.getByRole('button', { name: '카페 알파 담기 해제' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '초기화' }));
    expect(onClearCustom).toHaveBeenCalledTimes(1);
  });

  it('filters by consensus with the 전체 후보 / AI 공통만 toggle inside the filter sheet', async () => {
    const onConsensus = vi.fn();
    renderPanel({ status: 'ready', course, onConsensus });
    await userEvent.click(screen.getByRole('button', { name: /^필터/ }));
    await userEvent.click(screen.getByRole('button', { name: 'AI 공통만' }));
    await userEvent.click(screen.getByRole('button', { name: '코스 적용' }));
    expect(onConsensus).toHaveBeenCalledWith(true);
  });

  it('moves the sub-area note into the (i) info popover instead of stacking it above the list', async () => {
    renderPanel({ status: 'ready', course: { ...course, subarea: '성수' } });
    expect(screen.getByRole('note', { hidden: true })).toHaveAttribute('hidden');
    await userEvent.click(screen.getByRole('button', { name: '안내 보기' }));
    expect(screen.getByRole('note')).toHaveTextContent('AI 지수는 강동구 기준 · 동선은 성수 중심');
  });

  it('collapses all filters into one 필터 button and applies chip picks on 코스 적용', async () => {
    const onToggleChip = vi.fn();
    renderPanel({ status: 'ready', course, onToggleChip });
    expect(screen.queryByRole('button', { name: '일식' })).not.toBeInTheDocument();
    const filterBtn = screen.getByRole('button', { name: '필터' });
    expect(filterBtn).toHaveAttribute('aria-expanded', 'false');
    expect(filterBtn.querySelector('.filter-count')).toBeNull();
    await userEvent.click(filterBtn);
    expect(screen.getByRole('dialog', { name: '필터' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '일식' }));
    expect(onToggleChip).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: '코스 적용' }));
    expect(onToggleChip).toHaveBeenCalledWith('food', 'japanese');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows an active count badge on the 필터 button for selected chips, purpose and candidate scope', () => {
    renderPanel({ status: 'ready', course, chips: { ...EMPTY, food: ['japanese'] }, purpose: 'care', consensusOnly: true });
    const filterBtn = screen.getByRole('button', { name: /^필터/ });
    expect(filterBtn.querySelector('.filter-count')?.textContent).toBe('3');
    expect(filterBtn).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('button', { name: '카페·디저트' })).not.toBeInTheDocument();
  });

  it('does not repeat the region/disclaimer banners above the course list', () => {
    renderPanel({ status: 'ready', course: { ...course, subarea: '성수', localNote: '강동구 AI 추천은 상권에 집중돼 있어 성수 반경 내 지도 실시간 장소를 함께 묶었어요' } });
    expect(document.querySelector('.subnote')).toBeNull();
    expect(screen.getByRole('note', { hidden: true })).toHaveAttribute('hidden');
  });

  it('keeps only quiet leg text on the timeline and a single subtle Kakao directions icon per stop', () => {
    renderPanel({ status: 'ready', course });
    const links = screen.getAllByRole('link', { name: /카카오맵 길찾기/ });
    expect(links).toHaveLength(1);
    expect(links[0].textContent).toBe('');
    expect(links[0]).toHaveAttribute('aria-label', '카페 알파 카카오맵 길찾기');
  });

  it('opens a (i) popover with the walking estimate and heuristic notes', async () => {
    renderPanel({ status: 'ready', course });
    await userEvent.click(screen.getByRole('button', { name: '안내 보기' }));
    expect(screen.getByRole('note')).toHaveTextContent(/직선거리/);
    expect(screen.getByRole('note')).toHaveTextContent(/휴리스틱/);
  });

  it('renders the 카카오맵 길찾기 external link on located stops and keeps the local realtime note in the (i) popover', async () => {
    renderPanel({
      status: 'ready',
      course: { ...course, localNote: '광진구 AI 추천은 상권에 집중돼 있어 군자 반경 내 지도 실시간 장소를 함께 묶었어요' },
    });
    const links = screen.getAllByRole('link', { name: /카카오맵 길찾기/ });
    expect(links.length).toBeGreaterThan(0);
    expect(links[0]).toHaveAttribute('href', 'https://map.kakao.com/link/to/%EC%B9%B4%ED%8E%98%20%EC%95%8C%ED%8C%8C,37.536,127.126');
    expect(links[0]).toHaveAttribute('target', '_blank');
    expect(links[0]).toHaveAttribute('rel', 'noopener noreferrer');
    await userEvent.click(screen.getByRole('button', { name: '안내 보기' }));
    expect(screen.getByRole('note')).toHaveTextContent(/군자 반경 내 지도 실시간 장소를 함께 묶었어요/);
  });

  it('renders a skeleton while loading (after the 300ms delay)', () => {
    const { container } = renderPanel({ status: 'loading', showSkeleton: true });
    expect(container.querySelector('.skeleton')).not.toBeNull();
  });

  it('renders an error state with a retry button', async () => {
    const onRetry = vi.fn();
    renderPanel({ status: 'error', error: { name: 'ApiRequestError', message: 'GenRank에 연결하지 못했습니다', code: 'UPSTREAM', status: 502 } as never, onRetry });
    expect(screen.getByRole('alert')).toHaveTextContent('GenRank에 연결하지 못했습니다');
    await userEvent.click(screen.getByRole('button', { name: '다시 시도' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('renders the empty state with a chip reset action', async () => {
    const onClearChips = vi.fn();
    renderPanel({ status: 'empty', onClearChips });
    expect(screen.getByText('이 조합의 후보가 없어요')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '칩 모두 해제' }));
    expect(onClearChips).toHaveBeenCalledTimes(1);
  });

  it('renders the 근거 부족 candidate list with calm wording and no 허수 jargon', async () => {
    const onSelectSpot = vi.fn();
    const { container } = renderPanel({ status: 'ready', course, tab: 'limited', onSelectSpot });
    expect(screen.getAllByText('카페 베타').length).toBeGreaterThan(0);
    expect(container.textContent).not.toMatch(/허수 주의/);
    await userEvent.click(screen.getByRole('button', { name: /근거 부족 후보 카페 베타/ }));
    expect(onSelectSpot).toHaveBeenCalledWith('e-beta');
  });
});

describe('SummaryTabs', () => {
  it('renders 추천 코스 / 직접 담기 / 근거 부족 tabs and disables the limited tab when count is 0', async () => {
    const onTab = vi.fn();
    const { rerender } = render(<SummaryTabs course={course} summary={{ stops: 3, minutes: 14 }} tab="plans" limitedCount={0} onTab={onTab} />);
    expect(screen.getByText('3곳')).toBeInTheDocument();
    expect(screen.getByText('도보 약 14분')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: '근거 부족 (0)' })).toBeDisabled();
    await userEvent.click(screen.getByRole('tab', { name: '직접 담기' }));
    expect(onTab).toHaveBeenCalledWith('builder');
    rerender(<SummaryTabs course={course} summary={{ stops: 3, minutes: 14 }} tab="builder" limitedCount={2} onTab={onTab} />);
    await userEvent.click(screen.getByRole('tab', { name: '근거 부족 (2)' }));
    expect(onTab).toHaveBeenCalledWith('limited');
  });
});

describe('SubareaChips', () => {
  it('renders 전체 plus alias chips and toggles the active sub-area', async () => {
    const onChange = vi.fn();
    render(<SubareaChips options={['성수', '왕십리', '옥수', '금호']} value={null} onChange={onChange} />);
    const total = screen.getByRole('button', { name: '전체' });
    expect(total).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(screen.getByRole('button', { name: '성수' }));
    expect(onChange).toHaveBeenCalledWith('성수');
    await userEvent.click(total);
    expect(onChange).toHaveBeenCalledWith(null);
  });

  it('renders nothing when there are no sub-area aliases', () => {
    const { container } = render(<SubareaChips options={[]} value={null} onChange={() => {}} />);
    expect(container).toBeEmptyDOMElement();
  });
});

const REGION_FIXTURE: Region[] = [
  { id: 'busan', slug: 'busan', level: 'sido', parent_id: null, name_ko: '부산광역시', name_en: 'Busan', aliases: ['부산'], leaves: [] },
  { id: 'gyeonggi', slug: 'gyeonggi', level: 'sido', parent_id: null, name_ko: '경기도', name_en: 'Gyeonggi', aliases: ['경기'], leaves: [] },
  { id: 'seoul', slug: 'seoul', level: 'sido', parent_id: null, name_ko: '서울특별시', name_en: 'Seoul', aliases: ['서울'], leaves: [] },
  { id: 'incheon', slug: 'incheon', level: 'sido', parent_id: null, name_ko: '인천광역시', name_en: 'Incheon', aliases: ['인천'], leaves: [] },
  { id: 'busan-haeundae', slug: 'busan-haeundae', level: 'sigungu', parent_id: 'busan', name_ko: '해운대구', name_en: null, aliases: ['해운대'], leaves: [] },
  { id: 'seoul-seongdong', slug: 'seoul-seongdong', level: 'sigungu', parent_id: 'seoul', name_ko: '성동구', name_en: null, aliases: ['성수', '성동구', '성수동', '왕십리', '옥수', '금호'], leaves: [] },
  { id: 'seoul-gangnam', slug: 'seoul-gangnam', level: 'sigungu', parent_id: 'seoul', name_ko: '강남구', name_en: null, aliases: ['강남'], leaves: [] },
  { id: 'suwon', slug: 'gg-suwon', level: 'sigungu', parent_id: 'gyeonggi', name_ko: '수원시', name_en: null, aliases: ['수원'], leaves: [] },
  { id: 'incheon-songdo', slug: 'incheon-songdo', level: 'sigungu', parent_id: 'incheon', name_ko: '연수구', name_en: null, aliases: ['송도'], leaves: [] },
];

describe('RegionPicker ordering', () => {
  it('orders sido groups metropolitan-first (서울 → 경기 → 인천 → 광역시 → 도) and children in Korean order', () => {
    const groups = buildRegionGroups(REGION_FIXTURE);
    expect(groups.map((group) => group.label)).toEqual(['서울특별시', '경기도', '인천광역시', '부산광역시']);
    expect(groups[0].children.map((region) => region.name_ko)).toEqual(['강남구', '성동구']);
  });

  it('starts the open dropdown at Seoul instead of Busan and filters by alias search', async () => {
    const { container } = render(<RegionPicker regions={REGION_FIXTURE} value="seoul-seongdong" onChange={() => {}} />);
    await userEvent.click(screen.getByRole('button', { name: /지역 선택/ }));
    const groups = [...container.querySelectorAll('.hood-group')].map((node) => node.textContent);
    expect(groups[0]).toBe('서울특별시');
    expect(groups).toEqual(['서울특별시', '경기도', '인천광역시', '부산광역시']);
    const items = [...container.querySelectorAll('.hood-item .hi-main b')].map((node) => node.textContent);
    expect(items.slice(0, 2)).toEqual(['강남구', '성동구']);
    await userEvent.type(screen.getByRole('searchbox', { name: '지역 검색' }), '성수');
    expect(container.querySelectorAll('.hood-item')).toHaveLength(1);
    expect(container.querySelector('.hood-item .hi-main b')?.textContent).toBe('성동구');
  });
});

describe('RegionPicker childless sidos (G10)', () => {
  it('exposes 제주특별자치도 · 세종특별자치시 · 울산광역시 as selectable regions in the picker and search', async () => {
    const withSidos: Region[] = [
      ...REGION_FIXTURE,
      { id: 'jeju', slug: 'jeju', level: 'sido', parent_id: null, name_ko: '제주특별자치도', name_en: null, aliases: ['제주', '제주시'], leaves: [] },
      { id: 'sejong', slug: 'sejong', level: 'sido', parent_id: null, name_ko: '세종특별자치시', name_en: null, aliases: ['세종'], leaves: [] },
      { id: 'ulsan', slug: 'ulsan', level: 'sido', parent_id: null, name_ko: '울산광역시', name_en: null, aliases: ['울산'], leaves: [] },
    ];
    const groups = buildRegionGroups(withSidos);
    expect(groups.find((group) => group.label === '제주특별자치도')?.children.map((region) => region.slug)).toEqual(['jeju']);
    expect(groups.find((group) => group.label === '세종특별자치시')?.children.map((region) => region.slug)).toEqual(['sejong']);
    expect(groups.find((group) => group.label === '울산광역시')?.children.map((region) => region.slug)).toEqual(['ulsan']);
    const { container } = render(<RegionPicker regions={withSidos} value="seoul-seongdong" onChange={() => {}} />);
    await userEvent.click(screen.getByRole('button', { name: /지역 선택/ }));
    const labels = [...container.querySelectorAll('.hood-item .hi-main b')].map((node) => node.textContent);
    expect(labels).toEqual(expect.arrayContaining(['제주특별자치도', '세종특별자치시', '울산광역시']));
    await userEvent.type(screen.getByRole('searchbox', { name: '지역 검색' }), '제주');
    expect(container.querySelectorAll('.hood-item')).toHaveLength(1);
    expect(container.querySelector('.hood-item .hi-main b')?.textContent).toBe('제주특별자치도');
  });
});

describe('PurposeBar (「오늘 뭐 하러 나가세요?」)', () => {
  it('renders the four 1-tap presets and toggles the active purpose', async () => {
    const onChange = vi.fn();
    const { rerender } = render(<PurposeBar value={null} onChange={onChange} />);
    expect(screen.getByText('오늘 뭐 하러 나가세요?')).toBeInTheDocument();
    for (const label of ['먹고 쉬기', '취향·문화', '꾸미기·볼일', '바람 쐬기']) {
      expect(screen.getByRole('button', { name: label })).toHaveAttribute('aria-pressed', 'false');
    }
    await userEvent.click(screen.getByRole('button', { name: '꾸미기·볼일' }));
    expect(onChange).toHaveBeenCalledWith('care');
    rerender(<PurposeBar value="care" onChange={onChange} />);
    expect(screen.getByRole('button', { name: '꾸미기·볼일' })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(screen.getByRole('button', { name: '꾸미기·볼일' }));
    expect(onChange).toHaveBeenLastCalledWith(null);
  });
});

describe('SetupNotice', () => {
  it('lists missing server env vars instead of showing fake data', () => {
    render(
      <SetupNotice health={{ genrank: false, kakaoLocal: true, kakaoMap: false, quota: course.quota }} />,
    );
    expect(screen.getByText('서버 환경변수 GENRANK_API_KEY / KAKAO_REST_API_KEY가 설정되지 않았습니다')).toBeInTheDocument();
    expect(screen.getByText('GENRANK_API_KEY')).toBeInTheDocument();
    expect(screen.getByText('미설정')).toBeInTheDocument();
  });
});
