import { existsSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import sitemap from '@/app/sitemap';
import { generateMetadata, generateStaticParams } from '@/app/(app)/blog/[slug]/page';
import { BLOG_POSTS, blogPostUrl, getBlogPost } from '@/lib/blog';
import { renderBlogPost } from './fixtures/blog-page';

vi.mock('@/lib/db/courses', () => ({ getPublishedCoursesWithLessons: async () => [] }));
vi.mock('@/lib/db/reels', () => ({ listPublishedReels: async () => [] }));
vi.mock('@/lib/analytics/track-client', () => ({ track: vi.fn() }));

const SLUG = 'izmenilsya-golos-ozvuchki-chatgpt';
// Только эти страницы разрешены как источники утверждений о ChatGPT
const OFFICIAL_URLS = [
  'https://help.openai.com/en/articles/20001638-retiring-advanced-and-standard-voice-in-chatgpt',
  'https://help.openai.com/ru-ru/articles/20001638-retiring-advanced-and-standard-voice-in-chatgpt',
  'https://help.openai.com/en/articles/20001274-chatgpt-voice',
];

const post = getBlogPost(SLUG)!;
const links = [...post.body.matchAll(/\]\(([^)]+)\)/g)].map(([, url]) => url);

describe('статья о смене голоса озвучки в ChatGPT (#2853)', () => {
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
    expect(await renderBlogPost(SLUG)).toContain(`href="${OFFICIAL_URLS[0]}"`);
  });

  it('ссылается на все официальные источники и ни на какие другие', () => {
    expect([...new Set(links)].sort()).toEqual([...OFFICIAL_URLS].sort());
  });

  it('в первом абзаце отвечает, что изменилось, где вернуть голос и что будет после даты', () => {
    const [first] = post.body.split('\n\n');
    expect(first).toContain('15 декабря 2026 года');
    expect(first).toContain('До 5 января 2027 года старый голос можно вернуть в настройках на сайте ChatGPT');
    expect(first).toContain('виден не у всех');
    expect(first).toContain('после этого остаются только новые');
  });

  it('разделяет случаи до и после 5 января датами, без слов «сейчас» и «скоро»', () => {
    expect(post.body).toContain('## До 5 января 2027 года');
    expect(post.body).toContain('## После 5 января 2027 года');
    expect(JSON.stringify(post)).not.toMatch(/сейчас|скоро/i);
  });
});
