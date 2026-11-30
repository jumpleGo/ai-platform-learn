'use client';

import { useId, useState } from 'react';
import { getContextBudgetResult, type ContextBudget } from '@/lib/free-lessons';

const guesses = [
  { value: 'fits', label: 'Хватит' },
  { value: 'exceeds', label: 'Не хватит' },
] as const;

export function FreeLessonContextBudget({ budget }: { budget: ContextBudget }) {
  const { initialFiles, reducedFiles, limit } = budget;
  const id = useId();
  const [guess, setGuess] = useState<(typeof guesses)[number]['value'] | null>(null);
  const [files, setFiles] = useState(initialFiles);
  const [lastRun, setLastRun] = useState<number | null>(null);
  const result = lastRun === null ? null : getContextBudgetResult(lastRun, limit);

  return (
    <section aria-labelledby={`${id}-title`} className="space-y-4 rounded-2xl border-2 border-brand-navy/15 bg-brand-cream/60 p-5 text-brand-navy sm:p-7">
      <h2 id={`${id}-title`} className="font-heading text-lg font-extrabold tracking-tight sm:text-2xl">
        Практика: проверьте лимит
      </h2>
      <p className="text-sm text-muted-foreground">Это учебная модель, а не расчёт расхода реального сервиса.</p>
      <fieldset disabled={lastRun !== null}>
        <legend className="font-bold">Уложится ли разбор {initialFiles} файлов в лимит {limit} условных токенов?</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {guesses.map(({ value, label }) => (
            <label key={value} className="flex min-h-11 items-center gap-2 rounded-xl border border-brand-navy/20 bg-card px-3 text-sm font-bold has-checked:border-brand-navy has-checked:bg-brand-yellow/35">
              <input type="radio" name={id} checked={guess === value} onChange={() => setGuess(value)} className="size-4 accent-brand-navy" />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      <div role="status" aria-atomic="true">
        {result && (
          <p className="rounded-xl border border-brand-navy/20 bg-card p-3 text-sm">
            {lastRun === initialFiles && <strong>{(guess === 'fits') === result.fits ? 'Угадали. ' : 'Не угадали. '}</strong>}
            Для {lastRun} файлов расход: <strong>{result.used} из {limit}</strong> условных токенов — {result.fits ? 'в пределах лимита' : 'лимит превышен'}.
            {lastRun === reducedFiles && ' Меньше файлов в контексте — меньше расход.'}
          </p>
        )}
      </div>
      {lastRun !== null && (
        <div className="space-y-2">
          {lastRun === initialFiles && <p className="text-sm">Выберите {reducedFiles} файла и запустите расчёт ещё раз.</p>}
          <label className="flex flex-wrap items-center gap-2 text-sm font-bold">
            Файлов в контексте
            <select value={files} onChange={event => setFiles(Number(event.currentTarget.value))} className="min-h-11 rounded-xl border border-brand-navy/20 bg-card px-3">
              <option value={initialFiles}>{initialFiles}</option>
              <option value={reducedFiles}>{reducedFiles}</option>
            </select>
          </label>
        </div>
      )}
      <button type="button" disabled={guess === null} onClick={() => setLastRun(files)} className="min-h-11 w-full rounded-xl border-2 border-brand-navy bg-brand-yellow px-4 text-sm font-extrabold disabled:opacity-50 sm:w-auto">
        Запустить
      </button>
    </section>
  );
}
