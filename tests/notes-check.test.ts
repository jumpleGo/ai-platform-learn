import { describe, expect, it } from 'vitest';
import { checkLessonNotes } from '@/lib/notes-check';

describe('checkLessonNotes', () => {
  it('находит пропавшее число', () => {
    expect(checkLessonNotes('Подождите 30 секунд.', '30. Подождите 130 секунд.')).toEqual({
      missingNumbers: ['30'],
      missingCommands: [],
      missingLinks: [],
    });
  });

  it('находит изменённую команду', () => {
    expect(checkLessonNotes('Выполните `npm run dev`.', 'Выполните `npm run dev -- --watch`.')).toEqual({
      missingNumbers: [],
      missingCommands: ['npm run dev'],
      missingLinks: [],
    });
  });

  it('находит пропавшую ссылку', () => {
    expect(checkLessonNotes('Читайте [гайд](https://example.test/guide-2).', 'Читайте гайд.')).toEqual({
      missingNumbers: [],
      missingCommands: [],
      missingLinks: ['https://example.test/guide-2'],
    });
  });

  it('не находит расхождений, когда всё совпало', () => {
    const raw = 'Подождите 3,5 минуты.\n```sh\nnpm run dev\n```\nГайд: https://example.test/guide.';
    const markdown = '1. Подождите **3,5 минуты**.\n2. Выполните `npm run dev`.\n3. [Инструкция](https://example.test/guide).';

    expect(checkLessonNotes(raw, markdown)).toEqual({
      missingNumbers: [],
      missingCommands: [],
      missingLinks: [],
    });
  });
});
