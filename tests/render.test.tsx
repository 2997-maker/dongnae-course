import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import AnboinApp from '@/components/AnboinApp';
import { getAreaSummaries, getDataset, getKindData } from '@/lib/anboin/data';
import type { AreaId, Kind } from '@/lib/anboin/types';

const NATION = { week: '2026-51', weekStart: '2026-12-20', nModels: 6, regions: 70, sigungu: 67, mentions: 5796, matched: 4665 };

function renderView(
  areaId: AreaId,
  kind: Kind,
  opts: { split?: number; explicit?: boolean; place?: string | null; free?: { lat: number; lng: number; level: number; kind: Kind } | null } = {},
) {
  const found = getKindData(areaId, kind)!;
  const dataset = getDataset();
  const table = dataset.areas.flatMap((area) =>
    (['cafe', 'dining'] as Kind[]).map((k) => ({
      areaId: area.id,
      areaName: area.name,
      kind: k,
      kindLabel: area.kinds[k].label,
      total: area.kinds[k].total,
      aiCount: area.kinds[k].aiCount,
      pct: area.kinds[k].pct,
      fwPct: area.kinds[k].fourWeek?.pct ?? null,
    })),
  );
  return render(
    <AnboinApp
      area={found.area}
      kind={kind}
      areas={getAreaSummaries()}
      meta={dataset.meta}
      initialSplit={opts.split ?? 42}
      initialSplitExplicit={opts.explicit ?? true}
      initialPlace={opts.place ?? null}
      initialFree={opts.free ?? null}
      kakaoKey=""
      table={table}
      nation={NATION}
    />,
  );
}

