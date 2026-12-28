import vm from 'node:vm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET } from '@/app/api/player/[courseId]/[lessonId]/route';
import { resolveLesson } from '@/lib/db/courses';

vi.mock('@/lib/db/courses', () => ({ resolveLesson: vi.fn() }));
vi.mock('@/lib/session', () => ({ getSession: async () => null }));
vi.mock('@/lib/db/subscriptions', () => ({ getSubscription: vi.fn() }));

// Исполняется настоящий скрипт из ответа route.ts; поддельны только DOM и YT.Player,
// чтобы готовность проигрывателя наступала по команде теста.
const STATE = { UNSTARTED: -1, ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3, CUED: 5 };

class FakeElement {
  id = '';
  src = '';
  value = '';
  innerHTML = '';
  textContent = '';
  style: Record<string, string> = {};
  onerror?: () => void;
  removed = false;
  classes = new Set<string>();
  listeners: Record<string, ((e: unknown) => void)[]> = {};
  classList = {
    add: (...names: string[]) => names.forEach((name) => this.classes.add(name)),
    remove: (...names: string[]) => names.forEach((name) => this.classes.delete(name)),
  };
  constructor(private page: Map<string, FakeElement>) {}
  addEventListener(type: string, fn: (e: unknown) => void) { (this.listeners[type] ??= []).push(fn); }
  setAttribute() {}
  remove() { this.removed = true; }
  replaceWith(next: FakeElement) { this.page.set(next.id, next); }
  fire(type: string, event: unknown = {}) { (this.listeners[type] ?? []).forEach((fn) => fn(event)); }
  click() { this.fire('click'); }
}

type PlayerEvents = Record<string, ((e: { data: number }) => void) | undefined>;

class FakePlayer {
  state = STATE.UNSTARTED;
  destroyed = false;
  playVideo = vi.fn();
  pauseVideo = vi.fn();
  constructor(private events: PlayerEvents) {}
  getPlayerState() { return this.state; }
  getDuration() { return 60; }
  getCurrentTime() { return 1; }
  destroy() { this.destroyed = true; }
  becomeReady() { this.events.onReady?.({ data: 0 }); }
  blockAutoplay() { this.events.onAutoplayBlocked?.({ data: 0 }); }
  to(state: number) { this.state = state; this.events.onStateChange?.({ data: state }); }
}

async function openPlayer() {
  const res = await GET(new Request('https://gelato.su/api/player/c/l'), {
    params: Promise.resolve({ courseId: 'c', lessonId: 'l' }),
  });
  expect(res.status).toBe(200);
  const html = await res.text();
  const script = html.match(/<script>([\s\S]*?)<\/script>/)![1];

  const page = new Map<string, FakeElement>();
  for (const [, id] of html.split('<script>')[0].matchAll(/\bid="([^"]+)"/g)) {
    const element = new FakeElement(page);
    element.id = id;
    page.set(id, element);
  }
  const scripts: FakeElement[] = [];
  const players: FakePlayer[] = [];
  const messages: { type: string; event?: string }[] = [];
  const YT = {
    PlayerState: STATE,
    Player: function (_id: string, options: { events: PlayerEvents }) {
      const player = new FakePlayer(options.events);
      players.push(player);
      return player;
    },
  };
  const window: Record<string, unknown> = {
    document: {
      getElementById: (id: string) => page.get(id) ?? null,
      createElement: () => new FakeElement(page),
      addEventListener() {},
      head: { appendChild: (el: FakeElement) => scripts.push(el) },
    },
    location: { origin: 'https://gelato.su' },
    parent: { postMessage: (message: { type: string; event?: string }) => messages.push(message) },
    addEventListener() {},
    setTimeout, clearTimeout, setInterval, clearInterval, Date, console,
  };
  window.window = window;
  vm.runInNewContext(script, window);

  const poster = page.get('poster')!;
  const stage = page.get('stage')!;
  return {
    html, poster, stage, scripts, players,
    bar: page.get('bar')!,
    // порядок классов — как в стилях плеера: intro сильнее show и paused
    barVisible: () => !stage.classes.has('intro') && (stage.classes.has('show') || stage.classes.has('paused')),
    playButton: page.get('play')!,
    player: () => players[players.length - 1],
    note: () => page.get('note')?.textContent ?? '',
    apiLoaded() { window.YT = YT; (window.onYouTubeIframeAPIReady as () => void)(); },
    posterHidden: () => poster.style.display === 'none',
    starts: () => messages.filter((m) => m.event === 'video_start').length,
  };
}

