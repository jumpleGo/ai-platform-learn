import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import sitemap from '@/app/sitemap';
import { getPublishedCoursesWithLessons, type CourseWithLessons } from '@/lib/db/courses';
import { SERVICES, sync } from '../scripts/indexnow.mjs';

vi.mock('@/lib/db/courses', () => ({ getPublishedCoursesWithLessons: vi.fn(), resolveLesson: vi.fn() }));
vi.mock('@/lib/db/reels', () => ({ listPublishedReels: async () => [{ id: 'eo0EzK9gMElHYrrxDCSd' }] }));

type Service = keyof typeof SERVICES;

const SITE = 'https://gelato.education';
const TEAMS = `${SITE}/teams`;
const LESSON = `${SITE}/courses/vibecoding/lessons/3`;
// страницы, изменённые 31.12.2026: коммиты daadd29, 69bf1fb, fed3bc6, 806f786, ebdcd11
const CHANGED_3112 = [
  `${SITE}/`, `${SITE}/courses`, TEAMS,
  `${SITE}/courses/vibecoding`, `${SITE}/courses/claude-code-agents`, `${SITE}/courses/ai-cartoons`,
];

const courses = ['vibecoding', 'claude-code-agents', 'ai-cartoons'].map((slug) => ({
  id: `id-${slug}`, slug, title: slug, description: '', published: true, access: 'paid', isTest: false,
  lessons: [{ id: 'lesson-3', number: 3, access: 'free', materials: 'Текст', courseId: `id-${slug}`, title: '', description: '', published: true }],
})) as unknown as CourseWithLessons[];

type Page = { title?: string; text?: string; views?: number; likes?: number; year?: number; build?: string; streamed?: boolean };
const html = ({ title = 'Заголовок', text = 'Текст', views = 5, likes = 0, year = 2026, build = 'aaa', streamed = false }: Page) => {
  const blocks = `<h1>${text}</h1><p>Абзац<!-- --> один</p>
<span><svg class="lucide lucide-eye size-3"><path d="M1"></path></svg>${views}<!-- --> просмотров</span>
<button><span><svg class="lucide lucide-heart h-6"><path d="M2"></path></svg></span><span class="text">${likes}</span></button>`;
  return `<html><head><title>${title}</title><script src="/_next/${build}.js"></script></head><body><header>Шапка</header>
<main>${streamed ? '<template id="B:0"></template>' : blocks}</main><footer>© <!-- -->${year}</footer>
${streamed ? `<div hidden id="S:0">${blocks}</div><script>$RC("B:0","S:0")</script>` : ''}<script>${build}</script></body></html>`;
};

let dir: string;
let stateFile: string;
let log: string[];
let articles: Record<string, string>;
let rest: string[]; // все адреса карты вне блога
let pages: Record<string, Page | (() => Response | Promise<Response>)>;

