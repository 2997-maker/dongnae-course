import type { ChipsState } from '@/lib/types';

export type SectorKey = keyof ChipsState;
/** Where a chip's candidates come from: GenRank AI index leaves (genrank) or Kakao Local realtime only (kakao). */
export type ChipDataSource = 'genrank' | 'kakao';
export type ChipDef = {
  id: string; sector: SectorKey; label: string; kind: 'food' | 'hobby' | 'rule';
  dataSource?: ChipDataSource;
  genrankLeaves?: string[]; matchCategories: string[]; excludeCategories?: string[];
  kakaoQueries?: string[]; kakaoCategoryCode?: string;
};

const rule = (sector: 'situation' | 'mood', id: string, label: string): ChipDef =>
  ({ id, sector, label, kind: 'rule', matchCategories: [] });

const food = (
  id: string, label: string, query: string, genrankLeaves: string[], matchCategories: string[], kakaoCategoryCode: string,
): ChipDef => ({
  id, sector: 'food', kind: 'food', label, dataSource: 'genrank', genrankLeaves, matchCategories,
  kakaoQueries: ['{region} ' + query], kakaoCategoryCode,
});

const foodKakao = (id: string, label: string, query: string, matchCategories: string[], kakaoCategoryCode: string): ChipDef => ({
  id, sector: 'food', kind: 'food', label, dataSource: 'kakao', matchCategories,
  kakaoQueries: ['{region} ' + query], kakaoCategoryCode,
});

const hobby = (
  id: string, label: string, genrankLeaves: string[] | undefined, kakaoQueries: string[], matchCategories: string[], kakaoCategoryCode?: string,
): ChipDef => ({
  id, sector: 'hobby', kind: 'hobby', label, dataSource: genrankLeaves ? 'genrank' : 'kakao', genrankLeaves,
  kakaoQueries: kakaoQueries.map((query) => '{region} ' + query), matchCategories, kakaoCategoryCode,
});

/**
 * Taste chips. GenRank-backed chips map onto real GenRank v2 region leaves (verified 2026-12-22);
 * a few Kakao-only chips (dataSource 'kakao') cover tastes GenRank does not index yet.
 */
export const SECTORS: { key: SectorKey; label: string; hint: string; chips: ChipDef[] }[] = [
  {
    key: 'situation', label: '상황', hint: '함께 가는 사람에 맞춰 정거장 수를 정해요',
    chips: [rule('situation', 'solo', '혼자'), rule('situation', 'date', '데이트'), rule('situation', 'friends', '친구와')],
  },
  {
    key: 'food', label: '음식', hint: '먹고 싶은 메뉴를 골라요',
    chips: [
      food('korean', '한식', '한식', ['places-dining-korean', 'places-dining'],
        ['한식', '국밥', '백반', '한정식', '찌개', '감자탕', '보쌈', '비빔밥', '설렁탕', '죽'], 'FD6'),
      food('chinese', '중식', '중식', ['places-dining-chinese', 'places-dining'],
        ['중식', '중국', '짜장', '짬뽕', '딤섬', '마라', '양꼬치', '만두', '탕수육'], 'FD6'),
      food('japanese', '일식', '일식', ['places-dining-japanese', 'places-dining'],
        ['일식', '라멘', '돈카츠', '돈까스', '스시', '초밥', '사시미', '우동', '소바', '이자카야', '교자', '규동', '텐동', '카레', '일본'], 'FD6'),
      food('pasta', '양식·파스타', '양식 파스타', ['places-dining-western', 'places-dining'],
        ['양식', '파스타', '이탈리안', '스테이크', '프렌치', '레스토랑', '리조또', '피자'], 'FD6'),
      food('brunch', '브런치', '브런치', ['places-cafes', 'places-dining-western'],
        ['브런치', '베이커리', '베이글', '디저트카페', '카페'], 'CE7'),
      food('cafe', '카페·디저트', '카페 디저트', ['places-cafes'],
        ['카페', '디저트', '커피', '베이커리', '제과'], 'CE7'),
      foodKakao('bunsik', '분식', '분식',
        ['분식', '떡볶이', '김밥', '튀김', '순대', '어묵', '만두'], 'FD6'),
      foodKakao('grill', '고기·구이', '고기 구이',
        ['고기', '구이', '숯불', '삼겹', '곱창', '정육', '소고기', '돼지고기', '오겹살'], 'FD6'),
    ],
  },
  {
    key: 'hobby', label: '취미·볼일', hint: '들르고 싶은 장소를 골라요',
    chips: [
      hobby('study', '스터디카페', ['places-study-cafes'], ['스터디카페'], ['스터디카페', '스터디룸', '스터디']),
      hobby('photo', '사진관', ['services-events-photography'], ['사진관'], ['사진관', '셀프사진관', '사진 스튜디오', '스튜디오', '필름']),
      hobby('flower', '꽃집', ['services-events-florists'], ['꽃집'], ['꽃집', '플라워', '화원']),
      hobby('spa', '스파·마사지', ['services-beauty-spa'], ['마사지 스파'], ['마사지', '스파', '테라피', '스웨디시', '아로마', '안마']),
      hobby('hair', '헤어', ['services-beauty-hair'], ['헤어', '미용실'], ['헤어', '미용실', '이발', '바버', '커트', '펌']),
      hobby('nail', '네일', ['services-beauty-nails'], ['네일'], ['네일', '네일아트']),
      hobby('fitness', '헬스·요가', ['services-fitness-gyms', 'services-fitness-yoga'], ['헬스', '요가'], ['헬스', '피트니스', '요가', '필라테스']),
      hobby('camping', '캠핑장', ['places-campsites'], ['캠핑장'], ['캠핑', '야영장', '글램핑', '카라반']),
      hobby('golf', '골프', ['places-golf-courses'], ['골프장'], ['골프', '스크린골프', '골프연습장']),
      hobby('lp', 'LP·음반샵', undefined, ['LP 음반샵', '바이닐'], ['음반', 'LP', '바이닐', '레코드']),
      hobby('bookstore', '독립서점', undefined, ['독립서점', '서점'], ['서점', '책방', '북스']),
      hobby('vintage', '빈티지·편집샵', undefined, ['빈티지샵', '편집샵'], ['빈티지', '편집샵', '구제', '중고']),
      hobby('exhibition', '전시', undefined, ['전시 갤러리', '미술관'], ['전시', '미술관', '갤러리', '박물관'], 'CT1'),
    ],
  },
  {
    key: 'mood', label: '무드', hint: '장소 특성에 맞춰 코스를 구성해요',
    // Mood selections are composition rules, never factual claims about a venue.
    chips: [
      rule('mood', 'quiet', '조용한'), rule('mood', 'retro', '레트로'), rule('mood', 'hip', '힙한'),
      { ...rule('mood', 'walk', '산책하기 좋은'), kakaoQueries: ['{region} 공원 산책로'], kakaoCategoryCode: 'AT4',
        // '광장' must never match: a bbq restaurant called '…광장바베큐' is not a park. Food/drink categories are excluded.
        matchCategories: ['공원', '산책로', '둘레길', '수변', '숲', '하천', '관광명소'],
        excludeCategories: ['음식점', '카페', '술집', '바베큐', '식당'] },
    ],
  },
];

