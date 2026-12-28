import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getPublishedCoursesWithLessons, resolveLesson, type CourseWithLessons } from '@/lib/db/courses';
import { generateMetadata } from '@/app/(app)/courses/[courseSlug]/lessons/[lessonNumber]/page';
import LessonLayout from '@/app/(app)/courses/[courseSlug]/lessons/[lessonNumber]/layout';
import sitemap from '@/app/sitemap';
import { getLessonSeoContent } from '@/lib/free-lessons';

vi.mock('@/lib/db/courses', () => ({
  getPublishedCoursesWithLessons: vi.fn(), resolveLesson: vi.fn(),
}));
vi.mock('@/lib/db/reels', () => ({ listPublishedReels: async () => [] }));
vi.mock('@/lib/session', () => ({ getSession: vi.fn() }));
vi.mock('@/lib/db/subscriptions', () => ({ getSubscription: vi.fn() }));
vi.mock('@/lib/db/progress', () => ({ getCompletedLessonIds: vi.fn(), markLessonCompleted: vi.fn() }));
vi.mock('@/lib/db/stats', () => ({ recordLessonView: vi.fn() }));
vi.mock('@/components/payment/locked-video-player', () => ({ LockedVideoPlayer: () => null }));

// Published catalog boundary: gaps retain their URL numbers; a free lesson can
// belong to a paid course. A waitlist course must not expose lessons in sitemap.
const catalog = [
  { slug: 'claude-code', lessons: [{ number: 2, access: 'free' }, { number: 5, access: 'paid' }] },
  { slug: 'claude-code-agents', lessons: [{ number: 1, access: 'free' }, { number: 2, access: 'paid' }] },
  { slug: 'vibecoding', lessons: [{ number: 1, access: 'free' }, { number: 3, access: 'free' }] },
  { slug: 'ai-cartoons', isTest: true, lessons: [{ number: 1, access: 'free' }] },
  { slug: 'another-course', lessons: [{ number: 7, access: 'paid' }] },
].map((course) => ({
  ...course, id: `id-${course.slug}`, title: course.slug, description: 'Course description',
  published: true, access: 'paid', isTest: course.isTest ?? false,
  lessons: course.lessons.map((lesson) => ({
    ...lesson, id: `lesson-${lesson.number}`, courseId: `id-${course.slug}`,
    title: `Lesson ${lesson.number}`, description: 'Lesson description', published: true,
    materials: 'Lesson text',
  })),
})) as CourseWithLessons[];

const publishedLessons = catalog.flatMap((course) => course.lessons.map((lesson) => ({ course, lesson })));

beforeEach(() => {
  vi.mocked(getPublishedCoursesWithLessons).mockResolvedValue(catalog);
  vi.mocked(resolveLesson).mockImplementation(async (slug, number) => {
    const found = publishedLessons.find(({ course, lesson }) =>
      [course.slug, course.id].includes(slug) && [String(lesson.number), lesson.id].includes(number));
    return found ? { ...found, number: found.lesson.number, publishedAt: '2026-11-12T00:00:00Z' } : null;
  });
});

function metadataFor(path: string) {
  const url = new URL(path, 'https://gelato.education');
  const [, , courseSlug, , lessonNumber] = url.pathname.split('/');
  const props = {
    params: Promise.resolve({ courseSlug, lessonNumber }),
    searchParams: Promise.resolve(Object.fromEntries(url.searchParams)),
  };
  return generateMetadata(props);
}

describe('published lesson canonical', () => {
  it.each(publishedLessons)('$course.slug/$lesson.number: self-canonical with and without campaign query', async ({ course, lesson }) => {
    const path = `/courses/${course.slug}/lessons/${lesson.number}`;
    for (const query of ['', '?from=course_landing']) {
      const metadata = await metadataFor(path + query);
      expect(metadata.alternates?.canonical).toBe(`https://gelato.education${path}`);
    }
  });

  it('uses the resolved slug and number for a legacy document URL', async () => {
    const metadata = await metadataFor('/courses/id-claude-code-agents/lessons/lesson-1?from=course_landing');
    expect(metadata.alternates?.canonical).toBe('https://gelato.education/courses/claude-code-agents/lessons/1');
  });

  it.each([
    ['claude-code', '1'], ['claude-code-agents', '999'], ['missing', '1'],
  ])('%s/%s: missing or unpublished lesson remains a 404', async (courseSlug, lessonNumber) => {
    const params = Promise.resolve({ courseSlug, lessonNumber });
    await expect(LessonLayout({ params, children: 'lesson' })).rejects.toMatchObject({
      digest: expect.stringContaining('NEXT_HTTP_ERROR_FALLBACK;404'),
    });
    expect((await generateMetadata({ params })).alternates).toBeUndefined();
  });
});

