VERDICT=go
ARTICLES=44
DRAFTS=0

# #1474 — совместимость схемы статей с gelato-blog

**Вердикт: `go` — вынести внедрение в отдельную карточку (материал №82, идеи №4871 и №4872).** Порог закрытия без правки: автостатьи обходят общий загрузчик или хотя бы одна существующая статья не проходит расширенную схему без изменения записи. Ни одно условие не выполнено: общий реестр используется, совместимы **44 из 44** статей. Здесь код не менялся.

Срез — локальная ссылка `origin/main` (`e6e054625b461f2639f34682bbacd269e657585c`), совпадает с `HEAD` ветки `hq/vera/1474`; удалённый репозиторий не опрашивался. Движок — Codex CLI; `df -B1 .`: свободно **10 866 847 744** байт при минимуме **1 610 612 736**.

## 0. Схема, загрузчик и два подтверждённых пути

`src/lib/blog.ts:14` объявляет тип `BlogPost`, `src/lib/blog.ts:2666` — массив `BLOG_POSTS: readonly BlogPost[]`, `src/lib/blog.ts:3650` — `getBlogPost`, который ищет точное совпадение `slug` в массиве и возвращает `null` при промахе. Это TypeScript-данные, а не frontmatter или документы Firestore. Отдельного парсера или runtime-валидатора схемы у загрузчика нет.

