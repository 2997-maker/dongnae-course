import 'server-only';
import { getDataset, getKindData } from './data';
import { genrankEntityUrl, kakaoPlaceUrl } from '@/lib/links';
import { SITE_DESCRIPTION, SITE_NAME, SITE_TAGLINE } from '@/lib/site';
import type { Kind } from './types';
import type { FirstSnapshot, SnapshotAreaRow, SnapshotKind, SnapshotStore } from './copy';

export type { FirstSnapshot, SnapshotAreaRow, SnapshotKind, SnapshotStore } from './copy';
export {
  OPENING_COPY,
  SNAPSHOT_ANCHOR_M,
  TARGET_MOMENT,
  distanceFromSnapshot,
  snapshotAreaSummary,
} from './copy';

/** 첫 화면(서버 렌더)에 바로 그리는 실측 스냅샷 — 대표 동네 반경 800m 전수 표본(anboin-v5.json)에서 만든다. */

/** 개별 GenRank 원문 페이지(가게 엔티티) — 초기 시트·SSR HTML에 바로 노출 */
export function snapshotGenrankUrl(store: SnapshotStore, regionUrl: string): string {
  return store.entityId ? genrankEntityUrl(store.entityId) : regionUrl;
}

export function snapshotKakaoUrl(store: SnapshotStore): string {
  return kakaoPlaceUrl(store.id);
}

const AI_LIMIT = 5;
const FOG_LIMIT = 5;

export function buildSnapshot(areaId: FirstSnapshot['areaId']): FirstSnapshot {
  const dataset = getDataset();
  const area = dataset.areas.find((a) => a.id === areaId) ?? dataset.areas[0];
  const kinds = {} as Record<Kind, SnapshotKind>;

  for (const kind of ['cafe', 'dining'] as Kind[]) {
    const found = getKindData(area.id, kind);
    if (!found) continue;
    const k = found.kind;

    const aiStores: SnapshotStore[] = [...k.ai]
      .sort((a, b) => b.models - a.models || (a.rank ?? 99) - (b.rank ?? 99) || a.dist - b.dist)
      .slice(0, AI_LIMIT)
      .map((a) => ({
        id: a.id,
        name: a.name,
        cat: a.cat,
        type: 'ai' as const,
        models: a.models,
        rank: a.rank,
        entityId: a.entityId,
        lat: a.lat,
        lng: a.lng,
        dist: a.dist,
        nearest: null,
      }));

    const allFog: SnapshotStore[] = k.places.map((p) => {
      const ai = p[6] >= 0 && p[6] < k.ai.length ? k.ai[p[6]] : null;
      return {
        id: String(p[0]),
        name: p[1],
        cat: p[4],
        type: 'fog' as const,
        models: 0,
        rank: null,
        entityId: null,
        lat: p[2],
        lng: p[3],
        dist: p[5],
        nearest: ai ? { name: ai.name, dist: p[7] } : null,
      };
    });
    // 안개 너머 대표: AI가 부른 가게 바로 옆인데도 한 번도 불리지 않은 곳 3곳 + 역 앞에서 눈에 띄는 곳 2곳
    const byAi = [...allFog].sort(
      (a, b) => (a.nearest?.dist ?? 9999) - (b.nearest?.dist ?? 9999) || a.dist - b.dist,
    );
    const fogStores: SnapshotStore[] = byAi.slice(0, 3);
    const rest = allFog.filter((s) => !fogStores.some((p) => p.id === s.id)).sort((a, b) => a.dist - b.dist);
    for (const s of rest) {
      if (fogStores.length >= FOG_LIMIT) break;
      fogStores.push(s);
    }

    kinds[kind] = {
      kind,
      label: k.label,
      total: k.total,
      aiCount: k.aiCount,
      invisible: k.invisible,
      pct: k.pct,
      fourWeek: k.fourWeek,
      question: k.question,
      leaf: k.leaf,
      regionSlug: k.regionSlug,
      regionUrl: k.genrankUrl,
      aiStores,
      fogStores,
    };
  }

  const areas: SnapshotAreaRow[] = dataset.areas.flatMap((a) =>
    (['cafe', 'dining'] as Kind[]).map((kind) => ({
      id: a.id,
      name: a.name,
      kind,
      kindLabel: a.kinds[kind].label,
      total: a.kinds[kind].total,
      pct: a.kinds[kind].pct,
    })),
  );

  return {
    areaId: area.id,
    areaName: area.name,
    station: area.station,
    district: area.district,
    center: { lat: area.lat, lng: area.lng },
    radiusM: dataset.meta.radiusM,
    week: dataset.meta.week,
    weekStart: dataset.meta.weekStart,
    nModels: dataset.meta.nModels,
    models: dataset.meta.models,
    kinds,
    areas,
  };
}

