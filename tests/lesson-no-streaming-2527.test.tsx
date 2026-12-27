import { readdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import LessonPage from '@/app/(app)/courses/[courseSlug]/lessons/[lessonNumber]/page';
import { PaymentModalProvider } from '@/components/payment/payment-modal-context';
import { getPublishedCoursesWithLessons, resolveLesson, type CourseWithLessons } from '@/lib/db/courses';
import type { Lesson } from '@/lib/types';

vi.mock('next/headers', () => ({ cookies: async () => new Map() }));
vi.mock('@/lib/db/courses', () => ({ getPublishedCoursesWithLessons: vi.fn(), resolveLesson: vi.fn() }));
vi.mock('@/lib/session', () => ({ getSession: async () => null }));
vi.mock('@/lib/db/subscriptions', () => ({ getSubscription: async () => null }));
vi.mock('@/lib/db/progress', () => ({
  getCompletedLessonIds: vi.fn(), getStudyStreak: vi.fn(),
  markLessonCompleted: vi.fn(), recordDailyActivity: vi.fn(),
}));
vi.mock('@/lib/db/stats', () => ({ recordLessonView: vi.fn() }));
vi.mock('@/lib/analytics/posthog', () => ({ default: { __loaded: true, capture: vi.fn() } }));

const BODY = 'Секретный абзац материалов урока';
const VIDEO = 'https://video.example/secret-embed';

async function renderForGuest(access: Lesson['access']) {
  const course: CourseWithLessons = {
    id: 'course-test', slug: 'course-test', title: 'Курс', description: '',
    access: 'paid', published: true, isTest: false, coverUrl: null, order: 0,
    testToastMessage: null, testLandingHtml: null, showBadge: false, badgeText: null,
    highlightBackground: false, clickCount: 0,
    lessons: [{
      id: 'lesson-2', courseId: 'course-test', number: 2, title: 'Урок 2',
      description: '', access, published: true, videoEmbedUrl: VIDEO, durationSec: 60,
      order: 2, views: 0, materials: `## Раздел урока\n\n${BODY}`, previewImageUrl: null,
      marketingVariants: [], relatedVariants: [], coverCaption: null,
      hideHeader: false, hideFooter: false, hideBackLink: false, hideLessonsNav: false,
      marketingHtml: null, relatedHtml: null,
    }],
  };
  vi.mocked(getPublishedCoursesWithLessons).mockResolvedValue([course]);
  vi.mocked(resolveLesson).mockResolvedValue({
    course, lesson: course.lessons[0], number: 2, publishedAt: '2026-11-16T00:00:00Z',
  });
  const page = await LessonPage({
    params: Promise.resolve({ courseSlug: course.slug, lessonNumber: '2' }),
    searchParams: Promise.resolve({}),
  });
  return renderToStaticMarkup(<PaymentModalProvider>{page}</PaymentModalProvider>);
}

// loading.tsx на пути к уроку включает потоковую отдачу: текст урока приходит в
// <div hidden>, который открывает только скрипт, и робот без скриптов его не видит.
it('на пути к странице урока нет loading.tsx', () => {
  const app = resolve('src/app');
  let segment = resolve('src/app/(app)/courses/[courseSlug]/lessons/[lessonNumber]');
  expect(readdirSync(segment)).toContain('page.tsx');
  const found: string[] = [];
  for (;;) {
    for (const file of readdirSync(segment)) {
      if (/^loading\.[jt]sx?$/.test(file)) found.push(relative(app, join(segment, file)));
    }
    if (segment === app) break;
    segment = dirname(segment);
  }
  expect(found).toEqual([]);
});

it('закрытый урок не отдаёт гостю текст материалов и ссылку на видео', async () => {
  const html = await renderForGuest('paid');
  expect(html).toContain('Полные материалы откроются после оформления подписки.');
  expect(html).not.toContain(BODY);
  expect(html).not.toContain(VIDEO);
});

it('открытый урок отдаёт гостю текст материалов сразу в HTML', async () => {
  expect(await renderForGuest('free')).toContain(BODY);
});
