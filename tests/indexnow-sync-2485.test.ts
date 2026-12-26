import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SERVICES, sync } from '../scripts/indexnow.mjs';

// Запуск таймера: 18:30 UTC, даты статей в карте — полночь
const NOW = Date.parse('2026-12-26T18:30:00Z');
const day = (ago: number) => `${new Date(NOW - ago * 86_400_000).toISOString().slice(0, 10)}T00:00:00.000Z`;
const url = (slug: string) => `https://gelato.education/blog/${slug}`;

const entry = (loc: string, lastmod?: string) =>
  `<url>\n<loc>${loc}</loc>\n${lastmod ? `<lastmod>${lastmod}</lastmod>\n` : ''}<priority>0.7</priority>\n</url>`;
const sitemap = (articles: Record<string, string>) =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset>\n${[
    entry('https://gelato.education/blog'),
    entry('https://gelato.education/courses/claude'),
    ...Object.entries(articles).map(([slug, date]) => entry(url(slug), date)),
  ].join('\n')}\n</urlset>`;

type Reply = () => Response | Promise<Response>;
type Service = keyof typeof SERVICES;

let dir: string;
let stateFile: string;
let log: string[];

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'indexnow-'));
  stateFile = path.join(dir, 'indexnow.json');
  log = [];
  // настоящих запросов быть не должно
  vi.stubGlobal('fetch', () => { throw new Error('реальный fetch запрещён'); });
});
afterEach(() => {
  vi.unstubAllGlobals();
  rmSync(dir, { recursive: true, force: true });
});

const saveState = (yandex: Record<string, string>, bing = yandex) => {
  const full = (m: Record<string, string>) => Object.fromEntries(Object.entries(m).map(([s, d]) => [url(s), d]));
  writeFileSync(stateFile, JSON.stringify({ yandex: full(yandex), bing: full(bing) }));
};

async function run(map: string | Reply, opts: { replies?: Partial<Record<Service, Reply>>; dryRun?: boolean } = {}) {
  const sent: Partial<Record<Service, string[]>> = {};
  const fetchFn = async (input: unknown, init?: RequestInit) => {
    expect(init?.signal).toBeInstanceOf(AbortSignal);
    if (input === 'https://gelato.education/sitemap.xml') return typeof map === 'string' ? new Response(map) : map();
    const service = (Object.keys(SERVICES) as Service[]).find((s) => SERVICES[s] === input);
    if (!service) throw new Error(`неожиданный адрес ${String(input)}`);
    expect(sent[service]).toBeUndefined();
    const body = JSON.parse(String(init?.body));
    expect(body.host).toBe('gelato.education');
    expect(body.keyLocation).toBe(`https://gelato.education/${body.key}.txt`);
    sent[service] = body.urlList;
    const reply = opts.replies?.[service];
    if (reply) {
      // ответ либо приходит, либо запрос обрывает таймаут
      return Promise.race([
        reply(),
        new Promise<never>((_, reject) => init!.signal!.addEventListener('abort', () => reject(init!.signal!.reason))),
      ]);
    }
    return new Response(null, { status: 200 });
  };
  const ok = await sync({
    stateFile, now: NOW, timeoutMs: 50, dryRun: opts.dryRun, log: (m: string) => { log.push(m); },
    fetchFn: fetchFn as typeof fetch,
  });
  return { ok, sent };
}

