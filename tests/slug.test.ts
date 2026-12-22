import { describe, expect, it } from 'vitest';
import { buildQuestionSlug, isValidLeafKey, isValidRegionSlug, isValidUuid, parseQuestionSlug } from '@/lib/genrank/slug';

describe('question slugs', () => {
  it('round trips a regional question', () => {
    const slug = buildQuestionSlug('places-cafes', 'seoul-gangdong');
    expect(slug).toBe('places-cafes--seoul-gangdong');
    expect(parseQuestionSlug(slug)).toEqual({ leaf: 'places-cafes', region: 'seoul-gangdong' });
  });

  it.each(['', 'A', 'a--b', 'a-', 'a/b', '../a', 'a\n'])('rejects %j as a leaf or region', (value) => {
    expect(isValidLeafKey(value)).toBe(false);
    expect(isValidRegionSlug(value)).toBe(false);
    expect(parseQuestionSlug(`leaf--${value}`)).toBeNull();
  });

  it('validates UUID syntax', () => {
    expect(isValidUuid('00000000-0000-4000-8000-000000000001')).toBe(true);
    expect(isValidUuid('not-uuid')).toBe(false);
  });
});
