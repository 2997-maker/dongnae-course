import AnboinApp from './AnboinApp';
import { getAreaSummaries, getDataset, getKindData, KINDS } from '@/lib/anboin/data';
import { parseFreeQuery } from '@/lib/anboin/live';
import { parseSplit } from '@/lib/anboin/model';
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
  return { split, placeValue };
}

export default function AnboinScreen({
  areaId,
  kind,
  searchParams,
}: {
  areaId: AreaId;
  kind: Kind;
  searchParams?: SearchParams;
}) {
  const found = getKindData(areaId, kind);
  if (!found) return null;
  const { area, kind: kindData } = found;
  const dataset = getDataset();
  const { split, placeValue } = extractParams(searchParams);

  const validPlace =
    placeValue &&
    (kindData.ai.some((a) => a.id === placeValue) || kindData.places.some((p) => p[0] === placeValue))
      ? placeValue
      : null;

  const jsonLd = buildJsonLd(areaId, kind);
  const initialFree = parseFreeQuery(searchParams);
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
        key={`${areaId}-${kind}`}
        area={area}
        kind={kind}
        areas={getAreaSummaries()}
        meta={dataset.meta}
        initialSplit={split.split}
        initialSplitExplicit={split.explicit}
        initialPlace={validPlace}
        initialFree={initialFree}
        kakaoKey={process.env.NEXT_PUBLIC_KAKAO_MAP_KEY?.trim() ?? ''}
        table={buildMethodTable()}
        nation={nation}
      />
    </>
  );
}
