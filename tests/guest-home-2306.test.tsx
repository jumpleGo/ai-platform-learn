import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextRequest } from 'next/server';
import { proxy } from '@/proxy';
import HomePage, { metadata } from '@/app/(app)/(home)/page';
import sitemap from '@/app/sitemap';
import { PaymentModalProvider } from '@/components/payment/payment-modal-context';
import { NAV, navItems } from '@/lib/site';

const { session, subscription, streak, variantShown } = vi.hoisted(() => ({
  session: vi.fn(), subscription: vi.fn(), streak: vi.fn(), variantShown: vi.fn(),
}));
vi.stubGlobal('React', React);
vi.mock('server-only', () => ({}));
vi.mock('@/lib/session', () => ({ getSession: session }));
vi.mock('@/lib/db/progress', () => ({ getStudyStreak: streak }));
vi.mock('@/lib/db/subscriptions', () => ({ getSubscription: subscription }));
vi.mock('@/lib/db/courses', () => ({ getPublishedCoursesWithLessons: async () => [] }));
vi.mock('@/lib/db/reels', () => ({ listPublishedReels: async () => [] }));
vi.mock('@/components/home-variant-analytics', () => ({
  HomeVariantAnalytics: ({ variant }: { variant: string }) => {
    variantShown(variant);
    return null;
  },
}));

function open(path: string, cookie?: string) {
  return proxy(new NextRequest(`https://gelato.education${path}`, { headers: cookie ? { cookie } : {} }));
}
const rewriteOf = (res: Response) => res.headers.get('x-middleware-rewrite');

beforeEach(() => {
  session.mockReset().mockResolvedValue(null);
  subscription.mockReset().mockResolvedValue(null);
  streak.mockReset().mockResolvedValue(0);
  variantShown.mockReset();
});

describe('Гость видит обычную главную вместо лендинга (#2306)', () => {
  it.each([
    ['новый гость', '/', undefined],
    ['гость со старой cookie сцены', '/', 'vid=guest-2306; home=scene'],
    ['гость по старой ссылке', '/?home=scene', 'vid=guest-2306'],
    ['вошедший', '/', 'vid=guest-2306; session=s'],
  ])('%s на «/» остаётся на обычной главной', (_who, path, cookie) => {
    const res = open(path, cookie);
    expect(res.status).toBe(200);
    expect(rewriteOf(res)).toBeNull();
    expect(res.headers.get('x-middleware-next')).toBe('1');
  });

  it('прямой адрес лендинга отдаёт гостю главную без перехода и сохраняет метки', () => {
    const res = open('/gelateria?utm_source=tg');
    expect(res.status).toBe(200);
    expect(res.headers.get('location')).toBeNull();
    expect(rewriteOf(res)).toBe('https://gelato.education/?utm_source=tg');
    expect(res.cookies.get('utm')?.value).toBe('{"utm_source":"tg"}');
  });

  it('вошедшего с адреса лендинга, как и раньше, уводит на «/»', () => {
    const res = open('/gelateria', 'vid=guest-2306; session=s');
    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe('https://gelato.education/');
  });

  it('у гостя нет личных блоков и запросов за ними, показ помечен вариантом classic', async () => {
    const html = renderToStaticMarkup(<PaymentModalProvider>{await HomePage()}</PaymentModalProvider>);
    expect(html).toContain('Научитесь работать');
    expect(html).not.toContain('id="learning"');
    expect(html).not.toContain('Вы учитесь');
    expect(html).not.toContain('gelateria');
    expect(subscription).not.toHaveBeenCalled();
    expect(streak).not.toHaveBeenCalled();
    expect(variantShown.mock.calls).toEqual([['classic']]);
  });

  it('меню, канонический адрес и карта сайта не знают о лендинге', async () => {
    expect(navItems(false, true)).toEqual(NAV);
    expect(NAV.map((item) => item.href).join(' ')).not.toMatch(/gelateria|home=scene/);
    expect(metadata.alternates?.canonical).toBe('/');
    const urls = (await sitemap()).map((item) => item.url);
    expect(urls).toContain('https://gelato.education/');
    expect(urls.join(' ')).not.toContain('gelateria');
  });
});
