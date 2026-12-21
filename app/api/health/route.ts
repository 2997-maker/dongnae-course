import { isGenrankConfigured, isKakaoLocalConfigured } from '@/lib/config';
import { getQuotaState } from '@/lib/genrank/quota';
import type { HealthResponse } from '@/lib/types';
import { jsonOk } from '@/lib/api/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Reports configuration state as booleans only — never key values. */
export async function GET(): Promise<Response> {
  const body: HealthResponse = {
    genrank: isGenrankConfigured(),
    kakaoLocal: isKakaoLocalConfigured(),
    kakaoMap: Boolean(process.env.NEXT_PUBLIC_KAKAO_MAP_KEY?.trim()),
    quota: getQuotaState(),
  };
  return jsonOk(body, { 'Cache-Control': 'no-store' });
}
