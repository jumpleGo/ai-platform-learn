import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight, Send } from 'lucide-react';
import { getPublishedCoursesWithLessons } from '@/lib/db/courses';
import { getCompletedLessonIds, getStudyStreak } from '@/lib/db/progress';
import { getSubscription } from '@/lib/db/subscriptions';
import { getSession } from '@/lib/session';
import { hasCourseAccess, isLocked, isSubscriptionActive } from '@/lib/access';
import { youtubeId } from '@/lib/video-url';
import { courseKey, lessonPath } from '@/lib/slug';
import { courseMeta, freeLessonCards, trainingCourses } from '@/lib/catalog';
import { getCourseLanding } from '@/lib/course-landings';
import { FITSTARS_CASE } from '@/lib/fitstars-case';
import { localLessonPreview } from '@/lib/free-lessons';
import { TitleAccent } from '@/components/accent';
import { BeforeAfterCase } from '@/components/before-after-case';
import { ContinueLearning } from '@/components/continue-learning';
import { CourseCarousel } from '@/components/course-carousel';
import { CoverCard } from '@/components/cover-card';
import { HomeProgramsSlider, type ProgramSlide } from '@/components/home-programs-slider';
import { HomeVariantAnalytics } from '@/components/home-variant-analytics';
import { DoodleUnderline } from '@/components/doodle-decor';
import { RichText } from '@/components/markdown';
import { SectionHead } from '@/components/section-head';
import { StudentLink } from '@/components/student-link';
import { StudyStreak } from '@/components/study-streak';
import { PRICING_ANCHOR } from '@/lib/site';
import { nbspDeep } from '@/lib/typography';
import { hasPublishedReels } from '@/lib/reels-availability';

// Описание говорит, чему тут учат и кого ждут: в выдаче видно именно его
export const metadata: Metadata = {
  title: 'GELATO — обучение работе с ИИ: от нуля до своих ИИ-агентов',
  description:
    'Онлайн-школа GELATO с бесплатными уроками и личной проверкой домашних работ: Claude Code для новичков, разработка с ИИ и создание мультфильмов.',
  alternates: { canonical: '/' },
};

// Лента ролей в хиро — показывает охват, не перечисляя всех в заголовке
const AUDIENCE = [
  'СММ-щикам',
  'Маркетологам',
  'Родителям',
  'Школьникам',
  'Лесникам',
  'Дизайнерам',
  'Проектировщикам',
  'Предпринимателям',
  'Врачам',
  'Юристам',
  'Разработчикам',
];

// «Для кого»: кликабельные плашки — каждый уходит туда, где узнаёт себя
const FOR_WHOM: { label: string; href: string }[] = [
  { label: 'Не программист', href: '/courses/claude-code-agents' },
  { label: 'Вайбкодер с живым проектом', href: '/courses/vibecoding' },
  { label: 'Разработчик в команде', href: '/courses/vibecoding' },
  { label: 'Маркетолог', href: '/courses/ai-cartoons' },
  { label: 'Дизайнер', href: '/courses/ai-cartoons' },
  { label: 'Родитель', href: '/courses/ai-cartoons' },
  { label: 'Предприниматель', href: '/courses/claude-code-agents' },
  { label: 'Пока только присматриваюсь', href: '/free' },
];

// Подпись под ссылкой на Gelato Student: что это и что будет после установки.
// Факты — со страницы /student, обращение на «ты» — как в самой ссылке
const STUDENT_NOTE = nbspDeep(
  'Бесплатный набор для ИИ-помощника на вашем компьютере. С ним вы сможете научиться программировать: плагин работает как личный наставник — подсказывает, объясняет и обучает языку программирования, но не пишет код за вас.',
);