const lesson = {
  title: 'Вступление', access: 'free', published: true, durationSec: 60, previewImageUrl: null,
  videoEmbedUrl: 'https://www.youtube.com/embed/dQw4w9WgXcQ',
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.mocked(resolveLesson).mockResolvedValue({
    course: { id: 'c', slug: 'c' }, lesson, number: 1,
  } as unknown as Awaited<ReturnType<typeof resolveLesson>>);
});
afterEach(() => { vi.useRealTimers(); });

describe('первое нажатие на видео урока', () => {
  it.each(['poster', 'playButton'] as const)('до готовности запоминается и запускает видео один раз: %s', async (target) => {
    const page = await openPlayer();
    page[target].click();
    expect(page.poster.classes.has('loading')).toBe(true);
    expect(page.note()).toContain('загружается');

    page.apiLoaded();
    page[target].click();
    page[target].click();
    vi.advanceTimersByTime(5000);
    expect(page.player().playVideo).not.toHaveBeenCalled();

    page.player().becomeReady();
    expect(page.player().playVideo).toHaveBeenCalledTimes(1);
    expect(page.starts()).toBe(0);
    // медленный старт: YouTube ещё молчит, но это не запрет
    vi.advanceTimersByTime(7000);
    expect(page.poster.classes.has('loading')).toBe(true);
    expect(page.posterHidden()).toBe(false);

    page.player().to(STATE.BUFFERING);
    page.player().to(STATE.PLAYING);
    expect(page.starts()).toBe(1);
    vi.advanceTimersByTime(1799);
    expect(page.posterHidden()).toBe(false);
    vi.advanceTimersByTime(1);
    expect(page.posterHidden()).toBe(true);

    // поздние таймеры не возвращают постер, повторный PLAYING не шлёт второе событие
    page.player().to(STATE.BUFFERING);
    page.player().to(STATE.PLAYING);
    vi.advanceTimersByTime(60000);
    expect(page.posterHidden()).toBe(true);
    expect(page.note()).not.toContain('не загрузилось');
    expect(page.starts()).toBe(1);
    expect(page.player().playVideo).toHaveBeenCalledTimes(1);
    expect(page.player().pauseVideo).not.toHaveBeenCalled();
    expect(page.players).toHaveLength(1);
  });

  it('после готовности работает как раньше', async () => {
    const page = await openPlayer();
    page.apiLoaded();
    page.player().becomeReady();
    expect(page.player().playVideo).not.toHaveBeenCalled();

    page.poster.click();
    expect(page.player().playVideo).toHaveBeenCalledTimes(1);
    expect(page.poster.classes.has('entering')).toBe(true);
    expect(page.poster.classes.has('loading')).toBe(false);
    vi.advanceTimersByTime(1799);
    expect(page.posterHidden()).toBe(false);
    vi.advanceTimersByTime(1);
    expect(page.posterHidden()).toBe(true);

    page.player().to(STATE.PLAYING);
    page.playButton.click();
    expect(page.player().pauseVideo).toHaveBeenCalledTimes(1);
    expect(page.starts()).toBe(1);
  });
});

