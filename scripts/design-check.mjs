// Проверка правил оформления из DESIGN.md. Только предупреждает: печатает число нарушений
// и места, код возврата всегда 0, поэтому сборку и тесты не роняет.
//
//   node scripts/design-check.mjs                  # DESIGN.md против кода + значения вне списка
//   node scripts/design-check.mjs --file <путь>    # то же для другого файла правил
//   node scripts/design-check.mjs --tap [адрес]    # зоны нажатия меньше 44×44 на ширине 390
//
// Чего не видит: размеры в style={{…}}, HTML баннеров из базы и классы, собранные из переменных.
import { readFileSync, readdirSync } from 'node:fs';

const MAX_LINES = 150;
const MIN_TAP = 44;
const TAP_VIEWPORT = { width: 390, height: 844 };
// Урока два: практикум и видеоурок курса — это разные страницы с разной вёрсткой
const TAP_PATHS = [
  '/', '/courses', '/free', '/courses/vibecoding',
  '/free/gstack-praktikum', '/courses/claude-code/lessons/2',
];

const NUMBER = String.raw`(\[[^\]\s]+\]|\d[\d.]*)(?![\w.-])`;
const SCALES = {
  spacing: {
    title: 'отступы',
    pattern: new RegExp(String.raw`(?<![\w-])-?(?:[pm][xytrbles]?|gap(?:-[xy])?|space-[xy])-${NUMBER}`, 'g'),
  },
  rounded: {
    title: 'скругления',
    pattern: /(?<![\w-])rounded(?:-(?:[trbl]{1,2}|[se]{1,2}))?(?:-(\[[^\]\s]+\]|none|xs|sm|md|lg|xl|[234]xl|full))?(?![\w-])/g,
  },
  typography: {
    title: 'размеры шрифта',
    pattern: /(?<![\w-])text-(xs|sm|base|lg|xl|\dxl|\[(?:[\d.]|clamp|min|max|calc)[^\]\s]*\])(?![\w-])/g,
  },
};

const read = (path) => readFileSync(path, 'utf8');
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function countLines(text) {
  return text.replace(/\n$/, '').split('\n').length;
}

// Строка правил: `  имя: "значение" # файл, файл`. Полный YAML не нужен: вложенность одна
function parseRules(text) {
  const yaml = text.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? '';
  const rules = [];
  let section = '';
  for (const line of yaml.split('\n')) {
    section = line.match(/^([\w-]+):/)?.[1] ?? section;
    const rule = line.match(/^ {2}([\w-]+): "([^"]+)"(?: # (.+))?$/);
    if (rule) rules.push({ section, name: rule[1], value: rule[2], files: rule[3]?.split(', ') ?? [] });
    else if (/^ {2}\S/.test(line)) rules.push({ section, name: line.trim(), value: '', files: [] });
  }
  return rules;
}

