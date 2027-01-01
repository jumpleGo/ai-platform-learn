import { existsSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import sitemap from '@/app/sitemap';
import { generateMetadata, generateStaticParams } from '@/app/(app)/blog/[slug]/page';
import { BLOG_POSTS, blogPostUrl, getBlogPost } from '@/lib/blog';
import { renderBlogPost } from './fixtures/blog-page';

vi.mock('@/lib/db/courses', () => ({ getPublishedCoursesWithLessons: async () => [] }));
vi.mock('@/lib/db/reels', () => ({ listPublishedReels: async () => [] }));
vi.mock('@/lib/analytics/track-client', () => ({ track: vi.fn() }));

const SLUG = 'deepseek-server-zanyat';
const STATUS_PAGE = 'https://status.deepseek.com/';
const SOURCES = [
  STATUS_PAGE,
  'https://static.deepseek.com/faq/index.html?lang=en',
  'https://api-docs.deepseek.com/quick_start/error_codes/',
];

const post = getBlogPost(SLUG)!;
const [text, sources] = post.body.split('## Официальные источники');
const linksIn = (markdown: string) => [...markdown.matchAll(/\]\(([^)]+)\)/g)].map(([, url]) => url);
const section = (title: string) => text.split(`## ${title}\n`)[1].split('\n## ')[0];

describe('статья о сообщении DeepSeek «Сервер занят» (#2939)', () => {
  it('один раз есть в списке публикаций, статических путях и карте сайта', async () => {
    expect(BLOG_POSTS.filter(({ slug }) => slug === SLUG)).toHaveLength(1);
    expect(generateStaticParams()).toContainEqual({ slug: SLUG });
    expect((await sitemap()).filter(({ url }) => url === blogPostUrl(SLUG))).toHaveLength(1);
  });

  it('открывается со своим адресом, заголовком и существующей обложкой', async () => {
    const metadata = await generateMetadata({ params: Promise.resolve({ slug: SLUG }) });
    expect(metadata.title).toBe(post.seoTitle);
    expect(metadata.alternates?.canonical).toBe(blogPostUrl(SLUG));
    expect(existsSync(`public${post.cover}`)).toBe(true);
    expect(await renderBlogPost(SLUG)).toContain(`href="${STATUS_PAGE}"`);
  });

  it('в первом абзаце говорит, что значит сообщение и что сделать сначала', () => {
    const [first] = post.body.split('\n\n');
    expect(first).toContain('«Сервер занят» значит');
    expect(first).toContain('Сначала скопируйте свой вопрос');
    expect(linksIn(first)).toEqual([STATUS_PAGE]);
  });

  it('прямо говорит, что объяснения надписи нет и советы мы не проверяли', () => {
    expect(text).toContain('DeepSeek на просмотренных нами страницах не объясняет');
    expect(text).toContain('Сами мы это сообщение не получали и советы ниже не проверяли');
  });

  it('не обещает, что зелёная страница состояния означает исправный чат', () => {
    expect(section('Если на странице всё зелёное')).toContain('Это не доказывает, что чат работает именно у вас');
  });

  it('разделяет советы DeepSeek и пользователей по источникам', () => {
    expect(linksIn(section('Что советует DeepSeek'))).toEqual([SOURCES[2]]);
    const users = section('Что советуют пользователи');
    expect(users).toContain('DeepSeek этих советов не давал');
    for (const url of linksIn(users)) {
      expect(url).toMatch(/^https:\/\/github\.com\/deepseek-ai\/DeepSeek-R1\/issues\/\d+/);
    }
    expect(linksIn(sources)).toEqual(SOURCES);
  });
});
