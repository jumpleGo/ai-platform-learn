import { existsSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import sitemap from '@/app/sitemap';
import { generateMetadata, generateStaticParams } from '@/app/(app)/blog/[slug]/page';
import { BLOG_POSTS, blogPostUrl, getBlogPost } from '@/lib/blog';
import { renderBlogPost } from './fixtures/blog-page';

vi.mock('@/lib/db/courses', () => ({ getPublishedCoursesWithLessons: async () => [] }));
vi.mock('@/lib/db/reels', () => ({ listPublishedReels: async () => [] }));
vi.mock('@/lib/analytics/track-client', () => ({ track: vi.fn() }));

const SLUG = 'dostignut-besplatnyy-limit-opencode';
const DOWNLOAD_URL = 'https://opencode.ai/desktop';
const SOURCES = [
  'https://github.com/anomalyco/opencode/issues/59387',
  'https://github.com/anomalyco/opencode/issues/77737',
  'https://github.com/anomalyco/opencode/issues/73569',
  'https://opencode.ai/go',
  'https://opencode.ai/docs/console/go/',
  'https://opencode.ai/docs/providers/',
  'https://opencode.ai/docs/',
  'https://opencode.ai/product',
  'https://github.com/anomalyco/opencode/blob/v2.7.0/packages/desktop/crates/opencode-i18n/locales/official/ru.json',
];

const post = getBlogPost(SLUG)!;
const [text, sources] = post.body.split('## Официальные источники');
const linksIn = (markdown: string) => [...markdown.matchAll(/\]\(([^)]+)\)/g)].map(([, url]) => url);

describe('статья о бесплатном лимите OpenCode (#2886)', () => {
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
    expect(await renderBlogPost(SLUG)).toContain(`href="${SOURCES[0]}"`);
  });

  it('в первом абзаце отвечает, что случилось и что делать', () => {
    const [first] = post.body.split('\n\n');
    expect(first).toContain('Free limit reached');
    expect(first).toContain('дневной лимит');
    expect(first).toContain('Сбросить его самому нельзя');
    expect(first).toContain('OpenCode версии 2');
    expect(first).toContain('$10 в месяц');
  });

  it('в тексте есть только ссылка на загрузку, источники в конце без повторов', () => {
    expect(linksIn(text)).toEqual([DOWNLOAD_URL]);
    expect(linksIn(sources)).toEqual(SOURCES);
  });

  it('не выдумывает размер лимита и говорит о непроверенном', () => {
    expect(text).toContain('точного времени сброса в документации нет');
    expect(text).toContain('Сколько сообщений можно отправить за день, там тоже не сказано');
    expect(text).toContain('из России без VPN, мы не проверяли');
    expect(text).toContain('оплатить её из России, мы не проверяли');
  });
});
