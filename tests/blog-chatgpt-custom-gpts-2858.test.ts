import { existsSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import sitemap from '@/app/sitemap';
import { generateMetadata, generateStaticParams } from '@/app/(app)/blog/[slug]/page';
import { BLOG_POSTS, blogPostUrl, getBlogPost } from '@/lib/blog';
import { renderBlogPost } from './fixtures/blog-page';

vi.mock('@/lib/db/courses', () => ({ getPublishedCoursesWithLessons: async () => [] }));
vi.mock('@/lib/db/reels', () => ({ listPublishedReels: async () => [] }));
vi.mock('@/lib/analytics/track-client', () => ({ track: vi.fn() }));

const SLUG = 'kuda-propali-svoi-gpt-v-chatgpt';
// Только эти страницы разрешены как источники. Справки о проектах здесь нет намеренно:
// она описывает свои GPT как работающие
const OFFICIAL_URLS = [
  'https://help.openai.com/en/articles/20001519-custom-gpt-retirement-and-migration-faq',
  'https://help.openai.com/ru-ru/articles/20001519-custom-gpt-retirement-and-migration-faq',
  'https://help.openai.com/en/articles/8554407-gpts-in-chatgpt',
  'https://help.openai.com/en/articles/7260999-exporting-your-chatgpt-history-and-data',
  'https://help.openai.com/ru-ru/articles/7260999-exporting-your-chatgpt-history-and-data',
  'https://help.openai.com/en/articles/20001256-plugins-in-chatgpt',
  'https://privacy.openai.com/',
];

const post = getBlogPost(SLUG)!;
const links = [...post.body.matchAll(/\]\(([^)]+)\)/g)].map(([, url]) => url);

describe('статья о пропавших своих GPT в ChatGPT (#2858)', () => {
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

  it('в первом абзаце отвечает, что случилось, что осталось и что делать', () => {
    const [first] = post.body.split('\n\n');
    expect(first).toContain('11 декабря 2026 года');
    expect(first).toContain('у большинства аккаунтов и рабочих областей');
    expect(first).toContain('чаты с ними по-прежнему можно читать');
    expect(first).toContain('вернуть отключённый GPT нельзя');
    expect(first).toContain('проект или новый плагин');
    expect(first).toContain('спросите о замене его автора');
  });

  it('не обещает восстановление из выгрузки и не называет спорную дату отсрочки', () => {
    expect(post.body).toContain('OpenAI этого не гарантирует. Сам GPT выгрузка не восстановит');
    expect(post.body).toContain('Дату отключения смотрите в уведомлении');
    expect(JSON.stringify(post)).not.toMatch(/феврал/i);
  });

  it('не обещает перенос всем и говорит, что делать без него', () => {
    const section = post.body.split('## Если GPT ещё работает')[1].split('\n## ')[0];
    expect(section).toContain('доступен только тем, у кого есть отсрочка');
    expect(section).toContain('Если пункта «Перенести в плагин» нет');
    expect(section).toContain('сохраните у себя его инструкции и файлы');
  });

  it('оговаривает запрос отсрочки для Enterprise и непроверенный портал', () => {
    expect(post.body).toMatch(/Enterprise: они \[и сейчас могут запросить отсрочку\]/);
    expect(post.body).toContain('Откроется ли портал из России, мы не проверяли');
  });
});
