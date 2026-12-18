'use client';

import { useEffect, useRef } from 'react';
import { EVENTS } from '@/lib/analytics/events';
import { track } from '@/lib/analytics/track-client';

const SEARCH_HOSTS = new Set([
  'yandex.ru', 'yandex.com', 'yandex.by', 'yandex.kz', 'yandex.uz', 'yandex.com.tr', 'ya.ru',
  'bing.com', 'duckduckgo.com', 'search.yahoo.com', 'search.brave.com',
]);
const GOOGLE_SEARCH_HOST = /^google\.(?:com|[a-z]{2}|(?:co|com)\.[a-z]{2})$/;

function lessonSource(referrer: string, origin: string) {
  if (!referrer) return 'direct';

  try {
    const url = new URL(referrer);
    if (url.origin === origin && /^\/blog(?:\/|$)/.test(url.pathname)) return 'blog';
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return 'other';
    const host = url.hostname.replace(/^www\./, '');
    return SEARCH_HOSTS.has(host) || GOOGLE_SEARCH_HOST.test(host) ? 'search' : 'other';
  } catch {
    return 'other';
  }
}

export function FreeLessonOpened({ lessonId, lessonNumber }: { lessonId: string; lessonNumber: number }) {
  const sent = useRef(false);

  useEffect(() => {
    if (sent.current) return;

    let cancelled = false;
    let unsubscribe: (() => void) | undefined;

    const send = (signedIn: boolean) => {
      if (cancelled || sent.current) return;
      sent.current = true;

      track(EVENTS.lessonOpened, {
        courseId: 'free',
        lessonId,
        locked: false,
        lessonNumber,
        source: lessonSource(document.referrer, window.location.origin),
        free: true,
        signedIn,
      });
    };

    void Promise.all([
      import('firebase/auth'),
      import('@/lib/firebase/client'),
    ]).then(([{ onAuthStateChanged }, { clientAuth }]) => {
      if (cancelled || sent.current) return;
      unsubscribe = onAuthStateChanged(clientAuth, (user) => {
        send(Boolean(user));
      });
    }).catch(() => {
      send(false);
    });

    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [lessonId, lessonNumber]);

  return null;
}
