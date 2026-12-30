import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { notFound } from 'next/navigation';
import { StickerTag } from '@/components/accent';
import { PracticumSections } from '@/components/practicum-sections';
import {
  SITE_URL, STANDALONE_FREE_LESSONS, getStandaloneFreeLesson, standaloneFreeLessonPath,
} from '@/lib/free-lessons';
import { nbsp, nbspMarkdown } from '@/lib/typography';
import { FreeLessonOpened } from './free-lesson-opened';

type Props = { params: Promise<{ slug: string }> };

const OG_IMAGE_URL = `${SITE_URL}/og-gelato.png`;

export function generateStaticParams() {
  return STANDALONE_FREE_LESSONS.filter((lesson) => lesson.published)
    .map((lesson) => ({ slug: lesson.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const lesson = getStandaloneFreeLesson(slug);
  if (!lesson) notFound();
  const canonical = `${SITE_URL}${standaloneFreeLessonPath(lesson.slug)}`;
  return {
    title: lesson.seoTitle,
    description: lesson.seoDescription,
    alternates: { canonical },
    openGraph: {
      type: 'article',
      url: canonical,
      title: lesson.seoTitle,
      description: lesson.seoDescription,
      images: [{ url: OG_IMAGE_URL, alt: lesson.h1 }],
    },
    twitter: {
      card: 'summary_large_image',
      title: lesson.seoTitle,
      description: lesson.seoDescription,
      images: [{ url: OG_IMAGE_URL, alt: lesson.h1 }],
    },
  };
}

export default async function StandaloneFreeLessonPage({ params }: Props) {
  const { slug } = await params;
  const lesson = getStandaloneFreeLesson(slug);
  if (!lesson) notFound();
  const canonical = `${SITE_URL}${standaloneFreeLessonPath(lesson.slug)}`;
  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'LearningResource',
    '@id': `${canonical}#lesson`,
    url: canonical,
    name: lesson.h1,
    description: lesson.seoDescription,
    inLanguage: 'ru',
    learningResourceType: 'Практикум',
    isAccessibleForFree: true,
  };

  const lessonIndex = STANDALONE_FREE_LESSONS.indexOf(lesson);
  const nextLesson = STANDALONE_FREE_LESSONS[lessonIndex + 1];

  return (
    <article className="animate-rise mx-auto max-w-[46rem] pt-6 sm:pt-10">
      <FreeLessonOpened
        key={lesson.slug}
        lessonId={lesson.slug}
        lessonNumber={lessonIndex + 1}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, '\\u003c') }}
      />
      <div className="flex items-center justify-between gap-3">
        <Link href="/free" className="text-sm text-muted-foreground underline underline-offset-4">
          Все бесплатные уроки
        </Link>
        {nextLesson && (
          <Link
            href={standaloneFreeLessonPath(nextLesson.slug)}
            className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border bg-card/70 px-3 py-1 text-xs font-semibold text-brand-navy transition-colors hover:border-brand-navy/40 sm:px-4 sm:py-1.5 sm:text-sm"
          >
            <span>Урок {lessonIndex + 2}</span>
            <ArrowRight className="size-3.5 sm:size-4" aria-hidden />
          </Link>
        )}
      </div>
      <div className="mt-6"><StickerTag>Бесплатный практикум</StickerTag></div>
      <h1 className="mt-5 font-heading text-[clamp(2rem,5vw,3.25rem)]/[1.05] font-extrabold tracking-[-0.03em] text-balance text-brand-navy">
        {nbsp(lesson.h1)}
      </h1>
      <p className="mt-4 text-lg leading-relaxed text-muted-foreground">{nbsp(lesson.lead)}</p>
      <PracticumSections
        source={nbspMarkdown(lesson.body)}
        copyPromptSection={lesson.copyPromptSection ? nbsp(lesson.copyPromptSection) : undefined}
        className="mt-8"
      />
      <Link href="/free" className="mt-10 inline-block font-semibold text-primary underline underline-offset-4">
        Выбрать следующий бесплатный урок
      </Link>
    </article>
  );
}
