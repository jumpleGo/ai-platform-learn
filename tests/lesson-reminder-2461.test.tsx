import { chromium, expect as dom, type Page } from '@playwright/test';
import { build } from 'esbuild';
import postcss from 'postcss';
import tailwind from '@tailwindcss/postcss';
import { readFile } from 'node:fs/promises';
import { Children, isValidElement, type ReactElement, type ReactNode } from 'react';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import LessonPage from '@/app/(app)/courses/[courseSlug]/lessons/[lessonNumber]/page';
import { CompleteLessonButton } from '@/components/complete-lesson-button';
import { NextLessonLink } from '@/components/next-lesson-link';
import { getPublishedCoursesWithLessons, resolveLesson, type CourseWithLessons } from '@/lib/db/courses';
import { getCompletedLessonIds } from '@/lib/db/progress';
import { getSubscription } from '@/lib/db/subscriptions';
import { buildLessonReminder } from '@/lib/lesson-reminder';
import { getSession } from '@/lib/session';

vi.mock('next/headers', () => ({ cookies: async () => new Map() }));
vi.mock('@/lib/db/courses', () => ({ getPublishedCoursesWithLessons: vi.fn(), resolveLesson: vi.fn() }));
vi.mock('@/lib/session', () => ({ getSession: vi.fn() }));
vi.mock('@/lib/db/subscriptions', () => ({ getSubscription: vi.fn() }));
vi.mock('@/lib/db/progress', () => ({
  getCompletedLessonIds: vi.fn(), getStudyStreak: async () => 0,
  markLessonCompleted: vi.fn(), recordDailyActivity: vi.fn(),
}));
vi.mock('@/lib/db/stats', () => ({ recordLessonView: vi.fn() }));
vi.mock('@/lib/analytics/posthog', () => ({ default: { __loaded: true, capture: vi.fn() } }));

const unfold = (ics: string) => ics.replaceAll('\r\n ', '').split('\r\n');
const value = (ics: string, name: string) =>
  unfold(ics).find(line => line.startsWith(`${name}:`))?.slice(name.length + 1);

describe('calendar file', () => {
  const path = '/courses/course-test/lessons/2';
  const now = new Date(2026, 4, 12, 9, 5, 7);

  it('describes a 15-minute floating event with an alarm and the full lesson address', () => {
    const ics = buildLessonReminder({ title: 'Урок 2', path }, now);
    const lines = unfold(ics);
    expect(lines.filter(line => /^(BEGIN|END):/.test(line))).toEqual([
      'BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'BEGIN:VALARM', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR',
    ]);
    expect(value(ics, 'VERSION')).toBe('2.0');
    expect(value(ics, 'PRODID')).toBeTruthy();
    expect(value(ics, 'DTSTART')).toBe('20260513T090507');
    expect(value(ics, 'DTEND')).toBe('20260513T092007');
    expect(value(ics, 'DTSTAMP')).toBe(`${now.toISOString().slice(0, 19).replace(/[-:]/g, '')}Z`);
    expect(value(ics, 'UID')).toMatch(/^\S+@gelato\.education$/);
    expect(value(buildLessonReminder({ title: 'Урок 2', path }, now), 'UID')).not.toBe(value(ics, 'UID'));
    expect(value(ics, 'SUMMARY')).toBe('Следующий урок: Урок 2');
    expect(value(ics, 'URL')).toBe(`https://gelato.education${path}`);
    expect(value(ics, 'DESCRIPTION')).toContain(`https://gelato.education${path}`);
    expect(lines).toContain('ACTION:DISPLAY');
    expect(lines).toContain('TRIGGER:PT0S');
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(ics.replaceAll('\r\n', '')).not.toMatch(/[\r\n]/);
  });

  it('escapes special characters in the title', () => {
    const ics = buildLessonReminder({ title: 'Чат, код; путь C:\\tmp\nи\r\nитог', path }, now);
    expect(value(ics, 'SUMMARY')).toBe('Следующий урок: Чат\\, код\\; путь C:\\\\tmp\\nи\\nитог');
  });

  it('folds long lines at 75 bytes without splitting characters', () => {
    // Shifting by one ASCII byte puts the limit both between and inside two-byte letters.
    for (const prefix of ['', 'a', 'ab']) {
      const title = `${prefix}${'Собираем первого помощника 🍦 и подключаем его к рабочим задачам '.repeat(4)}`;
      const ics = buildLessonReminder({ title, path }, now);
      const raw = ics.split('\r\n');
      expect(raw.filter(line => line.startsWith(' ')).length).toBeGreaterThan(4);
      for (const line of raw) {
        const bytes = Buffer.from(line);
        expect(bytes.length).toBeLessThanOrEqual(75);
        expect(line.isWellFormed()).toBe(true);
      }
      expect(value(ics, 'SUMMARY')).toBe(`Следующий урок: ${title}`);
    }
  });

  it.each([
    [new Date(2026, 0, 31, 23, 50, 0), '20260201T235000', '20260202T000500'],
    [new Date(2028, 1, 28, 8, 0, 0), '20280229T080000', '20280229T081500'],
    [new Date(2026, 11, 31, 19, 30, 0), '20270101T193000', '20270101T194500'],
  ])('crosses month and year boundaries from %s', (date, start, end) => {
    const ics = buildLessonReminder({ title: 'Урок', path }, date);
    expect(value(ics, 'DTSTART')).toBe(start);
    expect(value(ics, 'DTEND')).toBe(end);
  });
});

