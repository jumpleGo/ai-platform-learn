import * as THREE from 'three';
import { fuse } from './fuse';
import type { Meshes } from './meshes';
import { cloth, COLORS, gold, lacquer, paint, woodTexture } from './materials';

export type Role = 'coder' | 'prompter' | 'tester' | 'juggler' | 'reviewer';
export const ROLES: readonly Role[] = ['coder', 'prompter', 'tester', 'juggler', 'reviewer'];

// Узлы тела. Физика — точки с жёсткими расстояниями, мышцы тянут их к позе
const HEAD = 0, NECK = 1, PELVIS = 2, SH_L = 3, SH_R = 4, EL_L = 5, EL_R = 6, HA_L = 7, HA_R = 8,
  HIP_L = 9, HIP_R = 10, KN_L = 11, KN_R = 12, FT_L = 13, FT_R = 14, COUNT = 15;
const UPPER = 0.35, FORE = 0.33, THIGH = 0.42, SHIN = 0.42;
const BONES: readonly [number, number, number][] = [
  [HEAD, NECK, 0.3], [NECK, PELVIS, 0.6], [NECK, SH_L, 0.27], [NECK, SH_R, 0.27], [SH_L, SH_R, 0.5],
  [SH_L, PELVIS, 0.6], [SH_R, PELVIS, 0.6], [PELVIS, HIP_L, 0.14], [PELVIS, HIP_R, 0.14], [HIP_L, HIP_R, 0.26],
  [HIP_L, NECK, 0.66], [HIP_R, NECK, 0.66], [SH_L, EL_L, UPPER], [SH_R, EL_R, UPPER], [EL_L, HA_L, FORE], [EL_R, HA_R, FORE],
  [HIP_L, KN_L, THIGH], [HIP_R, KN_R, THIGH], [KN_L, FT_L, SHIN], [KN_R, FT_R, SHIN],
];
const RADIUS = [0.26, 0.14, 0.16, 0.1, 0.1, 0.06, 0.06, 0.07, 0.07, 0.1, 0.1, 0.07, 0.07, 0.09, 0.09];
/** Куда привязаны нити: голова, кисти, колени */
const ANCHORS = [HEAD, HA_L, HA_R, KN_L, KN_R] as const;
export const STRINGS = ANCHORS.length;

type Pose = {
  x: number; bob: number; lean: number; turn: number;
  nod: number; look: number;
  handL: THREE.Vector3; handR: THREE.Vector3; footL: THREE.Vector3; footR: THREE.Vector3;
  /** Разворот кистей и то, насколько он важнее линии предплечья: 0…1 */
  gripL: THREE.Quaternion; gripR: THREE.Quaternion; holdL: number; holdR: number;
};

export type PuppetInput = { time: number; dt: number; attached: boolean; bow: number; sway: number };

export type Puppet = {
  role: Role;
  root: THREE.Group;
  /** Слитые сетки: лежат в сцене рядом с root, а двигаются его узлами */
  body: THREE.Group;
  /** Точки привязки нитей в мировых координатах */
  anchors: THREE.Vector3[];
  /** Насколько палец тянет нить прямо сейчас: 0…1 */
  pull: number;
  /** Кукла ожила: растёт от 0 до 1 после привязки нитей */
  life: number;
  poke: () => void;
  update: (input: PuppetInput) => void;
};

// Все движения собраны из этих кривых: скорость и ускорение на концах нулевые, рывков нет
const ease = (from: number, to: number, u: number) => {
  const t = Math.min(1, Math.max(0, (u - from) / (to - from)));
  return t * t * t * (t * (t * 6 - 15) + 10);
};
const wave = (t: number, period: number) => Math.sin((t / period) * Math.PI * 2);
const UP = new THREE.Vector3(0, 1, 0), DOWN = new THREE.Vector3(0, -1, 0), FRONT = new THREE.Vector3(0, 0, 1), BACK = new THREE.Vector3(0, 0, -1);

// Жонглёр: по два кубика на руку, бросок раз в секунду. Скорость кисти в миг броска и ловли равна скорости кубика
const THROW = { period: 1, dwell: 0.5, inner: 0.34, outer: 0.68, y: 1.24, rise: 0.8 };
const FLIGHT = THROW.period * (2 - THROW.dwell), GRAVITY = (8 * THROW.rise) / FLIGHT ** 2, LAUNCH = (GRAVITY * FLIGHT) / 2;
const DRIFT = (THROW.outer - THROW.inner) / FLIGHT;
// Тестер: бочка с дырой, из неё лезет баг. Координаты в развороте куклы
const TURN = -0.6, BARREL = { x: 0.2, z: 0.8, top: 0.62 }, BUG = 0.175;
const HEAD_DROP = 0.3, HEAD_REACH = 0.62;
// Ревьюер: лист едет из левой стопки под печать и в правую; высоты — верх стопок
const SHEET = { left: 1.002, middle: 0.897, right: 0.971, x: 0.34, z: 0.5 }, STAMP = 0.246;
const BOOK = new THREE.Vector3(0, 1.22, 0.36), BOOK_TILT = 0.2;

const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3(), tmpC = new THREE.Vector3(), tmpM = new THREE.Matrix4();