describe('안개 너머 가게 화면 (성수 · 카페)', () => {
  it('브랜드·부제·핵심 숫자·커튼·핀 317개(안개 너머 294 + AI 23)를 그린다', () => {
    const { container } = renderView('seongsu', 'cafe');
    expect(screen.getByText('안개 너머 가게')).toBeInTheDocument();
    expect(screen.getByText('안개를 밀어 AI가 미처 못 봤던 우리 동네를 확인하세요')).toBeInTheDocument();
    expect(screen.getAllByText('92.7%').length).toBeGreaterThan(0);
    expect(screen.getByText('성수역 800m 카페 317곳 중')).toBeInTheDocument();
    expect(screen.getByText('안 보임')).toBeInTheDocument();

    expect(container.querySelectorAll('.ab-pin-fog').length).toBe(294);
    expect(container.querySelectorAll('.ab-pin-ai').length).toBe(23);

    const tags = Array.from(container.querySelectorAll('.ab-tag')).map((el) => el.textContent?.replace(/\s+/g, ' ').trim());
    expect(tags).toEqual(['AI가 본 곳 23곳', '안개 너머 294곳']);

    const slider = screen.getByRole('slider');
    expect(slider).toHaveAttribute('aria-valuenow', '42');
    expect(slider).toHaveAttribute('aria-valuemin', '4');
    expect(slider).toHaveAttribute('aria-valuemax', '100');

    // AI가 본 곳 — 어니언 성수(4개 모델) 라벨이 지도 위에 붙는다
    const labels = Array.from(container.querySelectorAll('.ab-ai-label')).map((t) => t.textContent);
    expect(labels).toContain('어니언 성수');
  });

  it('키보드 좌우 키로 커튼을 밀면 위치와 안개가 함께 바뀐다', () => {
    const { container } = renderView('seongsu', 'cafe');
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

  it('안개 너머 가게를 고르면 하단 시트에 0회 배지·최근접 AI 가게·카카오맵 링크가 뜬다', () => {
    const { kind } = getKindData('seongsu', 'cafe')!;
    const place = kind.places.find((p) => p[1] === '스타벅스 성수점')!;
    const { container } = renderView('seongsu', 'cafe', { place: place[0] });
    const sheet = container.querySelector('.ab-sheet') as HTMLElement;
    expect(sheet).toHaveAttribute('data-open', 'true');
    expect(within(sheet).getByText('스타벅스 성수점')).toBeInTheDocument();
    expect(within(sheet).getByText('AI 6개 모델 언급 0회 · 2026-51주')).toBeInTheDocument();
    expect(within(sheet).getByText(/가장 가까운 AI 언급 가게/)).toBeInTheDocument();
    const link = within(sheet).getByRole('link', { name: /카카오맵에서 보기/ });
    expect(link).toHaveAttribute('href', `https://place.map.kakao.com/${place[0]}`);

    fireEvent.click(within(sheet).getByRole('button', { name: '닫기' }));
    expect(sheet).toHaveAttribute('data-open', 'false');
  });

  it('AI가 본 가게를 고르면 모델 언급 수와 GenRank 원문 링크가 뜬다', () => {
    const { kind } = getKindData('seongsu', 'cafe')!;
    const onion = kind.ai.find((a) => a.name === '어니언 성수')!;
    const { container } = renderView('seongsu', 'cafe', { place: onion.id });
    const sheet = container.querySelector('.ab-sheet') as HTMLElement;
    expect(within(sheet).getByText('어니언 성수')).toBeInTheDocument();
    expect(within(sheet).getByText(/AI 6개 모델 중 4곳 언급 · 최고 1위 · 2026-51주/)).toBeInTheDocument();
    const link = within(sheet).getByRole('link', { name: /GenRank 원문에서 보기/ });
    expect(link).toHaveAttribute('href', `https://www.genrank.com/ko-kr/e/${onion.entityId}`);
  });
});

describe('군자 · 카페 — 이번 주 0곳', () => {
  it('100.0% 안 보임과 질문 고정(건대) 설명을 첫 화면에 보여 준다', () => {
    const { container } = renderView('gunja', 'cafe');
    expect(screen.getByText('100.0%')).toBeInTheDocument();
    expect(screen.getByText('군자역 800m 카페 143곳 중')).toBeInTheDocument();
    expect(screen.getByText(/건대 카페 추천해 줘/)).toBeInTheDocument();
    expect(screen.getByText(/1.45km 밖\(레스또 커피\)/)).toBeInTheDocument();
    expect(container.querySelectorAll('.ab-pin-ai').length).toBe(0);
    expect(container.querySelectorAll('.ab-pin-fog').length).toBe(142);
  });
});

describe('방법 모달', () => {
  it('방법 버튼을 누르면 측정 방법과 한계가 열리고 8개 실측 행이 보인다', () => {
    const { container } = renderView('seongsu', 'cafe');
    fireEvent.click(screen.getByRole('button', { name: '방법' }));
    const dialog = screen.getByRole('dialog', { name: '측정 방법과 한계' });
    expect(dialog).toBeInTheDocument();
    expect(container.querySelectorAll('.ab-method-table tbody tr').length).toBe(8);
    expect(within(dialog).getByText('영업 상태(폐업 여부)가 없습니다', { exact: false })).toBeInTheDocument();
    expect(within(dialog).getByText('자유 이동 — 지도를 밀면 그 동네를 실시간으로')).toBeInTheDocument();
    expect(within(dialog).getByText(/5,796건 중 카카오 좌표를/, { exact: false })).toBeInTheDocument();
    expect(within(dialog).getByRole('link', { name: /GenRank 원문/ })).toHaveAttribute(
      'href',
      'https://www.genrank.com/ko-kr/c/places-cafes/r/seoul-seongdong',
    );
    fireEvent.click(within(dialog).getByRole('button', { name: '닫기' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('자유 이동 화면 (초기 로딩) · 내 위치 버튼', () => {
  it('자유 이동 URL 로 열면 "자유 이동" 안내와 좌표 조회 전 상태를 보여 준다', () => {
    const { container } = renderView('seongsu', 'cafe', {
      free: { lat: 37.4979, lng: 127.0276, level: 4, kind: 'cafe' },
    });
    expect(screen.getByText(/자유 이동 · 현재 화면 · 2026-51주/)).toBeInTheDocument();
    expect(screen.getByText('카페를 불러오는 중…')).toBeInTheDocument();
    expect(container.querySelector('.ab-stage')).toHaveAttribute('data-mode', 'free');
    // 자유 이동에서는 동네 칩이 비활성이고 업종은 버튼으로 전환된다
    expect(container.querySelector('.ab-area[data-active="true"]')).toBeNull();
    const diningBtn = screen.getByRole('button', { name: '음식점' });
    expect(diningBtn).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(diningBtn);
    expect(screen.getByRole('button', { name: '음식점' })).toHaveAttribute('aria-pressed', 'true');
    // 내 위치 버튼과 출처 칩이 지도 위에 있다
    expect(screen.getByRole('button', { name: '내 위치의 안개 너머 가게 보기' })).toBeInTheDocument();
    expect(container.querySelector('.ab-stage-credit')?.textContent).toContain('출처: GenRank.com');
  });

  it('위치 권한이 거부되면 부드러운 안내 토스트를 띄운다', () => {
    const original = navigator.geolocation;
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        getCurrentPosition: (_ok: PositionCallback, fail?: PositionErrorCallback) =>
          fail?.({ code: 1, message: 'denied' } as GeolocationPositionError),
      },
    });
    try {
      renderView('seongsu', 'cafe');
      fireEvent.click(screen.getByRole('button', { name: '내 위치의 안개 너머 가게 보기' }));
      expect(screen.getByText(/위치 권한을 허용하면/)).toBeInTheDocument();
    } finally {
      Object.defineProperty(navigator, 'geolocation', { configurable: true, value: original });
    }
  });
});
