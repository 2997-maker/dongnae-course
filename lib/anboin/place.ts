import type { Metadata } from 'next';
import type { Kind } from './types';
import { formatMeters } from './model';
import { genrankEntityUrl, genrankLeafRegionUrl, kakaoPlaceUrl } from '@/lib/links';
import { SITE_NAME } from '@/lib/site';

/**
 * 「안개 너머 가게」 가게별 개별 페이지(/place/[id])용 순수 타입·문구·메타 빌더.
 * 실제 가게 레지스트리는 lib/anboin/places.ts(server-only)가 두 정적 JSON 에서 만든다.
 */

export type PlaceType = 'ai' | 'fog';

export type PlaceAreaStat = {
  total: number;
  aiCount: number;
  invisible: number;
  pct: number;
  radiusM: number;
};

export type PlaceRecord = {
  /** 카카오 장소 id (숫자 문자열) */
  id: string;
  name: string;
  cat: string;
  kind: Kind;
  type: PlaceType;
  lat: number;
  lng: number;
  /** AI 언급 모델 수 (안개 너머는 0) */
  models: number;
  rank: number | null;
  entityId: string | null;
  /** 대표 4개 동네 표본이면 동네 id(seongsu·cheonho·gunja·hongdae) */
  areaId: string | null;
  /** 표본 동네 이름(성수) 또는 전국 캐시 시군구 이름(강남구) */
  areaName: string;
  station: string | null;
  district: string;
  sido: string;
  regionSlug: string | null;
  regionName: string | null;
  question: string | null;
  leaf: string | null;
  /** 표본 동네의 역까지 거리(m) */
  dist: number | null;
  nearest: { name: string; dist: number; inRadius?: boolean } | null;
  source: 'sample' | 'nationwide';
  week: string;
  weekStart: string;
  nModels: number;
  /** 표본 동네 반경 800m 기준 수치 — 전국 캐시 가게는 null */
  areaStat: PlaceAreaStat | null;
  /** 같은 제목이 겹칠 때만 채우는 구분 표기 */
  titleNote?: string;
};

export const PLACE_KIND_LABEL: Record<Kind, string> = { cafe: '카페', dining: '음식점' };

export function placeKindLabel(kind: Kind): string {
  return PLACE_KIND_LABEL[kind] ?? '가게';
}

/** 가게 개별 페이지 경로 */
export function placePath(id: string): string {
  return `/place/${encodeURIComponent(String(id))}`;
}

/** 지도에서 이 위치 보기 — `/?lat=…&lng=…&z=4&kind=…` (v5.2 자유 이동 파라미터) */
export function mapLinkForPlace(place: Pick<PlaceRecord, 'lat' | 'lng' | 'kind'>): string {
  const params = new URLSearchParams();
  params.set('lat', place.lat.toFixed(5));
  params.set('lng', place.lng.toFixed(5));
  params.set('z', '4');
  params.set('kind', place.kind);
  return `/?${params.toString()}`;
}

/** 짧은 지역 표기 — 표본이면 "성동구 성수", 전국 캐시면 "서울 강남구" */
export function placeRegionLabel(place: Pick<PlaceRecord, 'source' | 'district' | 'areaName' | 'sido' | 'regionName'>): string {
  if (place.source === 'sample') return `${place.district} ${place.areaName}`;
  return `${place.sido} ${place.regionName ?? place.areaName}`;
}

/** 사람이 읽는 지역 문장 — "서울 성동구 성수 일대 · 성수역에서 186m" */
export function placeRegionSentence(place: PlaceRecord): string {
  if (place.source === 'sample') {
    const base = `서울 ${place.district} ${place.areaName} 일대`;
    if (place.station && typeof place.dist === 'number') return `${base} · ${place.station}에서 ${formatMeters(place.dist)}`;
    return base;
  }
  return `${place.sido} ${place.regionName ?? place.areaName}`;
}

