import React from 'react';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import HomePage from '@/app/(app)/(home)/page';
import CoursesPage, { metadata as coursesMetadata } from '@/app/(app)/courses/page';
import FaqPage from '@/app/(app)/faq/page';
import FreePage from '@/app/(app)/free/page';
import { GET as llms } from '@/app/llms.txt/route';
import { SiteFooter } from '@/components/site-footer';
import { PaymentModalProvider } from '@/components/payment/payment-modal-context';
import { buildFallbackLanding, getCourseLanding } from '@/lib/course-landings';
import { getCourseLeadParts } from '@/lib/course-lead';
import { TELEGRAM_URL } from '@/lib/free-lessons';
import { FOREIGN_PAYMENT_URL, NAV, TELEGRAM_DM } from '@/lib/site';
import { SITE_JSON_LD } from '@/lib/site-schema';

vi.stubGlobal('React', React);
vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock('@/lib/session', () => ({ getSession: async () => null }));
vi.mock('@/lib/db/progress', () => ({ getStudyStreak: async () => 0 }));
vi.mock('@/lib/db/subscriptions', () => ({ getSubscription: async () => null }));
vi.mock('@/lib/db/reels', () => ({ listPublishedReels: async () => [] }));
vi.mock('@/lib/db/courses', () => ({
  // Один открытый урок хаба, иначе блок бесплатных уроков на главной не рисуется
  getPublishedCoursesWithLessons: async () => [{
    id: 'claude-code', slug: 'claude-code', title: 'Уроки', description: '', isTest: false,
    lessons: [{
      id: 'l2', courseId: 'claude-code', number: 2, access: 'free', title: 'Урок', description: 'Описание',
      previewImageUrl: null, coverCaption: null, durationSec: 60, views: 0,
    }],
  }],
}));

const DM = 'https://t.me/rrotatew';
const SRC = fileURLToPath(new URL('../src/', import.meta.url));

// Файлы src, где старый адрес оставлен намеренно: путь → причина. Сейчас таких нет.
const OLD_HANDLE_EXCEPTIONS: Record<string, string> = {};

// «мы» и глаголы от лица школы. «Разберёмся вместе» и шаги урока сюда не входят:
// там «мы» — это ты и я вместе.
const SCHOOL_WE =
  /(?<![а-яё])(мы|нас|нам|нами|наш(а|е|и|его|ей|ему|им|их|у|ими|ем)?|научим|покажем|учим|отвечаем|ответим|пришл[её]м|подбер[её]м|обучаем|возвращаем|верн[её]м|проверим|собрали|расскажем|скажем|вед[её]м|объясняем|выставим|выда[её]м|работаем)(?![а-яё])/i;

// Тексты Эмиля из daadd29, где «мы» — он вместе с учеником. Любое другое «мы» тест ловит
const TOGETHER = [
  'Научим нейросеть самой генерировать автопроверки',
  'Научим агентов общаться друг с другом',
  'научим агента забирать ваши повторяющиеся задачи',
  'мы дарим его вам на месяц',
];

const plain = (html: string) =>
  html.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;| /g, ' ');

// Компоненты с модалкой оплаты требуют её провайдер
const render = (node: React.ReactNode) =>
  renderToStaticMarkup(React.createElement(PaymentModalProvider, null, node));

describe('Школа говорит голосом Эмиля (#2326)', () => {
  it('в src нет старого аккаунта, кроме явных исключений', () => {
    const found = (readdirSync(SRC, { recursive: true }) as string[])
      .filter((file) => /\.(tsx?|jsx?|json|css|md|html)$/.test(file))
      .filter((file) => /gelato_ai/i.test(readFileSync(SRC + file, 'utf8')));
    expect(found.filter((file) => !(file in OLD_HANDLE_EXCEPTIONS))).toEqual([]);
  });

  it('контактные константы и разметка организации ведут в личку Эмиля', () => {
    expect([TELEGRAM_DM, TELEGRAM_URL, FOREIGN_PAYMENT_URL]).toEqual([DM, DM, DM]);
    expect(SITE_JSON_LD['@graph'][0].sameAs).toEqual([DM]);
  });

  it('в подвале одна ссылка на личку, канала нет', async () => {
    const html = render(await SiteFooter());
    expect(html.split(`href="${DM}"`)).toHaveLength(2);
    expect(plain(html)).toContain('Написать лично: @rrotatew');
    expect(plain(html)).not.toMatch(/канал/i);
  });

  it('llms.txt зовёт написать лично, а не читать анонсы', async () => {
    const line = (await (await llms()).text()).split('\n').find((row) => row.includes('t.me/'));
    expect(line).toContain(`(${DM})`);
    expect(line).toContain('Написать Эмилю');
    expect(line).not.toMatch(/анонс|канал/i);
  });

  it('на главной сказано, что это школа одного человека', async () => {
    expect(plain(render(await HomePage()))).toContain('Это школа одного человека: учу я, Эмиль.');
  });

  it.each<[string, () => Promise<React.ReactNode> | React.ReactNode]>([
    ['главная', () => HomePage()],
    ['/courses', () => CoursesPage()],
    ['/free', () => FreePage({})],
    ['/faq', () => FaqPage()],
    ['подвал', () => SiteFooter()],
  ])('%s не говорит от лица «мы»', async (_name, page) => {
    expect(plain(render(await page())).match(SCHOOL_WE)?.[0]).toBeUndefined();
  });

  it('меню, описание витрины и тексты курсов не говорят от лица «мы»', () => {
    let texts = JSON.stringify([
      NAV,
      coursesMetadata.description,
      ['vibecoding', 'claude-code-agents', 'ai-cartoons'].map((slug) => {
        // отзывы учеников — их собственные слова
        const { testimonial: _quotes, ...landing } = getCourseLanding(slug)!;
        return [landing, getCourseLeadParts(slug)];
      }),
      buildFallbackLanding({ title: 'Курс', description: '', isTest: true }, []),
    ]);
    texts = texts.replace(/\u00a0/g, ' ').replaceAll('**', '');
    for (const phrase of TOGETHER) {
      expect(texts, phrase).toContain(phrase);
      texts = texts.replaceAll(phrase, ' ');
    }
    expect(texts.match(SCHOOL_WE)?.[0]).toBeUndefined();
  });
});
