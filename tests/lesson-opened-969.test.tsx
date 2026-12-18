import { Children, isValidElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import LessonPage from '@/app/(app)/courses/[courseSlug]/lessons/[lessonNumber]/page';
import { FreeLessonAnalytics } from '@/components/free-lesson-analytics';
import { TrackOnMount } from '@/components/track-on-mount';
import { getPublishedCoursesWithLessons, resolveLesson } from '@/lib/db/courses';
import posthog from '@/lib/analytics/posthog';
import type { Course, Lesson } from '@/lib/types';

const sdk = vi.hoisted(() => ({ init: vi.fn(), register_once: vi.fn(), capture: vi.fn() }));
const mounted = vi.hoisted(() => ({ effects: [] as (() => void)[] }));
const session = vi.hoisted(() => ({ getSession: vi.fn() }));

vi.mock('posthog-js', () => ({ default: sdk }));
// Await the server page, then run the real client effects after rendering its opening tracker.
vi.mock('react', async importOriginal => ({
  ...await importOriginal<typeof import('react')>(),
  useEffect: (effect: () => void) => { mounted.effects.push(effect); },
}));
vi.mock('next/headers', () => ({ cookies: async () => new Map() }));
vi.mock('@/lib/db/courses', () => ({ getPublishedCoursesWithLessons: vi.fn(), resolveLesson: vi.fn() }));
vi.mock('@/lib/session', () => ({ getSession: session.getSession }));
vi.mock('@/lib/db/subscriptions', () => ({ getSubscription: vi.fn(async () => null) }));
vi.mock('@/lib/db/progress', () => ({
  getCompletedLessonIds: vi.fn(async () => new Set<string>()), getStudyStreak: vi.fn(async () => 0),
  markLessonCompleted: vi.fn(), recordDailyActivity: vi.fn(),
}));
vi.mock('@/lib/db/stats', () => ({ recordLessonView: vi.fn() }));

beforeEach(async () => {
  vi.clearAllMocks();
  mounted.effects.length = 0;
  vi.stubEnv('NEXT_PUBLIC_POSTHOG_KEY', 'lesson-opened-test-key');
  vi.stubGlobal('window', { location: new URL('https://gelato.education/courses/vibecoding/lessons/1'), innerWidth: 1280 });
  vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0', webdriver: false });
  await posthog.init('lesson-opened-test-key', {}, {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

async function openLesson(courseSlug: string, number: number, access: Lesson['access'], signedIn = false) {
  const course: Course = {
    id: `course-doc-${courseSlug}`, slug: courseSlug, title: 'Курс', description: '',
    access: 'paid', published: true, isTest: false, coverUrl: null, order: 0,
    testToastMessage: null, testLandingHtml: null, showBadge: false, badgeText: null,
    highlightBackground: false, clickCount: 0,
  };
  const lesson: Lesson = {
    id: `lesson-doc-${number}`, courseId: course.id, title: `Урок ${number}`,
    description: '', access, published: true, videoEmbedUrl: '', durationSec: 60,
    order: number * 10, views: 0, materials: '', previewImageUrl: null,
    marketingVariants: [], relatedVariants: [], coverCaption: null,
    hideHeader: false, hideFooter: false, hideBackLink: false, hideLessonsNav: false,
    marketingHtml: null, relatedHtml: null,
  };
  session.getSession.mockResolvedValue(signedIn ? { uid: 'student-uid' } : null);
  vi.mocked(resolveLesson).mockResolvedValue({ course, lesson, number, publishedAt: '2026-11-21T00:00:00Z' });
  vi.mocked(getPublishedCoursesWithLessons).mockResolvedValue([{ ...course, lessons: [{ ...lesson, number }] }]);
  const page = await LessonPage({
    params: Promise.resolve({ courseSlug, lessonNumber: String(number) }),
    searchParams: Promise.resolve({}),
  });
  expect(resolveLesson).toHaveBeenCalledExactlyOnceWith(courseSlug, String(number));
  expect(sdk.capture).not.toHaveBeenCalled();
  const opening = Children.toArray(page.props.children).filter(child =>
    isValidElement<{ event?: string }>(child) && (
      child.type === FreeLessonAnalytics || (child.type === TrackOnMount && child.props.event === 'lesson_opened')
    ),
  );
  renderToStaticMarkup(opening);
  for (const effect of mounted.effects.splice(0)) effect();
  return { course, lesson, opening };
}

it.each([
  ['vibecoding', 1, 'free', false],
  ['vibecoding', 2, 'paid', true],
  ['claude-code-agents', 1, 'free', false],
  ['claude-code-agents', 2, 'paid', true],
  ['another-course', 1, 'paid', true],
  ['another-course', 2, 'free', false],
] as const)(
  'emits lesson_opened once with numeric URL lessonNumber for %s lesson %s (%s)',
  async (courseSlug, number, access, locked) => {
    const { course, lesson, opening } = await openLesson(courseSlug, number, access);
    expect(opening).toHaveLength(1);
    expect(sdk.capture).toHaveBeenCalledExactlyOnceWith('lesson_opened', {
      courseId: course.id, lessonId: lesson.id, locked, lessonNumber: number, signedIn: false,
    });
    expect(sdk.capture.mock.calls[0][1].lessonNumber).toBeTypeOf('number');
  },
);

it.each([[1, '01'], [2, '02']] as const)(
  'preserves lesson_view and emits lesson_opened with numeric lessonNumber for free claude-code lesson %s',
  async (number, viewId) => {
    const { course, lesson, opening } = await openLesson('claude-code', number, 'free');
    expect(sdk.capture.mock.calls).toEqual([
      ['lesson_view', {
        courseId: course.id, lessonDocumentId: lesson.id, lesson_id: viewId,
        source: 'direct', campaign: 'gelato_dev', device: 'desktop',
      }],
      ['lesson_opened', {
        courseId: course.id, lessonId: lesson.id, locked: false, lessonNumber: number, signedIn: false,
      }],
    ]);
    expect(opening).toHaveLength(2);
  },
);

it.each([false, true])(
  'reports signedIn=%s on lesson_opened while preserving course lesson properties',
  async (signedIn) => {
    const { course, lesson } = await openLesson('vibecoding', 2, 'paid', signedIn);
    expect(sdk.capture).toHaveBeenCalledExactlyOnceWith('lesson_opened', {
      courseId: course.id,
      lessonId: lesson.id,
      locked: true,
      lessonNumber: 2,
      signedIn,
    });
    expect(sdk.capture.mock.calls[0][1]).not.toHaveProperty('uid');
  },
);
