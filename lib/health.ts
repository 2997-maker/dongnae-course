import 'server-only';

export type HealthResponse = {
  ok: boolean;
  service: string;
  data: 'static-json';
  kakaoMap: boolean;
  week: string;
};

/** 배포 확인용 — 설정 상태를 불리언으로만 알려 준다(비밀값 없음). */
export function readHealth(): HealthResponse {
  return {
    ok: true,
    service: '안개 너머 가게',
    data: 'static-json',
    kakaoMap: Boolean(process.env.NEXT_PUBLIC_KAKAO_MAP_KEY?.trim()),
    week: '2026-51',
  };
}
