import { getCourse, CourseError } from '@/lib/course/orchestrator';
import { GenrankError } from '@/lib/genrank/client';
import { jsonError, jsonOk } from '@/lib/api/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store', Pragma: 'no-cache' };

/** 코스 조합 오케스트레이션 — GenRank(서버 캐시) + 카카오 로컬(실시간, 저장 없음). 응답은 항상 no-store. */
export async function GET(request: Request): Promise<Response> {
  const params = new URL(request.url).searchParams;
  try {
    const course = await getCourse({
      region: params.get('region') ?? undefined,
      subarea: params.get('subarea') ?? undefined,
      purpose: params.get('purpose') ?? undefined,
      situation: params.get('situation') ?? undefined,
      food: params.get('food') ?? undefined,
      hobby: params.get('hobby') ?? undefined,
      mood: params.get('mood') ?? undefined,
      seed: params.get('seed') ?? undefined,
    });
    return jsonOk(course, NO_STORE);
  } catch (error) {
    if (error instanceof CourseError) {
      return jsonError(error.status, error.code, error.message, NO_STORE);
    }
    if (error instanceof GenrankError) {
      const status = error.code === 'NOT_CONFIGURED' ? 503
        : error.code === 'RATE_LIMITED' || error.code === 'QUOTA_EXCEEDED' ? 429
          : error.code === 'TIMEOUT' ? 504 : 502;
      const message = error.code === 'NOT_CONFIGURED'
        ? '서버 환경변수 GENRANK_API_KEY / KAKAO_REST_API_KEY가 설정되지 않았습니다'
        : error.message;
      return jsonError(status, error.code, message, NO_STORE, error.retryAfter);
    }
    return jsonError(500, 'INTERNAL', '코스를 만들지 못했습니다', NO_STORE);
  }
}