describe('проигрыватель не загрузился', () => {
  it('ошибка скрипта: сообщение, затем новая попытка с одним проигрывателем', async () => {
    const page = await openPlayer();
    page.poster.click();
    page.scripts[0].onerror?.();
    expect(page.poster.classes.has('loading')).toBe(false);
    expect(page.poster.classes.has('error')).toBe(true);
    expect(page.note()).toContain('Видео не загрузилось');

    page.poster.click();
    expect(page.poster.classes.has('loading')).toBe(true);
    expect(page.scripts).toHaveLength(2);
    expect(page.scripts[0].removed).toBe(true);
    page.apiLoaded();
    page.apiLoaded();
    expect(page.players).toHaveLength(1);
    page.player().becomeReady();
    expect(page.player().playVideo).toHaveBeenCalledTimes(1);
  });

  it('ошибка скрипта до нажатия: первое нажатие само начинает новую загрузку', async () => {
    const page = await openPlayer();
    page.scripts[0].onerror?.();
    expect(page.poster.classes.has('error')).toBe(false);
    page.poster.click();
    expect(page.scripts).toHaveLength(2);
    page.apiLoaded();
    page.player().becomeReady();
    expect(page.player().playVideo).toHaveBeenCalledTimes(1);
  });

  it('готовность не наступила: повтор заменяет проигрыватель, события старого не учитываются', async () => {
    const page = await openPlayer();
    page.apiLoaded();
    page.poster.click();
    vi.advanceTimersByTime(14999);
    expect(page.poster.classes.has('loading')).toBe(true);
    vi.advanceTimersByTime(1);
    expect(page.poster.classes.has('error')).toBe(true);

    page.poster.click();
    const [first, second] = page.players;
    expect(page.players).toHaveLength(2);
    expect(first.destroyed).toBe(true);
    first.becomeReady();
    first.to(STATE.PLAYING);
    expect(first.playVideo).not.toHaveBeenCalled();
    expect(second.playVideo).not.toHaveBeenCalled();
    expect(page.starts()).toBe(0);
    second.becomeReady();
    second.to(STATE.PLAYING);
    expect(second.playVideo).toHaveBeenCalledTimes(1);
    expect(page.starts()).toBe(1);
  });

  it('поздняя готовность после сообщения возвращает обычную кнопку', async () => {
    const page = await openPlayer();
    page.apiLoaded();
    page.poster.click();
    vi.advanceTimersByTime(15000);
    page.player().becomeReady();
    expect(page.poster.classes.has('error')).toBe(false);
    expect(page.note()).toBe('');
    expect(page.player().playVideo).not.toHaveBeenCalled();
    page.poster.click();
    expect(page.players).toHaveLength(1);
    expect(page.player().playVideo).toHaveBeenCalledTimes(1);
  });
});

describe('отложенный запуск не пошёл', () => {
  async function launched() {
    const page = await openPlayer();
    page.apiLoaded();
    page.poster.click();
    page.player().becomeReady();
    return page;
  }

  it.each([
    ['по событию браузера', (player: FakePlayer) => player.blockAutoplay()],
    ['по сроку без PLAYING', () => vi.advanceTimersByTime(8000)],
  ])('запрет браузера снимает загрузку, следующее нажатие запускает: %s', async (_name, block) => {
    const page = await launched();
    block(page.player());
    expect(page.poster.classes.has('loading')).toBe(false);
    expect(page.posterHidden()).toBe(false);
    expect(page.starts()).toBe(0);

    page.poster.click();
    expect(page.player().playVideo).toHaveBeenCalledTimes(2);
    page.player().to(STATE.PLAYING);
    vi.advanceTimersByTime(60000);
    expect(page.posterHidden()).toBe(true);
    expect(page.starts()).toBe(1);
  });

  it('буферизация не считается запретом', async () => {
    const page = await launched();
    page.player().to(STATE.BUFFERING);
    vi.advanceTimersByTime(23999);
    expect(page.poster.classes.has('loading')).toBe(true);
    page.player().to(STATE.PLAYING);
    vi.advanceTimersByTime(60000);
    expect(page.posterHidden()).toBe(true);
    expect(page.player().playVideo).toHaveBeenCalledTimes(1);
  });

  it('бесконечная буферизация заканчивается сообщением, позднее видео убирает постер', async () => {
    const page = await launched();
    page.player().to(STATE.BUFFERING);
    vi.advanceTimersByTime(24000);
    expect(page.poster.classes.has('error')).toBe(true);
    page.player().to(STATE.PLAYING);
    vi.advanceTimersByTime(1800);
    expect(page.posterHidden()).toBe(true);
    expect(page.starts()).toBe(1);
  });
});

