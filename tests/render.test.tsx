import { afterEach, describe, expect, it, vi } from 'vitest';
import { configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import AnboinApp from '@/components/AnboinApp';

// 다른 테스트 파일과 병렬로 돌 때도 비동기 UI 갱신을 넉넉히 기다린다
configure({ asyncUtilTimeout: 4000 });
import { getDataset, getKindData } from '@/lib/anboin/data';
import {
  DEFAULT_CENTER,
  LIVE_ERROR_TITLE,
  SLOW_RESPONSE_TEXT,
} from '@/lib/anboin/live';
import { KEEP_STORAGE_KEY } from '@/lib/anboin/keep';
import { buildSnapshot } from '@/lib/anboin/snapshot';
import type { Kind, LiveAiPin, LivePlace, LivePlacesResponse, MethodRow } from '@/lib/anboin/types';

const NATION = { week: '2026-51', weekStart: '2026-12-20', nModels: 6, regions: 70, sigungu: 67, mentions: 5796, matched: 4665 };

function methodTable(): MethodRow[] {
  const dataset = getDataset();
  return dataset.areas.flatMap((area) =>
    (['cafe', 'dining'] as Kind[]).map((k) => ({
      areaId: area.id,
      areaName: area.name,
      regionSlug: area.kinds[k].regionSlug,
      kind: k,
      kindLabel: area.kinds[k].label,
      total: area.kinds[k].total,
      aiCount: area.kinds[k].aiCount,
      pct: area.kinds[k].pct,
      fwPct: area.kinds[k].fourWeek?.pct ?? null,
    })),
  );
}

function aiPin(i: number, name: string): LiveAiPin {
  return {
    id: String(1466542951 + i),
    name,
    lat: 37.4975 + i * 0.0002,
    lng: 127.0308 + i * 0.0002,
    models: 4,
    rank: 1,
    cat: '커피전문점',
    entityId: `11111111-1111-1111-1111-11111111111${i}`,
    dist: 210 + i,
    regionSlug: 'seoul-gangnam',
  };
}

function fogPlace(id: string, name: string, nearestAI: { name: string; dist: number } | null = { name: '셀렉티드닉스', dist: 150 }): LivePlace {
  return {
    id,
    name,
    cat: '테마카페',
    lat: 37.4978,
    lng: 127.0305,
    dist: 120,
    address: '서울 강남구 역삼동 100',
    ai: null,
    nearestAI,
  };
}

/** 강남역 화면 — 카페 184곳 중 AI 2곳 (98.9% 안 보임) */
function gangnamCafe(): LivePlacesResponse {
  const aiPins = [aiPin(0, '셀렉티드닉스'), aiPin(1, '어니언 역삼')];
  const aiPlace: LivePlace = {
    id: aiPins[0].id,
    name: '셀렉티드닉스',
    cat: '커피전문점',
    lat: aiPins[0].lat,
    lng: aiPins[0].lng,
    dist: 210,
    address: '서울 강남구 역삼동 827-13',
    ai: { models: 4, rank: 1, entityId: aiPins[0].entityId, name: '셀렉티드닉스' },
    nearestAI: null,
  };
  const fog = [
    fogPlace('999001', '안개 카페 A'),
    fogPlace('999002', '안개 카페 B'),
    fogPlace('999003', '안개 카페 C'),
    fogPlace('999004', '안개 카페 D'),
    fogPlace('999005', '안개 카페 E'),
  ];
  return {
    ok: true,
    kind: 'cafe',
    week: '2026-51',
    source: 'GenRank.com',
    spanM: { w: 1500, h: 1200 },
    tooWide: false,
    guide: null,
    total: 184,
    shown: aiPins.length + fog.length,
    aiCount: 2,
    invisible: 182,
    pct: 98.9,
    aiPins,
    places: [aiPlace, ...fog],
    nearestAI: { name: '셀렉티드닉스', dist: 210, lat: 37.4975, lng: 127.0308, regionSlug: 'seoul-gangnam' },
    region: { slug: 'seoul-gangnam', name: '강남구', sido: '서울', question: '강남 카페 추천해 줘', leaf: 'places-cafes' },
    cached: false,
  };
}

/** 강남역 화면 — 음식점 300곳 중 AI 6곳 (98.0% 안 보임) */
function gangnamDining(): LivePlacesResponse {
  const base = gangnamCafe();
  const aiPins = Array.from({ length: 6 }, (_, i) => ({ ...aiPin(i, `AI 음식점 ${i}`), cat: '한식' }));
  const fog = [fogPlace('999101', '안개 식당 A', { name: 'AI 음식점 0', dist: 180 })];
  return {
    ...base,
    kind: 'dining',
    total: 300,
    shown: aiPins.length + fog.length,
    aiCount: 6,
    invisible: 294,
    pct: 98.0,
    aiPins,
    places: [...fog],
  };
}

/** 망원동 화면 — 카페 266곳 중 AI 11곳 (95.9% 안 보임) */
function mangwonCafe(): LivePlacesResponse {
  const base = gangnamCafe();
  const aiPins = Array.from({ length: 11 }, (_, i) => ({
    ...aiPin(i, `망원 AI 카페 ${i}`),
    lat: 37.5568 + i * 0.0002,
    lng: 126.9013 + i * 0.0002,
    regionSlug: 'seoul-mapo',
  }));
  const fog = [fogPlace('888001', '망원 안개 카페', { name: '망원 AI 카페 0', dist: 140 })];
  return {
    ...base,
    total: 266,
    shown: aiPins.length + fog.length,
    aiCount: 11,
    invisible: 255,
    pct: 95.9,
    aiPins,
    places: [...fog],
    nearestAI: { name: '망원 AI 카페 0', dist: 140, lat: 37.5568, lng: 126.9013, regionSlug: 'seoul-mapo' },
    region: { slug: 'seoul-mapo', name: '마포구', sido: '서울', question: '마포 카페 추천해 줘', leaf: 'places-cafes' },
  };
}

const SEARCH_RESULTS = {
  ok: true,
  query: '망원동',
  results: [
    {
      id: 'region:서울 마포구 망원동',
      name: '서울 마포구 망원동',
      category: '지역',
      address: '서울 마포구 망원동',
      lat: 37.556786,
      lng: 126.901347,
      type: 'region',
    },
    {
      id: 'place:1',
      name: '망리단길',
      category: '테마거리',
      address: '서울 마포구 망원동',
      lat: 37.553658,
      lng: 126.905914,
      type: 'place',
    },
  ],
  cached: false,
};

function jsonRes(body: unknown) {
  return { ok: true, status: 200, json: async () => body };
}

type StubOptions = { searchDelayMs?: number; searchBody?: unknown; placesDelayMs?: number; placesEmpty?: boolean; placesError?: boolean };

function emptyCafe(): LivePlacesResponse {
  return {
    ...gangnamCafe(),
    total: 0,
    shown: 0,
    aiCount: 0,
    invisible: 0,
    pct: 0,
    aiPins: [],
    places: [],
    nearestAI: null,
  };
}

function stubFetch(opts: StubOptions = {}) {
  const placesCalls: string[] = [];
  const searchCalls: string[] = [];
  const fetchMock = vi.fn(async (input: unknown) => {
    const url = String(input);
    if (url.startsWith('/api/places')) {
      placesCalls.push(url);
      if (opts.placesDelayMs) await new Promise((r) => setTimeout(r, opts.placesDelayMs));
      if (opts.placesError) {
        return { ok: false, status: 502, json: async () => ({ ok: false, error: '카카오 장소 조회에 실패했습니다' }) };
      }
      if (opts.placesEmpty) return jsonRes(emptyCafe());
      const sp = new URLSearchParams(url.split('?')[1]);
      const cx = Number(sp.get('cx'));
      if (Math.abs(cx - 37.556786) < 0.001) return jsonRes(mangwonCafe());
      if (sp.get('kind') === 'dining') return jsonRes(gangnamDining());
      return jsonRes(gangnamCafe());
    }
    if (url.startsWith('/api/search')) {
      searchCalls.push(url);
      if (opts.searchDelayMs) await new Promise((r) => setTimeout(r, opts.searchDelayMs));
      return jsonRes(opts.searchBody ?? SEARCH_RESULTS);
    }
    throw new Error(`unexpected fetch ${url}`);
  });
  vi.stubGlobal('fetch', fetchMock);
  return { fetchMock, placesCalls, searchCalls };
}

function renderView(
  opts: {
    kind?: Kind;
    center?: { lat: number; lng: number };
    level?: number | null;
    split?: number;
    explicit?: boolean;
    place?: string | null;
    snapshot?: boolean;
  } = {},
) {
  const dataset = getDataset();
  return render(
    <AnboinApp
      kind={opts.kind ?? 'cafe'}
      meta={dataset.meta}
      snapshot={opts.snapshot === false ? null : buildSnapshot('seongsu')}
      initialCenter={opts.center ?? { lat: DEFAULT_CENTER.lat, lng: DEFAULT_CENTER.lng }}
      initialLevel={opts.level ?? null}
      initialSplit={opts.split ?? 42}
      initialSplitExplicit={opts.explicit ?? true}
      initialPlace={opts.place ?? null}
      kakaoKey=""
      table={methodTable()}
      nation={NATION}
    />,
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  window.localStorage.clear();
  window.history.replaceState(null, '', '/');
});

describe('순수 지도 첫 화면 — 고정 동네 칩 없음 · 검색창 · 실시간 핵심 수치', () => {
  it('고정 동네 칩 0개 · 검색창과 카페/음식점 토글 · 로딩 뒤 "현재 화면 카페 184곳 중 98.9% 안 보임"', async () => {
    const { fetchMock, placesCalls } = stubFetch();
    const { container } = renderView();

    // 첫 렌더(실시간 응답 전): 서버 스냅샷(성수 일대 2026-51주 실측)이 먼저 보인다 — "불러오는 중" 빈 화면이 아니다
    expect(screen.getByText('92.7%')).toBeInTheDocument();
    expect(screen.getByText('성수 일대 카페 317곳 중')).toBeInTheDocument();
    expect(screen.getByText('성수 일대 · 카페 317곳 · 2026-51주 실측')).toBeInTheDocument();
    expect(screen.queryByText(/불러오는 중/)).toBeNull();
    expect(screen.queryByText('카페를 불러오는 중…')).toBeNull();

    // 첫 화면 실측 목록 시트 — AI가 본 대표 가게의 개별 GenRank 원문 링크가 바로 보인다
    const sheet = container.querySelector('.ab-sheet') as HTMLElement;
    expect(sheet).toHaveAttribute('data-mode', 'list');
    expect(within(sheet).getByText('어니언 성수')).toBeInTheDocument();
    const firstGenrank = within(sheet).getAllByRole('link', { name: /GenRank 원문/ })[0];
    expect(firstGenrank).toHaveAttribute(
      'href',
      'https://www.genrank.com/ko-kr/e/294ce034-8b14-44e8-a002-3ace4b88fbec',
    );
    // 첫 HTML 실측 시트의 카드마다 가게 개별 페이지(/place/[id]) 「상세 ↗」 링크
    const firstDetail = within(sheet).getAllByRole('link', { name: /상세/ })[0];
    expect(firstDetail).toHaveAttribute('href', '/place/145791269');

    // 고정 동네 칩·'자유 이동' 문구가 없다
    expect(container.querySelectorAll('.ab-area').length).toBe(0);
    expect(container.querySelectorAll('.ab-areas').length).toBe(0);
    expect(screen.queryByRole('link', { name: '성수' })).toBeNull();
    expect(screen.queryByRole('link', { name: '천호' })).toBeNull();
    expect(screen.queryByRole('link', { name: '군자' })).toBeNull();
    expect(screen.queryByRole('link', { name: '홍대' })).toBeNull();
    expect(container.textContent).not.toContain('자유 이동');

    // 검색창 — 역·동네·주소 검색
    const input = screen.getByRole('combobox', { name: '역·동네·주소 검색' });
    expect(input).toHaveAttribute('placeholder', '역·동네·주소 검색');
    expect(input).toHaveValue('');

    // 업종 토글
    expect(screen.getByRole('button', { name: '카페' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: '음식점' })).toHaveAttribute('aria-pressed', 'false');

    // 실시간 응답 도착
    await screen.findByText('98.9%');
    expect(screen.getByText('현재 화면 카페 184곳 중')).toBeInTheDocument();
    expect(screen.getByText('안 보임')).toBeInTheDocument();
    expect(screen.getByText('지도 핀 7곳 · 전체 184곳')).toBeInTheDocument();
    expect(screen.getByText('서울 강남구 · 2026-51주')).toBeInTheDocument();
    expect(screen.getByText(/6개 모델이 이번 주 이름을 부른 곳은 이 화면에 2곳/)).toBeInTheDocument();
    // 실시간 목록 카드에도 상세 링크
    const liveDetail = within(sheet).getAllByRole('link', { name: /상세/ })[0];
    expect(liveDetail).toHaveAttribute('href', '/place/1466542951');
    expect(container.textContent).not.toContain('자유 이동');

    // 핀: AI 2 + 안개 5
    expect(container.querySelectorAll('.ab-pin-ai').length).toBe(2);
    expect(container.querySelectorAll('.ab-pin-fog').length).toBe(5);
    const tags = Array.from(container.querySelectorAll('.ab-tag')).map((el) => el.textContent?.replace(/\s+/g, ' ').trim());
    expect(tags).toEqual(['AI가 본 곳 2곳', '안개 너머 182곳']);

    // 지도 위 요소 유지
    const slider = screen.getByRole('slider');
    expect(slider).toHaveAttribute('aria-valuenow', '42');
    expect(slider).toHaveAttribute('aria-valuemin', '4');
    expect(slider).toHaveAttribute('aria-valuemax', '100');
    expect(screen.getByRole('button', { name: '내 위치의 안개 너머 가게 보기' })).toBeInTheDocument();
    expect(container.querySelector('.ab-stage-credit')?.textContent).toContain('출처: GenRank.com · 2026-51주 측정');

    // 첫 조회는 기본 중심(성수 일대) · 카페 · 레벨 4(390px 간이 지도 폭 기준)
    expect(placesCalls.length).toBeGreaterThan(0);
    const first = new URLSearchParams(placesCalls[0].split('?')[1]);
    expect(first.get('kind')).toBe('cafe');
    expect(Number(first.get('cx'))).toBeCloseTo(DEFAULT_CENTER.lat, 4);
    expect(Number(first.get('cy'))).toBeCloseTo(DEFAULT_CENTER.lng, 4);
    expect(first.get('z')).toBe('4');
    expect(fetchMock).toHaveBeenCalled();

    // 주소창도 지도 화면 쿼리로 동기화
    await waitFor(() => expect(window.location.search).toContain('lat=37.54450'));
    expect(window.location.search).toContain('kind=cafe');
  });

  it('키보드 좌우 키로 커튼을 밀면 위치와 안개가 함께 바뀐다', async () => {
    stubFetch();
    const { container } = renderView();
    await screen.findByText('98.9%');

    const slider = screen.getByRole('slider');
    const stage = container.querySelector('.ab-stage') as HTMLElement;
    const fog = container.querySelector('.ab-fog') as HTMLElement;
    expect(stage).toHaveAttribute('data-split', '42');
    expect(Number(fog.getAttribute('data-alpha'))).toBeCloseTo(0.3, 2);
    expect(fog).toHaveAttribute('data-revealed', 'false');

    fireEvent.keyDown(slider, { key: 'ArrowLeft' });
    fireEvent.keyDown(slider, { key: 'ArrowLeft' });
    expect(slider).toHaveAttribute('aria-valuenow', '34');
    expect(stage).toHaveAttribute('data-split', '34');
    expect(Number(fog.getAttribute('data-alpha'))).toBeLessThan(0.3);
    expect(fog).toHaveAttribute('data-revealed', 'true');

    fireEvent.keyDown(slider, { key: 'End' });
    expect(slider).toHaveAttribute('aria-valuenow', '100');
    fireEvent.keyDown(slider, { key: 'Home' });
    expect(slider).toHaveAttribute('aria-valuenow', '4');
  });

  it('업종 토글을 누르면 같은 화면을 음식점으로 다시 불러온다', async () => {
    const { placesCalls } = stubFetch();
    const { container } = renderView();
    await screen.findByText('98.9%');

    fireEvent.click(screen.getByRole('button', { name: '음식점' }));
    expect(screen.getByRole('button', { name: '음식점' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: '카페' })).toHaveAttribute('aria-pressed', 'false');
    // 업종을 바꾸면 그 업종의 실측 스냅샷이 먼저 보인다 (성수 일대 음식점 902곳 중 97.1%)
    expect(screen.getByText('성수 일대 음식점 902곳 중')).toBeInTheDocument();
    expect(screen.getByText('97.1%')).toBeInTheDocument();
    expect(screen.queryByText('음식점을 불러오는 중…')).toBeNull();

    await screen.findByText('98.0%');
    expect(screen.getByText('현재 화면 음식점 300곳 중')).toBeInTheDocument();
    expect(screen.getByText('지도 핀 7곳 · 전체 300곳')).toBeInTheDocument();
    expect(container.querySelectorAll('.ab-pin-ai').length).toBe(6);
    expect(container.querySelectorAll('.ab-pin-fog').length).toBe(1);
    const last = new URLSearchParams(placesCalls[placesCalls.length - 1].split('?')[1]);
    expect(last.get('kind')).toBe('dining');
  });
});

describe('핀 선택 → 하단 시트', () => {
  it('안개 너머 가게 시트: 0회 배지 · 가장 가까운 AI 가게 · 카카오맵 링크', async () => {
    stubFetch();
    const { container } = renderView({ place: '999001' });
    await screen.findByText('98.9%');
    const sheet = container.querySelector('.ab-sheet') as HTMLElement;
    expect(sheet).toHaveAttribute('data-open', 'true');
    expect(within(sheet).getByText('안개 카페 A')).toBeInTheDocument();
    expect(within(sheet).getByText('AI 6개 모델 언급 0회 · 2026-51주')).toBeInTheDocument();
    expect(within(sheet).getByText(/현재 화면 중심에서 120m/)).toBeInTheDocument();
    expect(within(sheet).getByText(/가장 가까운 AI 언급 가게/)).toBeInTheDocument();
    const link = within(sheet).getByRole('link', { name: /카카오맵에서 보기/ });
    expect(link).toHaveAttribute('href', 'https://place.map.kakao.com/999001');
    expect(within(sheet).getByRole('link', { name: /상세 페이지/ })).toHaveAttribute('href', '/place/999001');

    // 닫으면 실측 목록 시트로 돌아가고, 접기로 시트를 완전히 닫는다
    fireEvent.click(within(sheet).getByRole('button', { name: '닫기' }));
    expect(sheet).toHaveAttribute('data-mode', 'list');
    expect(within(sheet).getByText(/이 화면 카페 184곳 중 182곳\(98.9%\)이 안개 너머/)).toBeInTheDocument();
    fireEvent.click(within(sheet).getByRole('button', { name: '접기' }));
    expect(sheet).toHaveAttribute('data-open', 'false');
    expect(sheet).toHaveAttribute('data-mode', 'closed');
    expect(screen.getByRole('button', { name: /대표 목록 · AI가 본 곳 2곳/ })).toBeInTheDocument();
  });

  it('AI가 본 가게 시트: 모델 언급 수 · GenRank 원문 링크', async () => {
    stubFetch();
    const { container } = renderView({ place: '1466542951' });
    await screen.findByText('98.9%');
    const sheet = container.querySelector('.ab-sheet') as HTMLElement;
    expect(within(sheet).getByText('셀렉티드닉스')).toBeInTheDocument();
    expect(within(sheet).getByText(/AI 6개 모델 중 4곳 언급 · 최고 1위 · 2026-51주/)).toBeInTheDocument();
    const link = within(sheet).getByRole('link', { name: /GenRank 원문에서 보기/ });
    expect(link).toHaveAttribute('href', 'https://www.genrank.com/ko-kr/e/11111111-1111-1111-1111-111111111110');
    expect(within(sheet).getByRole('link', { name: /상세 페이지/ })).toHaveAttribute('href', '/place/1466542951');
  });
});

describe('검색창 — 역·동네·주소 검색 → 지도 이동 + 실시간 갱신', () => {
  it('"망원동" 입력 → /api/search 자동완성 → 첫 결과(동 중심) 선택 → Mapo 실시간 화면으로 갱신', async () => {
    const { placesCalls, searchCalls } = stubFetch();
    const { container } = renderView();
    await screen.findByText('98.9%');

    const input = screen.getByRole('combobox', { name: '역·동네·주소 검색' });
    fireEvent.change(input, { target: { value: '망원동' } });
    expect(input).toHaveAttribute('aria-expanded', 'true');

    const option = await screen.findByRole('button', { name: /^서울 마포구 망원동\s*지역/ });
    expect(searchCalls.length).toBe(1);
    expect(new URLSearchParams(searchCalls[0].split('?')[1]).get('q')).toBe('망원동');
    expect(screen.getByRole('button', { name: /망리단길/ })).toBeInTheDocument();
    expect(container.querySelector('.ab-sr-meta')?.textContent).toContain('지역');

    fireEvent.click(option);

    // 선택하면 검색어가 결과 이름으로 바뀌고 목록은 닫힌다
    expect(input).toHaveValue('서울 마포구 망원동');
    expect(screen.queryByRole('listbox')).toBeNull();

    // 지도가 망원동 좌표로 이동해 다시 조회 → 95.9% · 266곳 · 마포구
    await screen.findByText('95.9%');
    expect(screen.getByText('현재 화면 카페 266곳 중')).toBeInTheDocument();
    expect(screen.getByText('지도 핀 12곳 · 전체 266곳')).toBeInTheDocument();
    expect(screen.getByText('서울 마포구 · 2026-51주')).toBeInTheDocument();
    const tags = Array.from(container.querySelectorAll('.ab-tag')).map((el) => el.textContent?.replace(/\s+/g, ' ').trim());
    expect(tags).toEqual(['AI가 본 곳 11곳', '안개 너머 255곳']);
    expect(container.querySelectorAll('.ab-pin-ai').length).toBe(11);
    expect(container.querySelectorAll('.ab-pin-fog').length).toBe(1);

    const moved = new URLSearchParams(placesCalls[placesCalls.length - 1].split('?')[1]);
    expect(Number(moved.get('cx'))).toBeCloseTo(37.556786, 5);
    expect(Number(moved.get('cy'))).toBeCloseTo(126.901347, 5);
    expect(moved.get('z')).toBe('4');
    expect(moved.get('kind')).toBe('cafe');

    await waitFor(() => expect(window.location.search).toContain('lat=37.55679'));
  });

  it('키보드: ↓·Enter 로 결과를 고르고 Esc 로 목록을 닫는다', async () => {
    const { placesCalls, searchCalls } = stubFetch();
    renderView();
    await screen.findByText('98.9%');
    const input = screen.getByRole('combobox', { name: '역·동네·주소 검색' });
    fireEvent.change(input, { target: { value: '망원동' } });
    const listbox = await screen.findByRole('listbox');
    await waitFor(() => expect(within(listbox).getAllByRole('option').length).toBe(2));
    const options = within(listbox).getAllByRole('option');
    expect(options[0]).toHaveAttribute('aria-selected', 'true');

    fireEvent.keyDown(input, { key: 'Escape' });
    expect(screen.queryByRole('listbox')).toBeNull();

    // Esc 뒤 Enter: 결과가 남아 있으면 첫 결과를 고른다
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(input).toHaveValue('서울 마포구 망원동');
    expect(searchCalls.length).toBe(1);
    await waitFor(() => expect(placesCalls.length).toBeGreaterThan(1));
    const moved = new URLSearchParams(placesCalls[placesCalls.length - 1].split('?')[1]);
    expect(Number(moved.get('cx'))).toBeCloseTo(37.556786, 5);
  });

  it('검색 결과가 없으면 이유와 「검색어 지우기」를, 실패하면 오류 문구와 「다시 시도」를 보여 준다', async () => {
    stubFetch({ searchBody: { ok: true, query: '없는동네', results: [], cached: false } });
    renderView();
    await screen.findByText('98.9%');
    const input = screen.getByRole('combobox', { name: '역·동네·주소 검색' });
    fireEvent.change(input, { target: { value: '없는동네' } });
    expect(await screen.findByText('검색 결과가 없어요')).toBeInTheDocument();
    expect(screen.getByText(/조금 더 길게 입력하거나 다른 이름으로 검색해 보세요/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '검색어 지우기' }));
    expect(input).toHaveValue('');
    expect(screen.queryByRole('listbox')).toBeNull();

    vi.stubGlobal('fetch', vi.fn(async (u: unknown) => {
      const url = String(u);
      if (url.startsWith('/api/search')) return { ok: false, status: 502, json: async () => ({ ok: false, error: '카카오 장소 조회에 실패했습니다' }) };
      return jsonRes(gangnamCafe());
    }));
    fireEvent.change(input, { target: { value: '다른검색' } });
    expect(await screen.findByText('가게 정보를 가져오지 못했어요')).toBeInTheDocument();
    const retry = screen.getByRole('button', { name: '다시 시도' });

    // 다시 시도 → 이번엔 성공하는 검색 API
    vi.stubGlobal('fetch', vi.fn(async (u: unknown) => jsonRes(String(u).startsWith('/api/search') ? SEARCH_RESULTS : gangnamCafe())));
    fireEvent.click(retry);
    expect(await screen.findByRole('button', { name: /^서울 마포구 망원동\s*지역/ })).toBeInTheDocument();
  });
});

