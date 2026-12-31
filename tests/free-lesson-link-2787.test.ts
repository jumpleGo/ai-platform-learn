import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import CourseLandingPage from '@/app/(app)/courses/[courseSlug]/page';
import { getCourseLanding } from '@/lib/course-landings';

// №2787: обещание открытого вводного урока убрано: открыть урок с этой страницы нельзя (daadd29).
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

const PROMISE = /Сначала бесплатно, потом решение|Вводный урок открыт/;
// Неразрывные пробелы расставляет сама витрина, для сверки слов они не важны
const plain = (html: string) => html.replace(/<[^>]+>/g, '').replace(/\u00a0/g, ' ');

describe('страница claude-code-agents не обещает открытый вводный урок', () => {
  let html = '';
  beforeAll(async () => {
    html = renderToStaticMarkup(await CourseLandingPage({
      params: Promise.resolve({ courseSlug: 'claude-code-agents' }),
      searchParams: Promise.resolve({ exp_agents_landing_blocks: 'control' }),
    }));
  });

  it('карточки с обещанием нет, ссылок на уроки нет', () => {
    expect(plain(html)).not.toMatch(PROMISE);
    expect(html).not.toMatch(/href="[^"]*\/lessons\//);
  });

  it('остальные три карточки на месте и стоят в три колонки', () => {
    const titles = getCourseLanding('claude-code-agents')!.why.map((item) => plain(item.title));
    expect(titles).toEqual(['Объясняю сложное просто', 'Живые разборы вашего проекта', 'Поток из 5 человек']);
    for (const title of titles) expect(plain(html)).toContain(title);
    const grid = html.slice(0, html.indexOf('Мой метод')).match(/<div class="(grid [^"]*)"/g)!.at(-1);
    expect(grid).toBe('<div class="grid grid-cols-1 gap-5 lg:grid-cols-3"');
  });
});
