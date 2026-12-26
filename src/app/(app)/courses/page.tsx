import type { Metadata } from 'next';
import { Send } from 'lucide-react';
import { getPublishedCoursesWithLessons } from '@/lib/db/courses';
import { getCompletedLessonIds } from '@/lib/db/progress';
import { getSubscription } from '@/lib/db/subscriptions';
import { getSession } from '@/lib/session';
import { courseMeta, trainingCourses } from '@/lib/catalog';
import { getCourseLanding } from '@/lib/course-landings';
import { courseKey } from '@/lib/slug';
import { TELEGRAM_DM } from '@/lib/site';
import { TitleAccent } from '@/components/accent';
import { ContinueLearning } from '@/components/continue-learning';
import { CoverCard } from '@/components/cover-card';
import { CourseQuizBanner } from '@/components/course-quiz';
import { GuestOnly } from '@/components/funnel-context';
import { SectionHead } from '@/components/section-head';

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
    <div className="space-y-20 sm:space-y-24">
      <section className="animate-rise pt-6 sm:pt-10">
        <h1 className="font-heading text-[clamp(2.6rem,7vw,5.25rem)]/[0.98] font-bold tracking-[-0.035em] text-balance text-brand-navy">
          <TitleAccent>Обучения</TitleAccent> по&nbsp;ИИ
        </h1>
        <p className="mt-2.5 max-w-2xl text-lg leading-[1.35] text-muted-foreground text-pretty sm:text-xl">
          Актуальные программы на сегодняшний день. В каждой — домашки, разборы и моя максимальная отдача.
        </p>
        <ContinueLearning courses={trainings} completed={completed} sub={sub} now={Date.now()} className="mt-6" />
      </section>

      <CourseQuizBanner />

      {trainings.length > 0 ? (
        <section id="pricing" className="scroll-mt-24 space-y-10">
          <SectionHead
            title="Все обучения"
            note="Кликните, чтобы узнать - для кого, что настроите, формат и стоимость."
          />
          <ul className="grid grid-cols-1 gap-x-6 gap-y-8 sm:grid-cols-2 xl:grid-cols-3">
            {trainings.map((course, i) => {
              const key = courseKey(course);
              const landing = getCourseLanding(key);
              return (
                <li key={course.id}>
                  <CoverCard
                    href={`/courses/${key}`}
                    title={landing?.h1 ?? course.title}
                    kicker={course.title}
                    note={landing?.lead ?? course.description}
                    imageUrl={landing?.cover ?? course.coverUrl}
                    badge={course.isTest ? 'Скоро' : null}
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

      <GuestOnly>
        <div>
          <a
            href={TELEGRAM_DM}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-11 items-center gap-2 rounded-xl border border-border bg-card/60 px-6 text-[15px] font-medium transition-colors hover:border-primary/40 hover:text-primary"
          >
            <Send className="size-4" aria-hidden />
            Сомневаюсь — обсудить лично
          </a>
        </div>
      </GuestOnly>
    </div>
  );
}
