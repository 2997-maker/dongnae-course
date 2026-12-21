import { GenrankError, genrankFetch } from '@/lib/genrank/client';
import { InvalidGenrankQuery, isAllowedGenrankPath, isValidGenrankPath, sanitizeGenrankQuery } from '@/lib/genrank/allowlist';
import { parseModelsResponse, parseQuestionResult, parseRegionsResponse, parseRunsResponse } from '@/lib/genrank/schema';
import { jsonError, jsonOk } from '@/lib/api/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ path: string[] }> };

function parserFor(path: string): ((value: unknown) => unknown) | undefined {
  if (path === 'regions') return parseRegionsResponse;
  if (path === 'models') return parseModelsResponse;
  if (path === 'runs') return parseRunsResponse;
  if (/^questions\/[^/]+\/results$/.test(path)) return parseQuestionResult;
  return undefined;
}

/** Whitelisted GenRank v2 proxy — GET only, language=ko forced, server cache + quota guard. */
export async function GET(request: Request, context: Context): Promise<Response> {
  const { path } = await context.params;
  const segments = Array.isArray(path) ? path : [];

  if (!isValidGenrankPath(segments)) {
    return jsonError(400, 'INVALID_PATH', 'GenRank 경로 형식이 올바르지 않습니다');
  }
  if (!isAllowedGenrankPath(segments)) {
    return jsonError(403, 'PATH_NOT_ALLOWED', '허용되지 않은 GenRank 경로입니다');
  }

  let query: URLSearchParams;
  try {
    query = sanitizeGenrankQuery(segments, new URL(request.url).searchParams);
  } catch (error) {
    if (error instanceof InvalidGenrankQuery) {
      return jsonError(400, 'INVALID_QUERY', '쿼리 파라미터가 올바르지 않습니다');
    }
    throw error;
  }

  const joined = segments.join('/');
  try {
    const result = await genrankFetch<unknown>(joined, query, { parse: parserFor(joined) });
    return jsonOk(result.data, {
      'Cache-Control': 'private, max-age=60',
      'X-Genrank-Cache': result.stale ? 'STALE' : result.cached ? 'HIT' : 'MISS',
      'X-Genrank-Updated-At': result.updatedAt,
    });
  } catch (error) {
    if (error instanceof GenrankError) {
      const status = error.code === 'NOT_CONFIGURED' ? 503
        : error.code === 'RATE_LIMITED' || error.code === 'QUOTA_EXCEEDED' ? 429
          : error.code === 'TIMEOUT' ? 504 : 502;
      return jsonError(status, error.code, error.message, {}, error.retryAfter);
    }
    return jsonError(502, 'UPSTREAM', 'GenRank 요청을 처리하지 못했습니다');
  }
}

function methodNotAllowed(): Response {
  return jsonError(405, 'METHOD_NOT_ALLOWED', 'GET 요청만 허용됩니다', { Allow: 'GET' });
}

export const POST = methodNotAllowed;
export const PUT = methodNotAllowed;
export const PATCH = methodNotAllowed;
export const DELETE = methodNotAllowed;