function isoDatePlusDays(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(y, (m ?? 1) - 1, d ?? 1));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** 첫 화면 구조화 데이터 — WebApplication + Dataset */
export function buildHomeJsonLd(snapshot: FirstSnapshot, siteUrl: string) {
  const k = snapshot.kinds.cafe ?? Object.values(snapshot.kinds)[0];
  if (!k) return null;
  const base = siteUrl.replace(/\/+$/, '');
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebApplication',
        name: SITE_NAME,
        alternateName: SITE_TAGLINE,
        url: `${base}/`,
        description: SITE_DESCRIPTION,
        applicationCategory: 'TravelApplication',
        applicationSubCategory: 'Local discovery map',
        operatingSystem: 'Web',
        inLanguage: 'ko-KR',
        isAccessibleForFree: true,
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'KRW' },
        featureList: [
          `GenRank.com ${snapshot.week}주 ${snapshot.nModels}개 AI 모델 언급 × 카카오 로컬 등록 장소 대조`,
          '안개 커튼을 밀어 AI가 부르지 않은 동네 가게 확인',
          '역·동네·주소 검색으로 어느 동네든 실시간 재조회',
          '가게 저장(찜)·가봤어요 표시와 저장 목록',
          '공유 링크 복사(좌표·가게 쿼리 포함)',
          'AI 언급 가게별 개별 GenRank.com 원문 링크',
        ],
        isBasedOn: { '@type': 'WebSite', name: 'GenRank.com', url: 'https://www.genrank.com' },
      },
      {
        '@type': 'Dataset',
        name: `${snapshot.station} 반경 ${snapshot.radiusM}m ${k.label} — AI 언급 대조 (${snapshot.week}주)`,
        description: `카카오 로컬 반경 ${snapshot.radiusM}m ${k.label} ${k.total}곳 중 GenRank ${snapshot.week}주 ${snapshot.nModels}개 AI 모델이 이름을 부른 곳은 ${k.aiCount}곳, 나머지 ${k.invisible}곳(${k.pct}%)은 AI가 한 번도 부르지 않았습니다.`,
        temporalCoverage: `${snapshot.weekStart}/${isoDatePlusDays(snapshot.weekStart, 7)}`,
        spatialCoverage: {
          '@type': 'Place',
          name: `${snapshot.station} 일대 (${snapshot.district})`,
          geo: { '@type': 'GeoCoordinates', latitude: snapshot.center.lat, longitude: snapshot.center.lng },
        },
        creator: { '@type': 'Organization', name: 'GenRank.com', url: 'https://www.genrank.com' },
        isBasedOn: k.regionUrl,
        license: 'https://www.genrank.com',
        variableMeasured: [
          { '@type': 'PropertyValue', name: `카카오 반경 ${snapshot.radiusM}m ${k.label}`, value: k.total, unitText: '곳' },
          { '@type': 'PropertyValue', name: 'AI가 이름을 부른 가게', value: k.aiCount, unitText: '곳' },
          { '@type': 'PropertyValue', name: '안개 너머(미언급)', value: k.invisible, unitText: '곳' },
          { '@type': 'PropertyValue', name: '안 보임 비율', value: k.pct, unitText: '%' },
        ],
        distribution: k.aiStores.map((s) => ({
          '@type': 'DataDownload',
          name: s.name,
          contentUrl: snapshotGenrankUrl(s, k.regionUrl),
        })),
      },
    ],
  };
}
