---
# Каждая строка: имя: "значение" # файл-источник. Сверка: node scripts/design-check.mjs
name: GELATO
colors: # имя строки совпадает с переменной --имя или --color-имя
  background: "oklch(0.9881 0.0184 103.4)" # src/app/globals.css
  foreground: "oklch(0.2931 0 0)" # src/app/globals.css
  card: "oklch(0.9985 0.008 103.4)" # src/app/globals.css
  secondary: "oklch(0.9555 0.021 103.4)" # src/app/globals.css
  muted: "oklch(0.962 0.019 103.4)" # src/app/globals.css
  muted-foreground: "oklch(0.505 0 0)" # src/app/globals.css
  border: "oklch(0.903 0.017 103.4)" # src/app/globals.css
  primary: "oklch(0.2705 0.0677 258.4)" # src/app/globals.css
  primary-foreground: "oklch(0.9881 0.0184 103.4)" # src/app/globals.css
  ring: "oklch(0.416 0.098 258.4)" # src/app/globals.css
  destructive: "oklch(0.535 0.1893 28.3)" # src/app/globals.css
  brand-navy: "oklch(0.2705 0.0677 258.4)" # src/app/globals.css
  brand-charcoal: "oklch(0.2931 0 0)" # src/app/globals.css
  brand-cream: "oklch(0.9881 0.0184 103.4)" # src/app/globals.css
  scarf-yellow: "#fed453" # src/app/globals.css
typography:
  page-title: "text-[clamp(2.6rem,7vw,5.25rem)]/[0.98]" # src/app/(app)/(home)/page.tsx, src/app/(app)/free/page.tsx
  reading-title: "text-[clamp(2rem,5vw,3.25rem)]/[1.05]" # src/app/(app)/blog/[slug]/page.tsx, src/app/(app)/free/[slug]/page.tsx
  section-title: "text-3xl sm:text-4xl" # src/components/section-head.tsx
  section-title-large: "text-4xl sm:text-5xl" # src/components/section-head.tsx
  reading-heading: "text-2xl sm:text-[1.75rem]" # src/components/markdown.tsx
  block-title: "text-xl" # src/app/(app)/(home)/page.tsx
  lead: "text-lg sm:text-xl" # src/app/(app)/(home)/page.tsx
  reading-text: "text-[1.0625rem]/[1.7] sm:text-[1.125rem]/[1.72]" # src/components/markdown.tsx
  section-note: "text-[17px] text-base" # src/components/section-head.tsx
  card-text: "text-[15px]" # src/app/(app)/(home)/page.tsx, src/components/cover-card.tsx
  small-text: "text-sm" # src/components/cover-card.tsx
  caption: "text-xs text-[11px]" # src/components/cover-card.tsx
  badge: "text-[13px]" # src/components/ui/badge.tsx
spacing: # от тесного к просторному
  small-inside-y: "py-0.5 py-1.5" # src/app/(app)/(home)/page.tsx, src/components/ui/badge.tsx
  small-inside-x: "px-2 px-2.5" # src/components/ui/button.tsx
  small-icon-gap: "gap-1 gap-1.5" # src/components/ui/button.tsx
  pill-inside: "px-3.5 py-1" # src/components/accent.tsx
  chip-inside: "px-5 py-2.5" # src/app/(app)/(home)/page.tsx
  card-text-gap: "space-y-1.5 space-y-3 mt-3" # src/components/cover-card.tsx
  card-inside-compact: "p-3 sm:p-4" # src/components/practicum-card.tsx
  card-inside: "p-6 sm:p-7" # src/app/(app)/(home)/page.tsx
  card-inside-large: "p-6 sm:p-8" # src/app/(app)/courses/[courseSlug]/page.tsx
  card-grid-gap: "gap-3 gap-5 gap-6" # src/app/(app)/(home)/page.tsx
  section-head-to-content: "space-y-8 space-y-10" # src/app/(app)/(home)/page.tsx
  section-inside: "px-6 py-9 sm:px-10 sm:py-11" # src/app/(app)/(home)/page.tsx
  sections-related: "space-y-12 sm:space-y-16" # src/app/(app)/(home)/page.tsx
  sections-article: "space-y-14" # src/app/(app)/blog/[slug]/page.tsx
  sections-page: "space-y-20 sm:space-y-24" # src/app/(app)/(home)/page.tsx, src/app/(app)/free/page.tsx
  sections-course: "space-y-24 sm:space-y-32" # src/app/(app)/courses/[courseSlug]/page.tsx
  page-edge: "px-4 py-10 sm:px-6" # src/app/(app)/layout.tsx
rounded:
  base: "0.75rem" # src/app/globals.css
  inline-code: "rounded-md" # src/components/markdown.tsx
  control: "rounded-lg" # src/components/ui/button.tsx, src/components/ui/input.tsx
  action: "rounded-xl" # src/app/(app)/(home)/page.tsx, src/components/ui/card.tsx
  card: "rounded-2xl" # src/components/cover-card.tsx, src/components/practicum-card.tsx
  section: "rounded-3xl" # src/app/(app)/(home)/page.tsx, src/app/(app)/courses/[courseSlug]/page.tsx
  pill: "rounded-full" # src/app/(app)/(home)/page.tsx, src/components/accent.tsx
