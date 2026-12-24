import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import AnboinApp from '@/components/AnboinApp';
import { getDataset, getKindData } from '@/lib/anboin/data';
import { DEFAULT_CENTER } from '@/lib/anboin/live';
import { TARGET_MOMENT } from '@/lib/anboin/copy';
import { buildHomeJsonLd, buildSnapshot } from '@/lib/anboin/snapshot';
import type { Kind, MethodRow } from '@/lib/anboin/types';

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

function ssrHtml(): string {
  const dataset = getDataset();
  return renderToString(
    <AnboinApp
      kind="cafe"
      meta={dataset.meta}
      snapshot={buildSnapshot('seongsu')}
      initialCenter={{ lat: DEFAULT_CENTER.lat, lng: DEFAULT_CENTER.lng }}
      initialLevel={null}
      initialSplit={42}
      initialSplitExplicit
      initialPlace={null}
      kakaoKey=""
      table={methodTable()}
      nation={NATION}
    />,
  );
}

function visibleText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/g, ' ')
    .replace(/<style[\s\S]*?<\/style>/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

describe('첫 HTML(SSR) 실측 렌더 — v5.3', () => {
  it('스냅샷: 성수 카페 317곳 중 23곳 언급 · 294곳(92.7%) 안개 너머 · 개별 GenRank 링크', () => {
    const snap = buildSnapshot('seongsu');
    expect(snap.week).toBe('2026-51');
    expect(snap.station).toBe('성수역');
    const cafe = snap.kinds.cafe;
    expect(cafe.total).toBe(317);
    expect(cafe.aiCount).toBe(23);
    expect(cafe.invisible).toBe(294);
    expect(cafe.pct).toBe(92.7);
    expect(cafe.aiStores.length).toBe(5);
    expect(cafe.fogStores.length).toBe(5);
    expect(cafe.aiStores[0].name).toBe('어니언 성수');
    expect(cafe.aiStores[0].entityId).toBe('294ce034-8b14-44e8-a002-3ace4b88fbec');
    expect(cafe.regionUrl).toBe('https://www.genrank.com/ko-kr/c/places-cafes/r/seoul-seongdong');
    expect(snap.kinds.dining.total).toBe(902);
    expect(snap.kinds.dining.pct).toBe(97.1);
  });

  it('SSR HTML: 의미 있는 본문 1,500자 이상 · 가게명 · % 수치 · 개별 genrank.com URL · 카카오맵 링크 · 측정 주 · 타깃 문구', () => {
    const html = ssrHtml();
    const text = visibleText(html);
    expect(text.length).toBeGreaterThanOrEqual(1500);

    // 실측 수치
    expect(text).toContain('92.7%');
    expect(text).toContain('성수 일대 카페 317곳 중');
    expect(text).toContain('2026-51주');
    // 실제 가게명 — AI 언급 대표 + 안개 너머 대표
    expect(text).toContain('어니언 성수');
    expect(text).toContain('베통 성수 플래그십');
    expect(text).toContain('천상가옥');
    expect(text).toContain('스타벅스 성수점');
    expect(text).toContain('엔트리55 성수점');
    // 개별 GenRank 원문 링크(엔티티 페이지) · 지역×카테고리 링크
    expect(html).toContain('https://www.genrank.com/ko-kr/e/294ce034-8b14-44e8-a002-3ace4b88fbec');
    expect(html).toContain('https://www.genrank.com/ko-kr/e/7f8163eb-42c4-40ce-a881-bed8b23d015b');
    expect(html).toContain('https://www.genrank.com/ko-kr/c/places-cafes/r/seoul-seongdong');
    expect(html.match(/https:\/\/www\.genrank\.com\/ko-kr\/e\//g)?.length).toBeGreaterThanOrEqual(5);
    // 카카오맵 링크
    expect(html.match(/https:\/\/place\.map\.kakao\.com\//g)?.length).toBeGreaterThanOrEqual(5);
    // 가게별 개별 페이지(/place/[id]) — 실측 목록 카드마다 「상세 ↗」 링크
    expect(html.match(/href="\/place\/\d+"/g)?.length).toBeGreaterThanOrEqual(10);
    expect(html).toContain('href="/place/145791269"');
    expect(html).toContain('href="/place/771811963"');
    expect(text).toContain('상세');    // 구체적 타깃 / 여는 순간 + 서비스 설명
    expect(text).toContain(TARGET_MOMENT);
    expect(text).toContain('안개를 밀어 AI가 미처 못 봤던 우리 동네를 확인하세요');
    // "불러오는 중" 빈 화면이 아니다
    expect(text).not.toContain('불러오는 중');
    expect(text).not.toContain('지도를 불러오는 중');
    // 고정 동네 칩·자유 이동 없음
    expect(text).not.toContain('자유 이동');
    expect(html).not.toContain('class="ab-area');
  });

  it('JSON-LD: WebApplication + Dataset · 성수 카페 실측 수치와 개별 GenRank 링크', () => {
    const snap = buildSnapshot('seongsu');
    const ld = buildHomeJsonLd(snap, 'https://dongnae-course.vercel.app');
    expect(ld).not.toBeNull();
    const types = ld!['@graph'].map((n: { '@type': string }) => n['@type']);
    expect(types).toContain('WebApplication');
    expect(types).toContain('Dataset');
    const dataset = ld!['@graph'][1] as {
      name: string;
      temporalCoverage: string;
      variableMeasured: { name: string; value: number }[];
      distribution: { contentUrl: string }[];
      isBasedOn: string;
    };
    expect(dataset.name).toContain('성수역 반경 800m 카페');
    expect(dataset.temporalCoverage).toBe('2026-12-20/2026-12-27');
    expect(dataset.isBasedOn).toBe('https://www.genrank.com/ko-kr/c/places-cafes/r/seoul-seongdong');
    expect(dataset.variableMeasured.find((v) => v.name.includes('안 보임 비율'))?.value).toBe(92.7);
    expect(dataset.variableMeasured.find((v) => v.name.includes('카카오'))?.value).toBe(317);
    expect(dataset.distribution[0].contentUrl).toBe('https://www.genrank.com/ko-kr/e/294ce034-8b14-44e8-a002-3ace4b88fbec');
  });

  it('대표 4개 동네 실측 데이터가 그대로 남아 있다', () => {
    const seongsu = getKindData('seongsu', 'cafe')!;
    expect(seongsu.kind.total).toBe(317);
    expect(seongsu.kind.pct).toBe(92.7);
    const gunja = getKindData('gunja', 'cafe')!;
    expect(gunja.kind.aiCount).toBe(0);
    expect(gunja.kind.pct).toBe(100);
  });
});
