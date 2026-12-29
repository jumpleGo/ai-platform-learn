import { existsSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import sitemap from '@/app/sitemap';
import { generateMetadata, generateStaticParams } from '@/app/(app)/blog/[slug]/page';
import { BLOG_POSTS, blogPostUrl, getBlogPost } from '@/lib/blog';
import { renderBlogPost } from './fixtures/blog-page';

vi.mock('@/lib/db/courses', () => ({ getPublishedCoursesWithLessons: async () => [] }));
vi.mock('@/lib/db/reels', () => ({ listPublishedReels: async () => [] }));
vi.mock('@/lib/analytics/track-client', () => ({ track: vi.fn() }));

const SLUG = 'sbros-limitov-claude';
const LIMITS_PATH = '/blog/kuda-uhodyat-limity-ii';
// Только эти страницы разрешены как источники утверждений о Claude
const OFFICIAL_URLS = [
  'https://support.claude.com/en/articles/17007452-what-is-a-limit-reset',
  'https://support.claude.com/ru/articles/17007452',
  'https://support.claude.com/en/articles/11647753-how-do-usage-and-length-limits-work',
  'https://support.claude.com/en/articles/17506494-claude-fable-5-2-launch-offers',
  'https://support.claude.com/en/articles/19096155-holiday-2026-usage-promotion',
];

const post = getBlogPost(SLUG)!;
const links = [...post.body.matchAll(/\]\(([^)]+)\)/g)].map(([, url]) => url);

describe('статья о сбросе лимитов в Claude (#2726)', () => {
  it('один раз есть в списке публикаций и в карте сайта', async () => {
    expect(BLOG_POSTS.filter(({ slug }) => slug === SLUG)).toHaveLength(1);
    expect(generateStaticParams()).toContainEqual({ slug: SLUG });
    expect((await sitemap()).filter(({ url }) => url === blogPostUrl(SLUG))).toHaveLength(1);
  });

  it('открывается со своим адресом, заголовком и существующей обложкой', async () => {
    const metadata = await generateMetadata({ params: Promise.resolve({ slug: SLUG }) });
    expect(metadata.title).toBe(post.seoTitle);
    expect(metadata.alternates?.canonical).toBe(blogPostUrl(SLUG));
    expect(existsSync(`public${post.cover}`)).toBe(true);
    expect(await renderBlogPost(SLUG)).toContain(`href="${LIMITS_PATH}"`);
  });

  it('ссылка на статью о расходе лимитов ведёт на существующий адрес', () => {
    expect(links.filter((url) => url.startsWith('/'))).toEqual([LIMITS_PATH]);
    expect(getBlogPost(LIMITS_PATH.replace('/blog/', ''))).not.toBeNull();
  });

  it('ссылается на все официальные источники и ни на какие другие', () => {
    const external = links.filter((url) => !url.startsWith('/'));
    expect([...new Set(external)].sort()).toEqual([...OFFICIAL_URLS].sort());
  });

  it('упоминает праздничную акцию одной строкой с датой окончания', () => {
    const lines = post.body.split('\n').filter((line) => /праздничный сброс/i.test(line));
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('24 декабря 2026 года');
  });

  it('прямо говорит, на что официального ответа нет', () => {
    expect(post.body).toContain('**Можно ли попросить или купить сброс?** В справке о сбросе ответа на это нет.');
  });
});
