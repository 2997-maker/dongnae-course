import { isValidUuid, parseQuestionSlug } from './slug';

/** language is fixed globally. These are the only client-controlled parameters. */
export const ALLOWED_PARAMS = {
  models: ['scope'],
  runs: ['scope'],
  'questions/results': ['slugs'],
  'questions/:slug/history': ['entity', 'weeks'],
  'entities/search': ['q'],
} as const;

export class InvalidGenrankQuery extends Error {}

export function isValidGenrankPath(segments: string[]): boolean {
  return segments.length > 0 && segments.every((segment) => /^[a-zA-Z0-9-]+$/.test(segment));
}

export function isAllowedGenrankPath(segments: string[]): boolean {
  if (!isValidGenrankPath(segments)) return false;
  const [root, identifier, action] = segments;
  if (segments.length === 1) return ['regions', 'models', 'runs', 'categories'].includes(root);
  if (segments.length > 3) return false;

  switch (root) {
    case 'categories':
      return /^[a-z0-9-]+$/.test(identifier) &&
        (!action || ['rankings', 'history', 'matrix', 'citations'].includes(action));
    case 'questions':
      return action ? ['results', 'history'].includes(action) && Boolean(parseQuestionSlug(identifier)) : identifier === 'results';
    case 'entities':
      return action ? action === 'overview' && isValidUuid(identifier) : identifier === 'search' || isValidUuid(identifier);
    default:
      return false;
  }
}

export function sanitizeGenrankQuery(segments: string[], searchParams: URLSearchParams): URLSearchParams {
  const path = segments.join('/');
  const endpoint = segments[0] === 'questions' && segments[2] === 'history' ? 'questions/:slug/history' : path;
  const params = new URLSearchParams({ language: 'ko' });
  const allowed = ALLOWED_PARAMS[endpoint as keyof typeof ALLOWED_PARAMS] ?? [];
  for (const name of allowed) {
    const values = searchParams.getAll(name);
    if (!values.length) {
      if (name === 'slugs' || name === 'q') throw new InvalidGenrankQuery();
      continue;
    }
    const value = values[0].trim();
    const valid = (() => {
      switch (name) {
        case 'scope': return ['regional', 'national', 'global'].includes(value);
        case 'slugs': {
          const slugs = value.split(',');
          return slugs.length <= 50 && slugs.every(parseQuestionSlug);
        }
        case 'entity': return isValidUuid(value);
        case 'weeks': return /^[1-8]$/.test(value);
        case 'q': return value.length > 0 && Array.from(value).length <= 80;
      }
    })();
    if (values.length !== 1 || !valid) throw new InvalidGenrankQuery();
    params.set(name, value);
  }
  return params;
}
