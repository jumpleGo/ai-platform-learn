import { describe, expect, it } from 'vitest';
import { courseContinueHint } from '@/lib/course-continue-hint';

describe('courseContinueHint', () => {
  it('показывает название и длительность в минутах', () => {
    expect(courseContinueHint('Первый агент', 720, false)).toBe('«Первый агент» · 12 мин');
  });

  it.each([
    [1, 1],
    [89, 1],
    [90, 2],
  ])('округляет %i сек до %i мин', (durationSec, minutes) => {
    expect(courseContinueHint('Первый агент', durationSec, false)).toBe(`«Первый агент» · ${minutes} мин`);
  });

  it.each([null, undefined, 0, -60])('без длительности (%s) оставляет только название', (durationSec) => {
    expect(courseContinueHint('Первый агент', durationSec, false)).toBe('«Первый агент»');
  });

  it('ничего не показывает, когда все уроки пройдены', () => {
    expect(courseContinueHint('Первый агент', 720, true)).toBeNull();
  });

  it.each(['', '   '])('ничего не показывает при пустом названии («%s»)', (title) => {
    expect(courseContinueHint(title, 720, false)).toBeNull();
  });

  it('сохраняет регистр названия', () => {
    expect(courseContinueHint('Знакомство с ChatGPT', 300, false)).toBe('«Знакомство с ChatGPT» · 5 мин');
  });
});
