import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import FilterChips from '@/components/FilterChips';
import PlaceDrawer from '@/components/PlaceDrawer';
import CoursePanel from '@/components/CoursePanel';
import { SetupNotice } from '@/components/States';
import type { ChipsState, CourseResponse, Spot, TrustResult } from '@/lib/types';

const trust: TrustResult = {
  trustScore: 40, riskScore: 60, verdict: 'hype',
  reasons: [
    { code: 'surface', points: 30, label: '표면 편중', detail: "언급한 AI 표면: Claude Haiku 5.5 1곳" },
    { code: 'citationDomains', points: 20, label: '출처 빈곤', detail: '인용 도메인: blog.naver.com 1개' },
  ],
  positives: [], summary: 'AI 1/6곳 추천 · 단일 출처', disclaimer: '허수 판독은 공개 규칙 기반 휴리스틱이며 사실 판정이 아닙니다.',
};

const spot: Spot = {
  id: 'e-beta', name: '카페 베타', category: '음식점 > 카페', sector: 'food', source: 'ai', chips: ['cafe'],
  badges: ['카페·디저트 선택 반영', trust.summary, '지도 실시간 검증', '허수 주의'],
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

const course: CourseResponse = {
  region: { slug: 'seoul-gangdong', name: '강동구', parentName: '서울특별시', hasLeaves: true },
  chips: { situation: [], food: [], hobby: [], mood: [] }, seed: 0,
  generatedAt: '2026-12-21T11:00:00.000Z', updatedAt: '2026-12-19T20:09:05.000+00:00', weekStart: '2026-12-20',
  attribution: '출처: GenRank.com',
  stops: [{ ...spot, id: 'e-alpha', name: '카페 알파', badges: ['AI 5/6곳 추천 · 출처 5개 분산', '지도 실시간 검증'], trust: { ...trust, trustScore: 100, riskScore: 0, verdict: 'verified', reasons: [], summary: 'AI 5/6곳 추천 · 출처 5개 분산' } }],
  legs: [{ fromId: 'anchor', toId: 'e-alpha', meters: 300, minutes: 5 }],
  totalWalkingMin: 5, totalMeters: 300, avgTrust: 100, appliedRules: [], warnings: [],
  candidates: [spot], anchor: { name: '강동구청', lat: 37.53, lng: 127.1235 },
  aiLeaves: [{ leaf: 'places-cafes', question: '강동 카페 추천해 줘', updatedAt: '2026-12-19T20:09:05.000+00:00' }],
  quota: { limit: 1000, remaining: 900, monthLimit: 10000, monthRemaining: 9000, nearLimit: false, exhausted: false, updatedAt: null },
  live: true,
};

function ChipHarness() {
  const [chips, setChips] = useState<ChipsState>({ situation: [], food: [], hobby: [], mood: [] });
  return (
    <FilterChips
      chips={chips}
      onToggle={(sector, chipId) =>
        setChips((prev) => {
          const picked = prev[sector];
          const next = picked.includes(chipId) ? picked.filter((id) => id !== chipId) : picked.length >= 2 ? picked : [...picked, chipId];
          return { ...prev, [sector]: next };
        })
      }
    />
  );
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
});

describe('PlaceDrawer', () => {
  it('renders an accessible dialog with AI matrix, verdict and attribution', () => {
    render(<PlaceDrawer spot={spot} onClose={() => {}} />);
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAccessibleName('카페 베타');
    expect(screen.getByText('AI 6곳 비교 매트릭스')).toBeInTheDocument();
    expect(screen.getAllByText('Claude Haiku 5.5').length).toBeGreaterThan(0);
    expect(screen.getByText(/출처: GenRank.com/)).toBeInTheDocument();
    expect(screen.getByText(/휴리스틱/)).toBeInTheDocument();
    expect(screen.getByText(/실시간 · 저장 안 함/)).toBeInTheDocument();
    expect(dialog.textContent).not.toMatch(/별점|평점|리뷰 수/);
  });

  it('closes on Escape and on the close button', async () => {
    const onClose = vi.fn();
    render(<PlaceDrawer spot={spot} onClose={onClose} />);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole('button', { name: '상세 닫기' }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('renders nothing when no spot is selected', () => {
    const { container } = render(<PlaceDrawer spot={null} onClose={() => {}} />);
    expect(container).toBeEmptyDOMElement();
  });
});

function renderPanel(overrides: Partial<React.ComponentProps<typeof CoursePanel>> = {}) {
  const props: React.ComponentProps<typeof CoursePanel> = {
    regions: [], region: 'seoul-gangdong', onRegion: () => {}, chips: { situation: [], food: [], hobby: [], mood: [] },
    onToggleChip: () => {}, onReshuffle: () => {}, busy: false, health: null, course: null, status: 'loading',
    showSkeleton: false, error: null, onRetry: () => {}, tab: 'course', onTab: () => {}, hype: [spot],
    selectedId: null, onSelectSpot: () => {}, onClearChips: () => {}, ...overrides,
  };
  return { ...render(<CoursePanel {...props} />), props };
}

describe('CoursePanel states', () => {
  it('always shows attribution and last-updated information', () => {
    renderPanel({ status: 'ready', course });
    expect(screen.getAllByText('출처: GenRank.com').length).toBeGreaterThan(0);
    expect(screen.getByText(/마지막 갱신/)).toBeInTheDocument();
    expect(screen.getByText('카페 알파')).toBeInTheDocument();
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

  it('renders the 허수 주의 tab list', async () => {
    const onSelectSpot = vi.fn();
    renderPanel({ status: 'ready', course, tab: 'warn', onSelectSpot });
    expect(screen.getAllByText('카페 베타').length).toBeGreaterThan(0);
    await userEvent.click(screen.getByRole('button', { name: /허수 주의 후보 카페 베타/ }));
    expect(onSelectSpot).toHaveBeenCalledWith('e-beta');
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
