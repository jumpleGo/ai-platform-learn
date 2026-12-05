import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import StandaloneFreeLessonPage, { generateStaticParams } from '@/app/(app)/free/[slug]/page';

const nextSteps = [
  { slug: 'gstack-praktikum', next: 'doverie-k-ii' },
  { slug: 'proverka-otvetov-ii', next: 'sam-i-ii' },
  { slug: 'kak-ustroen-ii-agent', next: 'gstack-praktikum' },
  { slug: 'sam-i-ii', next: 'odna-model-raznye-rezultaty' },
  { slug: 'chto-umeet-ii', next: 'proverka-otvetov-ii' },
  { slug: 'doverie-k-ii', next: 'kak-ustroen-ii-agent' },
  { slug: 'kak-sdelan-rolik', next: 'gstack-praktikum' },
];

it.each(nextSteps)('$slug: заканчивается ссылкой на опубликованный урок $next', async ({ slug, next }) => {
  const page = await StandaloneFreeLessonPage({ params: Promise.resolve({ slug }) });
  const html = renderToStaticMarkup(page);
  const lastSection = html.match(/<details\b[^>]*>[\s\S]*?<\/details>/g)?.at(-1);
  const lastParagraph = lastSection?.match(/<p\b[^>]*>[\s\S]*?<\/p>/g)?.at(-1);

  expect(lastParagraph).toMatch(
    new RegExp(`^<p\\b[^>]*>Дальше: <a\\b[^>]*\\shref="/free/${next}"[^>]*>[^<]+</a>\\.</p>$`),
  );
  expect(generateStaticParams()).toContainEqual({ slug: next });
});
