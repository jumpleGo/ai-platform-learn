import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import HomePage from '@/app/(app)/(home)/page';
import CoursesPage from '@/app/(app)/courses/page';
import CourseLandingPage from '@/app/(app)/courses/[courseSlug]/page';
import LessonPage from '@/app/(app)/courses/[courseSlug]/lessons/[lessonNumber]/page';
import { PaymentModalProvider } from '@/components/payment/payment-modal-context';
import type { CourseWithLessons } from '@/lib/db/courses';

const mocks = vi.hoisted(() => ({
  catalog: vi.fn(), resolveLesson: vi.fn(), session: vi.fn(), subscription: vi.fn(), completed: vi.fn(),
}));
vi.stubGlobal('React', React);
vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({ cookies: async () => new Map() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({}), notFound: vi.fn(), permanentRedirect: vi.fn() }));
vi.mock('@/lib/session', () => ({ getSession: mocks.session }));
vi.mock('@/lib/db/subscriptions', () => ({ getSubscription: mocks.subscription }));
vi.mock('@/lib/db/progress', () => ({
  getCompletedLessonIds: mocks.completed, getStudyStreak: async () => 0,
  markLessonCompleted: vi.fn(), recordDailyActivity: vi.fn(),
}));
vi.mock('@/lib/db/courses', () => ({
  getPublishedCoursesWithLessons: mocks.catalog, resolveLesson: mocks.resolveLesson,
}));
vi.mock('@/lib/db/stats', () => ({ recordLessonView: vi.fn() }));
vi.mock('@/lib/db/reels', () => ({ listPublishedReels: async () => [] }));
vi.mock('@/lib/analytics/track-client', () => ({ track: vi.fn() }));

function fixture(slug: string, numbers: number[], extra: Partial<CourseWithLessons> = {}): CourseWithLessons {
  return {
    id: `id-${slug}`, slug, title: `Курс ${slug}`, description: '', published: true, isTest: false,
    coverUrl: null, order: 0, access: 'paid',
    lessons: numbers.map((number) => ({
      id: `${slug}-${number}`, courseId: `id-${slug}`, number, title: `Тема ${number}`, description: '',
      access: 'paid', published: true, videoEmbedUrl: '', durationSec: 720, materials: '', previewImageUrl: null,
      marketingVariants: [], relatedVariants: [],
    })),
    ...extra,
  } as unknown as CourseWithLessons;
}

// Номера 3 нет: этот урок снят с публикации, каталог его уже отсеял
const cartoons = fixture('ai-cartoons', [1, 2, 4, 5]);
const other = fixture('other', [1, 2]);
const hub = fixture('claude-code', [1, 90, 91]);

const lesson = (number: number, slug = 'ai-cartoons') => `/courses/${slug}/lessons/${number}`;
const done = (...numbers: number[]) => new Set(numbers.map((number) => `ai-cartoons-${number}`));
const access = (courseIds: string[] | null = ['id-ai-cartoons']) => ({
  status: 'active', plan: 'test', source: 'manual', startsAt: 0, expiresAt: null, grantedBy: null, courseIds,
});

const render = (node: React.ReactNode) => renderToStaticMarkup(<PaymentModalProvider>{node}</PaymentModalProvider>);
const home = async () => render(await HomePage());
const courses = async () => render(await CoursesPage());

async function lessonPage(number: number, course = cartoons) {
  mocks.resolveLesson.mockResolvedValue({
    course, lesson: course.lessons.find((l) => l.number === number), number, publishedAt: '2026-12-26T00:00:00Z',
  });
  return render(await LessonPage({
    params: Promise.resolve({ courseSlug: course.slug!, lessonNumber: String(number) }),
    searchParams: Promise.resolve({}),
  }));
}

// Адреса ссылок, чья подпись начинается с нужных слов
function links(html: string, label: string) {
  return [...html.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)]
    .filter(([, , text]) => text.replace(/<[^>]*>/g, '').trim().startsWith(label))
    .map(([, href]) => href);
}
const continueLinks = (html: string) => links(html, 'Продолжить:');
const nextLinks = (html: string) => links(html, 'Следующий урок:');

beforeEach(() => {
  mocks.catalog.mockReset().mockResolvedValue([cartoons, other, hub]);
  mocks.session.mockReset().mockResolvedValue({ uid: 'student-2426', email: 'student@example.com' });
  mocks.subscription.mockReset().mockResolvedValue(access());
  mocks.completed.mockReset().mockResolvedValue(done(1, 2));
});

