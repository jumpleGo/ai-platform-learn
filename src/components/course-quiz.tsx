'use client';
import Link from 'next/link';
import Image from 'next/image';
import { useState } from 'react';
import { ArrowLeft, ArrowUpRight, Send, Sparkles } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { useIsStudent } from '@/components/funnel-context';
import { DoodleWord } from '@/components/doodle-decor';
import { QUIZ, getQuizQuestion, pickQuizResult, type QuizResult } from '@/lib/quiz';
import { TELEGRAM_DM } from '@/lib/site';
import { track } from '@/lib/analytics/track-client';
import { EVENTS } from '@/lib/analytics/events';

// Баннер-тест с витрины обучений: «пройди тест и узнай, что подойдёт именно тебе».
// По эскизу тест открывается поверх той же страницы, никуда не уводя.
export function CourseQuizBanner() {
  const [open, setOpen] = useState(false);
  const student = useIsStudent();

  function start() {
    track(EVENTS.quizStarted, { place: 'courses' });
    setOpen(true);
  }

  return (
    <section className="animate-rise relative">
      <DoodleWord
        text="4 вопроса"
        color="var(--color-brand-navy)"
        className="z-10 -top-4 left-5 text-xl -rotate-6 sm:-top-5 sm:left-9 sm:text-2xl"
      />
      {/* та же бумажная подложка с тихой рамкой, что у баннера урока — витрина не выбивается из бренда */}
      <div className="banner-goose-frame relative overflow-hidden rounded-3xl px-6 py-7 sm:px-10 sm:py-11 lg:py-12">
        <Image
          src="/banner-home-goose.webp"
          alt=""
          width={760}
          height={619}
          aria-hidden
          className="pointer-events-none absolute right-0 bottom-0 w-[125px] select-none sm:w-[190px] lg:w-[220px]"
        />
        <div className="relative max-w-xl space-y-4">
          <h2 className="font-heading text-[1.6rem] leading-[1.08] font-extrabold tracking-[-0.02em] text-balance text-brand-navy sm:text-[2.1rem]">
            Что подойдёт именно вам?
          </h2>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={start}
              className="btn-goose inline-flex h-11 items-center gap-1.5 rounded-xl border-2 border-brand-navy px-6 text-[15px] font-extrabold tracking-tight text-brand-navy shadow-[0_3px_0_0_var(--color-goose-red)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_5px_0_0_var(--color-goose-red)] motion-reduce:hover:translate-y-0"
            >
              <Sparkles className="size-4" aria-hidden />
              Пройти тест
            </button>
            {!student && (
              <a
                href={TELEGRAM_DM}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-11 items-center gap-2 rounded-xl border border-brand-navy/25 bg-brand-cream/85 px-5 text-[15px] font-semibold text-brand-navy transition-colors hover:border-brand-navy/60"
              >
                <Send className="size-4" aria-hidden />
                Обсудить лично
              </a>
            )}
          </div>
        </div>
      </div>

      <QuizDialog open={open} onOpenChange={setOpen} />
    </section>
  );
}

