DISK_FREE_BYTES=8440385536; TIME_LIMIT_MIN=20; INSTALL_MIN_BYTES=1610612736
ENGINE=codex-cli 0.167.0

# #1715 — заголовки безопасности Next.js

- Ветка: `hq/vera/1715`.
- Стартовое свободное место: 8440385536 байт, выше минимума 1610612736 байт.
- `src/middleware.ts` отсутствует; `src/proxy.ts` прочитан и не задаёт `Strict-Transport-Security` или `X-Content-Type-Options`.
- В `next.config.ts` уже было правило `headers()` для `/scene/:path*`; оно сохранено без изменений.
- Добавлено глобальное правило `source: '/:path*'` с `Strict-Transport-Security: max-age=31536000; includeSubDomains` и `X-Content-Type-Options: nosniff`.
- Новый тест читает `next.config.ts`, находит глобальное правило и проверяет точные значения обоих заголовков. Без глобального правила он падает на `expect(globalRule).toBeDefined()`.
- Вход шага 0: `../1713/memory/step0-1713.txt`, SHA-256 `15d9e5dba4d89881edd2fbb37c675f93acef329eef62e9676d166a80cd93a270` совпал с переданным.

## Проверки

- `npx --no-install vitest run tests/security-headers-1715.test.ts tests/legacy-lesson-redirect.test.ts tests/vibecoding-canonical-redirect.test.ts` — pass, 3 файла, 16 passed и 2 expected fail.
- `npx --no-install tsc --noEmit` — pass.
- `git diff --check` — pass.
- Полный набор тестов и сборка не запускались: их выполняет платформа при ревью.
- Выкатка и проверка `curl -I` на пяти адресах в этом запуске не выполнялись; после выкатки требуется подтвердить оба заголовка на `/`, `/blog`, `/courses`, `/free/gstack-praktikum` и `/faq`.

## Файлы

- `next.config.ts`
- `tests/security-headers-1715.test.ts`
- `reports/task-1715-report.md`

COMMIT=fa26b10fb9e598271ddc738e24ca9f8d7c4aa861
COMMIT_CREATED=no
TESTS=pass
FILES=2
