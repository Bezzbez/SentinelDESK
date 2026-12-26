import type { NextConfig } from 'next';

const apiOrigin = process.env.API_ORIGIN ?? 'http://127.0.0.1:4000';

const config: NextConfig = {
  // Lets two builds run next to each other.
  distDir: process.env.NEXT_DIST_DIR ?? '.next',
  transpilePackages: ['@sentineldesk/contracts'],
  poweredByHeader: false,
  // The project has its own instructions in CLAUDE.md.
  agentRules: false,
  experimental: {
    agentUpgrade: false,
    // Without a connection the app stays and waits, instead of giving way to the browser's error page.
    useOffline: true,
  },
  // Where the web server asks for the first page: always the same place as the rewrite.
  env: { API_ORIGIN: apiOrigin },
  // One origin for the browser: docs/decisions.md, D5.
  rewrites: async () => [{ source: '/api/:path*', destination: `${apiOrigin}/api/:path*` }],
  // The Content Security Policy needs a new nonce per request, so it is in src/proxy.ts.
  headers: async () => [
    {
      source: '/:path*',
      headers: [
        // Browsers ignore this one on http, so it does not affect local work.
        { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'no-referrer' },
        { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
        { key: 'Cross-Origin-Resource-Policy', value: 'same-origin' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
      ],
    },
    {
      // Without a version in their names, so a changed picture may take a day to arrive.
      source: '/brand/:path*',
      headers: [
        { key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' },
      ],
    },
    {
      source: '/icon.svg',
      headers: [{ key: 'Content-Type', value: 'image/svg+xml; charset=utf-8' }],
    },
    // src/proxy.ts leaves these out. They never need to run or show anything of their own.
    ...['/_next/static/:path*', '/_next/image', '/brand/:path*', '/icon.svg'].map((source) => ({
      source,
      headers: [
        {
          key: 'Content-Security-Policy',
          value: "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'",
        },
      ],
    })),
  ],
};

export default config;
