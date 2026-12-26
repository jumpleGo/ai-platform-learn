// Напоминание о следующем уроке: файл календаря (RFC 5545) собирается и скачивается в браузере.
import { SITE_URL } from '@/lib/site';

export type NextLesson = { title: string; path: string };

const DURATION_MS = 15 * 60 * 1000;
const MAX_LINE_BYTES = 75;
// Сразу после нажатия освобождать адрес нельзя: Safari ещё не успел прочитать файл
const REVOKE_DELAY_MS = 40_000;

function escapeText(value: string): string {
  return value.replace(/[\\;,]/g, '\\$&').replace(/\r\n|\r|\n/g, '\\n');
}

// Длина считается в байтах, а режем между символами: русская буква занимает два байта
function foldLine(line: string): string {
  const encoder = new TextEncoder();
  let folded = '';
  let bytes = 0;
  for (const char of line) {
    const size = encoder.encode(char).length;
    if (bytes + size > MAX_LINE_BYTES) {
      folded += '\r\n ';
      bytes = 1;
    }
    folded += char;
    bytes += size;
  }
  return folded;
}

// 2026-01-31T09:05:00.000Z → 20260131T090500
function formatDateTime(ms: number): string {
  return new Date(ms).toISOString().slice(0, 19).replace(/[-:]/g, '');
}

export function buildLessonReminder({ title, path }: NextLesson, now: Date): string {
  const url = `${SITE_URL}${path}`;
  // Местные дата и время без пояса: через UTC считаем только календарь, перевод часов их не сдвинет
  const start = Date.UTC(
    now.getFullYear(), now.getMonth(), now.getDate() + 1,
    now.getHours(), now.getMinutes(), now.getSeconds(),
  );
  const stamp = formatDateTime(now.getTime());
  const summary = escapeText(`Следующий урок: ${title}`);
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//GELATO//Lesson reminder//RU',
    'BEGIN:VEVENT',
    `UID:${stamp}-${Math.random().toString(36).slice(2)}@gelato.education`,
    `DTSTAMP:${stamp}Z`,
    `DTSTART:${formatDateTime(start)}`,
    `DTEND:${formatDateTime(start + DURATION_MS)}`,
    `SUMMARY:${summary}`,
    `DESCRIPTION:${escapeText(`Открыть урок: ${url}`)}`,
    `URL:${url}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${summary}`,
    'TRIGGER:PT0S',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].map(foldLine).join('\r\n');
}

export function downloadLessonReminder(nextLesson: NextLesson) {
  const file = new Blob([buildLessonReminder(nextLesson, new Date())], { type: 'text/calendar;charset=utf-8' });
  const href = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = href;
  link.download = 'gelato-next-lesson.ics';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(href), REVOKE_DELAY_MS);
}
