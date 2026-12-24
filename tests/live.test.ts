import { describe, expect, it } from 'vitest';
import {
  AUTO_LEVEL_NARROW,
  AUTO_LEVEL_WIDE,
  DEFAULT_CENTER,
  FREE_DEFAULT_LEVEL,
  FREE_GUIDE_MESSAGE,
  SLOW_RESPONSE_MS,
  autoLevelForWidth,
  describeLive,
  freeQuery,
  hasExplicitLevel,
  isEmptyLive,
  parseFreeQuery,
  placesApiUrl,
  searchApiUrl,
  slowNoticeText,
} from '@/lib/anboin/live';
import { tooWideResponse } from '@/lib/places/core';
import type { LivePlacesResponse } from '@/lib/anboin/types';

const bbox = { swLat: 37.4926, swLng: 127.0184, neLat: 37.5032, neLng: 127.0368 };

function sample(over: Partial<LivePlacesResponse> = {}): LivePlacesResponse {
  return {
    ok: true,
    kind: 'cafe',
    week: '2026-51',
    source: 'GenRank.com',
    spanM: { w: 1500, h: 1200 },
    tooWide: false,
    guide: null,
    total: 184,
    shown: 45,
    aiCount: 6,
    invisible: 178,
    pct: 96.7,
    aiPins: [],
    places: [],
    nearestAI: { name: '셀렉티드닉스', dist: 210, lat: 37.496222, lng: 127.030838, regionSlug: 'seoul-gangnam' },
    region: {
      slug: 'seoul-gangnam',
      name: '강남구',
      sido: '서울',
      question: '강남 카페 추천해 줘',
      leaf: 'places-cafes',
    },
    cached: false,
    ...over,
  };
}

