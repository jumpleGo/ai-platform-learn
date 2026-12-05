# Аудит следующего шага после бесплатных уроков — #1553

**Итог: 7 из 16 уроков не дают прямой ссылки на следующий урок или курс.** Все семь — отдельные практикумы. Внизу у них есть кнопка «Выбрать следующий бесплатный урок», но она ведёт в каталог `/free`, а не в конкретный урок (`src/app/(app)/free/[slug]/page.tsx:77`, `src/app/(app)/free/page.tsx:37`).

## Что проверено

- Снимок `main`: `24f3a6820a5d766869da1700d2c45642a77966a7`, совпадает с локальной `origin/main`. Код прочитан через `git show` из этого коммита, не из рабочей ветки.
- В выборке пять уроков `claude-code` из `LESSONS`, вводный урок `AGENTS_INTRO_LESSON` и десять опубликованных `STANDALONE_FREE_LESSONS` из `src/lib/free-lessons.ts`. Другие уроки из базы в выборку не входят.
- Считал ссылку на конкретный урок или курс в конце страницы либо в финальной секции материала. Каталог, ссылки на источники, якоря внутри урока и ленту роликов не считал. Ссылки в раскрывающихся секциях считал: `PracticumSections` передаёт их в `Markdown` (`src/components/practicum-sections.tsx:65`), где они становятся `<a href={href}>` (`src/components/markdown.tsx:52`). По умолчанию открыта только первая секция (`src/components/practicum-sections.tsx:53`), поэтому три прямые ссылки в практикумах не видны без раскрытия.
- Только статический аудит. Продакшен, БД, аналитику и влияние на `retention_w1` не проверял. Сетевых запросов и целевых тестов не запускал; кроме отчёта файлы не менял.

## Команды для воспроизведения

Выполнить блок из корня репозитория, затем команду из нужной строки таблицы. Номера строк относятся к указанному коммиту.

```bash
set -o pipefail
base=24f3a6820a5d766869da1700d2c45642a77966a7
lesson_data=src/lib/free-lessons.ts
video_page='src/app/(app)/courses/[courseSlug]/lessons/[lessonNumber]/page.tsx'
practicum_page='src/app/(app)/free/[slug]/page.tsx'

source_lines() {
  printf '\n--- %s ---\n' "$1"
  git show "$base:$1" | nl -ba | sed -n "$2"
}

video_evidence() {
  source_lines "$lesson_data" "2p;62p;${1}p;169p;189p;207p"
  source_lines "$video_page" '207,209p;408,418p'
  source_lines src/components/free-lesson-funnel.tsx '25,27p;49,56p;110,113p'
  source_lines src/components/free-lesson-cta.tsx '21,22p'
}

intro_evidence() {
  source_lines "$lesson_data" '39,45p'
  source_lines "$video_page" '194,195p;419p'
  source_lines src/components/agents-intro-next-step.tsx '18,25p'
}

practicum_evidence() {
  source_lines "$lesson_data" "${1},${2}p" |
    awk -v first="$1" -v last="$2" \
      '$1 ~ /^[0-9]+$/ && ($1 <= first + 1 || $1 >= last - 3 || /\]\(|href=|https?:\/\//)'
  source_lines "$practicum_page" '72,80p'
}
```

У пяти уроков `claude-code` ссылка под видео строится через `buildProgramUrl` (`src/app/(app)/courses/[courseSlug]/lessons/[lessonNumber]/page.tsx:209`, `src/lib/free-lessons.ts:189`) и рендерится вне экспериментального блока (`src/components/free-lesson-funnel.tsx:111`). Она ведёт на `/courses/vibecoding` с параметрами атрибуции либо на `/courses/vibecoding#pricing` при входе с лендинга (`src/components/free-lesson-funnel.tsx:26`). Подтверждать наличие следующего видео в БД для зачёта этих уроков не нужно.

## Доказательства по каждому уроку

| Урок | Прямой переход | Команда | Строка-доказательство |
| --- | --- | --- | --- |
| `/courses/claude-code/lessons/1` | Курс | `video_evidence '65,66'` | `src/lib/free-lessons.ts:65` — запись № 1; `src/components/free-lesson-funnel.tsx:111` — ссылка на `/courses/vibecoding`. |
| `/courses/claude-code/lessons/2` | Курс | `video_evidence '84,85'` | `src/lib/free-lessons.ts:84` — запись № 2; `src/components/free-lesson-funnel.tsx:111` — ссылка на `/courses/vibecoding`. |
| `/courses/claude-code/lessons/3` | Курс | `video_evidence '104,105'` | `src/lib/free-lessons.ts:104` — запись № 3; `src/components/free-lesson-funnel.tsx:111` — ссылка на `/courses/vibecoding`. |
| `/courses/claude-code/lessons/4` | Курс | `video_evidence '125,126'` | `src/lib/free-lessons.ts:125` — запись № 4; `src/components/free-lesson-funnel.tsx:111` — ссылка на `/courses/vibecoding`. |
| `/courses/claude-code/lessons/5` | Курс | `video_evidence '145,146'` | `src/lib/free-lessons.ts:145` — запись № 5; `src/components/free-lesson-funnel.tsx:111` — ссылка на `/courses/vibecoding`. |
| `/courses/claude-code-agents/lessons/1` | Курс | `intro_evidence` | `src/app/(app)/courses/[courseSlug]/lessons/[lessonNumber]/page.tsx:419` — `AgentsIntroNextStep`; `src/components/agents-intro-next-step.tsx:19` — ссылка на `/courses/claude-code-agents`. |
| `/free/gstack-praktikum` | Нет | `practicum_evidence 233 401` | `src/lib/free-lessons.ts:400` — техническая ссылка на README; ниже только каталог. |
| `/free/proverka-otvetov-ii` | Нет | `practicum_evidence 403 522` | `src/lib/free-lessons.ts:521` — ответ к последнему упражнению; якорь на строке 508 ведёт внутри урока. Ниже только каталог. |
| `/free/kak-ustroen-ii-agent` | Нет | `practicum_evidence 524 584` | `src/lib/free-lessons.ts:583` — что сохранить по итогам упражнения; ниже только каталог. |
| `/free/sam-i-ii` | Нет | `practicum_evidence 586 651` | `src/lib/free-lessons.ts:650` — ответ на вопрос; ниже только каталог. |
| `/free/chto-umeet-ii` | Нет | `practicum_evidence 653 734` | `src/lib/free-lessons.ts:733` — вывод упражнения; ниже только каталог. |
| `/free/doverie-k-ii` | Нет | `practicum_evidence 736 796` | `src/lib/free-lessons.ts:795` — ответ на вопрос; ниже только каталог. |
| `/free/kak-sdelan-rolik` | Нет | `practicum_evidence 798 876` | `src/lib/free-lessons.ts:869` — ссылка на `/reels`, не на урок или курс; после ответа на строке 875 только каталог. |
| `/free/roditeli-ravnye-doli` | Урок | `practicum_evidence 878 941` | `src/lib/free-lessons.ts:940` — ссылка на `/free/proverka-otvetov-ii` в секции «Продолжение». |
| `/free/nutriciologi-svoya-zametka` | Урок | `practicum_evidence 943 1016` | `src/lib/free-lessons.ts:1015` — ссылка на `/free/proverka-otvetov-ii` в секции «6. Продолжение». |
| `/free/odna-model-raznye-rezultaty` | Урок | `practicum_evidence 1018 1048` | `src/lib/free-lessons.ts:1047` — ссылка «Дальше» на `/free/proverka-otvetov-ii`. |
