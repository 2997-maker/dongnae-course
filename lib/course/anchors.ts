import type { KakaoPlace } from '@/lib/types';

/** Anchor resolution rules (pure, unit-tested) shared by the course orchestrator. */

export const ADMIN_SUFFIX = /(특별자치시|특별자치도|광역시|특별시|도|시|군|구)$/u;

/** Common short forms that Kakao addresses use for parent provinces/cities (e.g. 경기도 → 경기, 충청북도 → 충북). */
const PARENT_SHORT: Record<string, string[]> = {
  서울특별시: ['서울'], 경기도: ['경기'], 인천광역시: ['인천'], 부산광역시: ['부산'], 대구광역시: ['대구'],
  대전광역시: ['대전'], 광주광역시: ['광주'], 울산광역시: ['울산'], 세종특별자치시: ['세종'],
  강원특별자치도: ['강원', '강원도'], 충청북도: ['충북', '충청북'], 충청남도: ['충남', '충청남'],
  전북특별자치도: ['전북', '전라북도', '전라북'], 전라남도: ['전남', '전라남'],
  경상북도: ['경북', '경상북'], 경상남도: ['경남', '경상남'], 제주특별자치도: ['제주'],
};

const METRO_PARENT = /(서울특별시|부산광역시|대구광역시|인천광역시|광주광역시|대전광역시|울산광역시|세종특별자치시)$/u;

/** Guard radius against cross-city homonym matches: 5km around the anchor for metro wards, 8km for larger non-metro cities. */
export function guardMetersFor(parentName: string | null): number {
  return parentName && METRO_PARENT.test(parentName) ? 5000 : 8000;
}

export function regionTokens(name: string): string[] {
  return name.trim().split(/\s+/).filter(Boolean);
}

export function parentNeedles(parentName: string | null | undefined): string[] {
  if (!parentName) return [];
  const needles = new Set<string>([parentName, parentName.replace(ADMIN_SUFFIX, '')]);
  for (const extra of PARENT_SHORT[parentName] ?? []) needles.add(extra);
  return [...needles].filter((needle) => needle.length >= 2);
}

export function addressText(place: Pick<KakaoPlace, 'address' | 'roadAddress'>): string {
  return [place.address, place.roadAddress].filter(Boolean).join(' ');
}

/**
 * The Kakao address must fall inside the region (every name token, e.g. `성남시` and `분당구`) and, when the
 * region has a parent, inside that parent city/province (e.g. 대전광역시 — so `부산광역시 서구청` is rejected).
 * Places without any address text are not rejected here (the distance guard still applies).
 */
export function addressMatchesRegion(
  place: Pick<KakaoPlace, 'address' | 'roadAddress'>,
  name: string,
  parentName: string | null,
): boolean {
  const text = addressText(place);
  if (!text) return true;
  const regionOk = regionTokens(name).every((token) => {
    if (text.includes(token)) return true;
    const stem = token.replace(ADMIN_SUFFIX, '');
    return stem.length >= 2 && stem !== token && text.includes(stem);
  });
  if (!regionOk) return false;
  if (!parentName) return true;
  return parentNeedles(parentName).some((needle) => text.includes(needle));
}

/** Kakao registers planned city halls ("청주시청 (2029년 3월 예정)", "강북구청 (2030년 완공예정)") — never use them. */
export const SCHEDULED_PLACE = /(예정|완공\s*예정|신청사)/u;
export function isScheduledPlace(place: Pick<KakaoPlace, 'name' | 'category'>): boolean {
  return SCHEDULED_PLACE.test(place.name + ' ' + place.category);
}

const OFFICE_WORD = /(시청|구청|군청|도청|청사|주민센터|행정복지센터|면사무소|읍사무소)/u;
const OFFICE_NOT = /(주차|은행|출장소|우체국|경찰|소방|교육청|세무서|법원|검찰|병원|보건소|도서관|박물관|체육|문화원|복지관|기업|회사|조합)/u;
const PUBLIC_CATEGORY = /(지방행정기관|공공기관|행정기관|자치행정기관)/u;

export function isPublicOffice(place: Pick<KakaoPlace, 'name' | 'category'>): boolean {
  if (isScheduledPlace(place)) return false;
  if (OFFICE_NOT.test(place.name)) return false;
  return PUBLIC_CATEGORY.test(place.category) && OFFICE_WORD.test(place.name);
}

/** City/district/province hall ordering: 시청/구청/군청/도청 first, then 청사, then 주민센터. */
export function officePriority(place: Pick<KakaoPlace, 'name' | 'category'>): number {
  if (/(시청|구청|군청|도청)/u.test(place.name)) return 0;
  if (/청사/u.test(place.name)) return 1;
  return 2;
}