describe('지도 화면 URL 파라미터', () => {
  it('parseFreeQuery: lat·lng 가 없거나 이상하면 null', () => {
    expect(parseFreeQuery(undefined)).toBeNull();
    expect(parseFreeQuery({})).toBeNull();
    expect(parseFreeQuery({ lat: '37.5', lng: '' })).toBeNull();
    expect(parseFreeQuery({ lat: 'abc', lng: '127' })).toBeNull();
    expect(parseFreeQuery({ lat: '40', lng: '127' })).toBeNull();
    expect(parseFreeQuery({ lat: '37.5', lng: '120' })).toBeNull();
  });

  it('parseFreeQuery: 좌표·레벨·업종을 읽고 기본값을 채운다', () => {
    expect(parseFreeQuery({ lat: '37.4979', lng: '127.0276' })).toEqual({
      lat: 37.4979,
      lng: 127.0276,
      level: FREE_DEFAULT_LEVEL,
      kind: 'cafe',
    });
    expect(parseFreeQuery({ lat: ['35.1578', '0'], lng: '129.0593', z: '5', kind: 'dining' })).toEqual({
      lat: 35.1578,
      lng: 129.0593,
      level: 5,
      kind: 'dining',
    });
    expect(parseFreeQuery({ lat: '37.5', lng: '127', z: '99' })?.level).toBe(FREE_DEFAULT_LEVEL);
    expect(parseFreeQuery({ lat: '37.5', lng: '127', kind: 'other' })?.kind).toBe('cafe');
  });

  it('hasExplicitLevel: z 가 유효한 숫자일 때만 true', () => {
    expect(hasExplicitLevel({ lat: '37.5', lng: '127' })).toBe(false);
    expect(hasExplicitLevel({ lat: '37.5', lng: '127', z: 'abc' })).toBe(false);
    expect(hasExplicitLevel({ lat: '37.5', lng: '127', z: '99' })).toBe(false);
    expect(hasExplicitLevel({ lat: '37.5', lng: '127', z: '4' })).toBe(true);
  });

  it('freeQuery 는 소수 5자리 좌표·정수 레벨·커튼·선택 가게를 담는다', () => {
    expect(freeQuery({ lat: 37.49791, lng: 127.02761 }, 4.4, 'cafe', 42.6, null)).toBe(
      '?lat=37.49791&lng=127.02761&z=4&kind=cafe&split=43',
    );
    expect(freeQuery({ lat: 35.1578, lng: 129.0593 }, 4, 'dining', 30, '123')).toBe(
      '?lat=35.15780&lng=129.05930&z=4&kind=dining&split=30&place=123',
    );
    const parsed = parseFreeQuery(Object.fromEntries(new URLSearchParams(freeQuery({ lat: 37.49791, lng: 127.02761 }, 4, 'cafe', 42)).entries()));
    expect(parsed).toEqual({ lat: 37.49791, lng: 127.02761, level: 4, kind: 'cafe' });
  });

  it('기본 중심은 성수 일대이고, 화면 폭에 따라 기본 레벨을 고른다(보통 4 · 아주 넓은 화면만 3)', () => {
    expect(DEFAULT_CENTER.lat).toBe(37.5445);
    expect(DEFAULT_CENTER.lng).toBe(127.056);
    expect(autoLevelForWidth(390)).toBe(AUTO_LEVEL_NARROW);
    expect(autoLevelForWidth(700)).toBe(AUTO_LEVEL_NARROW);
    expect(autoLevelForWidth(1040)).toBe(AUTO_LEVEL_NARROW);
    expect(autoLevelForWidth(1449)).toBe(AUTO_LEVEL_NARROW);
    expect(autoLevelForWidth(1450)).toBe(AUTO_LEVEL_WIDE);
    expect(autoLevelForWidth(2160)).toBe(AUTO_LEVEL_WIDE);
    expect(AUTO_LEVEL_NARROW).toBe(4);
    expect(AUTO_LEVEL_WIDE).toBe(3);
  });

  it('placesApiUrl 은 bbox·중심·레벨을 쿼리로 보낸다', () => {
    const url = placesApiUrl('dining', {
      center: { lat: 37.4979, lng: 127.0276 },
      level: 5,
      bounds: { sw: { lat: 37.49, lng: 127.02 }, ne: { lat: 37.505, lng: 127.036 } },
    });
    const sp = new URLSearchParams(url.split('?')[1]);
    expect(url.startsWith('/api/places?')).toBe(true);
    expect(sp.get('kind')).toBe('dining');
    expect(sp.get('swLat')).toBe('37.490000');
    expect(sp.get('neLng')).toBe('127.036000');
    expect(sp.get('cx')).toBe('37.497900');
    expect(sp.get('cy')).toBe('127.027600');
    expect(sp.get('z')).toBe('5');
  });

  it('searchApiUrl 은 검색어를 q 로 인코딩한다', () => {
    expect(searchApiUrl('망원동')).toBe('/api/search?q=%EB%A7%9D%EC%9B%90%EB%8F%99');
    const sp = new URLSearchParams(searchApiUrl('서울 마포구 월드컵로 100').split('?')[1]);
    expect(sp.get('q')).toBe('서울 마포구 월드컵로 100');
  });
});

