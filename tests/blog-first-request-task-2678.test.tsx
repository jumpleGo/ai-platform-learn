import { chromium, expect as dom, type BrowserContext, type Page } from '@playwright/test';
import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';
import postcss from 'postcss';
import tailwind from '@tailwindcss/postcss';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { FIRST_REQUEST_OPTIONS } from '@/lib/first-request-task';
import { renderBlogPost } from './fixtures/blog-page';

vi.mock('@/lib/analytics/track-client', () => ({ track: vi.fn() }));

const SLUG = 'kak-ustanovit-chatgpt-na-android';
const LESSON = '/courses/claude-code/lessons/2';
const SHOWN = ['article_task_shown', { slug: SLUG }];
const plain = (html: string) => html.replace(/<[^>]*>/g, '').replace(/ /g, ' ');

describe('место задания', () => {
  it('стоит один раз: после раздела об установке, перед «Следующим шагом»', async () => {
    const html = await renderBlogPost(SLUG);
    expect(html.match(/id="first-request-title"/g)).toHaveLength(1);
    const text = plain(html);
    const order = [
      'Описывайте свою задачу так, как объяснили бы её человеку.',
      'Попробуйте первый запрос', 'Следующий шаг', 'Нужно ли платить за скачивание',
    ].map((part) => text.indexOf(part));
    expect(order).not.toContain(-1);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(html).not.toContain(`href="${LESSON}"`);
    expect(html.match(/data-blog-cta-position=/g)).toHaveLength(2);
  });

  it.each(['kak-ustanovit-chatgpt-na-iphone-i-kompyuter', 'chuzhaya-komanda-dlya-ii'])('нет в статье %s', async (slug) => {
    expect(await renderBlogPost(slug)).not.toContain('first-request');
  });
});

