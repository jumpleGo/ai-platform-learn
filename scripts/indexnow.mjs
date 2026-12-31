// Сообщает Яндексу и Bing о новых или изменённых страницах через IndexNow.
// Вручную: node scripts/indexnow.mjs /blog/slug-1 /blog/slug-2
// Сверка карты сайта с файлом состояния: node scripts/indexnow.mjs --sync <файл состояния> [--dry-run]
// Ключ лежит в public/460dd8419dac7340d775ae7a71222585.txt — поисковик сверяет его с сайтом.
import { createHash } from 'node:crypto';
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
// чтение страниц: сколько сразу и сколько времени на все вместе
const READ_PARALLEL = 4;
const READ_ALL_MS = 60_000;
// Один и тот же посетитель с контрольными вариантами (src/proxy.ts): иначе во время A/B-теста
// текст страницы менялся бы от запроса к запросу
const READ_COOKIE = 'vid=indexnow-sync; home=classic; vlp=winner; alb=control';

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

// Все остальные адреса карты: главная, каталог, программы, уроки, видео. Закрытых и пустых там уже нет.
export function parsePages(xml) {
  const urls = [...xml.matchAll(/<loc>\s*(.*?)\s*<\/loc>/g)].map(([, url]) => url);
  const articles = parseArticles(xml);
  return [...new Set(urls)].filter((url) => url.startsWith(`https://${HOST}/`) && !(url in articles));
}

const isLesson = (url) => /^\/(courses\/[^/]+\/lessons|free)\/[^/]+$/.test(new URL(url).pathname);

// Отпечаток страницы: заголовок, описание и видимый текст. Даты изменения у этих страниц в карте нет.
// Не учитываем то, что меняется без правки страницы: шапку и подвал (в нём текущий год), скрипты и имена
// файлов сборки, счётчики просмотров и лайков. Куски текста сортируем: при потоковой отдаче React
// присылает те же блоки в разном порядке.
// Поменять правила отпечатка — значит один раз отправить все страницы заново.
export function fingerprint(html) {
  const head = [html.match(/<title[^>]*>[\s\S]*?<\/title>/)?.[0], html.match(/<meta name="description"[^>]*>/)?.[0]];
  const start = Math.max(html.indexOf('<main'), 0);
  const end = html.indexOf('</main>', start);
  const main = end < 0 ? html.slice(start) : html.slice(start, end);
  // после подвала идут блоки, которые React дослал потоком: на главной в них весь текст
  const streamed = end < 0 ? '' : html.slice(end).replace(/<footer[\s\S]*?<\/footer>/, '');
  const text = `${main}\n${streamed}`
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style|template)\b[\s\S]*?<\/\1>/g, '')
    .replace(/<svg[^>]*\blucide-(?:eye|heart)\b[\s\S]*?<\/svg>(?:\s*<[^>]+>)*\s*\d[\d\s.,]*K?(?:\s*просмотр[а-я]*)?/g, '\n')
    .replace(/<[^>]+>/g, '\n');
  const parts = new Set(text.split('\n').map((part) => part.replace(/\s+/g, ' ').trim()).filter(Boolean));
  return createHash('sha256').update(JSON.stringify([head, [...parts].sort()])).digest('hex').slice(0, 16);
}

// Отпечатки страниц: адрес → отпечаток. Непрочитанные идут в failed и ждут следующего запуска.
async function readPages(urls, { fetchFn, timeoutMs }) {
  const pages = {};
  const failed = [];
  const deadline = AbortSignal.timeout(READ_ALL_MS);
  const queue = [...urls];
  const worker = async () => {
    for (let url = queue.shift(); url; url = queue.shift()) {
      try {
        const res = await fetchFn(url, {
          headers: { cookie: READ_COOKIE },
          redirect: 'error',
          signal: AbortSignal.any([deadline, AbortSignal.timeout(timeoutMs)]),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        pages[url] = fingerprint(await res.text());
      } catch (e) {
        failed.push(`${url} (${e.message})`);
      }
    }
  };
  await Promise.all(Array.from({ length: READ_PARALLEL }, worker));
  // порядок как в карте, а не как ответил сайт
  return { pages: Object.fromEntries(urls.filter((url) => url in pages).map((url) => [url, pages[url]])), failed };
}

// Состояние: { yandex: { адрес: дата }, bing: { адрес: дата } } — что каждый сервис уже принял.
// У страниц вне блога вместо даты отпечаток. Пустая строка у урока — отправлен до #2817, отпечатка ещё не было.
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

// Возвращает true, если всё отправлено или отправлять нечего.
// Непрочитанная страница на ответ не влияет: она остаётся в журнале и ждёт следующего запуска.
export async function sync({
  stateFile, dryRun = false, fetchFn = fetch, now = Date.now(), timeoutMs = TIMEOUT_MS, log = console.log,
}) {
  let state;
  let articles;
  let pageUrls;
  try {
    state = readState(stateFile);
    const res = await fetchFn(SITEMAP, { signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) throw new Error(`карта сайта недоступна: HTTP ${res.status}`);
    const xml = await res.text();
    articles = parseArticles(xml);
    pageUrls = parsePages(xml);
    if (Object.keys(articles).length === 0) throw new Error('в карте сайта нет статей');
  } catch (e) {
    log(`IndexNow: сверка не выполнена, ничего не отправлено: ${e.message}`);
    return false;
  }

  const isFirst = state === null;
  state ??= firstState(articles, now);
  const changed = (pages, note = '') => Object.keys(SERVICES)
    .map((service) => ({ service, pages, note, urls: Object.keys(pages).filter((url) => state[service][url] !== pages[url]) }))
    .filter(({ urls }) => urls.length > 0);

  let ok = true;
  const send = async (queue, mustWrite = false) => {
    if (dryRun) {
      for (const { service, urls, note } of queue) log(`IndexNow (проба) ${service}${note} (${urls.length}): ${urls.join(' ')}`);
      return true;
    }
    // Пишем до отправки: если записать нельзя, те же адреса уходили бы каждый день
    if (mustWrite || queue.length > 0) {
      try {
        writeState(stateFile, state);
      } catch (e) {
        log(`IndexNow: состояние не записать, ничего не отправлено: ${e.message}`);
        return false;
      }
    }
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
    return true;
  };

  // Статьи уходят до чтения остальных страниц: медленный сайт их не задержит
  const articleQueue = changed(articles);
  if (!(await send(articleQueue, isFirst))) return false;

  const { pages, failed } = await readPages(pageUrls, { fetchFn, timeoutMs });
  if (failed.length > 0) log(`IndexNow: сверка не выполнена, не прочитано страниц: ${failed.length}, повтор при следующем запуске: ${failed.join(' ')}`);
  const pick = (test) => Object.fromEntries(Object.entries(pages).filter(([url]) => test(url)));
  // Уроки и остальные страницы идут отдельными запросами: отказ по одним другие не задевает.
  // Вид строк журнала разбирает снимок прода в agent-hq, поэтому новой пометки у страниц нет.
  const pageQueue = [...changed(pick(isLesson), ', уроки'), ...changed(pick((url) => !isLesson(url)))];
  if (articleQueue.length + pageQueue.length === 0) log('IndexNow: новых и изменённых страниц нет');
  return (await send(pageQueue)) && ok;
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
