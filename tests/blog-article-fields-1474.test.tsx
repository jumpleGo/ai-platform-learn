import { afterEach, expect, it, vi } from 'vitest';
import * as blog from '@/lib/blog';
import { renderBlogPost } from './fixtures/blog-page';

vi.mock('@/lib/analytics/track-client', () => ({ track: vi.fn() }));

const legacyPost: blog.BlogPost = {
  slug: 'article-fields-fixture',
  title: 'Заголовок статьи',
  lead: 'Описание статьи.',
  seoTitle: 'Заголовок статьи',
  seoDescription: 'Описание статьи.',
  published: '2024-01-12',
  updated: '2024-01-12',
  topic: 'Инструменты',
  body: 'Основной текст статьи.',
  faq: [{ question: 'Частый вопрос?', answer: 'Привычный ответ.' }],
  lessonPath: '/courses/original/lessons/2',
  cover: '/blog/fixture.webp',
};

const validSources = [
  { url: 'https://example.com/documentation', date: '2024-02-29' },
  { url: 'http://example.org/archive', date: '2024-01-12' },
];
const invalidSources = [
  { url: 'ftp://example.com/archive', date: '2024-01-12' },
  { url: '//example.com/no-scheme', date: '2024-01-12' },
  { url: 'https://', date: '2024-01-12' },
  { url: 'https://example.com/non-iso', date: '12.01.2024' },
  { url: 'https://example.com/invalid-day', date: '2024-02-30' },
];
const validLesson = { path: '/courses/example/lessons/3', title: 'Связанный урок' };
const invalidLessons = [
  { path: 'https://example.com/courses/example/lessons/3', title: 'External lesson' },
  { path: '//example.com/courses/example/lessons/3', title: 'Protocol-relative lesson' },
  { path: '/blog/lesson', title: 'Not a course' },
  { path: '/courses/%2e%2e/blog/lesson', title: 'Outside of courses after normalization' },
  { path: '/courses/', title: 'Course index' },
];

async function renderArticle(fields: Partial<Pick<blog.BlogPost, 'shortAnswer' | 'sources' | 'relatedLessons'>> = {}) {
  vi.spyOn(blog, 'getBlogPost').mockReturnValue({ ...legacyPost, ...fields });
  return renderBlogPost(legacyPost.slug);
}

function section(html: string, id: string) {
  return html.match(new RegExp(`<section\\b[^>]*aria-labelledby="${id}"[^>]*>[\\s\\S]*?<\\/section>`))?.[0] ?? '';
}

afterEach(() => vi.restoreAllMocks());

it('renders the short answer in an article section', async () => {
  const shortAnswer = 'Краткое объяснение.';
  const html = await renderArticle({ shortAnswer });
  expect(section(html, 'post-short-answer')).toContain(shortAnswer);
});

it('renders only HTTP(S) sources with valid ISO calendar dates', async () => {
  const html = await renderArticle({ sources: [...validSources, ...invalidSources] });
  const sources = section(html, 'post-sources');
  for (const { url, date } of validSources) {
    expect(sources).toContain(`href="${url}"`);
    expect(sources).toContain(`<time dateTime="${date}">`);
  }
  for (const { url } of invalidSources) expect(html.includes(`href="${url}"`), url).toBe(false);
});

it('renders related lessons only for internal /courses/ paths', async () => {
  const html = await renderArticle({ relatedLessons: [validLesson, ...invalidLessons] });
  const lessons = section(html, 'post-related-lessons');
  expect(lessons).toContain(`href="${validLesson.path}"`);
  expect(lessons.replaceAll('\u00a0', ' ')).toContain(validLesson.title);
  for (const { title } of invalidLessons) expect(html.includes(title), title).toBe(false);
});

it('keeps legacy article content and markup when the new fields are absent or unusable', async () => {
  const html = await renderArticle();
  expect(html).toContain('<h1 class=');
  expect(html).toContain(`${legacyPost.title}</h1>`);
  expect(html).toContain(legacyPost.lead);
  expect(html).toContain(legacyPost.body);
  expect(html).toContain('id="post-faq"');
  expect(html).toContain(`href="${legacyPost.lessonPath}"`);
  expect(html.match(/data-blog-cta-position=/g)).toHaveLength(2);
  for (const id of ['post-short-answer', 'post-sources', 'post-related-lessons']) {
    expect(section(html, id)).toBe('');
  }
  expect(await renderArticle({ shortAnswer: ' ', sources: [], relatedLessons: [] })).toBe(html);
  expect(await renderArticle({ sources: invalidSources, relatedLessons: invalidLessons })).toBe(html);
});
