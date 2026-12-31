import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import CourseLandingPage from '@/app/(app)/courses/[courseSlug]/page';
import StructuredDataPage from '@/app/@structuredData/[...path]/page';
import { getCourseLanding } from '@/lib/course-landings';
import type { CourseWithLessons } from '@/lib/db/courses';

const { catalog, session, streak } = vi.hoisted(() => ({
  catalog: vi.fn(),
  session: vi.fn().mockResolvedValue(null),
  streak: vi.fn(),
}));
vi.mock('@/lib/db/courses', () => ({ getPublishedCoursesWithLessons: catalog }));
// Настоящие данные лендинга: шпион только показывает, какой счёт уроков передала страница
vi.mock('@/lib/course-landings', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/lib/course-landings')>();
  return { ...original, getCourseLanding: vi.fn(original.getCourseLanding) };
});
vi.mock('@/lib/session', () => ({ getSession: session }));
vi.mock('@/lib/db/subscriptions', () => ({ getSubscription: vi.fn().mockResolvedValue(null) }));
vi.mock('@/lib/db/progress', () => ({
  getCompletedLessonIds: vi.fn().mockResolvedValue(new Set<string>()),
  getStudyStreak: streak,
}));
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }));
// Keep the real landing and schema; isolate external services and payment UI.
vi.mock('@/components/payment/course-buy-button', () => ({ CourseBuyButton: () => null }));
vi.mock('@/components/payment/tariff-cards', () => ({ TariffCards: () => null }));
vi.mock('@/components/lead-capture', () => ({ LeadCapture: () => null }));
vi.mock('@/components/vibe-guest-cta', () => ({ VibeGuestCta: () => null }));
vi.mock('@/components/experiment-exposure', () => ({ ExperimentExposure: () => null }));

function fixture(slug = 'vibecoding', count = 7): CourseWithLessons {
  return {
    id: `document-${slug}`, slug, title: 'Курс', description: 'Практические уроки.',
    published: true, isTest: false, coverUrl: null, order: 1, access: 'paid',
    lessons: [
      ...Array.from({ length: count }, (_, i) => ({
        id: `lesson-${i}`, number: i + 1, title: `Урок ${i + 1}`, description: '',
        access: i === 0 ? 'free' : 'paid', published: true,
      })),
      { id: 'draft', number: 100, title: 'Черновик', published: false, access: 'paid' },
      { id: 'test', number: 101, title: 'Тест', published: true, isTest: true, access: 'paid' },
    ],
  } as CourseWithLessons;
}

const normalize = (text: string) => text.replace(/\s+/gu, ' ').trim();
const visibleText = (html: string) => normalize(html
  .replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, '')
  .replace(/<[^>]*>/g, ''));

async function render(course = fixture()) {
  catalog.mockResolvedValue([course]);
  const html = renderToStaticMarkup(await CourseLandingPage({
    params: Promise.resolve({ courseSlug: course.slug! }),
    searchParams: Promise.resolve({}),
  }));
  return { html, text: visibleText(html) };
}

describe('study streak on the course page', () => {
  const student = { uid: 'study-user' };
  const oneDayHint = 'Один день занятий уже есть. Пройдёте урок и на следующий день после него — будет два дня подряд';

  beforeEach(() => {
    session.mockReset().mockResolvedValue(null);
    streak.mockReset();
  });

  it('does not look up or show a streak for guests', async () => {
    streak.mockResolvedValueOnce(21);
    expect((await render()).text).not.toContain('Вы учитесь');
    expect(streak).not.toHaveBeenCalled();
  });

  it('does not show a one-day streak', async () => {
    session.mockResolvedValueOnce(student);
    streak.mockResolvedValueOnce(1);
    expect((await render()).text).not.toContain('Вы учитесь');
    expect(streak).toHaveBeenCalledWith(student.uid);
  });

  // Серия 1 бывает и после урока сегодня, и после урока вчера — «сегодня» и «завтра» здесь неверны.
  it('explains how a one-day streak grows without claiming when the lesson was', async () => {
    session.mockResolvedValueOnce(student);
    streak.mockResolvedValueOnce(1);
    const { text } = await render();
    expect(text).toContain(oneDayHint);
    expect(oneDayHint).not.toMatch(/сегодня|завтра|вчера/iu);
  });

  it.each([0, 2])('does not show the one-day hint for a %s-day streak', async (days) => {
    session.mockResolvedValueOnce(student);
    streak.mockResolvedValueOnce(days);
    expect((await render()).text).not.toContain('Один день занятий');
  });

  it('does not show the one-day hint to guests', async () => {
    streak.mockResolvedValueOnce(1);
    expect((await render()).text).not.toContain('Один день занятий');
    expect(streak).not.toHaveBeenCalled();
  });

  it.each([
    [2, 'дня'],
    [5, 'дней'],
    [11, 'дней'],
    [21, 'день'],
  ])('shows a %s-day streak with the correct day form', async (days, word) => {
    session.mockResolvedValueOnce(student);
    streak.mockResolvedValueOnce(days);
    expect((await render()).text).toContain(`Вы учитесь ${days} ${word} подряд`);
    expect(streak).toHaveBeenCalledWith(student.uid);
  });

  it('renders without a streak if the activity lookup fails', async () => {
    const error = new Error('Activity read failed');
    const errorLog = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      session.mockResolvedValueOnce(student);
      streak.mockRejectedValueOnce(error);
      const { text } = await render();
      expect(text).toContain('Как и когда открывается доступ к материалам?');
      expect(text).not.toContain('Вы учитесь');
      expect(errorLog).toHaveBeenCalledWith('Failed to read study activity:', error);
    } finally {
      errorLog.mockRestore();
    }
  });
});

