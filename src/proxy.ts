import { NextRequest, NextResponse, type NextFetchEvent } from 'next/server';
import { trackCrawlerVisit } from '@/lib/analytics/crawler-visit';
import {
  HOME_VARIANT_PARAM,
  SCENE_PATH,
  SCENE_SHARE,
  isHomeVariant,
  pickHomeVariant,
} from '@/lib/home-experiment';
import { parseTestRub } from '@/lib/payments/tariffs';
import { BLOG_POSTS } from '@/lib/blog';
import { hasBlogMarkdown } from '@/lib/blog-markdown';
import {
  LANDING_PAIRS_COOKIE,
  LANDING_PAIRS_TTL,
  isPairsVariant,
  rollPairsVariant,
  AGENTS_BLOCKS_COOKIE,
  AGENTS_BLOCKS_TTL,
  isAgentsLandingVariant,
  rollAgentsLandingVariant,
} from '@/lib/landing-blocks';

// Публичный сайт целиком открыт гостям: витрины, лендинги, бесплатные уроки и юр. документы
const PUBLIC = [
  '/login', '/register', '/r/', '/api/',
  '/courses', '/waitlist', '/free', '/guide', '/faq', '/legal', '/payment', '/blog', '/reviews', '/student',
  // кукольный театр: тематический лендинг инженерного вайбкодинга и его модели
  '/kuklovod', '/marionette/',
  // карта сайта, robots и llms.txt должны отдаваться роботам без сессии
  '/sitemap.xml', '/robots.txt', '/llms.txt',
  // файл подтверждения прав в Яндекс.Вебмастере: лежит в public/, робот ходит без сессии
  '/yandex_',
  // ключ IndexNow (scripts/indexnow.mjs): Яндекс и Bing сверяют его с сайтом без сессии
  '/460dd8419dac7340d775ae7a71222585.txt',
];

// Известные статьи блога: неизвестный slug получает настоящий 404 здесь, потому что
// (app)/loading.tsx начинает поток со статусом 200 и notFound() в странице уже не меняет код
const BLOG_SLUGS = new Set(BLOG_POSTS.map((p) => p.slug));

