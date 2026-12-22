import { describe, expect, it } from 'vitest';
import {
  addressMatchesRegion, baseAnchorQueries, canTryDongOffice, canTryStation, dongQuery, guardMetersFor,
  isDongOffice, isJunkAnchor, isPublicOffice, isScheduledPlace, isStation, pickOffice, stationQuery,
} from '@/lib/course/anchors';
import type { KakaoPlace } from '@/lib/types';

const place = (input: Partial<KakaoPlace> & Pick<KakaoPlace, 'name' | 'category'>): KakaoPlace => ({
  id: 'p-' + input.name, categoryGroupCode: '', phone: '', address: '', roadAddress: '', url: '',
  lat: 37.5, lng: 127.0, distanceMeters: null, ...input,
});

describe('normalized base anchor (G6 · G14)', () => {
  it('scopes the office query with the parent city and never falls back to an ambiguous bare 구청', () => {
    expect(baseAnchorQueries('서구', '대전광역시')[0]).toBe('대전광역시 서구청');
    expect(baseAnchorQueries('서구', '광주광역시')[0]).toBe('광주광역시 서구청');
    expect(baseAnchorQueries('서구', '대전광역시')).not.toContain('서구청');
    expect(baseAnchorQueries('서구', '광주광역시')).not.toContain('서구청');
    expect(baseAnchorQueries('청주시', '충청북도')[0]).toBe('충청북도 청주시청');
    expect(baseAnchorQueries('서울특별시', null)[0]).toBe('서울특별시청');
    expect(baseAnchorQueries('성남시 분당구', '경기도')[0]).toBe('경기도 성남시 분당구청');
  });

  it('rejects a cross-city office (부산광역시 서구청 for 대전/광주 서구) by address tokens', () => {
    const busanSeogu = place({ name: '부산광역시 서구청', category: '지방행정기관 > 구청', address: '부산광역시 서구 구덕로 135' });
    const daejeonSeogu = place({ name: '대전광역시서구청', category: '지방행정기관 > 구청', address: '대전 서구 둔산동 1300' });
    const gwangjuSeogu = place({ name: '전남광주통합특별시 서구청', category: '지방행정기관 > 구청', address: '전남광주통합특별시 서구 농성동 299' });
    expect(addressMatchesRegion(busanSeogu, '서구', '대전광역시')).toBe(false);
    expect(addressMatchesRegion(busanSeogu, '서구', '광주광역시')).toBe(false);
    expect(addressMatchesRegion(daejeonSeogu, '서구', '대전광역시')).toBe(true);
    expect(addressMatchesRegion(gwangjuSeogu, '서구', '광주광역시')).toBe(true);
    expect(addressMatchesRegion(gwangjuSeogu, '서구', '대전광역시')).toBe(false);
    expect(isPublicOffice(busanSeogu)).toBe(true);
  });

  it('excludes planned city halls (`예정`) and picks the working 임시청사 instead', () => {
    const plannedCheongju = place({ name: '청주시청 (2029년 3월 예정)', category: '지방행정기관 > 시청', address: '충북 청주시 상당구 북문로3가 89-1' });
    const tempCheongju = place({ name: '청주시청 임시청사', category: '지방행정기관 > 시청', address: '충북 청주시 상당구 북문로1가 171-3' });
    const plannedGangbuk = place({ name: '강북구청 (2030년 완공예정)', category: '지방행정기관 > 구청', address: '서울 강북구 수유동 192-59' });
    const tempGangbuk = place({ name: '강북구청 용신빌딩 임시청사', category: '지방행정기관 > 구청', address: '서울 강북구 수유동 230-10' });
    expect(isScheduledPlace(plannedCheongju)).toBe(true);
    expect(isPublicOffice(plannedCheongju)).toBe(false);
    expect(isPublicOffice(tempCheongju)).toBe(true);
    expect(isPublicOffice(plannedGangbuk)).toBe(false);
    expect(isPublicOffice(tempGangbuk)).toBe(true);
    expect(pickOffice([plannedCheongju, tempCheongju])?.name).toBe('청주시청 임시청사');
    expect(pickOffice([plannedGangbuk, tempGangbuk])?.name).toBe('강북구청 용신빌딩 임시청사');
    expect(addressMatchesRegion(tempCheongju, '청주시', '충청북도')).toBe(true);
    expect(addressMatchesRegion(tempGangbuk, '강북구', '서울특별시')).toBe(true);
    // Parking lots and bank branches named after the office are not offices.
    expect(isPublicOffice(place({ name: '청주시청앞주차장', category: '교통시설 > 주차장', address: '충북 청주시' }))).toBe(false);
    expect(isPublicOffice(place({ name: '광주은행 서구청지점', category: '금융 > 은행', address: '광주 서구' }))).toBe(false);
  });

  it('uses a 5km guard for metro wards and 8km for larger non-metro cities', () => {
    expect(guardMetersFor('서울특별시')).toBe(5000);
    expect(guardMetersFor('부산광역시')).toBe(5000);
    expect(guardMetersFor('광주광역시')).toBe(5000);
    expect(guardMetersFor('경기도')).toBe(8000);
    expect(guardMetersFor(null)).toBe(8000);
  });
});

