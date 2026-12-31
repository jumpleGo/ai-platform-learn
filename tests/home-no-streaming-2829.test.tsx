import React, { Suspense, type ReactNode } from 'react';
import { existsSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { renderToReadableStream } from 'react-dom/server.edge';
import { chromium } from '@playwright/test';
import { expect, it, vi } from 'vitest';
import HomePage from '@/app/(app)/(home)/page';
import { PaymentModalProvider } from '@/components/payment/payment-modal-context';

vi.stubGlobal('React', React);
vi.mock('server-only', () => ({}));
vi.mock('@/lib/session', () => ({ getSession: async () => null }));
vi.mock('@/lib/db/progress', () => ({ getCompletedLessonIds: vi.fn(), getStudyStreak: vi.fn() }));
vi.mock('@/lib/db/subscriptions', () => ({ getSubscription: vi.fn() }));
// База отвечает не сразу, как на сайте: без задержки заглушка загрузки не успела бы попасть в HTML
vi.mock('@/lib/db/courses', () => ({
  getPublishedCoursesWithLessons: () => new Promise((done) => setTimeout(() => done([]), 50)),
}));
vi.mock('@/lib/db/reels', () => ({ listPublishedReels: async () => [] }));
vi.mock('@/components/home-variant-analytics', () => ({ HomeVariantAnalytics: () => null }));

// Next оборачивает страницу в Suspense каждым loading.tsx на пути к ней — собираем так же
async function homeAsServed() {
  const app = resolve('src/app');
  let segment = resolve('src/app/(app)/(home)');
  expect(readdirSync(segment)).toContain('page.tsx');
  const Page = HomePage as unknown as () => ReactNode;
  let tree: ReactNode = <Page />;
  for (;;) {
    const file = join(segment, 'loading.tsx');
    if (existsSync(file)) {
      const { default: Loading } = await import(/* @vite-ignore */ file);
      tree = <Suspense fallback={<Loading />}>{tree}</Suspense>;
    }
    if (segment === app) break;
    segment = dirname(segment);
  }
  const stream = await renderToReadableStream(
    <PaymentModalProvider><main>{tree}</main></PaymentModalProvider>,
  );
  return new Response(stream).text();
}

// С заглушкой загрузки текст главной приходил в <div hidden>, который открывает только скрипт:
// робот без скриптов видел пустые плашки
it('основной текст главной виден в HTML без выполнения скриптов', async () => {
  const html = await homeAsServed();
  expect(html).toContain('Научитесь работать');
  const browser = await chromium.launch({ channel: 'chromium' });
  try {
    const page = await (await browser.newContext({ javaScriptEnabled: false })).newPage();
    await page.route('**/*', (route) => route.abort());
    await page.setContent(`<!doctype html><html><body>${html}</body></html>`, { waitUntil: 'commit' });
    const text = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
    expect(text).toContain('Научитесь работать с ИИ');
    expect(text).toContain('Маленькая школа ИИ');
    expect(text).toContain('Для команд разработки');
  } finally {
    await browser.close();
  }
}, 30_000);