describe('상단 문구 (describeLive) — 어디서든 "현재 화면 카페 N곳 중 X% 안 보임"', () => {
  const kindLabel = '카페';
  const week = '2026-51';

  it('로딩 중에는 불러오는 중 안내만 보여 준다 (자유 이동 접두어 없음)', () => {
    const d = describeLive(null, 'loading', kindLabel, week, 6);
    expect(d.pctText).toBeNull();
    expect(d.bigtext).toBe('카페를 불러오는 중…');
    expect(d.aiTag).toBeNull();
    expect(d.pinsNote).toBeNull();
    expect(d.eyebrow).toBe('현재 화면 · 2026-51주');
  });

  it('응답이 준비되면 공식 total_count 와 AI 언급 수로 비율·핀 수를 정직하게 병기한다', () => {
    const d = describeLive(sample(), 'ready', kindLabel, week, 6);
    expect(d.pctText).toBe('96.7%');
    expect(d.bigtext).toBe('현재 화면 카페 184곳 중');
    expect(d.insight).toBe('6개 모델이 이번 주 이름을 부른 곳은 이 화면에 6곳. 나머지 178곳은 안개 너머에 있습니다.');
    expect(d.pinsNote).toBe('지도 핀 45곳 · 전체 184곳');
    expect(d.aiTag).toBe('AI가 본 곳 6곳');
    expect(d.fogTag).toBe('안개 너머 178곳');
    expect(d.eyebrow).toBe('서울 강남구 · 2026-51주');
    expect(JSON.stringify(d)).not.toContain('자유 이동');
  });

  it('지역을 알 수 없으면 현재 화면 기준 eyebrow 를 쓴다', () => {
    const d = describeLive(sample({ region: null }), 'ready', kindLabel, week, 6);
    expect(d.eyebrow).toBe('현재 화면 · 2026-51주');
  });

  it('화면 안 AI 언급이 0곳이면 가장 가까운 AI 언급 가게와 거리를 함께 말한다', () => {
    const d = describeLive(
      sample({ aiCount: 0, invisible: 184, pct: 100, nearestAI: { name: '레스또 커피', dist: 1450, lat: 37.55, lng: 127.08, regionSlug: 'seoul-gwangjin' } }),
      'ready',
      kindLabel,
      week,
      6,
    );
    expect(d.pctText).toBe('100.0%');
    expect(d.insight).toContain('이 구역엔 AI가 부른 곳이 0곳입니다.');
    expect(d.insight).toContain('1.45km 밖(레스또 커피)');
    expect(d.pinsNote).toBe('지도 핀 45곳 · 전체 184곳');
  });

  it('너무 넓게 줌아웃하면 확대 안내만 보여 준다', () => {
    const tw = tooWideResponse('cafe', bbox, week, 'GenRank.com', FREE_GUIDE_MESSAGE);
    const d = describeLive(tw, 'ready', kindLabel, week, 6);
    expect(d.pctText).toBeNull();
    expect(d.bigtext).toBe('지도를 조금 더 확대해 주세요');
    expect(d.insight).toBe(FREE_GUIDE_MESSAGE);
    expect(d.aiTag).toBeNull();
    expect(d.pinsNote).toBeNull();
    expect(d.eyebrow).toMatch(/^현재 화면 약 1,6\d\dm · 2026-51주$/);
  });

  it('조회 실패 시 "가게 정보를 가져오지 못했어요" + 다시 시도 안내를 보여 준다', () => {
    const d = describeLive(null, 'error', kindLabel, week, 6);
    expect(d.pctText).toBeNull();
    expect(d.bigtext).toBe('가게 정보를 가져오지 못했어요');
    expect(d.insight).toContain('다시 시도해 주세요');
    expect(d.eyebrow).toBe('현재 화면 · 2026-51주');
  });

  it('빈 결과: 화면 안 0곳이면 이유와 이동 안내를 말한다', () => {
    const d = describeLive(sample({ total: 0, aiCount: 0, invisible: 0, pct: 0, aiPins: [], places: [] }), 'ready', kindLabel, week, 6);
    expect(d.pctText).toBeNull();
    expect(d.bigtext).toBe('이 화면엔 카페가 없어요');
    expect(d.insight).toContain('지도를 더 넓게 줄이거나 성수로 돌아가');
  });
});

describe('빈 결과 · 느린 응답 · 오류 상태 판정 (v5.4)', () => {
  it('느린 응답: loading 이고 1.2초를 넘으면 안내 배너 문구, 아니면 null', () => {
    expect(slowNoticeText(false, 5000)).toBeNull();
    expect(slowNoticeText(true, 0)).toBeNull();
    expect(slowNoticeText(true, 1199)).toBeNull();
    expect(SLOW_RESPONSE_MS).toBe(1200);
    expect(slowNoticeText(true, 1200)).toBe('주변 가게 정보를 불러오는 중이에요… (잠시만 기다려 주세요)');
    expect(slowNoticeText(true, 2500, true)).toBe('검색 결과를 찾는 중이에요… (잠시만 기다려 주세요)');
  });

  it('빈 결과 판정: ready 이고 total 0 이면서 tooWide 가 아닐 때만 true', () => {
    expect(isEmptyLive(null, 'ready')).toBe(false);
    expect(isEmptyLive({ total: 0, tooWide: false }, 'loading')).toBe(false);
    expect(isEmptyLive({ total: 0, tooWide: true }, 'ready')).toBe(false);
    expect(isEmptyLive({ total: 0, tooWide: false }, 'ready')).toBe(true);
    expect(isEmptyLive({ total: 3, tooWide: false }, 'ready')).toBe(false);
  });
});
