import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // OG 이미지 라우트가 읽는 번들 폰트를 서버리스 함수에 포함
  outputFileTracingIncludes: {
    '/api/og': ['./app/api/og/fonts/**'],
  },
};

export default nextConfig;
