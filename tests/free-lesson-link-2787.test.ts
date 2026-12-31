import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import CourseLandingPage from '@/app/(app)/courses/[courseSlug]/page';
import { RichText } from '@/components/markdown';
import { getCourseLanding } from '@/lib/course-landings';
import { GET as llmsTxt } from '@/app/llms.txt/route';
import { GET as llmsFullTxt } from '@/app/llms-full.txt/route';

// №2787: обещание «Вводный урок открыт без оплаты» нажимается и ведёт на урок 1.
// Рендерим настоящую серверную страницу; БД, сессия и кнопки оплаты заменены.
const { catalog } = vi.hoisted(() => ({
  catalog: [{
    id: 'agents', slug: 'claude-code-agents', title: 'Курс для новичков', description: '',
    published: true, isTest: false, coverUrl: null, order: 1, access: 'paid',
    lessons: [
      { id: 'intro', number: 1, title: 'Введение', description: '', access: 'free', published: true },
      { id: 'setup', number: 2, title: 'Установка', description: '', access: 'paid', published: true },
    ],
  }],
}));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/db/courses', () => ({ getPublishedCoursesWithLessons: async () => catalog }));
vi.mock('@/lib/db/reels', () => ({ listPublishedReels: async () => [] }));
vi.mock('@/lib/session', () => ({ getSession: async () => null }));
vi.mock('@/lib/db/subscriptions', () => ({ getSubscription: vi.fn() }));
vi.mock('@/lib/db/progress', () => ({ getCompletedLessonIds: vi.fn(), getStudyStreak: vi.fn() }));
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock('@/components/payment/course-buy-button', () => ({ CourseBuyButton: () => null }));
vi.mock('@/components/payment/tariff-cards', () => ({ TariffCards: () => null }));
vi.mock('@/components/lead-capture', () => ({ LeadCapture: () => null }));
vi.mock('@/components/experiment-exposure', () => ({ ExperimentExposure: () => null }));

const LESSON = '/courses/claude-code-agents/lessons/1';
const PHRASE = 'Вводный урок открыт без оплаты. Посмотрите, как я объясняю, и решите, ваш ли это формат.';
const RAW_LINK = /\]\(|\[Вводный урок\]/;
// Неразрывные пробелы расставляет сама витрина, для сверки слов они не важны
const plain = (html: string) => html.replace(/<[^>]+>/g, '').replace(/\u00a0/g, ' ');

describe('ссылка на вводный урок на странице claude-code-agents', () => {
  let html = '';
  beforeAll(async () => {
    html = renderToStaticMarkup(await CourseLandingPage({
      params: Promise.resolve({ courseSlug: 'claude-code-agents' }),
      searchParams: Promise.resolve({ exp_agents_landing_blocks: 'control' }),
    }));
  });

  it('слова «Вводный урок» ведут на урок 1, ссылка на урок одна и стоит после тарифов', () => {
    const links = [...html.matchAll(/<a\b[^>]*href="([^"]*\/lessons\/[^"]*)"[^>]*>([\s\S]*?)<\/a>/g)];
    expect(links.map((link) => [link[1], plain(link[2])])).toEqual([[LESSON, 'Вводный урок']]);
    expect(html.indexOf('id="pricing"')).toBeGreaterThan(-1);
    expect(links[0].index).toBeGreaterThan(html.indexOf('id="pricing"'));
  });

  it('видимый текст фразы не изменился', () => {
    const card = getCourseLanding('claude-code-agents')!.why.find((item) => item.title === 'Сначала бесплатно, потом решение')!;
    expect(plain(renderToStaticMarkup(createElement(RichText, { text: card.note })))).toBe(PHRASE);
    expect(plain(html)).toContain(PHRASE);
  });

  it('разметка ссылки не выходит сырыми символами в HTML, JSON-LD и текстовые версии', async () => {
    expect(html).toContain('application/ld+json');
    expect(html).not.toMatch(RAW_LINK);
    for (const route of [llmsTxt, llmsFullTxt]) {
      const text = await (await route()).text();
      expect(text).toContain('/courses/claude-code-agents');
      expect(text).not.toContain('[Вводный урок]');
    }
  });
});
