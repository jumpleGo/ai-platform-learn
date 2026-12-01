# Задача 1474: поля на странице статьи

## До правки

Страница и схема без изменений относительно `c72d14f7b5fe2f0e5018c67b951fc6a73c204599`.
Команда: `npx vitest run tests/blog-article-fields-1474.test.tsx`.
Код выхода: `1`.

```text

 RUN  v4.1.8 /home/painsearchdev/agent-hq/workspaces/vera/1474

 ❯ tests/blog-article-fields-1474.test.tsx (4 tests | 3 failed) 135ms
   × renders the short answer in an article section 77ms
   × renders only HTTP(S) sources with valid ISO calendar dates 10ms
   × renders related lessons only for internal /courses/ paths 12ms

⎯⎯⎯⎯⎯⎯⎯ Failed Tests 3 ⎯⎯⎯⎯⎯⎯⎯

 FAIL  tests/blog-article-fields-1474.test.tsx > renders the short answer in an article section
AssertionError: expected '' to contain 'Краткое объяснение.'

- Expected
+ Received

- Краткое объяснение.

 ❯ tests/blog-article-fields-1474.test.tsx:56:46
     54|   const shortAnswer = 'Краткое объяснение.';
     55|   const html = await renderArticle({ shortAnswer });
     56|   expect(section(html, 'post-short-answer')).toContain(shortAnswer);
       |                                              ^
     57| });
     58|

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/3]⎯

 FAIL  tests/blog-article-fields-1474.test.tsx > renders only HTTP(S) sources with valid ISO calendar dates
AssertionError: expected '' to contain 'href="https://example.com/documentati…'

- Expected
+ Received

- href="https://example.com/documentation"

 ❯ tests/blog-article-fields-1474.test.tsx:63:21
     61|   const sources = section(html, 'post-sources');
     62|   for (const { url, date } of validSources) {
     63|     expect(sources).toContain(`href="${url}"`);
       |                     ^
     64|     expect(sources).toContain(`<time dateTime="${date}">`);
     65|   }

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[2/3]⎯

 FAIL  tests/blog-article-fields-1474.test.tsx > renders related lessons only for internal /courses/ paths
AssertionError: expected '' to contain 'href="/courses/example/lessons/3"'

- Expected
+ Received

- href="/courses/example/lessons/3"

 ❯ tests/blog-article-fields-1474.test.tsx:72:19
     70|   const html = await renderArticle({ relatedLessons: [validLesson, ...…
     71|   const lessons = section(html, 'post-related-lessons');
     72|   expect(lessons).toContain(`href="${validLesson.path}"`);
       |                   ^
     73|   expect(lessons).toContain(validLesson.title);
     74|   for (const { title } of invalidLessons) expect(html.includes(title),…

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[3/3]⎯


 Test Files  1 failed (1)
      Tests  3 failed | 1 passed (4)
   Start at  08:30:23
   Duration  1.86s (transform 846ms, setup 0ms, import 1.25s, tests 135ms, environment 0ms)
```

Три проверки новых блоков упали из-за отсутствующей разметки. Проверка совместимости статьи без новых полей прошла уже на старой странице.

## Правка

- Страница выводит непустой `shortAnswer` перед обложкой. Если его нет, прежний блок из `BLOG_ANSWER_BLOCKS` остаётся без изменений.
- Раздел источников показывает только абсолютные HTTP(S) URL с действительными календарными датами `YYYY-MM-DD`. Раздел связанных уроков показывает только внутренние пути, которые после нормализации остаются внутри `/courses/`.
- Отсутствующие поля и списки без валидных элементов не добавляют разметку. Схема, тексты автостатей, маршруты, canonical, список и карта сайта не менялись.

## Проверки после правки

Первый прогон после правки: три проверки прошли, одна не учла неразрывный пробел в названии урока, добавляемый типографикой сайта. В тесте пробел нормализован перед сравнением текста; проверка ссылки и отсев внешних уроков не менялись. Финальную версию того же теста повторно запустили на неизменённой странице: код выхода `1`, те же три падения и одна успешная проверка. После возврата правки выполнены следующие прогоны:

| Команда | Код выхода | Результат |
| --- | ---: | --- |
| `npx vitest run tests/blog-article-fields-1474.test.tsx` | 0 | 1 файл, 4 проверки прошли. |
| `npx vitest run tests/blog` | 0 | 10 файлов, 67 проверок прошли, 2 штатных `it.fails` (`blog-claude-md` и `blog-foreign-command`). |
| `npx tsc --noEmit -p .` | 0 | Без ошибок. |

Изменены только `src/app/(app)/blog/[slug]/page.tsx`, `tests/blog-article-fields-1474.test.tsx` и этот отчёт. Полный набор не запускался; коммит и выкатка не выполнялись. Движок: `codex-cli 0.167.0`.
