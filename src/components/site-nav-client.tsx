'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { LogIn, Menu, X } from 'lucide-react';
import { isNavActive, isSalesPage, navItems, salesNavItems } from '@/lib/site';

// Пункт шапки. Активный выделяем только начертанием и цветом текста — шапка
// полупрозрачная, любые линии и заливки на ней читаются как артефакт.
function NavLink({ href, label, onNavigate, compact = false }: { href: string; label: string; onNavigate?: () => void; compact?: boolean }) {
  const pathname = usePathname();
  const active = isNavActive(href, pathname);
  return (
    <Link
      href={href}
      onClick={onNavigate}
      aria-current={active ? 'page' : undefined}
      className={`py-1 ${compact ? 'text-xs xl:text-sm' : 'text-sm'} whitespace-nowrap transition-colors ${
        active ? 'font-semibold text-foreground' : 'font-medium text-muted-foreground hover:text-foreground'
      }`}
    >
      {label}
    </Link>
  );
}

// Логотип шапки. На странице продаж он без перехода: до тарифов гостя никуда не уводим.
// funnel — посетитель без покупки; ученику остаются прежние шапка и переходы.
export function HeaderLogo({ funnel, children }: { funnel: boolean; children: React.ReactNode }) {
  const pathname = usePathname();
  const className = 'flex shrink-0 items-center gap-2.5';
  return funnel && isSalesPage(pathname)
    ? <span className={className}>{children}</span>
    : <Link href="/" className={className}>{children}</Link>;
}

export function SiteNavDesktopClient({ authed, hasReels, funnel = false }: { authed: boolean; hasReels: boolean; funnel?: boolean }) {
  const pathname = usePathname();
  if (funnel && isSalesPage(pathname)) return null;
  const items = navItems(authed, hasReels);
  return (
    <nav aria-label="Разделы сайта" className={`hidden items-center lg:flex ${hasReels ? 'gap-2 xl:gap-6' : 'gap-6'}`}>
      {items.map((item) => (
        <NavLink key={item.href} {...item} compact={hasReels} />
      ))}
    </nav>
  );
}

// Мобильное меню: бургер и выпадающая панель. Внутрь панели прокидываем блок
// аккаунта из серверного лейаута — на узком экране он больше некуда не влезает.
export function SiteNavMobileClient({ authed, hasReels, funnel = false, children }: { authed: boolean; hasReels: boolean; funnel?: boolean; children?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const salesOnly = funnel && isSalesPage(pathname);
  const items = salesOnly ? [] : navItems(authed, hasReels);

  // Смена маршрута закрывает панель: якорь на главную не размонтирует компонент
  useEffect(() => setOpen(false), [pathname]);

  if (salesOnly) {
    return (
      <div className="flex items-center gap-2 lg:hidden">
        {authed ? (
          children
        ) : (
          <Link
            href="/login"
            aria-label="Войти"
            className="inline-flex size-9 items-center justify-center rounded-lg border border-border bg-card/60 text-foreground transition-colors hover:border-primary/40"
          >
            <LogIn className="size-4.5" aria-hidden />
          </Link>
        )}
      </div>
    );
  }

  return (
    <div className="lg:hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={open ? 'Закрыть меню' : 'Открыть меню'}
        className="inline-flex size-9 items-center justify-center rounded-lg border border-border bg-card/60 text-foreground transition-colors hover:border-primary/40"
      >
        {open ? <X className="size-4.5" aria-hidden /> : <Menu className="size-4.5" aria-hidden />}
      </button>
      {open && (
        <div className="absolute inset-x-0 top-full border-b border-border bg-background/97 backdrop-blur-md">
          <nav aria-label="Разделы сайта" className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-5 sm:px-6">
            {items.map((item) => (
              <NavLink key={item.href} {...item} onNavigate={() => setOpen(false)} />
            ))}
            <div className="flex items-center gap-3 border-t border-border pt-4">{children}</div>
          </nav>
        </div>
      )}
    </div>
  );
}
