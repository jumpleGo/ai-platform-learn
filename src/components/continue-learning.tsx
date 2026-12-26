import Link from 'next/link';
import type { CourseWithLessons, NumberedLesson } from '@/lib/db/courses';
import type { Subscription } from '@/lib/types';
import { hasCourseAccess } from '@/lib/access';
import { courseContinueHint } from '@/lib/course-continue-hint';
import { isFreeHub } from '@/lib/site';
import { courseKey, lessonPath } from '@/lib/slug';

// Место первого непройденного урока в списке; -1 — всё пройдено
export function nextLessonIndex(lessons: readonly { id: string }[], completed: ReadonlySet<string>): number {
  return lessons.findIndex((l) => !completed.has(l.id));
}

// Купленный курс, в котором ученик уже прошёл хотя бы один урок. Бесплатный хаб не считаем:
// у части его уроков нет кнопки «Урок пройден», и следующий урок навсегда застрял бы на них
export function isCourseStarted(
  course: CourseWithLessons,
  completed: ReadonlySet<string>,
  sub: Subscription | null,
  now: number,
): boolean {
  return !course.isTest && !isFreeHub(course) && hasCourseAccess(course.id, sub, now)
    && course.lessons.some((l) => completed.has(l.id));
}

// Первый непройденный урок; currentId — открытый сейчас урок, на него не ведём
export function nextUncompletedLesson(
  course: CourseWithLessons,
  completed: ReadonlySet<string>,
  currentId?: string,
): NumberedLesson | undefined {
  const lessons = course.lessons.filter((l) => l.id !== currentId);
  return lessons[nextLessonIndex(lessons, completed)];
}

// Вход в следующий урок каждого начатого курса. Гостю, вошедшему без покупки
// и прошедшему всё — ничего
export function ContinueLearning({ courses, completed, sub, now, className = '' }: {
  courses: readonly CourseWithLessons[];
  completed: ReadonlySet<string>;
  sub: Subscription | null;
  now: number;
  className?: string;
}) {
  const items = courses.flatMap((course) => {
    const lesson = isCourseStarted(course, completed, sub, now) && nextUncompletedLesson(course, completed);
    return lesson ? [{ course, lesson }] : [];
  });
  if (items.length === 0) return null;

  return (
    <ul className={`relative space-y-4 ${className}`}>
      {items.map(({ course, lesson }) => (
        <li key={course.id}>
          <p className="mb-1.5 text-sm text-muted-foreground">{course.title}</p>
          <Link
            href={lessonPath(courseKey(course), lesson.number)}
            className="btn-scarf inline-flex min-h-11 max-w-full items-center justify-center rounded-xl border-2 border-brand-navy px-5 py-3 text-center font-bold text-brand-navy wrap-anywhere focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-navy"
          >
            Продолжить: {courseContinueHint(lesson.title, lesson.durationSec, false) ?? `урок ${lesson.number}`} →
          </Link>
        </li>
      ))}
    </ul>
  );
}
