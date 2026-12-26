'use client';
import { useState, useTransition } from 'react';
import Link from 'next/link';
import { Check } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { completeLesson } from '@/app/(app)/courses/[courseSlug]/lessons/[lessonNumber]/actions';
import { track } from '@/lib/analytics/track-client';
import { EVENTS } from '@/lib/analytics/events';
import { pluralizeDays } from '@/lib/pluralize';

export { pluralizeDays };

export function CompleteLessonButton({ courseId, lessonId, path, completed, streakDays = 0, hasNextLesson = false }: {
  courseId: string;
  lessonId: string;
  // Адрес урока для ревалидации после отметки о прохождении
  path: string;
  completed: boolean;
  streakDays?: number;
  hasNextLesson?: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [completedThisView, setCompletedThisView] = useState(false);
  const [needLogin, setNeedLogin] = useState(false);

  if (completed) {
    return (
      <div className="flex flex-col items-start gap-1.5">
        <span className="inline-flex items-center gap-1.5 rounded-lg bg-primary/10 px-2.5 py-1.5 text-sm font-medium text-primary">
          <Check className="size-4" aria-hidden />
          Пройдено
        </span>
        {streakDays >= 2 && (
          <p className="text-sm text-muted-foreground">
            Вы учитесь {streakDays} {pluralizeDays(streakDays)} подряд
          </p>
        )}
        {/* Серия 1 без отметки в этом просмотре может быть вчерашней — тогда «завтра» не обещаем */}
        {completedThisView && streakDays === 1 && (
          <p className="text-sm text-muted-foreground">
            {hasNextLesson
              ? 'Отлично! Завтра продолжите со следующего урока — и будет два дня подряд'
              : 'Отлично! Если завтра пройдёте ещё один урок, будет два дня подряд'}
          </p>
        )}
        {completedThisView && streakDays !== 1 && hasNextLesson && (
          <p className="text-sm text-muted-foreground">
            Отлично! Завтра продолжите со следующего урока
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col items-start gap-1.5">
      <Button
        disabled={pending}
        onClick={() => {
          // Вне перехода: внутри него React держал бы старое сообщение до ответа сервера
          setNeedLogin(false);
          startTransition(async () => {
            try {
              const result = await completeLesson(lessonId, path);
              if (result?.needLogin) {
                setNeedLogin(true);
                return;
              }
              setCompletedThisView(true);
              track(EVENTS.lessonCompleted, { courseId, lessonId });
            } catch {
              toast.error('Не удалось сохранить прогресс');
            }
          });
        }}
      >
        Урок пройден
      </Button>
      {needLogin && (
        <p className="text-sm text-muted-foreground" role="alert">
          Вход истёк, отметка не сохранилась.{' '}
          <Link href="/login" className="font-medium text-primary underline underline-offset-4 hover:text-foreground">
            Войдите
          </Link>{' '}
          и снова откройте этот урок
        </p>
      )}
    </div>
  );
}
