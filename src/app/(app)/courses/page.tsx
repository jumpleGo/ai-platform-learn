import type { Metadata } from 'next';
import { getPublishedCoursesWithLessons } from '@/lib/db/courses';
import { getCompletedLessonIds } from '@/lib/db/progress';
import { getSubscription } from '@/lib/db/subscriptions';
import { getSession } from '@/lib/session';
import { courseMeta, trainingCourses } from '@/lib/catalog';
import { getCourseLanding } from '@/lib/course-landings';
import { courseKey } from '@/lib/slug';
import { TitleAccent } from '@/components/accent';
import { ContinueLearning } from '@/components/continue-learning';
import { CoverCard } from '@/components/cover-card';
import { CourseQuizBanner } from '@/components/course-quiz';

export const metadata: Metadata = {
  title: 'Курсы по работе с ИИ — обучения школы GELATO',
  description:
    'Программы GELATO под разный уровень: Claude Code с нуля для новичков без опыта, инженерный вайбкодинг для разработчиков и ИИ-мультфильмы. Пройдите тест — подберу подходящую.',
  alternates: { canonical: '/courses' },
};

export default async function CoursesPage() {
  const [courses, session] = await Promise.all([getPublishedCoursesWithLessons(), getSession()]);
  // Без ответа базы каталог остаётся прежним, просто без ссылки на следующий урок
  const [sub, completed] = session
    ? await Promise.all([getSubscription(session.uid), getCompletedLessonIds(session.uid)]).catch(error => {
        console.error('Failed to read lesson progress:', error);
        return [null, new Set<string>()] as const;
      })
    : [null, new Set<string>()] as const;
  const trainings = trainingCourses(courses);

  return (
    <div className="space-y-12 sm:space-y-16">
      <section className="animate-rise pt-6 sm:pt-10">
        <h1 className="font-heading text-[clamp(2.6rem,7vw,5.25rem)]/[0.98] font-bold tracking-[-0.035em] text-balance text-brand-navy">
          <TitleAccent>Обучения</TitleAccent>{' '}
          <span className="ml-1.5">по&nbsp;ИИ</span>
        </h1>
        <div className="mt-2.5 space-y-1 text-lg leading-[1.35] text-muted-foreground sm:text-xl">
          <p>Актуальные программы.</p>
          <p className="sm:whitespace-nowrap">В каждой домашке — разбор и моя максимальная отдача.</p>
        </div>
        <ContinueLearning courses={trainings} completed={completed} sub={sub} now={Date.now()} className="mt-6" />
      </section>

      {trainings.length > 0 ? (
        <section id="pricing" className="scroll-mt-24">
          <ul className="grid grid-cols-1 gap-x-6 gap-y-8 sm:grid-cols-2 xl:grid-cols-3">
            {trainings.map((course, i) => {
              const key = courseKey(course);
              const landing = getCourseLanding(key);
              return (
                <li key={course.id}>
                  <CoverCard
                    href={`/courses/${key}`}
                    title={landing?.h1 ?? course.title}
                    kicker={landing?.kicker ?? course.title}
                    note={landing?.cardNote ?? landing?.lead ?? course.description}
                    imageUrl={landing?.cover ?? course.coverUrl}
                    meta={courseMeta(course)}
                    index={i}
                  />
                </li>
              );
            })}
          </ul>
        </section>
      ) : (
        <p className="text-muted-foreground">Обучения скоро появятся.</p>
      )}

      <div className="pt-8 sm:pt-10">
        <CourseQuizBanner />
      </div>
    </div>
  );
}
