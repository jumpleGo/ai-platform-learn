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

// С #2276 первый экран один для всех вариантов: товар и кнопка покупки
const BUY = '/courses/claude-code-agents#pricing';
function expectOffer(html: string) {
  expect(html).toContain('Курсы по ИИ для новичков');
  expect(html).toMatch(new RegExp(`<a[^>]*href="${BUY}"[^>]*>Купить курс</a>`));
}

beforeEach(() => {
  catalog.mockReset();
});

describe('Бесплатный урок с первого экрана главной (#2139)', () => {
  it.each(VARIANTS)('ведёт прямо на первый бесплатный урок (%s)', async (variant) => {
    catalog.mockResolvedValue([hub()]);
    const html = await hero(variant);
    const expected = lessonPath('claude-code', 3);
    expect(hrefs(html).filter((href) => href !== BUY)).toEqual([expected]);
    expect(html).toMatch(new RegExp(`<a[^>]*href="${expected}"[^>]*>.*${LINK_TEXT}.*</a>`));
    expectOffer(html);
  });

  it.each(VARIANTS)('без бесплатных уроков ссылки нет, остальное на месте (%s)', async (variant) => {
    for (const courses of [[], [hub('paid')]]) {
      catalog.mockResolvedValue(courses);
      const html = await hero(variant);
      expect(hrefs(html).filter((href) => href !== BUY)).toEqual([]);
      expect(html).not.toContain(LINK_TEXT);
      expectOffer(html);
    }
  });

  it.each(VARIANTS)('сбой каталога не роняет первый экран (%s)', async (variant) => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    catalog.mockRejectedValue(new Error('Firestore недоступен'));
    const html = await hero(variant);
    expect(html).not.toContain(LINK_TEXT);
    expectOffer(html);
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
  });

  it.each(VARIANTS)('ссылка видна до скролла: на первом экране нет скрытых блоков data-reveal (%s)', async (variant) => {
    catalog.mockResolvedValue([hub()]);
    const html = await hero(variant);
    expect(html.indexOf(LINK_TEXT)).toBeGreaterThan(-1);
    // срез hero() кончается внутри открывающего тега следующего блока
    expect(html).not.toContain('data-reveal');
  });

  it('обещание «без регистрации» верно: бесплатный урок открыт гостю', () => {
    expect(isLocked({ access: 'free', courseId: 'hub' }, null, Date.now())).toBe(false);
  });
});