describe('빈 결과 · 느린 응답 · 오류 상태 UI (v5.4)', () => {
  it('느린 응답(>1.2s): 기존 스냅샷은 유지한 채 얇은 안내 배너를 띄우고, 응답이 오면 배너를 내린다', async () => {
    stubFetch({ placesDelayMs: 1400 });
    const { container } = renderView();
    expect(screen.getByText('92.7%')).toBeInTheDocument();
    expect(container.querySelector('.ab-slow-banner')).toBeNull();

    expect(await screen.findByText(SLOW_RESPONSE_TEXT)).toBeInTheDocument();
    // 기존 데이터(스냅샷)는 그대로 유지
    expect(screen.getByText('92.7%')).toBeInTheDocument();
    expect(screen.getByText('성수 일대 카페 317곳 중')).toBeInTheDocument();

    // 응답 도착 → 실시간 수치로 바뀌고 배너는 사라진다
    await screen.findByText('98.9%', {}, { timeout: 3000 });
    await waitFor(() => expect(container.querySelector('.ab-slow-banner')).toBeNull());
  });

  it('느린 검색(>1.2s): 드롭다운에 「검색 결과를 찾는 중이에요…」 안내를 띄운다', async () => {
    stubFetch({ searchDelayMs: 1400 });
    renderView();
    await screen.findByText('98.9%');
    const input = screen.getByRole('combobox', { name: '역·동네·주소 검색' });
    fireEvent.change(input, { target: { value: '망원동' } });
    expect(await screen.findByText('검색 중…')).toBeInTheDocument();
    expect(await screen.findByText('검색 결과를 찾는 중이에요… (잠시만 기다려 주세요)')).toBeInTheDocument();
  });

  it('빈 결과(화면 내 0곳): 이유와 「성수로 돌아가기」·「지도 축소」 버튼을 보여 주고 지도를 옮긴다', async () => {
    const { placesCalls } = stubFetch({ placesEmpty: true });
    const { container } = renderView();
    const stateText = await waitFor(() => {
      const el = container.querySelector('.ab-state[data-state="empty"]') as HTMLElement | null;
      expect(el).not.toBeNull();
      return el!.textContent ?? '';
    });
    expect(stateText).toContain('이 화면엔 카페가 0곳이에요');
    expect(stateText).toContain('현재 화면 안에 카카오맵에 등록된 카페가 없습니다');
    expect(screen.getByRole('button', { name: '성수로 돌아가기' })).toBeInTheDocument();

    // 지도 축소 → 한 단계 넓은 z=5 로 다시 조회 (대기 중 재조회로 카드가 바뀔 수 있어 매번 다시 찾는다)
    const before = placesCalls.length;
    fireEvent.click(await screen.findByRole('button', { name: '지도 축소' }));
    await waitFor(() => {
      expect(placesCalls.length).toBeGreaterThan(before);
      const last = new URLSearchParams(placesCalls[placesCalls.length - 1].split('?')[1]);
      expect(last.get('z')).toBe('5');
    });

    // 성수로 돌아가기 → 기본 중심(성수 일대 · z=4)으로 이동해 다시 조회
    const beforeBack = placesCalls.length;
    fireEvent.click(await screen.findByRole('button', { name: '성수로 돌아가기' }));
    await waitFor(() => {
      expect(placesCalls.length).toBeGreaterThan(beforeBack);
      const last = new URLSearchParams(placesCalls[placesCalls.length - 1].split('?')[1]);
      expect(Number(last.get('cx'))).toBeCloseTo(DEFAULT_CENTER.lat, 4);
      expect(Number(last.get('cy'))).toBeCloseTo(DEFAULT_CENTER.lng, 4);
      expect(last.get('z')).toBe('4');
    });
  });

  it('빈 결과 상태에서 검색어가 있으면 「검색어 지우기」가 보이고 검색어를 지운다', async () => {
    stubFetch({ placesEmpty: true });
    renderView();
    const input = await screen.findByRole('combobox', { name: '역·동네·주소 검색' });
    fireEvent.change(input, { target: { value: '망원동' } });
    await screen.findByRole('button', { name: /^서울 마포구 망원동\s*지역/ });
    fireEvent.keyDown(input, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.getByRole('button', { name: '검색어 지우기' })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: '검색어 지우기' }));
    expect(input).toHaveValue('');
    await waitFor(() => expect(screen.queryByRole('button', { name: '검색어 지우기' })).toBeNull());
  });

  it('오류(네트워크·API 실패): 「가게 정보를 가져오지 못했어요」 + 「다시 시도」 → 성공하면 회복한다', async () => {
    stubFetch({ placesError: true });
    const { container } = renderView();
    const errorText = await waitFor(() => {
      const el = container.querySelector('.ab-state[data-state="error"]') as HTMLElement | null;
      expect(el).not.toBeNull();
      return el!.textContent ?? '';
    });
    expect(errorText).toContain(LIVE_ERROR_TITLE);
    expect(errorText).toContain('다시 시도해 주세요');
    // 실패해도 기존 스냅샷 데이터는 유지한다
    expect(screen.getByText('92.7%')).toBeInTheDocument();

    vi.stubGlobal('fetch', vi.fn(async (u: unknown) => jsonRes(String(u).startsWith('/api/places') ? gangnamCafe() : SEARCH_RESULTS)));
    fireEvent.click(await screen.findByRole('button', { name: '다시 시도' }));
    await screen.findByText('98.9%');
    await waitFor(() => expect(container.querySelector('.ab-state[data-state="error"]')).toBeNull());
  });
});

