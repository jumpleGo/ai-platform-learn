import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { renderToStaticMarkup } from 'react-dom/server';
import HomePage from '@/app/(app)/(home)/page';
import TeamsPage, { metadata } from '@/app/(app)/teams/page';
import sitemap from '@/app/sitemap';
import { PaymentModalProvider } from '@/components/payment/payment-modal-context';
import { SiteFooter } from '@/components/site-footer';
import { TeamsCallButton } from '@/components/teams-call-button';
import { FITSTARS_CASE } from '@/lib/fitstars-case';
import { TELEGRAM_DM } from '@/lib/site';
import { proxy } from '@/proxy';

const { track, caseData } = vi.hoisted(() => ({
  track: vi.fn(),
  caseData: { company: 'FitStars', before: [] as string[], after: [] as string[] },
}));
vi.stubGlobal('React', React);
vi.mock('server-only', () => ({}));
vi.mock('@/lib/session', () => ({ getSession: async () => null }));
vi.mock('@/lib/db/progress', () => ({ getStudyStreak: async () => 0 }));
vi.mock('@/lib/db/subscriptions', () => ({ getSubscription: async () => null }));
vi.mock('@/lib/db/courses', () => ({ getPublishedCoursesWithLessons: async () => [] }));
vi.mock('@/lib/db/reels', () => ({ listPublishedReels: async () => [] }));
vi.mock('@/lib/analytics/track-client', () => ({ track }));
vi.mock('@/components/home-variant-analytics', () => ({ HomeVariantAnalytics: () => null }));
// Настоящие данные не проверяем: когда Эмиль их заполнит, тест не должен падать
vi.mock('@/lib/fitstars-case', () => ({ FITSTARS_CASE: caseData }));

const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/[\s ]+/g, ' ');
const home = async () => renderToStaticMarkup(<PaymentModalProvider>{await HomePage()}</PaymentModalProvider>);

beforeEach(() => {
  track.mockReset();
  Object.assign(caseData, { before: [], after: [] });
});

describe('страница «Для команд» #2770', () => {
  const html = renderToStaticMarkup(<TeamsPage />);
  const text = plain(html);

  it('рассказывает, что входит в работу, и даёт два варианта', () => {
    expect(text).toContain('Настройка агентов под команду');
    expect(text).toContain('Помощь с внедрением');
    expect(text).toContain('Обучение сотрудников');
    expect(text).toContain('Объём обучения обговариваем');

    const [setup, support] = text.split('Два варианта на выбор')[1].split('Настройка и поддержка');
    expect(setup).toContain('Настройка под команду Разовая работа');
    expect(setup).toContain('Готового набора для всех нет');
    expect(setup).toContain('силами своих разработчиков');
    expect(setup).not.toContain('каждый месяц');
    expect(support).toContain('Разовая работа, а потом помощь каждый месяц');
    expect(support).toContain('слежу за агентами');
    expect(support).toContain('чиню, когда ломаются');
    expect(support).toContain('когда выходят новые модели');
    expect(support).toContain('не хотят заниматься этим сами');
  });

  it('вместо цен — индивидуальные условия, без сумм, сроков и процентов', () => {
    expect(text).toContain('Всё обсуждается индивидуально, под каждую команду');
    expect(`${text} ${metadata.title} ${metadata.description}`).not.toMatch(/\d|₽|%|руб|тысяч|гарант|\sот\s/i);
  });

  it('обе кнопки созвона ведут в личку Эмиля', () => {
    const buttons = [...html.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>(.*?)<\/a>/g)]
      .filter((match) => plain(match[2]).trim() === 'Записаться на созвон');
    expect(buttons.map((match) => match[1])).toEqual([TELEGRAM_DM, TELEGRAM_DM]);
  });

  it('нажатие отправляет то же событие, что и другие ссылки в Telegram', () => {
    const [link] = React.Children.toArray(TeamsCallButton({ position: 'teams_hero' }).props.children) as
      React.ReactElement<{ onClick: () => void }>[];
    link.props.onClick();
    expect(track.mock.calls).toEqual([['telegram_click', { cta_position: 'teams_hero' }]]);
  });

  it('есть в карте сайта и подвале, заголовок и описание свои', async () => {
    expect((await sitemap()).map((item) => item.url)).toContain('https://gelato.education/teams');
    expect(renderToStaticMarkup(await SiteFooter())).toMatch(/href="\/teams"[^>]*>Для команд</);
    expect(metadata.alternates?.canonical).toBe('/teams');
    expect(metadata.title).toContain('команд');
    expect(metadata.description).toContain('обучаю сотрудников');
  });
});

describe('главная: блок для команд и место под FitStars #2770', () => {
  it('ссылка на раздел стоит после обучающих блоков', async () => {
    const html = await home();
    expect(html.match(/href="\/teams"/g)).toHaveLength(1);
    const lastForLearners = html.indexOf('Для программистов и');
    expect(lastForLearners).toBeGreaterThan(-1);
    expect(html.indexOf('href="/teams"')).toBeGreaterThan(lastForLearners);
  });

  it.each([
    ['данных нет', [], []],
    ['заполнено только «было»', ['Тестовое «было»'], []],
    ['заполнено только «стало»', [], ['Тестовое «стало»']],
  ])('%s — блока и названия нет в HTML', async (_name, before, after) => {
    Object.assign(caseData, { before, after });
    const html = await home();
    expect(html).not.toMatch(/fitstars/i);
    expect(plain(html)).not.toMatch(/что было|что стало|Тестовое/i);
  });

  it('данные есть — блок появляется сам', async () => {
    Object.assign(caseData, { before: ['Тестовое «было»'], after: ['Тестовое «стало»'] });
    expect(FITSTARS_CASE.before).toHaveLength(1);
    const text = plain(await home());
    expect(text).toMatch(/FitStars: что было → что стало.*Что было.*Тестовое «было».*Что стало.*Тестовое «стало»/);
  });
});

describe('доступ гостя к «Для команд» #2770', () => {
  const visit = (path: string) => proxy(new NextRequest(`https://gelato.education${path}`));

  it('гость открывает /teams без перенаправления на вход', () => {
    const res = visit('/teams');
    expect(res.status).toBe(200);
    expect(res.headers.get('location')).toBeNull();
    expect(res.headers.get('x-middleware-next')).toBe('1');
  });

  // Правило по началу адреса (startsWith) открыло бы и всё, что начинается так же
  it.each(['/teamsabc', '/teams-test', '/teams/abc'])('соседний адрес %s не стал публичным', (path) => {
    const res = visit(path);
    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe('https://gelato.education/login');
  });

  it.each(['/team', '/admin'])('закрытый адрес %s по-прежнему ведёт на вход', (path) => {
    const res = visit(path);
    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe('https://gelato.education/login');
  });
});
