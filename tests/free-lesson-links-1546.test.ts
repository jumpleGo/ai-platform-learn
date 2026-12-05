import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import BlogPostPage from '@/app/(app)/blog/[slug]/page';
import StandaloneFreeLessonPage, { generateMetadata } from '@/app/(app)/free/[slug]/page';
import { SITE_URL } from '@/lib/free-lessons';

vi.mock('@/lib/analytics/track-client', () => ({ track: vi.fn() }));

const LESSON_PATH = '/free/odna-model-raznye-rezultaty';
const LESSON_TITLE = 'Одна модель, разные результаты';

it.each([
  'neiroset-doma-bez-videokarty',
  'promt-inzhiniring-prostymi-slovami',
])('показывает одну ссылку на новый урок в статье %s', async (slug) => {
  const page = await BlogPostPage({ params: Promise.resolve({ slug }) });
  const html = renderToStaticMarkup(page).replaceAll('\u00a0', ' ');
  const article = html.match(/<article\b[^>]*>[\s\S]*?<\/article>/)?.[0];
  expect(article).toBeDefined();
  const links = [...article!.matchAll(/<a\b[^>]*\shref="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)]
    .filter(([, href]) => href === LESSON_PATH);

  expect(links.map(([, , text]) => text), `Ссылка на ${LESSON_PATH}`)
    .toEqual([`бесплатный урок «${LESSON_TITLE}»`]);
});

it('по адресу ссылки открывается нужный бесплатный урок', async () => {
  const params = Promise.resolve({ slug: LESSON_PATH.slice('/free/'.length) });
  const metadata = await generateMetadata({ params });
  const html = renderToStaticMarkup(await StandaloneFreeLessonPage({ params }));

  expect(metadata.alternates?.canonical).toBe(`${SITE_URL}${LESSON_PATH}`);
  expect(html.match(/<h1\b[^>]*>([^<]+)<\/h1>/)?.[1]).toBe(LESSON_TITLE);
  expect(html).toContain('"isAccessibleForFree":true');
});