describe('lesson page passes the same next lesson as its own link', () => {
  const course: CourseWithLessons = {
    id: 'course-test', slug: 'course-slug', title: 'Курс', description: '',
    access: 'paid', published: true, isTest: false, coverUrl: null, order: 0,
    testToastMessage: null, testLandingHtml: null, showBadge: false, badgeText: null,
    highlightBackground: false, clickCount: 0,
    lessons: [1, 2, 3].map(number => ({
      id: `lesson-${number}`, courseId: 'course-test', number, title: `Урок ${number}`,
      description: '', access: 'free', published: true, videoEmbedUrl: '', durationSec: 60,
      order: number, views: 0, materials: '', previewImageUrl: null,
      marketingVariants: [], relatedVariants: [], coverCaption: null,
      hideHeader: false, hideFooter: false, hideBackLink: false, hideLessonsNav: false,
      marketingHtml: null, relatedHtml: null,
    })),
  };

  beforeEach(() => {
    vi.mocked(getSession).mockResolvedValue({ uid: 'user-2461' } as Awaited<ReturnType<typeof getSession>>);
    vi.mocked(getPublishedCoursesWithLessons).mockResolvedValue([course]);
    vi.mocked(getSubscription).mockResolvedValue(null);
  });

  function find<P>(node: ReactNode, type: (props: P) => ReactNode): ReactElement<P> | undefined {
    let found: ReactElement<P> | undefined;
    Children.forEach(node, child => {
      if (found || !isValidElement<{ children?: ReactNode }>(child)) return;
      found = child.type === type ? child as unknown as ReactElement<P> : find(child.props.children, type);
    });
    return found;
  }

  async function open(number: number, completed: string[]) {
    vi.mocked(getCompletedLessonIds).mockResolvedValue(new Set(completed));
    vi.mocked(resolveLesson).mockResolvedValue({
      course, lesson: course.lessons[number - 1], number, publishedAt: '2026-11-16T00:00:00Z',
    });
    const page = await LessonPage({
      params: Promise.resolve({ courseSlug: 'course-slug', lessonNumber: String(number) }),
      searchParams: Promise.resolve({}),
    });
    return { button: find(page, CompleteLessonButton)?.props, link: find(page, NextLessonLink)?.props };
  }

  it('passes the title and the address of the following lesson', async () => {
    const { button, link } = await open(1, ['lesson-1']);
    expect(link?.toLesson).toBe(2);
    expect(button?.nextLesson).toEqual({ title: 'Урок 2', path: '/courses/course-slug/lessons/2' });
  });

  it('passes the first uncompleted lesson of a started course', async () => {
    vi.mocked(getSubscription).mockResolvedValue({
      status: 'active', startsAt: 0, expiresAt: null,
    } as Awaited<ReturnType<typeof getSubscription>>);
    const { button, link } = await open(3, ['lesson-1', 'lesson-3']);
    expect(link?.toLesson).toBe(2);
    expect(button?.nextLesson).toEqual({ title: 'Урок 2', path: '/courses/course-slug/lessons/2' });
  });

  it('passes nothing when the page has no next lesson link', async () => {
    const { button, link } = await open(3, ['lesson-3']);
    expect(link).toBeUndefined();
    expect(button?.completed).toBe(true);
    expect(button?.nextLesson).toBeUndefined();
  });
});