function costume(role: Role): THREE.CanvasTexture {
  return paint(1024, 512, (ctx, w, h) => {
    const buttons = (color: string, step = 74) => {
      for (let y = 60; y < h - 40; y += step) {
        ctx.fillStyle = 'rgba(0,0,0,.35)';
        ctx.beginPath(); ctx.arc(w * 0.25 + 3, y + 5, 15, 0, 7); ctx.fill();
        ctx.fillStyle = color;
        ctx.beginPath(); ctx.arc(w * 0.25, y, 14, 0, 7); ctx.fill();
      }
    };
    if (role === 'coder') {
      ctx.fillStyle = COLORS.vermilion; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#d93208'; ctx.fillRect(0, h - 60, w, 60);
      ctx.fillStyle = COLORS.cream;
      ctx.font = '700 150px monospace'; ctx.textAlign = 'center';
      ctx.fillText('</>', w * 0.25, h * 0.5);
      ctx.strokeStyle = '#d93208'; ctx.lineWidth = 8;
      ctx.strokeRect(w * 0.14, h * 0.62, w * 0.22, h * 0.24);
    } else if (role === 'prompter') {
      ctx.fillStyle = COLORS.emerald; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#07724b'; ctx.lineWidth = 7;
      for (let x = 0; x < w; x += 64) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
      ctx.fillStyle = COLORS.cream; ctx.fillRect(w * 0.18, 0, w * 0.14, h * 0.75);
      ctx.fillStyle = '#b3122f';
      ctx.beginPath(); ctx.moveTo(w * 0.25, 60); ctx.lineTo(w * 0.17, 16); ctx.lineTo(w * 0.17, 110); ctx.lineTo(w * 0.25, 60); ctx.lineTo(w * 0.33, 16); ctx.lineTo(w * 0.33, 110); ctx.fill();
      for (let y = 160; y < 380; y += 70) { ctx.fillStyle = COLORS.gold; ctx.beginPath(); ctx.arc(w * 0.25, y, 11, 0, 7); ctx.fill(); }
    } else if (role === 'tester') {
      ctx.fillStyle = COLORS.saffron; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#17122b';
      ctx.save(); ctx.beginPath(); ctx.rect(0, h * 0.56, w, h * 0.17); ctx.clip();
      for (let x = -200; x < w + 200; x += 80) { ctx.beginPath(); ctx.moveTo(x, h * 0.73); ctx.lineTo(x + 40, h * 0.73); ctx.lineTo(x + 110, h * 0.56); ctx.lineTo(x + 70, h * 0.56); ctx.fill(); }
      ctx.restore();
      buttons('#17122b', 90);
    } else if (role === 'juggler') {
      ctx.fillStyle = COLORS.cobalt; ctx.fillRect(0, 0, w, h);
      const dx = w / 12, dy = h / 5;
      for (let r = -1; r < 6; r++) for (let c = 0; c < 12; c++) {
        ctx.fillStyle = (r + c) % 2 ? '#ff2e63' : COLORS.saffron;
        if ((r + c) % 2 === 0 && c % 3) continue;
        const cx = (c + 0.5) * dx, cy = (r + 0.5) * dy;
        ctx.beginPath(); ctx.moveTo(cx, cy - dy / 2); ctx.lineTo(cx + dx / 2, cy); ctx.lineTo(cx, cy + dy / 2); ctx.lineTo(cx - dx / 2, cy); ctx.fill();
      }
      buttons(COLORS.cream, 100);
    } else {
      ctx.fillStyle = COLORS.violet; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = COLORS.cream; ctx.beginPath(); ctx.moveTo(w * 0.16, 0); ctx.lineTo(w * 0.34, 0); ctx.lineTo(w * 0.25, h * 0.6); ctx.fill();
      ctx.fillStyle = '#4417b8'; ctx.beginPath(); ctx.moveTo(w * 0.1, 0); ctx.lineTo(w * 0.17, 0); ctx.lineTo(w * 0.25, h * 0.6); ctx.lineTo(w * 0.15, h * 0.35); ctx.fill();
      ctx.beginPath(); ctx.moveTo(w * 0.4, 0); ctx.lineTo(w * 0.33, 0); ctx.lineTo(w * 0.25, h * 0.6); ctx.lineTo(w * 0.35, h * 0.35); ctx.fill();
      ctx.fillStyle = COLORS.gold; ctx.beginPath(); ctx.arc(w * 0.25, h * 0.7, 14, 0, 7); ctx.arc(w * 0.25, h * 0.84, 14, 0, 7); ctx.fill();
      ctx.fillStyle = '#ff3b3b'; ctx.beginPath(); ctx.arc(w * 0.25, 60, 26, 0, 7); ctx.fill();
    }
  });
}

const PALETTE: Record<Role, { sleeve: string; trousers: string; shoe: string; skin: string }> = {
  coder: { sleeve: COLORS.vermilion, trousers: '#2440a8', shoe: '#fff0d2', skin: '#ffcfa3' },
  prompter: { sleeve: COLORS.emerald, trousers: '#3b2118', shoe: '#7c1f16', skin: '#fac08e' },
  tester: { sleeve: '#fff0d2', trousers: '#ff8f0f', shoe: '#1d1836', skin: '#e19662' },
  juggler: { sleeve: '#ff2e63', trousers: COLORS.cobalt, shoe: COLORS.saffron, skin: '#f5b98f' },
  reviewer: { sleeve: COLORS.violet, trousers: '#1b1430', shoe: '#0f0b1e', skin: '#f0b284' },
};

