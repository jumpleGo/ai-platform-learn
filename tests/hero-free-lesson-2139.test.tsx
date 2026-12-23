import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { CourseWithLessons } from '@/lib/db/courses';
import { isLocked } from '@/lib/access';
import { lessonPath } from '@/lib/slug';
import SceneHome from '@/app/gelateria/page';

const { catalog } = vi.hoisted(() => ({ catalog: vi.fn() }));
vi.stubGlobal('React', React);
vi.mock('server-only', () => ({}));
vi.mock('@/lib/db/courses', () => ({ getPublishedCoursesWithLessons: catalog }));
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock('@/components/home-variant-analytics', () => ({ HomeVariantAnalytics: () => null }));
vi.mock('@/components/experiment-exposure', () => ({ ExperimentExposure: () => null }));
vi.mock('@/components/lesson-quiz', () => ({ LessonQuizDialog: () => null }));

const VARIANTS = ['control', 'offer'] as const;
const LINK_TEXT = 'Бесплатный урок без регистрации';

// Первый урок хаба платный, а номер бесплатного — 3: адрес нельзя угадать, только взять из каталога
function hub(access: 'free' | 'paid' = 'free'): CourseWithLessons {
  const lesson = { courseId: 'hub', title: 'Урок', description: '', published: true };
  return {
    id: 'hub', slug: 'claude-code', title: 'Бесплатные уроки', description: '', published: true,
    isTest: false, coverUrl: null, order: 1, access: 'free',
    lessons: [
      { ...lesson, id: 'paid', number: 2, access: 'paid' },
      { ...lesson, id: 'first', number: 3, access },
      { ...lesson, id: 'second', number: 4, access },
    ],
  } as unknown as CourseWithLessons;
}

// Первый экран — от блока scene-hero до карточек на фасаде
async function hero(variant: (typeof VARIANTS)[number]) {
  const html = renderToStaticMarkup(
    await SceneHome({ searchParams: Promise.resolve({ exp_home_offer: variant }) }),
  );
  const start = html.indexOf('scene-copy scene-hero');
  const end = html.indexOf('scene-wall-cards');
  expect(start).toBeGreaterThan(-1);
  expect(end).toBeGreaterThan(start);
  return html.slice(start, end).replaceAll(' ', ' ');
}

const hrefs = (html: string) => [...html.matchAll(/href="([^"]+)"/g)].map(([, href]) => href);

function expectOldContent(html: string, variant: (typeof VARIANTS)[number]) {
  if (variant === 'offer') {
    expect(html).toMatch(/<button[^>]*>.*Пройти тест за минуту.*<\/button>/);
    expect(html).toMatch(/<a href="#courses"[^>]*>.*Курсы.*<\/a>/);
  } else {
    expect(html).toContain('И вот тогда это происходит...');
    expect(html).toContain('Листай дальше');
  }
}

beforeEach(() => {
  catalog.mockReset();
});

describe('Бесплатный урок с первого экрана главной (#2139)', () => {
  it.each(VARIANTS)('ведёт прямо на первый бесплатный урок (%s)', async (variant) => {
    catalog.mockResolvedValue([hub()]);
    const html = await hero(variant);
    const expected = lessonPath('claude-code', 3);
    expect(hrefs(html).filter((href) => href !== '#courses')).toEqual([expected]);
    expect(html).toMatch(new RegExp(`<a[^>]*href="${expected}"[^>]*>.*${LINK_TEXT}.*</a>`));
    expectOldContent(html, variant);
  });

  it.each(VARIANTS)('без бесплатных уроков ссылки нет, остальное на месте (%s)', async (variant) => {
    for (const courses of [[], [hub('paid')]]) {
      catalog.mockResolvedValue(courses);
      const html = await hero(variant);
      expect(hrefs(html).filter((href) => href !== '#courses')).toEqual([]);
      expect(html).not.toContain(LINK_TEXT);
      expectOldContent(html, variant);
    }
  });

  it.each(VARIANTS)('сбой каталога не роняет первый экран (%s)', async (variant) => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    catalog.mockRejectedValue(new Error('Firestore недоступен'));
    const html = await hero(variant);
    expect(html).not.toContain(LINK_TEXT);
    expectOldContent(html, variant);
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
  });

  it.each(VARIANTS)('ссылка видна до скролла: она стоит раньше скрытого блока data-reveal (%s)', async (variant) => {
    catalog.mockResolvedValue([hub()]);
    const html = await hero(variant);
    expect(html.indexOf(LINK_TEXT)).toBeGreaterThan(-1);
    expect(html.indexOf('data-reveal')).toBeGreaterThan(html.indexOf(LINK_TEXT));
  });

  it('обещание «без регистрации» верно: бесплатный урок открыт гостю', () => {
    expect(isLocked({ access: 'free', courseId: 'hub' }, null, Date.now())).toBe(false);
  });
});
