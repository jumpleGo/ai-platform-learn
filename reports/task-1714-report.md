DISK_FREE_BYTES=8583483392; TIME_LIMIT_MIN=20; INSTALL_MIN_BYTES=1610612736

# #1714 — OG-картинка бесплатного урока gstack

- Движок: Node v24.22.1; npm/npx 11.19.1. Ветка: hq/vera/1714.
- Установка не выполнялась: на старте свободно 8583483392 байт, что выше минимума 1610612736 байт.
- Причина: страница `/free/[slug]` переопределяет `openGraph` и `twitter` без `images`, хотя в корневом layout fallback уже был.
- Исправление: в общей `generateMetadata` добавлен абсолютный `https://gelato.education/og-gelato.png` в `openGraph.images` и `twitter.images` с alt из заголовка урока.
- Канонические адреса, тексты, редиректы, конфигурация Next.js и данные уроков не менялись.
- Новый metadata-тест проверяет точный абсолютный fallback для всех опубликованных standalone-уроков, включая `gstack-praktikum`.

## Проверки

- `npx tsc --noEmit -p .` — pass.
- `npx vitest run tests/free-lesson-metadata-1714.test.ts tests/free-lessons.test.ts tests/free-lesson-gstack-572.test.ts` — pass, 3 файла / 19 тестов.
- `git diff --check` — pass.
- `https://gelato.education/og-gelato.png` — HTTP 200, `image/png`.
- Порог достигнут: у `gstack-praktikum` metadata содержит абсолютный `og:image` и `twitter:image`; у всех остальных опубликованных бесплатных уроков fallback также присутствует.
- Полный набор и сборка не запускались: их выполняет платформа при ревью.
- Выкатка и проверка на проде не выполнялись в этом запуске.

## Файлы

- `src/app/(app)/free/[slug]/page.tsx`
- `tests/free-lesson-metadata-1714.test.ts`
- `reports/task-1714-report.md` (отчёт, не входит в DIFF_BYTES)

COMMIT=e1f31cb0724a0442f2551382c8dbb91507efe8a7
COMMIT_CREATED=no
TESTS=pass
FILES=2
DIFF_BYTES=2764
