import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // All API routes are dynamic (request-time). No external calls at build time.
  experimental: {},
};

export default nextConfig;