// Диалог теста отдельно от баннера-витрины: его же открывает кнопка
// на сцене-джелатории, у неё нет баннера с картинкой гуся.
export function QuizDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[calc(100%-1.5rem)] gap-0 p-0 sm:max-w-lg">
        <QuizBody onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function QuizBody({ onDone }: { onDone: () => void }) {
  const student = useIsStudent();
  const [answers, setAnswers] = useState<number[]>([]);
  const [result, setResult] = useState<QuizResult | null>(null);
  const step = answers.length;
  const question = getQuizQuestion(step, answers);

  function choose(optionIndex: number) {
    const next = [...answers, optionIndex];
    setAnswers(next);
    if (next.length === QUIZ.length) {
      const picked = pickQuizResult(next);
      track(EVENTS.quizCompleted, { result_slug: picked.slug });
      setResult(picked);
    }
  }

  if (result) {
    return (
      <div className="space-y-5 p-5 sm:p-7">
        <div className="space-y-2">
          <DialogTitle className="font-heading text-xl leading-tight font-bold text-balance sm:text-2xl">
            {result.verdict}
          </DialogTitle>
          <p className="text-sm leading-relaxed text-muted-foreground text-pretty">{result.note}</p>
        </div>
        <Link
          href={result.href}
          onClick={onDone}
          className="group relative block aspect-[16/10] overflow-hidden rounded-2xl border-2 border-brand-navy/20 bg-brand-cream shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-brand-navy/50 hover:shadow-md motion-reduce:hover:translate-y-0"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={result.cover}
            alt=""
            className="absolute inset-0 size-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
          <span
            className="pointer-events-none absolute inset-x-0 top-0 h-1/3 bg-gradient-to-b from-brand-cream/90 via-brand-cream/50 to-transparent"
            aria-hidden
          />
          <span
            className="pointer-events-none absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-brand-cream via-brand-cream/90 to-transparent"
            aria-hidden
          />
          <div className="relative flex size-full flex-col justify-between p-4 text-brand-navy [text-shadow:0_1px_10px_oklch(0.9881_0.0184_103.4/0.95)]">
            <div className="flex items-start justify-between gap-3">
              <span className="font-mono text-xs font-bold tracking-wider uppercase">{result.kicker}</span>
              <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full border border-brand-navy/15 bg-brand-cream/95 text-brand-navy shadow-sm [text-shadow:none] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5">
                <ArrowUpRight className="size-4" aria-hidden />
              </span>
            </div>
            <p className="mt-auto font-marker text-xl leading-[1.08] text-balance sm:text-2xl">{result.title}</p>
          </div>
        </Link>
        <div className="flex flex-col gap-2.5">
          <Link
            href={result.href}
            onClick={onDone}
            className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-primary px-6 text-[15px] font-medium text-primary-foreground shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md motion-reduce:hover:translate-y-0"
          >
            Открыть программу
            <ArrowUpRight className="size-4" aria-hidden />
          </Link>
          {/* гостю эта ссылка стоит на витрине после обучений */}
          {student && (
            <a
              href={TELEGRAM_DM}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-border text-sm font-medium text-foreground/80 transition-colors hover:border-primary/40 hover:text-primary"
            >
              <Send className="size-3.5" aria-hidden />
              Сомневаюсь — обсудить лично
            </a>
          )}
          <button
            type="button"
            onClick={() => {
              setAnswers([]);
              setResult(null);
            }}
            className="text-xs text-muted-foreground underline underline-offset-4 transition-colors hover:text-foreground"
          >
            Пройти заново
          </button>
        </div>
      </div>
    );
  }

  if (!question) return null;

  return (
    <div className="space-y-5 p-5 sm:p-7">
      <p className="font-mono text-xs tracking-wide text-muted-foreground">
        {step + 1} / {QUIZ.length}
      </p>
      <DialogTitle className="font-heading text-xl leading-tight font-bold text-balance sm:text-2xl">
        {question.question}
      </DialogTitle>

      <ul className={question.options.every((o) => !o.note) ? 'flex flex-wrap gap-2.5' : 'space-y-2'}>
        {question.options.map((option, i) => {
          const pill = !option.note;
          return (
            <li key={option.label}>
              <button
                type="button"
                onClick={() => choose(i)}
                className={
                  pill
                    ? 'group rounded-full border border-border bg-card/60 px-4 py-2.5 text-[15px] leading-snug font-bold transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/50 hover:bg-card hover:text-primary hover:shadow-sm motion-reduce:hover:translate-y-0'
                    : 'group w-full rounded-2xl border border-border bg-card/60 px-4 py-3 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/50 hover:bg-card hover:shadow-sm motion-reduce:hover:translate-y-0'
                }
              >
                <p className="text-[15px] leading-snug font-bold transition-colors group-hover:text-primary">
                  {option.label}
                </p>
                {option.note && (
                  <p className="mt-0.5 text-sm leading-snug text-muted-foreground text-pretty">{option.note}</p>
                )}
              </button>
            </li>
          );
        })}
      </ul>

      {step > 0 && (
        <button
          type="button"
          onClick={() => setAnswers(answers.slice(0, -1))}
          className="inline-flex items-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" aria-hidden />
          Назад
        </button>
      )}
    </div>
  );
}
