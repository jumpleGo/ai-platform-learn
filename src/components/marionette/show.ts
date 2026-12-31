import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { fuse } from './fuse';
import { loadArt } from './gaze';
import { createHand } from './hand';
import { COLORS, gold, lacquer, paint, woodTexture } from './materials';
import { loadMeshes } from './meshes';
import { createPuppet, ROLES, STRINGS, type Puppet } from './puppet';
import { createStrings } from './strings';
import { createTheatre } from './theatre';

export type ShowOptions = {
  canvas: HTMLCanvasElement;
  /** Строки афиши: широкий экран и узкий */
  title: { wide: string[]; narrow: string[]; family: string };
  calm: boolean;
  onReady: () => void;
  onLose: () => void;
};
export type Show = { dispose: () => void };

type Shot = {
  eye: THREE.Vector3; look: THREE.Vector3;
  /** Сдвиг картинки в долях экрана: вправо и вниз */
  dx: number; dy: number;
  strings: number; bow: number; curtain: number; gloom: number; hand: number; focus: number;
};

const smooth = (t: number) => t * t * (3 - 2 * t);
const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));

/** Полный набор — компьютеру с нормальной видеокартой, облегчённый — телефонам и слабым машинам. */
function pickLite(): boolean {
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  return window.matchMedia('(pointer: coarse)').matches || Math.min(window.innerWidth, window.innerHeight) < 600 || navigator.hardwareConcurrency <= 4 || memory <= 4;
}
/** Отдать поток странице: сборка сцены не должна морозить прокрутку и нажатия. */
const breathe = () => new Promise<void>((resolve) => { setTimeout(resolve, 0); });
const FRAME = 1000 / 72;

