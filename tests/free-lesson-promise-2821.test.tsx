import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import FaqPage from '@/app/(app)/faq/page';
import LessonPage from '@/app/(app)/courses/[courseSlug]/lessons/[lessonNumber]/page';
import { GET as llms } from '@/app/llms.txt/route';
import { PaymentModalProvider } from '@/components/payment/payment-modal-context';
import { getPublishedCoursesWithLessons, resolveLesson, type CourseWithLessons } from '@/lib/db/courses';

// №2821: бесплатный урок обещаем только там, где гость его действительно открывает.
vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({ cookies: async () => new Map() }));
vi.mock('next/navigation', async (original) => ({
  ...await original<typeof import('next/navigation')>(),
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock('@/lib/db/courses', () => ({ getPublishedCoursesWithLessons: vi.fn(), resolveLesson: vi.fn() }));
vi.mock('@/lib/db/reels', () => ({ listPublishedReels: async () => [] }));
vi.mock('@/lib/session', () => ({ getSession: async () => null }));
vi.mock('@/lib/db/subscriptions', () => ({ getSubscription: async () => null }));
vi.mock('@/lib/db/progress', () => ({
  getCompletedLessonIds: async () => new Set(), getStudyStreak: async () => 0,
  markLessonCompleted: vi.fn(), recordDailyActivity: vi.fn(),
}));
vi.mock('@/lib/db/stats', () => ({ recordLessonView: vi.fn() }));
vi.mock('@/lib/analytics/posthog', () => ({ default: { __loaded: true, capture: vi.fn() } }));

// Замер гостем на gelato.education 31.12.2026: [номер, доступ, есть ли видео]
type Row = [number, 'free' | 'paid', boolean];
const VIBECODING: Row[] = [
  [1, 'free', false], [2, 'paid', true], [3, 'free', true], [4, 'free', true],
  [5, 'free', true], [6, 'free', true], [7, 'free', true],
];
const HUB: Row[] = [[2, 'free', true], [3, 'free', true], [4, 'free', true], [5, 'paid', true]];
const AGENTS: Row[] = [[1, 'free', true], [2, 'paid', true]];

function course(slug: string, rows: Row[]) {
  return {
    id: slug, slug, title: `Курс ${slug}`, description: '', access: 'paid', published: true, isTest: false,
    lessons: rows.map(([number, access, video]) => ({
      id: `${slug}-${number}`, courseId: slug, number, order: number, access, published: true,
      title: `Урок ${number}`, description: `Описание ${number}`, materials: '', views: 0, durationSec: 60,
      videoEmbedUrl: video ? 'https://www.youtube.com/embed/testVideo01' : '',
      previewImageUrl: null, coverCaption: null, marketingVariants: [], relatedVariants: [],
    })),
  } as unknown as CourseWithLessons;
}

function setCatalog(vibecoding: Row[]) {
  const catalog = [course('claude-code', HUB), course('vibecoding', vibecoding), course('claude-code-agents', AGENTS)];
  vi.mocked(getPublishedCoursesWithLessons).mockResolvedValue(catalog);
  vi.mocked(resolveLesson).mockImplementation(async (slug, number) => {
    const found = catalog.find((item) => item.slug === slug)!;
    const lesson = found.lessons.find((item) => String(item.number) === number);
    return lesson ? { course: found, lesson, number: lesson.number, publishedAt: '2026-01-01T00:00:00Z' } : null;
  });
}

const render = (node: React.ReactNode) => renderToStaticMarkup(<PaymentModalProvider>{node}</PaymentModalProvider>);

// Открываем настоящую страницу урока гостем: урок открыт, если на ней стоит плеер
async function opensForGuest(slug: string, number: string) {
  const html = render(await LessonPage({
    params: Promise.resolve({ courseSlug: slug, lessonNumber: number }),
    searchParams: Promise.resolve({}),
  }));
  return html.includes(`/api/player/${slug}/${slug}-${number}`) && !html.includes('Видео скоро появится');
}

const promisedLessons = async () => [...(await (await llms()).text())
  .matchAll(/\]\(https:\/\/gelato\.education\/courses\/([a-z0-9-]+)\/lessons\/(\d+)\)/g)]
  .map(([, slug, number]) => ({ slug, number }));

beforeEach(() => setCatalog(VIBECODING));

describe('обещание бесплатного урока выполняется #2821', () => {
  it('каждый урок, названный бесплатным в llms.txt, гость открывает', async () => {
    const promised = await promisedLessons();
    const closed: string[] = [];
    for (const { slug, number } of promised) {
      if (!await opensForGuest(slug, number)) closed.push(`${slug}/${number}`);
    }
    expect(closed).toEqual([]);
    expect(promised.map(({ slug, number }) => `${slug}/${number}`)).toEqual([
      'claude-code/2', 'claude-code/3', 'claude-code/4', 'claude-code-agents/1',
      'vibecoding/3', 'vibecoding/4', 'vibecoding/5', 'vibecoding/6', 'vibecoding/7',
    ]);
  });

  it('проверка отличает открытый урок от закрытого и от урока без видео', async () => {
    expect(await opensForGuest('vibecoding', '3')).toBe(true);
    expect(await opensForGuest('vibecoding', '2')).toBe(false);
    expect(await opensForGuest('vibecoding', '1')).toBe(false);
  });

  it('урок вернётся в llms.txt сам, когда у него появится видео', async () => {
    setCatalog(VIBECODING.map(([number, access]) => [number, access, true]));
    expect(await promisedLessons()).toContainEqual({ slug: 'vibecoding', number: '1' });
    expect(await opensForGuest('vibecoding', '1')).toBe(true);
  });

  it('/faq не обещает бесплатный урок ни в тексте, ни в разметке для поиска', () => {
    // На /faq до обучений ссылок нет, открыть урок из ответа нельзя
    const html = render(<FaqPage />).replace(/ /g, ' ');
    const promises = html.match(/(?:бесплатн|открыт)[а-яё]*\s+(?:[а-яё]+\s+)?(?:урок|материал)[а-яё]*/gi) ?? [];
    expect(promises).toEqual([]);
    // Сами вопросы и смысл ответов на месте
    expect(html).toContain('как ставить задачу нейросети и почему она ошибается');
    expect(html).toContain('как объяснять задачу, куда уходят токены, почему ИИ выдумывает ответы');
  });
});
