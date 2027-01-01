import { existsSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import sitemap from '@/app/sitemap';
import { generateMetadata, generateStaticParams } from '@/app/(app)/blog/[slug]/page';
import { BLOG_POSTS, blogPostUrl, getBlogPost } from '@/lib/blog';
import { renderBlogPost } from './fixtures/blog-page';

vi.mock('@/lib/db/courses', () => ({ getPublishedCoursesWithLessons: async () => [] }));
vi.mock('@/lib/db/reels', () => ({ listPublishedReels: async () => [] }));
vi.mock('@/lib/analytics/track-client', () => ({ track: vi.fn() }));

const SLUG = 'kak-ozvuchit-tekst-svoim-golosom-besplatno';
const DOWNLOAD_URL = 'https://voicebox.sh/download';

const post = getBlogPost(SLUG)!;
const linksIn = (text: string) => [...text.matchAll(/\]\(([^)]+)\)/g)].map(([, url]) => url);

describe('статья об озвучке текста своим голосом (#2907)', () => {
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
    expect(await renderBlogPost(SLUG)).toContain(`href="${DOWNLOAD_URL}"`);
  });

  it('отвечает в первом абзаце и честно говорит о проверке, согласии и языке меню', () => {
    const [first] = post.body.split('\n\n');
    expect(first).toContain('Озвучить русский текст своим голосом можно в бесплатной программе Voicebox');
    expect(post.body).toContain('Мы сами программу не запускали');
    expect(post.body).toContain('голос человека, который дал на это согласие');
    expect(post.body).toContain('Русского языка в меню нет');
  });

  it('до списка источников даёт только ссылку на загрузку', () => {
    const [main, sources] = post.body.split('\n## Источники\n');
    expect(linksIn(main)).toEqual([DOWNLOAD_URL]);
    expect(linksIn(sources).length).toBeGreaterThan(0);
  });
});