type Props = Parameters<typeof CompleteLessonButton>[0];
type ReminderWindow = {
  mount: (props: Props) => void;
  finishCompletion: () => void;
  requireLogin: () => void;
  failCompletion: () => void;
  events: [string, Record<string, unknown>][];
  created: string[];
  revoked: string[];
};
const nextLesson = { title: 'Чат, код и агенты', path: '/courses/course-test/lessons/2' };
const initial: Props = {
  courseId: 'course-test', lessonId: 'lesson-1', path: '/courses/course-test/lessons/1',
  completed: false, streakDays: 0, hasNextLesson: true, nextLesson,
};
const ids = { courseId: 'course-test', lessonId: 'lesson-1' };

describe.each([320, 1280])('reminder button at viewport width %s', width => {
  let browser: Awaited<ReturnType<typeof chromium.launch>>;
  let app: string;
  let css: string;
  let page: Page;

  beforeAll(async () => {
    const bundle = await build({
      bundle: true, write: false, format: 'iife', platform: 'browser', jsx: 'automatic',
      define: { 'process.env.NODE_ENV': '"development"', 'process.env': '{}' },
      plugins: [{ name: 'isolated-reminder-boundaries', setup(builder) {
        builder.onResolve({ filter: /^@\/app\/.*\/actions$/ }, args => ({ path: args.path, namespace: 'action' }));
        builder.onLoad({ filter: /.*/, namespace: 'action' }, () => ({
          contents: 'export const completeLesson = () => window.completeAction();',
        }));
        builder.onResolve({ filter: /^@\/lib\/analytics\/track-client$/ }, args => ({ path: args.path, namespace: 'track' }));
        builder.onLoad({ filter: /.*/, namespace: 'track' }, () => ({
          contents: 'export const track = (event, props) => window.events.push([event, props]);',
        }));
      } }],
      // StrictMode repeats effects on mount: the shown event must still be sent once.
      stdin: { resolveDir: process.cwd(), loader: 'tsx', contents: `
        import React, { StrictMode } from 'react';
        import { createRoot } from 'react-dom/client';
        import { flushSync } from 'react-dom';
        import { Toaster } from 'sonner';
        import { CompleteLessonButton } from './src/components/complete-lesson-button';
        const root = createRoot(document.getElementById('root'));
        createRoot(document.body.appendChild(document.createElement('div'))).render(<Toaster />);
        let props, resolveAction, rejectAction;
        window.events = [];
        window.created = [];
        window.revoked = [];
        const create = URL.createObjectURL, revoke = URL.revokeObjectURL;
        URL.createObjectURL = blob => { const url = create.call(URL, blob); window.created.push(url); return url; };
        URL.revokeObjectURL = url => { window.revoked.push(url); revoke.call(URL, url); };
        window.mount = next => {
          props = next;
          flushSync(() => root.render(<StrictMode><CompleteLessonButton key={props.lessonId} {...props} /></StrictMode>));
        };
        window.completeAction = () => new Promise((resolve, reject) => { resolveAction = resolve; rejectAction = reject; });
        window.finishCompletion = () => { window.mount({ ...props, completed: true }); resolveAction(); };
        window.requireLogin = () => resolveAction({ needLogin: true });
        window.failCompletion = () => rejectAction(new Error('failed'));
      ` },
    });
    app = bundle.outputFiles[0].text;
    css = (await postcss([tailwind()]).process(await readFile('src/app/globals.css', 'utf8'), {
      from: 'src/app/globals.css',
    })).css;
    browser = await chromium.launch({ channel: 'chromium' });
  }, 30_000);

  beforeEach(async () => {
    // It is already the 1st of January in Vladivostok, but still the 31st of December in UTC.
    page = await browser.newPage({ viewport: { width, height: 844 }, timezoneId: 'Asia/Vladivostok' });
    page.setDefaultTimeout(4000);
    await page.clock.install({ time: new Date('2026-12-31T20:30:00Z') });
    await page.setContent('<!doctype html><html><body style="padding:16px"><div id="root"></div></body></html>');
    await page.addStyleTag({ content: css });
    await page.addScriptTag({ content: app });
  }, 30_000);
  afterEach(async () => { await page?.close(); });
  afterAll(async () => { await browser?.close(); });

  const reminder = () => page.getByRole('button', { name: 'Напомнить завтра', exact: true });
  const complete = () => page.getByRole('button', { name: 'Урок пройден', exact: true });
  const mount = (props: Partial<Props> = {}) =>
    page.evaluate(props => (window as unknown as ReminderWindow).mount(props), { ...initial, ...props });
  const call = (name: 'finishCompletion' | 'requireLogin' | 'failCompletion') =>
    page.evaluate(name => (window as unknown as ReminderWindow)[name](), name);
  const events = () => page.evaluate(() => (window as unknown as ReminderWindow).events);

  it('appears after a successful completion, not before it', async () => {
    await mount();
    await dom(complete()).toBeVisible();
    await dom(reminder()).toHaveCount(0);
    expect(await events()).toEqual([]);
    await complete().click();
    await dom(reminder()).toHaveCount(0);
    await call('finishCompletion');
    await dom(reminder()).toBeVisible();
    await dom.poll(events).toHaveLength(2);
    expect(await events()).toEqual(expect.arrayContaining([
      ['lesson_completed', ids], ['lesson_reminder_shown', ids],
    ]));
  }, 30_000);

  it('appears for a lesson completed earlier, fits the screen and is tracked once', async () => {
    await mount({ completed: true });
    await dom(reminder()).toBeVisible();
    const hint = page.getByText('Скачается файл. Откройте его, чтобы добавить напоминание в календарь', { exact: true });
    await dom(hint).toBeVisible();
    for (const item of [reminder(), hint]) {
      const box = (await item.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
    }
    expect((await reminder().boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    if (process.env.STUDY_SCREENSHOT_DIR) await page.screenshot({ path: `${process.env.STUDY_SCREENSHOT_DIR}/reminder-${width}.png` });

    await mount({ completed: true, streakDays: 2, nextLesson: { ...nextLesson } });
    await mount({ completed: true, nextLesson: undefined });
    await mount({ completed: true });
    await dom(reminder()).toBeVisible();
    expect(await events()).toEqual([['lesson_reminder_shown', ids]]);
  }, 30_000);

  it('is absent without a next lesson', async () => {
    await mount({ completed: true, hasNextLesson: false, nextLesson: undefined });
    await dom(page.getByText('Пройдено', { exact: true })).toBeVisible();
    await dom(reminder()).toHaveCount(0);
    await dom(page.getByText('Скачается файл', { exact: false })).toHaveCount(0);
    expect(await events()).toEqual([]);
  }, 30_000);

  it('is absent when the login has expired, keeping the login message', async () => {
    await mount();
    await complete().click();
    await call('requireLogin');
    const alert = page.locator('#root').getByRole('alert');
    await dom(alert).toHaveText('Вход истёк, отметка не сохранилась. Войдите и снова откройте этот урок');
    await dom(alert.getByRole('link', { name: 'Войдите', exact: true })).toHaveAttribute('href', '/login');
    await dom(reminder()).toHaveCount(0);
    expect(await events()).toEqual([]);
  }, 30_000);

  it('is absent when the completion was not saved, keeping the error message', async () => {
    await mount();
    await complete().click();
    await call('failCompletion');
    await dom(page.getByText('Не удалось сохранить прогресс', { exact: true })).toBeVisible();
    await dom(reminder()).toHaveCount(0);
    expect(await events()).toEqual([]);
  }, 30_000);

  it('downloads the calendar file, tracks the click and releases the address', async () => {
    await mount({ completed: true });
    const [download] = await Promise.all([page.waitForEvent('download'), reminder().click()]);
    expect(download.suggestedFilename()).toBe('gelato-next-lesson.ics');
    const ics = await readFile(await download.path(), 'utf8');
    expect(value(ics, 'DTSTART')).toMatch(/^20270102T0630\d\d$/);
    expect(value(ics, 'DTSTAMP')).toMatch(/^20261231T2030\d\dZ$/);
    expect(value(ics, 'SUMMARY')).toBe('Следующий урок: Чат\\, код и агенты');
    expect(value(ics, 'URL')).toBe('https://gelato.education/courses/course-test/lessons/2');
    expect(await events()).toEqual([['lesson_reminder_shown', ids], ['lesson_reminder_clicked', ids]]);

    await page.clock.fastForward(60_000);
    const { created, revoked } = await page.evaluate(() => {
      const { created, revoked } = window as unknown as ReminderWindow;
      return { created, revoked };
    });
    expect(created).toHaveLength(1);
    expect(revoked).toEqual(created);
  }, 30_000);
});
