import type { Metadata, Viewport } from 'next';
import { getSiteUrl, SITE_DESCRIPTION, SITE_NAME, SITE_TAGLINE } from '@/lib/site';
import './globals.css';

const siteUrl = getSiteUrl();
const HOME_TITLE = `${SITE_NAME} — AI가 부르지 않은 동네 가게 지도 · 성수 카페 92.7% 안 보임`;
const defaultOgImage = { url: '/api/og', width: 1200, height: 630, alt: `${SITE_NAME} — ${SITE_TAGLINE}` };

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: HOME_TITLE,
    template: `%s · ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  keywords: [
    '안개 너머 가게',
    'GenRank',
    'AI 추천',
    '동네 가게',
    '동네 지도',
    '성수 카페',
    '조용한 동네 카페',
    '로컬 카페 식당',
    '역·동네·주소 검색',
    '동네 가게 저장',
  ],
  openGraph: {
    type: 'website',
    locale: 'ko_KR',
    siteName: SITE_NAME,
    title: HOME_TITLE,
    description: SITE_DESCRIPTION,
    url: '/',
    images: [defaultOgImage],
  },
  twitter: {
    card: 'summary_large_image',
    title: HOME_TITLE,
    description: SITE_DESCRIPTION,
    images: ['/api/og'],
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#F1EEE7',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <head>
        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
