import 'server-only';
import { genrankFetch, GenrankError } from './client';
import { parseModelsResponse, parseQuestionResult, parseRegionsResponse, parseRunsResponse } from './schema';
import { buildQuestionSlug, isValidLeafKey, isValidRegionSlug } from './slug';

export const getRegions = () => genrankFetch('regions', undefined, { parse: parseRegionsResponse });
export const getModels = () => genrankFetch('models', new URLSearchParams({ scope: 'regional' }), { parse: parseModelsResponse });
export const getRuns = () => genrankFetch('runs', new URLSearchParams({ scope: 'regional' }), { parse: parseRunsResponse });

export function getQuestionResult(leaf: string, region: string) {
  if (!isValidLeafKey(leaf) || !isValidRegionSlug(region)) throw new GenrankError('BAD_RESPONSE');
  return genrankFetch('questions/' + buildQuestionSlug(leaf, region) + '/results', undefined, { parse: parseQuestionResult });
}
