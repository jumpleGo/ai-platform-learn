# Задача №1606 — ссылки на бесплатные уроки из блога

Старт: 2026-12-07 05:16:29 UTC. Свободно 8027803648 байт при минимуме 1610612736. Предел прогона — 20 минут, предел шага 0 — 10 минут. Движок: Codex CLI 0.167.0. Ветка `hq/vera/1606`, исходный `HEAD` — `209b82564028baeba23ff236733a3baa90162bc6`. Новый коммит не создан.

## Шаг 0: статьи без ссылки

**36 из 50** статей из `BLOG_POSTS` не содержат прямой ссылки на `/free/<слаг>` в Markdown-теле. Боковые блоки, FAQ и ссылки из других полей не учитывались. Подсчёт сделан до правок; рендер тела каждой статьи тем же компонентом `Markdown` с `nbspMarkdown`, что использует страница блога, подтвердил тот же список.

```sh
./node_modules/.bin/tsx -e 'import {BLOG_POSTS} from "./src/lib/blog"; const missing = BLOG_POSTS.filter(({body}) => !/\]\(\/free\/[a-z0-9-]+\)/.test(body)); console.log(missing.length); for (const {slug} of missing) console.log(slug);'
```

1. `ai-komanda-kak-realnaya-komanda`
2. `kuda-uhodyat-limity-ii`
3. `kak-sekonomit-na-ii`
4. `kakuyu-neyroset-vybrat`
5. `vaybkoding-chto-eto`
6. `szhatie-konteksta-ii`
7. `pamyat-ii-agenta`
8. `gemini-omni-video-novichku`
9. `otkrytye-modeli-video-i-ozvuchki`
10. `ii-agenty-s-celyu-vmesto-prompta`
11. `claude-fable-5-2-mythos-5-2-proverka`
12. `minimax-h3-image-novichku`
13. `lokalnoe-video-comfyui-ltx-hyperflow`
14. `claude-md-primer-chek-list`
15. `minimax-h3-zonos3-ltx-zapusk`
16. `minimax-h3-video-iz-foto`
17. `gemini-4-hydrogen-carbon-agenty`
18. `hy4-flash-openrouter`
19. `kak-testirovat-ii-agenta-evals`
20. `vivid-montazh-video-claude-code`
21. `avtonomnye-ii-agenty-eksperiment`
22. `kesh-promptov-agentov`
23. `kak-claude-proveryaet-vozrast`
24. `kak-ustanovit-chatgpt-na-android`
25. `kak-zagruzhat-dokumenty-v-chatgpt`
26. `proiznoshenie-imeni-bez-obucheniya`
27. `svoe-prilozhenie-dlya-angliyskogo-s-claude`
28. `inkling-2-mini-ollama-claude-code`
29. `hy4-otkrytye-vesa-together-ai`
30. `perenos-api-na-rust-agenty-claude`
31. `ocria-1-ollama-dokumenty-v-markdown`
32. `hy-mt3-perevodchik-lokalno`
33. `dots-chatgpt-chto-eto`
34. `hy4-flash-besplatno-opencode`
35. `qwen4-ollama-claude-code`
36. `minimax-m4-api`

## Результат и проверки

- Порог в 5 статей пройден, но внесение ссылок заблокировано: тест из №1588 в `tests/blog-discoverability.test.ts:31` требует ровно 12 строк со ссылками формата `](/free/<слаг>)` в исходнике. Сейчас таких строк 12; даже одно добавление в обычном формате изменит число на 13. Разрешение на изменение теста не дано. Подменять формат ссылок для обхода проверки не стали.
- `npm test -- tests/blog-discoverability.test.ts tests/blog-free-links.test.ts`: **6 из 6** на исходном коде. Соседний тест проверяет, что ссылки после рендера ведут к опубликованным урокам. Маршрут `src/app/(app)/free/[slug]/page.tsx` использует тот же каталог опубликованных уроков. Полный набор тестов не запускался.
- Добавлено 0 ссылок, удалено 0. Статьи, слаги, редиректы, автостатьи `gelato-blog` и тесты не изменены. Порог закрытия не достигнут. Для продолжения нужно разрешение на точное обновление ожидаемого числа строк вместе с добавлением ссылок.
- Гипотеза: тематические ссылки увеличат число открытий бесплатных уроков из блога. После выкатки проверить переходы и в PostHog сверить события открытия урока с `courseId=free` и `source=blog`, исключив проверочные визиты. Выкатки, проверки на проде и оценки эффекта в этом прогоне не было.