/** AI 언급 한 줄 — AI 가게는 "6개 모델 중 4곳 언급 · 최고 1위", 안개 너머는 "6개 AI 모델 언급 0회 — 안개 너머 가게" */
type AiLineInput = Pick<PlaceRecord, 'type' | 'models' | 'rank'> & { nModels?: number };

export function placeAiLine(place: AiLineInput, nModels?: number): string {
  const n = nModels ?? place.nModels ?? 6;
  if (place.type === 'ai') {
    const rank = place.rank ? ` · 최고 ${place.rank}위` : '';
    return `${n}개 모델 중 ${place.models}곳 언급${rank}`;
  }
  return `${n}개 AI 모델 언급 0회 — 안개 너머 가게`;
}

/** 배지 문구 — "AI가 본 곳 · 6개 모델 중 4곳 언급 · 최고 1위" / "안개 너머 · AI 6개 모델 언급 0회" */
export function placeAiBadge(place: AiLineInput, nModels?: number): string {
  const n = nModels ?? place.nModels ?? 6;
  if (place.type === 'ai') return `AI가 본 곳 · ${placeAiLine(place, n)}`;
  return `안개 너머 · AI ${n}개 모델 언급 0회`;
}

/** 가게 페이지 고유 <title> (레이아웃 템플릿이 " · 안개 너머 가게"를 붙인다) */
export function placeTitle(place: PlaceRecord): string {
  const note = place.titleNote ?? '';
  if (place.type === 'ai') {
    const rank = place.rank ? ` · 최고 ${place.rank}위` : '';
    return `${place.name} — ${place.nModels}개 AI 모델 중 ${place.models}곳 언급${rank} · ${placeRegionLabel(place)}${note}`;
  }
  const where = place.station && typeof place.dist === 'number'
    ? ` · ${place.station} ${formatMeters(place.dist)}`
    : '';
  return `${place.name} — ${place.nModels}개 AI 모델 언급 0회(안개 너머 가게) · ${placeRegionLabel(place)}${where}${note}`;
}

/** 가게 페이지 고유 <meta description> */
export function placeDescription(place: PlaceRecord): string {
  const kindLabel = placeKindLabel(place.kind);
  const where = placeRegionSentence(place);
  const questionPart = place.question ? ` GenRank 질문 “${place.question}” 기준.` : '';
  if (place.type === 'ai') {
    const rank = place.rank ? ` (최고 ${place.rank}위)` : '';
    return `${place.name}(${place.cat || kindLabel} · ${where})은 GenRank.com ${place.week}주 ${place.nModels}개 AI 모델 중 ${place.models}곳이 이름을 부른 가게입니다${rank}.${questionPart} 개별 GenRank 원문, 카카오맵, 지도에서 이 위치 보기를 바로 열 수 있습니다.`;
  }
  const nearest = place.nearest
    ? ` 가장 가까운 AI 언급 가게는 ${place.nearest.name} ${formatMeters(place.nearest.dist)}.`
    : '';
  const stat = place.areaStat
    ? ` ${place.station ?? place.areaName} 반경 ${place.areaStat.radiusM}m ${kindLabel} ${place.areaStat.total}곳 중 ${place.areaStat.pct.toFixed(1)}%(${place.areaStat.invisible}곳)가 AI에게 불리지 않았습니다.`
    : '';
  return `${place.name}(${place.cat || kindLabel} · ${where})은 GenRank.com ${place.week}주 ${place.nModels}개 AI 모델이 한 번도 부르지 않은 ‘안개 너머 가게’입니다.${nearest}${stat}`;
}

/** 개별 GenRank 원문(엔티티) — 없으면 null */
export function placeGenrankEntityUrl(place: Pick<PlaceRecord, 'entityId'>): string | null {
  return place.entityId ? genrankEntityUrl(place.entityId) : null;
}

