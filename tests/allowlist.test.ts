import { describe, expect, it } from 'vitest';
import { InvalidGenrankQuery, isAllowedGenrankPath, isValidGenrankPath, sanitizeGenrankQuery } from '@/lib/genrank/allowlist';

const UUID = '00000000-0000-4000-8000-000000000001';

describe('GenRank path allowlist', () => {
  it.each([
    ['regions'], ['models'], ['runs'], ['categories'], ['categories', 'places-cafes'],
    ['categories', 'places-cafes', 'rankings'], ['categories', 'places-cafes', 'citations'],
    ['questions', 'results'], ['questions', 'places-cafes--seoul-gangdong', 'results'],
    ['questions', 'places-cafes--seoul-gangdong', 'history'], ['entities', 'search'],
    ['entities', UUID], ['entities', UUID, 'overview'],
  ])('allows %j', (...segments) => {
    expect(isAllowedGenrankPath(segments)).toBe(true);
  });

  it.each([
    [], ['admin'], ['regions', 'extra'], ['questions'], ['questions', 'bad slug', 'results'],
    ['questions', 'places-cafes', 'results'], ['questions', 'places-cafes--seoul-gangdong', 'delete'],
    ['entities', 'not-a-uuid'], ['entities', UUID, 'raw'], ['categories', 'Bad_Key'],
    ['categories', 'places-cafes', 'unknown'], ['questions', 'places-cafes--seoul--gangdong', 'results'],
  ])('rejects %j', (...segments) => {
    expect(isAllowedGenrankPath(segments)).toBe(false);
  });

  it('rejects traversal and non-slug segments before allowlisting', () => {
    for (const bad of [['..'], ['regions', '..'], ['a/b'], ['%2e%2e'], ['regions?x=1'], ['']]) {
      expect(isValidGenrankPath(bad)).toBe(false);
      expect(isAllowedGenrankPath(bad)).toBe(false);
    }
  });
});

describe('GenRank query sanitizer', () => {
  it('forces language=ko and drops unknown parameters', () => {
    const params = sanitizeGenrankQuery(['models'], new URLSearchParams('scope=regional&evil=1&language=en'));
    expect(params.get('language')).toBe('ko');
    expect(params.get('scope')).toBe('regional');
    expect(params.has('evil')).toBe(false);
  });

  it('keeps only language on endpoints without parameters', () => {
    const params = sanitizeGenrankQuery(['regions'], new URLSearchParams('limit=9999'));
    expect([...params.keys()]).toEqual(['language']);
  });

  it('validates slugs (max 50, question-slug shape)', () => {
    const ok = sanitizeGenrankQuery(['questions', 'results'], new URLSearchParams({ slugs: 'places-cafes--seoul-gangdong,places-dining--seoul-gangdong' }));
    expect(ok.get('slugs')).toContain('places-cafes--seoul-gangdong');
    expect(() => sanitizeGenrankQuery(['questions', 'results'], new URLSearchParams())).toThrow(InvalidGenrankQuery);
    expect(() => sanitizeGenrankQuery(['questions', 'results'], new URLSearchParams({ slugs: 'not-a-slug' }))).toThrow(InvalidGenrankQuery);
    const tooMany = Array.from({ length: 51 }, (_, i) => `places-cafes--region-${i}`).join(',');
    expect(() => sanitizeGenrankQuery(['questions', 'results'], new URLSearchParams({ slugs: tooMany }))).toThrow(InvalidGenrankQuery);
  });

  it('validates history parameters (entity UUID, weeks 1~8)', () => {
    const ok = sanitizeGenrankQuery(['questions', 'places-cafes--seoul-gangdong', 'history'], new URLSearchParams({ entity: UUID, weeks: '8' }));
    expect(ok.get('entity')).toBe(UUID);
    expect(ok.get('weeks')).toBe('8');
    expect(() => sanitizeGenrankQuery(['questions', 'places-cafes--seoul-gangdong', 'history'], new URLSearchParams({ entity: 'x' }))).toThrow(InvalidGenrankQuery);
    expect(() => sanitizeGenrankQuery(['questions', 'places-cafes--seoul-gangdong', 'history'], new URLSearchParams({ entity: UUID, weeks: '9' }))).toThrow(InvalidGenrankQuery);
    expect(() => sanitizeGenrankQuery(['questions', 'places-cafes--seoul-gangdong', 'history'], new URLSearchParams({ entity: UUID, weeks: '0' }))).toThrow(InvalidGenrankQuery);
  });

  it('validates entity search query length', () => {
    expect(sanitizeGenrankQuery(['entities', 'search'], new URLSearchParams({ q: '카페' })).get('q')).toBe('카페');
    expect(() => sanitizeGenrankQuery(['entities', 'search'], new URLSearchParams())).toThrow(InvalidGenrankQuery);
    expect(() => sanitizeGenrankQuery(['entities', 'search'], new URLSearchParams({ q: '가'.repeat(81) }))).toThrow(InvalidGenrankQuery);
  });
});