describe('subarea anchor resolution rules (G1)', () => {
  it('recognises subway stations by SW8 category and rejects office-tels / planned stations', () => {
    expect(isStation(place({ name: '군자역 5호선', category: '교통,수송 > 지하철,전철 > 수도권5호선', categoryGroupCode: 'SW8' }))).toBe(true);
    expect(isStation(place({ name: '화정역 3호선', category: '교통,수송 > 지하철,전철 > 수도권3호선', categoryGroupCode: 'SW8' }))).toBe(true);
    expect(isStation(place({ name: '건대입구역자이엘라오피스텔', category: '부동산 > 주거시설 > 오피스텔', categoryGroupCode: '' }))).toBe(false);
    expect(isStation(place({ name: '여의도역 (2028년12월예정)', category: '교통,수송 > 지하철,전철', categoryGroupCode: '' }))).toBe(false);
    expect(isStation(place({ name: '군자역 스마트도서관', category: '교육,학문 > 도서관', categoryGroupCode: '' }))).toBe(false);
  });

  it('recognises 동 주민센터 / 행정복지센터', () => {
    expect(isDongOffice(place({ name: '군자동주민센터', category: '사회,공공기관 > 지방행정기관 > 행정복지센터 > 동행정복지센터' }))).toBe(true);
    expect(isDongOffice(place({ name: 'GS25 군자동주민센터점', category: '가정,생활 > 편의점 > GS25' }))).toBe(false);
  });

  it('strictly filters junk POIs out of the area fallback (연못·한강·다이소·주유소·거리·바베큐·아파트)', () => {
    const junk = [
      place({ name: '세종대학교 아사달연못', category: '교육,학문 > 대학교' }),
      place({ name: '다이소 대학로점', category: '가정,생활 > 생활용품점' }),
      place({ name: '한강', category: '여행 > 관광,명소 > 강' }),
      place({ name: '금호주유소', category: '교통 > 주유소' }),
      place({ name: '양꼬치거리', category: '여행 > 관광,명소 > 거리' }),
      place({ name: '달맞이광장바베큐 성수점', category: '음식점 > 고기/구이' }),
      place({ name: '이문아이파크자이아파트', category: '부동산 > 아파트' }),
      place({ name: '매봉산', category: '여행 > 관광,명소 > 산' }),
      place({ name: '홍제천', category: '여행 > 관광,명소 > 하천' }),
      place({ name: '홈즈앤루팡24 보드게임 연남점', category: '스포츠,레저 > 보드게임' }),
      place({ name: '바르미호텔인터불고 대구 카지노', category: '숙박 > 호텔' }),
    ];
    for (const item of junk) expect(isJunkAnchor(item)).toBe(true);
    for (const good of [
      place({ name: '군자역 5호선', category: '교통,수송 > 지하철,전철', categoryGroupCode: 'SW8' }),
      place({ name: '군자동주민센터', category: '지방행정기관 > 동행정복지센터' }),
      place({ name: '마로니에공원', category: '여행 > 관광,명소 > 공원' }),
    ]) expect(isJunkAnchor(good)).toBe(false);
  });

  it('builds station / 동 office queries and skips them for administrative-area aliases', () => {
    expect(stationQuery('군자')).toBe('군자역');
    expect(stationQuery('강남역')).toBe('강남역');
    expect(canTryStation('군자')).toBe(true);
    expect(canTryStation('노형동')).toBe(false);
    expect(canTryStation('일산동구')).toBe(false);
    // '여의도' ends in 도 but is a neighborhood (island), not a province — the station query must still run.
    expect(canTryStation('여의도')).toBe(true);
    expect(canTryDongOffice('여의도')).toBe(true);
    expect(canTryStation('경기도')).toBe(false);
    expect(canTryStation('제주특별자치도')).toBe(false);
    expect(dongQuery('군자')).toBe('군자동');
    expect(dongQuery('노형동')).toBe('노형동');
    expect(canTryDongOffice('군자')).toBe(true);
    expect(canTryDongOffice('일산동구')).toBe(false);
  });
});