export async function createShow({ canvas, title, calm, onReady, onLose }: ShowOptions, signal: AbortSignal): Promise<Show> {
  const lite = pickLite();
  const [meshes, art] = await Promise.all([loadMeshes(`/marionette/meshes${lite ? '-lite' : ''}.bin`), loadArt(lite), document.fonts.load(`400 80px ${title.family}`, 'Агенты')]);
  if (signal.aborted) return { dispose: () => undefined };

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: lite, powerPreference: 'high-performance' });
  const info = renderer.getContext().getExtension('WEBGL_debug_renderer_info');
  const card = info ? String(renderer.getContext().getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
  if (/swiftshader|llvmpipe|software|basic render/i.test(card)) {
    renderer.dispose();
    throw new Error('Нет видеокарты, остаётся афиша');
  }
  renderer.shadowMap.autoUpdate = false;
  // чтение журнала шейдеров останавливает поток до конца компиляции
  renderer.debug.checkShaderErrors = process.env.NODE_ENV === 'development';
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(COLORS.night);
  scene.fog = new THREE.Fog(COLORS.night, 24, 46);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.2;
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 80);

  // --- свет ---
  const key = new THREE.SpotLight('#ffe2b8', 360, 40, 0.62, 0.55, 2);
  key.position.set(-5, 12.5, 11);
  key.target.position.set(0, 2.5, 0);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(lite ? 1024 : 2048);
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  key.shadow.radius = 5;
  key.shadow.camera.near = 6;
  key.shadow.camera.far = 30;
  const rimBlue = new THREE.SpotLight('#5b7cff', 900, 30, 0.7, 0.8, 2);
  rimBlue.position.set(7, 9, -5);
  rimBlue.target.position.set(0, 3, 1);
  rimBlue.castShadow = !lite;
  rimBlue.shadow.mapSize.setScalar(1024);
  rimBlue.shadow.bias = -0.0006;
  rimBlue.shadow.normalBias = 0.03;
  const rimRed = new THREE.SpotLight('#ff4a5e', 620, 30, 0.7, 0.8, 2);
  rimRed.position.set(-8, 7, -4);
  rimRed.target.position.set(0, 3, 1);
  const follow = new THREE.SpotLight('#fff1d4', 0, 26, 0.2, 0.5, 2);
  follow.position.set(2, 10, 9);
  follow.castShadow = !lite;
  follow.shadow.mapSize.setScalar(1024);
  follow.shadow.bias = -0.0004;
  follow.shadow.normalBias = 0.02;
  const alarm = new THREE.PointLight('#ff1e2e', 0, 22, 1.4);
  alarm.position.set(0, 6.5, 3);
  scene.add(key, key.target, rimBlue, rimBlue.target, rimRed, rimRed.target, follow, follow.target, alarm);
  const ambient = new THREE.HemisphereLight('#6d86ff', '#5a1626', 0.75);
  scene.add(ambient);
  const rampPower = lite ? 20 : 9;
  const ramp = (lite ? [0] : [-4.2, 0, 4.2]).map((x) => {
    const light = new THREE.PointLight('#ff9d45', rampPower, lite ? 13 : 9, 1.7);
    light.position.set(x, 0.45, 4.6);
    scene.add(light);
    return light;
  });

  // --- труппа ---
  await breathe();
  const theatre = createTheatre(art, lite);
  scene.add(theatre.root);
  await breathe();
  const hand = createHand(meshes);
  scene.add(hand.root);
  const troupe = new THREE.Group();
  scene.add(troupe);
  const puppets: Puppet[] = [];
  for (const role of ROLES) {
    await breathe();
    const puppet = createPuppet(role, meshes);
    puppets.push(puppet);
    troupe.add(puppet.root, puppet.body);
  }
  const PER = STRINGS + 1;
  const strings = createStrings(puppets.length * PER);
  scene.add(strings.object);

  // ваги — деревянные крестовины между пальцем и куклой
  const barWood = lacquer('#ffffff', { map: woodTexture(9) });
  const bars = puppets.map(() => {
    const bar = new THREE.Group();
    const stick = (w: number, d: number, z: number) => {
      const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, Math.max(w, d), 6, 16), barWood);
      if (w > d) m.rotation.z = Math.PI / 2; else m.rotation.x = Math.PI / 2;
      m.position.z = z;
      m.castShadow = true;
      bar.add(m);
    };
    stick(0.05, 0.62, 0.05); stick(0.95, 0.05, 0.18); stick(0.62, 0.05, -0.16);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.014, 10, 24), gold());
    ring.position.y = 0.08;
    bar.add(ring);
    troupe.add(bar);
    return { group: bar, position: new THREE.Vector3(), velocity: new THREE.Vector3(), ready: false };
  });
  troupe.add(fuse(bars.map((b) => b.group)));
  const eyelet = new THREE.Vector3(0, 0.08, 0);
  const hooks = [[0, 0, 0.36], [-0.48, 0, 0.18], [0.48, 0, 0.18], [-0.32, 0, -0.16], [0.32, 0, -0.16]].map(([x, y, z]) => new THREE.Vector3(x, y, z));

  // --- афиша: заголовок висит между рукой и куклами, нити проходят перед ним ---
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false }));
  sign.renderOrder = -1;
  scene.add(sign);
  const drawSign = (lines: string[]) => {
    const size = 200, gap = 1.06;
    const probe = document.createElement('canvas').getContext('2d');
    if (!probe) return 1;
    probe.font = `400 ${size}px ${title.family}`;
    const width = Math.ceil(Math.max(...lines.map((l) => probe.measureText(l).width))) + 40;
    const height = Math.ceil(lines.length * size * gap + 50);
    const texture = paint(width, height, (ctx, w) => {
      ctx.font = `400 ${size}px ${title.family}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      lines.forEach((line, i) => {
        const y = size * 0.86 + i * size * gap;
        ctx.fillStyle = '#c10f2c';
        for (let k = 12; k > 0; k--) ctx.fillText(line, w / 2 + k * 0.5, y + k);
        ctx.fillStyle = COLORS.cream;
        ctx.fillText(line, w / 2, y);
      });
    });
    sign.material.map?.dispose();
    sign.material.map = texture;
    sign.material.needsUpdate = true;
    return width / height;
  };

  // --- постобработка ---
  const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.28, 0.5, 1.25);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  // --- мизансцены ---
  let width = 1, height = 1, narrow = false, ratio = 1;
  let shots: Shot[] = [];
  let marks: number[] = [];
  let handHome = new THREE.Vector3();
  let curtainEdge = 7;
  const homes = puppets.map(() => new THREE.Vector3());
  const floor = lite ? 0.8 : 0.7;
  let maxDpr = Math.min(window.devicePixelRatio, lite ? 1.75 : 1.5);

  const stage = () => {
    const aspect = width / height;
    narrow = aspect < 0.85;
    const gap = narrow ? 1.3 : Math.min(2.25, 1.35 + aspect * 0.52);
    const scale = narrow ? 1.12 : 1.28;
    puppets.forEach((p, i) => {
      const k = i - 2;
      homes[i].set(k * gap, 0, narrow ? (i % 2 ? -1.1 : 0.7) : Math.abs(k) * 0.42 - 0.5);
      p.root.scale.setScalar(scale);
      p.root.rotation.y = -k * (narrow ? 0.05 : 0.09);
    });
    handHome = new THREE.Vector3(0, narrow ? 11.1 : 9.8, 0.9);
    hand.root.scale.setScalar(narrow ? 1.75 : 2.05);
    theatre.gaze.place(narrow);
    const signRatio = drawSign(narrow ? title.narrow : title.wide);
    const signWidth = narrow ? 5.3 : Math.min(11, aspect * 6.4);
    sign.scale.set(signWidth, signWidth / signRatio, 1);
    sign.position.set(0, narrow ? 5.6 : 4.45, -1.9);

    const far = narrow ? Math.max(20.9, 3.05 / (Math.tan(Math.PI / 12) * aspect)) : 19.5;
    const base: Shot = {
      eye: new THREE.Vector3(0, narrow ? 5.1 : 3.7, far), look: new THREE.Vector3(0, narrow ? 5.35 : 4.35, 0),
      dx: 0, dy: narrow ? (height < 640 ? -0.24 : -0.14) : -0.055, strings: 5, bow: 0, curtain: 1, gloom: 0, hand: 0, focus: -1,
    };
    // камера стоит так, чтобы край кулисы был чуть в кадре
    curtainEdge = Math.max(3.4, (far - 3.6) * Math.tan(Math.PI / 12) * aspect * 0.86);
    const near = (i: number): Shot => ({
      ...base,
      eye: new THREE.Vector3(homes[i].x * 0.86 + (narrow ? 0 : 0.5), 2.7, homes[i].z + (narrow ? 14 : 12.6)),
      look: new THREE.Vector3(homes[i].x, narrow ? 2.4 : 3.15, homes[i].z),
      dx: narrow ? 0 : 0.235, dy: narrow ? -0.21 : 0.05, strings: i + 1, gloom: 0.25, focus: i,
    });
    shots = [
      base,
      { ...base, eye: new THREE.Vector3(0, narrow ? 3 : 2.6, narrow ? far : 15.5), look: new THREE.Vector3(0, narrow ? 3.3 : 3.2, 0), strings: 0, gloom: 1, hand: 1, dy: narrow ? 0.14 : 0.06 },
      ...ROLES.map((_, i) => near(i)),
      { ...base, eye: new THREE.Vector3(narrow ? 0.6 : 1.4, narrow ? 17.5 : 14.6, narrow ? -9 : -7.4), look: new THREE.Vector3(0, narrow ? 5.5 : 5.2, 1.6), dx: narrow ? 0 : 0.2, dy: narrow ? -0.2 : 0, gloom: 0.15 },
      { ...base, eye: new THREE.Vector3(narrow ? 0 : -2.2, 3, narrow ? far * 0.92 : 21.5), look: new THREE.Vector3(0, narrow ? 3.4 : 3.5, 0), dx: narrow ? 0 : -0.215, dy: narrow ? -0.24 : 0, bow: 1 },
      { ...base, curtain: 0, bow: 1, gloom: 0.45 },
    ];
  };

  const sizeEffects = () => {
    if (lite) return;
    composer.setPixelRatio(ratio);
    composer.setSize(width, height);
    // свечение размыто, ему хватает половины разрешения
    bloom.setSize(width * ratio * 0.5, height * ratio * 0.5);
  };
  const measure = () => {
    marks = Array.from(document.querySelectorAll<HTMLElement>('[data-shot]')).map((el) => {
      const box = el.getBoundingClientRect();
      return box.top + window.scrollY + box.height / 2;
    });
  };
  const resize = () => {
    // адресная строка телефона меняет высоту — пересобираем сцену только при смене ширины или заметной высоты
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (w !== width || Math.abs(h - height) > 1) {
      width = w; height = h;
      ratio = maxDpr;
      renderer.setPixelRatio(ratio);
      renderer.setSize(w, h, false);
      sizeEffects();
      strings.resize(w, h);
      stage();
    }
    measure();
  };

  // --- указатель водит рукой, клик по кукле дёргает нить ---
  const pointer = new THREE.Vector2();
  const onMove = (e: PointerEvent) => { if (e.pointerType !== 'touch') pointer.set((e.clientX / width) * 2 - 1, 1 - (e.clientY / height) * 2); };
  const spot = new THREE.Vector3();
  const nearest = (x: number, y: number) => {
    let best = -1, distance = 0.2;
    puppets.forEach((p, i) => {
      spot.copy(p.root.position); spot.y += 1.5;
      spot.project(camera);
      const d = Math.hypot((spot.x - x) * (width / height), spot.y - y) / Math.max(0.6, 12 / camera.position.distanceTo(p.root.position));
      if (d < distance) { distance = d; best = i; }
    });
    return best;
  };
  const onDown = (e: PointerEvent) => {
    if ((e.target as HTMLElement).closest('a, button, summary, [role="dialog"]')) return;
    const i = nearest((e.clientX / width) * 2 - 1, 1 - (e.clientY / height) * 2);
    if (i >= 0) puppets[i].poke();
  };

  // --- кадр ---
  const eye = new THREE.Vector3(), look = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
  const state = { shot: 0, handX: 0, handY: 0, lift: 0, sway: 0, curtain: 0, gloom: 0, bow: 0, px: 0, py: 0, focusX: 0, focus: 0 };
  const curls = [0.5, 0.5, 0.5, 0.5, 0.5];
  let frame = 0, before = performance.now(), clock = 0, first = true, opened = 0, slow = 0, ticks = 0, beat = 0, aim = 0;

  const locate = () => {
    const middle = window.scrollY + height / 2;
    if (marks.length < 2 || middle <= marks[0]) return 0;
    for (let i = 0; i < marks.length - 1; i++) if (middle < marks[i + 1]) {
      // у каждой мизансцены есть полка: камера стоит, пока читают текст
      const t = (middle - marks[i]) / (marks[i + 1] - marks[i]);
      return i + smooth(Math.min(1, Math.max(0, (t - 0.18) / 0.64)));
    }
    return marks.length - 1;
  };

  const tick = (time: number) => {
    frame = requestAnimationFrame(tick);
    // на экранах 120 Гц рисуем каждый второй кадр, при спокойном режиме хватает 30
    if (!first && time - before < (calm ? 30 : FRAME * 0.9)) return;
    // под окном оплаты сцена замирает: размытие поверх живого кадра слишком дорогое
    if (!first && document.body.style.overflow === 'hidden') { before = time; return; }
    const real = (time - before) / 1000;
    before = time;
    const dt = Math.min(real, 1 / 24);
    clock += dt * (calm ? 0.35 : 1);

    // видеокарта не тянет — снижаем чёткость, а не частоту кадров
    if (!first && real < 0.2) {
      slow = slow * 0.96 + real * 0.04;
      if (++ticks > 90 && slow > 1 / 42 && !calm && ratio > floor) {
        ticks = 0;
        maxDpr = ratio = Math.max(floor, ratio * 0.82);
        renderer.setPixelRatio(ratio); renderer.setSize(width, height, false);
        sizeEffects();
      }
    }

    const wanted = Math.min(locate(), shots.length - 1);
    // переход по ссылке («Взять билет») — монтажная склейка: сцена сразу на месте, акты между не проигрываются
    const cut = Math.abs(wanted - aim) > 1.3;
    aim = wanted;
    state.shot = first || calm || cut ? wanted : damp(state.shot, wanted, 5.5, dt);
    const i = Math.min(Math.floor(state.shot), shots.length - 2), t = state.shot - i;
    const from = shots[i], to = shots[i + 1];
    const mix = (k: 'dx' | 'dy' | 'curtain' | 'gloom' | 'bow' | 'hand') => from[k] + (to[k] - from[k]) * t;
    eye.lerpVectors(from.eye, to.eye, t);
    look.lerpVectors(from.look, to.look, t);
    state.px = damp(state.px, calm ? 0 : pointer.x, 3.5, dt);
    state.py = damp(state.py, calm ? 0 : pointer.y, 3.5, dt);
    eye.x += state.px * 0.55; eye.y += state.py * 0.28;
    camera.position.copy(eye);
    camera.lookAt(look);
    camera.aspect = width / height;
    camera.setViewOffset(width, height, -mix('dx') * width, -mix('dy') * height, width, height);

    if (!first) opened = Math.min(1, opened + dt / (calm ? 0.3 : 2.4));
    state.curtain = smooth(opened) * mix('curtain');
    theatre.setCurtain(state.curtain, curtainEdge, narrow ? 17 : 14);
    state.gloom = mix('gloom');
    state.bow = mix('bow');

    // --- рука ---
    const dive = mix('hand');
    const entry = 1 - smooth(Math.max(0, Math.min(1, (opened - 0.35) / 0.65)));
    // в актах рука опускается к той кукле, которую ведёт
    const focus = shots[Math.round(state.shot)].focus;
    state.focus = cut ? Number(focus >= 0) : damp(state.focus, focus >= 0 ? 1 : 0, 5, dt);
    if (focus >= 0) state.focusX = cut ? homes[focus].x * 0.72 : damp(state.focusX, homes[focus].x * 0.72, 5, dt);
    const previous = state.handX;
    state.handX = damp(state.handX, state.px * (narrow ? 0.3 : 1.1) + Math.sin(clock * 0.55) * 0.3, 4, dt);
    state.sway = damp(state.sway, (previous - state.handX) / Math.max(dt, 0.001) * 0.35, 6, dt);
    hand.root.position.set(state.handX + state.focusX * state.focus, handHome.y - state.focus * (narrow ? 2.6 : 1.55) + Math.sin(clock * 0.8) * 0.14 + state.py * 0.25 + dive * 1.5 + entry * 5 - state.bow * 0.35, handHome.z);
    hand.root.rotation.set(-0.62 + Math.sin(clock * 0.7) * 0.05 + state.py * 0.06, state.px * 0.22, Math.sin(clock * 0.5) * 0.06 - state.px * 0.08);
    puppets.forEach((p, f) => { curls[f] = damp(curls[f], dive > 0.5 ? 0.12 : 0.62 - p.pull * 0.42 * p.life, 16, dt); });
    hand.update(curls, clock);

    // --- куклы и нити ---
    const tied = state.shot < 0.42 ? 5 : state.shot < 1.45 ? 0 : Math.min(5, Math.floor(state.shot - 0.55));
    puppets.forEach((p, n) => {
      const attached = n < tied, bar = bars[n], tip = hand.tips[n];
      const lag = state.sway * (attached ? 1 : 0);
      p.root.position.copy(homes[n]);
      p.root.position.x += attached ? state.handX * 0.35 * p.life : 0;
      p.root.position.y = 0;
      p.update({ time: clock, dt, attached, bow: state.bow * p.life, sway: lag });

      // вага качается на пружине под пальцем
      a.set(tip.x + (homes[n].x - tip.x) * 0.56, tip.y - (narrow ? 0.85 : 0.7), tip.z * 0.6 + homes[n].z * 0.4);
      if (!attached) a.set(tip.x + (homes[n].x - tip.x) * 0.3, tip.y - 0.75, tip.z);
      if (!bar.ready) { bar.position.copy(a); bar.ready = true; }
      bar.velocity.addScaledVector(b.subVectors(a, bar.position), dt * 95).multiplyScalar(Math.exp(-dt * 9));
      bar.position.addScaledVector(bar.velocity, dt);
      bar.group.position.copy(bar.position);
      bar.group.rotation.set(0.42 + Math.sin(clock * 1.3 + n) * 0.05, p.root.rotation.y, (attached ? (p.pull - 0.5) * 0.42 * p.life : Math.sin(clock * 1.1 + n) * 0.25) + state.sway * 0.12);
      bar.group.updateMatrixWorld(true);
        strings.set(n * PER, tip, b.copy(eyelet).applyMatrix4(bar.group.matrixWorld), p.pull, true, clock, dt);
      hooks.forEach((hook, k) => strings.set(n * PER + 1 + k, a.copy(hook).applyMatrix4(bar.group.matrixWorld), p.anchors[k], p.pull * p.life, attached, clock, dt));
    });
    strings.commit();

    // --- свет ---
    const power = (0.12 + 0.88 * smooth(opened)) * (1 - state.gloom * 0.8);
    const red = Math.max(0, 1 - Math.abs(state.shot - 1) * 1.5);
    key.intensity = 540 * power;
    rimBlue.intensity = 300 * (0.35 + power * 0.65);
    rimRed.intensity = 130 * (0.35 + power * 0.65) + red * 260;
    ambient.intensity = 0.32 * (0.4 + power * 0.6);
    alarm.intensity = red * (20 + Math.sin(clock * 5) * 5);
    ramp.forEach((light) => { light.intensity = rampPower * (1 - red * 0.85); });
    follow.intensity = 230 * state.focus;
    follow.target.position.set(state.focusX / 0.72, 1.4, 0);
    follow.position.x = state.focusX / 0.72 + 2.5;
    theatre.update(clock, power);
    // без мыши взгляд следит за куклой, которую сейчас ведёт рука
    theatre.gaze.update(clock, dt, state.px * 0.9 + (state.focusX / 6) * state.focus + Math.sin(clock * 0.43) * 0.16, state.py * 0.7 - 0.38 - state.gloom * 0.15, smooth(opened), red);

    const signOn = Math.max(0, 1 - state.shot * 3.2);
    sign.visible = signOn > 0.01;
    sign.material.opacity = signOn;
    sign.material.color.setScalar(0.1 + 0.98 * smooth(opened));

    // за закрытым занавесом рисовать некого
    const hidden = opened === 1 && state.curtain < 0.004;
    troupe.visible = hand.root.visible = strings.object.visible = !hidden;
    // тени обновляются через кадр, прожектор-пистолет — только когда горит
    beat++;
    const slowTick = lite ? beat % 3 === 0 : beat % 2 === 0;
    key.shadow.autoUpdate = slowTick;
    rimBlue.shadow.autoUpdate = !slowTick;
    follow.shadow.autoUpdate = slowTick && state.focus > 0.02;
    renderer.shadowMap.needsUpdate = first || !lite || slowTick;
    if (first) key.shadow.needsUpdate = rimBlue.shadow.needsUpdate = follow.shadow.needsUpdate = true;
    if (lite) renderer.render(scene, camera); else composer.render(dt);
    if (first) { first = false; before = performance.now(); onReady(); }
  };

  const onLost = (e: Event) => { e.preventDefault(); onLose(); };

  resize();
  await breathe();
  // шейдеры зависят от буфера вывода: компилируем под тот, в который пойдёт кадр
  if (!lite) renderer.setRenderTarget(composer.readBuffer);
  await renderer.compileAsync(scene, camera);
  renderer.setRenderTarget(null);
  if (!signal.aborted) {
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onDown);
    frame = requestAnimationFrame(tick);
  }
  // система отобрала видеопамять (частое дело на телефонах) — возвращаем афишу, а после восстановления сцену
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onReady);
  const observer = new ResizeObserver(resize);
  observer.observe(document.body);

  return {
    dispose: () => {
      cancelAnimationFrame(frame);
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onReady);
      observer.disconnect();
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      scene.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        object.geometry.dispose();
        for (const m of [object.material].flat() as THREE.Material[]) m.dispose();
      });
      environment.dispose(); pmrem.dispose(); composer.dispose(); target.dispose(); renderer.dispose();
    },
  };
}
