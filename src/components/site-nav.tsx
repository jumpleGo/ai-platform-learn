import { hasPublishedReels } from '@/lib/reels-availability';
import { SiteNavDesktopClient, SiteNavMobileClient } from '@/components/site-nav-client';

export async function SiteNavDesktop({ authed, funnel }: { authed: boolean; funnel?: boolean }) {
  const hasReels = await hasPublishedReels();
  return <SiteNavDesktopClient authed={authed} hasReels={hasReels} funnel={funnel} />;
}

export async function SiteNavMobile({ authed, funnel, children }: { authed: boolean; funnel?: boolean; children?: React.ReactNode }) {
  const hasReels = await hasPublishedReels();
  return <SiteNavMobileClient authed={authed} hasReels={hasReels} funnel={funnel}>{children}</SiteNavMobileClient>;
}
