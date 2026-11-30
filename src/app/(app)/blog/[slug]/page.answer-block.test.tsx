import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import BlogPostPage from './page';

vi.mock('@/lib/analytics/track-client', () => ({ track: vi.fn() }));

async function renderArticle(slug: string) {
  const html = renderToStaticMarkup(await BlogPostPage({ params: Promise.resolve({ slug }) }));
  const article = html.match(/<article\b[^>]*>[\s\S]*?<\/article>/)?.[0];
  expect(article).toBeDefined();
  return article!.replace(/<(script|template)\b[^>]*>[\s\S]*?<\/\1>/g, '');
}

it.each([
  {
    slug: 'pochemu-neyroset-vret',
    question: 'Почему нейросеть уверенно сообщает то, чего не было?',
    source: 'https://openai.com/index/why-language-models-hallucinate/',
    date: '2025-09-05',
    dateLabel: '5 сентября 2025',
  },
  {
    slug: 'ii-agent-prostymi-slovami',
    question: 'Чем ИИ-агент отличается от обычного чата?',
    source: 'https://www.anthropic.com/research/building-effective-agents',
    date: '2024-12-19',
    dateLabel: '19 декабря 2024',
  },
])('renders a dated beginner answer before the cover in $slug', async ({ slug, question, source, date, dateLabel }) => {
  const article = await renderArticle(slug);
  const block = article.match(/<section\b[^>]*aria-labelledby="beginner-answer-question"[^>]*>[\s\S]*?<\/section>/)?.[0];

  expect(block, 'the answer must be present in the article HTML').toBeDefined();
  expect(block?.replaceAll('\u00a0', ' ')).toContain(question);
  expect(block).toMatch(/<strong>Короткий ответ:<\/strong>\s+[^<]+<\/p>/);
  expect(block).toMatch(/<strong>Пример:<\/strong>\s+[^<]+<\/p>/);
  expect(block).toContain('Источник:');
  expect(block).toContain(`href="${source}"`);
  expect(block).toMatch(new RegExp(`<time datetime="${date}">${dateLabel}`, 'i'));
  expect(article.search(/<img\b/)).toBeGreaterThan(article.indexOf(block!));
});

it('omits the beginner answer from an automatically published article', async () => {
  const article = await renderArticle('hy-mt3-perevodchik-lokalno');

  expect(article).not.toContain('aria-labelledby="beginner-answer-question"');
});