export function pickOffice(places: KakaoPlace[]): KakaoPlace | null {
  const offices = places.filter(isPublicOffice);
  if (!offices.length) return null;
  return [...offices].sort((a, b) => officePriority(a) - officePriority(b))[0];
}

const STATION_NOT = /(오피스텔|아파트|상가|빌딩|타워|주차|출구|화장실|도서관|교차로|입구|지점|정류소|충전소)/u;

export function isStation(place: Pick<KakaoPlace, 'name' | 'category' | 'categoryGroupCode'>): boolean {
  if (isScheduledPlace(place)) return false;
  if (STATION_NOT.test(place.name) || /(주차장|화장실|도서관)/u.test(place.category)) return false;
  return place.categoryGroupCode === 'SW8' || /(지하철|전철|기차역|경의중앙|수인분당|신분당)/u.test(place.category);
}

export function isDongOffice(place: Pick<KakaoPlace, 'name' | 'category'>): boolean {
  if (isScheduledPlace(place)) return false;
  return /(주민센터|행정복지센터|면사무소|읍사무소)/u.test(place.name) &&
    /(지방행정기관|주민센터|행정복지센터|공공기관|행정기관)/u.test(place.category);
}

/** Junk POIs that must never anchor a neighborhood (shops, gas, ponds, rivers, streets, cafes, apartments, hotels…). */
export const JUNK_ANCHOR = /(다이소|주유소|충전소|보드게임|카지노|영화관|메가박스|CGV|롯데시네마|연못|저수지|호수|한강|하천|폭포|등산로|봉우리|둘레길|올레길|수목원|전망대|상점가|로데오|거리|골목|먹자|먹거리|타운|카페|음식점|식당|바베큐|아파트|호텔|모텔|펜션|병원|약국|학원|은행|편의점|마트|주차장|정류소|정류장|터미널|세차|찜질방|노래방|PC방|당구장|오피스텔|빌딩|타워|개방화장실|화장실)/u;

export function isJunkAnchor(place: Pick<KakaoPlace, 'name' | 'category'>): boolean {
  if (JUNK_ANCHOR.test(place.name + ' ' + place.category)) return true;
  // Natural features (mountain/stream/river/pond/lake/forest) are not neighborhood centers either.
  return /(산|천|강|숲|호수|저수지|연못|폭포|계곡|해변|해수욕장)$/u.test(place.name.trim());
}

export function officeQuery(name: string, parentName: string | null): string {
  const suffix = name.endsWith('도') ? '청' : (name.endsWith('시') || name.endsWith('구') || name.endsWith('군')) ? '청' : '시청';
  const office = name + suffix;
  return parentName ? `${parentName} ${office}` : office;
}

/** Normalized office queries: parent-scoped first (`대전광역시 서구청`), then a wider fallback without a stray bare 구청. */
export function baseAnchorQueries(name: string, parentName: string | null): string[] {
  const primary = officeQuery(name, parentName);
  const queries = [primary];
  if (parentName) {
    const stem = parentName.replace(ADMIN_SUFFIX, '');
    const shortParent = PARENT_SHORT[parentName]?.[0] ?? stem;
    const shortPrimary = `${shortParent} ${primary.slice(parentName.length).trim()}`;
    if (shortPrimary !== primary && shortPrimary.length > 0) queries.push(shortPrimary);
  }
  const bare = name.endsWith('도') || name.endsWith('시') || name.endsWith('구') || name.endsWith('군') ? name + '청' : name + '시청';
  // A bare `서구청` is ambiguous across cities — only use it for multi-word or unique names when a parent exists.
  if (!parentName || name.includes(' ')) queries.push(bare);
  return [...new Set(queries)];
}

/** Province-level names end in 도 too — `여의도` is a neighborhood, not a province. */
const PROVINCE_NAMES = /^(서울특별시|부산광역시|대구광역시|인천광역시|광주광역시|대전광역시|울산광역시|세종특별자치시|경기도|강원특별자치도|강원도|충청북도|충청남도|전라북도|전북특별자치도|전라남도|경상북도|경상남도|제주특별자치도|제주도)$/u;

export function canTryStation(subarea: string): boolean {
  if (/(동|가|읍|면|시|구|군)$/u.test(subarea)) return false;
  if (/(특별자치도|특별자치시|특별시|광역시)$/u.test(subarea)) return false;
  return !PROVINCE_NAMES.test(subarea);
}

export function stationQuery(subarea: string): string {
  return /역$/u.test(subarea) ? subarea : subarea + '역';
}

export function canTryDongOffice(subarea: string): boolean {
  if (/(시|구|군)$/u.test(subarea)) return false;
  if (/(특별자치도|특별자치시|특별시|광역시)$/u.test(subarea)) return false;
  return !PROVINCE_NAMES.test(subarea);
}

export function dongQuery(subarea: string): string {
  return /(동|가|읍|면)$/u.test(subarea) ? subarea : subarea + '동';
}
