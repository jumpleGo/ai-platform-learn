import { existsSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import sitemap from '@/app/sitemap';
import { generateMetadata, generateStaticParams } from '@/app/(app)/blog/[slug]/page';
import { BLOG_POSTS, blogPostUrl, getBlogPost } from '@/lib/blog';
import { renderBlogPost } from './fixtures/blog-page';

vi.mock('@/lib/db/courses', () => ({ getPublishedCoursesWithLessons: async () => [] }));
vi.mock('@/lib/db/reels', () => ({ listPublishedReels: async () => [] }));
vi.mock('@/lib/analytics/track-client', () => ({ track: vi.fn() }));

const SLUG = 'chatgpt-maksimalnaya-dlina-razgovora';
const FORGETS_POST = '/blog/pochemu-chatgpt-zabyvaet-razgovor';
const SOURCES = [
  'https://help.openai.com/en/articles/7996703-troubleshooting-chatgpt-error-messages',
  'https://help.openai.com/en/articles/20001639-why-does-chatgpt-say-context-window-full-or-chat-memory-full',
  'https://help.openai.com/en/articles/9275245-chatgpt-free-tier-faq',
];

const post = getBlogPost(SLUG)!;
const [text, sources] = post.body.split('## Официальные источники');
const linksIn = (markdown: string) => [...markdown.matchAll(/\]\(([^)]+)\)/g)].map(([, url]) => url);

describe('статья о предельной длине разговора в ChatGPT (#2934)', () => {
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
    expect(await renderBlogPost(SLUG)).toContain(`href="${SOURCES[0]}"`);
  });

  it('в первом абзаце говорит, что делать, и называет всё, что нужно перенести', () => {
    const [first] = post.body.split('\n\n');
    expect(first).toContain('продолжайте в новом чате');
    expect(first).toContain('цель, принятые решения, последний вариант работы и следующий шаг');
  });

  it('даёт готовый текст с теми же четырьмя частями', () => {
    const template = text.match(/```text\n([\s\S]*?)```/)![1];
    for (const part of ['Цель:', 'Уже решили:', 'Последний вариант:', 'Следующий шаг:']) {
      expect(template).toContain(part);
    }
  });

  it('один раз ссылается на статью о забывчивости, источники в конце без повторов', () => {
    expect(linksIn(text)).toEqual([FORGETS_POST]);
    expect(linksIn(sources)).toEqual(SOURCES);
  });

  it('прямо говорит, что шаги мы сами не проверяли', () => {
    expect(text).toContain('Мы сами до этого предела чат не доводили и шаги не проверяли');
  });
});
