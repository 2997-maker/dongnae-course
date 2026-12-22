import 'server-only';
import { CourseError, getCourse } from '@/lib/course/orchestrator';
import type { SectorKey } from '@/lib/course/sectors';
import { getRegions } from '@/lib/genrank/service';
import { isValidRegionSlug } from '@/lib/genrank/slug';
import { readHealth } from '@/lib/health';
import type { CourseResponse, HealthResponse, Region } from '@/lib/types';

export const DEFAULT_REGION = 'seoul-gangdong';
export type PageSearchParams = Record<string, string | string[] | undefined>;

export type InitialPageState = {
  /** Effective region slug (the SSR course's region when it loaded, otherwise the requested/fallback slug). */
  region: string;
  /** Region catalog when loaded server-side; null means "unknown — let the client retry"; [] means "not configured". */
  regions: Region[] | null;
  course: CourseResponse | null;
  health: HealthResponse;
};

const CHIP_SECTORS: SectorKey[] = ['situation', 'food', 'hobby', 'mood'];

function firstValue(value: string | string[] | undefined): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  return typeof raw === 'string' ? raw : undefined;
}

export function normalizeParams(
  params: PageSearchParams,
  fallbackRegion = DEFAULT_REGION,
): { region: string; query: Record<string, string | undefined> } {
  const requested = firstValue(params.region);
  const region = requested && isValidRegionSlug(requested) ? requested : fallbackRegion;
  const query: Record<string, string | undefined> = { region, seed: firstValue(params.seed), subarea: firstValue(params.subarea), purpose: firstValue(params.purpose) };
  for (const sector of CHIP_SECTORS) query[sector] = firstValue(params[sector]);
  return { region, query };
}

const EMPTY_HEALTH: HealthResponse = {
  genrank: false,
  kakaoLocal: false,
  kakaoMap: false,
  quota: { limit: null, remaining: null, monthLimit: null, monthRemaining: null, nearLimit: false, exhausted: false, updatedAt: null },
};

async function loadCourse(
  query: Record<string, string | undefined>,
  health: HealthResponse,
  fallbackRegion: string,
): Promise<CourseResponse | null> {
  if (!health.genrank) return null;
  try {
    return await getCourse(query);
  } catch (error) {
    const recoverable = error instanceof CourseError && (error.code === 'UNKNOWN_REGION' || error.code === 'INVALID_REGION');
    if (recoverable && query.region !== fallbackRegion) {
      try {
        return await getCourse({ ...query, region: fallbackRegion, seed: undefined, subarea: undefined });
      } catch {
        return null;
      }
    }
    return null;
  }
}

/**
 * Loads everything the first HTML needs (region catalog, course, health) on the server.
 * Never throws: missing env vars or upstream failures resolve to safe null/empty values so the
 * page renders its setup notice / client-side fallback instead of crashing.
 */
export async function loadInitialPageState(
  params: PageSearchParams,
  options: { defaultRegion?: string } = {},
): Promise<InitialPageState> {
  const fallbackRegion = options.defaultRegion && isValidRegionSlug(options.defaultRegion) ? options.defaultRegion : DEFAULT_REGION;
  let health: HealthResponse;
  try {
    health = readHealth();
  } catch {
    health = EMPTY_HEALTH;
  }
  const { region, query } = normalizeParams(params, fallbackRegion);

  let regions: Region[] | null;
  let course: CourseResponse | null;
  if (!health.genrank) {
    regions = [];
    course = null;
  } else {
    [regions, course] = await Promise.all([
      getRegions()
        .then((result) => result.data.regions)
        .catch(() => null),
      loadCourse(query, health, fallbackRegion),
    ]);
  }
  return { region: course?.region.slug ?? region, regions, course, health };
}