export default async function HomePage() {
  const session = await getSession();
  const [courses, sub, hasReels, streakDays] = await Promise.all([
    getPublishedCoursesWithLessons(),
    session ? getSubscription(session.uid) : null,
    hasPublishedReels(),
    session ? getStudyStreak(session.uid).catch(error => {
      console.error('Failed to read study activity:', error);
      return 0;
    }) : 0,
  ]);
  const now = Date.now();
  // «Мои курсы» показываем только тем, у кого есть доступ хотя бы к одному купленному курсу
  const myCourses = session ? courses.filter((c) => hasCourseAccess(c.id, sub, now)) : [];
  // Прогресс читаем только ученику; без него главная работает как раньше
  const completed = session && myCourses.length > 0
    ? await getCompletedLessonIds(session.uid).catch(error => {
        console.error('Failed to read lesson progress:', error);
        return new Set<string>();
      })
    : new Set<string>();
  const trainings = trainingCourses(courses);
  const freeLessons = freeLessonCards(courses);
  // Ученику с действующей подпиской — прежняя главная. Остальным (включая гостей) баннер,
  // а всё, что уводит со страницы, — только после блока обучений
  const student = isSubscriptionActive(sub, now);
  const programsHref = !student && trainings.length > 0 ? PRICING_ANCHOR : '/courses';
  const extraLinks = (
    <>
      <Link
        href="/free"
        className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-border bg-card/60 px-6 text-[15px] font-medium transition-colors hover:border-primary/40 hover:text-primary"
      >
        Сначала бесплатно
      </Link>
      {hasReels && (
        <Link
          href="/reels"
          className="inline-flex h-11 items-center gap-1.5 px-2 text-[15px] font-medium text-primary underline underline-offset-4 transition-colors hover:text-brand-navy"
        >
          Короткие видео
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      )}
    </>
  );
  // из рилсов приходят по «ссылке в профиле» за учебным набором
  const studentLink = (
    <div className="relative rounded-3xl border-2 border-dashed border-brand-navy/25 bg-card p-6 sm:p-8 space-y-4">
      <span className="inline-block rounded-full border border-brand-navy/20 bg-brand-cream px-3 py-1 font-mono text-xs font-bold uppercase tracking-wider text-brand-navy">
        Для программистов и тех, кто хочет ими стать
      </span>
      <div>
        <StudentLink place="classic" />
      </div>
      <p className="max-w-2xl text-[15px] leading-relaxed text-muted-foreground text-pretty">{STUDENT_NOTE}</p>
    </div>
  );

  return (
    <div className="space-y-20 font-medium sm:space-y-24">
      {/* A/B меряем на гостях: вошедшему сцена не показывается вовсе (см. proxy),
          и его показы перекосили бы бакет classic */}
      {!session && <HomeVariantAnalytics variant="classic" />}
      <section className="animate-rise relative space-y-8 pt-6 sm:pt-10">
        {/* заголовок и лид — одна смысловая группа, поэтому стоят вплотную;
            кнопки и лента ролей отходят на отдельный шаг ритма */}
        {/* заголовок и лид — одна смысловая группа, поэтому стоят вплотную */}
        <div className="relative space-y-3">
          {session && <StudyStreak days={streakDays} />}
          <h1 className="font-heading text-[clamp(2.6rem,7vw,5.25rem)]/[0.98] font-bold tracking-[-0.035em] text-balance text-brand-navy">
            Научитесь работать{' '}
            <TitleAccent>с&nbsp;ИИ</TitleAccent>{' '}
            — кем&nbsp;бы вы ни&nbsp;были
          </h1>
          <div className="max-w-2xl space-y-1 text-lg leading-[1.35] text-muted-foreground sm:text-xl">
            {/* два предложения — два блока: каждое балансируется само,
                иначе на второй строке остаётся обрывок в пару слов */}
            <p className="text-balance">Практика, практика и еще раз практика.</p>
            <p className="text-balance">
              Лично обучаю на вашем проекте, который интересен вам, и помогаю, если застряли.
            </p>
          </div>
        </div>

        <ContinueLearning courses={myCourses} completed={completed} sub={sub} now={now} />

        <div className="relative flex flex-wrap items-center gap-3">
          <Link
            href={programsHref}
            className="inline-flex h-11 items-center gap-1.5 btn-goose rounded-xl border-2 border-brand-navy px-6 text-[15px] font-extrabold tracking-tight text-brand-navy shadow-[0_3px_0_0_var(--color-goose-red)] hover:-translate-y-0.5 hover:shadow-[0_5px_0_0_var(--color-goose-red)] motion-reduce:hover:translate-y-0"
          >
            Обучения
            <ArrowRight className="size-4" aria-hidden />
          </Link>
          {student && extraLinks}
        </div>

        <div className="relative overflow-hidden">
          <ul className="animate-roles flex">
            {[...AUDIENCE, ...AUDIENCE].map((role, i) => (
              <li
                key={i}
                aria-hidden={i >= AUDIENCE.length}
                className="mr-2.5 mb-2.5 shrink-0 rounded-full border border-border bg-card/60 px-3.5 py-1.5 font-mono text-sm sm:text-xs whitespace-nowrap text-muted-foreground motion-reduce:[&[aria-hidden=true]]:hidden"
              >
                {role}
              </li>
            ))}
          </ul>
          {/* Шторки цветом фона — лента растворяется в фон без белёсой каймы */}
          <div className="pointer-events-none absolute inset-y-0 left-0 w-16 bg-gradient-to-r from-background to-transparent motion-reduce:hidden" aria-hidden />
          <div className="pointer-events-none absolute inset-y-0 right-0 w-16 bg-gradient-to-l from-background to-transparent motion-reduce:hidden" aria-hidden />
        </div>

        {student && studentLink}
      </section>

      {/* Учебная витрина — только своим: гостю она конкурирует с офферами и путает.
          id — цель пункта шапки «Моё обучение» (lib/site.ts) */}
      {myCourses.length > 0 && (
        <section id="learning" className="scroll-mt-24 space-y-12 sm:space-y-16">
          <SectionHead
            title="Продолжить с того места, где остановились"
            note="Все уроки курсов, к которым у вас открыт доступ."
          />
          {myCourses.map((course, i) => {
            // санитизация: в клиентскую карусель уходят только безопасные поля,
            // без videoEmbedUrl/materials; id ролика — лишь для доступных уроков
            const lockedIds = course.lessons.filter((l) => isLocked(l, sub, now)).map((l) => l.id);
            const cards = course.lessons.map((l) => ({
              id: l.id,
              courseId: l.courseId,
              courseKey: courseKey(course),
              number: l.number,
              title: l.title,
              durationSec: l.durationSec,
              views: l.views ?? 0,
              previewImageUrl: l.previewImageUrl,
              videoId: lockedIds.includes(l.id) ? null : youtubeId(l.videoEmbedUrl),
            }));
            return (
              <div
                key={course.id}
                className="animate-rise relative"
                style={{ '--rise-delay': `${0.08 * (i + 1)}s` } as React.CSSProperties}
              >
                <CourseCarousel
                  course={{
                    title: course.title,
                    description: course.description,
                    isTest: course.isTest ?? false,
                    testToastMessage: course.testToastMessage ?? null,
                    showBadge: course.showBadge ?? false,
                    badgeText: course.badgeText ?? null,
                    highlightBackground: course.highlightBackground ?? false,
                  }}
                  lessons={cards}
                  lockedIds={lockedIds}
                />
              </div>
            );
          })}
        </section>
      )}

      {/* О школе и об авторе */}
      <section id="about" className="animate-rise scroll-mt-24 space-y-6 sm:space-y-7">
        <SectionHead
          title="Маленькая школа ИИ"
          accent="школа ИИ"
          note={'Это школа одного человека: учу я, Эмиль.\nДолой учебные проекты! Моя цель — обучить вас на вашем же проекте.'}
        />
        <div className="relative">
          <div className="overflow-hidden rounded-3xl border-2 border-brand-navy/20 bg-card p-5 sm:p-8 shadow-[0_6px_0_0_rgba(16,38,71,0.08)]">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:gap-6">
              <div className="flex items-center gap-4 sm:flex-col sm:items-center sm:text-center sm:w-40 shrink-0">
                <div className="relative size-28 sm:size-40 overflow-hidden rounded-2xl border-2 border-brand-navy/20 bg-brand-cream shadow-[0_3px_0_0_rgba(16,38,71,0.1)] shrink-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/scene/emil-avatar-collage-v2.webp"
                    alt="Эмиль, автор школы GELATO"
                    className="size-full object-cover object-top"
                  />
                </div>
                <div className="flex flex-col sm:items-center">
                  <span className="font-marker text-3xl text-brand-navy leading-none">Эмиль</span>
                  <span className="mt-0.5 font-mono text-xs sm:text-[10px] font-black uppercase tracking-wider text-brand-navy">
                    Ваш личный репетитор
                  </span>
                  <div className="mt-3 sm:mt-2 flex items-center gap-2 sm:gap-1.5">
                    <a
                      href="https://t.me/rrotatew"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 sm:gap-1 rounded-lg sm:rounded-md border border-brand-navy/20 bg-brand-cream/80 px-3.5 py-2 sm:px-2 sm:py-0.5 font-mono text-xs sm:text-[10px] font-bold text-brand-navy hover:border-brand-navy/60 transition-colors"
                    >
                      <Send className="size-3.5 sm:size-2.5 text-brand-navy" />
                      TG
                    </a>
                    <a
                      href="https://www.linkedin.com/in/rrotatew"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 sm:gap-1 rounded-lg sm:rounded-md border border-brand-navy/20 bg-brand-cream/80 px-3.5 py-2 sm:px-2 sm:py-0.5 font-mono text-xs sm:text-[10px] font-bold text-brand-navy hover:border-brand-navy/60 transition-colors"
                    >
                      <ArrowUpRight className="size-3.5 sm:size-2.5 text-brand-navy" />
                      In
                    </a>
                  </div>
                </div>
              </div>

              <div className="min-w-0 flex-1 space-y-6">
                <h3 className="font-heading text-2xl sm:text-3xl lg:text-4xl font-black text-brand-navy leading-tight">
                  «Учу тому, чем <span className="relative inline-block whitespace-nowrap">пользуюсь сам<DoodleUnderline color="var(--color-goose-red)" className="w-full" /></span>»
                </h3>
                <div className="space-y-3 text-lg sm:text-xl font-medium leading-snug text-brand-charcoal/85 text-pretty">
                  <p>
                    <RichText text="Я инженер с 8-летним опытом, внедряю ИИ в большие проекты. Работал над проектами для **Сбербанка и Северстали**, руковожу командой как Team Lead. Эту школу я создал, чтобы дать вам простое и спокойное обучение на базе реальной инженерной практики." />
                  </p>
                  <p>
                    <RichText text="Метод, которому я учу, я **сделал максимально простым** — он подойдёт каждому, и разобраться сможет абсолютно любой человек." />
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Для кого — кликабельные плашки, каждая уводит в свой раздел */}
      <section className="animate-rise space-y-6 sm:space-y-7">
        <SectionHead
          title="Выберите то, что про вас"
          accent="что про вас"
          note="Нажмите на свою роль — покажу, с чего начинать именно вам."
        />
        <ul className="flex flex-wrap gap-3">
          {FOR_WHOM.map((item) => (
            <li key={item.label}>
              <Link
                href={item.href === '/free' && !student ? programsHref : item.href}
                className="group inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-5 py-2.5 text-[15px] font-medium text-primary shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md motion-reduce:hover:translate-y-0"
              >
                {item.label}
                <ArrowUpRight
                  className="size-3.5 opacity-0 transition-opacity group-hover:opacity-100"
                  aria-hidden
                />
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* Обучения — зацикленный слайдер с текстом и кнопкой слева */}
      {trainings.length > 0 && (
        <section id="pricing" className="animate-rise scroll-mt-24">
          <HomeProgramsSlider
            slides={trainings.slice(0, 3).map((course): ProgramSlide => {
              const key = courseKey(course);
              const landing = getCourseLanding(key);
              const meta = courseMeta(course);
              if (key === 'vibecoding') {
                return {
                  key,
                  href: `/courses/${key}`,
                  audience: 'Для программистов',
                  tagline: 'Чтобы успевать делать всё и быть на передовой технологий.',
                  title: landing?.h1 ?? course.title,
                  imageUrl: landing?.cover ?? course.coverUrl,
                  tags: [meta, '3 недели поддержки'].filter(Boolean) as string[],
                  tint: 'bg-brand-cream/90',
                };
              }
              if (key === 'claude-code-agents') {
                return {
                  key,
                  href: `/courses/${key}`,
                  audience: 'Для новичков',
                  tagline: 'Чтобы разобраться, как автоматизировать свои задачи с нуля.',
                  title: landing?.h1 ?? course.title,
                  imageUrl: landing?.cover ?? course.coverUrl,
                  tags: [meta, 'Без опыта в коде'].filter(Boolean) as string[],
                  tint: 'bg-secondary/80',
                };
              }
              return {
                key,
                href: `/courses/${key}`,
                audience: 'Для тех, кто хочет создавать мультики',
                tagline: 'Чтобы создать свою собственную историю и готовый ролик.',
                title: landing?.h1 ?? course.title,
                imageUrl: landing?.cover ?? course.coverUrl,
                tags: [meta, '2 недели'].filter(Boolean) as string[],
                tint: 'bg-card',
              };
            })}
          />
        </section>
      )}

      {/* Бесплатные материалы */}
      {freeLessons.length > 0 && (
        <section className="animate-rise space-y-6 sm:space-y-7">
          <SectionHead
            title="Начните с бесплатных уроков"
            note="Посмотрите, как я объясняю, прежде чем платить."
          />
          <ul className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3">
            {freeLessons.slice(0, 3).map((lesson, i) => (
              <li key={lesson.key}>
                <CoverCard
                  href={lessonPath(lesson.courseKey, lesson.number)}
                  title={lesson.title}
                  note={lesson.description}
                  imageUrl={localLessonPreview(lesson.courseKey, lesson.number) ?? lesson.previewImageUrl}
                  badge="Бесплатно"
                  ratio="video"
                  bareCover
                  coverCaption={lesson.coverCaption}
                  index={i + 2}
                />
              </li>
            ))}
          </ul>
        </section>
      )}

      {!student && (
        <section className="animate-rise">
          {studentLink}
        </section>
      )}

      {/* Командам — после всего учебного: новичок сначала находит своё */}
      <section id="teams" className="animate-rise scroll-mt-24 rounded-3xl border-2 border-brand-navy/20 bg-card p-6 sm:p-8">
        <SectionHead
          title="Для команд разработки"
          note="Настраиваю ИИ-агентов под вашу работу, помогаю с внедрением и обучаю сотрудников."
        />
        <Link
          href="/teams"
          className="mt-6 inline-flex h-11 items-center gap-1.5 rounded-xl border border-border bg-card/60 px-6 text-[15px] font-medium transition-colors hover:border-primary/40 hover:text-primary"
        >
          Подробнее для команд
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      </section>

      {/* Скрыт, пока Эмиль не дал данные: src/lib/fitstars-case.ts */}
      <BeforeAfterCase data={FITSTARS_CASE} />
    </div>
  );
}