// Класс целиком: p-6 не находится внутри sm:p-6, а «sm:» — это начало класса
function hasClass(source, name) {
  return new RegExp(`(?:^|[\\s"'\`])${escape(name)}${name.endsWith(':') ? '' : `(?=$|[\\s"'\`])`}`, 'm').test(source);
}

/** Чего из правила нет в коде; пустой список — всё на месте. */
function missingParts({ section, name, value, files }) {
  if (!value || files.length === 0) return ['нет значения или файла-источника'];
  const sources = [];
  for (const file of files) {
    try {
      sources.push(read(file));
    } catch {
      return [`нет файла ${file}`];
    }
  }
  if (section === 'colors' || (section === 'rounded' && name === 'base')) {
    const variable = section === 'colors' ? `(?:color-)?${escape(name)}` : 'radius';
    const found = sources.every((source) => new RegExp(`--${variable}: ${escape(value)};`).test(source));
    return found ? [] : [value];
  }
  const classes = value.split(' ');
  if (section === 'components') {
    // Классы компонента стоят рядом: одна строка кода или соседние строки одного className
    const together = sources.every((source) => {
      const lines = source.split('\n');
      return lines.some((_, i) => {
        const part = lines.slice(i, i + 3).join('\n');
        return classes.every((name) => hasClass(part, name));
      });
    });
    return together ? [] : [value];
  }
  // Каждый класс есть хотя бы в одном источнике, и каждый источник назван не зря
  return [
    ...classes.filter((name) => !sources.some((source) => hasClass(source, name))),
    ...files.filter((_, i) => !classes.some((name) => hasClass(sources[i], name))),
  ];
}

function scaleSteps(rules, section) {
  const text = rules.filter((rule) => rule.section === section).map((rule) => rule.value).join(' ');
  return new Set([...text.matchAll(SCALES[section].pattern)].map((match) => match[1]));
}

function checkRules(file) {
  const text = read(file);
  const rules = parseRules(text);
  const lines = countLines(text);
  console.log(`${file}: строк ${lines} из ${MAX_LINES}${lines > MAX_LINES ? ' — ПРЕДУПРЕЖДЕНИЕ: длиннее предела' : ''}`);

  const missing = rules.flatMap((rule) => missingParts(rule).map((part) => `  ${rule.section}.${rule.name}: ${part}`));
  console.log(`Значений: ${rules.length}, не найдено в коде: ${missing.length}`);
  for (const line of missing) console.log(line);
  if (rules.length === 0) return console.log('Правил нет, поэтому код не сверяли');

  const files = readdirSync('src', { recursive: true })
    .filter((path) => path.endsWith('.tsx'))
    .map((path) => `src/${path}`)
    .sort();
  for (const [section, { title, pattern }] of Object.entries(SCALES)) {
    const steps = scaleSteps(rules, section);
    const places = [];
    for (const path of files) {
      read(path).split('\n').forEach((line, i) => {
        for (const match of line.matchAll(pattern)) {
          // Ноль убирает отступ, а не добавляет новый размер
          if (match[1] !== '0' && !steps.has(match[1])) places.push(`  ${path}:${i + 1} ${match[0]}`);
        }
      });
    }
    console.log(`\nПРЕДУПРЕЖДЕНИЕ, ${title} вне DESIGN.md: ${places.length}`);
    for (const place of places) console.log(place);
  }
}

// Выполняется в браузере: кнопки и ссылки, которые выглядят кнопкой или состоят из одной иконки.
// Ссылки внутри текста не считаем, только сообщаем их число.
function measureTapTargets(min) {
  const found = { checked: 0, textLinks: 0, small: [] };
  const owns = (element, x, y) => {
    const hit = document.elementFromPoint(x, y);
    return Boolean(hit && element.contains(hit));
  };
  for (const element of document.querySelectorAll('button, a[href], summary, [role="button"], input[type="button"], input[type="submit"]')) {
    if (!element.checkVisibility({ visibilityProperty: true, opacityProperty: false })) continue;
    if (element.closest('[inert]') || getComputedStyle(element).pointerEvents === 'none') continue;
    element.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
    const box = element.getBoundingClientRect();
    if (box.width === 0 || box.height === 0) continue;

    const text = element.innerText?.trim() ?? '';
    if (element.tagName === 'A') {
      const style = getComputedStyle(element);
      const framed = style.backgroundColor !== 'rgba(0, 0, 0, 0)' || style.backgroundImage !== 'none'
        || parseFloat(style.borderTopWidth) > 0;
      const icon = !text && element.querySelector('svg, img');
      if (!icon && !(framed && style.display !== 'inline')) {
        found.textLinks += 1;
        continue;
      }
    }
    found.checked += 1;

    // Нажимается не только рисунок: идём от центра, пока точка принадлежит элементу.
    // Так в размер попадают ::before/::after и дети, вылезающие за рамку.
    const x = box.left + box.width / 2;
    const y = box.top + box.height / 2;
    const reach = (dx, dy) => {
      let distance = 0;
      while (distance < min && owns(element, x + dx * (distance + 0.5), y + dy * (distance + 0.5))) distance += 0.5;
      return distance;
    };
    const round = (size) => Math.round(size * 10) / 10;
    const width = round(Math.max(box.width, reach(-1, 0) + reach(1, 0)));
    const height = round(Math.max(box.height, reach(0, -1) + reach(0, 1)));
    if (width >= min && height >= min) continue;
    found.small.push({
      width,
      height,
      tag: element.tagName.toLowerCase(),
      area: element.closest('header, footer, nav, main')?.tagName.toLowerCase() ?? 'body',
      label: (element.getAttribute('aria-label') || text
        || element.querySelector('[aria-label]')?.getAttribute('aria-label')
        || element.getAttribute('href') || 'без подписи')
        .replace(/\s+/g, ' ').slice(0, 50),
      classes: (element.getAttribute('class') ?? '').slice(0, 70),
    });
  }
  return found;
}

async function checkTapTargets(base) {
  const { chromium } = await import('@playwright/test');
  const browser = await chromium.launch();
  let total = 0;
  let measured = 0;
  try {
    const context = await browser.newContext({
      viewport: TAP_VIEWPORT, isMobile: true, hasTouch: true, reducedMotion: 'reduce',
    });
    // Замер не должен попасть в аналитику: только чтение и только со своего адреса
    const { origin } = new URL(base);
    await context.route('**/*', (route) => {
      const request = route.request();
      const own = new URL(request.url()).origin === origin && request.method() === 'GET';
      return own ? route.continue() : route.abort();
    });
    for (const path of TAP_PATHS) {
      const page = await context.newPage();
      try {
        const response = await page.goto(new URL(path, base).href, { waitUntil: 'load', timeout: 30_000 });
        if (!response?.ok()) throw new Error(`ответ ${response?.status()}`);
        await page.waitForTimeout(1000);
        const { checked, textLinks, small } = await page.evaluate(measureTapTargets, MIN_TAP);
        measured += 1;
        total += small.length;
        console.log(`\nПРЕДУПРЕЖДЕНИЕ, ${path}: меньше ${MIN_TAP}×${MIN_TAP} — ${small.length} из ${checked}, ссылок в тексте не считали: ${textLinks}`);
        for (const item of small) {
          console.log(`  ${item.width}×${item.height} ${item.area} <${item.tag}> «${item.label}» [${item.classes}]`);
        }
      } catch (error) {
        console.log(`\n${path}: НЕ ИЗМЕРЕНО — ${error.message.split('\n')[0]}`);
      } finally {
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
  console.log(`\nСтраниц измерено: ${measured} из ${TAP_PATHS.length}, нарушений: ${total}`);
}

const [mode, value] = process.argv.slice(2);
try {
  if (mode === '--tap') await checkTapTargets(value ?? 'https://gelato.education');
  else await checkRules(mode === '--file' && value ? value : 'DESIGN.md');
} catch (error) {
  console.log(`НЕ ПРОВЕРЕНО — ${error.message.split('\n')[0]}`);
}
