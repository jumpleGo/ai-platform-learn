import { cookies } from 'next/headers';
import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowDown, ArrowRight, Send, Sparkles } from 'lucide-react';
import { getPublishedCoursesWithLessons } from '@/lib/db/courses';
import { freeLessonCards } from '@/lib/catalog';
import { STANDALONE_FREE_LESSONS, localLessonPreview } from '@/lib/free-lessons';
import { lessonPath } from '@/lib/slug';
import { PRICING_ANCHOR, TELEGRAM_DM } from '@/lib/site';
import { FREE_PAGE_ANSWER, FREE_PAGE_POINTS } from '@/lib/geo-answers';
import { Accent, StickerTag, TitleAccent } from '@/components/accent';
import { CoverCard } from '@/components/cover-card';
import { FreeIntroLessonButton } from '@/components/free-intro-lesson-button';
import { GuestOnly, StudentOnly } from '@/components/funnel-context';
import { PracticumCard } from '@/components/practicum-card';
import { SectionHead } from '@/components/section-head';

export const metadata: Metadata = {
  title: 'Бесплатные уроки по работе с ИИ для новичков — GELATO',
  description:
    'Открытые уроки для тех, кто только начинает: как объяснить задачу ИИ, зачем нужен контекст, куда уходят лимиты и почему модель выдумывает ответы. Без опыта и без оплаты.',
  alternates: { canonical: '/free' },
};

