import { describe, expect, it } from 'vitest';
import { compareRegionName, compareSido, SIDO_ORDER, subareasOf, sidoRank } from '@/lib/course/regions';

describe('region ordering', () => {
  it('places Seoul first, then Gyeonggi and Incheon before other metros and provinces', () => {
    expect(SIDO_ORDER.slice(0, 4)).toEqual(['seoul', 'gyeonggi', 'incheon', 'busan']);
    expect(sidoRank('seoul')).toBe(0);
    expect(sidoRank('busan')).toBeLessThan(sidoRank('gangwon'));
    expect(sidoRank('unknown')).toBe(SIDO_ORDER.length);
    const slugs = ['jeju', 'busan', 'gyeonggi', 'seoul', 'incheon', 'daegu'].map((slug) => ({ slug, name_ko: slug }));
    expect([...slugs].sort(compareSido).map((item) => item.slug)).toEqual(['seoul', 'gyeonggi', 'incheon', 'busan', 'daegu', 'jeju']);
  });

  it('sorts children in Korean locale order', () => {
    const names = ['성동구', '강남구', '강동구', '송파구'].map((name_ko) => ({ name_ko }));
    expect([...names].sort(compareRegionName).map((item) => item.name_ko)).toEqual(['강남구', '강동구', '성동구', '송파구']);
  });
});

describe('subareasOf (alias-derived sub-area chips)', () => {
  it('turns 성동구 aliases into 성수·왕십리·옥수·금호 (drops 성동구 and the 성수동 duplicate)', () => {
    expect(subareasOf({ name_ko: '성동구', aliases: ['성수', '성동구', '성수동', '왕십리', '옥수', '금호'] }))
      .toEqual(['성수', '왕십리', '옥수', '금호']);
  });

  it('drops the region name, its stem and administrative prefixes', () => {
    expect(subareasOf({ name_ko: '강남구', aliases: ['강남', '강남구', '강남역', '역삼', '논현'] }))
      .toEqual(['강남역', '역삼', '논현']);
    expect(subareasOf({ name_ko: '서구', aliases: ['둔산', '둔산동', '대전 서구', '월평', '갈마'] }))
      .toEqual(['둔산', '월평', '갈마']);
    expect(subareasOf({ name_ko: '성남시 분당구', aliases: ['분당', '판교', '정자', '서현', '야탑', '성남'] }))
      .toEqual(['판교', '정자', '서현', '야탑']);
    expect(subareasOf({ name_ko: '강서구', aliases: ['강서', '서울 강서구', '마곡', '화곡', '발산', '등촌'] }))
      .toEqual(['마곡', '화곡', '발산', '등촌']);
  });

  it('deduplicates redundant prefix aliases (건대 vs 건대입구, 가산 vs 가산디지털단지, 일산 vs 일산동구)', () => {
    expect(subareasOf({ name_ko: '광진구', aliases: ['건대', '광진구', '건대입구', '구의', '자양', '군자'] }))
      .toEqual(['건대', '구의', '자양', '군자']);
    expect(subareasOf({ name_ko: '금천구', aliases: ['가산', '가산디지털단지', '독산', '시흥동'] }))
      .toEqual(['가산', '독산', '시흥동']);
    expect(subareasOf({ name_ko: '고양시', aliases: ['일산', '일산동구', '일산서구', '고양', '화정', '행신'] }))
      .toEqual(['일산', '화정', '행신']);
  });

  it('returns an empty list for sido entries with no real aliases', () => {
    expect(subareasOf({ name_ko: '서울특별시', aliases: ['서울'] })).toEqual([]);
    expect(subareasOf({ name_ko: '부산광역시', aliases: ['부산'] })).toEqual([]);
  });
});
