DISK_BYTES=7365079040; TIME_LIMIT_MIN=15

# #1526 — проверка HTML статей без JavaScript

**Вывод: правка не нужна.** На всех трёх страницах сервер отдаёт первый абзац в `<p>`, дату обновления в метаданных HTML и обычные ссылки на связанные материалы. Отдельной видимой даты с пометкой «Обновлено» нет: `<time>` в шапке показывает дату публикации. Критерий задачи — наличие даты обновления в сыром HTML, а не в видимом тексте.

## Адреса и результаты

Маршрут `src/app/(app)/blog/[slug]/page.tsx:105` получает `slug` из параметров URL и выбирает статью по нему. `src/lib/blog.ts:3897` формирует канонический URL как `${SITE_URL}/blog/${slug}`; `SITE_URL` задан в `src/lib/site.ts:5`. `rel="canonical"` в каждом ответе совпал с запрошенным адресом.

| Точный путь | Запись слага | HTTP / байт тела | Первый абзац | Дата обновления (Open Graph и JSON-LD) | Ссылка в тексте |
| --- | --- | ---: | --- | --- | --- |
| `/blog/claude-fable-5-2-mythos-5-2-proverka` | `src/lib/blog.ts:3106` | 200 / 170963 | Да, `src/lib/blog.ts:1052` | Да, `2026-11-10` (`src/lib/blog.ts:3112`) | «про лимиты» → `/blog/kuda-uhodyat-limity-ii` (`src/lib/blog.ts:1074`) |
| `/blog/minimax-h3-zonos3-ltx-zapusk` | `src/lib/blog.ts:3553` | 200 / 193213 | Да, `src/lib/blog.ts:1335` | Да, `2026-11-14` (`src/lib/blog.ts:3559`) | «про локальное видео в ComfyUI» → `/blog/lokalnoe-video-comfyui-ltx-hyperflow` (`src/lib/blog.ts:1434`) |
| `/blog/kak-testirovat-ii-agenta-evals` | `src/lib/blog.ts:3629` | 200 / 185558 | Да, `src/lib/blog.ts:1695` | Да, `2026-11-17` (`src/lib/blog.ts:3635`) | «про AI-команду» → `/blog/ai-komanda-kak-realnaya-komanda` (`src/lib/blog.ts:1742`) |

Дословные начала первых абзацев (неразрывные пробелы приведены к обычным):

- Claude Fable / Mythos: «Дайте Claude Fable 5.2, Mythos 5.2 и модели, которой уже пользуетесь, одни и те же рабочие задания — например, исправить ошибку в коде.»
- MiniMax / ZONOS / LTX: «Для видео со звуком скачайте MiniMax-H3 и запустите её через SGLang — программу для работы с моделями.»
- Эвалы: «Чтобы проверить ИИ-агента (помощника, который сам выполняет шаги задачи), соберите задания из его обычной работы и заранее запишите, какой ответ или действие ждёте в каждом случае.»

## Метод проверки

4 декабря 2026, 17:53:05 UTC. Исходники: `hq/vera/1526`, `f4128ee`. Для каждого пути запрос выполнен без перехода по редиректам и без запуска JavaScript:

```sh
curl -q --noproxy '*' --proto '=https' --silent --show-error \
  --connect-timeout 8 --max-time 25 --header 'Accept: text/html' \
  --header 'Accept-Encoding: identity' --output - \
  --write-out '\n__CURL_WRITE_OUT__%{http_code}\t%{size_download}\t%{content_type}\t%{url_effective}\t%{redirect_url}\n' \
  "https://gelato.education${path}"
```

- Все три запроса вернули `text/html; charset=utf-8`. `size_download` совпал с длиной тела в байтах, без заголовков и строки `--write-out`.
- Полный текст первого абзаца каждого `body` совпал с текстом `<p>` внутри `<article>` после декодирования сущностей, нормализации пробелов и снятия Markdown-разметки встроенного кода. Текст внутри скриптов не засчитывался. Тело передаётся в `Markdown` в `src/app/(app)/blog/[slug]/page.tsx:203`, абзац становится `<p>` в `src/components/markdown.tsx:117`.
- В каждом ответе есть `<meta property="article:modified_time">` и `Article.dateModified` в JSON-LD. Оба значения совпадают с `updated` статьи. Они формируются в `src/app/(app)/blog/[slug]/page.tsx:58` и `src/app/(app)/blog/[slug]/page.tsx:85`; видимый `<time>` использует `published` в `src/app/(app)/blog/[slug]/page.tsx:143`.
- Ссылки из таблицы найдены как `<a href>` в тексте статьи. Кроме того, на каждой странице секция «Читать дальше» содержит 46 ссылок на другие статьи, в том числе `/blog/ai-komanda-kak-realnaya-komanda`. Секция формируется в `src/app/(app)/blog/[slug]/page.tsx:278`.

`PAGES=3`, `PARAGRAPH_OK=3/3`, `DATE_OK=3/3`, `LINKS_OK=3/3`. Код, слаги и редиректы не менялись. Тесты не запускались.
