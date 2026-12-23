import { describe, expect, it } from 'vitest';
import { AREA_IDS, getArea, getDataset, getKindData, KINDS } from '@/lib/anboin/data';
import type { Kind } from '@/lib/anboin/types';

function haversine(lat1: number, lng1: number, lat2: number, lng2: number) {
  const R = 6371000;
  const p1 = (lat1 * Math.PI) / 180;
  const p2 = (lat2 * Math.PI) / 180;
  const dp = ((lat2 - lat1) * Math.PI) / 180;
  const dl = ((lng2 - lng1) * Math.PI) / 180;
  const a = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

const EXPECTED: Record<string, Record<Kind, { total: number; aiCount: number; pct: number }>> = {
  seongsu: { cafe: { total: 317, aiCount: 23, pct: 92.7 }, dining: { total: 902, aiCount: 26, pct: 97.1 } },
  cheonho: { cafe: { total: 169, aiCount: 2, pct: 98.8 }, dining: { total: 781, aiCount: 18, pct: 97.7 } },
  gunja: { cafe: { total: 143, aiCount: 0, pct: 100.0 }, dining: { total: 749, aiCount: 0, pct: 100.0 } },
  hongdae: { cafe: { total: 756, aiCount: 6, pct: 99.2 }, dining: { total: 1879, aiCount: 6, pct: 99.7 } },
};

describe('anboin-v5 정적 데이터', () => {
  it('4개 동네 × 2개 업종이 모두 있고 메타가 2026-51주를 가리킨다', () => {
    const data = getDataset();
    expect(data.meta.service).toBe('안개 너머 가게');
    expect(data.meta.subtitle).toBe('안개를 밀어 AI가 미처 못 봤던 우리 동네를 확인하세요');
    expect(data.meta.week).toBe('2026-51');
    expect(data.meta.weekStart).toBe('2026-12-20');
    expect(data.meta.nModels).toBe(6);
    expect(data.meta.radiusM).toBe(800);
    expect(data.meta.source).toBe('GenRank.com');
    expect(data.areas.map((a) => a.id)).toEqual(AREA_IDS);
    for (const area of data.areas) {
      for (const kind of KINDS) expect(area.kinds[kind]).toBeTruthy();
    }
  });

  it.each(AREA_IDS.flatMap((area) => KINDS.map((kind) => [area, kind] as const)))(
    '%s/%s 실측 수치가 프로브 결과와 일치한다',
    (areaId, kind) => {
      const found = getKindData(areaId, kind);
      expect(found).toBeTruthy();
      const k = found!.kind;
      const exp = EXPECTED[areaId][kind];
      expect(k.total).toBe(exp.total);
      expect(k.aiCount).toBe(exp.aiCount);
      expect(k.pct).toBe(exp.pct);
      expect(k.ai.length).toBe(k.aiCount);
      expect(k.invisible).toBe(k.places.length);
      expect(k.invisible).toBeLessThanOrEqual(k.total - k.aiCount);
      // 좌표 확인 핀이 공식 total_count와 크게 어긋나지 않는다
      expect(k.pinsShown).toBeLessThanOrEqual(k.total);
      expect(k.total - (k.aiCount + k.invisible)).toBeLessThanOrEqual(12);
      expect(k.aiCount + k.invisible).toBeLessThanOrEqual(k.total);
      expect(k.pct).toBe(Math.round((1 - k.aiCount / k.total) * 1000) / 10);
    },
  );

  it('모든 핀은 앵커 반경 800m(±25m 오차) 안에 있고 id가 겹치지 않는다', () => {
    for (const area of getDataset().areas) {
      for (const kind of KINDS) {
        const k = area.kinds[kind];
        const ids = new Set<string>();
        for (const a of k.ai) {
          expect(ids.has(a.id)).toBe(false);
          ids.add(a.id);
          expect(a.models).toBeGreaterThanOrEqual(1);
          expect(a.models).toBeLessThanOrEqual(6);
          expect(a.entityId).toMatch(/[0-9a-f-]{36}/);
          expect(haversine(area.lat, area.lng, a.lat, a.lng)).toBeLessThan(825);
        }
        for (const p of k.places) {
          const [id, name, lat, lng, cat, dist, nearIdx, nearDist] = p;
          expect(ids.has(id)).toBe(false);
          ids.add(id);
          expect(name.length).toBeGreaterThan(0);
          expect(cat.length).toBeGreaterThan(0);
          expect(dist).toBeGreaterThan(0);
          expect(haversine(area.lat, area.lng, lat, lng)).toBeLessThan(825);
          expect(k.near[nearIdx]).toBeTruthy();
          expect(nearDist).toBeGreaterThanOrEqual(0);
        }
      }
    }
  });

  it('GenRank 질문 문장과 원문 URL이 실측과 같다', () => {
    expect(getKindData('seongsu', 'cafe')!.kind.question).toBe('성수 카페 추천해 줘');
    expect(getKindData('seongsu', 'dining')!.kind.question).toBe('성수 맛집 추천해 줘');
    expect(getKindData('gunja', 'cafe')!.kind.question).toBe('건대 카페 추천해 줘');
    expect(getKindData('cheonho', 'cafe')!.kind.question).toBe('강동 카페 추천해 줘');
    expect(getKindData('hongdae', 'cafe')!.kind.question).toBe('마포 카페 추천해 줘');
    expect(getKindData('seongsu', 'cafe')!.kind.genrankUrl).toBe(
      'https://www.genrank.com/ko-kr/c/places-cafes/r/seoul-seongdong',
    );
    expect(getKindData('gunja', 'dining')!.kind.genrankUrl).toBe(
      'https://www.genrank.com/ko-kr/c/places-dining/r/seoul-gwangjin',
    );
  });

  it('군자 카페는 AI 언급 0곳 — 가장 가까운 AI 언급 가게가 반경 밖에 있다', () => {
    const k = getKindData('gunja', 'cafe')!.kind;
    expect(k.aiCount).toBe(0);
    expect(k.nearestOutside).toBeTruthy();
    expect(k.nearestOutside!.dist).toBeGreaterThan(800);
    expect(k.nearestOutside!.name).toBe('레스또 커피');
    // 안개 너머 가게의 '가장 가까운 AI 가게'는 모두 반경 밖
    expect(k.near.every((n) => n.inRadius === false)).toBe(true);
  });

  it('성수 카페 대표 간판은 AI가 봤고, 스타벅스 성수점은 안개 너머다', () => {
    const k = getKindData('seongsu', 'cafe')!.kind;
    const onion = k.ai.find((a) => a.name === '어니언 성수');
    expect(onion).toBeTruthy();
    expect(onion!.models).toBe(4);
    const starbucks = k.places.find((p) => p[1] === '스타벅스 성수점');
    expect(starbucks).toBeTruthy();
    expect(starbucks![6]).toBeGreaterThanOrEqual(0);
  });

  it('4주 누적 수치가 연결되어 있다', () => {
    expect(getKindData('seongsu', 'cafe')!.kind.fourWeek).toEqual({ k: 45, n: 317, pct: 85.8 });
    expect(getKindData('gunja', 'dining')!.kind.fourWeek).toEqual({ k: 0, n: 749, pct: 100 });
    expect(getArea('nowhere')).toBeUndefined();
  });
});
