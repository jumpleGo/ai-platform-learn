import { pluralizeDays } from '@/lib/pluralize';

export function StudyStreak({ days }: { days: number }) {
  if (days < 2) return null;

  return (
    <p className="inline-flex w-fit max-w-full items-center rounded-full border border-primary/20 bg-primary/10 px-3.5 py-1.5 text-sm leading-snug font-medium text-primary">
      Вы учитесь {days} {pluralizeDays(days)} подряд
    </p>
  );
}
