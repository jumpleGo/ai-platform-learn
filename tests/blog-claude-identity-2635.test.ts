import { existsSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import sitemap from '@/app/sitemap';
import { generateMetadata, generateStaticParams } from '@/app/(app)/blog/[slug]/page';
import { BLOG_POSTS, blogPostUrl, getBlogPost } from '@/lib/blog';
import { renderBlogPost } from './fixtures/blog-page';

vi.mock('@/lib/db/courses', () => ({ getPublishedCoursesWithLessons: async () => [] }));
vi.mock('@/lib/db/reels', () => ({ listPublishedReels: async () => [] }));
vi.mock('@/lib/analytics/track-client', () => ({ track: vi.fn() }));

const SLUG = 'proverka-lichnosti-claude';
const AGE_PATH = '/blog/kak-claude-proveryaet-vozrast';
// Только эти страницы разрешены как источники утверждений о правилах
const OFFICIAL_URLS = [
  'https://support.claude.com/en/articles/14328960-identity-verification-on-claude',
  'https://www.anthropic.com/legal/privacy',
  'https://support.claude.com/en/articles/8241253-safeguards-warnings-and-appeals',
  'https://support.claude.com/en/articles/9450526-export-your-claude-data',
  'https://www.anthropic.com/legal/supported-regions',
  'https://www.anthropic.com/legal/aup',
  'https://support.claude.com/en/articles/12109679-creating-a-new-account-after-deletion',
  'https://support.claude.com/en/articles/15171100-age-assurance-on-claude',
];

const post = getBlogPost(SLUG)!;
const links = [...post.body.matchAll(/\]\(([^)]+)\)/g)].map(([, url]) => url);

describe('статья о проверке личности в Claude (#2635)', () => {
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
    expect(await renderBlogPost(SLUG)).toContain(`href="${AGE_PATH}"`);
  });

  it('ссылка на статью о возрасте ведёт на существующий адрес', () => {
    expect(links.filter((url) => url.startsWith('/'))).toEqual([AGE_PATH]);
    expect(getBlogPost(AGE_PATH.replace('/blog/', ''))).not.toBeNull();
  });

  it('ссылается на все официальные источники и ни на какие другие', () => {
    const external = links.filter((url) => !url.startsWith('/') && url !== 'https://claude.ai');
    expect([...new Set(external)].sort()).toEqual([...OFFICIAL_URLS].sort());
  });

  it('состоит из двух разделов и источников', () => {
    expect(post.body.match(/^## .+$/gm)).toEqual([
      '## Как проходит проверка личности в Claude',
      '## Что делать, если аккаунт Claude заблокирован',
      '## Официальные источники',
    ]);
  });

  it('прямо говорит, на что официального ответа нет', () => {
    expect(post.body).toContain('**А российский паспорт?** Официального ответа мы не нашли.');
    expect(post.body).toContain('Точного срока для проверки личности мы на официальных страницах не нашли.');
  });
});