| Статья и происхождение | Определение и размер UTF-8 | Включение в реестр |
| --- | --- | --- |
| Авто: `hy-mt3-perevodchik-lokalno`, коммит `121e408` автора `gelato-blog`, предок проверенного `origin/main` | `src/lib/blog.ts:3630` — `slug`; объект с `src/lib/blog.ts:3629` — 2 243 байта, Markdown из `src/lib/blog.ts:2557` — 9 929 байт без экранирования TypeScript; весь файл — 429 871 байт. Тот же коммит добавляет `public/blog/hy-mt3-perevodchik-lokalno.webp` (84 680 байт). | Объект находится непосредственно в `BLOG_POSTS`, `body` ссылается на `HY_MT3_BODY` (`src/lib/blog.ts:3638`). |
| Редакционная: `proiznoshenie-imeni-bez-obucheniya`, коммит `7ca2797` «Add SpeechSplice pronunciation explainer (#1191)» | `src/lib/blog/proiznoshenie-imeni-bez-obucheniya.ts:3` — `NAME_PRONUNCIATION_POST: BlogPost` (объект 7 789 байт; файл 7 885 байт), `slug` на строке 4, Markdown на строке 12 (5 123 байта). Переиспользует `public/blog/kakuyu-neyroset-vybrat.webp` (149 368 байт). | Импорт `src/lib/blog.ts:7`, включение в `BLOG_POSTS` — `src/lib/blog.ts:3533`. |

После включения в `BLOG_POSTS` путь у двух образцов одинаков:

- **Страница:** `src/app/(app)/blog/[slug]/page.tsx:21` перечисляет слаги для `generateStaticParams`; `:29` получает статью для метаданных, `:93` — для HTML. Оба вызова идут в `getBlogPost`. Тело передаётся в `Markdown` (`:160`); канонический URL `https://gelato.education/blog/<slug>` формирует `src/lib/blog.ts:3654`. Получаются `/blog/hy-mt3-perevodchik-lokalno` и `/blog/proiznoshenie-imeni-bez-obucheniya`.
- **Список:** `src/app/(app)/blog/page.tsx:17` сортирует весь `BLOG_POSTS` по `published` от новых к старым; `:38` строит карточки, `:41` — ссылки `/blog/<slug>`.
- **Sitemap:** `src/app/sitemap.ts:38` строит записи для всего `BLOG_POSTS`, `:39` задаёт канонический URL, `:40` использует `updated` как `lastModified`, `:75` добавляет записи в результат. Остальные разделы карты могут использовать Firestore (`:20`); данные статей оттуда не читаются.
- **Черновики и видимость:** в `BlogPost` нет `draft`/`status`, а `published` — строка даты, не флаг. Нет фильтра по дате: наличие в `BLOG_POSTS` делает статью публичной в этом срезе. Из шести вынесенных в отдельные модули объектов все шесть зарегистрированы (`src/lib/blog.ts:3528`), включая материалы со старыми комментариями «для последующего добавления». Оформленных `BlogPost` вне массива в проверенных блог-модулях не найдено. `src/proxy.ts:36` использует тот же набор слагов, неизвестный получает 404 на `:42`. `src/app/llms.txt/route.ts:52` и `src/app/llms-full.txt/route.ts:44` также перечисляют этот реестр. Черновики или состояние вне Git на VM не проверялись.

## 1. Что записывает автоагент

Команда входной проверки `ls ~/gelato-blog | head` показала, что этого каталога в текущей среде нет. Исходник есть в `origin/main`: `agents/gelato-blog/README.md:3` описывает `~/gelato-blog/run.sh` как копию `bootstrap.sh`, а `agents/gelato-blog/bootstrap.sh:7`–`:10` показывают переход на `origin/main` и запуск репозиторного `run.sh`. Это версия логики агента в проверенном срезе, не инспекция живой VM; запись из `121e408` независимо подтверждает формат.

- `agents/gelato-blog/run.sh:61` запускает генератор, `:68` подаёт ему репозиторный промпт. **Запись статьи** описана в `agents/gelato-blog/prompt.md:52`–`:60`: в `src/lib/blog.ts` создаётся константа `<ИМЯ>_BODY` с Markdown в шаблонной строке, затем в конец `BLOG_POSTS` добавляется объект с `slug`, `title`, `lead`, `seoTitle`, `seoDescription`, `published`, `updated`, `topic`, `body` (ссылка на константу), `faq` (3–4 пары `question`/`answer`), `lessonPath: null` и `cover: '/blog/<slug>.webp'`. Обе даты — текущая дата UTC, переданная обвязкой; отдельного JSON или Markdown-файла статьи нет. Источники и ссылки внутри самого Markdown — не структурированные поля.
- `agents/gelato-blog/prompt.md:71` задаёт служебный результат `<slug> <имя-обложки>` или `NONE`; это не хранилище статей. Обвязка читает слаги (`agents/gelato-blog/run.sh:72`), кладёт обложку (`:91` или `:93`) и явно перезаписывает `src/lib/blog.ts` через `fs.writeFileSync` на `:100` для нормализации `cover`. `:107`–`:110` проверяют область изменений; `:158` проверяет присутствие слага; `:165`–`:167` коммитят и публикуют. Ничего из этого в разведке не запускалось.

## 2. Проверка совместимости и инвентаризация

Проверенный вариант добавляет только `shortAnswer?: string`, `sources?: readonly { url: string; date: string }[]`, `relatedLessons?: readonly { path: string; title: string }[]`. `date` — ISO-дата `YYYY-MM-DD`; обязательна внутри присутствующего элемента `sources`, а не у старой статьи. Старые поля, включая `lessonPath: string | null`, сохраняются.

Метод: `git show` на закреплённом SHA, AST TypeScript 5.9.3 и сравнение строгой семантической диагностики (`noEmit`, только блог-модули и `site.ts`) для исходного и расширенного типа. Три строки добавлялись **только в памяти**, данные не исполнялись. Диагностика **0 → 0**. Отдельно AST-проход по массиву разрешил все ссылки на импортированные объекты и тела; проверены непустые текстовые поля, уникальные слаги, даты, тип и элементы FAQ, допустимый `lessonPath`, и наличие файлов обложек в Git. Новые свойства проверялись бы только при наличии: каждое из трёх отсутствует у всех 44 записей. Итого **38 объектов в реестре + 6 импортов = 44 статьи, 44 совместимы**. В первичных проходах были ошибки инструмента проверки: виртуальный resolver не учитывал `./blog`, а AST-проход — форму `satisfies`. После учёта обоих случаев итоговый проход завершился успешно; ошибок статей не осталось.

Слаги в порядке `BLOG_POSTS`; ссылка указывает на поле `slug`. Все записи ниже — `OK`.

| № | Slug | Источник |
| --- | --- | --- |
| 1 | `ai-komanda-kak-realnaya-komanda` | `src/lib/blog.ts:2668` |
| 2 | `kuda-uhodyat-limity-ii` | `src/lib/blog.ts:2687` |
| 3 | `promt-inzhiniring-prostymi-slovami` | `src/lib/blog.ts:2705` |
| 4 | `kak-sekonomit-na-ii` | `src/lib/blog.ts:2723` |
| 5 | `zamenit-li-ii-moyu-rabotu` | `src/lib/blog.ts:2742` |
| 6 | `kakuyu-neyroset-vybrat` | `src/lib/blog.ts:2760` |
| 7 | `pochemu-neyroset-vret` | `src/lib/blog.ts:2779` |
| 8 | `vaybkoding-chto-eto` | `src/lib/blog.ts:2798` |
| 9 | `ii-agent-prostymi-slovami` | `src/lib/blog.ts:2816` |
| 10 | `szhatie-konteksta-ii` | `src/lib/blog.ts:2834` |
| 11 | `pamyat-ii-agenta` | `src/lib/blog.ts:2853` |
| 12 | `gemini-omni-video-novichku` | `src/lib/blog.ts:2872` |
| 13 | `otkrytye-modeli-video-i-ozvuchki` | `src/lib/blog.ts:2891` |
| 14 | `ii-agenty-s-celyu-vmesto-prompta` | `src/lib/blog.ts:2910` |
| 15 | `claude-fable-5-2-mythos-5-2-proverka` | `src/lib/blog.ts:2929` |
| 16 | `minimax-h3-image-novichku` | `src/lib/blog.ts:2948` |
| 17 | `lokalnoe-video-comfyui-ltx-hyperflow` | `src/lib/blog.ts:2967` |
| 18 | `chto-takoe-llm` | `src/lib/blog.ts:2986` |
| 19 | `claude-md-primer-chek-list` | `src/lib/blog.ts:3004` |
| 20 | `ii-revyu-koda-sovety-ne-ravno-oshibki` | `src/lib/blog.ts:3166` |
| 21 | `ii-skazal-87-procentov-kak-proverit` | `src/lib/blog.ts:3230` |
| 22 | `chuzhaya-komanda-dlya-ii` | `src/lib/blog.ts:3292` |
| 23 | `chto-takoe-rag` | `src/lib/blog.ts:3339` |
| 24 | `chto-takoe-mcp` | `src/lib/blog.ts:3357` |
| 25 | `minimax-h3-zonos3-ltx-zapusk` | `src/lib/blog.ts:3375` |
| 26 | `minimax-h3-video-iz-foto` | `src/lib/blog.ts:3394` |
| 27 | `gemini-4-hydrogen-carbon-agenty` | `src/lib/blog.ts:3413` |
| 28 | `hy4-flash-openrouter` | `src/lib/blog.ts:3432` |
| 29 | `kak-testirovat-ii-agenta-evals` | `src/lib/blog.ts:3451` |
| 30 | `vivid-montazh-video-claude-code` | `src/lib/blog.ts:3470` |
| 31 | `avtonomnye-ii-agenty-eksperiment` | `src/lib/blog.ts:3489` |
| 32 | `kesh-promptov-agentov` | `src/lib/blog.ts:3510` |
| 33 | `kak-claude-proveryaet-vozrast` | `src/lib/blog-claude-age.ts:4` |
| 34 | `kak-ustanovit-chatgpt-na-android` | `src/lib/blog-chatgpt-android.ts:6` |
| 35 | `kak-zagruzhat-dokumenty-v-chatgpt` | `src/lib/blog-chatgpt-documents.ts:6` |
| 36 | `neiroset-doma-bez-videokarty` | `src/lib/blog/neiroset-doma-bez-videokarty.ts:6` |
| 37 | `ii-po-15-minut-v-den` | `src/lib/blog/ii-po-15-minut-v-den.ts:4` |
| 38 | `proiznoshenie-imeni-bez-obucheniya` | `src/lib/blog/proiznoshenie-imeni-bez-obucheniya.ts:4` |
| 39 | `svoe-prilozhenie-dlya-angliyskogo-s-claude` | `src/lib/blog.ts:3535` |
| 40 | `inkling-2-mini-ollama-claude-code` | `src/lib/blog.ts:3554` |
| 41 | `hy4-otkrytye-vesa-together-ai` | `src/lib/blog.ts:3573` |
| 42 | `perenos-api-na-rust-agenty-claude` | `src/lib/blog.ts:3592` |
| 43 | `ocria-1-ollama-dokumenty-v-markdown` | `src/lib/blog.ts:3611` |
| 44 | `hy-mt3-perevodchik-lokalno` | `src/lib/blog.ts:3630` |

**Где отсутствие поля могло бы сломать вывод:**

| Поверхность | Сейчас | Ограничение для внедрения |
| --- | --- | --- |
| Страница | `src/app/(app)/blog/[slug]/page.tsx:96` и `:131` берут необязательный блок из карты по слагу; два ответа с примером и датированным источником в `src/lib/blog-answer-blocks.ts:12`. Прочие ответы/ссылки могут быть в Markdown. Есть CTA по слагу (`page.tsx:169`, `:175`) и отдельный `lessonPath` (`:198`). | Не читать `.map`/`.length` у отсутствующих массивов, не передавать `undefined` в текстовый форматтер, не форматировать отсутствующую/некорректную дату в `Intl` (`:144` — аналог для старого блока). Пустое поле не скрывает статью, не создаёт пустую секцию и не выключает старый CTA. |
| Список и sitemap | `src/app/(app)/blog/page.tsx:17` и `src/app/sitemap.ts:38` не читают новых полей. | Не ставить новые поля условием попадания в список/карту, не подменять `updated` датой источника: у старых статей она отсутствует. |
| schema.org | `src/app/(app)/blog/[slug]/page.tsx:56` формирует `Article`, `FAQPage` из обязательного `faq` (`:78`) и хлебные крошки (`:84`); `:105` сериализует JSON-LD. Ни одно из новых полей не требуется для текущей разметки. | Не заменять `faq` отсутствующим `shortAnswer` и не делать `post.sources.map` без проверки. Если позже добавлять `Article.citation`, выводить только непустые URL источников, видимых в HTML; сохранить текущие даты статьи, canonical и экранирование JSON-LD. |

## 3. Отдельная карточка внедрения: минимальная правка и красный тест

- `src/lib/blog.ts:14`: три необязательных объявления (141 байт). Не трогать значения `BLOG_POSTS` и `getBlogPost`.
- `src/app/(app)/blog/[slug]/page.tsx:96`: ~1 300–1 900 байт на условный вывод ответа и датированных источников перед обложкой, связанных уроков — после текста. Пустые значения не выводить; у источников принимать HTTP(S) URL и корректные ISO-даты, у уроков — внутренние пути. Существующую карту оставить резервом при отсутствии `shortAnswer`, `lessonPath` и CTA не убирать. Список, sitemap, JSON-LD, промпт, автостатьи и SEO-адреса не менять.
- `src/app/(app)/blog/[slug]/page.answer-block.test.tsx:43`: ~1 000–1 500 байт. В отдельном кейсе подменить результат `getBlogPost` для слага, которого нет в `BLOG_ANSWER_BLOCKS`, копией `hy-mt3-perevodchik-lokalno` с уникальным текстом ответа, одним источником и одним уроком. Проверить статический HTML: ответ до обложки, `href` источника и `<time datetime>`, ссылка урока после текста. На старой странице фикстура есть, но все три поля игнорируются — утверждения о новых блоках падают. Сохранить существующие два кейса карты и усилить кейс автостатьи без полей: исходный заголовок и `Article` остаются, новых секций нет. Красный тест здесь спроектирован, не запускался.

Итого ориентир: **2 440–3 540 изменённых байт** с тестом, без миграции и без изменённых URL. После отдельного внедрения проверить на проде авто- и редакционную страницы, их canonical, JSON-LD и присутствие в списке/sitemap; в этой разведке прод не проверялся.

**Vitest (только найдены, не запущены):**

- Рядом с загрузчиком: `src/lib/vibecoding-tryit-484.test.ts:3` импортирует `getBlogPost`; `src/lib/blog.test.ts` и тестов в `src/lib/blog/` нет. Рядом со страницей: `src/app/(app)/blog/[slug]/page.answer-block.test.tsx:1` (в т. ч. автостатья без блока на `:43`).
- Смежные прямые проверки для будущей карточки: `tests/blog-prerender.test.tsx:6` (страницы и реестр), `tests/blog-discoverability.test.ts:29` (sitemap и discoverability), `tests/breadcrumbs.test.tsx:1` (JSON-LD), `src/app/llms-full.txt/route.test.ts:6` (все статьи реестра). `tests/blog-agent-prompt-492.test.ts:55` проверяет промпт, который в предлагаемой правке не меняется.

Прочитаны локальные справки Next.js 16.2.9 по `generateStaticParams`, sitemap и JSON-LD. Сборка, установка, Vitest и автоагент не запускались. Обращений к облачным метаданным, ключам или токенам не было.

VERDICT=go
ARTICLES=44
DRAFTS=0
