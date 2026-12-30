// Тест-подбор обучения на витрине /courses. Считает баллы по slug курса
// и показывает победителя. Логика чистая — её же удобно проверять тестами.

import { nbspDeep } from '@/lib/typography';

export type QuizScores = Record<string, number>;

export type QuizOption = {
  label: string;
  note: string;
  scores: QuizScores;
};

export type QuizQuestion = {
  id: string;
  question: string;
  options: readonly QuizOption[];
};

const QUESTIONS: readonly QuizQuestion[] = [
  {
    id: 'now',
    question: 'Что у вас есть сейчас?',
    options: [
      {
        label: 'Живой проект с пользователями',
        note: 'что-то уже работает, и трогать это страшно',
        scores: { vibecoding: 3, 'claude-code-agents': 1 },
      },
      {
        label: 'Только идея',
        note: 'хочется собрать первую версию',
        scores: { 'claude-code-agents': 3, vibecoding: 1 },
      },
      {
        label: 'Чужая кодовая база',
        note: 'нужно внедрить ИИ в проект, который писал не я',
        scores: { vibecoding: 3 },
      },
      {
        label: 'Только желание обучаться',
        note: 'зато есть история, которую хочется показать',
        scores: { 'ai-cartoons': 3 },
      },
    ],
  },
  {
    id: 'goal',
    question: 'Что должно получиться в итоге?',
    options: [
      {
        label: 'Стабильный проект',
        note: 'который не падает и постоянно развивается',
        scores: { vibecoding: 3 },
      },
      {
        label: 'Видео и мультики',
        note: 'хочу получить ролик с героями, разными голосами и музыкой',
        scores: { 'ai-cartoons': 4 },
      },
      {
        label: 'Агенты, которые делают рутину',
        note: 'хочу передать нейросети свои задачи',
        scores: { 'claude-code-agents': 4 },
      },
      {
        label: 'Свой сайт в интернете',
        note: 'чтобы нейросеть собрала для меня крутой сайт',
        scores: { 'claude-code-agents': 3, vibecoding: 1 },
      },
    ],
  },
  {
    id: 'code',
    question: 'Как вы относитесь к коду?',
    options: [
      {
        label: 'Пишу код — это моя работа',
        note: '',
        scores: { vibecoding: 3 },
      },
      {
        label: 'Вайбкожу, но не программист',
        note: '',
        scores: { 'claude-code-agents': 2, vibecoding: 2 },
      },
      {
        label: 'Код вижу впервые',
        note: '',
        scores: { 'claude-code-agents': 2, 'ai-cartoons': 2 },
      },
    ],
  },
  {
    id: 'pain',
    question: 'Что раздражает больше всего?',
    options: [
      {
        label: 'ИИ ломает то, что работало',
        note: '',
        scores: { vibecoding: 4 },
      },
      {
        label: 'Каждый раз объясняю всё заново',
        note: '',
        scores: { 'claude-code-agents': 3, vibecoding: 1 },
      },
      {
        label: 'Генерации уходят в мусор',
        note: '',
        scores: { 'ai-cartoons': 4 },
      },
      {
        label: 'Нет понятной системы',
        note: '',
        scores: { 'claude-code-agents': 2, vibecoding: 2 },
      },
    ],
  },
];

// Адаптивный 4-й вопрос для тех, кто выбрал «Код вижу впервые»
const BEGINNER_PAIN_QUESTION: QuizQuestion = nbspDeep<QuizQuestion>({
  id: 'pain',
  question: 'Что сейчас останавливает больше всего?',
  options: [
    {
      label: 'Не понимаю, с чего начать',
      note: '',
      scores: { 'claude-code-agents': 3 },
    },
    {
      label: 'Боюсь нажать не туда',
      note: '',
      scores: { 'claude-code-agents': 3 },
    },
    {
      label: 'Генерации не складываются в историю',
      note: '',
      scores: { 'ai-cartoons': 4 },
    },
    {
      label: 'Инструментов слишком много',
      note: '',
      scores: { 'claude-code-agents': 2, 'ai-cartoons': 1 },
    },
  ],
});

export const QUIZ: readonly QuizQuestion[] = nbspDeep(QUESTIONS);

export function getQuizQuestion(step: number, answers: readonly number[]): QuizQuestion | undefined {
  if (step === 3 && answers[2] === 2) return BEGINNER_PAIN_QUESTION;
  return QUIZ[step];
}

export type QuizResult = {
  slug: string;
  href: string;
  kicker: string;
  title: string;
  cover: string;
  verdict: string;
  note: string;
};

const RESULTS: Record<string, QuizResult> = {
  vibecoding: {
    slug: 'it-vibecoding',
    href: '/courses/vibecoding',
    kicker: 'Вайбкодинг с инженерным подходом',
    title: 'Становимся тимлидом агентов, которые улучшают себя сами',
    cover: '/cover-vibecoding.webp',
    verdict: 'Вам нужен выстроенный пайплайн для написания кода, его ревью и валидации',
    note: 'Научим ИИ автоматически развивать самого себя и рекурсивно улучшать качество написанного кода — с тестами, линтером и правилами вашего проекта.',
  },
  'claude-code-agents': {
    slug: 'claude-code-agents',
    href: '/courses/claude-code-agents',
    kicker: 'Старт в свою автоматизацию для новичков',
    title: 'Автоматизируем свою рутину с помощью нейросетей и экономим время и деньги',
    cover: '/cover-claude-code-agents.webp',
    verdict: 'Вам нужен ваш личный автоматизированный процесс',
    note: 'Начнём с установки и закончим полноценной автоматизацией вашей рутины и рабочих задач.',
  },
  'ai-cartoons': {
    slug: 'ai-cartoons',
    href: '/courses/ai-cartoons',
    kicker: 'ИИ-мультфильмы',
    title: 'Создадим свой мультик за один вечер. Да, это действительно очень просто',
    cover: '/cover-ai-cartoons.webp',
    verdict: 'Вам нужен выстроенный пайплайн для генерации видео',
    note: 'Сначала придумаем историю, создадим лист персонажа, затем оживим кадры и перейдём к монтажу — полностью исключим фактор случайности, чтобы ролик получался стабильно.',
  },
};

// Победитель по сумме баллов. При равенстве выигрывает курс, который встретился
// в ответах первым — так результат зависит от выбора, а не от порядка ключей.
export function pickQuizResult(answers: readonly number[]): QuizResult {
  const totals: QuizScores = {};
  const order: string[] = [];
  answers.forEach((choice, i) => {
    const option = getQuizQuestion(i, answers.slice(0, i))?.options[choice];
    if (!option) return;
    for (const [slug, points] of Object.entries(option.scores)) {
      if (!(slug in totals)) order.push(slug);
      totals[slug] = (totals[slug] ?? 0) + points;
    }
  });
  const winner = order.reduce(
    (best, slug) => (totals[slug] > totals[best] ? slug : best),
    order[0] ?? 'claude-code-agents',
  );
  return nbspDeep(RESULTS[winner] ?? RESULTS['claude-code-agents']);
}
