import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import sitemap from '@/app/sitemap';
import { getPublishedCoursesWithLessons, resolveLesson, type CourseWithLessons } from '@/lib/db/courses';
import { SERVICES, sync } from '../scripts/indexnow.mjs';

vi.mock('@/lib/db/courses', () => ({ getPublishedCoursesWithLessons: vi.fn(), resolveLesson: vi.fn() }));
vi.mock('@/lib/db/reels', () => ({ listPublishedReels: async () => [] }));

type Service = keyof typeof SERVICES;
type Entry = { url: string; lastModified?: string | Date };

const NOW = Date.parse('2026-12-27T18:30:00Z');
const SITE = 'https://gelato.education';
const FREE = `${SITE}/courses/claude-code/lessons/2`;
const PAID = `${SITE}/courses/claude-code/lessons/5`;
const EMPTY = `${SITE}/courses/claude-code/lessons/6`;
const PRACTICE = `${SITE}/free/gstack-praktikum`;

const course = {
  id: 'id-claude-code', slug: 'claude-code', title: 'Claude Code', description: '', published: true, access: 'paid', isTest: false,
  lessons: [
    { number: 2, access: 'free', materials: 'Текст урока' },
    { number: 5, access: 'paid', materials: 'Закрытый текст' },
    { number: 6, access: 'free', materials: '' },
  ].map((lesson) => ({ ...lesson, id: `lesson-${lesson.number}`, courseId: 'id-claude-code', title: '', description: '', published: true })),
} as unknown as CourseWithLessons;

const isArticle = (url: string) => url.startsWith(`${SITE}/blog/`);
const toXml = (entries: Entry[]) => `<urlset>\n${entries.map(({ url, lastModified }) =>
  `<url>\n<loc>${url}</loc>\n${lastModified ? `<lastmod>${new Date(lastModified).toISOString()}</lastmod>\n` : ''}</url>`).join('\n')}\n</urlset>`;

let dir: string;
let stateFile: string;
let log: string[];
let entries: Entry[];
let lessons: string[];
let others: string[]; // остальные страницы вне блога, с #2817 уходят отдельным запросом
let sentArticles: Record<string, string>;

beforeEach(async () => {
  dir = mkdtempSync(path.join(tmpdir(), 'indexnow-lessons-'));
  stateFile = path.join(dir, 'indexnow.json');
  log = [];
  vi.stubGlobal('fetch', () => { throw new Error('реальный fetch запрещён'); });
  vi.mocked(getPublishedCoursesWithLessons).mockResolvedValue([course]);
  vi.mocked(resolveLesson).mockResolvedValue(null);
  // карту строит настоящий код сайта: он и решает, какие уроки открыты
  entries = await sitemap();
  lessons = entries.map(({ url }) => url).filter((url) => /\/lessons\/|\/free\//.test(url));
  others = entries.map(({ url }) => url).filter((url) => !isArticle(url) && !lessons.includes(url));
  // файл состояния в том виде, в каком его оставила сверка #2485: только статьи
  sentArticles = Object.fromEntries(entries.filter(({ url }) => isArticle(url))
    .map(({ url, lastModified }) => [url, new Date(lastModified!).toISOString()]));
  writeFileSync(stateFile, JSON.stringify({ yandex: sentArticles, bing: sentArticles }));
});
afterEach(() => {
  vi.unstubAllGlobals();
  rmSync(dir, { recursive: true, force: true });
});

async function run(opts: { reply?: (service: Service, urls: string[]) => Response; dryRun?: boolean } = {}) {
  const sent: [Service, string[]][] = [];
  const fetchFn = async (input: unknown, init?: RequestInit) => {
    if (input === `${SITE}/sitemap.xml`) return new Response(toXml(entries));
    if (entries.some(({ url }) => url === input)) return new Response(`<main><h1>${String(input)}</h1></main>`);
    const service = (Object.keys(SERVICES) as Service[]).find((s) => SERVICES[s] === input)!;
    const { urlList } = JSON.parse(String(init?.body));
    sent.push([service, urlList]);
    return opts.reply?.(service, urlList) ?? new Response(null, { status: 200 });
  };
  const ok = await sync({
    stateFile, now: NOW, dryRun: opts.dryRun, log: (m: string) => { log.push(m); }, fetchFn: fetchFn as typeof fetch,
  });
  return { ok, sent };
}

describe('бесплатные уроки в IndexNow (#2566)', () => {
  it('урок и практикум уходят в оба сервиса, статьи из старого файла состояния — нет', async () => {
    expect(lessons).toEqual(expect.arrayContaining([FREE, PRACTICE]));
    expect(await run()).toEqual({ ok: true, sent: [['yandex', lessons], ['bing', lessons], ['yandex', others], ['bing', others]] });
    const state = JSON.parse(readFileSync(stateFile, 'utf8'));
    expect(state.yandex).toMatchObject(sentArticles);
    expect(state.bing).toMatchObject(sentArticles);
  });

  it('закрытый урок и урок без текста не отправляются', async () => {
    const urls = (await run()).sent.flatMap(([, list]) => list);
    expect(urls).toContain(FREE);
    for (const url of [PAID, EMPTY]) expect(urls).not.toContain(url);
  });

  it('повторный запуск ничего не шлёт, даже если у урока появилась дата', async () => {
    await run();
    expect(await run()).toEqual({ ok: true, sent: [] });
    entries = entries.map((entry) => (isArticle(entry.url) ? entry : { ...entry, lastModified: new Date(NOW) }));
    expect(await run()).toEqual({ ok: true, sent: [] });
  });

  it('первый запуск без файла состояния отправляет и уроки', async () => {
    rmSync(stateFile);
    const { sent } = await run();
    for (const service of ['yandex', 'bing']) expect(sent).toContainEqual([service, lessons]);
    expect((await run()).sent).toEqual([]);
  });

  it('отказ одного сервиса: второй получает уроки, повтор идёт только упавшему', async () => {
    const first = await run({ reply: (service, urls) => new Response(null, { status: service === 'yandex' && urls.includes(FREE) ? 500 : 200 }) });
    expect(first).toEqual({ ok: false, sent: [['yandex', lessons], ['bing', lessons], ['yandex', others], ['bing', others]] });
    expect(log.join('\n')).toContain('yandex: ошибка, уроки (HTTP 500)');
    expect(await run()).toEqual({ ok: true, sent: [['yandex', lessons]] });
    expect((await run()).sent).toEqual([]);
  });

  it('отказ по урокам не задевает новую статью: повторяются только уроки', async () => {
    const [article] = Object.keys(sentArticles);
    const { [article]: _, ...known } = sentArticles;
    writeFileSync(stateFile, JSON.stringify({ yandex: known, bing: known }));
    const { ok, sent } = await run({
      reply: (_service, urls) => new Response(null, { status: urls.includes(FREE) ? 422 : 200 }),
    });
    expect(ok).toBe(false);
    expect(sent.slice(0, 2)).toEqual([['yandex', [article]], ['bing', [article]]]);
    expect(await run()).toEqual({ ok: true, sent: [['yandex', lessons], ['bing', lessons]] });
  });

  it('пробный режим показывает уроки, но не шлёт и не меняет состояние', async () => {
    const before = readFileSync(stateFile, 'utf8');
    expect(await run({ dryRun: true })).toEqual({ ok: true, sent: [] });
    expect(log.join('\n')).toContain(FREE);
    expect(readFileSync(stateFile, 'utf8')).toBe(before);
  });
});
