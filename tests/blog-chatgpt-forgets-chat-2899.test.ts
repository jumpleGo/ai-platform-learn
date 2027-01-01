import { existsSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import sitemap from '@/app/sitemap';
import { generateMetadata, generateStaticParams } from '@/app/(app)/blog/[slug]/page';
import { BLOG_POSTS, blogPostUrl, getBlogPost } from '@/lib/blog';
import { renderBlogPost } from './fixtures/blog-page';

vi.mock('@/lib/db/courses', () => ({ getPublishedCoursesWithLessons: async () => [] }));
vi.mock('@/lib/db/reels', () => ({ listPublishedReels: async () => [] }));
vi.mock('@/lib/analytics/track-client', () => ({ track: vi.fn() }));

const SLUG = 'pochemu-chatgpt-zabyvaet-razgovor';
const TABS_POST = '/blog/kuda-delis-chat-i-work-v-chatgpt';
const SOURCES = [
  'https://community.openai.com/t/dramatic-decline-in-work-quality-and-memory/1449608/2',
  'https://community.openai.com/t/i-had-jarvis-now-i-have-jarvis-with-the-memory-of-a-goldfish/1446589/10',
  'https://help.openai.com/en/articles/20001639-why-does-chatgpt-say-context-window-full-or-chat-memory-full',
  'https://community.openai.com/t/bug-regression-conversational-context-retention-and-agentic-execution-following-the-chat-and-work-merger/1450079',
];

const post = getBlogPost(SLUG)!;
const [text, sources] = post.body.split('## Официальные источники');
const linksIn = (markdown: string) => [...markdown.matchAll(/\]\(([^)]+)\)/g)].map(([, url]) => url);

describe('статья о том, почему ChatGPT забывает разговор (#2899)', () => {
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

  it('в первом абзаце отвечает на вопрос и даёт первый шаг', () => {
    const [first] = post.body.split('\n\n');
    expect(first).toContain('причину не назвала');
    expect(first).toContain('Напишите последний вопрос ещё раз');
  });

  it('в тексте нет внешних ссылок, источники в конце без повторов', () => {
    expect(linksIn(text)).toEqual([TABS_POST]);
    expect(text).not.toMatch(/https?:\/\//);
    expect(linksIn(sources)).toEqual(SOURCES);
  });

  it('не выдаёт догадки за факт, а ответ на форуме за справку', () => {
    expect(text).toContain('Это их предположение, OpenAI его не подтвердила');
    expect(text).toContain('поддержка OpenAI в ответе на форуме');
    expect(text).toContain('Использовать их при забывчивости предлагаем мы');
  });
});
