export const SITE_NAME = '안개 너머 가게';
export const SITE_TAGLINE = '안개를 밀어 AI가 미처 못 봤던 우리 동네를 확인하세요';
export const SITE_DESCRIPTION =
  '지도를 움직이거나 역·동네·주소를 검색하면 그 화면의 카페·음식점을 GenRank.com 2026-51주 6개 AI 모델 언급과 대조해, AI가 미처 못 본 우리 동네 가게를 지도 위 안개 커튼으로 밀어 보여 줍니다.';

/** Public origin for canonical URLs, Open Graph images, robots.txt and sitemap.xml. */
export function getSiteUrl(): string {
  const explicit = (process.env.NEXT_PUBLIC_SITE_URL ?? process.env.SITE_URL ?? '').trim();
  if (explicit) return explicit.replace(/\/+$/, '');
  const vercel = (process.env.VERCEL_URL ?? '').trim();
  if (vercel) return `https://${vercel.replace(/\/+$/, '')}`;
  return 'http://localhost:3000';
}
