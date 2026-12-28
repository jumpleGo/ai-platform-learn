import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, expect, it, vi } from 'vitest';
import LessonPage from '@/app/(app)/courses/[courseSlug]/lessons/[lessonNumber]/page';
import { GET } from '@/app/api/player/[courseId]/[lessonId]/route';
import { PaymentModalProvider } from '@/components/payment/payment-modal-context';
import { getPublishedCoursesWithLessons, resolveLesson, type CourseWithLessons } from '@/lib/db/courses';
import { getSubscription } from '@/lib/db/subscriptions';
import { getSession } from '@/lib/session';
import type { Lesson } from '@/lib/types';

vi.mock('next/headers', () => ({ cookies: async () => new Map() }));
vi.mock('next/navigation', async (original) => ({
  ...await original<typeof import('next/navigation')>(),
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock('@/lib/db/courses', () => ({ getPublishedCoursesWithLessons: vi.fn(), resolveLesson: vi.fn() }));
vi.mock('@/lib/session', () => ({ getSession: vi.fn() }));
vi.mock('@/lib/db/subscriptions', () => ({ getSubscription: vi.fn() }));
vi.mock('@/lib/db/progress', () => ({
  getCompletedLessonIds: async () => new Set(), getStudyStreak: async () => 0,
  markLessonCompleted: vi.fn(), recordDailyActivity: vi.fn(),
}));
vi.mock('@/lib/db/stats', () => ({ recordLessonView: vi.fn() }));
vi.mock('@/lib/analytics/posthog', () => ({ default: { __loaded: true, capture: vi.fn() } }));

const VIDEO_ID = 'testVideo01';
const VIDEO = `https://www.youtube.com/embed/${VIDEO_ID}`;
const HINT = 'Видео не запускается';

function signIn(subscribed: boolean) {
  vi.mocked(getSession).mockResolvedValue({ uid: 'u1' } as Awaited<ReturnType<typeof getSession>>);
  vi.mocked(getSubscription).mockResolvedValue(subscribed
    ? { status: 'active', startsAt: 0, expiresAt: null, courseIds: null } as Awaited<ReturnType<typeof getSubscription>>
    : null);
}

async function open(access: Lesson['access'], videoEmbedUrl: string) {
  const course: CourseWithLessons = {
    id: 'course-test', slug: 'course-test', title: 'Курс', description: '',
    access: 'paid', published: true, isTest: false, coverUrl: null, order: 0,
    testToastMessage: null, testLandingHtml: null, showBadge: false, badgeText: null,
    highlightBackground: false, clickCount: 0,
    lessons: [{
      id: 'lesson-2', courseId: 'course-test', number: 2, title: 'Урок 2',
      description: '', access, published: true, videoEmbedUrl, durationSec: 60,
      order: 2, views: 0, materials: '', previewImageUrl: null,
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
  const player = await GET(new Request('http://localhost/'), {
    params: Promise.resolve({ courseId: course.id, lessonId: 'lesson-2' }),
  });
  return {
    html: renderToStaticMarkup(<PaymentModalProvider>{page}</PaymentModalProvider>),
    playerStatus: player.status,
    player: await player.text(),
  };
}

beforeEach(() => {
  vi.mocked(getSession).mockResolvedValue(null);
  vi.mocked(getSubscription).mockResolvedValue(null);
});

it('бесплатный урок показывает гостю ссылку на то же видео, что отдаёт проигрыватель', async () => {
  const { html, player } = await open('free', VIDEO);
  expect(html).toContain(HINT);
  const link = html.match(/<a [^>]*youtube\.com[^>]*>/)?.[0] ?? '';
  expect(link).toContain(`href="https://www.youtube.com/watch?v=${VIDEO_ID}"`);
  expect(link).toContain('target="_blank"');
  expect(link).toContain('rel="noopener noreferrer"');
  expect(player).toContain(VIDEO_ID);
});

it.each([
  ['гостю', () => {}],
  ['вошедшему без покупки', () => signIn(false)],
])('платный урок не отдаёт %s ни подсказку, ни адрес видео', async (_who, prepare) => {
  prepare();
  const { html, player, playerStatus } = await open('paid', VIDEO);
  expect(html).not.toContain(HINT);
  expect(html).not.toContain(VIDEO_ID);
  expect(playerStatus).toBe(403);
  expect(player).not.toContain(VIDEO_ID);
});

it('открытый по подписке платный урок не пишет адрес видео в страницу', async () => {
  signIn(true);
  const { html, playerStatus } = await open('paid', VIDEO);
  expect(playerStatus).toBe(200);
  expect(html).not.toContain(HINT);
  expect(html).not.toContain(VIDEO_ID);
});

it.each([['без видео', ''], ['с видео не на YouTube', 'https://video.example/embed/1']])(
  'урок %s не показывает подсказку',
  async (_name, url) => {
    expect((await open('free', url)).html).not.toContain(HINT);
  },
);
