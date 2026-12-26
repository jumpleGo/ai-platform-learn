import Link from 'next/link';
import { Suspense } from 'react';
import { GelatoLogo } from '@/components/gelato-logo';
import { getSession } from '@/lib/session';
import { getRegisteredUsersCount } from '@/lib/db/stats';
import { getSubscription } from '@/lib/db/subscriptions';
import { isSubscriptionActive } from '@/lib/access';
import { LogoutButton } from '@/components/logout-button';
import { PartnerBar } from '@/components/partner-bar';
import { PresenceBar } from '@/components/presence-bar';
import { SiteNavDesktop, SiteNavMobile } from '@/components/site-nav';
import { StudentProvider } from '@/components/funnel-context';
import { HeaderLogo } from '@/components/site-nav-client';
import { SiteFooter } from '@/components/site-footer';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  // главная и страницы уроков доступны гостям; платный контент отдаётся заблокированным
  const [session, registered] = await Promise.all([getSession(), getRegisteredUsersCount()]);
  // Лейаут не должен ронять страницу: без ответа базы показываем её как гостю
  const sub = session
    ? await getSubscription(session.uid).catch((error) => {
        console.error('Failed to read subscription for layout:', error);
        return null;
      })
    : null;
  const student = isSubscriptionActive(sub, Date.now());
  // Без покупки шапка страниц продаж ведёт только к тарифам и ко входу
  const funnel = !student;

  // Блок аккаунта рендерится дважды: на широком экране справа в шапке, на узком —
  // внутри мобильной панели. Разметка одна, поэтому держим её отдельным узлом.
  const account = session ? (
    <>
      <span className="truncate text-sm text-muted-foreground">{session.email}</span>
      <LogoutButton />
    </>
  ) : (
    <Link
      href="/login"
      className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
    >
      Войти
    </Link>
  );

  return (
    <div className="flex min-h-svh flex-col overflow-x-clip">
      {/* Suspense — полоса партнёра стримится и не блокирует переходы */}
      <Suspense fallback={null}>
        <PartnerBar />
      </Suspense>
      <header data-app-header className="sticky top-0 z-40 border-b border-border/70 bg-background/80 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-6 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-7">
            <HeaderLogo funnel={funnel}>
              <GelatoLogo className="h-9 sm:h-11" />
            </HeaderLogo>
            <SiteNavDesktop authed={!!session} funnel={funnel} />
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <PresenceBar registered={registered} />
            <div className="hidden max-w-56 items-center gap-3 lg:flex">{account}</div>
            <SiteNavMobile authed={!!session} funnel={funnel}>{account}</SiteNavMobile>
          </div>
        </div>
      </header>
      <main className="mx-auto min-h-[70svh] w-full max-w-7xl flex-1 px-4 py-10 sm:px-6">
        <StudentProvider value={student}>{children}</StudentProvider>
      </main>
      <SiteFooter />
    </div>
  );
}