describe('방법 모달 — 지금 화면 지역의 GenRank 질문과 원문 링크', () => {
  it('방법 버튼 → 측정 방법과 한계, 8개 실측 행, 강남구 질문 · GenRank 원문 링크', async () => {
    stubFetch();
    const { container } = renderView();
    await screen.findByText('98.9%');
    fireEvent.click(screen.getByRole('button', { name: '방법' }));
    const dialog = screen.getByRole('dialog', { name: '측정 방법과 한계' });
    expect(dialog).toBeInTheDocument();
    expect(container.querySelectorAll('.ab-method-table tbody tr').length).toBe(8);
    expect(within(dialog).getByText('영업 상태(폐업 여부)가 없습니다', { exact: false })).toBeInTheDocument();
    expect(within(dialog).getByText('지도와 검색 — 고정 동네 없이, 지금 화면을 실시간으로')).toBeInTheDocument();
    expect(within(dialog).getByText(/질문 “강남 카페 추천해 줘”/)).toBeInTheDocument();
    expect(within(dialog).getByText(/5,796건 중 카카오 좌표를/, { exact: false })).toBeInTheDocument();
    const link = within(dialog).getByRole('link', { name: /GenRank 원문/ });
    expect(link).toHaveAttribute('href', 'https://www.genrank.com/ko-kr/c/places-cafes/r/seoul-gangnam');
    // 현재 지역(강남구=성수 아님) 은 대표 4개 동네 표의 어느 행도 강조하지 않는다
    expect(container.querySelectorAll('.ab-method-table tr[data-current="true"]').length).toBe(0);
    fireEvent.click(within(dialog).getByRole('button', { name: '닫기' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('내 위치 버튼', () => {
  it('위치 권한이 거부되면 부드러운 안내 토스트를 띄운다', async () => {
    stubFetch();
    const original = navigator.geolocation;
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        getCurrentPosition: (_ok: PositionCallback, fail?: PositionErrorCallback) =>
          fail?.({ code: 1, message: 'denied' } as GeolocationPositionError),
      },
    });
    try {
      renderView();
      await screen.findByText('98.9%');
      fireEvent.click(screen.getByRole('button', { name: '내 위치의 안개 너머 가게 보기' }));
      expect(screen.getByText(/위치 권한을 허용하면/)).toBeInTheDocument();
    } finally {
      Object.defineProperty(navigator, 'geolocation', { configurable: true, value: original });
    }
  });
});

describe('정적 데이터 회귀 없음', () => {
  it('대표 4개 동네 실측 데이터가 그대로 남아 있다', () => {
    const seongsu = getKindData('seongsu', 'cafe')!;
    expect(seongsu.kind.total).toBe(317);
    expect(seongsu.kind.pct).toBe(92.7);
  });
});

describe('발견 뒤 행동 — 저장 · 가봤어요 · 공유 링크 · 저장 목록', () => {
  it('첫 화면 실측 목록에서 저장·가봤어요를 누르면 배지·상태 문구·localStorage 에 남는다', async () => {
    stubFetch();
    const { container } = renderView();
    await screen.findByText('98.9%');
    const sheet = container.querySelector('.ab-sheet') as HTMLElement;
    expect(sheet).toHaveAttribute('data-mode', 'list');

    const keepBtn = screen.getByRole('button', { name: '저장 0 · 방문 0 — 저장한 가게 보기' });
    expect(keepBtn).toBeInTheDocument();

    fireEvent.click(within(sheet).getByRole('button', { name: '안개 카페 A 저장' }));
    expect(screen.getByText('안개 카페 A 저장했어요')).toBeInTheDocument();
    expect(keepBtn).toHaveTextContent('저장 1 · 방문 0');
    expect(within(sheet).getByRole('button', { name: '안개 카페 A 저장 해제' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(sheet).getByText('2026-51주 기준 저장됨 · 다음 주 AI 진입 비교 예정')).toBeInTheDocument();
    const stored = JSON.parse(window.localStorage.getItem(KEEP_STORAGE_KEY) ?? '{}');
    expect(stored.items['999001'].savedAt).toBeTruthy();
    expect(stored.items['999001'].type).toBe('fog');
    expect(stored.items['999001'].week).toBe('2026-51');

    fireEvent.click(within(sheet).getByRole('button', { name: '안개 카페 A 가봤어요' }));
    expect(keepBtn).toHaveTextContent('저장 1 · 방문 1');
    expect(within(sheet).getByRole('button', { name: '안개 카페 A 가봤어요 해제' })).toHaveAttribute('aria-pressed', 'true');

    // 저장한 가게 모달 — 저장·가봤어요 목록과 측정 주 상태
    fireEvent.click(keepBtn);
    const dialog = screen.getByRole('dialog', { name: '저장한 가게' });
    expect(within(dialog).getByText('저장 1 · 방문 1')).toBeInTheDocument();
    expect(within(dialog).getAllByText('안개 카페 A').length).toBeGreaterThan(0);
    expect(within(dialog).getAllByText('2026-51주 기준 저장됨 · 다음 주 AI 진입 비교 예정').length).toBeGreaterThan(0);
    fireEvent.click(within(dialog).getByRole('button', { name: '닫기' }));
    expect(screen.queryByRole('dialog', { name: '저장한 가게' })).toBeNull();

    // 저장 해제 → 배지·상태 문구 갱신
    fireEvent.click(within(sheet).getByRole('button', { name: '안개 카페 A 저장 해제' }));
    expect(keepBtn).toHaveTextContent('저장 0 · 방문 1');
    expect(within(sheet).queryByText('2026-51주 기준 저장됨 · 다음 주 AI 진입 비교 예정')).toBeNull();
  });

  it('공유 링크를 복사하면 좌표·가게 쿼리가 담긴 URL 과 완료 토스트가 나온다', async () => {
    stubFetch();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    try {
      renderView({ place: '999001' });
      await screen.findByText('98.9%');
      const sheet = document.querySelector('.ab-sheet') as HTMLElement;
      await waitFor(() => expect(sheet).toHaveAttribute('data-mode', 'store'));
      fireEvent.click(within(sheet).getByRole('button', { name: '공유 링크 복사' }));
      await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
      const url = String(writeText.mock.calls[0][0]);
      expect(url).toContain('http://localhost:3000/?');
      expect(url).toContain('place=999001');
      expect(url).toContain('lat=37.54450');
      expect(url).toContain('kind=cafe');
      expect(await screen.findByText('공유 링크를 복사했어요')).toBeInTheDocument();
    } finally {
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
    }
  });

  it('저장한 가게는 다시 열어도 localStorage 에서 복원된다', async () => {
    window.localStorage.setItem(
      KEEP_STORAGE_KEY,
      JSON.stringify({
        v: 1,
        items: {
          '999002': {
            id: '999002',
            name: '안개 카페 B',
            cat: '테마카페',
            type: 'fog',
            kind: 'cafe',
            week: '2026-51',
            savedAt: '2026-12-24T00:00:00.000Z',
          },
        },
      }),
    );
    stubFetch();
    const { container } = renderView();
    await screen.findByText('98.9%');
    expect(await screen.findByRole('button', { name: '저장 1 · 방문 0 — 저장한 가게 보기' })).toBeInTheDocument();
    const sheet = container.querySelector('.ab-sheet') as HTMLElement;
    expect(within(sheet).getByRole('button', { name: '안개 카페 B 저장 해제' })).toHaveAttribute('aria-pressed', 'true');
  });
});
