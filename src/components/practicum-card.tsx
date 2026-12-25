import Link from 'next/link';
import { ArrowUpRight, NotebookPen } from 'lucide-react';
import { standaloneFreeLessonPath, type StandaloneFreeLesson } from '@/lib/free-lessons';

// Короткие подписи только для витрины; заголовки и тексты самих уроков не меняем.
const PREVIEWS: Record<string, { title: string; teaser: string }> = {
  'gstack-praktikum': {
    title: 'Проект с gstack',
    teaser: 'Соберите список покупок с ИИ.',
  },
  'proverka-otvetov-ii': {
    title: 'Проверьте ответ ИИ',
    teaser: 'Найдите ошибки и пропуски.',
  },
  'kak-ustroen-ii-agent': {
    title: 'Как устроен ИИ-агент',
    teaser: 'Разберите, кто решает и делает.',
  },
  'sam-i-ii': {
    title: 'Сами или с ИИ?',
    teaser: 'Сравните время и качество.',
  },
  'chto-umeet-ii': {
    title: 'Что умеет ИИ',
    teaser: 'Отделите факты от прогнозов.',
  },
  'doverie-k-ii': {
    title: 'Можно ли доверять ИИ?',
    teaser: 'Проверьте помощника до установки.',
  },
  'kak-sdelan-rolik': {
    title: 'Как сделан ролик',
    teaser: 'Сравните съёмку, ИИ и графику.',
  },
  'roditeli-ravnye-doli': {
    title: 'Дроби на полосках',
    teaser: 'Для родителей',
  },
  'nutriciologi-svoya-zametka': {
    title: 'Готовим лекцию',
    teaser: 'Нутрициологу',
  },
};

export function PracticumCard({ lesson }: { lesson: StandaloneFreeLesson }) {
  const preview = PREVIEWS[lesson.slug] ?? { title: lesson.h1, teaser: lesson.lead };

  return (
    <Link
      href={standaloneFreeLessonPath(lesson.slug)}
      aria-label={`Открыть практикум «${lesson.h1}»`}
      className="group flex h-full min-w-0 flex-col rounded-2xl border border-border bg-card p-3 text-primary transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary sm:p-4"
    >
      <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <NotebookPen className="size-4 shrink-0" aria-hidden />
        Практикум
        <ArrowUpRight className="ml-auto size-4 shrink-0" aria-hidden />
      </span>
      <h3 className="mt-3 min-h-[2.5em] font-heading text-base leading-tight font-extrabold sm:text-lg">
        {preview.title}
      </h3>
      <p className="mt-2 text-xs text-muted-foreground sm:text-sm">{preview.teaser}</p>
    </Link>
  );
}