export default async function FreePage({
  searchParams,
}: {
  searchParams?: Promise<{ from?: string }>;
}) {
  const params = searchParams ? await searchParams : {};
  const cookieStore = await cookies();
  const fromLanding = params.from || cookieStore.get('from_landing')?.value;
  const isFromVibe = fromLanding === 'vibecoding';

  const courses = await getPublishedCoursesWithLessons();
  const lessons = freeLessonCards(courses);
  const standaloneLessons = STANDALONE_FREE_LESSONS.filter((lesson) => lesson.published);

  // Баннер-переход к платному: бумажная текстура, тихая рамка и гусь
  // в углу — тот же приём, что у баннера главной, чтобы блок нельзя было
  // пролистать взглядом.
  // Гостю он стоит до уроков: просмотр уроков и практикумов — только после обучений.
  const offer = (
    <section id="pricing" className="animate-rise relative scroll-mt-24">
      <div className="banner-goose-frame relative overflow-hidden rounded-3xl px-6 pt-9 pb-36 sm:px-12 sm:py-12">
        <Image
          src="/banner-home-goose.webp"
          alt=""
          width={760}
          height={619}
          aria-hidden
          className="pointer-events-none absolute right-0 bottom-0 w-[160px] select-none sm:w-[280px] lg:w-[360px]"
        />
        <div className="relative max-w-xl space-y-5">
          <StickerTag tone="navy">жду тебя</StickerTag>
          <h2 className="font-heading text-[1.9rem]/[1.05] font-extrabold tracking-[-0.025em] text-balance text-brand-navy sm:text-[2.6rem]/[1.02]">
            Не только научу — <Accent>проверю</Accent> ваш результат
          </h2>
          <p className="max-w-lg text-base leading-snug font-medium text-brand-charcoal/80 text-pretty sm:text-lg">
            В&nbsp;обучениях эти кусочки складываются в&nbsp;рабочий процесс: правила проекта,
            проверки, свои агенты и&nbsp;деплой. Каждый шаг разбираю лично.
          </p>
          <div className="flex flex-col items-start gap-3 pt-2">
            <Link
              href="/courses"
              className="btn-goose inline-flex h-12 items-center gap-1.5 rounded-xl border-2 border-brand-navy px-6 text-[15px] font-extrabold tracking-tight text-brand-navy shadow-[0_3px_0_0_var(--color-goose-red)] hover:-translate-y-0.5 hover:shadow-[0_5px_0_0_var(--color-goose-red)] motion-reduce:hover:translate-y-0"
            >
              Посмотреть обучения
              <ArrowRight className="size-4" aria-hidden />
            </Link>
            <StudentOnly>
              <a
                href={TELEGRAM_DM}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-sm font-medium text-brand-navy/75 underline decoration-brand-navy/30 underline-offset-4 transition-colors hover:text-brand-navy"
              >
                <Send className="size-3.5" aria-hidden />
                Задать вопрос лично
              </a>
            </StudentOnly>
          </div>
        </div>
      </div>
    </section>
  );

  return (
    <div className="space-y-20 sm:space-y-24">
      {/* Хиро. Наклейка стоит вплотную к заголовку — это одна смысловая группа,
          пояснение отходит дальше. */}
      <section className="pt-6 sm:pt-10">
        <StickerTag tone="navy">без карты и подписки</StickerTag>
        <h1 className="mt-4 font-heading text-[clamp(2.6rem,7vw,5.25rem)]/[0.98] font-bold tracking-[-0.035em] text-balance text-brand-navy">
          <TitleAccent>Бесплатные</TitleAccent> уроки
        </h1>
        <p className="mt-3 max-w-2xl text-base leading-[1.5] text-brand-navy text-pretty sm:text-lg">
          {FREE_PAGE_ANSWER}
        </p>
        <ul className="mt-3 grid min-w-0 max-w-2xl grid-cols-1 gap-2 text-base leading-snug text-brand-charcoal/90 sm:grid-cols-2 sm:gap-3">
          {FREE_PAGE_POINTS.slice(0, -1).map((point) => (
            <li key={point} className="min-w-0 rounded-xl border border-brand-navy/10 bg-card px-4 py-3 sm:last:col-span-2">
              {point}
            </li>
          ))}
        </ul>
        <p className="mt-3 max-w-2xl text-base leading-snug text-brand-charcoal/90">
          {FREE_PAGE_POINTS[FREE_PAGE_POINTS.length - 1]}
        </p>
        <StudentOnly>
          <FreeIntroLessonButton />
        </StudentOnly>
        <GuestOnly>
          <a
            href={PRICING_ANCHOR}
            className="btn-goose mt-6 inline-flex h-12 items-center gap-1.5 rounded-xl border-2 border-brand-navy px-6 text-[15px] font-extrabold tracking-tight text-brand-navy shadow-[0_3px_0_0_var(--color-goose-red)]"
          >
            К моим обучениям
            <ArrowDown className="size-4" aria-hidden />
          </a>
        </GuestOnly>

        {isFromVibe && (
          <div className="mt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 rounded-2xl border-2 border-brand-navy/15 bg-card p-5 shadow-[0_4px_0_0_rgba(16,38,71,0.1)]">
            <div className="flex items-start gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-secondary text-brand-navy mt-0.5">
                <Sparkles className="size-5" />
              </span>
              <div>
                <p className="font-heading text-base sm:text-lg font-black text-brand-navy">
                  Вы перешли с интенсива «Инженерный вайбкодинг»
                </p>
                <p className="mt-0.5 text-xs sm:text-sm font-medium text-brand-charcoal/85 text-pretty">
                  Посмотрите открытый разбор и возвращайтесь на страницу курса, чтобы выбрать формат участия.
                </p>
              </div>
            </div>
            <Link
              href="/courses/vibecoding#pricing"
              className="btn-goose inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border-2 border-brand-navy px-5 text-sm font-extrabold text-brand-navy shadow-[0_3px_0_0_var(--color-goose-red)] transition-all hover:-translate-y-0.5 hover:shadow-[0_4px_0_0_var(--color-goose-red)]"
            >
              К тарифам курса
              <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
        )}
      </section>

      <GuestOnly>
        {offer}
        <section>
          <SectionHead title="Начните с вводного урока" note="Посмотрите, как я объясняю. Это бесплатно." />
          <FreeIntroLessonButton />
        </section>
      </GuestOnly>

      {lessons.length > 0 ? (
        <section className="space-y-10">
          <SectionHead
            title="Смотрите в любом порядке"
            accent="в любом порядке"
            note="Каждый урок закрывает один принцип и работает сам по себе: порядок не важен."
          />
          <ul className="grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 xl:grid-cols-3">
            {lessons.map((lesson, i) => (
              <li key={lesson.key}>
                <CoverCard
                  href={lessonPath(lesson.courseKey, lesson.number)}
                  title={lesson.title}
                  note={lesson.description}
                  imageUrl={localLessonPreview(lesson.courseKey, lesson.number) ?? lesson.previewImageUrl}
                  ratio="video"
                  bareCover
                  coverCaption={lesson.coverCaption}
                  meta={
                    lesson.durationSec
                      ? `${Math.max(1, Math.round(lesson.durationSec / 60))} мин · ${lesson.courseTitle}`
                      : lesson.courseTitle
                  }
                  index={i}
                />
              </li>
            ))}
          </ul>
        </section>
      ) : standaloneLessons.length === 0 ? (
        <p className="text-muted-foreground">Бесплатные уроки скоро появятся.</p>
      ) : null}

      {standaloneLessons.length > 0 && (
        <section className="space-y-6" aria-labelledby="free-practice-title">
          <h2 id="free-practice-title" className="font-heading text-2xl font-extrabold text-brand-navy sm:text-3xl">
            Практикумы: попробуйте сами
          </h2>
          <ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
            {standaloneLessons.map((lesson) => (
              <li key={lesson.slug} className="min-w-0">
                <PracticumCard lesson={lesson} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <StudentOnly>{offer}</StudentOnly>
      <GuestOnly>
        <div>
          <a
            href={TELEGRAM_DM}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-11 items-center gap-2 rounded-xl border border-border bg-card/60 px-6 text-[15px] font-medium transition-colors hover:border-primary/40 hover:text-primary"
          >
            <Send className="size-4" aria-hidden />
            Задать вопрос лично
          </a>
        </div>
      </GuestOnly>
    </div>
  );
}
