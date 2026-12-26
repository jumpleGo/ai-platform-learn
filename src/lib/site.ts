// Единая точка правды по структуре публичного сайта: навигация, внешние ссылки,
// разделение курсов на «бесплатные материалы» и «обучения».
// Модуль без 'server-only' — используется и в клиентских компонентах.

export const SITE_URL = 'https://gelato.education';

// Личка Эмиля — сюда ведут все кнопки «написать»: продажи идут через диалог, не через корзину
export const TELEGRAM_DM = 'https://t.me/rrotatew';
// Видимое имя той же лички
export const TELEGRAM_HANDLE = '@rrotatew';
// Оплата из-за рубежа и не банковской картой: личка автора, он присылает способ оплаты
export const FOREIGN_PAYMENT_URL = 'https://t.me/rrotatew';
// Внутренний лендинг курса вайбкодинга
export const PROGRAM_URL = '/courses/vibecoding';
// Лендинг курса для новичков: Claude Code с нуля, без опыта в коде
export const BEGINNER_URL = '/courses/claude-code-agents';

// Курс-хаб бесплатных материалов: его уроки не продаются, а работают входом
// в воронку. В витрине «Обучения» он не участвует.
export const FREE_HUB_SLUGS: readonly string[] = ['claude-code'];

export function isFreeHub(course: { slug?: string | null; id: string }): boolean {
  return FREE_HUB_SLUGS.includes(course.slug ?? course.id);
}

export type NavItem = { href: string; label: string };

// Шапка. «О школе» — якорь на главной: рассказ о школе живёт там же, где первый контакт.
export const NAV: readonly NavItem[] = [
  { href: '/#about', label: 'О школе' },
  { href: '/free', label: 'Бесплатные материалы' },
  { href: '/courses', label: 'Обучения' },
  { href: '/reviews', label: 'Отзывы' },
  { href: '/faq', label: 'Вопрос-ответ' },
  { href: '/reels', label: 'Короткие видео' },
];

// Витрина уроков живёт на главной — вошедшему нужен видимый способ вернуться
// к ней с любой страницы. Гостю пункт не показываем: показывать нечего.
export const LEARNING_HREF = '/#learning';

export function navItems(authed: boolean, hasReels = false): readonly NavItem[] {
  const items = hasReels ? NAV : NAV.filter((item) => item.href !== '/reels');
  return authed ? [{ href: LEARNING_HREF, label: 'Моё обучение' }, ...items] : items;
}

// Блок тарифов на странице продаж. Там, где карточек тарифов нет, этот якорь стоит
// на блоке обучений: из него переходят на страницы курсов с ценами.
export const PRICING_ANCHOR = '#pricing';

// Страницы продаж: главная, витрина, бесплатные материалы, вопросы и лендинги курсов.
// /gelateria отдаёт гостю ту же главную (см. proxy). Уроки сюда не входят.
export function isSalesPage(pathname: string): boolean {
  return ['/', '/gelateria', '/courses', '/free', '/faq'].includes(pathname) || /^\/courses\/[^/]+\/?$/.test(pathname);
}

// Шапка страницы продаж: один переход — к тарифам на этой же странице
export function salesNavItems(pathname: string): readonly NavItem[] {
  return [{ href: PRICING_ANCHOR, label: pathname.startsWith('/courses/') ? 'К тарифам' : 'Обучения' }];
}

export const LEGAL_NAV: readonly NavItem[] = [
  { href: '/legal/offer', label: 'Оферта' },
  { href: '/legal/privacy', label: 'Политика конфиденциальности' },
];

// Активный пункт шапки. Якоря главной не подсвечиваем: их несколько,
// и на '/' загорелись бы сразу все — подчёркивание перестаёт что-либо значить.
export function isNavActive(href: string, pathname: string): boolean {
  if (href.startsWith('/#')) return false;
  return pathname === href || pathname.startsWith(`${href}/`);
}