describe.each([['главная', home], ['каталог', courses]])('%s: вход в следующий урок (#2426)', (_name, page) => {
  it('начатый курс: одна ссылка на первый непройденный урок с названием и длительностью', async () => {
    const html = await page();
    expect(continueLinks(html)).toEqual([lesson(4)]);
    expect(html).toContain('«Тема 4» · 12 мин');
  });

  it('пропущенный урок важнее следующего по порядку', async () => {
    mocks.completed.mockResolvedValue(done(1, 4));
    expect(continueLinks(await page())).toEqual([lesson(2)]);
  });

  it('два начатых курса — по ссылке на каждый, бесплатный хаб не участвует', async () => {
    mocks.subscription.mockResolvedValue(access(null));
    mocks.completed.mockResolvedValue(new Set(['ai-cartoons-1', 'other-1', 'claude-code-90']));
    expect(continueLinks(await page())).toEqual([lesson(2), lesson(2, 'other')]);
  });

  it.each<[string, () => void]>([
    ['гость', () => mocks.session.mockResolvedValue(null)],
    ['вошедший без покупки', () => mocks.subscription.mockResolvedValue(null)],
    ['доступ закончился', () => mocks.subscription.mockResolvedValue({ ...access(), expiresAt: 1 })],
    ['куплен другой курс', () => mocks.subscription.mockResolvedValue(access(['id-other']))],
    ['курс не начат', () => mocks.completed.mockResolvedValue(new Set())],
    ['курс пройден целиком', () => mocks.completed.mockResolvedValue(done(1, 2, 4, 5))],
    ['курс-пустышка', () => mocks.catalog.mockResolvedValue([{ ...cartoons, isTest: true }])],
  ])('%s: ссылки нет', async (_state, arrange) => {
    arrange();
    expect(continueLinks(await page())).toEqual([]);
  });

  it('вошедший без покупки видит ту же разметку при любом прогрессе', async () => {
    mocks.subscription.mockResolvedValue(null);
    const started = await page();
    mocks.completed.mockResolvedValue(new Set());
    expect(await page()).toBe(started);
  });

  it('ошибка чтения прогресса не роняет страницу', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      mocks.completed.mockRejectedValue(new Error('Progress unavailable'));
      const html = await page();
      expect(html).toContain('id="pricing"');
      expect(continueLinks(html)).toEqual([]);
      expect(log).toHaveBeenCalled();
    } finally {
      log.mockRestore();
    }
  });
});

describe('страница урока: ссылка ведёт на первый непройденный (#2426)', () => {
  it.each<[string, number, number[], string[]]>([
    ['пройденный урок: через уже пройденные', 1, [1, 2], [lesson(4)]],
    ['пройденный урок: назад к пропущенному', 4, [1, 4], [lesson(2)]],
    ['последний пройденный урок: к пропущенному', 5, [1, 2, 5], [lesson(4)]],
    ['непройденный урок: мимо уже пройденного', 2, [1, 4], [lesson(5)]],
    ['непройденный урок: назад к пропущенному', 5, [1, 4], [lesson(2)]],
    ['непройден только открытый урок: вести некуда', 2, [1, 4, 5], []],
    ['курс пройден целиком: ссылки нет', 1, [1, 2, 4, 5], []],
    ['курс не начат: по порядку, как раньше', 1, [], [lesson(2)]],
  ])('%s', async (_state, number, completed, expected) => {
    mocks.completed.mockResolvedValue(done(...completed));
    expect(nextLinks(await lessonPage(number))).toEqual(expected);
  });

  it.each<[string, () => void]>([
    ['гость', () => { mocks.session.mockResolvedValue(null); mocks.subscription.mockResolvedValue(null); }],
    ['вошедший без покупки', () => mocks.subscription.mockResolvedValue(null)],
  ])('%s: следующий по порядку, как раньше', async (_state, arrange) => {
    arrange();
    expect(nextLinks(await lessonPage(1))).toEqual([lesson(2)]);
    expect(nextLinks(await lessonPage(5))).toEqual([]);
  });

  it('бесплатный хаб идёт по порядку: у части его уроков нет отметки о прохождении', async () => {
    mocks.subscription.mockResolvedValue(access(null));
    mocks.completed.mockResolvedValue(new Set(['claude-code-90']));
    expect(nextLinks(await lessonPage(90, hub))).toEqual([lesson(91, 'claude-code')]);
  });
});

it('страница курса по-прежнему ведёт на первый непройденный урок', async () => {
  mocks.completed.mockResolvedValue(done(1, 4));
  const html = render(await CourseLandingPage({
    params: Promise.resolve({ courseSlug: 'ai-cartoons' }), searchParams: Promise.resolve({}),
  }));
  expect(new Set(links(html, 'Продолжить обучение'))).toEqual(new Set([lesson(2)]));
});
