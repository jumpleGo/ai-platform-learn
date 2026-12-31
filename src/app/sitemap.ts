import type { MetadataRoute } from 'next';
import {
  getPublishedCoursesWithLessons, resolveLesson, type CourseWithLessons, type NumberedLesson,
} from '@/lib/db/courses';
import { listPublishedReels } from '@/lib/db/reels';
import type { Reel } from '@/lib/reels';
import { trainingCourses } from '@/lib/catalog';
import { courseKey, lessonPath } from '@/lib/slug';
import { SITE_URL } from '@/lib/site';
import { BLOG_POSTS, blogPostUrl } from '@/lib/blog';
import { STANDALONE_FREE_LESSONS, standaloneFreeLessonPath } from '@/lib/free-lessons';

// Карта строится по данным Firestore, а доступа к базе на сборке нет
// (креды приходят из .env на сервере), поэтому генерируем на запросе.
// Сами данные каталога кэшируются на 5 минут в getPublishedCoursesWithLessons.
export const dynamic = 'force-dynamic';

// Есть ли на странице урока текст. Пустой урок каталога перепроверяем чтением, из которого
// страница выводит материалы: сбой чтения не должен убирать адрес из поиска.
async function hasLessonText(courseSlug: string, lesson: NumberedLesson): Promise<boolean> {
  if (lesson.materials?.trim()) return true;
  try {
    const data = await resolveLesson(courseSlug, String(lesson.number));
    return Boolean(data?.lesson.materials?.trim());
  } catch (error) {
    console.error('Failed to read lesson text for sitemap:', error);
    return true;
  }
}

// Карта публичного сайта: витрины, лендинги обучений и бесплатные уроки.
// Личный кабинет, админка и юр. документы в индекс не идут.
// lastModified проставляем только у статей блога, где дата настоящая: фальшивая
// дата «время запроса» у остальных URL заставляла Google игнорировать поле целиком.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [courses, publishedReels]: [CourseWithLessons[], Reel[]] = await Promise.all([
    getPublishedCoursesWithLessons(),
    listPublishedReels(),
  ]);

  const statics: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, changeFrequency: 'weekly', priority: 1 },
    { url: `${SITE_URL}/courses`, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${SITE_URL}/free`, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${SITE_URL}/faq`, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${SITE_URL}/reviews`, changeFrequency: 'weekly', priority: 0.7 },
    { url: `${SITE_URL}/reels`, changeFrequency: 'weekly', priority: 0.6 },
    { url: `${SITE_URL}/blog`, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${SITE_URL}/student`, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${SITE_URL}/teams`, changeFrequency: 'monthly', priority: 0.7 },
  ];

  // статьи блога живут в коде — дату берём из самой статьи
  const posts: MetadataRoute.Sitemap = BLOG_POSTS.map((post) => ({
    url: blogPostUrl(post.slug),
    lastModified: new Date(post.updated),
    changeFrequency: 'monthly',
    priority: 0.7,
  }));

  const landings: MetadataRoute.Sitemap = trainingCourses(courses).map((course) => ({
    url: `${SITE_URL}/courses/${courseKey(course)}`,
    changeFrequency: 'weekly',
    priority: 0.8,
  }));

  // Каталог уже исключает неопубликованные уроки. Открытые уроки обучений
  // тоже индексируются; платные уроки и курсы предзаписи в карту не идут.
  // Открытый урок без текста ждёт вне карты, пока текст не появится.
  const freeLessons = courses.filter((course) => !course.isTest).flatMap((course) =>
    course.lessons.filter((lesson) => lesson.access === 'free')
      .map((lesson) => ({ courseSlug: courseKey(course), lesson })),
  );
  const withText = await Promise.all(
    freeLessons.map(({ courseSlug, lesson }) => hasLessonText(courseSlug, lesson)),
  );
  const lessons: MetadataRoute.Sitemap = freeLessons.filter((_, i) => withText[i])
    .map(({ courseSlug, lesson }) => ({
      url: `${SITE_URL}${lessonPath(courseSlug, lesson.number)}`,
      changeFrequency: 'monthly',
      priority: 0.7,
    }));

  const reels: MetadataRoute.Sitemap = publishedReels.map((reel) => ({
    url: `${SITE_URL}/reels/${reel.id}`,
    changeFrequency: 'weekly',
    priority: 0.6,
  }));

  const standaloneLessons: MetadataRoute.Sitemap = STANDALONE_FREE_LESSONS
    .filter((lesson) => lesson.published)
    .map((lesson) => ({
      url: `${SITE_URL}${standaloneFreeLessonPath(lesson.slug)}`,
      changeFrequency: 'monthly',
      priority: 0.7,
    }));

  return [...statics, ...posts, ...landings, ...lessons, ...standaloneLessons, ...reels];
}
