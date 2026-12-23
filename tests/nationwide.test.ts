import { describe, expect, it } from 'vitest';
import {
  buildLiveResponse,
  haversineMeters,
  nearestStore,
  parseBboxParams,
  resolveRegionByAddress,
  shortCategory,
  spanMeters,
  tooWideResponse,
  withinBbox,
  type KakaoDoc,
  type RegionMeta,
  type StoreRecord,
} from '@/lib/places/core';
import {
  NATIONWIDE_META,
  REGIONS,
  nationwideStats,
  regionKindInfo,
  resolveNationwideRegion,
  storeIndexForKind,
  storesForKind,
} from '@/lib/places/nationwide';

describe('전국 GenRank 2026-51주 캐시 (70개 지역 × 카페·음식점)', () => {
  it('메타: 2026-51주 · 67개 시군구 + 시도 3곳 = 70개 지역 · 140개 질문', () => {
    expect(NATIONWIDE_META.week).toBe('2026-51');
    expect(NATIONWIDE_META.weekStart).toBe('2026-12-20');
    expect(NATIONWIDE_META.nModels).toBe(6);
    expect(NATIONWIDE_META.source).toBe('GenRank.com');
    expect(NATIONWIDE_META.sigunguCount).toBe(67);
    expect(NATIONWIDE_META.regionCount).toBe(70);
    expect(NATIONWIDE_META.regionKindPairs).toBe(140);
    expect(NATIONWIDE_META.mentions).toBe(5796);
    expect(NATIONWIDE_META.matched).toBeGreaterThan(4500);
    expect(NATIONWIDE_META.matched).toBeLessThanOrEqual(NATIONWIDE_META.mentions);
    const stats = nationwideStats();
    expect(stats.regions).toBe(70);
    expect(stats.sigungu).toBe(67);
  });

  it('70개 지역 모두 카페·음식점 질문과 좌표가 확인된 AI 언급 가게를 가진다', () => {
    expect(REGIONS.length).toBe(70);
    expect(REGIONS.filter((r) => r.level === 'sigungu').length).toBe(67);
    expect(REGIONS.filter((r) => r.level === 'sido').map((r) => r.slug).sort()).toEqual(['jeju', 'sejong', 'ulsan']);
    for (const kind of ['cafe', 'dining'] as const) {
      const byRegion = new Set(storesForKind(kind).map((s) => s.regionSlug));
      expect(byRegion.size).toBe(70);
    }
  });

  it('모든 AI 가게는 한반도 좌표 안에 있고 모델 언급 수·엔티티 id가 유효하다', () => {
    const ids = new Set<string>();
    for (const kind of ['cafe', 'dining'] as const) {
      for (const s of storesForKind(kind)) {
        expect(Number.isFinite(s.lat) && Number.isFinite(s.lng)).toBe(true);
        expect(s.lat).toBeGreaterThan(33);
        expect(s.lat).toBeLessThan(39);
        expect(s.lng).toBeGreaterThan(124);
        expect(s.lng).toBeLessThan(132);
        expect(s.models).toBeGreaterThanOrEqual(1);
        expect(s.models).toBeLessThanOrEqual(6);
        expect(s.entityId).toMatch(/^[0-9a-f-]{36}$/);
        expect(s.id).toMatch(/^\d+$/);
        expect(s.name.length).toBeGreaterThan(0);
        expect(ids.has(`${kind}:${s.id}`)).toBe(false);
        ids.add(`${kind}:${s.id}`);
      }
    }
    expect(storesForKind('cafe').length).toBeGreaterThan(1500);
    expect(storesForKind('dining').length).toBeGreaterThan(2400);
  });

  it('강남구 카페에 강남역 상권 AI 언급 가게가, 제주에 제주 카페가 들어 있다', () => {
    const gangnam = storesForKind('cafe').filter((s) => s.regionSlug === 'seoul-gangnam');
    expect(gangnam.some((s) => s.name === '셀렉티드닉스')).toBe(true);
    const sel = storeIndexForKind('cafe').get('1466542951');
    expect(sel).toBeTruthy();
    expect(sel!.name).toBe('셀렉티드닉스');
    expect(sel!.models).toBe(4);
    const jeju = storesForKind('cafe').filter((s) => s.regionSlug === 'jeju');
    expect(jeju.length).toBeGreaterThan(30);
    const seomyeon = storesForKind('cafe').filter((s) => s.regionSlug === 'busan-seomyeon');
    expect(seomyeon.length).toBeGreaterThan(15);
  });
});

