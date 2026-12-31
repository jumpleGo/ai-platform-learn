import React from 'react';
import { renderToReadableStream } from 'react-dom/server.edge';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import CourseLandingPage from '@/app/(app)/courses/[courseSlug]/page';
import { QuizDialog } from '@/components/course-quiz';
import { StudentProvider } from '@/components/funnel-context';
import { PaymentModalProvider } from '@/components/payment/payment-modal-context';

const state = vi.hoisted(() => ({
  path: '/', session: null as null | { uid: string; email: string }, courseIds: null as null | string[],
  menuOpen: false, quizResult: false,
}));
vi.stubGlobal('React', React);
vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({
  usePathname: () => state.path, useRouter: () => ({}), notFound: vi.fn(), permanentRedirect: vi.fn(),
}));
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock('@/lib/session', () => ({ getSession: async () => state.session }));
vi.mock('@/lib/db/subscriptions', () => ({
  getSubscription: async () => (state.courseIds
    ? { status: 'active', startsAt: 0, expiresAt: null, courseIds: state.courseIds } : null),
}));
vi.mock('@/lib/db/progress', () => ({
  getCompletedLessonIds: async () => new Set<string>(), getStudyStreak: async () => 0,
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
vi.mock('@/components/experiment-exposure', () => ({ ExperimentExposure: () => null }));
vi.mock('@/lib/analytics/track-client', () => ({ track: vi.fn() }));
vi.mock('@/components/ui/dialog', () => {
  const Pass = ({ children }: { children?: React.ReactNode }) => <div>{children}</div>;
  return { Dialog: Pass, DialogContent: Pass, DialogTitle: Pass, DialogHeader: Pass, DialogDescription: Pass };
});
// Всё раскрываемое и итог теста рендерим сразу открытыми: без браузера в них не попасть
vi.mock('react', async (original) => {
  const actual = await original<typeof import('react')>();
  const result = { slug: 'vibecoding', title: 'Курс', verdict: 'Итог', note: '', href: '/courses/vibecoding' };
  return {
    ...actual,
    useState: (initial: unknown) => {
      if (state.menuOpen && initial === false) return [true, () => {}];
      if (state.quizResult && initial === null) return [result, () => {}];
      return actual.useState(initial);
    },
  };
});

beforeEach(() => Object.assign(state, { session: null, courseIds: null, menuOpen: false, quizResult: false }));

const course = (slug: string) => () => CourseLandingPage({
  params: Promise.resolve({ courseSlug: slug }), searchParams: Promise.resolve({}),
});
const PAGES: [string, () => React.ReactNode | Promise<React.ReactNode>][] = [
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
  // Только сама страница курса: шапку, подвал и остальные страницы проверяет #2352
  return toHtml(<StudentProvider value={!!state.courseIds}>{await page()}</StudentProvider>);
}

const hrefs = (html: string) => [...html.matchAll(/<a\b[^>]*\bhref="([^"]+)"/g)].map((match) => match[1]);

// Разрешены якоря этой страницы, вход и юридические ссылки. На страницах без карточек
// тарифов к ним ведут витрина и лендинги; с лендинга на другие курсы не уводим.
function leaving(path: string, links: string[]) {
  const toTariffs = path.startsWith('/courses/') ? /^$/ : /^\/courses(?:\/[^/]+)?$/;
  return links.filter((href) => !/^#|^\/login$|^\/legal\//.test(href) && !toTariffs.test(href.replace(/#pricing$/, '')));
}
// Граница — начало блока тарифов; без него «до тарифов» вся страница
function beforeTariffs(html: string) {
  const pricing = html.indexOf('id="pricing"');
  return pricing === -1 ? html : html.slice(0, pricing);
}

const viewers: [string, typeof state.session][] = [['гость', null], ['вошедший без покупки', { uid: 'u', email: 'u@example.com' }]];

describe('прямая воронка на страницах курсов #2337', () => {
  describe.each(viewers)('%s', (_name, session) => {
    it.each(PAGES)('%s: до тарифов нет уводящих ссылок', async (path, page) => {
      Object.assign(state, { session, menuOpen: true });
      const html = await render(path, page);
      const before = beforeTariffs(html);
      expect(leaving(path, hrefs(before))).toEqual([]);
      expect(html.match(/id="pricing"/g)).toHaveLength(1);
      // Якоря до тарифов ведут к блокам, которые на странице есть
      for (const href of hrefs(before).filter((link) => link.startsWith('#'))) expect(html).toContain(`id="${href.slice(1)}"`);
    });
  });

  it('итог теста на витрине не уводит в личку', async () => {
    state.path = '/courses';
    state.quizResult = true;
    const html = await toHtml(<QuizDialog open onOpenChange={() => {}} />);
    expect(html).toContain('Открыть программу');
    expect(leaving('/courses', hrefs(html))).toEqual([]);
  });

  it.each([
    // daadd29 убрал блок «Познакомьтесь со мной до покупки»: осталась личка, возврат к тарифам и вопросы
    ['/courses/vibecoding', ['https://t.me/rrotatew', '#pricing', '/faq']],
    // №2787: ещё одна ссылка на урок 1, слова «Вводный урок»
    ['/courses/claude-code-agents', ['https://t.me/rrotatew', '#pricing', '/courses/claude-code-agents/lessons/1', '#pricing', '/faq']],
    ['/courses/ai-cartoons', ['https://t.me/rrotatew', '/faq']],
  ])('%s: после тарифов только личка, тарифы и вопросы', async (path, expected) => {
    const html = await render(path, PAGES.find(([key]) => key === path)![1]);
    const after = html.slice(html.indexOf('id="pricing"'));
    expect(hrefs(after)).toEqual(expected);
    const lessonTexts = [...html.matchAll(/<a\b[^>]*href="[^"]*\/lessons\/[^"]*"[^>]*>([\s\S]*?)<\/a>/g)]
      .map(([, text]) => text.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim());
    expect(lessonTexts).toEqual(path === '/courses/claude-code-agents' ? ['Вводный урок'] : []);
  });

  it('ученик видит прежние переходы к урокам', async () => {
    Object.assign(state, { session: { uid: 'u', email: 'u@example.com' }, courseIds: ['id-claude-code-agents'] });
    const html = await render('/courses/claude-code-agents', course('claude-code-agents'));
    expect(html).not.toContain('id="after-pricing"');
    expect(hrefs(beforeTariffs(html))).toEqual([
      '/courses/claude-code-agents/lessons/1', 'https://t.me/rrotatew', '/reviews',
    ]);
  });
});
