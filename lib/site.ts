export const SITE_NAME = '안개 너머 가게';
export const SITE_TAGLINE = '안개를 밀어 AI가 미처 못 봤던 우리 동네를 확인하세요';
export const SITE_DESCRIPTION =
  '주말에 유명 핫플 줄 대신 조용한 동네 로컬 카페·식당을 찾거나, 새로 이사·출근한 동네 골목 가게를 발굴하고 싶을 때 — 카카오맵에 등록된 동네 가게를 GenRank.com 2026-51주 6개 AI 모델 언급과 대조해, AI가 한 번도 부르지 않은 가게(성수 카페 317곳 중 294곳, 92.7%)를 지도 위 안개 커튼으로 밀어 보여 줍니다. 가게를 저장하거나 가봤어요를 찍고, 개별 GenRank 원문과 공유 링크를 바로 열 수 있습니다.';

/** Public origin for canonical URLs, Open Graph images, robots.txt and sitemap.xml. */
export function getSiteUrl(): string {
  const explicit = (process.env.NEXT_PUBLIC_SITE_URL ?? process.env.SITE_URL ?? '').trim();
  if (explicit) return explicit.replace(/\/+$/, '');
  const vercel = (process.env.VERCEL_URL ?? '').trim();
  if (vercel) return `https://${vercel.replace(/\/+$/, '')}`;
  return 'http://localhost:3000';
}
