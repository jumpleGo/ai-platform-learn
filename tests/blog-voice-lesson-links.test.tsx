import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { Markdown } from '@/components/markdown';
import { BLOG_POSTS } from '@/lib/blog';
import { getStandaloneFreeLesson, standaloneFreeLessonPath } from '@/lib/free-lessons';
import { nbspMarkdown } from '@/lib/typography';

it('links to the published voice lesson once in each selected article and nowhere else', () => {
  const lessonSlug = 'raspoznavanie-rechi-i-golosovoy-pomoshchnik';
  const lessonHref = standaloneFreeLessonPath(lessonSlug);
  expect(getStandaloneFreeLesson(lessonSlug)).not.toBeNull();

  const linkedArticles = BLOG_POSTS.flatMap(({ slug, body }) => {
    const html = renderToStaticMarkup(<Markdown source={nbspMarkdown(body)} variant="read" />);
    return Array.from(html.matchAll(/<a\b[^>]*\shref="([^"]*)"/g))
      .filter(([, href]) => href === lessonHref)
      .map(() => slug);
  });

  expect(linkedArticles.sort()).toEqual([
    'proiznoshenie-imeni-bez-obucheniya',
    'svoe-prilozhenie-dlya-angliyskogo-s-claude',
  ]);
});
