import React from 'react';
import { renderToReadableStream } from 'react-dom/server.edge';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AppLayout from '@/app/(app)/layout';
import HomePage from '@/app/(app)/(home)/page';
import CoursesPage from '@/app/(app)/courses/page';
import CourseLandingPage from '@/app/(app)/courses/[courseSlug]/page';
import FaqPage from '@/app/(app)/faq/page';
import FreePage from '@/app/(app)/free/page';
import { PaymentModalProvider } from '@/components/payment/payment-modal-context';

const state = vi.hoisted(() => ({
  path: '/', session: null as null | { uid: string; email: string }, courseIds: null as null | string[],
  menuOpen: false,
}));
vi.stubGlobal('React', React);
vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({
  usePathname: () => state.path, useRouter: () => ({}), notFound: vi.fn(), permanentRedirect: vi.fn(),
}));
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock('@/lib/session', () => ({ getSession: async () => state.session }));
vi.mock('@/lib/db/stats', () => ({ getRegisteredUsersCount: async () => 1 }));
vi.mock('@/lib/db/subscriptions', () => ({
  getSubscription: async () => (state.courseIds
    ? { status: 'active', startsAt: 0, expiresAt: null, courseIds: state.courseIds } : null),
}));
vi.mock('@/lib/db/progress', () => ({
  getCompletedLessonIds: async () => new Set<string>(), getStudyStreak: async () => 0,
}));
vi.mock('@/lib/db/reels', () => ({
  listPublishedReels: async () => [{ id: 'reel', title: 'Ролик', videoPath: 'v.mp4', published: true, order: 0 }],
}));
vi.mock('@/lib/db/courses', () => ({
  getPublishedCoursesWithLessons: async () => ['vibecoding', 'claude-code-agents', 'ai-cartoons', 'claude-code', 'other']
    .map((slug, order) => ({
      id: `id-${slug}`, slug, title: `Курс ${slug}`, description: 'Описание', published: true, isTest: false,
      coverUrl: null, order, access: 'paid',
      lessons: [1, 2].map((number) => ({
        id: `${slug}-${number}`, courseId: `id-${slug}`, number, title: `Урок ${number}`, description: '',
        access: number === 1 || slug === 'claude-code' ? 'free' : 'paid', published: true, videoEmbedUrl: null,
      })),
    })),
}));
vi.mock('@/components/partner-bar', () => ({ PartnerBar: () => null }));
vi.mock('@/components/presence-bar', () => ({ PresenceBar: () => null }));
vi.mock('@/components/logout-button', () => ({ LogoutButton: () => <button>Выйти</button> }));
vi.mock('@/components/home-variant-analytics', () => ({ HomeVariantAnalytics: () => null }));
vi.mock('@/components/experiment-exposure', () => ({ ExperimentExposure: () => null }));
vi.mock('@/lib/analytics/track-client', () => ({ track: vi.fn() }));
// Телефонное меню рендерим сразу открытым: без браузера в него не попасть
vi.mock('react', async (original) => {
  const actual = await original<typeof import('react')>();
  return {
    ...actual,
    useState: (initial: unknown) => {
      if (state.menuOpen && initial === false) return [true, () => {}];
      return actual.useState(initial);
    },
  };
});

beforeEach(() => Object.assign(state, { session: null, courseIds: null, menuOpen: false }));

const course = (slug: string) => () => CourseLandingPage({
  params: Promise.resolve({ courseSlug: slug }), searchParams: Promise.resolve({}),
});
const PAGES: [string, () => React.ReactNode | Promise<React.ReactNode>][] = [
  ['/', () => HomePage()],
  ['/courses', () => CoursesPage()],
  ['/free', () => FreePage({})],
  ['/faq', () => FaqPage()],
];
// Содержимое страниц курсов проверяет #2351, здесь — шапка на их адресах
const COURSE_PAGES: typeof PAGES = [
  ['/courses/vibecoding', course('vibecoding')],
  ['/courses/claude-code-agents', course('claude-code-agents')],
  ['/courses/ai-cartoons', course('ai-cartoons')],
  ['/courses/other', course('other')],
];

async function toHtml(node: React.ReactNode) {
  const stream = await renderToReadableStream(<PaymentModalProvider>{node}</PaymentModalProvider>, {
    onError: (error: unknown) => { throw error; },
  });
  await stream.allReady;
  return new Response(stream).text();
}
async function render(path: string, page: () => React.ReactNode | Promise<React.ReactNode>) {
  state.path = path;
  return toHtml(await AppLayout({ children: await page() }));
}

const hrefs = (html: string) => [...html.matchAll(/<a\b[^>]*\bhref="([^"]+)"/g)].map((match) => match[1]);

