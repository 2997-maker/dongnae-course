import type { KakaoPlace } from '@/lib/types';

const messages = {
  NOT_CONFIGURED: '서버 환경변수 KAKAO_REST_API_KEY가 설정되지 않았습니다',
  UPSTREAM: '카카오 로컬 검색에 실패했습니다',
  BAD_RESPONSE: '카카오 로컬 응답 형식이 올바르지 않습니다',
  TIMEOUT: '카카오 로컬 응답 시간이 초과됐습니다',
  BUDGET: '카카오 실시간 검색 요청 한도에 도달했습니다',
};

export class KakaoError extends Error {
  constructor(public code: keyof typeof messages) {
    super(messages[code]);
    this.name = 'KakaoError';
  }
}

function record(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function field(doc: Record<string, unknown>, key: string): string {
  const value = doc[key];
  if (typeof value !== 'string') throw new KakaoError('BAD_RESPONSE');
  return value;
}

export function parseKakaoSearchResponse(value: unknown): KakaoPlace[] {
  if (!record(value) || !record(value.meta) || !Array.isArray(value.documents) ||
      typeof value.meta.is_end !== 'boolean' || !Number.isSafeInteger(value.meta.total_count) ||
      !Number.isSafeInteger(value.meta.pageable_count)) throw new KakaoError('BAD_RESPONSE');

  return value.documents.map((document: unknown) => {
    if (!record(document)) throw new KakaoError('BAD_RESPONSE');
    const x = field(document, 'x').trim();
    const y = field(document, 'y').trim();
    const lng = Number(x);
    const lat = Number(y);
    if (!x || !y || !Number.isFinite(lng) || !Number.isFinite(lat) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      throw new KakaoError('BAD_RESPONSE');
    }
    const distance = field(document, 'distance').trim();
    const meters = distance ? Number(distance) : NaN;
    return {
      id: field(document, 'id'), name: field(document, 'place_name'),
      category: field(document, 'category_name'), categoryGroupCode: field(document, 'category_group_code'),
      phone: field(document, 'phone'), address: field(document, 'address_name'),
      roadAddress: field(document, 'road_address_name'), url: field(document, 'place_url'), lng, lat,
      distanceMeters: Number.isFinite(meters) && meters >= 0 ? meters : null,
    };
  });
}
