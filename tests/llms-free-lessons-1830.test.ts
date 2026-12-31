import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GET as llms } from '@/app/llms.txt/route';
import { getPublishedCoursesWithLessons, type CourseWithLessons } from '@/lib/db/courses';
import { STANDALONE_FREE_LESSONS, standaloneFreeLessonPath } from '@/lib/free-lessons';

vi.mock('@/lib/db/courses', () => ({ getPublishedCoursesWithLessons: vi.fn() }));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/db/reels', () => ({ listPublishedReels: async () => [] }));

const SITE = 'https://gelato.education';
// #2821: у урока 1 доступ free, но видео ещё нет, поэтому в llms.txt его не обещаем
const VIBECODING_FREE = [1, 3, 4, 5, 6, 7];
const VIBECODING_WITHOUT_VIDEO = 1;
const VIBECODING_LISTED = [3, 4, 5, 6, 7];
const FREE_LINK_RE = /\]\((https:\/\/gelato\.education\/(?:courses\/[a-z0-9-]+\/lessons\/\d+|free\/[a-z0-9-]+))\)/g;
const VIBECODING_LINK_RE = /^https:\/\/gelato\.education\/courses\/vibecoding\/lessons\/\d+$/;

function makeLesson(courseId: string, number: number, access: 'free' | 'paid', title: string) {
  return {
    id: `${courseId}-${number}`,
    courseId,
    number,
    access,
    title,
    description: `Описание урока ${number}`,
    previewImageUrl: null,
    coverCaption: null,
    durationSec: 60,
    views: 0,
    videoEmbedUrl: courseId === 'vibecoding' && number === VIBECODING_WITHOUT_VIDEO
      ? '' : 'https://www.youtube.com/embed/testVideo01',
  };
}

function makeCatalog(vibecodingFree: readonly number[] = VIBECODING_FREE): CourseWithLessons[] {
  const vibecodingFreeSet = new Set(vibecodingFree);
  return [
    {
      id: 'hub', slug: 'claude-code', title: 'Бесплатные видеоуроки', isTest: false,
      lessons: [1, 2, 3, 4, 5].map((number) =>
        makeLesson('hub', number, number === 2 || number === 3 || number === 4 ? 'free' : 'paid',
          `Урок хаба ${number}`)),
    },
    {
      id: 'vibecoding', slug: 'vibecoding', title: 'Вайбкодим с инженерным подходом', isTest: false,
      lessons: [1, 2, 3, 4, 5, 6, 7, 8].map((number) =>
        makeLesson('vibecoding', number, vibecodingFreeSet.has(number) ? 'free' : 'paid',
          `Урок вайбкодинга ${number}`)),
    },
    {
      id: 'agents', slug: 'claude-code-agents', title: 'Claude Code — Свои агенты', isTest: false,
      lessons: [1, 2].map((number) =>
        makeLesson('agents', number, number === 1 ? 'free' : 'paid', `Урок агентов ${number}`)),
    },
    {
      id: 'cartoons', slug: 'ai-cartoons', title: 'ИИ мультики', isTest: false,
      lessons: [1, 2].map((number) => makeLesson('cartoons', number, 'paid', `Урок мультиков ${number}`)),
    },
  ] as CourseWithLessons[];
}

function extractFreeLessonLinks(text: string): string[] {
  return [...text.matchAll(FREE_LINK_RE)].map((match) => match[1]);
}

function expectClosingThreshold(text: string): void {
  const links = extractFreeLessonLinks(text);
  const uniqueLinks = new Set(links);
  const vibecodingLinks = links.filter((url) => VIBECODING_LINK_RE.test(url));

  expect(vibecodingLinks, 'ссылки на бесплатные уроки vibecoding').toHaveLength(5);
  expect(vibecodingLinks.map((url) => Number(url.split('/').pop())).sort((a, b) => a - b))
    .toEqual(VIBECODING_LISTED);
  expect(links, 'дубли ссылок на бесплатные уроки').toHaveLength(uniqueLinks.size);

  const previousLinks = links.filter((url) => !VIBECODING_LINK_RE.test(url));
  const expectedPrevious = [
    `${SITE}/courses/claude-code/lessons/2`,
    `${SITE}/courses/claude-code/lessons/3`,
    `${SITE}/courses/claude-code/lessons/4`,
    `${SITE}/courses/claude-code-agents/lessons/1`,
    ...STANDALONE_FREE_LESSONS
      .filter((lesson) => lesson.published)
      .map((lesson) => `${SITE}${standaloneFreeLessonPath(lesson.slug)}`),
  ];

  expect(expectedPrevious).toHaveLength(15);
  expect(previousLinks).toHaveLength(15);
  for (const url of expectedPrevious) {
    expect(links.filter((link) => link === url), url).toHaveLength(1);
  }
  expect(links).toHaveLength(20);
}

beforeEach(() => {
  vi.mocked(getPublishedCoursesWithLessons).mockReset();
  vi.mocked(getPublishedCoursesWithLessons).mockResolvedValue(makeCatalog());
});

describe('llms.txt: бесплатные уроки vibecoding #1830', () => {
  it('добавляет 5 опубликованных уроков vibecoding без дублей и сохраняет прежние 15 ссылок', async () => {
    const response = await llms();
    const text = await response.text();
    expect(response.status).toBe(200);
    expectClosingThreshold(text);
    expect(text).not.toContain(`${SITE}/courses/vibecoding/lessons/1)`);
    expect(text).not.toContain(`${SITE}/courses/vibecoding/lessons/2`);
    expect(text).not.toContain(`${SITE}/courses/vibecoding/lessons/8`);
    expect(text).not.toContain(`${SITE}/courses/claude-code-agents/lessons/2`);
    expect(text).not.toContain(`${SITE}/courses/ai-cartoons/lessons/1`);
  });

  it('порог закрытия падает, если у vibecoding только 4 бесплатных урока с видео', async () => {
    vi.mocked(getPublishedCoursesWithLessons).mockResolvedValue(makeCatalog([1, 3, 4, 5, 6]));
    const text = await (await llms()).text();
    expect(extractFreeLessonLinks(text).filter((url) => VIBECODING_LINK_RE.test(url))).toHaveLength(4);
    expect(() => expectClosingThreshold(text), 'порог с 5 ссылками должен падать').toThrow(/5/);
  });
});
