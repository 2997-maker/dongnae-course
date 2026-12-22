import { GenrankError } from '@/lib/genrank/client';
import { getRegions } from '@/lib/genrank/service';
import { jsonError, jsonOk } from '@/lib/api/http';
import type { RegionsResponse } from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** 84개 지역 + leaf 카탈로그 (서버 캐시 24시간). */
export async function GET(): Promise<Response> {
  try {
    const result = await getRegions();
    const body: RegionsResponse = {
      regions: result.data.regions,
      updatedAt: result.updatedAt,
      cached: result.cached,
      attribution: '출처: GenRank.com',
    };
    return jsonOk(body, {
      'Cache-Control': 'private, max-age=60',
      'X-Genrank-Cache': result.stale ? 'STALE' : result.cached ? 'HIT' : 'MISS',
      'X-Genrank-Updated-At': result.updatedAt,
    });
  } catch (error) {
    if (error instanceof GenrankError) {
      const status = error.code === 'NOT_CONFIGURED' ? 503 : error.code === 'RATE_LIMITED' || error.code === 'QUOTA_EXCEEDED' ? 429 : 502;
      return jsonError(status, error.code, error.message, {}, error.retryAfter);
    }
    return jsonError(502, 'UPSTREAM', 'GenRank 지역 목록을 불러오지 못했습니다');
  }
}
