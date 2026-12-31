import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: 'standalone',
  // Просмотр dev-сборки с телефона: запросы к /_next приходят с адреса в
  // локальной сети, и без этого списка Next их блокирует — страница
  // отрисовывается, но React не монтируется и ничего не работает.
  allowedDevOrigins: ['192.168.*.*', '10.*.*.*', '*.local'],
  // загрузка превью-обложек уроков через server actions
  experimental: { serverActions: { bodySizeLimit: '6mb' } },
  async redirects() {
    return [
      {
        // Confirmed legacy ID URL: redirect before the lesson starts streaming.
        source: '/courses/O9aFw3KZqEFyGxnJB8fX/lessons/CY4AYMjQMSbND8TUYSFQ',
        destination: '/courses/claude-code-agents/lessons/2',
        statusCode: 301,
      },
      {
        source: '/courses/it-vibecoding',
        destination: '/courses/vibecoding',
        statusCode: 301,
      },
    ];
  },
  // текстовые версии статей (#2321): какие слаги открыты, решает src/lib/blog-markdown.ts,
  // остальные адреса .md отбивает кодом 404 src/proxy.ts ещё до этого правила
  async rewrites() {
    return [{ source: '/blog/:slug([^/]+)\\.md', destination: '/blog/:slug/markdown' }];
  },
  // файлы из public/ Next по умолчанию отдаёт без кеша (max-age=0) — сцена
  // весит ~2.7 МБ и без этого качается заново при каждом визите
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
        ],
      },
      {
        source: '/marionette/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=604800, stale-while-revalidate=86400' }],
      },
      {
        source: '/scene/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=604800, stale-while-revalidate=86400' }],
      },
    ];
  },
};

export default nextConfig;