// Разрешены якоря этой страницы, вход и юридические ссылки. На страницах без карточек
// тарифов к ним ведут витрина и лендинги; из шапки лендинга на другие курсы не уводим.
function leaving(path: string, links: string[]) {
  const toTariffs = path.startsWith('/courses/') ? /^$/ : /^\/courses(?:\/[^/]+)?$/;
  return links.filter((href) => !/^#|^\/login$|^\/legal\//.test(href) && !toTariffs.test(href.replace(/#pricing$/, '')));
}
// Граница — начало блока тарифов; если его нет, «до тарифов» вся страница до подвала
function beforeTariffs(html: string) {
  const pricing = html.indexOf('id="pricing"');
  return html.slice(0, pricing === -1 ? html.indexOf('data-app-footer') : pricing);
}

const viewers: [string, typeof state.session][] = [['гость', null], ['вошедший без покупки', { uid: 'u', email: 'u@example.com' }]];

describe('прямая воронка: шапка, главная, витрина, вопросы и бесплатные материалы #2337', () => {
  describe.each(viewers)('%s', (_name, session) => {
    it.each(PAGES)('%s: до тарифов нет уводящих ссылок', async (path, page) => {
      Object.assign(state, { session, menuOpen: true });
      const html = await render(path, page);
      const before = beforeTariffs(html);
      // daadd29: на главной в блоке об Эмиле стоят две его личные ссылки, других уводящих нет
      expect(leaving(path, hrefs(before)))
        .toEqual(path === '/' ? ['https://t.me/rrotatew', 'https://www.linkedin.com/in/rrotatew'] : []);
      expect(html.match(/id="pricing"/g)).toHaveLength(1);
      // Якоря до тарифов ведут к блокам, которые на странице есть
      for (const href of hrefs(before).filter((link) => link.startsWith('#'))) expect(html).toContain(`id="${href.slice(1)}"`);

      const header = html.match(/<header\b[\s\S]*?<\/header>/)![0];
      // daadd29: на страницах продаж в шапке нет меню, только вход — на компьютере и на телефоне
      expect(hrefs(header)).toEqual(session ? [] : ['/login', '/login']);
    });

    it.each(COURSE_PAGES)('%s: из шапки нет уводящих ссылок', async (path, page) => {
      Object.assign(state, { session, menuOpen: true });
      const html = await render(path, page);
      const header = html.match(/<header\b[\s\S]*?<\/header>/)![0];
      expect(leaving(path, hrefs(header))).toEqual([]);
      expect(html.match(/id="pricing"/g)).toHaveLength(1);
      // Якоря шапки ведут к блокам, которые на странице есть
      for (const href of hrefs(header).filter((link) => link.startsWith('#'))) expect(html).toContain(`id="${href.slice(1)}"`);

      // daadd29: на страницах продаж в шапке нет меню, только вход — на компьютере и на телефоне
      expect(hrefs(header)).toEqual(session ? [] : ['/login', '/login']);
    });
  });

  it.each([
    ['/', ['/courses/vibecoding', '/courses/claude-code/lessons/1', '/student']],
    ['/courses', ['https://t.me/rrotatew']],
    ['/free', ['/courses/claude-code-agents/lessons/1', '/courses/claude-code/lessons/2', 'https://t.me/rrotatew']],
    ['/faq', ['https://t.me/rrotatew']],
  ])('%s: полезные ссылки остались после тарифов', async (path, expected) => {
    const html = await render(path, PAGES.find(([key]) => key === path)![1]);
    const after = html.slice(html.indexOf('id="pricing"'), html.indexOf('data-app-footer'));
    expect(hrefs(after)).toEqual(expect.arrayContaining(expected));
    // daadd29: переходы «Сначала бесплатно» и «Короткие видео» на главной остались только ученику
    if (path === '/') expect(hrefs(after).filter((href) => ['/free', '/reels'].includes(href))).toEqual([]);
  });

  it('ученик видит прежние шапку и переходы к урокам', async () => {
    Object.assign(state, { session: { uid: 'u', email: 'u@example.com' }, courseIds: ['id-claude-code-agents'] });
    const html = await render('/courses/claude-code-agents', course('claude-code-agents'));
    expect(hrefs(html.match(/<header\b[\s\S]*?<\/header>/)![0])).toEqual([
      '/', '/#learning', '/#about', '/free', '/courses', '/reviews', '/faq', '/reels',
    ]);
    const free = hrefs(await render('/free', () => FreePage({})));
    expect(free.indexOf('/courses/claude-code-agents/lessons/1')).toBeLessThan(free.lastIndexOf('/courses'));
    expect(free).not.toContain('#pricing');
  });

  it('на остальных страницах шапка гостя прежняя', async () => {
    const html = await render('/blog', () => null);
    expect(hrefs(html.match(/<header\b[\s\S]*?<\/header>/)![0]))
      .toEqual(['/', '/#about', '/free', '/courses', '/reviews', '/faq', '/reels', '/login']);
  });
});
