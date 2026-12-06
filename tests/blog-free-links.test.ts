import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { Markdown } from '@/components/markdown';
import { BLOG_POSTS } from '@/lib/blog';
import { getStandaloneFreeLesson } from '@/lib/free-lessons';
import { nbspMarkdown } from '@/lib/typography';

it('каждая ссылка /free/<slug> в статьях ведёт на опубликованный бесплатный урок', () => {
  const links = BLOG_POSTS.flatMap(({ slug, body }) => {
    const html = renderToStaticMarkup(createElement(Markdown, {
      source: nbspMarkdown(body),
      variant: 'read',
    }));
    return Array.from(html.matchAll(/<a\b[^>]*\shref="(\/free\/([^"]*))"/g), ([, href, lessonSlug]) => ({
      article: `/blog/${slug}`,
      href,
      lessonSlug,
    }));
  });

  expect(links.length).toBeGreaterThan(0);
  const brokenLinks = links
    .filter(({ lessonSlug }) => !getStandaloneFreeLesson(lessonSlug))
    .map(({ article, href }) => `${article} → ${href}`);
  expect(brokenLinks).toEqual([]);
});