/** Outing purpose presets — 「오늘 뭐 하러 나가세요?」 (1-tap, hybrid GenRank places-* + services-* + curated Kakao hobbies). */
export type PurposeId = 'eat' | 'culture' | 'care' | 'walk';
export type PurposeDef = {
  id: PurposeId; label: string; hint: string;
  /** Soft taste chips — candidates matching these rank first (and become the main anchor stop). */
  chips: string[];
  /** Composition rules the purpose insists on (e.g. 바람 쐬기 always includes a park). */
  requiredChips: string[];
  /** GenRank leaves fetched for this purpose (validated against the region's leaves, capped at 4 upstream fetches). */
  leaves: string[];
  /** Chips whose Kakao realtime queries are run around the anchor for this purpose. */
  kakaoChipIds: string[];
};

export const PURPOSES: PurposeDef[] = [
  {
    id: 'eat', label: '먹고 쉬기', hint: '밥이랑 카페 한 번에',
    chips: ['korean', 'chinese', 'japanese', 'pasta', 'brunch', 'cafe', 'bunsik', 'grill'],
    requiredChips: [], leaves: ['places-dining', 'places-cafes'], kakaoChipIds: [],
  },
  {
    id: 'culture', label: '취향·문화', hint: 'LP·서점·빈티지·전시·스터디',
    chips: ['lp', 'bookstore', 'vintage', 'exhibition', 'study'],
    requiredChips: [], leaves: ['places-study-cafes'], kakaoChipIds: ['bookstore', 'lp', 'exhibition'],
  },
  {
    id: 'care', label: '꾸미기·볼일', hint: '헤어·네일·스파·꽃집·사진관·헬스·요가',
    chips: ['hair', 'nail', 'spa', 'flower', 'photo', 'fitness'],
    requiredChips: [],
    leaves: ['services-beauty-hair', 'services-beauty-nails', 'services-beauty-spa', 'services-fitness-gyms',
      'services-fitness-yoga', 'services-events-florists', 'services-events-photography'],
    kakaoChipIds: ['hair', 'nail', 'spa'],
  },
  {
    id: 'walk', label: '바람 쐬기', hint: '공원 산책 · 캠핑 · 사진 · 카페',
    chips: ['walk', 'camping', 'photo', 'cafe'],
    requiredChips: ['walk'], leaves: ['places-cafes', 'places-campsites'], kakaoChipIds: ['walk', 'camping'],
  },
];

export const getPurpose = (id: string | null | undefined): PurposeDef | undefined =>
  PURPOSES.find((purpose) => purpose.id === id);

export const MOOD_PREFERENCES: Record<string, string[]> = {
  quiet: ['bookstore', 'study', 'cafe'], retro: ['vintage', 'lp', 'bookstore'], hip: ['vintage', 'lp', 'exhibition', 'photo'],
};

export const MAX_PER_SECTOR = 2;
export const chipsForSector = (sector: SectorKey) => SECTORS.find(({ key }) => key === sector)?.chips ?? [];
export const getChip = (id: string) => SECTORS.flatMap(({ chips }) => chips).find((chip) => chip.id === id);
export const isExhibitionHobby = (id: string) => id === 'exhibition';

/** True when `text` matches one of the chip's keywords and none of its exclusions (e.g. walk excludes restaurants). */
export function chipMatchesText(chip: Pick<ChipDef, 'matchCategories' | 'excludeCategories'>, text: string): boolean {
  const haystack = text.toLowerCase();
  if (!chip.matchCategories.some((keyword) => haystack.includes(keyword.toLowerCase()))) return false;
  return !(chip.excludeCategories ?? []).some((keyword) => haystack.includes(keyword.toLowerCase()));
}

export function parseChipParam(value: string | undefined, sector: SectorKey): string[] {
  const allowed = new Set(chipsForSector(sector).map(({ id }) => id));
  return [...new Set(value?.split(',').map((item) => item.trim()).filter((item) => allowed.has(item)))].slice(0, MAX_PER_SECTOR);
}
