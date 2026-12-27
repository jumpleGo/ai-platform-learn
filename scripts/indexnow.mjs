// Сообщает Яндексу и Bing о новых или изменённых страницах через IndexNow.
// Вручную: node scripts/indexnow.mjs /blog/slug-1 /blog/slug-2
// Сверка карты сайта с файлом состояния: node scripts/indexnow.mjs --sync <файл состояния> [--dry-run]
// Ключ лежит в public/460dd8419dac7340d775ae7a71222585.txt — поисковик сверяет его с сайтом.
import { readFileSync, realpathSync, renameSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const KEY = '460dd8419dac7340d775ae7a71222585';
const HOST = 'gelato.education';
const SITEMAP = `https://${HOST}/sitemap.xml`;
export const SERVICES = { yandex: 'https://yandex.com/indexnow', bing: 'https://api.indexnow.org/indexnow' };

const TIMEOUT_MS = 20_000;
const DAY_MS = 86_400_000;
// на первом запуске отправляем только статьи не старше этого возраста
const FIRST_RUN_DAYS = 14;

async function submit(endpoint, urlList, { fetchFn = fetch, timeoutMs = TIMEOUT_MS } = {}) {
  const body = JSON.stringify({ host: HOST, key: KEY, keyLocation: `https://${HOST}/${KEY}.txt`, urlList });
  return fetchFn(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body,
    signal: AbortSignal.timeout(timeoutMs),
  });
}

// Статьи /blog/<слаг> из карты сайта: адрес → дата изменения
export function parseArticles(xml) {
  const articles = {};
  for (const [, entry] of xml.matchAll(/<url>([\s\S]*?)<\/url>/g)) {
    const url = entry.match(/<loc>\s*(.*?)\s*<\/loc>/)?.[1] ?? '';
    if (!url.startsWith(`https://${HOST}/blog/`) || !/\/blog\/[^/?#]+$/.test(url)) continue;
    articles[url] = entry.match(/<lastmod>\s*(.*?)\s*<\/lastmod>/)?.[1] ?? '';
  }
  return articles;
}

// Бесплатные уроки и практикумы из карты сайта: закрытых и пустых там уже нет.
// Надёжной даты изменения у уроков нет, поэтому вместо неё '' — каждый уходит один раз.
export function parseLessons(xml) {
  const urls = [...xml.matchAll(/<loc>\s*(.*?)\s*<\/loc>/g)].map(([, url]) => url);
  const lesson = new RegExp(`^https://${HOST}/(courses/[^/?#]+/lessons|free)/[^/?#]+$`);
  return Object.fromEntries(urls.filter((url) => lesson.test(url)).map((url) => [url, '']));
}

// Состояние: { yandex: { адрес: дата }, bing: { адрес: дата } } — что каждый сервис уже принял.
// У уроков вместо даты пустая строка.
// Файла нет — null (первый запуск), файл повреждён — исключение.
function readState(file) {
  let raw;
  try {
    raw = readFileSync(file, 'utf8');
  } catch (e) {
    if (e.code === 'ENOENT') return null;
    throw e;
  }
  const isMap = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  let state;
  try {
    state = JSON.parse(raw);
  } catch {
    state = null;
  }
  if (!isMap(state) || !Object.keys(SERVICES).every((s) => isMap(state[s]))) {
    throw new Error(`файл состояния повреждён: ${file}`);
  }
  return state;
}

function writeState(file, state) {
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(state, null, 2)}\n`);
  renameSync(tmp, file);
}

// Первый запуск: старые статьи считаем известными, недавние останутся в очереди
function firstState(articles, now) {
  const known = Object.fromEntries(
    Object.entries(articles).filter(([, date]) => !(Math.floor((now - Date.parse(date)) / DAY_MS) <= FIRST_RUN_DAYS)),
  );
  return Object.fromEntries(Object.keys(SERVICES).map((s) => [s, { ...known }]));
}

// Возвращает true, если всё отправлено или отправлять нечего
export async function sync({
  stateFile, dryRun = false, fetchFn = fetch, now = Date.now(), timeoutMs = TIMEOUT_MS, log = console.log,
}) {
  let state;
  let articles;
  let lessons;
  try {
    state = readState(stateFile);
    const res = await fetchFn(SITEMAP, { signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) throw new Error(`карта сайта недоступна: HTTP ${res.status}`);
    const xml = await res.text();
    articles = parseArticles(xml);
    lessons = parseLessons(xml);
    if (Object.keys(articles).length === 0) throw new Error('в карте сайта нет статей');
  } catch (e) {
    log(`IndexNow: сверка не выполнена, ничего не отправлено: ${e.message}`);
    return false;
  }

  const isFirst = state === null;
  state ??= firstState(articles, now);
  // Уроки идут отдельными запросами после статей: отказ по урокам статьи не задевает
  const queue = [articles, lessons]
    .flatMap((pages) => Object.keys(SERVICES).map((service) => ({
      service,
      pages,
      urls: Object.keys(pages).filter((url) => state[service][url] !== pages[url]),
      note: pages === lessons ? ', уроки' : '',
    })))
    .filter(({ urls }) => urls.length > 0);
  if (queue.length === 0) log('IndexNow: новых и изменённых статей и новых уроков нет');

  if (dryRun) {
    for (const { service, urls, note } of queue) log(`IndexNow (проба) ${service}${note} (${urls.length}): ${urls.join(' ')}`);
    return true;
  }
  // Пишем до отправки: если записать нельзя, те же адреса уходили бы каждый день
  if (isFirst || queue.length > 0) {
    try {
      writeState(stateFile, state);
    } catch (e) {
      log(`IndexNow: состояние не записать, ничего не отправлено: ${e.message}`);
      return false;
    }
  }

  let ok = true;
  for (const { service, pages, urls, note } of queue) {
    try {
      const res = await submit(SERVICES[service], urls, { fetchFn, timeoutMs });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      for (const url of urls) state[service][url] = pages[url];
      writeState(stateFile, state);
      log(`IndexNow ${service} ${res.status}${note} (${urls.length}): ${urls.join(' ')}`);
    } catch (e) {
      ok = false;
      log(`IndexNow ${service}: ошибка${note} (${e.message}), повтор при следующем запуске: ${urls.join(' ')}`);
    }
  }
  return ok;
}

async function main(args) {
  const dryRun = args.includes('--dry-run');
  const rest = args.filter((a) => a !== '--dry-run');
  if (rest[0] === '--sync' && rest.length === 2) {
    if (!(await sync({ stateFile: rest[1], dryRun }))) process.exitCode = 1;
    return;
  }
  if (rest.length === 0 || args.some((a) => a.startsWith('--'))) {
    console.error('Укажи пути: node scripts/indexnow.mjs /blog/slug\nили сверку: node scripts/indexnow.mjs --sync <файл состояния> [--dry-run]');
    process.exitCode = 1;
    return;
  }
  const urlList = rest.map((p) => `https://${HOST}${p.startsWith('/') ? p : `/${p}`}`);
  for (const endpoint of Object.values(SERVICES)) {
    const res = await submit(endpoint, urlList);
    console.log(endpoint, res.status);
  }
}

// при импорте из теста ничего не запускаем
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  await main(process.argv.slice(2));
}
