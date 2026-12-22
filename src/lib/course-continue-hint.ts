/**
 * Строка о следующем уроке под кнопкой входа в курс: «Название» · N мин.
 * Без длительности — только название; null — показывать нечего.
 */
export function courseContinueHint(
  title: string,
  durationSec: number | null | undefined,
  allCompleted: boolean,
): string | null {
  const name = title.trim();
  if (allCompleted || !name) return null;
  if (!durationSec || durationSec <= 0) return `«${name}»`;
  return `«${name}» · ${Math.max(1, Math.round(durationSec / 60))} мин`;
}