describe('지역 판정 · bbox 유틸', () => {
  it('카카오 주소 → 시군구 (정식 시도명·통합특별시·시도 단위 포함)', () => {
    expect(resolveNationwideRegion('서울 강남구 역삼동 827-13')?.slug).toBe('seoul-gangnam');
    expect(resolveNationwideRegion('경기 성남시 분당구 정자동 1')?.slug).toBe('gg-bundang');
    expect(resolveNationwideRegion('강원특별자치도 강릉시 초당동 355')?.slug).toBe('gangneung');
    expect(resolveNationwideRegion('전남광주통합특별시 서구 치평동 1')?.slug).toBe('gwangju-sangmu');
    expect(resolveNationwideRegion('전남광주통합특별시 여수시 국동 37-92')?.slug).toBe('yeosu');
    expect(resolveNationwideRegion('제주특별자치도 제주시 애월읍 1')?.slug).toBe('jeju');
    expect(resolveNationwideRegion('부산 부산진구 부전동 168-291')?.slug).toBe('busan-seomyeon');
    expect(resolveNationwideRegion('대전 서구 둔산동 1')?.slug).toBe('daejeon-dunsan');
    expect(resolveNationwideRegion('서울 중구 명동 1')?.slug).toBe('seoul-jung');
    expect(resolveNationwideRegion('울산 남구 삼산동 1')?.slug).toBe('ulsan');
    expect(resolveNationwideRegion('세종특별자치시 도담동 673')?.slug).toBe('sejong');
    expect(resolveNationwideRegion('미국 캘리포니아')).toBeNull();
  });

  it('resolveRegionByAddress 는 가장 구체적인 이름을 먼저 고른다', () => {
    const regions: RegionMeta[] = [
      { slug: 'a', name: '성남시', sido: '경기', level: 'sigungu' },
      { slug: 'b', name: '성남시 분당구', sido: '경기', level: 'sigungu' },
    ];
    expect(resolveRegionByAddress('경기 성남시 분당구 정자동', regions)?.slug).toBe('b');
  });

  it('parseBboxParams: 정상·누락·역전·범위 밖', () => {
    const ok = parseBboxParams(new URLSearchParams('swLat=37.49&swLng=127.02&neLat=37.505&neLng=127.036'));
    expect(ok.ok).toBe(true);
    if (ok.ok) expect(ok.bbox.neLat).toBe(37.505);
    expect(parseBboxParams(new URLSearchParams('swLat=37.49&swLng=127.02&neLat=37.505')).ok).toBe(false);
    expect(parseBboxParams(new URLSearchParams('swLat=37.50&swLng=127.02&neLat=37.49&neLng=127.036')).ok).toBe(false);
    expect(parseBboxParams(new URLSearchParams('swLat=20&swLng=127&neLat=21&neLng=128')).ok).toBe(false);
    expect(parseBboxParams(new URLSearchParams('swLat=abc&swLng=127&neLat=37.5&neLng=128')).ok).toBe(false);
  });

  it('spanMeters · withinBbox · haversine', () => {
    const b = { swLat: 37.492, swLng: 127.02, neLat: 37.5028, neLng: 127.0352 };
    const s = spanMeters(b);
    expect(s.h).toBeGreaterThan(1150);
    expect(s.h).toBeLessThan(1250);
    expect(s.w).toBeGreaterThan(1250);
    expect(s.w).toBeLessThan(1400);
    expect(withinBbox(37.4979, 127.0276, b)).toBe(true);
    expect(withinBbox(35.1578, 129.0593, b)).toBe(false);
    const d = haversineMeters(37.4979, 127.0276, 37.496222, 127.030838);
    expect(Math.round(d)).toBeGreaterThan(250);
    expect(Math.round(d)).toBeLessThan(400);
  });

  it('shortCategory 와 nearestStore', () => {
    expect(shortCategory('음식점 > 카페 > 커피전문점 > 스타벅스', 'cafe')).toBe('커피전문점');
    expect(shortCategory('음식점 > 카페', 'cafe')).toBe('카페');
    expect(shortCategory('음식점 > 한식 > 국밥', 'dining')).toBe('한식');
    const store = storeIndexForKind('cafe').get('1466542951')!;
    const near = nearestStore([store], 37.4979, 127.0276);
    expect(near?.store.id).toBe('1466542951');
    expect(nearestStore([store], 37.4979, 127.0276, '1466542951')).toBeNull();
    expect(nearestStore([store], 35.1578, 129.0593)).toBeNull(); // 0.6도 밖 컷오프
  });
});

