import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, expect, it, vi } from 'vitest';
import LessonPage from '@/app/(app)/courses/[courseSlug]/lessons/[lessonNumber]/page';
import { PaymentModalProvider } from '@/components/payment/payment-modal-context';
import { getPublishedCoursesWithLessons, resolveLesson, type CourseWithLessons } from '@/lib/db/courses';

vi.mock('next/headers', () => ({ cookies: async () => new Map() }));
vi.mock('next/navigation', async (original) => ({
  ...await original<typeof import('next/navigation')>(),
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock('@/lib/db/courses', () => ({ getPublishedCoursesWithLessons: vi.fn(), resolveLesson: vi.fn() }));
vi.mock('@/lib/session', () => ({ getSession: async () => null }));
vi.mock('@/lib/db/subscriptions', () => ({ getSubscription: async () => null }));
vi.mock('@/lib/db/progress', () => ({
  getCompletedLessonIds: async () => new Set(), getStudyStreak: async () => 0,
  markLessonCompleted: vi.fn(), recordDailyActivity: vi.fn(),
}));
vi.mock('@/lib/db/stats', () => ({ recordLessonView: vi.fn() }));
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

beforeEach(() => vi.clearAllMocks());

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
