import type { ChipsState } from '@/lib/types';

export type SectorKey = keyof ChipsState;
export type ChipDef = {
  id: string; sector: SectorKey; label: string; kind: 'food' | 'hobby' | 'rule';
  genrankLeaves?: string[]; matchCategories: string[]; kakaoQueries?: string[]; kakaoCategoryCode?: string;
};

const rule = (sector: 'situation' | 'mood', id: string, label: string): ChipDef =>
  ({ id, sector, label, kind: 'rule', matchCategories: [] });

const food = (id: string, label: string, query: string, genrankLeaves: string[], matchCategories: string[], kakaoCategoryCode: string): ChipDef =>
  ({ id, sector: 'food', kind: 'food', label, genrankLeaves, matchCategories, kakaoQueries: ['{region} ' + query], kakaoCategoryCode });

const hobby = (id: string, label: string, kakaoQueries: string[], matchCategories: string[], kakaoCategoryCode?: string): ChipDef =>
  ({ id, sector: 'hobby', kind: 'hobby', label, kakaoQueries: kakaoQueries.map((query) => '{region} ' + query), matchCategories, kakaoCategoryCode });

export const SECTORS: { key: SectorKey; label: string; hint: string; chips: ChipDef[] }[] = [
  {
    key: 'situation', label: '상황', hint: '함께 가는 사람에 맞춰 정거장 수를 정해요',
    chips: [rule('situation', 'solo', '혼자'), rule('situation', 'date', '데이트'), rule('situation', 'friends', '친구와')],
  },
  {
    key: 'food', label: '음식', hint: '먹고 싶은 메뉴를 골라요',
    chips: [
      food('japanese', '일식', '일식', ['places-dining-japanese', 'places-dining'], ['일식', '라멘', '돈카츠', '돈까스', '스시', '초밥', '사시미', '우동', '소바', '이자카야', '교자', '규동', '텐동', '카레', '일본'], 'FD6'),
      food('cafe', '카페·디저트', '카페 디저트', ['places-cafes'], ['카페', '디저트', '커피', '베이커리', '제과'], 'CE7'),
      food('brunch', '브런치', '브런치', ['places-cafes', 'places-dining-western', 'places-dining'], ['브런치', '베이커리', '카페'], 'CE7'),
      food('pasta', '파스타', '파스타', ['places-dining-western', 'places-dining'], ['파스타', '이탈리안', '양식'], 'FD6'),
    ],
  },
  {
    key: 'hobby', label: '취미', hint: '들르고 싶은 장소를 골라요',
    chips: [
      hobby('lp', 'LP·음반샵', ['LP 음반샵', '바이닐'], ['음반', 'LP', '바이닐', '레코드']),
      hobby('vintage', '빈티지·편집샵', ['빈티지샵', '편집샵'], ['빈티지', '편집샵', '구제', '중고']),
      hobby('bookstore', '독립서점', ['독립서점', '서점'], ['서점', '책방', '북스']),
      hobby('exhibition', '전시', ['전시 갤러리', '미술관'], ['전시', '미술관', '갤러리', '박물관'], 'CT1'),
    ],
  },
  {
    key: 'mood', label: '무드', hint: '장소 특성에 맞춰 코스를 구성해요',
    // Mood selections are composition rules, never factual claims about a venue.
    chips: [
      rule('mood', 'quiet', '조용한'), rule('mood', 'retro', '레트로'), rule('mood', 'hip', '힙한'),
      { ...rule('mood', 'walk', '산책하기 좋은'), kakaoQueries: ['{region} 공원 산책로'], kakaoCategoryCode: 'AT4',
        matchCategories: ['공원', '산책', '수변', '둘레길', '광장', '유원지'] },
    ],
  },
];

export const MOOD_PREFERENCES: Record<string, string[]> = {
  quiet: ['bookstore', 'cafe'], retro: ['vintage', 'lp', 'bookstore'], hip: ['vintage', 'lp', 'exhibition'],
};

export const MAX_PER_SECTOR = 2;
export const chipsForSector = (sector: SectorKey) => SECTORS.find(({ key }) => key === sector)?.chips ?? [];
export const getChip = (id: string) => SECTORS.flatMap(({ chips }) => chips).find((chip) => chip.id === id);
export const isExhibitionHobby = (id: string) => id === 'exhibition';

export function parseChipParam(value: string | undefined, sector: SectorKey): string[] {
  const allowed = new Set(chipsForSector(sector).map(({ id }) => id));
  return [...new Set(value?.split(',').map((item) => item.trim()).filter((item) => allowed.has(item)))].slice(0, MAX_PER_SECTOR);
}
