# Отчёт по задаче #1661

- Ветка: `hq/vera/1661`. `HEAD`: `ce036cc55b6bf0e2f348e69c0e1ff16ec4b81d4c`. Новый коммит не создавался.
- Движок: `gpt-6.2-sol`. Первая команда не нашла модель в переменных окружения; она подтверждена по локальным данным сеанса Codex.
- До правки `rg --count '\]\(/free/[a-z0-9-]+\)' src/lib/blog.ts` вернула 18 строк со ссылками на отдельные уроки. Из 21 строки с `/free` ещё 3 ведут на каталог, поэтому тест их не учитывает. Ссылка на `/free/raspoznavanie-rechi-i-golosovoy-pomoshchnik` уже есть в блоге.
- В `tests/blog-discoverability.test.ts` заменены только два значения: `17` на `18` в названии проверки и в аргументе `toHaveLength`. `src/lib/blog.ts` не менялся. `git diff --check` прошла. `apply_patch` не был в `PATH`; правка выполнена встроенным обработчиком Codex.

## Проверка

```bash
export PATH=$HOME/.local/node/bin:$PATH && npm_config_offline=true npm_config_yes=false npx vitest run tests/blog-discoverability.test.ts tests/blog-voice-lesson-links.test.tsx
```

Порог достигнут: 2 из 2 файлов прошли, 6 тестов прошли, 0 упало. Полный набор не запускался; установок, сборок и выкатки не было.

К серверам метаданных облака не обращался; облачные ключи и токены не получал, не читал и не использовал.
