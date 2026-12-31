import type { NextFetchEvent, NextRequest } from 'next/server';
import { detectBot, type BotMatch } from '@/lib/analytics/bot-detection';
import { SITE_URL } from '@/lib/site';

// Стандартные свойства домена и адреса ($host, $current_url) не добавлять: по домену
// показатели отбирают посетителей, и роботы попали бы в их число
const SITE = new URL(SITE_URL).host;

// Список открытых страниц — сама карта сайта: какие уроки открыты, знает только база,
// а карта уже собирает их вместе с остальными адресами
const OPEN_PAGES_TTL = 5 * 60 * 1000;
let openPages: { paths: Set<string>; loadedAt: number } | null = null;
let loading: Promise<void> | null = null;

async function loadOpenPages(): Promise<void> {
  try {
    // Свой же сервер напрямую: внешний адрес пошёл бы через nginx
    const res = await fetch(`http://127.0.0.1:${process.env.PORT || 3000}/sitemap.xml`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) throw new Error(`sitemap.xml: ${res.status}`);
    const urls = [...(await res.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    if (!urls.length) throw new Error('sitemap.xml: нет адресов');
    openPages = { paths: new Set(urls.map((url) => new URL(url).pathname)), loadedAt: Date.now() };
  } catch (error) {
    // Прежний список остаётся в силе
    console.error('Failed to load open pages for crawler_visit:', error);
  }
}

async function isOpenPage(pathname: string): Promise<boolean> {
  if (!openPages || Date.now() - openPages.loadedAt > OPEN_PAGES_TTL) {
    loading ??= loadOpenPages().finally(() => { loading = null; });
    await loading;
  }
  return openPages?.paths.has(pathname) ?? false;
}

async function sendVisit(key: string, path: string, bot: BotMatch): Promise<void> {
  const host = (process.env.NEXT_PUBLIC_POSTHOG_HOST || 'https://us.i.posthog.com').replace(/\/+$/, '');
  await fetch(`${host}/capture/`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      api_key: key,
      event: 'crawler_visit',
      distinct_id: `crawler:${bot.botName}`,
      properties: {
        path,
        site: SITE,
        bot_name: bot.botName,
        ua_family: bot.uaFamily,
        $process_person_profile: false,
      },
    }),
  });
}

// Учёт обращений краулеров и ИИ-ботов к /llms.txt, /blog/* и страницам карты сайта отдельно
// от показов тестов и воронки. Ответ страницы не меняется. Вызывается из src/proxy.ts
// (Next 16 не допускает одновременно middleware.ts и proxy.ts).
export function trackCrawlerVisit(request: NextRequest, event?: NextFetchEvent): void {
  // Без объекта события отправку нельзя привязать к жизни запроса: не шлём ничего.
  if (!event) return;
  const { pathname } = request.nextUrl;
  if (pathname.startsWith('/api/')) return;
  const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
  const bot = detectBot(request.headers.get('user-agent'));
  if (!key || !bot) return;
  const always = pathname === '/llms.txt' || pathname.startsWith('/blog/');
  try {
    // Карту ждёт только фоновая отправка, не ответ страницы
    const visit = always
      ? sendVisit(key, pathname, bot)
      : isOpenPage(pathname).then((open) => (open ? sendVisit(key, pathname, bot) : undefined));
    event.waitUntil(visit.catch(() => undefined));
  } catch {
    // Ошибка отправки не должна влиять на ответ.
  }
}
