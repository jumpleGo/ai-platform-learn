import { existsSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import sitemap from '@/app/sitemap';
import { generateMetadata, generateStaticParams } from '@/app/(app)/blog/[slug]/page';
import { BLOG_POSTS, blogPostUrl, getBlogPost } from '@/lib/blog';
import { renderBlogPost } from './fixtures/blog-page';

vi.mock('@/lib/db/courses', () => ({ getPublishedCoursesWithLessons: async () => [] }));
vi.mock('@/lib/db/reels', () => ({ listPublishedReels: async () => [] }));
vi.mock('@/lib/analytics/track-client', () => ({ track: vi.fn() }));

const SLUG = 'kuda-delas-biblioteka-v-chatgpt';
const OFFICIAL_URLS = [
  'https://help.openai.com/en/articles/20001052-using-library-to-manage-files-in-chatgpt',
  'https://help.openai.com/en/articles/20001549-getting-started-with-space-in-chatgpt',
  'https://help.openai.com/en/articles/11084440-images-in-chatgpt',
  'https://help.openai.com/en/articles/10056348-finding-your-chats-projects-and-files-in-chatgpt',
  'https://help.openai.com/en/articles/6825453-chatgpt-release-notes',
];
// Обсуждения разрешены только в разделе о неустановленной причине
const FORUM_URLS = [
  'https://community.openai.com/t/critical-previously-saved-project-sources-and-generated-documents-inaccessible-following-chat-work-and-space-migration/1446682',
  'https://community.openai.com/t/chatgpt-library-space-how-i-found-missing-files-and-restored-markdown-editing-without-starting-my-project-over/1430358',
  'https://community.openai.com/t/product-regression-missing-open-conversation-option-following-library-to-space-transition/1446626',
];

const post = getBlogPost(SLUG)!;
const linksIn = (text: string) => [...new Set([...text.matchAll(/\]\(([^)]+)\)/g)].map(([, url]) => url))].sort();
const section = (heading: string) => post.body.split(`\n## ${heading}`)[1].split('\n## ')[0];

describe('статья о Библиотеке и Space в ChatGPT (#2873)', () => {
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

  it('ссылается только на справку OpenAI и три прочитанных обсуждения', () => {
    expect(linksIn(post.body)).toEqual([...OFFICIAL_URLS, ...FORUM_URLS].sort());
  });

  it('в первом абзаце отвечает, где файлы и картинки и кого касается замена', () => {
    const [first] = post.body.split('\n\n');
    expect(first).toContain('вместо Библиотеки (Library) появился раздел Space');
    expect(first).toContain('Plus, Pro, Business и Enterprise');
    expect(first).toContain('На бесплатном тарифе Free и на тарифе Go Библиотека осталась');
    expect(first).toContain('«Картинки» (Images)');
  });

  it('даёт шаги и для Space, и для Библиотеки', () => {
    expect(section('Если у вас Space')).toMatch(/\n1\. [^]*\n2\. [^]*\n3\. /);
    expect(section('Если у вас Free или Go')).toMatch(/\n1\. [^]*\n2\. [^]*\n3\. /);
  });

  it('отделяет свои советы от справки и не выдаёт догадку за причину', () => {
    expect(section('Если файла нет и там')).toContain('Этого в справке нет, это наши советы');
    const cause = section('Файлы пропали из-за замены');
    expect(cause).toContain('Это не установлено');
    expect(linksIn(cause)).toEqual([...FORUM_URLS].sort());
    expect(linksIn(post.body.replace(cause, '')).filter((url) => url.includes('community.'))).toEqual([]);
  });
});