// daadd29 убрал число уроков из текста страницы. Счёт по каталогу остался в данных, которые она собирает
async function promise(course: CourseWithLessons) {
  vi.mocked(getCourseLanding).mockClear();
  await render(course);
  const built = vi.mocked(getCourseLanding).mock.results.map(({ value }) => value);
  expect(built).toHaveLength(1);
  return normalize(built[0].format[0].note);
}

describe('honest published lesson count', () => {
  it.each(['vibecoding', 'it-vibecoding'])('%s counts seven published lessons, excluding drafts and tests', async (slug) => {
    expect(await promise(fixture(slug))).toContain('Опубликовано уроков: 7. Новые выходят.');
    const { text } = await render(fixture(slug));
    expect(text).not.toMatch(/17\s+урок|Опубликовано уроков/u);
    expect(text).toContain('В начале потока все участники добавляются в общий чат, а уроки открываются на платформе.');
  });

  it('updates the promise when another lesson is published', async () => {
    const text = await promise(fixture('vibecoding', 8));
    expect(text).toContain('Опубликовано уроков: 8. Новые выходят.');
    expect(text).not.toContain('Опубликовано уроков: 7.');
  });

  it.each([false, true])('does not count unavailable lessons (test course: %s)', async (isTest) => {
    const course = fixture('vibecoding', isTest ? 7 : 0);
    course.isTest = isTest;
    expect(await promise(course)).toContain('Опубликовано уроков: 0. Новые выходят.');
  });

  it('preserves the catalog convention for legacy published lessons', async () => {
    const course = fixture();
    delete (course.lessons[0] as { published?: boolean }).published;
    expect(await promise(course)).toContain('Опубликовано уроков: 7. Новые выходят.');
  });

  it.each([7, 8])('uses the supplied count in format and inclusions, never in facts (%s)', (count) => {
    const landing = getCourseLanding('vibecoding', count)!;
    // Факты первого экрана число уроков больше не называют и от него не зависят
    expect(landing.facts).toEqual(getCourseLanding('vibecoding', count + 1)!.facts);
    expect(JSON.stringify(landing.facts)).not.toMatch(/урок/u);
    expect(normalize(landing.format[0].note)).toContain(`Опубликовано уроков: ${count}.`);
    expect(normalize(landing.price.includes.join(' '))).toContain(`Опубликовано уроков: ${count}.`);
    expect(JSON.stringify(landing)).not.toMatch(/17(?:\s|\\u00a0)*урок/u);
  });
});

describe('course-specific FAQ and structured data', () => {
  it('cartoons has no vibecoding or agents FAQ', async () => {
    const { text } = await render(fixture('ai-cartoons'));
    expect(text).not.toContain('Как проходит обучение: вопросы и ответы');
    expect(text).not.toContain('Курс привязан к Claude Code?');
    expect(text).not.toContain('Что внутри обучения и в каком порядке идём?');
  });

  it('vibecoding keeps its own FAQ', async () => {
    const { text } = await render();
    expect(text).toContain('Как и когда открывается доступ к материалам?');
    expect(text).toContain('Курс привязан к Claude Code?');
  });

  it.each(['vibecoding', 'claude-code-agents', 'ai-cartoons', 'claude-code'])('%s retains valid Course and only its visible FAQ', async (slug) => {
    const { html, text } = await render(fixture(slug));
    const schema = renderToStaticMarkup(await StructuredDataPage({
      params: Promise.resolve({ path: ['courses', slug] }),
    }));
    const nodes = [...(schema + html).matchAll(/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)]
      .flatMap((match) => {
        const data = JSON.parse(match[1]);
        expect(data['@context']).toBe('https://schema.org');
        return data['@graph'] ?? [data];
      });
    const courses = nodes.filter((node) => node['@type'] === 'Course');
    expect(courses).toHaveLength(1);
    expect(courses[0]).toMatchObject({
      name: expect.any(String), description: expect.any(String),
      provider: { '@id': 'https://gelato.education/#organization' },
      hasCourseInstance: { '@type': 'CourseInstance', courseMode: 'online' },
    });
    expect(courses[0].description.length).toBeGreaterThan(0);
    const faqs = nodes.filter((node) => node['@type'] === 'FAQPage');
    expect(faqs).toHaveLength(slug === 'claude-code-agents' ? 1 : 0);
    for (const faq of faqs) {
      expect(faq.mainEntity).toHaveLength(8);
      for (const item of faq.mainEntity) {
        expect(item['@type']).toBe('Question');
        expect(item.acceptedAnswer['@type']).toBe('Answer');
        expect(item.acceptedAnswer.text.length).toBeGreaterThan(0);
        expect(text).toContain(normalize(item.name));
        expect(text).toContain(normalize(item.acceptedAnswer.text));
      }
    }
  });
});
