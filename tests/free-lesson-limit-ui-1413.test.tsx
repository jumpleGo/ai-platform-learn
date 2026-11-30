import { chromium, expect as dom, type Browser } from '@playwright/test';
import tailwind from '@tailwindcss/postcss';
import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';
import postcss from 'postcss';
import { afterAll, beforeAll, expect, it } from 'vitest';

const origin = 'https://limits.lesson.test';
const lessonPath = '/courses/claude-code/lessons/3';
const course = {
  id: 'test-course', slug: 'claude-code', title: 'Claude Code', access: 'paid', published: true, isTest: false,
  lessons: [2, 3, 4].map(number => ({
    id: `test-lesson-${number}`, courseId: 'test-course', number, title: `Урок ${number}`, access: 'free',
    published: true, videoEmbedUrl: '/fixture-video', durationSec: 60, views: 0, materials: 'Конспект урока',
    previewImageUrl: null, marketingVariants: [], relatedVariants: [], hideLessonsNav: false,
  })),
};
const mocks: Record<string, string> = {
  '@/lib/db/courses': `
    const course = ${JSON.stringify(course)};
    export async function getPublishedCoursesWithLessons() { return [course]; }
    export async function resolveLesson(slug, number) {
      const lesson = course.lessons.find(item => String(item.number) === number);
      return slug === course.slug && lesson ? { course, lesson, number: lesson.number, publishedAt: '2026-11-29' } : null;
    }
  `,
  '@/lib/session': `export async function getSession() {
    return document.cookie.split('; ').includes('lesson_test_session=signed-in') ? { uid: 'student' } : null;
  }`,
  '@/lib/db/subscriptions': 'export async function getSubscription() { return null; }',
  '@/lib/db/progress': `
    export async function getCompletedLessonIds() { return new Set(); }
    export async function getStudyStreak() { return 0; }
    export async function markLessonCompleted() {}
    export async function recordDailyActivity() {}
  `,
  '@/lib/db/stats': 'export async function recordLessonView() {}',
  '@/lib/firebase/client': 'export function clientAuth() { throw new Error("Unexpected fixture auth call"); }',
  'next/headers': 'export async function cookies() { return new Map(); }',
  'next/cache': 'export function revalidatePath() {}',
};
let browser: Browser;
let app: string;
let css: string;

beforeAll(async () => {
  const bundle = await build({
    bundle: true, write: false, format: 'iife', jsx: 'automatic',
    define: { 'process.env': '{}', 'process.env.NODE_ENV': '"production"' },
    plugins: [{ name: 'offline-lesson-boundaries', setup(builder) {
      builder.onResolve({ filter: /.*/ }, ({ path }) => {
        if (Object.hasOwn(mocks, path)) return { path, namespace: 'lesson-fixture' };
        if (/^(firebase(-admin)?|@google-cloud)(\/|$)/.test(path)) {
          return { errors: [{ text: `Unexpected cloud module in offline lesson fixture: ${path}` }] };
        }
      });
      builder.onLoad({ filter: /.*/, namespace: 'lesson-fixture' }, ({ path }) => ({ contents: mocks[path] }));
    } }],
    stdin: { resolveDir: process.cwd(), loader: 'tsx', contents: `
      import { createRoot } from 'react-dom/client';
      import LessonPage from './src/app/(app)/courses/[courseSlug]/lessons/[lessonNumber]/page';
      const [, , courseSlug, , lessonNumber] = location.pathname.split('/');
      LessonPage({ params: Promise.resolve({ courseSlug, lessonNumber }), searchParams: Promise.resolve({}) })
        .then(lesson => createRoot(document.getElementById('root')).render(lesson));
    ` },
  });
  app = bundle.outputFiles[0].text;
  const cssPath = 'src/app/globals.css';
  css = (await postcss([tailwind()]).process(await readFile(cssPath, 'utf8'), { from: cssPath })).css;
  browser = await chromium.launch({ channel: 'chromium' });
}, 30_000);