describe('buildLiveResponse — 뷰포트 밖/안 AI 언급 대조', () => {
  const gangnamBbox = { swLat: 37.492, swLng: 127.0195, neLat: 37.504, neLng: 127.036 };
  const center = { lat: 37.4979, lng: 127.0276 };
  const doc = (id: string, name: string, lat: number, lng: number, address = '서울 강남구 역삼동 1'): KakaoDoc => ({
    id,
    name,
    cat: '음식점 > 카페 > 커피전문점',
    address,
    lat,
    lng,
  });

  it('카카오 문서 id로 전국 캐시를 매칭하고, bbox 안 AI 언급 수로 비율을 계산한다', () => {
    const docs: KakaoDoc[] = [
      doc('1466542951', '셀렉티드닉스', 37.496222, 127.030838),
      doc('999001', '안개 카페 A', 37.4975, 127.027),
      doc('999002', '안개 카페 B', 37.4995, 127.028),
      doc('999003', '안개 카페 C', 37.5005, 127.029),
    ];
    const res = buildLiveResponse({
      kind: 'cafe',
      docs,
      total: 184,
      bbox: gangnamBbox,
      center,
      week: '2026-51',
      source: 'GenRank.com',
      regions: REGIONS,
      stores: storesForKind('cafe'),
      storeIndex: storeIndexForKind('cafe'),
    });
    expect(res.ok).toBe(true);
    expect(res.total).toBe(184);
    expect(res.aiCount).toBe(res.aiPins.length);
    expect(res.aiCount).toBeGreaterThan(3);
    expect(res.aiPins.some((a) => a.id === '1466542951')).toBe(true);
    expect(res.invisible).toBe(184 - res.aiCount);
    expect(res.pct).toBe(Math.round((1 - res.aiCount / 184) * 1000) / 10);
    // 셀렉티드닉스 문서는 AI로 표시되고, 나머지는 안개 핀으로 센다
    expect(res.places.find((p) => p.id === '1466542951')?.ai?.name).toBe('셀렉티드닉스');
    expect(res.places.filter((p) => !p.ai).length).toBe(3);
    expect(res.shown).toBe(res.aiCount + 3);
    expect(res.region).toEqual({ slug: 'seoul-gangnam', name: '강남구', sido: '서울', question: null, leaf: null });
    expect(res.nearestAI).toBeTruthy();
    expect(res.tooWide).toBe(false);
    // 안개 가게에도 가장 가까운 AI 언급 가게가 붙는다
    const fog = res.places.find((p) => p.id === '999001')!;
    expect(fog.nearestAI?.name.length).toBeGreaterThan(0);
    expect(fog.dist).toBeLessThan(200);
  });

  it('AI 언급이 0곳인 화면에서는 aiCount 0 · 가장 가까운 AI 가게만 남는다', () => {
    const bbox = { swLat: 35.15, swLng: 129.05, neLat: 35.165, neLng: 129.07 };
    const docs: KakaoDoc[] = [doc('888001', '서면 카페 X', 35.157, 129.06, '부산 부산진구 부전동 1')];
    // bbox 밖(~4km 북쪽)의 AI 언급 가게 하나만 있는 상황
    const far: StoreRecord = {
      id: '111',
      name: '멀리 있는 AI 카페',
      placeName: '멀리 있는 AI 카페',
      lat: 35.2,
      lng: 129.1,
      models: 2,
      rank: 1,
      entityId: '11111111-1111-1111-1111-111111111111',
      cat: '카페',
      regionSlug: 'busan-seomyeon',
    };
    const res = buildLiveResponse({
      kind: 'cafe',
      docs,
      total: 1,
      bbox,
      center: { lat: 35.1578, lng: 129.0593 },
      week: '2026-51',
      source: 'GenRank.com',
      regions: REGIONS,
      stores: [far],
      storeIndex: new Map([[far.id, far]]),
    });
    expect(res.aiCount).toBe(0);
    expect(res.invisible).toBe(1);
    expect(res.pct).toBe(100);
    expect(res.nearestAI?.name).toBe('멀리 있는 AI 카페');
    expect(res.nearestAI?.dist).toBeGreaterThan(3000);
    expect(res.places[0].ai).toBeNull();
    expect(res.places[0].nearestAI?.name).toBe('멀리 있는 AI 카페');
  });

  it('total 0인 화면은 pct 0으로 안전하게 처리한다', () => {
    const res = buildLiveResponse({
      kind: 'dining',
      docs: [],
      total: 0,
      bbox: gangnamBbox,
      center,
      week: '2026-51',
      source: 'GenRank.com',
      regions: REGIONS,
      stores: storesForKind('dining'),
      storeIndex: storeIndexForKind('dining'),
    });
    expect(res.total).toBe(0);
    expect(res.pct).toBe(0);
    expect(res.aiCount).toBeGreaterThanOrEqual(0);
    expect(res.shown).toBe(res.aiCount);
  });

  it('tooWideResponse 는 카카오 호출 없이 안내만 담는다', () => {
    const big = { swLat: 37.4, swLng: 126.9, neLat: 37.6, neLng: 127.1 };
    const res = tooWideResponse('cafe', big, '2026-51', 'GenRank.com', '지도를 조금 더 확대해 안개 너머 가게를 확인하세요');
    expect(res.tooWide).toBe(true);
    expect(res.total).toBe(0);
    expect(res.places).toEqual([]);
    expect(res.guide).toContain('확대');
    expect(Math.max(res.spanM.w, res.spanM.h)).toBeGreaterThan(10000);
  });

  it('regionBrief 를 넘기면 화면 지역의 GenRank 질문·leaf 가 응답에 붙는다 (방법 모달 원문 링크)', () => {
    const bbox = { swLat: 37.492, swLng: 127.0195, neLat: 37.504, neLng: 127.036 };
    const res = buildLiveResponse({
      kind: 'dining',
      docs: [
        {
          id: '999001',
          name: '안개 식당',
          cat: '음식점 > 한식',
          address: '서울 강남구 역삼동 1',
          lat: 37.4975,
          lng: 127.027,
        },
      ],
      total: 10,
      bbox,
      center: { lat: 37.4979, lng: 127.0276 },
      week: '2026-51',
      source: 'GenRank.com',
      regions: REGIONS,
      stores: storesForKind('dining'),
      storeIndex: storeIndexForKind('dining'),
      regionBrief: (slug, kind) => {
        const info = regionKindInfo(slug, kind);
        return info ? { question: info.question, leaf: info.leaf } : null;
      },
    });
    expect(res.region).toMatchObject({
      slug: 'seoul-gangnam',
      question: '강남 맛집 추천해 줘',
      leaf: 'places-dining',
    });
  });

  it('regionKindInfo: 70개 지역 × 카페·음식점 질문을 찾고, 없는 지역은 null', () => {
    expect(regionKindInfo('seoul-seongdong', 'cafe')).toMatchObject({
      question: '성수 카페 추천해 줘',
      leaf: 'places-cafes',
    });
    expect(regionKindInfo('seoul-mapo', 'dining')?.question).toBe('마포 맛집 추천해 줘');
    expect(regionKindInfo('busan-seomyeon', 'cafe')?.question).toBe('서면 카페 추천해 줘');
    expect(regionKindInfo('jeju', 'cafe')?.leaf).toBe('places-cafes');
    expect(regionKindInfo('unknown-slug', 'cafe')).toBeNull();
    expect(regionKindInfo(null, 'cafe')).toBeNull();
  });
});

