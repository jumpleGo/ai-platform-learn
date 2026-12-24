import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { CourseWithLessons } from '@/lib/db/courses';
import type { Tariff } from '@/lib/payments/tariffs';
import { lessonPath } from '@/lib/slug';
import SceneHome from '@/app/gelateria/page';

const { catalog, config, tariffs } = vi.hoisted(() => ({ catalog: vi.fn(), config: vi.fn(), tariffs: vi.fn() }));
vi.stubGlobal('React', React);
vi.mock('server-only', () => ({}));
vi.mock('@/lib/db/courses', () => ({ getPublishedCoursesWithLessons: catalog }));
vi.mock('@/lib/payments/tariffs', async (original) => ({
  ...(await original<typeof import('@/lib/payments/tariffs')>()),
  getCoursePaymentConfig: config,
  getTariffsForCourse: tariffs,
}));
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock('@/components/home-variant-analytics', () => ({ HomeVariantAnalytics: () => null }));
vi.mock('@/components/experiment-exposure', () => ({ ExperimentExposure: () => null }));

const COURSE = '/courses/claude-code-agents';
const FREE = lessonPath('claude-code', 3);

// Цены нарочно не из каталога: число на странице может прийти только из тарифа
const TARIFFS = [
  { price: 4321, months: 5, hasSupport: true },
  { price: 1234, months: 3, hasSupport: false },
] as Tariff[];

const HUB = {
  id: 'hub', slug: 'claude-code', title: 'Бесплатные уроки', description: '', published: true,
  isTest: false, coverUrl: null, order: 1, access: 'free',
  lessons: [{ id: 'first', number: 3, courseId: 'hub', title: 'Урок', description: '', published: true, access: 'free' }],
} as unknown as CourseWithLessons;

async function render(query: Record<string, string> = {}) {
  const html = renderToStaticMarkup(await SceneHome({ searchParams: Promise.resolve(query) }));
  return html.replace(/[  ]/g, ' ');
}
// Название тоже не из каталога: на странице оно может взяться только из данных
const TITLE = 'Проверочный курс 2276';
const finaleOf = (html: string) => html.slice(html.indexOf('class="scene-finale"'), html.indexOf('scene-legal'));
const heroOf = (html: string) => html.slice(html.indexOf('scene-copy scene-hero'), html.indexOf('scene-wall-cards'));
const links = (html: string) =>
  [...html.matchAll(/<a\b([^>]*)>(.*?)<\/a>/g)].map(([, attrs, body]) => ({
    href: attrs.match(/href="([^"]*)"/)?.[1],
    text: body.replace(/<[^>]*>/g, ''),
  }));

beforeEach(() => {
  catalog.mockReset().mockResolvedValue([HUB]);
  config.mockReset().mockReturnValue({ courseTitle: TITLE });
  tariffs.mockReset().mockReturnValue(TARIFFS);
});

describe('Главная сразу говорит, что продаёт (#2276)', () => {
  it('гость без варианта теста видит товар, цену и кнопку покупки', async () => {
    const hero = heroOf(await render());
    expect(hero).toMatch(/<h1[^>]*>Курсы по ИИ для новичков<\/h1>/);
    expect(hero).toContain(`>${TITLE}<`);
    expect(hero).toContain('от 1 234 ₽');
    expect(links(hero)).toEqual([
      { href: `${COURSE}#pricing`, text: 'Купить курс' },
      { href: FREE, text: 'Бесплатный урок без регистрации' },
    ]);
    expect(tariffs).toHaveBeenCalledWith('claude-code-agents');
  });

  it('название курса на первом экране и в финале приходит из каталога', async () => {
    const html = await render();
    expect(heroOf(html)).toContain(`>${TITLE}<`);
    expect(finaleOf(html)).toMatch(new RegExp(`<h2[^>]*>${TITLE}</h2>`));
    expect(html).not.toContain('Claude Code с нуля');
    expect(config).toHaveBeenCalledWith('claude-code-agents');
  });

  it.each([
    ['Проверка 2276', 'Курс «Проверка 2276»'],
    ['Курс «Проверка 2276»', 'Курс «Проверка 2276»'],
    ['«Проверка 2276»', '«Проверка 2276»'],
  ])('слово «Курс» и кавычки не удваиваются: %s', async (courseTitle, shown) => {
    config.mockReturnValue({ courseTitle });
    const html = await render();
    expect(heroOf(html)).toContain(`>${shown}<`);
    expect(finaleOf(html)).toContain(`>${shown}<`);
  });

  it.each([
    ['курса нет', null],
    ['названия нет', {}],
    ['название пустое', { courseTitle: ' ' }],
  ])('%s в каталоге: нейтральный текст и кнопка на страницу курса без цены', async (_, value) => {
    config.mockReturnValue(value);
    const html = await render();
    expect(heroOf(html)).toContain('>Курс для новичков<');
    expect(finaleOf(html)).toContain('>Курс для новичков<');
    expect(html).not.toMatch(/₽|«\s*»|undefined|null|scene-price|Claude Code с нуля|Купить курс/);
    expect(links(html).filter(({ text }) => text === 'Посмотреть курс').map(({ href }) => href))
      .toEqual([COURSE, COURSE]);
  });

  it('вариант home_offer страницу не меняет', async () => {
    const plain = await render();
    expect(await render({ exp_home_offer: 'offer' })).toBe(plain);
    expect(await render({ exp_home_offer: 'control' })).toBe(plain);
  });

  it('кнопка покупки повторяется внизу, а поддержка показана со своей ценой', async () => {
    const html = await render();
    expect(links(html).filter(({ text }) => text === 'Купить курс').map(({ href }) => href))
      .toEqual([`${COURSE}#pricing`, `${COURSE}#pricing`]);
    expect(html).toContain('Доступ к урокам на 3 месяца');
    expect(html).toMatch(/Цена с поддержкой — <strong>от 4 321 ₽/);
  });

  it('без тарифа нет пустой цены и мёртвой кнопки', async () => {
    tariffs.mockReturnValue([]);
    const html = await render();
    expect(html).not.toMatch(/₽|Infinity|NaN|undefined|null|scene-price/);
    expect(html).not.toContain('Купить курс');
    expect(html).not.toContain('Доступ к урокам на');
    expect(links(html).filter(({ text }) => text === 'Посмотреть курс').map(({ href }) => href))
      .toEqual([COURSE, COURSE]);
  });

  it('без бесплатного урока нет пустой ссылки', async () => {
    catalog.mockResolvedValue([]);
    const html = await render();
    expect(html).not.toContain('Бесплатный урок без регистрации');
    for (const { href, text } of links(html)) {
      expect(href).toMatch(/^\/[a-z]/);
      expect(text).not.toBe('');
    }
    expect(heroOf(html)).toContain('Купить курс');
  });

  it('атмосферных подписей и лишних кнопок больше нет', async () => {
    const html = await render();
    expect(html).not.toMatch(/[Лл]имон|Buongiorno|Gelateria|дыхание|Загляни сюда|Пройти тест|<button/);
    expect(html.match(/<h1/g)).toHaveLength(1);
  });
});
