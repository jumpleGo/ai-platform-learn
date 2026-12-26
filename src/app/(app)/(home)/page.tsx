import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight, Check } from 'lucide-react';
import { getPublishedCoursesWithLessons } from '@/lib/db/courses';
import { getCompletedLessonIds, getStudyStreak } from '@/lib/db/progress';
import { getSubscription } from '@/lib/db/subscriptions';
import { getSession } from '@/lib/session';
import { hasCourseAccess, isLocked, isSubscriptionActive } from '@/lib/access';
import { youtubeId } from '@/lib/video-url';
import { courseKey, lessonPath } from '@/lib/slug';
import { courseMeta, freeLessonCards, trainingCourses } from '@/lib/catalog';
import { getCourseLanding } from '@/lib/course-landings';
import { localLessonPreview } from '@/lib/free-lessons';
import { TitleAccent } from '@/components/accent';
import { ContinueLearning } from '@/components/continue-learning';
import { CourseCarousel } from '@/components/course-carousel';
import { CoverCard } from '@/components/cover-card';
import { HomeVariantAnalytics } from '@/components/home-variant-analytics';
import { DoodleWord } from '@/components/doodle-decor';
import { PromoBanner } from '@/components/promo-banner';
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

// Блок «о школе»: чем школа отличается от платформы-конвейера
const ABOUT = nbspDeep([
  {
    title: 'Учу тому, чем пользуюсь сам',
    note: 'Я инженер с опытом 8 лет. Сам строю большие системы и сам записываю уроки.',
  },
  {
    title: 'Актуальные программы',
    note: 'Меняется инструмент — я переписываю уроки.\nУ вас всегда свежая версия.',
  },
  {
    title: 'Работаю лично',
    note: 'Застряли — пишете в чат, и я сам вам отвечаю. Все просто.',
  },
  {
    title: 'На выходе — ВАШ проект',
    note: 'Работающий проект, который ВЫ сами придумали - с правилами, проверками и своими агентами.',
  },
]);

// Блок «о тебе»: боли, по которым читатель узнаёт себя
const PAINS = nbspDeep([
  'Пробовали ИИ, но все равно ничего непонятно.',
  'Объясняете задачу, получаете не то — и переделываете по кругу, сжигая лимиты.',
  'В каждом новом чате приходится заново рассказывать про свой проект.',
  'ИИ правит одно и ломает другое.',
  'Слов много — скиллы, агенты, MCP, — а как это складывается в работу, никто не показал.',
  'Проект живёт на ноутбуке, потому что выложить его в интернет — отдельный страх.',
]);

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
  'Это бесплатный набор для ИИ-помощника на твоём компьютере: OpenCode, Claude Code или Codex. Ставится одной командой, она есть на странице набора. После установки помощник станет наставником: даст подсказку, проверит решение, разберёт ошибку. Код за тебя он не пишет.',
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
    <div className="relative space-y-3">
      <StudentLink place="classic" />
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
              Учу на проекте, который интересен вам, и помогаю, если застряли.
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
                className="mr-2.5 mb-2.5 shrink-0 rounded-full border border-border bg-card/60 px-3.5 py-1.5 font-mono text-xs whitespace-nowrap text-muted-foreground motion-reduce:[&[aria-hidden=true]]:hidden"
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

      {/* О школе */}
      <section id="about" className="animate-rise scroll-mt-24 space-y-10">
        <SectionHead
          title="Маленькая школа ИИ"
          accent="школа ИИ"
          note={'Это школа одного человека: учу я, Эмиль.\nДолой учебные проекты! Моя цель — обучить вас на вашем же проекте.'}
        />
        <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          {ABOUT.map((item, i) => (
            <li
              key={item.title}
              className="animate-float rounded-2xl border border-border bg-card p-6 sm:p-7"
              style={{ '--rise-delay': `${i * 0.06}s` } as React.CSSProperties}
            >
              <p className="font-heading text-xl font-extrabold tracking-tight text-primary">{item.title}</p>
              <p className="mt-2.5 text-[15px] leading-relaxed text-muted-foreground text-pretty whitespace-pre-line">{item.note}</p>
            </li>
          ))}
        </ul>
      </section>

      {/* О тебе */}
      <section className="animate-rise relative">
        <DoodleWord
          text="узнаёте себя?"
          color="var(--color-brand-navy)"
          className="z-10 -top-4 left-4 text-lg -rotate-6 sm:-top-5 sm:left-8 sm:text-xl"
        />
        <div className="rounded-3xl border-2 border-dashed border-border bg-card px-6 py-9 sm:px-10 sm:py-11">
          <SectionHead
            title="Скорее всего, вы уже пробовали"
            accent="уже пробовали"
            note="И упёрлись не в интеллект модели, а в отсутствие процесса."
          />
          <ul className="mt-7 grid grid-cols-1 gap-x-8 gap-y-3.5 sm:grid-cols-2">
            {PAINS.map((pain) => (
              <li key={pain} className="flex gap-3 text-[15px] leading-snug text-balance">
                <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-secondary text-primary">
                  <Check className="size-3" aria-hidden />
                </span>
                {pain}
              </li>
            ))}
          </ul>
          <p className="mt-7 text-sm text-muted-foreground">
            Хотя&nbsp;бы один пункт про вас — значит, вы по&nbsp;адресу.
          </p>
        </div>
      </section>

      {/* Для кого — кликабельные плашки, каждая уводит в свой раздел */}
      <section className="animate-rise space-y-10">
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

      {/* Обучения */}
      {trainings.length > 0 && (
        <section id="pricing" className="animate-rise scroll-mt-24 space-y-10">
          <SectionHead
            title="Программы"
            note="Три направления. Не уверены, какое ваше — на витрине есть тест на четыре вопроса."
            action={{ href: '/courses', label: 'Все обучения' }}
          />
          <ul className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3">
            {trainings.slice(0, 3).map((course, i) => {
              const key = courseKey(course);
              const landing = getCourseLanding(key);
              return (
                <li key={course.id}>
                  <CoverCard
                    href={`/courses/${key}`}
                    title={landing?.h1 ?? course.title}
                    kicker={course.title}
                    note={course.description}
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
      )}

      {/* Предложение стоит до бесплатных материалов: просмотр уроков только после тарифов */}
      {!student && <PromoBanner />}

      {/* Бесплатные материалы */}
      {freeLessons.length > 0 && (
        <section className="animate-rise space-y-10">
          <SectionHead
            title="Начните с бесплатных уроков"
            note="Настоящие уроки. Посмотрите, как я объясняю, прежде чем платить."
            action={{ href: '/free', label: 'Все материалы' }}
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
        <section className="animate-rise space-y-6">
          <div className="flex flex-wrap items-center gap-3">{extraLinks}</div>
          {studentLink}
        </section>
      )}
    </div>
  );
}
