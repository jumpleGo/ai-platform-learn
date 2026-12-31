import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import CourseLandingPage from '@/app/(app)/courses/[courseSlug]/page';
import { PaymentModalProvider } from '@/components/payment/payment-modal-context';
import { getCourseLanding } from '@/lib/course-landings';
import { QUIZ, pickQuizResult } from '@/lib/quiz';

vi.stubGlobal('React', React);
vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock('next/navigation', () => ({ useRouter: () => ({}), notFound: vi.fn(), permanentRedirect: vi.fn() }));
vi.mock('@/lib/session', () => ({ getSession: async () => null }));
vi.mock('@/lib/db/subscriptions', () => ({ getSubscription: async () => null }));
vi.mock('@/lib/db/progress', () => ({
  getCompletedLessonIds: async () => new Set<string>(), getStudyStreak: async () => 0,
}));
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

const DM = 'https://t.me/rrotatew';
const COURSES = ['vibecoding', 'claude-code-agents', 'ai-cartoons', 'other'];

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
  // Тексты Эмиля из daadd29
  'научимся ограничивать его объём': 'вместе с учеником',
  'Научим нейросеть самой генерировать автопроверки': 'вместе с учеником учат нейросеть',
  'Научим агентов общаться друг с другом': 'вместе с учеником учат агентов',
  'Мы научимся правильно выделять контекст': 'вместе с учеником',
  'Мы научим ИИ писать строго по правилам': 'вместе с учеником учат ИИ',
  'Установим Claude Code, научимся автоматизировать рутинные задачи': 'шаги урока',
  'научимся правильно общаться с ИИ': 'вместе с учеником',
  'обучим нейросеть сохранять ваш стиль': 'вместе с учеником учат нейросеть',
  'подключим внешние сервисы и таблицы': 'шаги урока',
  'научим агента забирать ваши повторяющиеся задачи': 'вместе с учеником учат агента',
  'мы дарим его вам на месяц': 'слова Эмиля о подарке',
  'создаём историю из вашей идеи': 'шаги урока',
  'создаём атмосферу, свет и мир': 'шаги урока',
  'собираем всё вместе и получаем готовый мультфильм': 'шаги урока',
  'Научим ИИ автоматически развивать самого себя': 'вместе с учеником учат ИИ, итог теста',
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
const course = async (slug: string) => render(await CourseLandingPage({
  params: Promise.resolve({ courseSlug: slug }), searchParams: Promise.resolve({}),
}));

describe('на страницах курсов говорит Эмиль #2337', () => {
  it.each(COURSES)('/courses/%s: нет «мы» от лица школы и рассказа об Эмиле со стороны', async (slug) => {
    expect(schoolVoice(await course(slug))).toEqual([]);
  });

  it('тексты, которые гость видит не сразу, тоже от первого лица', () => {
    // Отзывы учеников — их собственные слова
    const landings = COURSES.slice(0, 3).map((slug) => ({ ...getCourseLanding(slug)!, testimonial: null }));
    const results = [[0, 0, 0, 0], [1, 2, 1, 3], [3, 1, 2, 2]].map(pickQuizResult);
    expect(schoolVoice(JSON.stringify([landings, QUIZ, results]))).toEqual([]);
  });

  it('проверка ловит прежние фразы', () => {
    for (const old of ['почему именно мы', 'Мы учим', 'Напишем вам', 'наша команда', 'отвечает автор', 'Эмиль проверяет задания', 'Обучает инженер']) {
      expect(schoolVoice(old), old).not.toEqual([]);
    }
  });

  it.each(['claude-code-agents', 'ai-cartoons'])('%s: блок «почему именно я» рассказывает, кто такой Эмиль', async (slug) => {
    const html = await course(slug);
    const text = plain(html);
    // daadd29: вместо заголовка — фото Эмиля рядом с рассказом
    expect(html).toContain('alt="Эмиль, автор школы GELATO"');
    expect(text).toContain('почему именно я');
    expect(text).toContain('Меня зовут Эмиль. Я инженер, 8 лет в разработке.');
  });

  it.each(COURSES)('/courses/%s: ссылка в личку только без карточек тарифов и после цены', async (slug) => {
    const html = await course(slug);
    // «Оплата из-за рубежа» в карточках тарифов — способ оплаты, а не ссылка «написать»
    const links = [...html.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)]
      .filter(([, href, label]) => href === DM && plain(label).trim() !== 'Оплата из-за рубежа');
    // daadd29: где есть карточки тарифов, баннер «Написать в личку» гостю не показывается
    const hasTariffs = ['vibecoding', 'claude-code-agents'].includes(slug);
    expect(html.includes('Оформить за')).toBe(hasTariffs);
    expect(links.map(([, , label]) => plain(label).trim())).toEqual(hasTariffs ? [] : ['Написать в личку']);
    const lastOffer = Math.max(html.indexOf('id="pricing"'), html.lastIndexOf('Оформить за'));
    expect(lastOffer).toBeGreaterThan(-1);
    for (const link of links) expect(link.index).toBeGreaterThan(lastOffer);
  });
});
