import { describe, expect, it } from 'vitest';
import { GENRANK_REGIONS_URL, genrankEntityUrl, genrankLeafRegionUrl } from '@/lib/links';
import { formatWeekLabel } from '@/lib/format';

describe('GenRank.com public links', () => {
  it('builds the verified leaf × region page URL', () => {
    expect(genrankLeafRegionUrl('places-cafes', 'seoul-gangdong')).toBe(
      'https://www.genrank.com/ko-kr/c/places-cafes/r/seoul-gangdong',
    );
    expect(genrankLeafRegionUrl('places-dining-japanese', 'seoul-gangnam')).toBe(
      'https://www.genrank.com/ko-kr/c/places-dining-japanese/r/seoul-gangnam',
    );
  });

  it('falls back to the region hub when no leaf or region is known', () => {
    expect(GENRANK_REGIONS_URL).toBe('https://www.genrank.com/ko-kr/r');
    expect(genrankLeafRegionUrl(null, 'seoul-gangdong')).toBe(GENRANK_REGIONS_URL);
    expect(genrankLeafRegionUrl('places-cafes', null)).toBe(GENRANK_REGIONS_URL);
  });

  it('builds the entity page URL with an encoded id', () => {
    expect(genrankEntityUrl('e-beta')).toBe('https://www.genrank.com/ko-kr/e/e-beta');
    expect(genrankEntityUrl('a/b c')).toBe('https://www.genrank.com/ko-kr/e/a%2Fb%20c');
  });
});

describe('formatWeekLabel (measurement week)', () => {
  it('formats week_start dates as ISO week labels', () => {
    expect(formatWeekLabel('2026-12-20')).toBe('2026-51 주');
    expect(formatWeekLabel('2026-12-27')).toBe('2026-52 주');
    expect(formatWeekLabel('2026-12-13')).toBe('2026-50 주');
    expect(formatWeekLabel('2027-01-03')).toBe('2026-53 주');
  });

  it('returns null for missing or invalid values', () => {
    expect(formatWeekLabel(null)).toBeNull();
    expect(formatWeekLabel(undefined)).toBeNull();
    expect(formatWeekLabel('')).toBeNull();
    expect(formatWeekLabel('2026-13-40')).toBeNull();
    expect(formatWeekLabel('not-a-date')).toBeNull();
  });
});