export function createPuppet(role: Role, meshes: Meshes): Puppet {
  const root = new THREE.Group();
  const colors = PALETTE[role];
  const wood = lacquer('#ffffff', { map: woodTexture(role.length) });
  const brass = gold();
  const add = (parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, position?: [number, number, number], scale?: [number, number, number]) => {
    const mesh = new THREE.Mesh(geometry, material);
    if (position) mesh.position.set(...position);
    if (scale) mesh.scale.set(...scale);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const lathe = (points: [number, number][], segments = 40) =>
    new THREE.LatheGeometry(new THREE.SplineCurve(points.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(36), segments);

  // --- туловище ---
  const torso = new THREE.Group();
  root.add(torso);
  const jacket = cloth('#ffffff', { map: costume(role) });
  // фасад рисунка костюма (u = 0.25) разворачиваем на зрителя
  const chest = add(torso, lathe([[0.2, -0.68], [0.225, -0.6], [0.2, -0.42], [0.215, -0.2], [0.21, -0.06], [0.1, 0.03], [0.02, 0.04]], 64), jacket, undefined, [1.05, 1, 0.8]);
  chest.geometry.rotateY(-Math.PI / 2);
  add(torso, new THREE.TorusGeometry(0.205, 0.022, 12, 48), brass, [0, -0.5, 0], [1.06, 0.84, 1]).rotation.x = Math.PI / 2;
  add(torso, new THREE.CylinderGeometry(0.075, 0.085, 0.14, 24), wood, [0, 0.07, 0]);
  if (role === 'juggler' || role === 'prompter') {
    // гофрированный воротник
    const ruff = new THREE.TorusGeometry(0.16, 0.075, 14, 120);
    const p = ruff.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(p.getY(i), p.getX(i));
      const r = Math.hypot(p.getX(i), p.getY(i));
      p.setZ(i, p.getZ(i) * 0.45 + Math.sin(a * 18) * 0.035 * Math.min(1, (r - 0.09) * 8));
    }
    ruff.computeVertexNormals();
    add(torso, ruff, cloth(COLORS.cream), [0, 0.05, 0]).rotation.x = Math.PI / 2;
  }
  if (role === 'coder') {
    add(torso, new THREE.TorusGeometry(0.14, 0.065, 16, 48), cloth('#e63c0c'), [0, 0.03, -0.03], [1.15, 1, 1]).rotation.x = Math.PI / 2 - 0.2;
    for (const x of [-0.06, 0.06]) add(torso, new THREE.CylinderGeometry(0.009, 0.009, 0.2, 10), cloth(COLORS.cream), [x, -0.1, 0.185]);
  }

  // --- конечности: точёное дерево, рукав, шарнир ---
  const sleeveCloth = cloth(colors.sleeve), trouserCloth = cloth(colors.trousers);
  const limb = (length: number, r0: number, r1: number, material: THREE.Material, bare: number) => {
    const group = new THREE.Group();
    add(group, new THREE.SphereGeometry(r1 * 0.92, 24, 16), wood);
    const covered = length * (1 - bare);
    add(group, lathe([[r0 * 0.5, 0.02], [r0, -0.02], [r0 * 1.04, -covered * 0.4], [r1 * 1.1, -covered * 0.85], [r1 * 1.22, -covered], [r1 * 0.7, -covered]]), material);
    if (bare > 0) {
      add(group, lathe([[r1 * 0.72, -covered + 0.02], [r1 * 0.66, -length * 0.8], [r1 * 0.74, -length * 0.92], [r1 * 0.45, -length]]), wood);
      add(group, new THREE.TorusGeometry(r1 * 1.15, 0.013, 10, 32), brass, [0, -covered, 0]).rotation.x = Math.PI / 2;
    }
    root.add(group);
    return group;
  };
  const upperL = limb(UPPER, 0.085, 0.07, sleeveCloth, 0), upperR = limb(UPPER, 0.085, 0.07, sleeveCloth, 0);
  const foreL = limb(FORE, 0.068, 0.062, sleeveCloth, 0.3), foreR = limb(FORE, 0.068, 0.062, sleeveCloth, 0.3);
  const thighL = limb(THIGH, 0.115, 0.085, trouserCloth, 0), thighR = limb(THIGH, 0.115, 0.085, trouserCloth, 0);
  const shinL = limb(SHIN, 0.085, 0.075, trouserCloth, 0.24), shinR = limb(SHIN, 0.085, 0.075, trouserCloth, 0.24);

  const skin = lacquer(colors.skin, { vertexColors: true, roughness: 0.5 });
  const handL = new THREE.Group(), handR = new THREE.Group();
  const palm = meshes.geometry('palm');
  add(handL, palm, skin, undefined, [-0.17, 0.17, 0.17]);
  add(handR, palm, skin, undefined, [0.17, 0.17, 0.17]);
  const shoeMaterial = lacquer(colors.shoe, { vertexColors: true, clearcoat: 1, roughness: 0.3 });
  const shoe = meshes.geometry('shoe');
  const footL = new THREE.Group(), footR = new THREE.Group();
  for (const f of [footL, footR]) add(f, shoe, shoeMaterial, [0, 0.05, -0.02], [0.25, 0.25, 0.25]);
  root.add(handL, handR, footL, footR);

  // --- голова ---
  const head = new THREE.Group();
  root.add(head);
  const face = new THREE.Group();
  face.scale.setScalar(0.255);
  head.add(face);
  add(face, meshes.geometry(`head_${role}`), lacquer('#ffffff', { vertexColors: true, roughness: 0.46, clearcoat: 0.55 }));
  const iris = { coder: '#2b7a4b', prompter: '#2a62c9', tester: '#6b3512', juggler: '#7a2bd6', reviewer: '#a8641a' }[role];
  const eyeMap = paint(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#fffaf0'; ctx.fillRect(0, 0, w, h);
    const dot = (r: number, c: string, dx = 0, dy = 0) => { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(w * 0.25 + dx, h * 0.5 + dy, r, r, 0, 0, 7); ctx.fill(); };
    dot(25, '#1a1020'); dot(22, iris); dot(12, '#0a0610'); dot(5, '#ffffff', -8, -8);
  });
  const eyeMaterial = new THREE.MeshPhysicalMaterial({ map: eyeMap, roughness: 0.12, clearcoat: 1 });
  const eyes = [-0.33, 0.33].map((x) => add(face, new THREE.SphereGeometry(0.205, 32, 24), eyeMaterial, [x, 0.14, 0.74]));
  const lidMaterial = lacquer(colors.skin, { roughness: 0.5 });
  const lids = [-0.33, 0.33].map((x) => add(face, new THREE.SphereGeometry(0.222, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.5), lidMaterial, [x, 0.14, 0.74]));

  const hairColor = { coder: '#8a2b12', prompter: '#f4ead2', tester: '#2a1712', juggler: '#ff2e63', reviewer: '#1d1522' }[role];
  const hair = lacquer(hairColor, { roughness: 0.6, clearcoat: 0.3 });
  const tuft = (x: number, y: number, z: number, r: number, stretch = 1.6, tilt = 0) => {
    const m = add(face, new THREE.SphereGeometry(r, 20, 14), hair, [x, y, z], [1, stretch, 1]);
    m.rotation.z = tilt;
    return m;
  };
  if (role === 'coder') {
    // вихры и наушники
    for (let i = 0; i < 15; i++) {
      const a = (i / 15) * Math.PI * 2;
      tuft(Math.cos(a) * 0.62, 0.88 + Math.sin(i * 2.4) * 0.09, Math.sin(a) * 0.55 - 0.1, 0.27, 1.25, -Math.cos(a) * 0.8);
    }
    for (let i = 0; i < 5; i++) tuft(-0.4 + i * 0.2, 1.16 + (i % 2) * 0.12, 0.2, 0.2, 1.7, 0.5 - i * 0.25);
    const band = lacquer('#1c2f9e', { clearcoat: 1 });
    add(face, new THREE.TorusGeometry(1.08, 0.085, 16, 48, Math.PI), band, [0, 0.12, -0.02]);
    for (const s of [-1, 1]) {
      add(face, new THREE.CylinderGeometry(0.32, 0.36, 0.22, 36), band, [s * 1.05, 0.05, -0.02]).rotation.z = Math.PI / 2;
      add(face, new THREE.TorusGeometry(0.2, 0.035, 10, 32), new THREE.MeshStandardMaterial({ color: '#39f0ff', emissive: '#19d8ff', emissiveIntensity: 1.6 }), [s * 1.17, 0.05, -0.02]).rotation.y = Math.PI / 2;
    }
  } else if (role === 'prompter') {
    // академическая шапочка, пышные бакенбарды и усы, очки
    for (const s of [-1, 1]) {
      for (let i = 0; i < 4; i++) tuft(s * (0.83 - i * 0.02), 0.25 - i * 0.22, -0.2 + i * 0.08, 0.24 - i * 0.02, 1.1);
      for (let i = 0; i < 4; i++) tuft(s * (0.1 + i * 0.13), -0.27 - i * 0.035 + (i === 3 ? 0.08 : 0), 0.98 - i * 0.09, 0.12 - i * 0.017, 0.85, s * 1.1);
      add(face, new THREE.TorusGeometry(0.27, 0.03, 12, 40), brass, [s * 0.33, 0.13, 0.98]);
    }
    add(face, new THREE.CylinderGeometry(0.02, 0.02, 0.14, 8), brass, [0, 0.17, 1.02]).rotation.z = Math.PI / 2;
    const cap = cloth('#3a1cb0');
    add(face, lathe([[0.93, 0.5], [0.95, 0.65], [0.85, 0.98], [0.02, 1.04]]), cap);
    add(face, new THREE.BoxGeometry(2.05, 0.07, 2.05), cap, [0, 1.08, -0.05]).rotation.y = Math.PI / 4;
    add(face, new THREE.CylinderGeometry(0.018, 0.018, 0.72, 8), brass, [1.0, 0.75, 0.3]);
    add(face, new THREE.ConeGeometry(0.1, 0.34, 20), brass, [1.0, 0.3, 0.3]);
  } else if (role === 'tester') {
    // каска, защитные очки, две косы
    const shell = lacquer(COLORS.vermilion, { clearcoat: 1, roughness: 0.25 });
    add(face, new THREE.SphereGeometry(1.08, 48, 24, 0, Math.PI * 2, 0, Math.PI * 0.42), shell, [0, 0.3, -0.05]);
    add(face, new THREE.TorusGeometry(1.05, 0.06, 12, 64), shell, [0, 0.57, -0.02], [1, 1.12, 1]).rotation.x = Math.PI / 2;
    for (const x of [-0.24, 0, 0.24]) add(face, new THREE.TorusGeometry(1.07, 0.05, 12, 40, Math.PI * 0.72), shell, [x, 0.33, -0.05]).rotation.set(0, Math.PI / 2, 0.44);
    for (const s of [-1, 1]) {
      add(face, new THREE.TorusGeometry(0.21, 0.055, 14, 36), brass, [s * 0.27, 0.72, 0.99]).rotation.x = -0.3;
      add(face, new THREE.SphereGeometry(0.2, 24, 12), new THREE.MeshPhysicalMaterial({ color: '#4be3ff', roughness: 0.05, clearcoat: 1, emissive: '#0a6d9a', emissiveIntensity: 0.5 }), [s * 0.27, 0.72, 0.97], [1, 1, 0.35]);
      for (let i = 0; i < 6; i++) tuft(s * (0.98 + i * 0.05), 0.05 - i * 0.24, -0.15 + Math.sin(i) * 0.04, 0.2 - i * 0.016, 0.95);
      add(face, new THREE.TorusGeometry(0.11, 0.05, 10, 24), shell, [s * 1.24, -1.32, -0.18]).rotation.x = Math.PI / 2;
    }
  } else if (role === 'juggler') {
    // шутовской колпак с бубенцами
    const horn = (dir: number, color: string) => {
      const curve = new THREE.CatmullRomCurve3([[0, 0.5, 0], [dir * 0.45, 1.2, 0], [dir * 1.15, 1.5, 0.05], [dir * 1.62, 0.98, 0.12]].map(([x, y, z]) => new THREE.Vector3(x, y, z)));
      const tube = new THREE.TubeGeometry(curve, 40, 0.62, 28);
      const p = tube.attributes.position;
      for (let i = 0; i <= 40; i++) {
        const c = curve.getPointAt(i / 40), k = 1 - 0.9 * (i / 40) ** 0.8;
        for (let j = 0; j <= 28; j++) {
          const n = i * 29 + j;
          p.setXYZ(n, c.x + (p.getX(n) - c.x) * k, c.y + (p.getY(n) - c.y) * k, c.z + (p.getZ(n) - c.z) * k);
        }
      }
      tube.computeVertexNormals();
      add(face, tube, cloth(color));
      add(face, new THREE.SphereGeometry(0.16, 24, 16), brass, [dir * 1.64, 0.86, 0.12]);
    };
    add(face, lathe([[0.99, 0.42], [1.0, 0.62], [0.8, 0.98], [0.02, 1.2]]), cloth(COLORS.cobalt));
    horn(-1, '#ff2e63');
    horn(1, COLORS.saffron);
    add(face, new THREE.TorusGeometry(0.98, 0.1, 14, 64), cloth(COLORS.cream), [0, 0.47, -0.03]).rotation.x = Math.PI / 2;
  } else {
    // цилиндр, монокль и закрученные усы
    const silk = lacquer('#1a1330', { clearcoat: 1, roughness: 0.28 });
    add(face, lathe([[1.42, 0.68], [1.46, 0.6], [1.0, 0.52], [0.86, 0.62], [0.8, 1.2], [0.94, 1.95], [0.9, 2.0], [0.02, 2.0]], 64), silk);
    add(face, new THREE.CylinderGeometry(0.85, 0.88, 0.26, 48), cloth('#ff3b3b'), [0, 0.8, 0]);
    add(face, new THREE.TorusGeometry(0.28, 0.035, 14, 40), brass, [0.33, 0.14, 0.97]);
    for (const s of [-1, 1]) {
      const curl = new THREE.CatmullRomCurve3([[0.04, -0.28, 1.06], [0.32, -0.36, 0.98], [0.62, -0.24, 0.8], [0.72, -0.05, 0.76], [0.6, 0.0, 0.8]].map(([x, y, z]) => new THREE.Vector3(x * s, y, z)));
      add(face, new THREE.TubeGeometry(curl, 32, 0.055, 12), hair);
      tuft(s * 0.88, 0.25, -0.1, 0.22, 1.5);
    }
  }

  // --- реквизит ---
  const props = new THREE.Group();
  root.add(props);
  const cubes: THREE.Mesh[] = [];
  let bug: THREE.Group | null = null;
  let page: THREE.Mesh | null = null;
  let mark: THREE.MeshBasicMaterial | null = null;
  const alone: THREE.Object3D[] = [];
  let screen: THREE.MeshBasicMaterial | null = null;
  const table = (color: string) => {
    add(props, new THREE.BoxGeometry(0.98, 0.06, 0.5), wood, [0, 0.86, 0.5]);
    add(props, new THREE.BoxGeometry(0.9, 0.12, 0.42), lacquer(color), [0, 0.78, 0.5]);
    for (const x of [-0.4, 0.4]) for (const z of [0.33, 0.67])
      add(props, lathe([[0.02, 0.74], [0.045, 0.7], [0.026, 0.5], [0.05, 0.36], [0.024, 0.12], [0.04, 0.02], [0.02, 0]], 20), wood, [x, 0, z]);
  };
  if (role === 'coder') {
    table('#1c2f9e');
    const shell = new THREE.MeshStandardMaterial({ color: '#d5d8e6', metalness: 0.8, roughness: 0.3 });
    add(props, new THREE.BoxGeometry(0.52, 0.025, 0.32), shell, [0, 0.905, 0.5]);
    const lid = new THREE.Group();
    lid.position.set(0, 0.915, 0.665);
    lid.rotation.x = 0.3;
    props.add(lid);
    add(lid, new THREE.BoxGeometry(0.52, 0.34, 0.018), shell, [0, 0.17, 0]);
    // наклейка на крышке смотрит в зал: зритель видит, что кукла пишет код
    const map = paint(512, 320, (ctx, w, h) => {
      ctx.fillStyle = '#071236'; ctx.fillRect(0, 0, w, h);
      const tones = ['#39f0ff', '#ffbf1f', '#ff5a7a', '#fff0d2', '#4dffa6'];
      for (let r = 0; r < 9; r++) {
        let x = 28 + [0, 1, 2, 2, 1, 2, 3, 1, 0][r] * 30;
        for (let k = 0; k < 2 + (r % 3); k++) { const l = 44 + ((r * 37 + k * 53) % 90); ctx.fillStyle = tones[(r * 2 + k) % 5]; ctx.fillRect(x, 26 + r * 31, l, 13); x += l + 14; }
      }
    });
    screen = new THREE.MeshBasicMaterial({ map, toneMapped: false });
    add(lid, new THREE.PlaneGeometry(0.47, 0.29), screen, [0, 0.17, 0.0105]).castShadow = false;
  } else if (role === 'reviewer') {
    table('#4417b8');
    const sheet = new THREE.BoxGeometry(0.26, 0.012, 0.2);
    const paper = new THREE.MeshStandardMaterial({ color: '#fff8e8', roughness: 0.9 }), shade = new THREE.MeshStandardMaterial({ color: '#ffe3b0', roughness: 0.9 });
    for (const [side, count] of [[-1, 7], [1, 5]] as const) for (let i = 0; i < count; i++)
      add(props, new THREE.BoxGeometry(0.26, 0.014, 0.2), (count - i) % 2 ? paper : shade, [side * SHEET.x, 0.897 + i * 0.015, SHEET.z]).rotation.y = i === count - 1 ? 0 : Math.sin(i * 5) * 0.05;
    page = add(props, sheet, paper, [-SHEET.x, SHEET.left, SHEET.z]);
    alone.push(page);
    mark = new THREE.MeshBasicMaterial({
      transparent: true, depthWrite: false,
      map: paint(256, 256, (ctx) => {
        ctx.strokeStyle = '#0c9c68'; ctx.lineWidth = 20;
        ctx.beginPath(); ctx.arc(128, 128, 100, 0, 7); ctx.stroke();
        ctx.lineWidth = 30; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(80, 130); ctx.lineTo(116, 168); ctx.lineTo(180, 92); ctx.stroke();
      }),
    });
    add(page, new THREE.PlaneGeometry(0.15, 0.15), mark, [0, 0.008, 0]).rotation.x = -Math.PI / 2;
    // на правой стопке уже лежит одобренный лист: новый ложится ровно на него
    const approved = add(props, new THREE.PlaneGeometry(0.15, 0.15), mark.clone(), [SHEET.x, SHEET.right - 0.004, SHEET.z]);
    approved.rotation.x = -Math.PI / 2;
    approved.castShadow = false;
    alone.push(approved);
    const stamp = new THREE.Group();
    add(stamp, lathe([[0.02, 0.1], [0.055, 0.06], [0.03, 0], [0.034, -0.05], [0.1, -0.09], [0.1, -0.15], [0.02, -0.15]]), lacquer('#ff3b3b'));
    // рукоять в ладони, подошва смотрит туда же, куда ладонь
    stamp.position.set(-0.09, -0.1, 0);
    stamp.rotation.z = -Math.PI / 2;
    handR.add(stamp);
  } else if (role === 'tester') {
    const mallet = new THREE.Group();
    add(mallet, new THREE.CylinderGeometry(0.022, 0.028, 0.72, 16), wood, [0, 0, 0.26]).rotation.x = Math.PI / 2;
    add(mallet, lathe([[0.02, -0.2], [0.13, -0.19], [0.14, -0.13], [0.115, -0.08], [0.115, 0.08], [0.14, 0.13], [0.13, 0.19], [0.02, 0.2]]), lacquer(COLORS.vermilion), [0, 0, 0.62]);
    for (const y of [-0.1, 0.1]) add(mallet, new THREE.TorusGeometry(0.122, 0.014, 10, 32), brass, [0, y, 0.62]).rotation.x = Math.PI / 2;
    mallet.position.set(-0.05, -0.1, 0);
    handR.add(mallet);
    bug = new THREE.Group();
    const shell = lacquer('#19e08a', { clearcoat: 1, roughness: 0.2, metalness: 0.4 });
    add(bug, new THREE.SphereGeometry(0.13, 28, 18), shell, [0, 0.09, 0], [0.85, 0.65, 1.15]);
    add(bug, new THREE.SphereGeometry(0.07, 20, 14), lacquer(COLORS.ink), [0, 0.09, 0.14]);
    for (const s of [-1, 1]) {
      add(bug, new THREE.SphereGeometry(0.022, 12, 10), new THREE.MeshStandardMaterial({ color: '#fff', emissive: '#ff4040', emissiveIntensity: 1.4 }), [s * 0.035, 0.115, 0.195]);
      for (let i = 0; i < 3; i++) add(bug, new THREE.CapsuleGeometry(0.011, 0.13, 4, 8), lacquer(COLORS.ink), [s * 0.14, 0.05, -0.08 + i * 0.08]).rotation.z = s * 1.0;
    }
    props.add(bug);
    const barrel = new THREE.Group();
    const c = Math.cos(TURN), n = Math.sin(TURN), h = BARREL.top;
    barrel.position.set((BARREL.x - 0.05) * c + BARREL.z * n, 0, -(BARREL.x - 0.05) * n + BARREL.z * c);
    add(barrel, lathe([[0.02, 0], [0.2, 0], [0.215, 0.03], [0.25, h * 0.5], [0.215, h - 0.03], [0.2, h]], 48), wood);
    add(barrel, new THREE.CylinderGeometry(0.205, 0.205, 0.012, 48), wood, [0, h - 0.006, 0]);
    add(barrel, new THREE.CylinderGeometry(0.17, 0.17, 0.004, 48), new THREE.MeshBasicMaterial({ color: '#0b0614' }), [0, h + 0.001, 0]).castShadow = false;
    for (const [y, radius] of [[0.09, 0.231], [h - 0.09, 0.231], [h, 0.2]] as const) add(barrel, new THREE.TorusGeometry(radius, 0.014, 10, 56), brass, [0, y, 0]).rotation.x = Math.PI / 2;
    props.add(barrel);
  } else if (role === 'prompter') {
    const book = new THREE.Group();
    const cover = cloth('#b3122f');
    for (const s of [-1, 1]) {
      const half = new THREE.Group();
      half.rotation.y = s * 0.32;
      add(half, new THREE.BoxGeometry(0.27, 0.38, 0.022), cover, [s * 0.135, 0, 0]);
      add(half, new THREE.BoxGeometry(0.25, 0.35, 0.04), new THREE.MeshStandardMaterial({ color: '#fff3da' }), [s * 0.125, 0, -0.03]);
      const title = paint(256, 360, (ctx) => {
        ctx.fillStyle = '#b3122f'; ctx.fillRect(0, 0, 256, 360);
        ctx.strokeStyle = '#ffbf4a'; ctx.lineWidth = 7; ctx.strokeRect(18, 18, 220, 324);
        ctx.fillStyle = '#ffcf6b'; ctx.textAlign = 'center'; ctx.font = '800 45px monospace';
        ctx.fillText(s < 0 ? 'CLAUDE' : 'rules', 128, 165); ctx.fillText(s < 0 ? '.md' : '+ память', 128, 220, 200);
      });
      add(half, new THREE.PlaneGeometry(0.265, 0.375), cloth('#ffffff', { map: title }), [s * 0.135, 0, 0.0125]);
      book.add(half);
    }
    book.name = 'book';
    root.add(book);
  } else {
    const tones = ['#ff2e63', COLORS.saffron, '#19e08a', '#ffffff'];
    const labels = ['/test', '/fix', 'hook', 'skill'];
    labels.forEach((label, i) => {
      const map = paint(128, 128, (ctx) => {
        ctx.fillStyle = tones[i]; ctx.fillRect(0, 0, 128, 128);
        ctx.strokeStyle = 'rgba(10,8,40,.85)'; ctx.lineWidth = 6; ctx.strokeRect(9, 9, 110, 110);
        ctx.fillStyle = '#0c0a2a'; ctx.font = '800 34px monospace'; ctx.textAlign = 'center'; ctx.fillText(label, 64, 75);
      });
      cubes.push(add(props, new THREE.BoxGeometry(0.2, 0.2, 0.2), lacquer('#ffffff', { map }), [i * 0.3 - 0.45, 0.1, 0.45]));
    });
  }
  const book = root.getObjectByName('book') ?? null;

  // подвижные узлы становятся костями, всё остальное сливается в сетку на материал
  const moving: THREE.Object3D[] = [torso, upperL, upperR, foreL, foreR, thighL, thighR, shinL, shinR, handL, handR, footL, footR, head, props, ...eyes, ...lids, ...cubes];
  if (bug) moving.push(bug);
  if (book) moving.push(book);
  const body = fuse(moving, alone);

  // --- физика ---
  const now = Array.from({ length: COUNT }, () => new THREE.Vector3());
  const old = Array.from({ length: COUNT }, () => new THREE.Vector3());
  const goal = Array.from({ length: COUNT }, () => new THREE.Vector3());
  const pose: Pose = {
    x: 0, bob: 0, lean: 0, turn: 0, nod: 0, look: 0,
    handL: new THREE.Vector3(), handR: new THREE.Vector3(), footL: new THREE.Vector3(), footR: new THREE.Vector3(),
    gripL: new THREE.Quaternion(), gripR: new THREE.Quaternion(), holdL: 0, holdR: 0,
  };
  const shown = Array.from({ length: COUNT }, () => new THREE.Vector3());
  const facing = new THREE.Vector3(0, 0, 1);
  const headTurn = new THREE.Quaternion(), spin = new THREE.Quaternion();
  const cubeK = cubes.map(() => 1);
  const bookSpin = new THREE.Vector3(0, 1.1, 0.4), wristL = new THREE.Vector3();
  const gx = new THREE.Vector3(), gy = new THREE.Vector3(), gz = new THREE.Vector3(), gm = new THREE.Matrix4();
  // кисть по двум направлениям: куда смотрят пальцы и куда ладонь
  const grasp = (out: THREE.Quaternion, side: number, fingers: THREE.Vector3, palmTo: THREE.Vector3) => {
    gy.copy(fingers).negate().normalize();
    gx.copy(palmTo).multiplyScalar(-side).addScaledVector(gy, side * palmTo.dot(gy)).normalize();
    out.setFromRotationMatrix(gm.makeBasis(gx, gy, gz.crossVectors(gx, gy)));
  };
  const local = (out: THREE.Vector3, x: number, y: number, z: number) => {
    const c = Math.cos(pose.turn), n = Math.sin(pose.turn);
    return out.set(x * c + z * n, y, -x * n + z * c);
  };
  // кисть жонглёра: половину такта несёт кубик, половину возвращается за следующим
  const juggle = (out: THREE.Vector3, side: number, beat: number) => {
    const u = ((beat % 1) + 1) % 1, carry = u < THROW.dwell;
    const q = carry ? u / THROW.dwell : (u - THROW.dwell) / (1 - THROW.dwell);
    const T = THROW.period * (carry ? THROW.dwell : 1 - THROW.dwell), k = q * q * (3 - 2 * q);
    const x = (carry ? THROW.outer + (THROW.inner - THROW.outer) * k : THROW.inner + (THROW.outer - THROW.inner) * k) + T * DRIFT * (2 * q ** 3 - 3 * q * q + q);
    return out.set(side * x, THROW.y + (carry ? 1 : -1) * T * LAUNCH * (q * q - q), 0.34);
  };
  let kick = 0, ready = false, phase = 0, slack = 0, settled = 0, bugBase = 0;

  // t — время роли, оно замирает на поклоне; breath идёт всегда. Все периоды кратны одному такту
  const act = (t: number, breath: number) => {
    pose.x = wave(breath, 4.8) * 0.018; pose.turn = 0; pose.lean = 0.03; pose.nod = 0.05; pose.look = 0;
    pose.bob = wave(breath, 2.4) * 0.006 - 0.006;
    pose.holdL = pose.holdR = 1;
    if (role === 'coder') {
      // печатает фразами, потом поднимает руку: готово
      const u = (t % 9.6) / 9.6, hi = ease(0.6, 0.7, u) - ease(0.86, 0.96, u);
      const typing = (1 - ease(0.52, 0.6, u) + ease(0.96, 1, u)) * (0.55 + 0.45 * wave(t, 2.4));
      const tapL = 0.5 - 0.5 * Math.cos(t * Math.PI * 2 / 0.4), tapR = 0.5 + 0.5 * Math.cos(t * Math.PI * 2 / 0.4);
      pose.handL.set(-0.12 + wave(t, 1.6) * 0.025, 0.972 + tapL * 0.028 * typing, 0.3);
      pose.handR.set(0.12 + wave(t, 2.4) * 0.025, 0.972 + tapR * 0.028 * typing, 0.3);
      grasp(pose.gripL, -1, FRONT, DOWN); grasp(pose.gripR, 1, FRONT, DOWN);
      pose.handR.lerp(tmpA.set(0.52 + wave(t, 1.2) * 0.05 * hi, 1.88, 0.2), hi);
      grasp(spin, 1, tmpA.set(wave(t, 1.2) * 0.28, 1, 0), FRONT);
      pose.gripR.slerp(spin, hi);
      pose.nod = 0.26 - hi * 0.3; pose.look = wave(t, 4.8) * 0.1 * (1 - hi) + hi * 0.12; pose.lean = 0.1 - hi * 0.07;
      api.pull = 0.35 + hi * 0.5 + tapL * 0.1 * typing;
    } else if (role === 'prompter') {
      // читает строку за строкой, находит правило и поднимает палец
      const u = (t % 9.6) / 9.6, hi = ease(0.58, 0.7, u) - ease(0.84, 0.96, u);
      const row = wave(t, 2.4);
      const hold = (out: THREE.Vector3, side: number) => out.set(side * 0.2, -0.265, 0).applyAxisAngle(gx.set(1, 0, 0), BOOK_TILT).add(BOOK);
      hold(pose.handL, -1); hold(pose.handR, 1);
      pose.handL.y += pose.bob; pose.handR.y += pose.bob;
      tmpA.set(0, Math.cos(BOOK_TILT), Math.sin(BOOK_TILT)); tmpB.set(0, Math.sin(BOOK_TILT), -Math.cos(BOOK_TILT));
      grasp(pose.gripL, -1, tmpA, tmpB); grasp(pose.gripR, 1, tmpA, tmpB);
      pose.handR.x += Math.sin(hi * Math.PI) * 0.12;
      pose.handR.lerp(tmpA.set(0.47, 1.9, 0.2), hi);
      grasp(spin, 1, UP, FRONT);
      pose.gripR.slerp(spin, hi);
      pose.nod = 0.3 - hi * 0.32; pose.look = row * 0.12 * (1 - hi);
      api.pull = 0.4 + hi * 0.45;
    } else if (role === 'tester') {
      // баг высовывается из бочки, молоток опускается ровно на него и вдавливает обратно
      const u = (t % 4.8) / 4.8;
      const raise = ease(0.12, 0.44, u) - ease(0.56, 0.64, u);
      const a = raise * 1.45;
      pose.turn = TURN;
      const reach = Math.cos(a) * HEAD_REACH + Math.sin(a) * HEAD_DROP;
      const face = Math.sin(a) * HEAD_REACH - Math.cos(a) * HEAD_DROP;
      local(pose.handR, BARREL.x + raise * 0.38, BARREL.top + HEAD_DROP + 0.004 + raise * 0.5, BARREL.z - HEAD_REACH + raise * 0.06);
      pose.gripR.setFromEuler(new THREE.Euler(-a, TURN, 0, 'YXZ'));
      local(pose.handL, -0.4, 1.12 + raise * 0.16, 0.16 + raise * 0.06);
      pose.holdL = 0;
      // пока боёк над бочкой, баг не выше бойка
      const hammer = pose.handR.y + face;
      const wish = BARREL.top - 0.2 + 0.2 * (ease(0.2, 0.42, u) - ease(0.6, 0.66, u));
      bugBase = reach < HEAD_REACH + 0.16 && raise < 0.5 ? Math.min(wish, hammer - BUG) : wish;
      pose.lean = 0.12 - raise * 0.12; pose.nod = 0.34 - raise * 0.08; pose.look = 0.05;
      api.pull = 0.25 + raise * 0.7;
    } else if (role === 'juggler') {
      const beat = t / THROW.period;
      juggle(pose.handL, -1, beat); juggle(pose.handR, 1, beat + 0.5);
      grasp(pose.gripL, -1, FRONT, UP); grasp(pose.gripR, 1, FRONT, UP);
      pose.nod = -0.16; pose.look = wave(t, 4) * 0.08; pose.lean = 0;
      api.pull = 0.5 + wave(t, 2) * 0.25;
    } else if (page) {
      // левая рука подаёт лист, правая ставит печать, ведёт лист в стопку и отпускает
      const u = (t % 7.2) / 7.2;
      const give = ease(0.02, 0.22, u), back = ease(0.28, 0.48, u);
      const press = ease(0.3, 0.42, u), drag = ease(0.5, 0.68, u), lift = ease(0.74, 0.9, u);
      page.position.set(-SHEET.x * (1 - give) + SHEET.x * drag, 0, SHEET.z);
      page.position.y = SHEET.left + (SHEET.middle - SHEET.left) * give + (SHEET.right - SHEET.middle) * drag + Math.sin(give * Math.PI) ** 2 * 0.08 + Math.sin(drag * Math.PI) ** 2 * 0.09;
      const handAt = -SHEET.x * (1 - give + back);
      pose.handL.set(handAt - 0.07, (back > 0 ? SHEET.middle + (SHEET.left - SHEET.middle) * back + Math.sin(back * Math.PI) ** 2 * 0.16 : page.position.y) + 0.047, SHEET.z - 0.11);
      const above = 0.3 * (1 - press) + 0.3 * lift;
      const over = u < 0.5 ? SHEET.x * (1 - ease(0.12, 0.34, u)) : page.position.x;
      const under = u < 0.5 ? SHEET.right + (SHEET.middle - SHEET.right) * ease(0.12, 0.34, u) : page.position.y;
      pose.handR.set(over, under + STAMP + above, SHEET.z - 0.1);
      grasp(pose.gripL, -1, FRONT, DOWN); grasp(pose.gripR, 1, FRONT, DOWN);
      if (mark) mark.opacity = u > 0.42 ? 1 : 0;
      pose.look = (u < 0.5 ? -0.28 * (1 - give) : 0.28 * drag * (1 - ease(0.9, 1, u)) - 0.28 * ease(0.9, 1, u));
      pose.nod = 0.3 - lift * 0.1 + ease(0.9, 1, u) * 0.1; pose.lean = 0.1;
      api.pull = 0.3 + above * 1.8;
    }
    const step = pose.turn;
    pose.footL.set(-0.14 * Math.cos(step), 0.09, 0.14 * Math.sin(step)); pose.footR.set(0.14 * Math.cos(step), 0.09, -0.14 * Math.sin(step));
    if (kick > 0) {
      const j = Math.sin(Math.min(1, kick) * Math.PI) ** 2;
      pose.holdL *= 1 - j * 0.6; pose.holdR *= 1 - j * 0.6;
      pose.bob += j * 0.55;
      pose.footL.y += j * 0.75; pose.footR.y += j * 0.55;
      pose.footL.x -= j * 0.22; pose.footR.x += j * 0.22;
      pose.handL.lerp(tmpA.set(-0.68, 1.9, 0.15), j); pose.handR.lerp(tmpB.set(0.68, 1.9, 0.15), j);
      pose.nod -= j * 0.35;
      api.pull = Math.max(api.pull, j);
    }
  };

  const middle = (from: THREE.Vector3, to: THREE.Vector3, a: number, b: number, hint: THREE.Vector3, out: THREE.Vector3) => {
    tmpC.subVectors(to, from);
    const d = Math.min(tmpC.length(), (a + b) * 0.995);
    tmpC.normalize();
    to.copy(from).addScaledVector(tmpC, d);
    const along = (a * a - b * b + d * d) / (2 * d);
    const side = tmpA.copy(hint).addScaledVector(tmpC, -hint.dot(tmpC)).normalize();
    out.copy(from).addScaledVector(tmpC, along).addScaledVector(side, Math.sqrt(Math.max(0, a * a - along * along)));
  };

  const setGoals = (bow: number, sway: number) => {
    const fx = Math.sin(pose.turn), fz = Math.cos(pose.turn);
    const lean = pose.lean + bow * 1.05;
    goal[PELVIS].set(pose.x, 0.93 + pose.bob, -bow * 0.14);
    const up = Math.cos(lean) * 0.6, out = Math.sin(lean) * 0.6;
    goal[NECK].set(pose.x * 1.6 + fx * out + sway * 0.1, goal[PELVIS].y + up, goal[PELVIS].z + fz * out);
    goal[HEAD].set(goal[NECK].x + fx * (0.06 + bow * 0.26) + sway * 0.03, goal[NECK].y + 0.29 - bow * 0.16, goal[NECK].z + fz * (0.06 + bow * 0.26));
    for (const [side, sh, el, ha, hip, kn, ft, hand, foot] of [
      [-1, SH_L, EL_L, HA_L, HIP_L, KN_L, FT_L, pose.handL, pose.footL],
      [1, SH_R, EL_R, HA_R, HIP_R, KN_R, FT_R, pose.handR, pose.footR],
    ] as const) {
      goal[sh].set(goal[NECK].x + side * 0.25 * fz, goal[NECK].y - 0.09, goal[NECK].z - side * 0.25 * fx);
      goal[hip].set(pose.x + side * 0.13 * fz, goal[PELVIS].y - 0.05, goal[PELVIS].z - side * 0.13 * fx);
      goal[ha].copy(hand);
      if (bow > 0) goal[ha].lerp(tmpB.set(side < 0 ? -0.72 : 0.1, side < 0 ? 1.12 : 0.92, side < 0 ? 0.12 : 0.42), bow);
      goal[ft].copy(foot);
      middle(goal[sh], goal[ha], UPPER, FORE, tmpB.set(side * 0.8 * fz - fx * 0.5, -0.7, -side * 0.8 * fx - fz * 0.5), goal[el]);
      middle(goal[hip], goal[ft], THIGH, SHIN, tmpB.set(fx + side * 0.12, 0.05, fz), goal[kn]);
    }
  };

  const place = (object: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, forward: THREE.Vector3) => {
    object.position.copy(a);
    const y = tmpA.subVectors(a, b).normalize();
    const x = tmpB.crossVectors(y, forward);
    if (x.lengthSq() < 1e-4) x.set(1, 0, 0);
    x.normalize();
    object.quaternion.setFromRotationMatrix(tmpM.makeBasis(x, y, tmpC.crossVectors(x, y)));
  };

  const anchors = ANCHORS.map(() => new THREE.Vector3());
  const api: Puppet = {
    role, root, body, anchors, pull: 0, life: 1,
    poke: () => { if (kick <= 0) kick = 1; },
    update: ({ time, dt, attached, bow, sway }) => {
      // роль играет с начала, когда куклу подняли, и замирает на поклоне
      phase = api.life === 0 ? 0 : phase + dt * (1 - bow);
      api.life = Math.min(1, Math.max(0, api.life + (attached ? dt * 0.75 : -dt * 7)));
      kick = Math.max(0, kick - dt * 1.25);
      act(phase, time);
      // на поклон все выходят на свои места лицом в зал
      pose.x *= 1 - bow; pose.turn *= 1 - bow;
      pose.footL.lerp(tmpA.set(-0.14, 0.09, 0), bow); pose.footR.lerp(tmpB.set(0.14, 0.09, 0), bow);
      setGoals(bow, sway);
      if (!ready) { goal.forEach((g, i) => { now[i].copy(g); old[i].copy(g); }); ready = true; }

      const muscle = api.life * api.life;
      slack += (muscle - slack) * Math.min(1, dt * 10);
      const steps = 2, h = dt / steps;
      for (let s = 0; s < steps; s++) {
        const pullK = 1 - Math.exp(-h * 34 * muscle);
        for (let i = 0; i < COUNT; i++) {
          const p = now[i], o = old[i];
          const damp = Math.exp(-h * (attached ? 6 : 1.4));
          const vx = (p.x - o.x) * damp, vy = (p.y - o.y) * damp, vz = (p.z - o.z) * damp;
          o.copy(p);
          p.x += vx; p.y += vy - 9.8 * h * h * (1 - muscle); p.z += vz;
          p.lerp(goal[i], pullK);
        }
        for (let n = 0; n < 7; n++) {
          for (const [a, b, l] of BONES) {
            const d = tmpA.subVectors(now[b], now[a]);
            const size = d.length() || 1e-4;
            const f = ((size - l) / size) * 0.5;
            now[a].addScaledVector(d, f); now[b].addScaledVector(d, -f);
          }
          if (muscle < 0.9) for (let i = 0; i < COUNT; i++) if (now[i].y < RADIUS[i]) {
            now[i].y = RADIUS[i];
            // трение о доски
            old[i].x += (now[i].x - old[i].x) * 0.35; old[i].z += (now[i].z - old[i].z) * 0.35;
          }
        }
      }

      // ожившая кукла точно стоит в позе, физика остаётся падению и подъёму
      settled = ease(0.5, 1, api.life);
      for (let i = 0; i < COUNT; i++) {
        if (settled === 1) { now[i].copy(goal[i]); old[i].copy(goal[i]); }
        shown[i].lerpVectors(now[i], goal[i], settled);
      }

      // --- кости по точкам ---
      const right = new THREE.Vector3().subVectors(shown[SH_R], shown[SH_L]).normalize();
      const spine = new THREE.Vector3().subVectors(shown[NECK], shown[PELVIS]).normalize();
      facing.crossVectors(right, spine).normalize();
      place(torso, shown[NECK], shown[PELVIS], facing);
      place(upperL, shown[SH_L], shown[EL_L], facing); place(upperR, shown[SH_R], shown[EL_R], facing);
      place(foreL, shown[EL_L], shown[HA_L], facing); place(foreR, shown[EL_R], shown[HA_R], facing);
      place(thighL, shown[HIP_L], shown[KN_L], facing); place(thighR, shown[HIP_R], shown[KN_R], facing);
      place(shinL, shown[KN_L], shown[FT_L], facing); place(shinR, shown[KN_R], shown[FT_R], facing);
      handL.position.copy(shown[HA_L]); handL.quaternion.copy(foreL.quaternion).slerp(pose.gripL, pose.holdL * settled * (1 - bow * 0.6));
      handR.position.copy(shown[HA_R]); handR.quaternion.copy(foreR.quaternion).slerp(pose.gripR, pose.holdR * settled * (1 - bow * 0.6));
      // стопа держится ровно, пока кукла на ногах, и повисает в воздухе
      for (const [foot, id, shin] of [[footL, FT_L, shinL], [footR, FT_R, shinR]] as const) {
        foot.position.copy(shown[id]);
        const flat = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.min(0.7, Math.max(0, shown[id].y - 0.1) * 1.6), pose.turn, 0, 'YXZ'));
        foot.quaternion.copy(shin.quaternion).slerp(flat, 0.35 + slack * 0.65);
      }
      const upright = new THREE.Quaternion().setFromEuler(new THREE.Euler(pose.nod + bow * 0.85, pose.turn * 0.85 + pose.look, sway * -0.06 + wave(time, 4.8) * 0.02, 'YXZ'));
      const limp = torso.quaternion.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.55, 0.2, 0.3)));
      headTurn.slerp(limp.slerp(upright, slack), Math.min(1, dt * 12));
      head.position.copy(shown[HEAD]); head.quaternion.copy(headTurn);

      // --- лицо: без нитей глаза закрываются ---
      const wink = (time + role.length * 0.9) % 4.3;
      const blink = wink < 0.24 ? Math.sin((wink / 0.24) * Math.PI) ** 2 : 0;
      const shut = Math.max(blink, 1 - slack);
      lids.forEach((lid) => { lid.rotation.x = -0.75 + shut * 1.55; });
      eyes.forEach((eye) => { eye.rotation.set(-pose.nod * 0.5, pose.look * 0.6, 0); });

      if (screen) { screen.map?.offset.set(0, 0); screen.color.setScalar(0.25 + slack * (0.95 + wave(phase, 1.2) * 0.05)); }
      if (bug) {
        // без кукловода баг спокойно разгуливает по сцене
        const c = Math.cos(TURN), n = Math.sin(TURN), x = BARREL.x - 0.05;
        tmpA.set(x * c + BARREL.z * n, bugBase, -x * n + BARREL.z * c);
        tmpB.set(wave(time, 7.2) * 0.9, 0, 1.15);
        bug.position.lerpVectors(tmpB, tmpA, settled);
        bug.rotation.y = wave(time + 1.8, 7.2) * 1.2 * (1 - settled);
      }
      cubes.forEach((cube, i) => {
        const side = i % 2 ? 1 : -1, beat = phase / THROW.period + (side > 0 ? 0.5 : 0) + (i > 1 ? 1 : 0);
        const u = beat % 2, k = ease(0, 1, settled) * (1 - bow);
        let roll = 0;
        if (u < THROW.dwell) juggle(tmpA, side, u);
        else {
          const f = (u - THROW.dwell) * THROW.period;
          tmpA.set(side * (THROW.inner + DRIFT * f), THROW.y + LAUNCH * f - (GRAVITY * f * f) / 2, 0.34);
          roll = ease(0, 1, f / FLIGHT) * Math.PI * 2;
        }
        // кубик лежит на ладони
        tmpA.y += 0.135; tmpA.z += 0.1;
        tmpB.set((i - 1.5) * 0.34, 0.1, 0.5 + (i % 2) * 0.16);
        cubeK[i] += (k - cubeK[i]) * (k > cubeK[i] ? 1 : Math.min(1, dt * 5));
        cube.position.lerpVectors(tmpB, tmpA, cubeK[i]);
        cube.rotation.set(-roll * cubeK[i], (i * 0.7 - 1) * (1 - cubeK[i]), 0);
      });
      if (book) {
        // книга держится за левую кисть, правая может отпустить
        wristL.set(-0.2, -0.265, 0).applyAxisAngle(gx.set(1, 0, 0), BOOK_TILT);
        tmpA.copy(shown[HA_L]).sub(wristL);
        tmpB.set(0.55, 0.05, 0.62);
        bookSpin.lerp(tmpB.lerp(tmpA, settled), settled === 1 ? 1 : Math.min(1, dt * 14));
        book.position.copy(bookSpin);
        book.rotation.set(BOOK_TILT * settled - (1 - settled) * 1.45, 0, 0, 'YXZ');
      }
      ANCHORS.forEach((id, i) => {
        anchors[i].copy(shown[id]);
        if (id === HEAD) anchors[i].add(tmpA.set(0, 0.26, 0).applyQuaternion(headTurn));
        root.localToWorld(anchors[i]);
      });
    },
  };
  return api;
}
