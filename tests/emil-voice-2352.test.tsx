import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import HomePage from '@/app/(app)/(home)/page';
import CoursesPage from '@/app/(app)/courses/page';
import FaqPage from '@/app/(app)/faq/page';
import FreePage from '@/app/(app)/free/page';
import { SiteFooter } from '@/components/site-footer';
import { PaymentModalProvider } from '@/components/payment/payment-modal-context';

vi.stubGlobal('React', React);
vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock('next/navigation', () => ({ useRouter: () => ({}), notFound: vi.fn(), permanentRedirect: vi.fn() }));
vi.mock('@/lib/session', () => ({ getSession: async () => null }));
vi.mock('@/lib/db/subscriptions', () => ({ getSubscription: async () => null }));
vi.mock('@/lib/db/progress', () => ({
  getCompletedLessonIds: async () => new Set<string>(), getStudyStreak: async () => 0,
}));
vi.mock('@/lib/db/reels', () => ({ listPublishedReels: async () => [] }));
vi.mock('@/lib/db/courses', () => ({
  getPublishedCoursesWithLessons: async () => ['vibecoding', 'claude-code-agents', 'ai-cartoons', 'claude-code', 'other']
    .map((slug, order) => ({
      id: `id-${slug}`, slug, title: `Курс ${slug}`, description: 'Описание', published: true, isTest: false,
      coverUrl: null, order, access: 'paid',
      // Номер 90: у него нет редакторского текста урока, а тексты уроков сюда не входят
      lessons: [1, 90].map((number) => ({
        id: `${slug}-${number}`, courseId: `id-${slug}`, number, title: `Урок ${number}`, description: '',
        access: number === 90 && slug === 'claude-code' ? 'free' : 'paid', published: true, videoEmbedUrl: null,
      })),
    })),
}));
vi.mock('@/lib/analytics/track-client', () => ({ track: vi.fn() }));

// Тест видит и «мы», и глаголы без него: «научим», «ответим», «учимся»
const WE =
  /(?<![а-яё])(?:мы|нас|нам|нами|наш(?:а|е|и|его|ей|ему|им|их|у|ими|ем)?|команд(?:а|ы|е|у|ой)|школа\s+учит|(?:на|об|из)?учим(?:ся)?|покажем|расскажем|объясн(?:им|яем)|отве(?:тим|чаем)|помо(?:жем|гаем)|провер(?:им|яем)|разбер[её]м(?:ся)?|разбираем|собираем|созда[её]м|подключ(?:им|аем)|установим|выполним|находим|делим|разделяем|упаковываем|выстраиваем|начинаем|заканчиваем|вайбкодим|пришл[её]м|напишем|добавим|готовим|подбер[её]м|верн[её]м|вед[её]м|работаем|обновляем)(?![а-яё])/giu;

// Об Эмиле в третьем лице
const THIRD_PERSON = /(?<![а-яё])(?:автор(?:а|у|ом|е|ск[а-яё]+)?|преподаватель|обучает|эмиль\s+(?:\d|проверяет|отвечает|ведёт|учит))(?![а-яё])/giu;