export function proxy(req: NextRequest, event?: NextFetchEvent) {
  const { pathname, searchParams } = req.nextUrl;
  trackCrawlerVisit(req, event);
  const blogSlug = /^\/blog\/([^/]+)\/?$/.exec(pathname)?.[1];
  // Текстовая версия статьи: на маршрут её переводит rewrites в next.config.ts. Рерайт отсюда
  // прошёл бы через proxy второй раз и удвоил crawler_visit. Остальным .md отвечаем 404 сразу,
  // без рерайта на список статей: в нём код ответа может потеряться
  if (blogSlug?.endsWith('.md')) {
    return hasBlogMarkdown(blogSlug.slice(0, -3))
      ? NextResponse.next()
      : new NextResponse('Not found', { status: 404 });
  }
  if (blogSlug && !BLOG_SLUGS.has(blogSlug)) {
    // человеку показываем список статей, роботу — код 404
    return NextResponse.rewrite(new URL('/blog', req.url), { status: 404 });
  }
  // Firestore add() creates 20-character alphanumeric IDs; publication is checked by the page.
  const isReelPage = /^\/reels\/[A-Za-z0-9]{20}\/?$/.test(pathname);
  const isReelMedia = /^\/reels\/[A-Za-z0-9]{20}\/(poster|video)\/?$/.test(pathname);
  // главная ('/') открыта гостям — точное совпадение, чтобы не распахнуть весь сайт через startsWith;
  // /teams тоже точно: /teams/abc и /teams-test остаются закрытыми
  const isPublic = pathname === '/' || pathname === '/reels' || pathname === '/reels/' || pathname === '/teams' || isReelPage || isReelMedia || pathname === '/llms-full.txt' || PUBLIC.some((p) => pathname.startsWith(p));
  // id посетителя для A/B-тестов баннеров и главной: живёт год, гостям тоже нужен.
  // Свежий id прокидываем в заголовок запроса — иначе первый рендер его не увидит
  // и все новые посетители получили бы один и тот же вариант.
  const known = req.cookies.get('vid')?.value;
  const valid = known && /^[\w-]{8,64}$/.test(known) ? known : null;
  const vid = valid ? null : crypto.randomUUID();
  const headers = new Headers(req.headers);
  if (vid) headers.set('cookie', [req.headers.get('cookie'), `vid=${vid}`].filter(Boolean).join('; '));

  // Вариант главной: ручной выбор (?home=scene) сильнее жребия и запоминается,
  // чтобы при переходах по сайту и возврате на главную вариант не «прыгал»
  const asked = searchParams.get(HOME_VARIANT_PARAM);
  const forced = isHomeVariant(asked) ? asked : null;
  const remembered = req.cookies.get(HOME_VARIANT_PARAM)?.value;
  // Выключенную сцену (SCENE_SHARE = 0) не возвращают ни параметр, ни старая cookie
  const sceneOff = SCENE_SHARE <= 0;
  const variant = sceneOff
    ? 'classic'
    : forced ?? (isHomeVariant(remembered) ? remembered : pickHomeVariant(valid ?? vid!));

  // Вариант лендинга вайбкода (ступень 2, пары блоков): жребий бросаем здесь, чтобы
  // запомнить его на сутки. Свежий вариант, как и vid, прокидываем в заголовок —
  // иначе первый рендер его не увидит и страница разошлась бы с cookie.
  const wantsLanding = pathname.startsWith('/courses/vibecoding');
  const rememberedPairs = req.cookies.get(LANDING_PAIRS_COOKIE)?.value;
  const pairsVariant =
    wantsLanding && !isPairsVariant(rememberedPairs) ? rollPairsVariant(valid ?? vid!) : null;
  if (pairsVariant) {
    headers.set('cookie', [headers.get('cookie'), `${LANDING_PAIRS_COOKIE}=${pairsVariant}`].filter(Boolean).join('; '));
  }

  // Вариант лендинга новичков: жребий бросаем здесь, чтобы запомнить его на сутки
  // в cookie. Свежий вариант, как и vid, прокидываем в заголовок — иначе первый
  // рендер его не увидит и человек получил бы один набор блоков, а cookie — другой.
  const wantsAgentsLanding = pathname.startsWith('/courses/claude-code-agents');
  const rememberedAgentsBlocks = req.cookies.get(AGENTS_BLOCKS_COOKIE)?.value;
  const agentsLandingVariant =
    wantsAgentsLanding && !isAgentsLandingVariant(rememberedAgentsBlocks)
      ? rollAgentsLandingVariant(valid ?? vid!)
      : null;
  if (agentsLandingVariant) {
    headers.set(
      'cookie',
      [headers.get('cookie'), `${AGENTS_BLOCKS_COOKIE}=${agentsLandingVariant}`].filter(Boolean).join('; '),
    );
  }

  const request = { headers };
  // Сцена — витрина для гостя. Вошедшему главная нужна учебная: на ней его уроки
  // и цель пункта шапки «Моё обучение», а на сцене нет ни того, ни другого.
  const authed = req.cookies.has('session');
  // сцена — не отдельная страница, а второй вариант главной: адрес остаётся '/'
  const res = pathname.startsWith(SCENE_PATH)
    ? sceneOff && !authed
      // сцена выключена: гость на её адресе видит обычную главную без перехода
      ? NextResponse.rewrite(new URL(`/${req.nextUrl.search}`, req.url), { request })
      : NextResponse.redirect(new URL(authed ? '/' : `/?${HOME_VARIANT_PARAM}=scene`, req.url))
    : !isPublic && !authed
      ? NextResponse.redirect(new URL('/login', req.url))
      : pathname === '/' && variant === 'scene' && !authed
        // query главной едет вместе с рерайтом: по ней страница сцены читает
        // принудительный вариант своего теста (?exp_home_offer=…)
        ? NextResponse.rewrite(new URL(`${SCENE_PATH}${req.nextUrl.search}`, req.url), { request })
        : NextResponse.next({ request });
  if (vid) res.cookies.set('vid', vid, { maxAge: 60 * 60 * 24 * 365, path: '/', sameSite: 'lax' });
  if (pairsVariant) {
    res.cookies.set(LANDING_PAIRS_COOKIE, pairsVariant, { maxAge: LANDING_PAIRS_TTL, path: '/', sameSite: 'lax' });
  }

  if (agentsLandingVariant) {
    res.cookies.set(AGENTS_BLOCKS_COOKIE, agentsLandingVariant, { maxAge: AGENTS_BLOCKS_TTL, path: '/', sameSite: 'lax' });
  }
  if (forced) res.cookies.set(HOME_VARIANT_PARAM, forced, { maxAge: 60 * 60 * 24 * 30, path: '/', sameSite: 'lax' });

  // сохраняем utm-метки с любого лендинга до момента регистрации
  const utm: Record<string, string> = {};
  for (const [k, v] of searchParams) if (k.startsWith('utm_')) utm[k] = v;
  if (Object.keys(utm).length) {
    res.cookies.set('utm', JSON.stringify(utm), { maxAge: 60 * 60 * 24 * 30, path: '/' });
  }
  const ref = searchParams.get('ref');
  // мусорный ref не пишем в cookie — тот же guard, что в /r/[slug]
  if (ref && /^[a-z0-9-]{1,64}$/.test(ref)) {
    res.cookies.set('partner', ref, { maxAge: 60 * 60 * 24 * 30, path: '/' });
  }
  const fromParam = searchParams.get('from');
  if (fromParam && /^[a-z0-9_-]{1,64}$/.test(fromParam)) {
    res.cookies.set('from_landing', fromParam, { maxAge: 60 * 60 * 24 * 30, path: '/' });
  }

  // Секретный режим тестовой цены (?test_rub=N — оплата на N рублей, ?test_rub=0 для отключения)
  const testRubParam = searchParams.get('test_rub');
  const testRub = parseTestRub(testRubParam);
  if (testRub) {
    res.cookies.set('test_rub', String(testRub), { maxAge: 60 * 60 * 24, path: '/', sameSite: 'lax' });
  } else if (testRubParam === '0') {
    res.cookies.set('test_rub', '', { maxAge: 0, path: '/' });
  }
  return res;
}

export const config = { matcher: ['/((?!_next|favicon.ico|.*\\.(?:png|jpg|svg|webp|avif)).*)'] };
