import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { ExperimentExposure } from '@/components/experiment-exposure';
import { HomeVariantAnalytics } from '@/components/home-variant-analytics';
import { GelateriaScene, type SceneCourse } from '@/components/scene/gelateria-scene';
import { freeLessonCards } from '@/lib/catalog';
import { OFFER_REFUND_GUARANTEE } from '@/lib/course-landings';
import { getExperiment, pickVariant } from '@/lib/experiments';
import { getCoursePaymentConfig, getTariffsForCourse } from '@/lib/payments/tariffs';
import { lessonPath } from '@/lib/slug';

// Вариант «сцена» в A/B-тесте главной. Отдельного адреса у него нет: прокси
// подставляет эту страницу под '/', поэтому и canonical здесь — главная.
// Это же и метаданные главной: описание должно говорить, чему тут учат и кого ждут,
// а не пересказывать декорации сцены — в выдаче видно именно его.
export const metadata: Metadata = {
  title: 'GELATO — обучение работе с ИИ: от нуля до своих ИИ-агентов',
  description:
    'Онлайн-школа GELATO с бесплатными уроками и личной проверкой домашних работ: Claude Code для новичков, разработка с ИИ и создание мультфильмов.',
  alternates: { canonical: '/' },
};

// Курс, который продаёт главная: программа для новичков, лендинг — BEGINNER_URL.
// Название — из той же записи каталога, что и тарифы, цена-от и срок доступа — из самого
// дешёвого тарифа. Нет тарифов или названия — null: сцена покажет кнопку на страницу курса без цены.
function beginnerCourse(): SceneCourse | null {
  const title = getCoursePaymentConfig('claude-code-agents')?.courseTitle?.trim();
  const tariffs = [...getTariffsForCourse('claude-code-agents')].sort((a, b) => a.price - b.price);
  const [cheapest] = tariffs;
  if (!title || !cheapest) return null;
  return {
    title,
    price: cheapest.price,
    months: cheapest.months,
    supportPrice: tariffs.find((t) => t.hasSupport)?.price ?? null,
  };
}

// Адрес первого бесплатного урока. Каталог недоступен — витрина открывается без ссылки.
// Модуль каталога грузим здесь же: сцена не должна зависеть от Firebase уже на импорте
async function firstFreeLessonHref(): Promise<string | null> {
  try {
    const { getPublishedCoursesWithLessons } = await import('@/lib/db/courses');
    const [lesson] = freeLessonCards(await getPublishedCoursesWithLessons());
    return lesson ? lessonPath(lesson.courseKey, lesson.number) : null;
  } catch (error) {
    console.error('Failed to read free lessons for the home scene:', error);
    return null;
  }
}

export default async function GelateriaPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // Тест home_offer остановлен: товар, цену и кнопку покупки видит каждый гость.
  // Вариант нужен только для аналитики экспозиции, на разметку он не влияет.
  const query = await searchParams;
  const jar = await cookies();
  const experiment = getExperiment('home_offer');
  const forced = query.exp_home_offer;
  const variant =
    typeof forced === 'string' && experiment.variants.includes(forced)
      ? forced
      : pickVariant(experiment, jar.get('vid')?.value ?? 'anonymous');
  const freeLessonHref = await firstFreeLessonHref();

  return (
    <>
      <HomeVariantAnalytics variant="scene" />
      <ExperimentExposure experimentKey="home_offer" variant={variant} />
      <GelateriaScene course={beginnerCourse()} refund={OFFER_REFUND_GUARANTEE} freeLessonHref={freeLessonHref} />
    </>
  );
}
