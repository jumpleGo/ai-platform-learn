import { afterEach, describe, expect, it, vi } from 'vitest';
import * as blog from '@/lib/blog';
import { renderBlogPost } from './fixtures/blog-page';

vi.mock('@/lib/analytics/track-client', () => ({ track: vi.fn() }));

const CARD = /<section\b[^>]*data-blog-cta-position="after_first_third"[\s\S]*?<\/section>/g;
const AFTER_BODY = /^<\/div><section\b[^>]*data-blog-cta-position="after_body"/;

// Разметка до и после карточки; заодно проверяет, что карточка ровно одна
function aroundCard(html: string) {
  const cards = [...html.matchAll(CARD)];
  expect(cards).toHaveLength(1);
  const [card] = cards;
  return { before: html.slice(0, card.index), after: html.slice(card.index + card[0].length) };
}

// На границе: дальше заголовок или конец текста, а сразу над карточкой не заголовок раздела
function isInsideSection({ before, after }: ReturnType<typeof aroundCard>) {
  return /<\/h[23]>$/.test(before) || !(/^<h[23]\b/.test(after) || AFTER_BODY.test(after));
}

async function renderBody(blocks: string[]) {
  vi.spyOn(blog, 'getBlogPost').mockReturnValue({
    ...blog.BLOG_POSTS[0], slug: 'fixture', body: blocks.join('\n\n'), faq: [], lessonPath: null,
  });
  // Страница расставляет неразрывные пробелы, для сравнения текста они не важны
  return aroundCard((await renderBlogPost('fixture')).replace(/\u00a0|&nbsp;/g, ' '));
}

afterEach(() => vi.restoreAllMocks());

describe('место карточки урока в статье', () => {
  it('перед ближайшим заголовком после первой трети', async () => {
    // Девять блоков: первая треть кончается на «Абзац один»
    const { before, after } = await renderBody([
      'Начало.', '## Первый', 'Абзац один.', 'Абзац два.',
      '## Второй', 'Абзац три.', 'Абзац четыре.', '## Третий', 'Конец.',
    ]);
    expect(before).toMatch(/Абзац два\.<\/p>$/);
    expect(after).toMatch(/^<h2\b[^>]*>Второй<\/h2>/);
  });

  it('остаётся на месте, если первая треть кончается перед заголовком', async () => {
    const { before, after } = await renderBody([
      'Начало.', '## Первый', 'Абзац один.', '### Второй', 'Абзац два.', 'Абзац три.', '## Третий', 'Абзац четыре.', 'Конец.',
    ]);
    expect(before).toMatch(/Абзац один\.<\/p>$/);
    expect(after).toMatch(/^<h3\b[^>]*>Второй<\/h3>/);
  });

  it('после текста статьи, если дальше первой трети заголовков нет', async () => {
    const { before, after } = await renderBody([
      'Начало.', '## Единственный', 'Абзац один.', 'Абзац два.', 'Абзац три.', 'Конец.',
    ]);
    expect(before).toMatch(/Конец\.<\/p>$/);
    expect(after).toMatch(AFTER_BODY);
  });

  it('во всех статьях карточка одна и не стоит внутри раздела', async () => {
    const inside: string[] = [];
    for (const { slug } of blog.BLOG_POSTS) {
      if (isInsideSection(aroundCard(await renderBlogPost(slug)))) inside.push(slug);
    }
    expect(inside).toEqual([]);
  }, 60_000);
});