describe('обложка и первые субтитры ничем не закрыты', () => {
  // мышь подошла к постеру и нажала: движение перед нажатием включает панель
  async function started() {
    const page = await openPlayer();
    page.apiLoaded();
    page.player().becomeReady();
    page.stage.fire('mousemove', { screenX: 10, screenY: 10 });
    page.poster.click();
    page.player().to(STATE.UNSTARTED);
    page.player().to(STATE.BUFFERING);
    return page;
  }

  it('длительность скрыта на узком экране и остаётся на широком', async () => {
    const css = (await openPlayer()).html.match(/<style>([\s\S]*?)<\/style>/)![1];
    const [wide, narrow] = css.split('@media(max-width:480px)');
    expect(narrow).toMatch(/#dur\{display:none\}/);
    // по углам обложки бывает мелкий текст, середина нижнего края свободна (#2732)
    expect(wide).toMatch(/#dur\{position:absolute;left:50%;bottom:12px;transform:translateX\(-50%\);display:flex/);
  });

  it('стили прячут панель на старте после правила, которое её показывает', async () => {
    const { html } = await openPlayer();
    const hide = html.indexOf('#stage.intro #bar{opacity:0;pointer-events:none}');
    expect(hide).toBeGreaterThan(html.indexOf('#stage.paused #bar{opacity:1'));
  });

  it('нажатие запуска и буферизация панель не показывают, через 5 секунд запрет снят', async () => {
    const page = await started();
    expect(page.barVisible()).toBe(false);
    vi.advanceTimersByTime(1900);
    page.player().to(STATE.PLAYING);
    // постер исчез из-под неподвижного курсора
    page.stage.fire('mousemove', { screenX: 10, screenY: 10 });
    page.player().to(STATE.BUFFERING);
    expect(page.barVisible()).toBe(false);
    page.player().to(STATE.PLAYING);
    vi.advanceTimersByTime(3099);
    expect(page.stage.classes.has('intro')).toBe(true);
    vi.advanceTimersByTime(1);
    expect(page.stage.classes.has('intro')).toBe(false);
    expect(page.barVisible()).toBe(false);
  });

  it('запуск, нажатый до готовности, тоже не показывает панель', async () => {
    const page = await openPlayer();
    page.stage.fire('touchstart');
    page.poster.click();
    page.apiLoaded();
    page.player().becomeReady();
    page.player().to(STATE.BUFFERING);
    page.player().to(STATE.PLAYING);
    expect(page.stage.classes.has('intro')).toBe(true);
    expect(page.barVisible()).toBe(false);
  });

  it.each([
    ['движение мыши', (page: Awaited<ReturnType<typeof started>>) => page.stage.fire('mousemove', { screenX: 11, screenY: 10 })],
    ['касание', (page: Awaited<ReturnType<typeof started>>) => page.stage.fire('touchstart')],
    ['переход с клавиатуры', (page: Awaited<ReturnType<typeof started>>) => page.bar.fire('focusin')],
    ['пауза', (page: Awaited<ReturnType<typeof started>>) => page.player().to(STATE.PAUSED)],
  ])('панель сразу возвращает %s', async (_name, act) => {
    const page = await started();
    page.player().to(STATE.PLAYING);
    vi.advanceTimersByTime(2000);
    expect(page.barVisible()).toBe(false);
    act(page);
    expect(page.barVisible()).toBe(true);
  });

  it('повторный запуск отсчитывает 5 секунд заново', async () => {
    const page = await started();
    vi.advanceTimersByTime(1000);
    page.poster.click();
    vi.advanceTimersByTime(4999);
    expect(page.stage.classes.has('intro')).toBe(true);
    vi.advanceTimersByTime(1);
    expect(page.stage.classes.has('intro')).toBe(false);
  });

  it('после запрета браузера заставка снова кнопка, панель не заблокирована', async () => {
    const page = await openPlayer();
    page.apiLoaded();
    page.poster.click();
    page.player().becomeReady();
    page.player().blockAutoplay();
    expect(page.poster.classes.has('loading')).toBe(false);
    expect(page.posterHidden()).toBe(false);
    expect(page.stage.classes.has('intro')).toBe(false);
  });
});
