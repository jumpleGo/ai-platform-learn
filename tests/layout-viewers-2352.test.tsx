import React from 'react';
import { renderToReadableStream } from 'react-dom/server.edge';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AppLayout from '@/app/(app)/layout';
import { GuestOnly, StudentOnly } from '@/components/funnel-context';

const { state, getSubscription } = vi.hoisted(() => ({
  state: { path: '/', session: null as null | { uid: string; email: string } },
  getSubscription: vi.fn(),
}));
vi.stubGlobal('React', React);
vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({ usePathname: () => state.path, useRouter: () => ({}) }));
vi.mock('@/lib/session', () => ({ getSession: async () => state.session }));
vi.mock('@/lib/db/stats', () => ({ getRegisteredUsersCount: async () => 1 }));
vi.mock('@/lib/db/subscriptions', () => ({ getSubscription }));
vi.mock('@/lib/db/reels', () => ({ listPublishedReels: async () => [] }));
vi.mock('@/components/partner-bar', () => ({ PartnerBar: () => null }));
vi.mock('@/components/presence-bar', () => ({ PresenceBar: () => null }));
vi.mock('@/components/logout-button', () => ({ LogoutButton: () => <button>Выйти</button> }));
vi.mock('@/lib/analytics/track-client', () => ({ track: vi.fn() }));

const USER = { uid: 'u', email: 'u@example.com' };
const ACTIVE = { status: 'active', startsAt: 0, expiresAt: null, courseIds: ['id-claude-code-agents'] };

beforeEach(() => {
  Object.assign(state, { path: '/', session: null });
  getSubscription.mockReset().mockResolvedValue(null);
});
afterEach(() => vi.restoreAllMocks());

async function render(path = '/') {
  state.path = path;
  const node = await AppLayout({
    children: <><GuestOnly>вид без покупки</GuestOnly><StudentOnly>вид ученика</StudentOnly></>,
  });
  const stream = await renderToReadableStream(node, { onError: (error: unknown) => { throw error; } });
  await stream.allReady;
  const html = await new Response(stream).text();
  const header = html.match(/<header\b[\s\S]*?<\/header>/)![0];
  return {
    main: html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)![1],
    header,
    links: [...header.matchAll(/<a\b[^>]*\bhref="([^"]+)"/g)].map((match) => match[1]),
  };
}

// Вошедший без действующей покупки: шапка воронки, но с почтой и выходом вместо входа.
// daadd29: на страницах продаж в шапке нет меню, поэтому ссылок у вошедшего не остаётся
async function expectSignedInWithoutPurchase() {
  const { main, header, links } = await render();
  expect(main).toBe('вид без покупки');
  expect(links).toEqual([]);
  expect(header).toContain(USER.email);
  expect(header).toContain('Выйти');
  expect(header).not.toContain('Войти');
}

describe('лейаут различает посетителей #2352', () => {
  it('гость: подписка из базы не читается, в шапке вход', async () => {
    const { main, header, links } = await render();
    expect(getSubscription).not.toHaveBeenCalled();
    expect(main).toBe('вид без покупки');
    // daadd29: вместо меню только вход — на компьютере и на телефоне
    expect(links).toEqual(['/login', '/login']);
    expect(header).toContain('Войти');
    expect(header).not.toContain('Выйти');
  });

  it.each([
    ['подписки нет', null],
    ['подписка истекла', { ...ACTIVE, expiresAt: 1 }],
    ['подписка отключена', { ...ACTIVE, status: 'expired' }],
    ['подписка ещё не началась', { ...ACTIVE, startsAt: Number.MAX_SAFE_INTEGER }],
  ])('вошедший без покупки (%s): видит почту и «Выйти»', async (_name, sub) => {
    state.session = USER;
    getSubscription.mockResolvedValue(sub);
    await expectSignedInWithoutPurchase();
    expect(getSubscription).toHaveBeenCalledExactlyOnceWith(USER.uid);
  });

  it.each(['/', '/courses/claude-code-agents'])('ученик на %s: прежние шапка и переходы к урокам', async (path) => {
    state.session = USER;
    getSubscription.mockResolvedValue(ACTIVE);
    const { main, header, links } = await render(path);
    expect(main).toBe('вид ученика');
    expect(links).toEqual(['/', '/#learning', '/#about', '/free', '/courses', '/reviews', '/faq']);
    expect(header).toContain(USER.email);
    expect(header).toContain('Выйти');
  });

  it('ошибка чтения подписки не роняет страницу: посетитель считается не купившим', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const error = new Error('база недоступна');
    state.session = USER;
    getSubscription.mockRejectedValue(error);
    await expectSignedInWithoutPurchase();
    expect(log).toHaveBeenCalledWith('Failed to read subscription for layout:', error);
  });
});
