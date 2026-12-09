# #1667: поиск pauseAt до правки

Проверено в 2026-12-09T11:50:14Z, исходный коммит: `080990b7b79eee2e2409abaad69a10e23da17917`.

`rg -n --with-filename 'clock\.pauseAt\(' tests/reels-desktop-feed-618.test.tsx tests/reel-local-like-page-894.test.tsx`

```
+tests/reel-local-like-page-894.test.tsx:165:    await page.clock.pauseAt(new Date());
tests/reel-local-like-page-894.test.tsx:201:    await page.clock.pauseAt(new Date());
tests/reel-local-like-page-894.test.tsx:241:    await page.clock.pauseAt(new Date());
```

В `tests/reels-desktop-feed-618.test.tsx` вызовов нет. В `tests/reel-local-like-page-894.test.tsx` они находятся после setup на строках 165, 201 и 241.

Целевые проверки: #618 и #894. Соседние: мобильная лента #557 и лайки на странице ролика #560. Порог: три чистых прогона подряд; полный набор не запускается.

SHA-256 исходной части отчёта (все строки до пустой строки перед этой записью): `563fdf57f7ced3be01dd5ed27fde1ec0a8b59faebb2fc92b2ed6fc4bb44c13f8`.

Правка (Конституция, п. 7): фиксируем текущее время страницы до `pauseAt`, затем снимаем фиксацию без возобновления таймеров, чтобы задержка между вызовами не приводила к перемотке назад, а шаги по 301 мс и все проверки остались прежними.