/** 지역 질문 GenRank 원문 — leaf·regionSlug 가 있으면 */
export function placeGenrankRegionUrl(place: Pick<PlaceRecord, 'leaf' | 'regionSlug'>): string | null {
  return place.leaf && place.regionSlug ? genrankLeafRegionUrl(place.leaf, place.regionSlug) : null;
}

/** 가게별 OG/Twitter·canonical 메타 (고유 제목·설명·이미지) */
export function buildPlaceMetadata(place: PlaceRecord, siteUrl: string): Metadata {
  const path = placePath(place.id);
  const title = placeTitle(place);
  const description = placeDescription(place);
  const ogImage = `/api/og?place=${encodeURIComponent(place.id)}`;
  return {
    metadataBase: new URL(siteUrl),
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: 'website',
      locale: 'ko_KR',
      siteName: SITE_NAME,
      title: `${title} · ${SITE_NAME}`,
      description,
      url: path,
      images: [{ url: ogImage, width: 1200, height: 630, alt: `${place.name} — ${SITE_NAME}` }],
    },
    twitter: {
      card: 'summary_large_image',
      title: `${title} · ${SITE_NAME}`,
      description,
      images: [ogImage],
    },
  };
}

/** 가게별 JSON-LD — CafeOrCoffeeShop / Restaurant (+ isBasedOn GenRank.com) + BreadcrumbList */
export function buildPlaceJsonLd(place: PlaceRecord, siteUrl: string) {
  const base = siteUrl.replace(/\/+$/, '');
  const url = `${base}${placePath(place.id)}`;
  const entityUrl = placeGenrankEntityUrl(place);
  const regionUrl = placeGenrankRegionUrl(place);
  const isBasedOnUrl = entityUrl ?? regionUrl ?? 'https://www.genrank.com';
  const schemaType = place.kind === 'cafe' ? 'CafeOrCoffeeShop' : 'Restaurant';
  const kindLabel = placeKindLabel(place.kind);

  const properties: { '@type': 'PropertyValue'; name: string; value: string | number; unitText?: string }[] = [
    { '@type': 'PropertyValue', name: 'AI 언급 모델 수', value: place.models, unitText: '개 모델' },
  ];
  if (place.rank) properties.push({ '@type': 'PropertyValue', name: '최고 언급 순위', value: place.rank, unitText: '위' });
  properties.push({ '@type': 'PropertyValue', name: '측정 주', value: `${place.week}주` });
  properties.push({ '@type': 'PropertyValue', name: '분류', value: place.cat || kindLabel });

  const areaUrl =
    place.source === 'sample' && place.areaId
      ? `${base}/${place.areaId}/${place.kind}`
      : `${base}${mapLinkForPlace(place)}`;

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': schemaType,
        '@id': `${url}#place`,
        name: place.name,
        url,
        description: placeDescription(place),
        ...(place.cat ? { additionalType: place.cat } : {}),
        address: {
          '@type': 'PostalAddress',
          addressCountry: 'KR',
          addressRegion: place.sido,
          addressLocality: place.district,
          ...(place.areaName && place.areaName !== place.district ? { streetAddress: place.areaName } : {}),
        },
        geo: { '@type': 'GeoCoordinates', latitude: place.lat, longitude: place.lng },
        additionalProperty: properties,
        isBasedOn: {
          '@type': 'WebSite',
          name: 'GenRank.com',
          url: isBasedOnUrl,
        },
        sameAs: [
          kakaoPlaceUrl(place.id),
          ...(entityUrl ? [entityUrl] : []),
          ...(regionUrl && regionUrl !== entityUrl ? [regionUrl] : []),
        ],
        potentialAction: {
          '@type': 'ViewAction',
          name: '지도에서 이 위치 보기',
          target: `${base}${mapLinkForPlace(place)}`,
        },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: SITE_NAME, item: `${base}/` },
          { '@type': 'ListItem', position: 2, name: `${placeRegionLabel(place)} ${kindLabel}`, item: areaUrl },
          { '@type': 'ListItem', position: 3, name: place.name, item: url },
        ],
      },
    ],
  };
}
