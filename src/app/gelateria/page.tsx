import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { ExperimentExposure } from '@/components/experiment-exposure';
import { HomeVariantAnalytics } from '@/components/home-variant-analytics';
import { GelateriaScene } from '@/components/scene/gelateria-scene';
import { freeLessonCards } from '@/lib/catalog';
import { getExperiment, pickVariant } from '@/lib/experiments';
import { getTariffsForCourse } from '@/lib/payments/tariffs';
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

// Цена-от для карточек курсов на сцене: минимальный тариф курса
const minPrice = (slug: string) => Math.min(...getTariffsForCourse(slug).map((t) => t.price));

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
  // Тест оффера на первом экране: жребий на сервере по cookie vid (его ставит
  // proxy и прокидывает в заголовок), чтобы первый экран не моргал контролем.
  // QA: ?exp_home_offer=offer — query доезжает сюда вместе с рерайтом из proxy.
  const query = await searchParams;
  const jar = await cookies();
  const experiment = getExperiment('home_offer');
  const forced = query.exp_home_offer;
  const variant =
    typeof forced === 'string' && experiment.variants.includes(forced)
      ? forced
      : pickVariant(experiment, jar.get('vid')?.value ?? 'anonymous');
  const offer =
    variant === 'offer'
      ? { prices: { agents: minPrice('claude-code-agents'), vibecoding: minPrice('vibecoding') } }
      : null;
  const freeLessonHref = await firstFreeLessonHref();

  return (
    <>
      <HomeVariantAnalytics variant="scene" />
      <ExperimentExposure experimentKey="home_offer" variant={variant} />
      <GelateriaScene offer={offer} freeLessonHref={freeLessonHref} />
    </>
  );
}
