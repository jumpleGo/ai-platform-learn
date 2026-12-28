import { existsSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import sitemap from '@/app/sitemap';
import { generateMetadata, generateStaticParams } from '@/app/(app)/blog/[slug]/page';
import { BLOG_POSTS, blogPostUrl, getBlogPost } from '@/lib/blog';
import { renderBlogPost } from './fixtures/blog-page';

vi.mock('@/lib/db/courses', () => ({ getPublishedCoursesWithLessons: async () => [] }));
vi.mock('@/lib/db/reels', () => ({ listPublishedReels: async () => [] }));
vi.mock('@/lib/analytics/track-client', () => ({ track: vi.fn() }));

const SLUG = 'kuda-delis-chat-i-work-v-chatgpt';
const FREE_PATH = '/blog/kak-polzovatsya-chatgpt-besplatno';
// Только эти страницы разрешены как источники утверждений о ChatGPT
const OFFICIAL_URLS = [
  'https://help.openai.com/en/articles/6825453-chatgpt-release-notes',
  'https://help.openai.com/en/articles/20001733-bringing-chat-and-work-together-in-chatgpt',
  'https://help.openai.com/en/articles/20001625-understanding-chatgpt-and-codex-shared-usage-limits',
  'https://help.openai.com/en/articles/20001275-agentic-tools-in-chatgpt',
  'https://help.openai.com/en/articles/6950777-what-is-chatgpt-plus',
  'https://help.openai.com/en/articles/11369540-using-codex-with-your-chatgpt-plan',
  'https://help.openai.com/en/articles/9275245-chatgpt-free-tier-faq',
];

const post = getBlogPost(SLUG)!;
const links = [...post.body.matchAll(/\]\(([^)]+)\)/g)].map(([, url]) => url);

describe('статья о вкладках Chat и Work и общем лимите (#2645)', () => {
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
    expect(await renderBlogPost(SLUG)).toContain(`href="${FREE_PATH}"`);
  });

  it('ссылка на статью о бесплатном тарифе ведёт на существующий адрес', () => {
    expect(links.filter((url) => url.startsWith('/'))).toEqual([FREE_PATH]);
    expect(getBlogPost(FREE_PATH.replace('/blog/', ''))).not.toBeNull();
  });

  it('ссылается на все официальные источники и ни на какие другие', () => {
    const external = links.filter((url) => !url.startsWith('/'));
    expect([...new Set(external)].sort()).toEqual([...OFFICIAL_URLS].sort());
  });

  it('в первом абзаце называет изменение, дату и общий лимит', () => {
    const [first] = post.body.split('\n\n');
    expect(first).toContain('14 декабря 2026 года');
    expect(first).toContain('Chat и Work');
    expect(first).toContain('общий лимит');
  });

  it('прямо говорит, на что официального ответа нет', () => {
    expect(post.body).toContain('## Что изменилось на бесплатном тарифе\n\nOpenAI этого не уточняет.');
    expect(post.body).toContain('Когда закончат включать всем, OpenAI не уточняет.');
  });
});
