export const SITE_NAME = '나간김에';
export const SITE_DESCRIPTION =
  '나간 김에 다 끝내는 15분 도보 동네 코스 — GenRank.com AI 추천과 카카오 지도 실시간 정보로 밥·볼일·관리·취미를 한 번에.';
export const SITE_TAGLINE = '나간 김에 다 끝내는 15분 도보 동네 코스';

/** Public origin for canonical URLs, Open Graph images, robots.txt and sitemap.xml. */
export function getSiteUrl(): string {
  const explicit = (process.env.NEXT_PUBLIC_SITE_URL ?? process.env.SITE_URL ?? '').trim();
  if (explicit) return explicit.replace(/\/+$/, '');
  const vercel = (process.env.VERCEL_URL ?? '').trim();
  if (vercel) return `https://${vercel.replace(/\/+$/, '')}`;
  return 'http://localhost:3000';
}
