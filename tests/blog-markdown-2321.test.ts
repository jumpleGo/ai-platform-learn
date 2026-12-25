import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { getRewrittenUrl, unstable_getResponseFromNextConfig } from 'next/experimental/testing/server';
import nextConfig from '../next.config';
import { generateMetadata } from '@/app/(app)/blog/[slug]/page';
import { GET, generateStaticParams } from '@/app/(app)/blog/[slug]/markdown/route';
import { BLOG_POSTS, blogPostUrl, getBlogPost } from '@/lib/blog';
import { BLOG_MARKDOWN_SLUGS } from '@/lib/blog-markdown';
import { proxy } from '@/proxy';

vi.mock('@/lib/analytics/track-client', () => ({ track: vi.fn() }));

// Слаг и последний раздел статьи: по нему видно, что текст не обрезан
const ARTICLES = [
  ['dots-chatgpt-chto-eto', '## Источники'],
  ['kak-ustanovit-chatgpt-na-android', '## Официальные источники'],
  ['kak-zagruzhat-dokumenty-v-chatgpt', '## Источники OpenAI'],
  ['kak-claude-proveryaet-vozrast', '## Официальные источники и дословные фрагменты'],
  ['avtonomnye-ii-agenty-eksperiment', '## Итоги двух недель'],
] as const;
const SITE = 'https://gelato.education';
const GPTBOT = 'Mozilla/5.0 AppleWebKit/537.36; compatible; GPTBot/1.1; +https://openai.com/gptbot';

const get = (slug: string) => GET(new Request(`${SITE}/blog/${slug}/markdown`), { params: Promise.resolve({ slug }) });
const metadata = (slug: string) => generateMetadata({ params: Promise.resolve({ slug }) });

function visit(path: string) {
  const waits: Promise<unknown>[] = [];
  const event = { waitUntil: (p: Promise<unknown>) => { waits.push(p); } } as never;
  const res = proxy(new NextRequest(`${SITE}${path}`, { headers: { 'user-agent': GPTBOT } }), event);
  return { res, waits };
}

describe('текстовые версии статей /blog/<слаг>.md (#2321)', () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_POSTHOG_KEY', 'test-key');
    fetchMock = vi.fn(async () => new Response('{}'));
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

  it('список состоит ровно из пяти выбранных статей', () => {
    expect([...BLOG_MARKDOWN_SLUGS].sort()).toEqual(ARTICLES.map(([slug]) => slug).sort());
    expect(generateStaticParams().map(({ slug }) => slug)).toEqual(BLOG_MARKDOWN_SLUGS);
  });

  it.each(ARTICLES)('%s: полный текст из BLOG_POSTS и ссылка на обычную страницу', async (slug, lastSection) => {
    const post = getBlogPost(slug)!;
    const res = await get(slug);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('text/markdown; charset=utf-8');
    expect(res.headers.get('link')).toBe(`<${SITE}/blog/${slug}>; rel="canonical"`);

    const text = await res.text();
    expect(text.startsWith(`# ${post.title}\n`)).toBe(true);
    expect(text).toContain(post.lead);
    expect(text).toContain(post.published);
    expect(text).toContain(`Обычная страница: ${SITE}/blog/${slug}\n`);
    expect(text.split('\n')).toContain(lastSection);
    // Всё тело целиком: отличаются только ссылки, которые стали полными
    expect(text.replaceAll(`](${SITE}/`, '](/')).toContain(post.body.trim());
    expect(text).not.toMatch(/\]\(\//);
    if (post.shortAnswer) expect(text).toContain(post.shortAnswer);
    expect(post.faq.length).toBeGreaterThan(0);
    for (const { question, answer } of post.faq) expect(text).toContain(`### ${question}\n\n${answer}\n`);
  });

  it.each(ARTICLES)('%s: адрес .md ведёт на текст и один раз попадает в crawler_visit', async (slug) => {
    const { res, waits } = visit(`/blog/${slug}.md`);
    await Promise.all(waits);
    expect(res.status).toBe(200);
    // Рерайт из proxy прошёл бы через proxy ещё раз и дал второе событие, поэтому он живёт в next.config.ts
    expect(res.headers.get('x-middleware-next')).toBe('1');
    expect(res.headers.get('x-middleware-rewrite')).toBeNull();
    const routed = await unstable_getResponseFromNextConfig({ url: `${SITE}/blog/${slug}.md`, nextConfig });
    expect(getRewrittenUrl(routed)).toBe(`${SITE}/blog/${slug}/markdown`);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.event).toBe('crawler_visit');
    expect(body.properties).toMatchObject({ path: `/blog/${slug}.md`, bot_name: 'gptbot' });
  });

  it('ссылка на текст в head есть только у пяти статей, canonical есть у всех', async () => {
    for (const { slug } of BLOG_POSTS) {
      const { alternates } = await metadata(slug);
      expect(alternates).toEqual(ARTICLES.some(([s]) => s === slug)
        ? { canonical: blogPostUrl(slug), types: { 'text/markdown': `${SITE}/blog/${slug}.md` } }
        : { canonical: blogPostUrl(slug) });
    }
  });

  it('любой другой слаг с .md отвечает 404', async () => {
    const others = BLOG_POSTS.map(({ slug }) => slug).filter((slug) => !BLOG_MARKDOWN_SLUGS.includes(slug));
    expect(others.length).toBeGreaterThan(0);
    for (const slug of [...others, 'net-takoy-stati', `${ARTICLES[0][0]}.md`]) {
      const { res } = visit(`/blog/${slug}.md`);
      expect(res.status, slug).toBe(404);
      // Рерайт на /blog в живом Next терял код 404 и отдавал 200
      expect(res.headers.get('x-middleware-rewrite'), slug).toBeNull();
      expect((await get(slug)).status, slug).toBe(404);
    }
  });
});