// #2604: без своих openGraph/twitter урок наследует карточку сайта из корневого layout
describe('lesson share card', () => {
  const freeLessons = publishedLessons.filter(({ lesson }) => lesson.access === 'free');
  const withSeo = freeLessons.filter(({ course, lesson }) => getLessonSeoContent(course.slug!, lesson.number));
  const withoutSeo = freeLessons.filter((item) => !withSeo.includes(item));

  it('covers free lessons both with and without SEO content', () => {
    expect(withSeo.length).toBeGreaterThan(0);
    expect(withoutSeo.length).toBeGreaterThan(0);
  });

  it.each(withoutSeo)('$course.slug/$lesson.number: free lesson without SEO content gets its own card and keeps the site image', async ({ course, lesson }) => {
    const path = `/courses/${course.slug}/lessons/${lesson.number}`;
    const metadata = await metadataFor(path);
    const title = `${lesson.title} — ${course.title}`;
    expect(metadata).toMatchObject({ title, description: 'Lesson description' });
    expect(metadata.openGraph).toMatchObject({
      title, description: 'Lesson description', url: `https://gelato.education${path}`,
      siteName: 'GELATO', locale: 'ru_RU',
      images: [{ url: 'https://gelato.education/og-gelato.png', width: 1200, height: 630 }],
    });
    expect(metadata.twitter).toMatchObject({
      card: 'summary_large_image', title, description: 'Lesson description',
      images: ['https://gelato.education/og-gelato.png'],
    });
  });

  it.each(withSeo)('$course.slug/$lesson.number: free lesson with SEO content keeps its card', async ({ course, lesson }) => {
    const previewImageUrl = 'https://example.com/preview.webp';
    vi.mocked(resolveLesson).mockResolvedValue({
      course, lesson: { ...lesson, previewImageUrl }, number: lesson.number, publishedAt: '2026-11-12T00:00:00Z',
    });
    const path = `/courses/${course.slug}/lessons/${lesson.number}`;
    const { seoTitle: title, seoDescription: description, h1 } = getLessonSeoContent(course.slug!, lesson.number)!;
    const metadata = await metadataFor(path);
    expect(metadata).toMatchObject({ title, description });
    expect(metadata.openGraph).toEqual({
      type: 'video.other', url: `https://gelato.education${path}`, title, description,
      images: [{ url: previewImageUrl, alt: h1 }],
    });
    expect(metadata.twitter).toEqual({
      card: 'summary_large_image', title, description, images: [previewImageUrl],
    });
  });

  it.each(publishedLessons)('$course.slug/$lesson.number: a closed lesson never exposes its materials', async ({ course, lesson }) => {
    vi.mocked(resolveLesson).mockResolvedValue({
      course, lesson: { ...lesson, access: 'paid', materials: 'SECRET-MATERIALS' },
      number: lesson.number, publishedAt: '2026-11-12T00:00:00Z',
    });
    const metadata = await metadataFor(`/courses/${course.slug}/lessons/${lesson.number}`);
    expect(metadata.title).toBe(`${lesson.title} — ${course.title}`);
    expect(JSON.stringify(metadata)).not.toContain('SECRET-MATERIALS');
    expect(metadata.openGraph).toBeUndefined();
    expect(metadata.twitter).toBeUndefined();
  });
});

describe('public lesson sitemap', () => {
  it('includes free lessons from every active course, preserving published numbers', async () => {
    const urls = (await sitemap()).map((entry) => entry.url).filter((url) => url.includes('/lessons/'));
    expect(urls.sort()).toEqual([
      'https://gelato.education/courses/claude-code/lessons/2',
      'https://gelato.education/courses/claude-code-agents/lessons/1',
      'https://gelato.education/courses/vibecoding/lessons/1',
      'https://gelato.education/courses/vibecoding/lessons/3',
    ].sort());
    for (const url of urls) {
      expect((await metadataFor(url)).alternates?.canonical).toBe(url);
    }
  });

  it('excludes paid lessons and waitlist lessons even when marked free', async () => {
    const urls = (await sitemap()).map((entry) => entry.url);
    expect(urls).not.toContain('https://gelato.education/courses/claude-code/lessons/5');
    expect(urls).not.toContain('https://gelato.education/courses/claude-code-agents/lessons/2');
    expect(urls).not.toContain('https://gelato.education/courses/ai-cartoons/lessons/1');
  });

  // #2544: открытый урок без текста не идёт в карту, пока текст не появится
  describe('free lesson text', () => {
    const url = 'https://gelato.education/courses/vibecoding/lessons/1';

    function catalogWithMaterials(materials: string | undefined) {
      return catalog.map((course) => course.slug !== 'vibecoding' ? course : {
        ...course,
        lessons: course.lessons.map((lesson) => lesson.number === 1 ? { ...lesson, materials } : lesson),
      }) as CourseWithLessons[];
    }

    function mockLesson(materials: string | undefined) {
      const course = catalogWithMaterials(materials).find((item) => item.slug === 'vibecoding')!;
      vi.mocked(resolveLesson).mockResolvedValue({
        course, lesson: course.lessons[0], number: 1, publishedAt: '2026-11-12T00:00:00Z',
      });
    }

    const sitemapUrls = async () => (await sitemap()).map((entry) => entry.url);

    it.each([['empty', ''], ['blank', ' \n '], ['missing', undefined]])(
      'excludes only the lesson whose text is %s', async (_, materials) => {
        const before = await sitemapUrls();
        expect(before).toContain(url);
        vi.mocked(getPublishedCoursesWithLessons).mockResolvedValue(catalogWithMaterials(materials));
        mockLesson(materials);
        expect(await sitemapUrls()).toEqual(before.filter((item) => item !== url));
      },
    );

    it('keeps a lesson with text and returns it as soon as the text appears', async () => {
      expect(await sitemapUrls()).toContain(url);
      // каталог в кэше ещё пустой, а страница урока текст уже отдаёт
      vi.mocked(getPublishedCoursesWithLessons).mockResolvedValue(catalogWithMaterials(''));
      mockLesson('Lesson text');
      expect(await sitemapUrls()).toContain(url);
    });

    it('keeps the lesson when its data cannot be read', async () => {
      const log = vi.spyOn(console, 'error').mockImplementation(() => {});
      vi.mocked(getPublishedCoursesWithLessons).mockResolvedValue(catalogWithMaterials(''));
      vi.mocked(resolveLesson).mockRejectedValue(new Error('Firestore unavailable'));
      expect(await sitemapUrls()).toContain(url);
      expect(log).toHaveBeenCalled();
      log.mockRestore();
    });
  });
});
