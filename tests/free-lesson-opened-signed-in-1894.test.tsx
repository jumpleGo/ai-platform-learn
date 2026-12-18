import { beforeEach, expect, it, vi } from 'vitest';

const lifecycle = vi.hoisted(() => ({
  effects: [] as Array<() => void | (() => void)>,
  ref: undefined as { current: boolean } | undefined,
  track: vi.fn(),
}));

vi.mock('react', async (importOriginal) => ({
  ...await importOriginal<typeof import('react')>(),
  useEffect: (effect: () => void | (() => void)) => { lifecycle.effects.push(effect); },
  useRef: (initial: boolean) => lifecycle.ref ??= { current: initial },
}));
vi.mock('@/lib/analytics/track-client', () => ({ track: lifecycle.track }));

const lessonId = 'proverka-otvetov-ii';
const lessonNumber = 2;
const eventProps = { courseId: 'free', lessonId, locked: false, lessonNumber, free: true, source: 'direct' };

async function loadComponent() {
  return import('@/app/(app)/free/[slug]/free-lesson-opened');
}

async function openFreeLesson() {
  const { FreeLessonOpened } = await loadComponent();
  FreeLessonOpened({ lessonId, lessonNumber });
  for (const effect of lifecycle.effects.splice(0)) effect();
  await new Promise((resolve) => setTimeout(resolve, 0));
}

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  lifecycle.effects.length = 0;
  lifecycle.ref = undefined;
  vi.stubGlobal('window', { location: new URL(`https://gelato.education/free/${lessonId}`) });
  vi.stubGlobal('document', { referrer: '' });
});

it.each<[boolean, string, { uid: string } | null]>([
  [false, 'guest', null],
  [true, 'signed-in student', { uid: 'student-uid' }],
])('reports signedIn=%s for %s on the free lesson path', async (signedIn, _label, user) => {
  vi.doMock('@/lib/firebase/client', () => ({ clientAuth: {} }));
  vi.doMock('firebase/auth', () => ({
    onAuthStateChanged: (
      _auth: unknown,
      callback: (user: { uid: string } | null) => void,
    ) => {
      callback(user);
      return () => {};
    },
  }));

  await openFreeLesson();

  expect(lifecycle.track).toHaveBeenCalledExactlyOnceWith('lesson_opened', {
    ...eventProps, signedIn,
  });
  expect(lifecycle.track.mock.calls[0][1]).not.toHaveProperty('uid');
});

it('defers loading the Firebase client until the effect and falls back to signedIn=false on load failure', async () => {
  vi.doMock('@/lib/firebase/client', () => {
    throw new ReferenceError('process is not defined');
  });
  vi.doMock('firebase/auth', () => ({ onAuthStateChanged: vi.fn() }));

  await expect(loadComponent()).resolves.toHaveProperty('FreeLessonOpened');
  await openFreeLesson();

  expect(lifecycle.track).toHaveBeenCalledExactlyOnceWith('lesson_opened', {
    ...eventProps, signedIn: false,
  });
  expect(lifecycle.track.mock.calls[0][1]).not.toHaveProperty('uid');
});