describe('работа задания в браузере', () => {
  const origin = 'https://article.test';
  let browser: Awaited<ReturnType<typeof chromium.launch>>;
  let context: BrowserContext;
  let page: Page;
  let app: string;
  let css: string;
  let events: unknown[][];
  let errors: Error[];

  beforeAll(async () => {
    const bundle = await build({
      bundle: true, write: false, format: 'iife', jsx: 'automatic',
      plugins: [{ name: 'article-boundaries', setup(builder) {
        builder.onResolve({ filter: /^next\/link$|\/track-client$/ }, ({ path }) => ({ path, namespace: 'article' }));
        builder.onLoad({ filter: /.*/, namespace: 'article' }, ({ path }) => ({
          loader: 'tsx', resolveDir: process.cwd(),
          contents: path === 'next/link' ? 'export default props => <a {...props} />;' :
            'export const track = (event, props) => window.sendEvent(event, props);',
        }));
      } }],
      stdin: { resolveDir: process.cwd(), loader: 'tsx', contents: `
        import { createRoot } from 'react-dom/client';
        import { FirstRequestTask } from './src/components/first-request-task';
        createRoot(document.getElementById('root')).render(<FirstRequestTask />);
      ` },
    });
    app = bundle.outputFiles[0].text;
    const cssPath = 'src/app/globals.css';
    css = (await postcss([tailwind()]).process(await readFile(cssPath, 'utf8'), { from: cssPath })).css;
    browser = await chromium.launch();
  }, 30_000);

  beforeEach(async () => {
    events = [];
    errors = [];
    context = await browser.newContext({ viewport: { width: 360, height: 740 } });
    await context.exposeFunction('sendEvent', (...event: unknown[]) => { events.push(event); });
    await context.route('**/*', (route) => {
      const { pathname } = new URL(route.request().url());
      if (pathname === '/app.js') return route.fulfill({ contentType: 'text/javascript', body: app });
      if (pathname === '/style.css') return route.fulfill({ contentType: 'text/css', body: css });
      // Отступ сверху: блок за экраном, пока до него не долистали
      return route.fulfill({ contentType: 'text/html', body: `<!doctype html><html lang="ru"><head>
        <meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/style.css">
        </head><body><div style="height:1500px"></div><main id="root" class="mx-auto max-w-[46rem] px-4 py-10"></main>
        <script src="/app.js"></script></body></html>` });
    });
    page = await context.newPage();
    page.on('pageerror', (error) => errors.push(error));
  });
  afterEach(async () => { await context?.close(); });
  afterAll(async () => { await browser?.close(); });

  const open = async () => {
    await page.goto(`${origin}/blog/${SLUG}`);
    await dom(page.getByRole('radio')).toHaveCount(3);
  };
  const names = () => events.map(([name]) => name);
  const link = () => page.locator(`a[href="${LESSON}"]`);

  it('считает показ, начало и выполнение по одному разу, в том числе после обновления', async () => {
    await open();
    await page.waitForTimeout(200);
    expect(events).toEqual([]);
    await page.getByRole('group', { name: 'С чем вам помочь?' }).scrollIntoViewIfNeeded();
    await dom.poll(() => events).toEqual([SHOWN]);
    await dom(page.getByRole('radio', { checked: true })).toHaveCount(0);
    await dom(page.getByRole('button')).toHaveCount(0);

    const radios = page.getByRole('radio');
    await radios.nth(0).click();
    await radios.nth(0).click();
    await radios.nth(1).click();
    await dom(page.locator('blockquote')).toHaveText(FIRST_REQUEST_OPTIONS[1].prompt);
    const checks = page.getByRole('checkbox');
    await checks.nth(0).check();
    await checks.nth(1).check();
    await dom(link()).toHaveCount(0);
    await checks.nth(2).check();
    await dom(link()).toBeVisible();
    await checks.nth(2).uncheck();
    await checks.nth(2).check();

    const all = [
      SHOWN,
      ['article_task_started', { slug: SLUG, option: 'dinner' }],
      ['article_task_completed', { slug: SLUG, option: 'message' }],
    ];
    await dom.poll(() => events).toEqual(all);

    await page.reload();
    await radios.nth(2).click();
    await dom(link()).toHaveCount(0);
    for (const index of [0, 1, 2]) await checks.nth(index).check();
    await dom(link()).toBeVisible();
    await page.waitForTimeout(200);
    expect(events).toEqual(all);
  }, 60_000);

  it('проходится с клавиатуры: Tab не начинает задание, выбор пробелом начинает', async () => {
    await open();
    await page.keyboard.press('Tab');
    await dom(page.getByRole('radio').first()).toBeFocused();
    await dom.poll(names).toEqual(['article_task_shown']);
    await page.keyboard.press('Space');
    await dom.poll(names).toEqual(['article_task_shown', 'article_task_started']);
    await page.keyboard.press('Tab');
    await dom(page.getByRole('button', { name: 'Скопировать запрос' })).toBeFocused();
    for (let i = 0; i < 3; i++) {
      await page.keyboard.press('Tab');
      await page.keyboard.press('Space');
    }
    await page.keyboard.press('Tab');
    await dom(link()).toBeFocused();
    expect(names()).toEqual(['article_task_shown', 'article_task_started', 'article_task_completed']);
  }, 60_000);

  it('говорит, что делать, и тем, кто ещё не установил приложение, и тем, кто получил ответ', async () => {
    await open();
    const section = page.locator('section');
    await dom(section).toContainText('Когда приложение установлено, дайте ему небольшое дело.');
    await dom(section).not.toContainText('Приложение установлено, и теперь');
    await page.getByRole('radio').first().click();
    const answer = page.getByRole('group', { name: 'Ответ пришёл? Проверьте его' });
    await dom(answer.locator('legend + p')).toHaveText('Отметьте, что получилось.');
  }, 60_000);

  it('копирует запрос без второго события, а смена варианта убирает сообщение о копировании', async () => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin });
    await open();
    await page.getByRole('radio').first().click();
    await page.getByRole('button', { name: 'Скопировать запрос' }).click();
    const message = page.getByText('Запрос скопирован. Откройте приложение ChatGPT, вставьте запрос в новое сообщение и отправьте.');
    await dom(message).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(FIRST_REQUEST_OPTIONS[0].prompt);
    await page.getByRole('button', { name: 'Скопировать запрос' }).click();
    await dom(message).toBeVisible();
    await page.getByRole('radio').nth(1).click();
    await dom(message).toHaveCount(0);
    await page.getByRole('button', { name: 'Скопировать запрос' }).click();
    await dom(message).toBeVisible();
    await page.waitForTimeout(200);
    expect(names()).toEqual(['article_task_shown', 'article_task_started']);
  }, 60_000);

  it('работает без хранилища браузера', async () => {
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('', 'SecurityError'); } });
    });
    await open();
    await page.getByRole('radio').nth(0).click();
    await page.getByRole('radio').nth(1).click();
    for (const index of [0, 1, 2]) await page.getByRole('checkbox').nth(index).check();
    await dom(link()).toBeVisible();
    expect(names()).toEqual(['article_task_shown', 'article_task_started', 'article_task_completed']);
    expect(errors).toEqual([]);
  }, 60_000);

  it.each([360, 390, 1280])('помещается в ширину %i', async (width) => {
    await page.setViewportSize({ width, height: 800 });
    await open();
    await page.getByRole('radio').first().click();
    for (const index of [0, 1, 2]) await page.getByRole('checkbox').nth(index).check();
    await dom(link()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    if (process.env.SHOT_DIR) await page.locator('section').screenshot({ path: `${process.env.SHOT_DIR}/task-${width}.png` });
  }, 60_000);
});