afterAll(async () => { await browser?.close(); });

it.each([
  { width: 320, signedIn: false },
  { width: 320, signedIn: true },
  { width: 1280, signedIn: false },
  { width: 1280, signedIn: true },
])('урок 3: ширина $width, сессия $signedIn', async ({ width, signedIn }) => {
  const mobile = width < 640;
  const page = await browser.newPage({ viewport: { width, height: 800 }, isMobile: mobile, hasTouch: mobile });
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    if (signedIn) await page.context().addCookies([{ name: 'lesson_test_session', value: 'signed-in', url: origin }]);
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      if (url.pathname === '/app.js') return route.fulfill({ contentType: 'text/javascript', body: app });
      if (url.pathname === '/style.css') return route.fulfill({ contentType: 'text/css', body: css });
      if (url.pathname !== lessonPath && url.pathname !== '/courses/claude-code/lessons/2') return route.abort();
      return route.fulfill({ contentType: 'text/html', body: `<!doctype html><html lang="ru"><head>
        <meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/style.css">
        </head><body><main id="root" class="mx-auto max-w-4xl px-4 py-10"></main><script src="/app.js"></script></body></html>` });
    });
    await page.goto(`${origin}${lessonPath}`);
    await dom(page.getByRole('heading', { name: 'Почему лимиты уходят впустую' })).toBeVisible({ timeout: 2000 });
    expect(await page.locator('#root style').allTextContents()).toEqual(
      expect.arrayContaining([signedIn ? '[data-app-footer]{display:none}' : expect.stringContaining('[data-lessons-nav]')]),
    );
    const exercise = page.getByRole('region', { name: 'Практика: проверьте лимит' });
    const fits = exercise.getByRole('radio', { name: 'Хватит', exact: true });
    const exceeds = exercise.getByRole('radio', { name: 'Не хватит', exact: true });
    const run = exercise.getByRole('button', { name: 'Запустить' });
    const files = exercise.getByRole('combobox', { name: 'Файлов в контексте' });
    const result = exercise.getByRole('status');

    await dom(exercise).toBeVisible({ timeout: 2000 });
    await dom(exercise.getByRole('group')).toContainText('Уложится ли разбор 8 файлов в лимит 600 условных токенов?');
    await dom(run).toBeDisabled();
    await dom(result).toBeEmpty();
    await dom(files).toBeHidden();
    const guess = signedIn ? fits : exceeds;
    await (mobile ? guess.tap() : guess.click());
    await dom(result).toBeEmpty();
    await (mobile ? run.tap() : run.click());
    await dom(result).toContainText('1000 из 600');
    await dom(result).toContainText('лимит превышен');
    await dom(result).toContainText(signedIn ? 'Не угадали' : 'Угадали');
    await run.click();
    await dom(files).toHaveValue('8');
    await files.selectOption('2');
    await run.click();
    await run.click();
    await dom(result).toContainText('400 из 600');
    await dom(result).toContainText('в пределах лимита');
    await dom(result).toHaveCount(1);
    await dom(page.getByRole('link', { name: /Следующий урок/ })).toHaveAttribute('href', '/courses/claude-code/lessons/4');
    expect(await exercise.evaluate(element => element.scrollWidth)).toBeLessThanOrEqual(await exercise.evaluate(element => element.clientWidth));

    await page.reload();
    await dom(exercise).toBeVisible();
    await dom(run).toBeDisabled();
    await dom(fits).not.toBeChecked();
    await dom(exceeds).not.toBeChecked();
    await dom(result).toBeEmpty();
    await dom(files).toBeHidden();

    if (!mobile && !signedIn) {
      await page.goto(`${origin}/courses/claude-code/lessons/2`);
      await dom(page.getByRole('heading', { name: /Что вы поймёте после просмотра/ })).toBeVisible();
      await dom(exercise).toHaveCount(0);
    }
    expect(errors).toEqual([]);
  } finally {
    await page.close();
  }
}, 20_000);
