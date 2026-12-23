import AnboinApp from './AnboinApp';
import { getDataset, getKindData, KINDS } from '@/lib/anboin/data';
import { parseSplit } from '@/lib/anboin/model';
import { buildHomeJsonLd, type FirstSnapshot } from '@/lib/anboin/snapshot';
import { getSiteUrl } from '@/lib/site';
import { nationwideStats } from '@/lib/places/nationwide';
import type { AreaId, Kind, MethodRow } from '@/lib/anboin/types';

export type SearchParams = Record<string, string | string[] | undefined>;

const KIND_LABEL: Record<Kind, string> = { cafe: '카페', dining: '음식점' };

export function buildMethodTable(): MethodRow[] {
  const dataset = getDataset();
  const rows: MethodRow[] = [];
  for (const area of dataset.areas) {
    for (const kind of KINDS) {
      const k = area.kinds[kind];
      rows.push({
        areaId: area.id,
        areaName: area.name,
        regionSlug: k.regionSlug,
        kind,
        kindLabel: KIND_LABEL[kind],
        total: k.total,
        aiCount: k.aiCount,
        pct: k.pct,
        fwPct: k.fourWeek ? k.fourWeek.pct : null,
      });
    }
  }
  return rows;
}

/** 옛 동네 별칭 경로의 정적 SEO 용 JSON-LD (화면은 같은 순수 지도) */
export function buildJsonLd(areaId: AreaId, kind: Kind) {
  const found = getKindData(areaId, kind);
  if (!found) return null;
  const { area, kind: k } = found;
  const dataset = getDataset();
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        name: dataset.meta.service,
        url: process.env.NEXT_PUBLIC_SITE_URL ?? 'https://dongnae-course.vercel.app',
        description: dataset.meta.subtitle,
        inLanguage: 'ko-KR',
      },
      {
        '@type': 'Dataset',
        name: `${area.station} 반경 800m ${k.label} — AI 언급 대조 (${dataset.meta.week}주)`,
        description: `카카오 로컬 반경 800m ${k.label} ${k.total}곳 중 GenRank ${dataset.meta.week}주 ${dataset.meta.nModels}개 AI 모델이 이름을 부른 곳은 ${k.aiCount}곳(${k.pct}% 안 보임).`,
        temporalCoverage: '2026-12-20/2026-12-27',
        spatialCoverage: area.station,
        creator: { '@type': 'Organization', name: 'GenRank.com', url: 'https://www.genrank.com' },
        isBasedOn: k.genrankUrl,
        license: 'https://www.genrank.com',
      },
    ],
  };
}

export function extractParams(searchParams: SearchParams | undefined) {
  const split = parseSplit(searchParams?.split);
  const rawPlace = searchParams?.place;
  const placeValue = Array.isArray(rawPlace) ? rawPlace[0] : rawPlace;
  // 카카오 장소 id 는 숫자 — 옛 공유 링크의 place 도 이 형식만 받는다
  const validPlace = placeValue && /^\d{1,20}$/.test(placeValue) ? placeValue : null;
  return { split, placeValue: validPlace };
}

export default function AnboinScreen({
  initialCenter,
  initialLevel,
  initialKind,
  seo,
  snapshot = null,
  searchParams,
}: {
  initialCenter: { lat: number; lng: number };
  initialLevel: number | null;
  initialKind: Kind;
  /** 옛 동네 별칭 경로(/seongsu/cafe …)면 그 동네의 정적 SEO 메타·JSON-LD 를 남긴다 */
  seo?: { areaId: AreaId; kind: Kind };
  /** 첫 화면(서버 렌더)에 바로 그리는 실측 스냅샷 — 없으면(공유 URL 좌표 등) 빈 안내만 그린다 */
  snapshot?: FirstSnapshot | null;
  searchParams?: SearchParams;
}) {
  const dataset = getDataset();
  const { split, placeValue } = extractParams(searchParams);
  const jsonLd = seo ? buildJsonLd(seo.areaId, seo.kind) : snapshot ? buildHomeJsonLd(snapshot, getSiteUrl()) : null;
  const nation = nationwideStats();

  return (
    <>
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      )}
      <AnboinApp
        kind={initialKind}
        meta={dataset.meta}
        snapshot={snapshot}
        initialCenter={initialCenter}
        initialLevel={initialLevel}
        initialSplit={split.split}
        initialSplitExplicit={split.explicit}
        initialPlace={placeValue}
        kakaoKey={process.env.NEXT_PUBLIC_KAKAO_MAP_KEY?.trim() ?? ''}
        table={buildMethodTable()}
        nation={nation}
      />
    </>
  );
}
