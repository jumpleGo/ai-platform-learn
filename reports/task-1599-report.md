FREE_BYTES=10379415552; TIME_LIMIT_MIN=25
TASK=1599
ENGINE=codex-cli 0.167.0
BRANCH=hq/vera/1599
STATUS=stopped_scope
REASON=URL /free/[slug] обслуживается файлом src/app/(app)/free/[slug]/page.tsx:41, а разрешён только путь src/app/free/**. Группа (app) не входит в URL, поэтому создание маршрута по указанному пути приведёт к конфликту.
STEP_0=На странице /free/[slug] нет отправки lesson_opened. Страница курса передаёт EVENTS.lessonOpened в TrackOnMount (src/app/(app)/courses/[courseSlug]/lessons/[lessonNumber]/page.tsx:261).
REUSE=TrackOnMount отправляет событие после монтирования. Для определения source по document.referrer и защиты от повторного запуска эффекта нужна клиентская логика, подключённая к фактической странице.
COMMIT=f42fb209d32b744a3a09672572f62cabf56d331d
COMMIT_CREATED=no
FILES=reports/task-1599-report.md
TESTS=fail
VALIDATION=Тесты и tsc не запускались: правка остановлена из-за ограничения путей, порог закрытия не достигнут.
TARGET_CHECKS=Один новый тест рядом со страницей, существующие тесты analytics/events (включая tests/lesson-opened-969.test.tsx) и tsc --noEmit.
ACCEPTANCE=Ровно одна отправка при открытии и ни одной дополнительной при повторной отрисовке; проверка source=blog/search/direct/other и успешный tsc.
NEXT_STEP=Разрешить изменение src/app/(app)/free/[slug]/**.
PRODUCTION=Не выкатывалось. Замер ожидается через неделю после выкатки; при n < 5 выводы не делать.
DURATION=95s
