import React from 'react';
import { chromium, type Browser, type Page } from '@playwright/test';
import postcss from 'postcss';
import tailwind from '@tailwindcss/postcss';
import { readFile } from 'node:fs/promises';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import HomePage from '@/app/(app)/(home)/page';
import { StudyStreak } from '@/components/study-streak';

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  getStudyStreak: vi.fn(),
  getSubscription: vi.fn(),
  getPublishedCourses: vi.fn(),
  listPublishedReels: vi.fn(),
}));

vi.stubGlobal('React', React);
vi.mock('server-only', () => ({}));
vi.mock('@/lib/session', () => ({ getSession: mocks.getSession }));
vi.mock('@/lib/db/progress', () => ({ getStudyStreak: mocks.getStudyStreak }));
vi.mock('@/lib/db/courses', () => ({ getPublishedCoursesWithLessons: mocks.getPublishedCourses }));
vi.mock('@/lib/db/subscriptions', () => ({ getSubscription: mocks.getSubscription }));
vi.mock('@/lib/db/reels', () => ({ listPublishedReels: mocks.listPublishedReels }));
vi.mock('@/components/home-variant-analytics', () => ({ HomeVariantAnalytics: () => null }));
vi.mock('@/components/promo-banner', () => ({ PromoBanner: () => null }));
vi.mock('@/components/student-link', () => ({ StudentLink: () => null }));

const normalize = (text: string) => text.replace(/\s+/gu, ' ').trim();
const visibleText = (html: string) => normalize(html
  .replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, '')
  .replace(/<[^>]*>/g, ''));

const student = { uid: 'study-user-1861', email: 'student@example.com' };

let browser: Browser;
let css: string;

beforeAll(async () => {
  css = (await postcss([tailwind()]).process(await readFile('src/app/globals.css', 'utf8'), {
    from: 'src/app/globals.css',
  })).css;
  browser = await chromium.launch({ channel: 'chromium' });
}, 30_000);

afterAll(async () => {
  await browser?.close();
});

beforeEach(() => {
  mocks.getSession.mockReset().mockResolvedValue(null);
  mocks.getStudyStreak.mockReset();
  mocks.getSubscription.mockReset().mockResolvedValue(null);
  mocks.getPublishedCourses.mockReset().mockResolvedValue([]);
  mocks.listPublishedReels.mockReset().mockResolvedValue([]);
});

async function renderHome() {
  const html = renderToStaticMarkup(await HomePage());
  return { html, text: visibleText(html) };
}

describe('StudyStreak', () => {
  it('не показывает серию из одного дня', () => {
    expect(renderToStaticMarkup(<StudyStreak days={1} />)).toBe('');
  });

  it.each([
    [2, 'дня'],
    [5, 'дней'],
    [11, 'дней'],
    [21, 'день'],
  ])('показывает серию %s %s', (days, word) => {
    expect(visibleText(renderToStaticMarkup(<StudyStreak days={days} />)))
      .toBe(`Вы учитесь ${days} ${word} подряд`);
  });
});

describe('серия на первой странице вошедшего', () => {
  it('гость не запрашивает и не видит серию', async () => {
    mocks.getStudyStreak.mockResolvedValueOnce(21);
    const { text } = await renderHome();
    expect(text).not.toContain('Вы учитесь');
    expect(mocks.getStudyStreak).not.toHaveBeenCalled();
  });

  it('вошедший при серии 1 не видит серию, но запрос выполняется', async () => {
    mocks.getSession.mockResolvedValueOnce(student);
    mocks.getStudyStreak.mockResolvedValueOnce(1);
    const { text } = await renderHome();
    expect(text).not.toContain('Вы учитесь');
    expect(mocks.getStudyStreak).toHaveBeenCalledWith(student.uid);
  });

  it.each([
    [2, 'дня'],
    [5, 'дней'],
    [11, 'дней'],
    [21, 'день'],
  ])('вошедший видит серию %s %s сразу на главной', async (days, word) => {
    mocks.getSession.mockResolvedValueOnce(student);
    mocks.getStudyStreak.mockResolvedValueOnce(days);
    const { text } = await renderHome();
    expect(text).toContain(`Вы учитесь ${days} ${word} подряд`);
    expect(mocks.getStudyStreak).toHaveBeenCalledWith(student.uid);
  });

  it('ошибка чтения серии не ломает главную и не показывает серию', async () => {
    const error = new Error('Activity read failed');
    const errorLog = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      mocks.getSession.mockResolvedValueOnce(student);
      mocks.getStudyStreak.mockRejectedValueOnce(error);
      const { text } = await renderHome();
      expect(text).toContain('Научитесь работать');
      expect(text).not.toContain('Вы учитесь');
      expect(errorLog).toHaveBeenCalledWith('Failed to read study activity:', error);
    } finally {
      errorLog.mockRestore();
    }
  });

  it.each([390, 1280])('на ширине %s гость не видит серию, а вошедший видит её в пределах экрана', async (width) => {
    mocks.getSession.mockResolvedValueOnce(null);
    mocks.getStudyStreak.mockResolvedValueOnce(21);
    const guestHtml = renderToStaticMarkup(await HomePage());

    mocks.getSession.mockResolvedValueOnce(student);
    mocks.getStudyStreak.mockResolvedValueOnce(21);
    const studentHtml = renderToStaticMarkup(await HomePage());

    const page: Page = await browser.newPage({ viewport: { width, height: 844 } });
    try {
      await page.setContent(`<!doctype html><html><head><style>${css}</style></head><body>${guestHtml}</body></html>`);
      expect(await page.getByText('Вы учитесь 21 день подряд', { exact: true }).count()).toBe(0);

      await page.setContent(`<!doctype html><html><head><style>${css}</style></head><body>${studentHtml}</body></html>`);
      const streak = page.getByText('Вы учитесь 21 день подряд', { exact: true });
      expect(await streak.isVisible()).toBe(true);
      const box = await streak.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(width);
      expect(box!.width).toBeGreaterThan(0);
    } finally {
      await page.close();
    }
  });
});
