# #1661 — повторная проверка шага 0

Исходник `/tmp/step0-1661-voice-links.md` отсутствует. Это новый отчёт по той же проверке, не копия отчёта с ожидаемым SHA-256 `37a7cf185559fdfba1b93a0f9060b8348265cd7caec047e53c98d13890eb4a6c`.

## Слаг урока до правок

`rg -n -F raspoznavanie-rechi-i-golosovoy-pomoshchnik -- src`:

```text
src/lib/free-lessons.ts:1064:    slug: 'raspoznavanie-rechi-i-golosovoy-pomoshchnik',
```

Урок опубликован. `standaloneFreeLessonPath` задаёт путь `/free/raspoznavanie-rechi-i-golosovoy-pomoshchnik`.

## Совпадения в данных блога до правок

`rg -in -o 'голос[[:alpha:]]*|реч[ьи][[:alpha:]]*|ассистент[[:alpha:]]*' src/lib/blog.ts src/lib/blog-*.ts src/lib/blog/`:

```text
src/lib/blog-chatgpt-documents.ts:51:речи
src/lib/blog-chatgpt-documents.ts:71:речи
src/lib/blog-claude-age.ts:16:речи
src/lib/blog-claude-age.ts:20:речи
src/lib/blog-claude-age.ts:72:речи
src/lib/blog/ii-po-15-minut-v-den.ts:46:речи
src/lib/blog/proiznoshenie-imeni-bez-obucheniya.ts:16:Речь
src/lib/blog/proiznoshenie-imeni-bez-obucheniya.ts:16:речи
src/lib/blog/proiznoshenie-imeni-bez-obucheniya.ts:16:речи
src/lib/blog/proiznoshenie-imeni-bez-obucheniya.ts:24:речь
src/lib/blog/proiznoshenie-imeni-bez-obucheniya.ts:28:голос
src/lib/blog/proiznoshenie-imeni-bez-obucheniya.ts:45:голос
src/lib/blog.ts:164:речь
src/lib/blog.ts:184:голос
src/lib/blog.ts:184:голос
src/lib/blog.ts:186:речи
src/lib/blog.ts:208:голос
src/lib/blog.ts:290:речи
src/lib/blog.ts:339:голос
src/lib/blog.ts:407:голос
src/lib/blog.ts:582:голос
src/lib/blog.ts:673:ассистент
src/lib/blog.ts:711:речи
src/lib/blog.ts:733:речь
src/lib/blog.ts:823:речи
src/lib/blog.ts:825:речи
src/lib/blog.ts:843:речи
src/lib/blog.ts:846:речи
src/lib/blog.ts:847:речи
src/lib/blog.ts:867:речь
src/lib/blog.ts:867:голос
src/lib/blog.ts:911:речь
src/lib/blog.ts:928:речи
src/lib/blog.ts:955:голос
src/lib/blog.ts:958:ассистент
src/lib/blog.ts:962:речи
src/lib/blog.ts:983:речь
src/lib/blog.ts:983:голос
src/lib/blog.ts:983:голос
src/lib/blog.ts:1245:голос
src/lib/blog.ts:1245:голос
src/lib/blog.ts:1312:ассистент
src/lib/blog.ts:1340:ассистент
src/lib/blog.ts:1419:голос
src/lib/blog.ts:1440:голос
src/lib/blog.ts:1440:голос
src/lib/blog.ts:1470:голос
src/lib/blog.ts:1470:голос
src/lib/blog.ts:1513:речь
src/lib/blog.ts:1515:речь
src/lib/blog.ts:1523:голос
src/lib/blog.ts:1525:голос
src/lib/blog.ts:1527:голос
src/lib/blog.ts:1527:голос
src/lib/blog.ts:1527:голос
src/lib/blog.ts:1535:речь
src/lib/blog.ts:1540:голос
src/lib/blog.ts:1629:речи
src/lib/blog.ts:1664:речи
src/lib/blog.ts:1666:речи
src/lib/blog.ts:1768:речи
src/lib/blog.ts:1790:речь
src/lib/blog.ts:1857:речи
src/lib/blog.ts:1931:речи
src/lib/blog.ts:1971:речи
src/lib/blog.ts:1983:речи
src/lib/blog.ts:2012:речи
src/lib/blog.ts:2033:речи
src/lib/blog.ts:2041:речи
src/lib/blog.ts:2128:голос
src/lib/blog.ts:2158:речь
src/lib/blog.ts:2186:Голос
src/lib/blog.ts:2186:речи
src/lib/blog.ts:2188:Голос
src/lib/blog.ts:2245:речи
src/lib/blog.ts:2695:ассистент
src/lib/blog.ts:2709:голос
src/lib/blog.ts:3141:речи
src/lib/blog.ts:3183:речи
src/lib/blog.ts:3212:голос
src/lib/blog.ts:3304:голос
src/lib/blog.ts:3304:речи
src/lib/blog.ts:3452:речи
src/lib/blog.ts:3453:речи
src/lib/blog.ts:3460:речь
src/lib/blog.ts:3461:речь
src/lib/blog.ts:3463:речь
src/lib/blog.ts:3470:речь
src/lib/blog.ts:3489:речи
src/lib/blog.ts:3730:ассистент
src/lib/blog.ts:3732:Ассистент
src/lib/blog.ts:3781:речь
src/lib/blog.ts:3834:речь
src/lib/blog.ts:3925:речи
src/lib/blog.ts:3973:голос
src/lib/blog.ts:3975:голос
src/lib/blog.ts:3983:голос
src/lib/blog.ts:3991:речь
src/lib/blog.ts:3994:речь
src/lib/blog.ts:4003:голос
src/lib/blog.ts:4003:голос
src/lib/blog.ts:4117:речи
src/lib/blog.ts:4172:Голос
src/lib/blog.ts:4172:речи
src/lib/blog.ts:4404:речи
```

## Кандидаты и существующие ссылки

| Статья | Связь с темой | Ссылки до правок | Решение |
| --- | --- | --- | --- |
| `svoe-prilozhenie-dlya-angliyskogo-s-claude` (`92185db`) | Локальное распознавание речи в приложении | Ссылка на курс `/courses/claude-code-agents`; `lessonPath: null` | Выбрана |
| `proiznoshenie-imeni-bez-obucheniya` (`7ca2797`) | Синтез речи, обратное направление обработки | Ссылок на уроки в тексте нет; `lessonPath: null` | Выбрана |
| `promt-inzhiniring-prostymi-slovami` (`28b2602`) | Диктовка как один из способов поставить задачу ИИ | `/free/odna-model-raznye-rezultaty` в тексте; смежный урок `/courses/claude-code/lessons/2` | Не выбрана: речь — частный пример |

Во всех трёх статьях нет ссылки на целевой урок и поля `relatedLessons`. Общий блок `BlogLessonNextStep` ведёт на `/courses/claude-code-agents/lessons/1`, это другой урок. Статья `cohere-transcribe-2-zapusk` про распознавание речи добавлена `gelato-blog` в `acf4382`; её не меняем.

Проверки: новый `tests/blog-voice-lesson-links.test.tsx` должен упасть до добавления ссылок и пройти после; соседний `tests/blog-lesson-next-step.test.tsx` должен пройти. Полный набор не запускается. Обращения к серверу метаданных и получение облачных токенов запрещены.
