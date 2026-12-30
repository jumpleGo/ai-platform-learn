import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { renderToReadableStream } from 'react-dom/server.edge';
import { beforeEach, expect, it, vi } from 'vitest';
import AppLayout from '@/app/(app)/layout';
import LessonPage from '@/app/(app)/courses/[courseSlug]/lessons/[lessonNumber]/page';
import { PaymentModalProvider } from '@/components/payment/payment-modal-context';
import { getPublishedCoursesWithLessons, resolveLesson, type CourseWithLessons } from '@/lib/db/courses';

const state = vi.hoisted(() => ({ crowd: false }));
vi.stubGlobal('React', React);
// Счётчик шапки начинал с 1 и показывался с 3, дорастая по таймеру. Таймеров при
// рендере на сервере нет, поэтому сразу ставим значение, при котором он был виден
vi.mock('react', async (original) => {
  const actual = await original<typeof import('react')>();
  return {
    ...actual,
    useState: (initial: unknown) => actual.useState(state.crowd && initial === 1 ? 3 : initial),
  };
});
vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({ cookies: async () => new Map() }));
vi.mock('next/navigation', async (original) => ({
  ...await original<typeof import('next/navigation')>(),
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/',
}));
vi.mock('@/lib/db/courses', () => ({ getPublishedCoursesWithLessons: vi.fn(), resolveLesson: vi.fn() }));
vi.mock('@/lib/session', () => ({ getSession: async () => null }));
vi.mock('@/lib/db/subscriptions', () => ({ getSubscription: async () => null }));
vi.mock('@/lib/db/progress', () => ({
  getCompletedLessonIds: async () => new Set(), getStudyStreak: async () => 0,
  markLessonCompleted: vi.fn(), recordDailyActivity: vi.fn(),
}));
vi.mock('@/lib/db/stats', () => ({
  recordLessonView: vi.fn(), getRegisteredUsersCount: async () => 40,
}));
vi.mock('@/lib/db/reels', () => ({ listPublishedReels: async () => [] }));
vi.mock('@/components/partner-bar', () => ({ PartnerBar: () => null }));
vi.mock('@/lib/analytics/posthog', () => ({ default: { __loaded: true, capture: vi.fn() } }));

// Всё, что стоит между заголовком урока и видео
async function underTitle(views: number) {
  const course: CourseWithLessons = {
    id: 'course-test', slug: 'course-test', title: 'Курс', description: '',
    access: 'paid', published: true, isTest: false, coverUrl: null, order: 0,
    testToastMessage: null, testLandingHtml: null, showBadge: false, badgeText: null,
    highlightBackground: false, clickCount: 0,
    lessons: [{
      id: 'lesson-1', courseId: 'course-test', number: 1, title: 'Урок 1',
      description: '', access: 'free', published: true,
      videoEmbedUrl: 'https://www.youtube.com/embed/testVideo01', durationSec: 60,
      order: 1, views, materials: '', previewImageUrl: null,
      marketingVariants: [], relatedVariants: [], coverCaption: null,
      hideHeader: false, hideFooter: false, hideBackLink: false, hideLessonsNav: false,
      marketingHtml: null, relatedHtml: null,
    }],
  };
  vi.mocked(getPublishedCoursesWithLessons).mockResolvedValue([course]);
  vi.mocked(resolveLesson).mockResolvedValue({
    course, lesson: course.lessons[0], number: 1, publishedAt: '2026-11-16T00:00:00Z',
  });
  const page = await LessonPage({
    params: Promise.resolve({ courseSlug: course.slug, lessonNumber: '1' }),
    searchParams: Promise.resolve({}),
  });
  const html = renderToStaticMarkup(<PaymentModalProvider>{page}</PaymentModalProvider>);
  const [, block] = html.match(/<\/h1><\/div>([\s\S]*?)<iframe/)!;
  return { html, block, text: block.replace(/<[^>]*>/g, '').trim() };
}

beforeEach(() => {
  vi.clearAllMocks();
  state.crowd = false;
});

it.each([[2, '2 просмотра'], [500, '500 просмотров']])(
  'под заголовком урока только посчитанные просмотры: %i',
  async (views, expected) => {
    const { html, text } = await underTitle(views);
    expect(text).toBe(expected);
    expect(html).not.toMatch(/смотр(?:ит|ят)|сейчас/);
  },
);

it('без просмотров под заголовком не остаётся пустой строки', async () => {
  const { block, text } = await underTitle(0);
  expect(text).toBe('');
  // сразу после заголовка идёт блок видео, без пустой обёртки
  expect(block).toMatch(/^<div class="space-y-3"><div class="overflow-hidden/);
});

it('в шапке нет числа «учатся сейчас» и пустого места от него', async () => {
  state.crowd = true;
  const stream = await renderToReadableStream(await AppLayout({ children: null }));
  await stream.allReady;
  const [header] = (await new Response(stream).text()).match(/<header\b[\s\S]*?<\/header>/)!;
  expect(header).toContain('Войти');
  expect(header).not.toMatch(/уч(?:ит|ат)ся|сейчас/i);
  // правая часть шапки начинается сразу с блока входа
  expect(header).toMatch(/<div class="flex shrink-0 items-center gap-3"><div class="hidden max-w-56/);
});
