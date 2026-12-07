import { Children, isValidElement, type ComponentProps, type ReactElement } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import StandaloneFreeLessonPage from './page';
import { FreeLessonOpened } from './free-lesson-opened';

const lifecycle = vi.hoisted(() => ({
  effects: [] as (() => void)[],
  ref: undefined as { current: boolean } | undefined,
  track: vi.fn(),
}));

vi.mock('@/lib/analytics/track-client', () => ({ track: lifecycle.track }));
vi.mock('react', async (importOriginal) => ({
  ...await importOriginal<typeof import('react')>(),
  useEffect: (effect: () => void) => { lifecycle.effects.push(effect); },
  useRef: (initial: boolean) => lifecycle.ref ??= { current: initial },
}));

const lessonId = 'proverka-otvetov-ii';
const lessonNumber = 2;
const eventProps = { courseId: 'free', lessonId, locked: false, lessonNumber, free: true };

function flushEffects() {
  const effects = lifecycle.effects.splice(0);
  effects.forEach((effect) => effect());
  return effects;
}

beforeEach(() => {
  lifecycle.effects.length = 0;
  lifecycle.ref = undefined;
  lifecycle.track.mockClear();
  vi.stubGlobal('window', { location: new URL(`https://gelato.education/free/${lessonId}`) });
});

afterEach(() => vi.unstubAllGlobals());

it('sends once after the lesson mounts, not on effect replay or rerender, and again on a new mount', async () => {
  const page = await StandaloneFreeLessonPage({ params: Promise.resolve({ slug: lessonId }) });
  const trackers = Children.toArray(page.props.children).filter(
    (child): child is ReactElement<ComponentProps<typeof FreeLessonOpened>> =>
      isValidElement(child) && child.type === FreeLessonOpened,
  );
  expect(trackers).toHaveLength(1);
  const props = trackers[0].props;
  vi.stubGlobal('document', { referrer: '' });

  FreeLessonOpened(props);
  expect(lifecycle.track).not.toHaveBeenCalled();
  const effects = flushEffects();
  expect(lifecycle.track).toHaveBeenCalledExactlyOnceWith('lesson_opened', { ...eventProps, source: 'direct' });

  effects.forEach((effect) => effect());
  expect(lifecycle.track).toHaveBeenCalledTimes(1);
  FreeLessonOpened({ ...props });
  flushEffects();
  expect(lifecycle.track).toHaveBeenCalledTimes(1);

  lifecycle.ref = undefined;
  FreeLessonOpened(props);
  flushEffects();
  expect(lifecycle.track).toHaveBeenCalledTimes(2);
});

it.each([
  ['https://gelato.education/blog/example', 'blog'],
  ['https://gelato.education/blog', 'blog'],
  ['https://www.google.co.uk/', 'search'],
  ['https://ya.ru/', 'search'],
  ['https://gelato.education/blogger', 'other'],
  ['https://example.org/blog/article', 'other'],
  ['https://www.google.com.example.org/', 'other'],
  ['not a URL', 'other'],
])('classifies referrer %s as %s', (referrer, source) => {
  vi.stubGlobal('document', { referrer });
  FreeLessonOpened({ lessonId, lessonNumber });
  flushEffects();
  expect(lifecycle.track).toHaveBeenCalledExactlyOnceWith('lesson_opened', { ...eventProps, source });
});
