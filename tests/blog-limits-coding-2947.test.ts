import { describe, expect, it, vi } from 'vitest';
import { generateMetadata, generateStaticParams } from '@/app/(app)/blog/[slug]/page';
import { BLOG_POSTS, blogPostUrl, getBlogPost } from '@/lib/blog';

vi.mock('@/lib/analytics/track-client', () => ({ track: vi.fn() }));

const SLUG = 'kuda-uhodyat-limity-ii';
const post = getBlogPost(SLUG)!;
const [first, ...rest] = post.body.split('\n\n');
const body = rest.join('\n\n');

// Запрос из Google: «устали от лимитов ии во время кодинга».
describe('статья о лимитах ИИ отвечает на запрос из поиска (#2947)', () => {
  it('остаётся одна в списке и открывается по прежнему адресу', async () => {
    expect(BLOG_POSTS.filter(({ slug }) => slug === SLUG)).toHaveLength(1);
    expect(generateStaticParams()).toContainEqual({ slug: SLUG });
    const metadata = await generateMetadata({ params: Promise.resolve({ slug: SLUG }) });
    expect(metadata.alternates?.canonical).toBe(blogPostUrl(SLUG));
    expect(metadata.title).toBe(post.seoTitle);
    expect(metadata.description).toBe(post.seoDescription);
  });

  it('в заголовках и описании называет лимиты ИИ и код', () => {
    for (const text of [post.title, post.seoTitle, post.seoDescription]) {
      expect(text).toMatch(/лимит\S* ИИ/i);
      expect(text).toMatch(/\sкод(ом)?[\s:?]/);
    }
  });

  it('в первом абзаце говорит, на что уходит лимит и что сделать сначала', () => {
    expect(first).toContain('лимит ИИ кончается во время работы с кодом');
    expect(first).toContain('старую переписку и открытые файлы');
    expect(first).toContain('из-за размытой задачи');
    expect(first).toContain('Первым делом откройте новый чат');
  });

  it('советы первого абзаца раскрыты дальше в статье', () => {
    expect(body).toContain('Новая задача — новый чат');
    expect(body).toContain('Выжимку копируете в новый чат');
    expect(body).toContain('Назовите файл, страницу, блок');
  });
});