layout:
  page-width: "max-w-7xl" # src/app/(app)/layout.tsx
  intro-width: "max-w-2xl" # src/components/section-head.tsx, src/app/(app)/(home)/page.tsx
  article-width: "max-w-[46rem]" # src/app/(app)/blog/[slug]/page.tsx
  free-practicum-width: "max-w-[46rem]" # src/app/(app)/free/[slug]/page.tsx
  course-lesson-width: "max-w-2xl" # src/app/(app)/courses/[courseSlug]/lessons/[lessonNumber]/page.tsx
  breakpoints: "sm: xl:" # src/app/(app)/(home)/page.tsx
  breakpoint-wide: "lg:" # src/app/(app)/free/page.tsx
  breakpoint-middle: "md:" # src/app/(app)/courses/[courseSlug]/page.tsx
components: # классы строки стоят в коде вместе, на одном элементе
  button-primary: "btn-goose h-11 rounded-xl border-2 border-brand-navy px-6 text-[15px] font-extrabold" # src/app/(app)/(home)/page.tsx
  button-primary-large: "btn-goose h-12 rounded-xl border-2 border-brand-navy px-6 text-[15px] font-extrabold" # src/app/(app)/free/page.tsx
  button-primary-shadow: "shadow-[0_3px_0_0_var(--color-goose-red)]" # src/app/(app)/(home)/page.tsx
  button-quiet: "h-11 rounded-xl border border-border bg-card/60 px-6 text-[15px] font-medium" # src/app/(app)/(home)/page.tsx
  button-service: "h-8 gap-1.5 px-2.5" # src/components/ui/button.tsx
  card-plain: "rounded-2xl border border-border bg-card p-6 sm:p-7" # src/app/(app)/(home)/page.tsx
  card-practicum: "rounded-2xl border border-border bg-card p-3 sm:p-4" # src/components/practicum-card.tsx
  card-cover: "rounded-2xl border border-border shadow-sm bg-secondary" # src/components/cover-card.tsx
  card-course: "rounded-3xl border-2 border-brand-navy/15 bg-card p-6 sm:p-8" # src/app/(app)/courses/[courseSlug]/page.tsx
---

# Правила оформления GELATO

Прочитайте перед любой правкой интерфейса. Значения выше взяты из действующего кода, новых здесь нет.

## Основа

Одна система: shadcn/ui в стиле `base-nova` поверх Tailwind (`components.json`).
Она уже стоит в проекте: переменные цвета лежат в `src/app/globals.css`, базовые кнопки,
поля и окна в `src/components/ui/`. Вторая система принесла бы свои цвета и размеры.

## Принципы

1. **Один акцент.** Жёлтый `scarf-yellow` достаётся только главному действию (`btn-goose`, `btn-scarf`). Остальное нейтральное: крем, бумага, тёмно-синий текст.
2. **Состояние подписано словом.** «Бесплатно», «Скоро», «Итог» читаются без цвета. Номер карточки не меняет её вид.
3. **Связанное ближе, разное дальше.** Внутри кнопки и метки `small-*`, внутри карточки `card-*`, между блоками страницы `sections-*`. Отступ внутри группы всегда меньше отступа до соседней.
4. **Скругление растёт с размером.** Поле, кнопка, карточка, секция: `control`, `action`, `card`, `section`.
5. **Сначала телефон.** Базовый класс для узкого экрана, `sm:` и дальше для широкого.
6. **Текст для чтения в узкой колонке.** Статья и практикум `article-width`, описание и материалы урока курса `course-lesson-width`. Ширины разные, это действующее состояние.
7. **Готовое раньше нового.** Заголовок секции `src/components/section-head.tsx`, обложка `src/components/cover-card.tsx`, наклейка `src/components/accent.tsx`.

## Запреты

- Не вводить произвольные значения в квадратных скобках и цвета мимо `src/app/globals.css`. Нет нужного значения: сначала задача на изменение этого файла.
- Не красить карточки по порядку, не добавлять цветные плашки, полоски и градиенты.
- Не ставить две главные кнопки рядом: вторая всегда тихая (`button-quiet`).
- Не передавать смысл одним цветом.
- Не брать `button-service` для действий на публичных страницах: на телефоне в неё трудно попасть.
- Не подключать вторую библиотеку интерфейса и третью гарнитуру: их две, Manrope и BIPs (`src/app/layout.tsx`).
- Не рассчитывать на тёмную тему: класс `.dark` описан в `src/app/globals.css`, но на сайте не включается.

## Проверка

`node scripts/design-check.mjs` сверяет этот файл с кодом и печатает отступы, скругления и размеры шрифта вне списка.
`node scripts/design-check.mjs --tap` открывает сайт на ширине 390 и печатает зоны нажатия меньше 44×44.
Обе проверки только предупреждают: сборку и тесты не роняют.
