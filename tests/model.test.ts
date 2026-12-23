import { describe, expect, it } from 'vitest';
import { getKindData } from '@/lib/anboin/data';
import {
  SPLIT_DEFAULT,
  SPLIT_MAX,
  SPLIT_MIN,
  clampSplit,
  fogForSplit,
  fogPlaceInfo,
  formatMeters,
  formatPct,
  headlineLine,
  insightFor,
  parseSplit,
  shareQuery,
  stepSplit,
  viewPath,
} from '@/lib/anboin/model';
import { genrankEntityUrl, kakaoPlaceUrl } from '@/lib/links';

describe('커튼 위치 · 안개 계산', () => {
  it('기본 커튼은 42%이고 범위는 4~100%로 잘린다', () => {
    expect(SPLIT_DEFAULT).toBe(42);
    expect(clampSplit(-10)).toBe(SPLIT_MIN);
    expect(clampSplit(250)).toBe(SPLIT_MAX);
    expect(clampSplit(Number.NaN)).toBe(SPLIT_DEFAULT);
    expect(clampSplit(42.34)).toBe(42.3);
  });

  it('parseSplit: 없거나 이상한 값이면 기본값 + explicit=false', () => {
    expect(parseSplit(undefined)).toEqual({ split: 42, explicit: false });
    expect(parseSplit('')).toEqual({ split: 42, explicit: false });
    expect(parseSplit('abc')).toEqual({ split: 42, explicit: false });
    expect(parseSplit('12')).toEqual({ split: 12, explicit: true });
    expect(parseSplit(['60', '5'])).toEqual({ split: 60, explicit: true });
    expect(parseSplit('-5')).toEqual({ split: SPLIT_MIN, explicit: true });
  });

  it('커튼을 왼쪽으로 밀수록 안개가 걷힌다 (alpha·blur 감소)', () => {
    const atDefault = fogForSplit(SPLIT_DEFAULT);
    const half = fogForSplit(23);
    const open = fogForSplit(SPLIT_MIN);
    expect(atDefault.reveal).toBe(0);
    expect(atDefault.alpha).toBeCloseTo(0.36, 2);
    expect(atDefault.blur).toBeCloseTo(2.1, 2);
    expect(half.reveal).toBeGreaterThan(atDefault.reveal);
    expect(half.alpha).toBeLessThan(atDefault.alpha);
    expect(half.blur).toBeLessThan(atDefault.blur);
    expect(open.reveal).toBe(1);
    expect(open.alpha).toBeCloseTo(0.06, 2);
    expect(open.blur).toBeCloseTo(0.2, 2);
    // 오른쪽 끝(AI만 보기)은 기본과 같은 농도
    expect(fogForSplit(SPLIT_MAX).alpha).toBe(atDefault.alpha);
  });

  it('키보드: 좌우 4%p, Shift 10%p, Home/End', () => {
    expect(stepSplit(42, 'ArrowLeft')).toBe(38);
    expect(stepSplit(42, 'ArrowRight')).toBe(46);
    expect(stepSplit(42, 'ArrowLeft', true)).toBe(32);
    expect(stepSplit(10, 'ArrowLeft', true)).toBe(SPLIT_MIN);
    expect(stepSplit(42, 'Home')).toBe(SPLIT_MIN);
    expect(stepSplit(42, 'End')).toBe(SPLIT_MAX);
  });
});

describe('표시 문구', () => {
  it('거리·비율 표기', () => {
    expect(formatMeters(186)).toBe('186m');
    expect(formatMeters(1446)).toBe('1.45km');
    expect(formatPct(92.7)).toBe('92.7%');
    expect(formatPct(100)).toBe('100.0%');
  });

  it('첫 화면 한 줄 핵심 숫자', () => {
    const { area, kind } = getKindData('seongsu', 'cafe')!;
    expect(headlineLine(area, kind)).toBe('성수역 800m 카페 317곳 중 92.7% 안 보임');
    const gunja = getKindData('gunja', 'cafe')!;
    expect(headlineLine(gunja.area, gunja.kind)).toBe('군자역 800m 카페 143곳 중 100.0% 안 보임');
  });

  it('군자 설명 문장은 질문 고정(건대)과 최단 거리를 말한다', () => {
    const { area, kind } = getKindData('gunja', 'cafe')!;
    const text = insightFor(area, kind);
    expect(text).toContain('건대 카페 추천해 줘');
    expect(text).toContain('0곳');
    expect(text).toContain('1.45km');
    expect(text).toContain('레스또 커피');
  });

  it('성수 설명 문장은 이번 주 언급 37곳 중 800m 안 23곳을 말한다', () => {
    const { area, kind } = getKindData('seongsu', 'cafe')!;
    const text = insightFor(area, kind);
    expect(text).toContain('37곳 중 800m 안은 23곳');
    expect(text).toContain('294곳');
  });

  it('공유 URL과 외부 링크', () => {
    expect(viewPath('seongsu', 'cafe')).toBe('/seongsu/cafe');
    expect(shareQuery(42, null)).toBe('?split=42');
    expect(shareQuery(67.6, '771811963')).toBe('?split=68&place=771811963');
    expect(kakaoPlaceUrl('771811963')).toBe('https://place.map.kakao.com/771811963');
    expect(genrankEntityUrl('abc-123')).toBe('https://www.genrank.com/ko-kr/e/abc-123');
  });

  it('안개 너머 가게 정보에 가장 가까운 AI 가게가 붙는다', () => {
    const { kind } = getKindData('seongsu', 'cafe')!;
    const place = kind.places.find((p) => p[1] === '스타벅스 성수점')!;
    const info = fogPlaceInfo(kind, place);
    expect(info.name).toBe('스타벅스 성수점');
    expect(info.nearest).toBeTruthy();
    expect(info.nearest!.name.length).toBeGreaterThan(0);
    expect(info.nearest!.dist).toBeGreaterThan(0);
    expect(info.nearest!.dist).toBeLessThan(800);
  });
});
