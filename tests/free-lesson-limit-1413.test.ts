import { describe, expect, it } from 'vitest';
import { getContextBudgetResult, getFreeLessonContent } from '@/lib/free-lessons';

describe('учебная модель расхода контекста', () => {
  it.each([
    [8, 1000, false],
    [2, 400, true],
    [3, 500, true],
    [4, 600, true],
    [5, 700, false],
  ])('при %i файлах расход %i, укладывается в лимит: %s', (files, used, fits) => {
    expect(getContextBudgetResult(files, 600)).toEqual({ used, fits });
  });

  it('задаёт упражнение только для бесплатного урока 3', () => {
    expect(getFreeLessonContent('claude-code', 3)?.contextBudget).toEqual({
      initialFiles: 8, reducedFiles: 2, limit: 600,
    });
    for (const number of [1, 2, 4, 5]) {
      expect(getFreeLessonContent('claude-code', number)?.contextBudget).toBeUndefined();
    }
  });
});
