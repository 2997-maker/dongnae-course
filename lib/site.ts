export const SITE_NAME = '동네 AI 코스 · 허수 판독기';
export const SITE_DESCRIPTION =
  'GenRank.com AI 6곳 지수와 카카오 지도 실시간 정보로 동네 코스를 짜고, AI 추천이 허수인지 판독합니다.';
export const SITE_TAGLINE = 'AI 6곳 추천에서 허수를 걸러 걷기 좋은 동네 코스를 짜드려요';

/** Public origin for canonical URLs, Open Graph images, robots.txt and sitemap.xml. */
export function getSiteUrl(): string {
  const explicit = (process.env.NEXT_PUBLIC_SITE_URL ?? process.env.SITE_URL ?? '').trim();
  if (explicit) return explicit.replace(/\/+$/, '');
  const vercel = (process.env.VERCEL_URL ?? '').trim();
  if (vercel) return `https://${vercel.replace(/\/+$/, '')}`;
  return 'http://localhost:3000';
}