// Разрешённые места: фраза → почему это не голос школы
const EXCEPTIONS: Record<string, string> = {
  // «мы» — Эмиль вместе с учеником на уроке или в разговоре
  'разберёмся вместе': 'вместе с читателем',
  'Вместе находим причину': 'вместе с учеником',
  'Сначала установим Claude Code и выполним первую задачу. Затем научим его помнить правила вашего проекта, подключим нужные инструменты, создадим сайт': 'шаги урока',
  'подключаем ИИ к репозиторию': 'шаги урока',
  'Создаём CLAUDE.md': 'шаги урока',
  'Подключаем TypeScript': 'шаги урока',
  'Упаковываем частые задачи в skills и slash-команды, учимся ставить': 'шаги урока',
  'Выстраиваем пайплайн': 'шаги урока',
  'учимся держать одну задачу в одном чате, дробить большую работу и собираем': 'шаги урока',
  'подключаем только нужные инструменты, улучшаем страницу с помощью дизайн- и animation-skills, планируем': 'шаги урока',
  'разбираем принцип «один проект — один контекст» и команды': 'шаги урока, команды программы',
  'создаём конфигурацию через /init, разделяем постоянные правила и повторяемые команды': 'шаги урока, команды программы',
  'находим подходящий connector, подключаем': 'шаги урока',
  'находим повторяющиеся задачи, делим их на узкие роли и создаём': 'шаги урока',
  'Начинаем с установки и контекста, заканчиваем': 'шаги урока в итоге теста',
  'Вайбкодим как инженер': 'название курса в итоге теста',
  'Готовим лекцию': 'название практикума',
  // Слово «команда» не о школе
  'руковожу командой': 'команда на работе Эмиля',
  'а не команда преподавателей': 'вопрос гостя: команды нет',
  'Разработчик в команде': 'команда посетителя',
  'внедрить ИИ в команду': 'команда заказчика',
  'обучаю команду': 'команда заказчика',
  'Сотрудничество и команды': 'команда заказчика',
  '«команда агентов»': 'агенты',
  'правила, команды': 'команды программы',
  'Ставится одной командой': 'команда в терминале',
  'Skills, команды': 'команды программы',
  'Готовые slash-команды': 'команды программы',
  'повторяющиеся команды': 'команды программы',
  'обучает языку программирования': 'плагин Gelato Student',
  // Слово «автор» не об Эмиле
  'Автор или специалист': 'посетитель',
  'авторские мультфильмы': 'отзыв ученицы',
};

const plain = (text: string) => text
  .replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, '\u0001')
  .replace(/&nbsp;| /g, ' ').replace(/\*\*|`/g, '')
  // Тег внутри фразы не рвёт её: «Создаём <strong>CLAUDE.md</strong>»
  .replace(/\u0001+/g, ' ').replace(/\s+/g, ' ').replace(/ ([.,])/g, '$1');

function schoolVoice(source: string) {
  let text = plain(source);
  for (const phrase of Object.keys(EXCEPTIONS)) text = text.replaceAll(phrase, ' ');
  return [...text.matchAll(WE), ...text.matchAll(THIRD_PERSON)]
    .map((match) => text.slice(Math.max(0, match.index - 40), match.index + 40));
}

const render = (node: React.ReactNode) => renderToStaticMarkup(<PaymentModalProvider>{node}</PaymentModalProvider>);

describe('на главной, витрине, в вопросах и бесплатных материалах говорит Эмиль #2337', () => {
  it.each<[string, () => Promise<string>]>([
    ['/', async () => render(await HomePage())],
    ['/courses', async () => render(await CoursesPage())],
    ['/free', async () => render(await FreePage({}))],
    ['/faq', async () => render(await FaqPage())],
    ['подвал', async () => render(await SiteFooter())],
  ])('%s: нет «мы» от лица школы и рассказа об Эмиле со стороны', async (_path, html) => {
    expect(schoolVoice(await html())).toEqual([]);
  });

  it('проверка ловит прежние фразы', () => {
    for (const old of ['почему именно мы', 'Мы учим', 'Напишем вам', 'наша команда', 'отвечает автор', 'Эмиль проверяет задания', 'Обучает инженер']) {
      expect(schoolVoice(old), old).not.toEqual([]);
    }
  });

  it('Gelato Student подписан: для кого он и что будет после установки', async () => {
    const html = await render(await HomePage());
    const link = html.match(/<a\b[^>]*href="\/student"[^>]*>[\s\S]*?<\/a>/)!;
    expect(plain(link[0])).toContain('Для тех, кто хочет научиться программировать');
    expect(plain(link[0])).toContain('Gelato Student');
    expect(link.index).toBeGreaterThan(html.indexOf('id="pricing"'));
    const note = plain(html.slice(link.index! + link[0].length)).trim();
    expect(note).toMatch(/^Бесплатный набор для ИИ-помощника/);
    expect(note).toContain('вы сможете научиться программировать');
    expect(note).toContain('работает как личный наставник');
  });
});
