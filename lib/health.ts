import 'server-only';
import { isGenrankConfigured, isKakaoLocalConfigured } from '@/lib/config';
import { getQuotaState } from '@/lib/genrank/quota';
import type { HealthResponse } from '@/lib/types';

/** Configuration state as booleans only — never key values. Shared by `/api/health` and SSR. */
export function readHealth(): HealthResponse {
  return {
    genrank: isGenrankConfigured(),
    kakaoLocal: isKakaoLocalConfigured(),
    kakaoMap: Boolean(process.env.NEXT_PUBLIC_KAKAO_MAP_KEY?.trim()),
    quota: getQuotaState(),
  };
}
