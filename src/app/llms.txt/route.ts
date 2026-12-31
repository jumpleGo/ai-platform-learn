import { getPublishedCoursesWithLessons, type CourseWithLessons } from '@/lib/db/courses';
import { freeLessonCards, trainingCourses } from '@/lib/catalog';
import { getCourseLanding } from '@/lib/course-landings';
import { courseKey, lessonPath } from '@/lib/slug';
import { SITE_URL, TELEGRAM_DM, TELEGRAM_HANDLE } from '@/lib/site';
import { BLOG_POSTS, blogPostUrl } from '@/lib/blog';
import { AGENTS_INTRO_LESSON, STANDALONE_FREE_LESSONS, standaloneFreeLessonPath } from '@/lib/free-lessons';
import { hasPublishedReels } from '@/lib/reels-availability';

// llms.txt — короткая карта сайта для ИИ-поиска: ассистент читает её вместо
// того, чтобы гадать по вёрстке, и точнее пересказывает, чему тут учат.
// Данные берём из Firestore, поэтому только на запросе.
export const dynamic = 'force-dynamic';

// freeLessonCards намеренно отдаёт только курс-хаб для витрин / и /free.
// Для llms.txt отдельно добавляем бесплатные уроки остальных обучений.
function trainingFreeLessons(courses: readonly CourseWithLessons[]) {
  const seen = new Set<string>();
  const result: { courseKey: string; number: number; title: string; description: string }[] = [];

  for (const course of trainingCourses(courses)) {
    if (course.isTest) continue;
    const key = courseKey(course);
    for (const lesson of course.lessons) {
      if (lesson.access !== 'free') continue;
      // Без видео на странице урока стоит «Видео скоро появится»: обещать его рано (#2821)
      if (!lesson.videoEmbedUrl) continue;
      if (key === AGENTS_INTRO_LESSON.courseSlug && lesson.number === AGENTS_INTRO_LESSON.number) continue;
      const path = lessonPath(key, lesson.number);
      if (seen.has(path)) continue;
      seen.add(path);
      result.push({
        courseKey: key,
        number: lesson.number,
        title: lesson.title,
        description: lesson.description,
      });
    }
  }

  return result;
}

export async function GET(): Promise<Response> {
  const [courses, hasReels] = await Promise.all([
    getPublishedCoursesWithLessons(), hasPublishedReels(),
  ]);

  const lines: string[] = [
    '# GELATO',
    '',
    '> Школа осмысленной работы с ИИ на русском языке. Это школа одного человека: учу я, Эмиль. Учу не «нажимать кнопки в нейросети», ',
    '> а работать системно: объяснять задачу словами, держать контекст, проверять результат ',
    '> и собирать своих ИИ-агентов. Бесплатные уроки открыты без регистрации, платные обучения ',
    '> идут с личной проверкой работ.',
    '',
    '## Бесплатные уроки о принципах работы с ИИ',
    '',
    'Общие принципы, не привязанные к конкретному инструменту: работают в Claude, ChatGPT, Gemini.',
    '',
  ];

  for (const lesson of freeLessonCards(courses)) {
    lines.push(`- [${lesson.title}](${SITE_URL}${lessonPath(lesson.courseKey, lesson.number)}): ${lesson.description}`);
  }

  lines.push('', '## Бесплатные практикумы', '');
  for (const lesson of STANDALONE_FREE_LESSONS.filter((lesson) => lesson.published)) {
    lines.push(`- [${lesson.h1}](${SITE_URL}${standaloneFreeLessonPath(lesson.slug)}): ${lesson.seoDescription}`);
  }

  lines.push(
    '',
    '## Бесплатный вводный урок для новичков',
    '',
    `- [${AGENTS_INTRO_LESSON.h1}](${SITE_URL}${lessonPath(AGENTS_INTRO_LESSON.courseSlug, AGENTS_INTRO_LESSON.number)}): ${AGENTS_INTRO_LESSON.seoDescription}`,
  );

  const additionalFreeLessons = trainingFreeLessons(courses);
  if (additionalFreeLessons.length > 0) {
    lines.push('', '## Бесплатные уроки в обучениях', '');
    for (const lesson of additionalFreeLessons) {
      lines.push(`- [${lesson.title}](${SITE_URL}${lessonPath(lesson.courseKey, lesson.number)}): ${lesson.description}`);
    }
  }

  lines.push('', '## Статьи', '');

  for (const post of BLOG_POSTS) {
    lines.push(`- [${post.title}](${blogPostUrl(post.slug)}): ${post.lead}`);
  }

  lines.push('', '## Обучения', '');

  for (const course of trainingCourses(courses)) {
    const key = courseKey(course);
    const landing = getCourseLanding(key);
    const note = landing?.seoDescription || course.description || '';
    lines.push(`- [${course.title}](${SITE_URL}/courses/${key}): ${note}`);
  }

  lines.push(
    '',
    '## Разделы',
    '',
    `- [Главная](${SITE_URL}/): о школе, преподавателе и подходе`,
    `- [Бесплатные материалы](${SITE_URL}/free): открытые уроки про принципы работы с ИИ`,
    `- [Обучения](${SITE_URL}/courses): каталог программ`,
    `- [Вопрос-ответ](${SITE_URL}/faq): кому подойдёт, как проходит, сколько стоит, возврат`,
    `- [Блог](${SITE_URL}/blog): разборы про работу с ИИ текстом`,
    ...(hasReels ? [`- [Короткие видео](${SITE_URL}/reels): короткие ролики про работу с ИИ`] : []),
    `- [Подробная карта для ИИ](${SITE_URL}/llms-full.txt): программы, стоимость и бесплатный вводный урок`,
    `- [Написать Эмилю в Telegram](${TELEGRAM_DM}): личные сообщения ${TELEGRAM_HANDLE}, вопросы об обучении`,
    '',
  );

  return new Response(lines.join('\n'), {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=0, s-maxage=3600, stale-while-revalidate=86400',
    },
  });
}
