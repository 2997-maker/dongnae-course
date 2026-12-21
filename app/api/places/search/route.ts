import { isKakaoLocalConfigured } from '@/lib/config';
import { kakaoKeywordSearch } from '@/lib/places/kakaoLocal';
import { isValidRegionSlug } from '@/lib/genrank/slug';
import { KakaoError } from '@/lib/places/kakaoSchemas';
import { jsonError, jsonOk } from '@/lib/api/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store', Pragma: 'no-cache' };

/** 카카오 로컬 실시간 키워드 검색 래퍼 — 응답을 어디에도 저장/캐시하지 않는다. */
export async function GET(request: Request): Promise<Response> {
  const params = new URL(request.url).searchParams;
  const query = (params.get('query') ?? '').trim();
  const region = (params.get('region') ?? '').trim();
  if (!query || Array.from(query).length > 80) {
    return jsonError(400, 'INVALID_QUERY', 'query는 1~80자여야 합니다', NO_STORE);
  }
  if (region && !isValidRegionSlug(region)) {
    return jsonError(400, 'INVALID_REGION', 'region 슬러그 형식이 올바르지 않습니다', NO_STORE);
  }
  if (!isKakaoLocalConfigured()) {
    return jsonError(503, 'NOT_CONFIGURED', '서버 환경변수 KAKAO_REST_API_KEY가 설정되지 않았습니다', NO_STORE);
  }
  try {
    const places = await kakaoKeywordSearch({ query, size: 15 });
    return jsonOk({ places, query, attribution: '카카오 로컬 실시간' }, NO_STORE);
  } catch (error) {
    if (error instanceof KakaoError) {
      const status = error.code === 'NOT_CONFIGURED' ? 503 : error.code === 'TIMEOUT' ? 504 : 502;
      return jsonError(status, error.code, error.message, NO_STORE);
    }
    return jsonError(502, 'UPSTREAM', '카카오 로컬 검색에 실패했습니다', NO_STORE);
  }
}
