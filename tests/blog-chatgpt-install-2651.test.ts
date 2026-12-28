import { existsSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import sitemap from '@/app/sitemap';
import { generateMetadata, generateStaticParams } from '@/app/(app)/blog/[slug]/page';
import { BLOG_POSTS, blogPostUrl, getBlogPost } from '@/lib/blog';
import { renderBlogPost } from './fixtures/blog-page';

vi.mock('@/lib/db/courses', () => ({ getPublishedCoursesWithLessons: async () => [] }));
vi.mock('@/lib/db/reels', () => ({ listPublishedReels: async () => [] }));
vi.mock('@/lib/analytics/track-client', () => ({ track: vi.fn() }));

const SLUG = 'kak-ustanovit-chatgpt-na-iphone-i-kompyuter';
const ANDROID_PATH = '/blog/kak-ustanovit-chatgpt-na-android';
// Домены страниц, с которых выписаны цитаты для статьи
const SOURCE_DOMAINS = [
  'apps.apple.com',
  'apps.microsoft.com',
  'chatgpt.com',
  'help.openai.com',
  'learn.microsoft.com',
  'support.apple.com',
  'support.microsoft.com',
];

const post = getBlogPost(SLUG)!;
const links = [...post.body.matchAll(/\]\(([^)]+)\)/g)].map(([, url]) => url);
const external = links.filter((url) => !url.startsWith('/'));

describe('статья об установке ChatGPT на iPhone и компьютер (#2651)', () => {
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
    expect(await renderBlogPost(SLUG)).toContain(`href="${ANDROID_PATH}"`);
  });

  it('один раз ссылается на существующую статью про Android', () => {
    expect(links.filter((url) => url.startsWith('/'))).toEqual([ANDROID_PATH]);
    expect(getBlogPost(ANDROID_PATH.replace('/blog/', ''))).not.toBeNull();
  });

  it('внешние ссылки ведут только на домены источников', () => {
    expect(external.every((url) => url.startsWith('https://'))).toBe(true);
    expect([...new Set(external.map((url) => new URL(url).hostname))].sort()).toEqual(SOURCE_DOMAINS);
  });

  it('первый абзац отвечает, где скачать на каждом устройстве', () => {
    const [first] = post.body.split('\n\n');
    expect(first).toContain('https://apps.apple.com/app/chatgpt/id6448311069');
    expect(first).toContain('https://apps.microsoft.com/detail/9plm9xgg6vks');
    expect(first).toContain('https://chatgpt.com/download/');
    expect(first).toContain('OpenAI OpCo, LLC');
  });

  it('содержит все разделы и дату проверки', () => {
    for (const heading of [
      'Как установить ChatGPT на iPhone',
      'Как установить ChatGPT на Windows',
      'Как установить ChatGPT на Mac',
      'Как узнать настоящее приложение ChatGPT',
      'Что делать, если приложения ChatGPT нет в магазине',
    ]) expect(post.body).toContain(`\n## ${heading}\n`);
    expect(post.body.trimEnd().endsWith('Проверено 28 декабря 2026 года.')).toBe(true);
  });
});
