import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import sitemap from '@/app/sitemap';

// Карта сайта настоящая, подменена только база: один курс с открытым и платным уроком
vi.mock('@/lib/db/reels', () => ({ listPublishedReels: async () => [{ id: 'eo0EzK9gMElHYrrxDCSd' }] }));
vi.mock('@/lib/db/courses', () => ({
  getPublishedCoursesWithLessons: async () => [{
    id: 'c1', slug: 'vibecoding', title: 'Курс', isTest: false,
    lessons: [
      { id: 'l1', number: 1, access: 'paid', materials: 'текст' },
      { id: 'l3', number: 3, access: 'free', materials: 'текст' },
    ],
  }],
  resolveLesson: async () => null,
}));

const YANDEX = 'Mozilla/5.0 (compatible; YandexBot/3.0; +http://yandex.com/bots)';
const BING = 'Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)';
const BROWSER = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0 Safari/537.36';
const SITEMAP_URL = 'http://127.0.0.1:3000/sitemap.xml';

describe('crawler_visit на открытых страницах карты сайта (#2845)', () => {
  let proxy: typeof import('@/proxy').proxy;
  let sitemapReply: () => Promise<Response>;
  let captureReply: () => Promise<Response>;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    vi.stubEnv('NEXT_PUBLIC_POSTHOG_KEY', 'test-key');
    vi.stubEnv('PORT', '3000');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const xml = (await sitemap()).map(({ url }) => `<url><loc>${url}</loc></url>`).join('\n');
    sitemapReply = async () => new Response(`<urlset>${xml}</urlset>`);
    captureReply = async () => new Response('{}');
    fetchMock = vi.fn((url: string) => (url === SITEMAP_URL ? sitemapReply() : captureReply()));
    vi.stubGlobal('fetch', fetchMock);
    // Список страниц живёт в памяти модуля: каждому тесту нужен чистый
    vi.resetModules();
    ({ proxy } = await import('@/proxy'));
  });
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

  const visit = (ua: string, path: string) => {
    const waits: Promise<unknown>[] = [];
    const event = { waitUntil: (p: Promise<unknown>) => { waits.push(p); } } as never;
    const res = proxy(new NextRequest(`https://gelato.education${path}`, { headers: { 'user-agent': ua } }), event);
    return { res, done: Promise.all(waits) };
  };
  const captured = () => fetchMock.mock.calls
    .filter(([url]) => String(url).endsWith('/capture/')).map(([, init]) => JSON.parse(init.body));
  const sitemapLoads = () => fetchMock.mock.calls.filter(([url]) => url === SITEMAP_URL).length;

  const OPEN = [
    '/', '/blog', '/courses', '/courses/vibecoding', '/courses/vibecoding/lessons/3', '/free',
    '/free/proverka-otvetov-ii', '/reels', '/reels/eo0EzK9gMElHYrrxDCSd', '/faq', '/reviews', '/student', '/teams',
  ];
  it.each(OPEN.flatMap((path) => [[path, 'yandexbot', YANDEX], [path, 'bingbot', BING]]))(
    '%s: %s даёт одно событие', async (path, bot, ua) => {
      const { res, done } = visit(ua, path);
      expect(res.status).toBe(200);
      await done;
      expect(captured()).toHaveLength(1);
      expect(captured()[0]).toMatchObject({
        event: 'crawler_visit',
        distinct_id: `crawler:${bot}`,
        properties: { path, bot_name: bot, ua_family: 'search_crawler', site: 'gelato.education' },
      });
    },
  );

  it.each(OPEN)('%s: обычный браузер не даёт ни события, ни запроса карты', async (path) => {
    await visit(BROWSER, path).done;
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    '/courses/vibecoding/lessons/1', '/courses/net-takogo', '/admin', '/admin/users', '/login', '/register',
    '/legal/offer', '/payment/result', '/guide', '/gelateria', '/r/partner',
    '/api/payments/webhook', '/robots.txt', '/sitemap.xml', '/llms-full.txt', '/reels/eo0EzK9gMElHYrrxDCSd/video',
  ])('%s: закрытая страница, служебный адрес, файл или API не дают события', async (path) => {
    await visit(YANDEX, path).done;
    expect(captured()).toHaveLength(0);
  });

  it.each(['/blog/test', '/blog/dots-chatgpt-chto-eto.md', '/llms.txt'])(
    '%s: пишется сразу и без карты сайта', async (path) => {
      const { done } = visit(YANDEX, path);
      expect(captured()).toHaveLength(1);
      await done;
      expect(sitemapLoads()).toBe(0);
      expect(captured()[0].properties).toEqual({
        path, site: 'gelato.education', bot_name: 'yandexbot', ua_family: 'search_crawler', $process_person_profile: false,
      });
    },
  );

  it('стандартных свойств домена и адреса в событии нет', async () => {
    await visit(YANDEX, '/').done;
    expect(Object.keys(captured()[0].properties).filter((name) => name.startsWith('$')))
      .toEqual(['$process_person_profile']);
  });

  it('карта загружается один раз на одновременные заходы и обновляется через пять минут', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    await Promise.all([visit(YANDEX, '/').done, visit(BING, '/courses').done]);
    await visit(BING, '/').done;
    expect(sitemapLoads()).toBe(1);
    vi.setSystemTime(Date.now() + 5 * 60 * 1000 + 1);
    // Сбой обновления не теряет заход: действует прежний список
    sitemapReply = async () => new Response('', { status: 500 });
    await visit(YANDEX, '/').done;
    expect(sitemapLoads()).toBe(2);
    expect(captured()).toHaveLength(4);
  });

  it('ответ не ждёт ни карту сайта, ни отправку', () => {
    sitemapReply = () => new Promise(() => {});
    captureReply = () => new Promise(() => {});
    expect(visit(YANDEX, '/').res.status).toBe(200);
    expect(visit(YANDEX, '/llms.txt').res.status).toBe(200);
  });

  it('ошибка карты или отправки не ломает ответ', async () => {
    sitemapReply = async () => { throw new Error('network'); };
    const noSitemap = visit(YANDEX, '/');
    await expect(noSitemap.done).resolves.toBeDefined();
    expect(noSitemap.res.status).toBe(200);
    expect(captured()).toHaveLength(0);

    sitemapReply = async () => new Response('<loc>https://gelato.education/</loc>');
    captureReply = async () => { throw new Error('network'); };
    const noCapture = visit(YANDEX, '/');
    await expect(noCapture.done).resolves.toBeDefined();
    expect(noCapture.res.status).toBe(200);
    expect(captured()).toHaveLength(1);
  });
});