describe('сверка IndexNow (#2485)', () => {
  it('новый адрес уходит в оба сервиса', async () => {
    saveState({ old: day(40) });
    const { ok, sent } = await run(sitemap({ old: day(40), fresh: day(0) }));
    expect(ok).toBe(true);
    expect(sent).toEqual({ yandex: [url('fresh')], bing: [url('fresh')] });
  });

  it('статья с изменённой датой уходит снова', async () => {
    saveState({ old: day(40), edited: day(30) });
    const { sent } = await run(sitemap({ old: day(40), edited: day(1) }));
    expect(sent).toEqual({ yandex: [url('edited')], bing: [url('edited')] });
  });

  it('без изменений запросов к сервисам нет и файл не переписан', async () => {
    saveState({ old: day(40) });
    const before = readFileSync(stateFile, 'utf8');
    const { ok, sent } = await run(sitemap({ old: day(40) }));
    expect(ok).toBe(true);
    expect(sent).toEqual({});
    expect(readFileSync(stateFile, 'utf8')).toBe(before);
  });

  it('новая и изменённая уходят, неизменённая нет, второй запуск подряд не шлёт ничего', async () => {
    saveState({ same: day(40), edited: day(30) });
    const map = sitemap({ same: day(40), edited: day(0), fresh: day(0) });
    const expected = [url('edited'), url('fresh')];
    expect((await run(map)).sent).toEqual({ yandex: expected, bing: expected });
    expect(await run(map)).toEqual({ ok: true, sent: {} });
    expect(readdirSync(dir)).toEqual(['indexnow.json']);
  });

  it('первый запуск: статья 14 дней отправляется, 15 дней только записывается', async () => {
    const map = sitemap({ d14: day(14), d15: day(15) });
    expect((await run(map)).sent).toEqual({ yandex: [url('d14')], bing: [url('d14')] });
    const known = { [url('d14')]: day(14), [url('d15')]: day(15) };
    expect(JSON.parse(readFileSync(stateFile, 'utf8'))).toEqual({ yandex: known, bing: known });
    expect((await run(map)).sent).toEqual({});
  });

  it('первый запуск при сбое обоих сервисов оставляет недавнюю статью в очереди', async () => {
    const map = sitemap({ d14: day(14), d15: day(15) });
    const down: Reply = () => new Response(null, { status: 503 });
    expect((await run(map, { replies: { yandex: down, bing: down } })).ok).toBe(false);
    expect((await run(map)).sent).toEqual({ yandex: [url('d14')], bing: [url('d14')] });
  });

  const failures: [string, Service, Service, Reply][] = [
    ['HTTP 500 Яндекса', 'yandex', 'bing', () => new Response(null, { status: 500 })],
    ['HTTP 429 Bing', 'bing', 'yandex', () => new Response(null, { status: 429 })],
    ['обрыв связи с Яндексом', 'yandex', 'bing', () => Promise.reject(new TypeError('fetch failed'))],
    ['таймаут Яндекса', 'yandex', 'bing', () => new Promise<Response>(() => {})],
  ];
  it.each(failures)('%s: второй получает адрес, повтор идёт только упавшему', async (_, broken, healthy, reply) => {
    saveState({ old: day(40) });
    const map = sitemap({ old: day(40), fresh: day(0) });
    const first = await run(map, { replies: { [broken]: reply } });
    expect(first.ok).toBe(false);
    expect(first.sent[healthy]).toEqual([url('fresh')]);
    expect(log.join('\n')).toContain(`${broken}: ошибка`);
    expect(await run(map)).toEqual({ ok: true, sent: { [broken]: [url('fresh')] } });
    expect((await run(map)).sent).toEqual({});
  });

  const badMaps: [string, string | Reply][] = [
    ['отвечает 500', () => new Response(sitemap({ fresh: day(0) }), { status: 500 })],
    ['не отвечает', () => Promise.reject(new TypeError('fetch failed'))],
    ['пуста', ''],
    ['без статей', sitemap({})],
  ];
  it.each(badMaps)('карта сайта %s: отправок нет, состояние прежнее', async (_, map) => {
    expect(await run(map)).toEqual({ ok: false, sent: {} });
    expect(existsSync(stateFile)).toBe(false);
    saveState({ old: day(40) });
    const before = readFileSync(stateFile, 'utf8');
    expect(await run(map)).toEqual({ ok: false, sent: {} });
    expect(readFileSync(stateFile, 'utf8')).toBe(before);
  });

  it.each(['', '{"yandex": {', '[]', '{"yandex": {}}'])('повреждённый файл состояния %j: отправок нет, файл цел', async (raw) => {
    writeFileSync(stateFile, raw);
    expect(await run(sitemap({ fresh: day(0) }))).toEqual({ ok: false, sent: {} });
    expect(readFileSync(stateFile, 'utf8')).toBe(raw);
    expect(log.join('\n')).toContain('повреждён');
  });

  it('пробный режим показывает адреса, но не шлёт и не пишет состояние', async () => {
    expect(await run(sitemap({ fresh: day(0) }), { dryRun: true })).toEqual({ ok: true, sent: {} });
    expect(log.join('\n')).toContain(url('fresh'));
    expect(existsSync(stateFile)).toBe(false);
  });
});