beforeEach(async () => {
  dir = mkdtempSync(path.join(tmpdir(), 'indexnow-pages-'));
  stateFile = path.join(dir, 'indexnow.json');
  log = [];
  vi.stubGlobal('fetch', () => { throw new Error('реальный fetch запрещён'); });
  vi.mocked(getPublishedCoursesWithLessons).mockResolvedValue(courses);
  const entries = await sitemap();
  const isArticle = (url: string) => url.startsWith(`${SITE}/blog/`);
  articles = Object.fromEntries(entries.filter(({ url }) => isArticle(url))
    .map(({ url, lastModified }) => [url, new Date(lastModified!).toISOString()]));
  rest = entries.map(({ url }) => url).filter((url) => !isArticle(url));
  pages = Object.fromEntries(rest.map((url) => [url, {}]));
  // состояние прода до выкатки: статьи с датами, уроки с пустой строкой, остальных страниц нет
  const old = { ...articles, ...Object.fromEntries(rest.filter((url) => /\/lessons\/|\/free\//.test(url)).map((url) => [url, ''])) };
  writeFileSync(stateFile, JSON.stringify({ yandex: old, bing: old }));
});
afterEach(() => {
  vi.unstubAllGlobals();
  rmSync(dir, { recursive: true, force: true });
});

const readState = () => JSON.parse(readFileSync(stateFile, 'utf8'));

async function run(reply?: (service: Service, urls: string[]) => Response) {
  const sent: Record<Service, string[]> = { yandex: [], bing: [] };
  const map = [...Object.entries(articles), ...rest.map((url) => [url, ''])]
    .map(([url, date]) => `<url>\n<loc>${url}</loc>\n${date ? `<lastmod>${date}</lastmod>\n` : ''}</url>`).join('\n');
  const fetchFn = async (input: unknown, init?: RequestInit) => {
    const url = String(input);
    if (url === `${SITE}/sitemap.xml`) return new Response(map);
    if (url in pages) {
      const page = pages[url];
      if (typeof page !== 'function') return new Response(html(page));
      return Promise.race([page(), new Promise<never>((_, reject) => {
        init!.signal!.addEventListener('abort', () => reject(init!.signal!.reason));
      })]);
    }
    const service = (Object.keys(SERVICES) as Service[]).find((s) => SERVICES[s] === url);
    if (!service) throw new Error(`неожиданный адрес ${url}`);
    const { urlList } = JSON.parse(String(init?.body));
    sent[service].push(...urlList);
    return reply?.(service, urlList) ?? new Response(null, { status: 200 });
  };
  const ok = await sync({ stateFile, timeoutMs: 50, log: (m: string) => { log.push(m); }, fetchFn: fetchFn as typeof fetch });
  return { ok, yandex: sent.yandex.sort(), bing: sent.bing.sort() };
}

const NOTHING = { ok: true, yandex: [], bing: [] };
const both = (...urls: string[]) => ({ ok: true, yandex: [...urls].sort(), bing: [...urls].sort() });

describe('страницы вне блога в IndexNow (#2817)', () => {
  it('первый запуск после выкатки: уходят все страницы карты вне блога, среди них шесть изменённых 31.12', async () => {
    const first = await run();
    expect(first).toEqual(both(...rest));
    expect(first.yandex).toEqual(expect.arrayContaining(CHANGED_3112));
    expect(await run()).toEqual(NOTHING);
  });

  it.each([
    ['текст /teams', TEAMS, { text: 'Новый текст' }],
    ['title главной', `${SITE}/`, { title: 'Новый заголовок' }],
    ['текст урока', LESSON, { text: 'Новый текст' }],
  ])('изменился %s: уходит только эта страница и один раз', async (_, url, page) => {
    await run();
    pages[url] = page;
    expect(await run()).toEqual(both(url));
    expect(await run()).toEqual(NOTHING);
  });

  it('новая страница карты уходит сама', async () => {
    await run();
    rest.push(`${SITE}/novaya`);
    pages[`${SITE}/novaya`] = {};
    expect(await run()).toEqual(both(`${SITE}/novaya`));
  });

  it.each<[string, Page]>([
    ['счётчик просмотров', { views: 1200 }],
    ['счётчик лайков', { likes: 7 }],
    ['год в подвале', { year: 2027 }],
    ['имена файлов сборки', { build: 'bbb' }],
    ['потоковая отдача', { streamed: true }],
  ])('%s: страница не считается изменённой', async (_, page) => {
    await run();
    for (const url of rest) pages[url] = page;
    expect(await run()).toEqual(NOTHING);
  });

  it('правка текста, который React дослал потоком после подвала, замечена', async () => {
    pages[`${SITE}/`] = { streamed: true };
    await run();
    pages[`${SITE}/`] = { streamed: true, text: 'Новый текст' };
    expect(await run()).toEqual(both(`${SITE}/`));
  });

  it('ошибка сервиса: страница не считается отправленной и уходит ему в следующий запуск', async () => {
    await run();
    const before = readState();
    pages[TEAMS] = { text: 'Новый текст' };
    const failed = await run((service) => new Response(null, { status: service === 'yandex' ? 500 : 200 }));
    expect(failed).toEqual({ ...both(TEAMS), ok: false });
    expect(readState().yandex[TEAMS]).toBe(before.yandex[TEAMS]);
    expect(readState().bing[TEAMS]).not.toBe(before.bing[TEAMS]);
    expect(await run()).toEqual({ ok: true, yandex: [TEAMS], bing: [] });
    expect(await run()).toEqual(NOTHING);
  });

  it.each<[string, () => Response | Promise<Response>]>([
    ['отвечает 500', () => new Response(html({ text: 'Ошибка' }), { status: 500 })],
    ['не отвечает', () => new Promise<Response>(() => {})],
  ])('страница %s: остальные уходят, она ждёт следующего запуска', async (_, reply) => {
    pages[TEAMS] = reply;
    expect(await run()).toEqual(both(...rest.filter((url) => url !== TEAMS)));
    expect(log.join('\n')).toContain(`сверка не выполнена, не прочитано страниц: 1, повтор при следующем запуске: ${TEAMS}`);
    expect(readState().yandex).not.toHaveProperty([TEAMS]);
    pages[TEAMS] = {};
    expect(await run()).toEqual(both(TEAMS));
  });

  it('статья уходит, даже если ни одна страница не прочиталась', async () => {
    const [article] = Object.keys(articles);
    articles[article] = '2026-12-31T00:00:00.000Z';
    for (const url of rest) pages[url] = () => new Response(null, { status: 503 });
    expect(await run()).toEqual(both(article));
  });
});
