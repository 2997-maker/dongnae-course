/** Synthetic Kakao Local search fixtures (fictional places; tests only). */

export type KakaoDocSpec = { id: string; name: string; category: string; lng: number; lat: number; distance?: string; address?: string; groupCode?: string };

export const KAKAO_DOCS: KakaoDocSpec[] = [
  { id: 'k-alpha', name: '카페 알파', category: '음식점 > 카페 > 커피전문점', lng: 127.1234, lat: 37.5380 },
  { id: 'k-mont', name: '카페 몬트', category: '음식점 > 카페', lng: 127.1250, lat: 37.5370 },
  { id: 'k-beta', name: '카페 베타', category: '음식점 > 카페', lng: 127.1260, lat: 37.5360 },
  { id: 'k-gamma', name: '카페 감마', category: '음식점 > 카페 > 디저트카페', lng: 127.1270, lat: 37.5350 },
  { id: 'k-delta', name: '카페 델타', category: '음식점 > 카페', lng: 127.1280, lat: 37.5340 },
  { id: 'k-sushi', name: '스시 하나', category: '음식점 > 일식 > 초밥,롤', lng: 127.1220, lat: 37.5390 },
  { id: 'k-ramen', name: '라멘 둘', category: '음식점 > 일식 > 라멘', lng: 127.1210, lat: 37.5400 },
  { id: 'k-soba', name: '소바 셋', category: '음식점 > 일식 > 소바', lng: 127.1200, lat: 37.5410 },
  { id: 'k-vinyl', name: '레코드 숍 하나', category: '쇼핑,유통 > 취미용품점 > 음반점', lng: 127.1240, lat: 37.5420 },
  { id: 'k-park', name: '천호 공원', category: '여행 > 관광,명소 > 공원', lng: 127.1255, lat: 37.5335 },
  { id: 'k-office', name: '강동구청', category: '부동산 > 부동산 > 공공기관', lng: 127.1235, lat: 37.5300 },
  { id: 'k-eps', name: '카페 엡실론', category: '음식점 > 카페', lng: 127.1245, lat: 37.5385 },
  { id: 'k-hansik', name: '한식 하나', category: '음식점 > 한식 > 한정식', lng: 127.0280, lat: 37.4970, address: '서울 강남구 테스트로 1' },
  { id: 'k-spa1', name: '스파 하나', category: '서비스,산업 > 뷰티 > 마사지', lng: 127.0285, lat: 37.4975, address: '서울 강남구 테스트로 1' },
  { id: 'k-spa2', name: '스파 둘', category: '서비스,산업 > 뷰티 > 마사지', lng: 127.0290, lat: 37.4980, address: '서울 강남구 테스트로 1' },
  { id: 'k-flower', name: '꽃집 하나', category: '서비스,산업 > 이벤트 > 꽃집', lng: 127.0295, lat: 37.4985, address: '서울 강남구 테스트로 1' },
  { id: 'k-hair', name: '헤어 하나', category: '서비스,산업 > 미용 > 미용실 > 헤어샵', lng: 127.1245, lat: 37.5390 },
];

export function kakaoDoc(spec: KakaoDocSpec) {
  const address = spec.address ?? '서울 강동구 테스트로 1';
  return {
    id: spec.id, place_name: spec.name, category_name: spec.category, category_group_code: spec.groupCode ?? 'CE7',
    category_group_name: '카페', phone: '02-000-0000', address_name: address,
    road_address_name: address, x: String(spec.lng), y: String(spec.lat),
    place_url: `https://place.map.kakao.com/${spec.id}`, distance: spec.distance ?? '',
  };
}

export function kakaoResponse(docs: KakaoDocSpec[] = KAKAO_DOCS) {
  return {
    meta: { total_count: docs.length, pageable_count: docs.length, is_end: true },
    documents: docs.map(kakaoDoc),
  };
}

export function jsonResponse(body: unknown, init: { status?: number; headers?: Record<string, string> } = {}): Response {
  return new Response(JSON.stringify(body), {
    status: init.status ?? 200,
    headers: { 'Content-Type': 'application/json', ...(init.headers ?? {}) },
  });
}
