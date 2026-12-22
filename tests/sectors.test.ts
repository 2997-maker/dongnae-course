import { describe, expect, it } from 'vitest';
import { chipMatchesText, getChip, getPurpose, PURPOSES, SECTORS } from '@/lib/course/sectors';

describe('walk mood false-positive guard (G8)', () => {
  const walk = getChip('walk')!;

  it('no longer matches on the 광장 substring', () => {
    expect(walk.matchCategories).not.toContain('광장');
  });

  it('rejects restaurants whose name contains 광장 (달맞이광장바베큐 성수점)', () => {
    expect(chipMatchesText(walk, '달맞이광장바베큐 성수점 음식점 > 고기/구이 > 바베큐')).toBe(false);
    expect(chipMatchesText(walk, '한강광장 카페 음식점 > 카페')).toBe(false);
    expect(chipMatchesText(walk, '광장 술집 술집 > 호프')).toBe(false);
  });

  it('requires a park/walk category keyword and accepts real parks and trails', () => {
    expect(chipMatchesText(walk, '방화근린공원산책로 여행 > 관광,명소 > 공원')).toBe(true);
    expect(chipMatchesText(walk, '서호꽃뫼공원 건강산책로 여행 > 관광,명소 > 공원 > 산책로')).toBe(true);
    expect(chipMatchesText(walk, '서울숲 여행 > 관광,명소 > 공원 > 도시근린공원')).toBe(true);
    expect(chipMatchesText(walk, '중랑천 여행 > 관광,명소 > 하천')).toBe(true);
    expect(chipMatchesText(walk, '그냥 가게 음식점 > 한식')).toBe(false);
  });
});

describe('outing purpose presets (「오늘 뭐 하러 나가세요?」)', () => {
  it('exposes the four 1-tap presets with the care outing flow (헤어·네일·스파·꽃집·사진관·헬스·요가)', () => {
    expect(PURPOSES.map((purpose) => purpose.id)).toEqual(['eat', 'culture', 'care', 'walk']);
    expect(PURPOSES.map((purpose) => purpose.label)).toEqual(['먹고 쉬기', '취향·문화', '꾸미기·볼일', '바람 쐬기']);
    const care = getPurpose('care')!;
    expect(care.chips).toEqual(expect.arrayContaining(['hair', 'nail', 'spa', 'flower', 'photo', 'fitness']));
    expect(care.leaves).toEqual(expect.arrayContaining(['services-beauty-hair', 'services-beauty-nails', 'services-fitness-gyms', 'services-fitness-yoga']));
    const culture = getPurpose('culture')!;
    expect(culture.chips).toEqual(expect.arrayContaining(['lp', 'bookstore', 'vintage', 'exhibition', 'study']));
    const walk = getPurpose('walk')!;
    expect(walk.requiredChips).toEqual(['walk']);
    expect(walk.chips).toEqual(expect.arrayContaining(['camping', 'photo', 'cafe']));
    expect(getPurpose('unknown')).toBeUndefined();
  });

  it('every purpose chip id resolves to a real chip definition', () => {
    for (const purpose of PURPOSES) {
      for (const id of [...purpose.chips, ...purpose.kakaoChipIds, ...purpose.requiredChips]) {
        expect(getChip(id), `${purpose.id}:${id}`).toBeDefined();
      }
    }
    const hobbyIds = SECTORS.find((sector) => sector.key === 'hobby')!.chips.map((chip) => chip.id);
    expect(hobbyIds).toEqual(expect.arrayContaining(['hair', 'nail', 'fitness']));
  });
});
