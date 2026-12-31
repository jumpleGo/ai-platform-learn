// Лепка моделей для /kuklovod: перчатка кукловода, пять резных голов, ладонь и ботинок.
//   node scripts/marionette-meshes.mjs   → public/marionette/meshes.bin и meshes-lite.bin
// Форма задана полем расстояний, сетка снимается методом surface nets.
import { mkdirSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const step = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const smax = (a, b, k) => -smin(-a, -b, k);
const len = Math.hypot;

function segment(p, a, b) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const q = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
  const t = clamp((q[0] * d[0] + q[1] * d[1] + q[2] * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2));
  return [len(q[0] - d[0] * t, q[1] - d[1] * t, q[2] - d[2] * t), t];
}
const cone = (p, a, b, ra, rb) => { const [d, t] = segment(p, a, b); return d - mix(ra, rb, t); };
const ball = (p, c, r) => len(p[0] - c[0], p[1] - c[1], p[2] - c[2]) - r;
function egg(p, c, r) {
  const x = p[0] - c[0], y = p[1] - c[1], z = p[2] - c[2];
  const k0 = len(x / r[0], y / r[1], z / r[2]);
  const k1 = len(x / r[0] ** 2, y / r[1] ** 2, z / r[2] ** 2);
  return k1 < 1e-6 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1;
}
function box(p, c, s, r) {
  const q = [0, 1, 2].map((i) => Math.abs(p[i] - c[i]) - s[i] + r);
  return len(...q.map((v) => Math.max(v, 0))) + Math.min(Math.max(...q), 0) - r;
}

function surfaceNets(sdf, min, max, cell) {
  const n = [0, 1, 2].map((i) => Math.ceil((max[i] - min[i]) / cell) + 1);
  const at = (x, y, z) => x + n[0] * (y + n[1] * z);
  const field = new Float32Array(n[0] * n[1] * n[2]);
  for (let z = 0; z < n[2]; z++) for (let y = 0; y < n[1]; y++) for (let x = 0; x < n[0]; x++)
    field[at(x, y, z)] = sdf([min[0] + x * cell, min[1] + y * cell, min[2] + z * cell]);
  const ids = new Int32Array(field.length).fill(-1);
  const verts = [];
  for (let z = 0; z < n[2] - 1; z++) for (let y = 0; y < n[1] - 1; y++) for (let x = 0; x < n[0] - 1; x++) {
    let count = 0; const sum = [0, 0, 0];
    const v = (i) => field[at(x + (i & 1), y + ((i >> 1) & 1), z + (i >> 2))];
    for (let i = 0; i < 8; i++) for (const bit of [1, 2, 4]) {
      if (i & bit) continue;
      const a = v(i), b = v(i | bit);
      if (a < 0 === b < 0) continue;
      const t = a / (a - b);
      sum[0] += (i & 1) + (bit === 1 ? t : 0);
      sum[1] += ((i >> 1) & 1) + (bit === 2 ? t : 0);
      sum[2] += (i >> 2) + (bit === 4 ? t : 0);
      count++;
    }
    if (!count) continue;
    ids[at(x, y, z)] = verts.length;
    verts.push([min[0] + (x + sum[0] / count) * cell, min[1] + (y + sum[1] / count) * cell, min[2] + (z + sum[2] / count) * cell]);
  }
  const index = [];
  const quad = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) index.push(a, c, b, a, d, c); else index.push(a, b, c, a, c, d);
  };
  for (let z = 1; z < n[2] - 1; z++) for (let y = 1; y < n[1] - 1; y++) for (let x = 1; x < n[0] - 1; x++) {
    const a = field[at(x, y, z)] < 0;
    if (a !== field[at(x + 1, y, z)] < 0) quad(ids[at(x, y - 1, z - 1)], ids[at(x, y, z - 1)], ids[at(x, y, z)], ids[at(x, y - 1, z)], !a);
    if (a !== field[at(x, y + 1, z)] < 0) quad(ids[at(x - 1, y, z - 1)], ids[at(x - 1, y, z)], ids[at(x, y, z)], ids[at(x, y, z - 1)], !a);
    if (a !== field[at(x, y, z + 1)] < 0) quad(ids[at(x - 1, y - 1, z)], ids[at(x, y - 1, z)], ids[at(x, y, z)], ids[at(x - 1, y, z)], !a);
  }
  const normals = verts.map((p) => {
    const e = cell * 0.5;
    const g = [0, 1, 2].map((i) => { const a = [...p], b = [...p]; a[i] += e; b[i] -= e; return sdf(a) - sdf(b); });
    const l = len(...g) || 1;
    return g.map((v) => v / l);
  });
  return { verts, normals, index };
}

// Затенение впадин: насколько поле рядом с точкой меньше, чем на открытом месте
function occlusion(sdf, p, n, size) {
  let lost = 0;
  for (const h of [0.25, 0.5, 1]) lost += Math.max(0, h * size - sdf(p.map((v, i) => v + n[i] * h * size))) / (h * size);
  return clamp(1 - lost / 3);
}

// --- Перчатка: пальцы вниз по −Y, тыльная сторона смотрит на +Z ---
const chain = (base, dir, lengths) => {
  const l = len(...dir); const pts = [base];
  for (const s of lengths) { const p = pts.at(-1); pts.push(p.map((v, i) => v + (dir[i] / l) * s)); }
  return pts;
};
const FINGERS = [
  { pts: chain([-0.27, -0.3, -0.04], [-0.72, -0.72, -0.1], [0.4, 0.33, 0.25]), r: [0.17, 0.125, 0.112, 0.092] },
  { pts: chain([-0.33, -0.98, 0], [-0.17, -1, 0], [0.5, 0.31, 0.23]), r: [0.122, 0.108, 0.098, 0.082] },
  { pts: chain([-0.105, -1.05, 0.015], [-0.03, -1, 0], [0.55, 0.35, 0.24]), r: [0.124, 0.11, 0.1, 0.084] },
  { pts: chain([0.12, -1.0, 0.005], [0.11, -1, 0], [0.51, 0.32, 0.23]), r: [0.12, 0.106, 0.097, 0.081] },
  { pts: chain([0.32, -0.88, -0.02], [0.27, -1, 0], [0.4, 0.25, 0.2]), r: [0.108, 0.094, 0.086, 0.073] },
];
function hand(p) {
  let d = smin(box(p, [0, -0.58, 0], [0.42, 0.47, 0.15], 0.15), box(p, [0, -0.1, 0], [0.29, 0.35, 0.17], 0.16), 0.3);
  d = smin(d, egg(p, [-0.24, -0.45, -0.09], [0.2, 0.32, 0.15]), 0.14);
  d = smin(d, egg(p, [0.27, -0.42, -0.08], [0.15, 0.36, 0.13]), 0.12);
  FINGERS.forEach((f, i) => {
    let g = 9;
    for (let b = 0; b < 3; b++) g = smin(g, cone(p, f.pts[b], f.pts[b + 1], f.r[b], f.r[b + 1]), 0.03);
    // костяшка и суставы чуть толще фаланг
    for (let b = i ? 0 : 1; b < 3; b++) g = smin(g, ball(p, [f.pts[b][0], f.pts[b][1], f.pts[b][2] + 0.022], f.r[b] * 0.98), 0.05);
    // складки ткани на сгибах
    for (let b = 1; b < 3; b++) {
      const near = Math.abs(p[1] - f.pts[b][1]);
      if (g < 0.05 && near < 0.1) g += 0.0055 * Math.sin((p[1] - f.pts[b][1]) * 150) * (1 - near / 0.1);
    }
    d = smin(d, g, i ? 0.075 : 0.16);
  });
  // три шва-стрелки на тыльной стороне
  for (const [x, x2] of [[-0.13, -0.2], [0.01, 0.01], [0.14, 0.2]]) d = smin(d, cone(p, [x, -0.42, 0.155], [x2, -0.86, 0.152], 0.012, 0.018), 0.03);
  d += 0.008 * Math.sin(p[1] * 62 + Math.sin(p[0] * 9) * 1.4) * step(-0.38, -0.05, p[1]);
  // манжета с валиком
  const ring = len(p[0] / 1.12, p[2] / 0.82);
  const cuff = smax(Math.abs(ring - mix(0.29, 0.41, step(0.1, 0.52, p[1]))) - 0.024, Math.abs(p[1] - 0.3) - 0.24, 0.03);
  d = smin(d, cuff, 0.05);
  return smin(d, len(ring - 0.41, p[1] - 0.53) - 0.043, 0.02);
}
function handSkin(p) {
  const bones = [[box(p, [0, -0.5, 0], [0.4, 0.5, 0.15], 0.1), 0]];
  FINGERS.forEach((f, i) => {
    for (let b = 0; b < 3; b++) bones.push([cone(p, f.pts[b], f.pts[b + 1], f.r[b], f.r[b + 1]) , 1 + i * 3 + b]);
  });
  const w = bones.map(([d, id]) => [(Math.max(d, 0) + 0.022) ** -4, id]).sort((a, b) => b[0] - a[0]).slice(0, 4);
  const sum = w.reduce((a, v) => a + v[0], 0);
  return { ids: w.map((v) => v[1]), weights: w.map((v) => v[0] / sum) };
}

// --- Головы: единица — радиус черепа, лицо на +Z ---
const HEADS = {
  coder: { nose: 0.34, drop: 0.02, chin: 0.1, cheek: 0.3, wide: 1.0, brow: 0.05, skin: [246, 176, 122], browColor: [90, 38, 20] },
  prompter: { nose: 0.62, drop: -0.16, chin: 0.22, cheek: 0.24, wide: 0.9, brow: -0.06, skin: [238, 160, 106], browColor: [240, 232, 215] },
  tester: { nose: 0.3, drop: 0.07, chin: 0.06, cheek: 0.36, wide: 1.08, brow: 0.1, skin: [186, 108, 62], browColor: [40, 22, 18] },
  juggler: { nose: 0.52, drop: 0.12, chin: 0.26, cheek: 0.33, wide: 0.94, brow: 0.12, skin: [245, 185, 143], browColor: [30, 40, 150] },
  reviewer: { nose: 0.7, drop: -0.08, chin: 0.18, cheek: 0.22, wide: 0.88, brow: -0.1, skin: [230, 150, 100], browColor: [35, 25, 30] },
};
const browY = (h, x) => 0.42 + h.brow * (0.5 - Math.abs(Math.abs(x) - 0.33) * 2.2) + (h.brow < 0 ? (Math.abs(x) - 0.3) * 0.35 : 0);
const head = (h) => (p) => {
  const m = [Math.abs(p[0]), p[1], p[2]];
  let d = egg(p, [0, 0.12, -0.05], [0.92 * h.wide, 1, 0.95]);
  d = smin(d, egg(p, [0, -0.5, 0.18], [0.6 * h.wide, 0.5, 0.6]), 0.4);
  d = smin(d, ball(m, [0.43 * h.wide, -0.2, 0.62], h.cheek * 0.86), 0.2);
  d = smin(d, ball(p, [0, -0.84, 0.52], 0.13 + h.chin * 0.45), 0.2);
  d = smax(d, -egg(m, [0.34, 0.16, 1.0], [0.25, 0.22, 0.24]), 0.12);
  d = smin(d, cone(m, [0.14, browY(h, 0.14), 0.88], [0.54, browY(h, 0.54), 0.7], 0.065, 0.045), 0.07);
  d = smin(d, cone(p, [0, 0.24, 0.82], [0, -0.06 + h.drop, 0.92 + h.nose], 0.09, 0.13), 0.13);
  d = smin(d, ball(m, [0.1, -0.08 + h.drop * 0.4, 0.96], 0.085), 0.08);
  d = smin(d, smax(egg(m, [0.93 * h.wide, 0.05, -0.05], [0.12, 0.25, 0.18]), -ball(m, [1.04 * h.wide, 0.06, 0.05], 0.1), 0.05), 0.05);
  // губы, прорезь рта и вертикальные щели подвижной челюсти
  d = smin(d, cone(m, [0, -0.42, 0.87], [0.22, -0.36, 0.78], 0.055, 0.03), 0.05);
  d = smin(d, cone(m, [0, -0.55, 0.85], [0.18, -0.5, 0.77], 0.06, 0.03), 0.05);
  d = smax(d, -cone(m, [0, -0.485, 1.0], [0.27, -0.42, 0.88], 0.03, 0.03), 0.02);
  d = smax(d, -box(m, [0.285, -0.75, 0.75], [0.014, 0.34, 0.42], 0.01), 0.02);
  return smin(d, cone(p, [0, -0.7, -0.08], [0, -1.12, -0.1], 0.3, 0.27), 0.12);
};
const headColor = (h) => (p) => {
  const x = Math.abs(p[0]);
  const blend = (c, to, t) => c.map((v, i) => mix(v, to[i], t));
  let c = h.skin;
  c = blend(c, [238, 70, 52], 0.72 * (1 - step(0.06, 0.27, len(x - 0.46 * h.wide, p[1] + 0.2))) * step(0.3, 0.5, p[2]));
  c = blend(c, [230, 60, 44], 0.7 * step(0.75 + h.nose * 0.6, 0.98 + h.nose, p[2]));
  if (p[2] > 0.6) {
    c = blend(c, [190, 20, 40], 1 - step(0.8, 1.05, len(x / 0.25, (p[1] + 0.48 - x * 0.2) / 0.13)));
    c = blend(c, h.browColor, (1 - step(0.045, 0.07, Math.abs(p[1] - browY(h, x) - 0.015))) * step(0.09, 0.13, x) * (1 - step(0.55, 0.6, x)));
  }
  if (Math.abs(x - 0.285) < 0.022 && p[1] < -0.42 && p[2] > 0.3) c = [60, 22, 16];
  if (Math.abs(p[1] + 0.485 - x * 0.24) < 0.022 && x < 0.27 && p[2] > 0.65) c = [40, 8, 14];
  return c;
};

// Ладонь куклы: запястье в нуле, пальцы вниз, большой палец на +Z
const palm = (p) => {
  let d = box(p, [0, -0.42, 0], [0.17, 0.3, 0.3], 0.15);
  d = smin(d, ball(p, [0, 0, 0], 0.2), 0.2);
  for (let i = 0; i < 4; i++) {
    const z = 0.225 - i * 0.15, l = [0.36, 0.42, 0.38, 0.28][i];
    d = smin(d, cone(p, [0, -0.62, z], [-0.05, -0.68 - l * 0.55, z], 0.085, 0.078), 0.05);
    d = smin(d, cone(p, [-0.05, -0.68 - l * 0.55, z], [-0.2, -0.68 - l, z], 0.078, 0.065), 0.03);
  }
  d = smin(d, cone(p, [0, -0.28, 0.24], [-0.08, -0.52, 0.48], 0.095, 0.08), 0.07);
  return smin(d, cone(p, [-0.08, -0.52, 0.48], [-0.16, -0.7, 0.5], 0.08, 0.065), 0.03);
};
// Ботинок: щиколотка в нуле, носок на +Z
const shoe = (p) => {
  let d = smin(egg(p, [0, -0.3, 0.5], [0.3, 0.27, 0.42]), egg(p, [0, -0.25, -0.02], [0.24, 0.32, 0.3]), 0.25);
  d = smin(d, cone(p, [0, -0.1, 0], [0, 0.12, 0], 0.2, 0.2), 0.1);
  d = smin(d, len(Math.max(Math.abs(len(p[0], p[2]) - 0.2), 0), p[1] - 0.12) - 0.045, 0.03);
  d = smax(d, -0.46 - p[1], 0.04);
  for (let i = 0; i < 3; i++) d = smin(d, cone(p, [-0.1, -0.02 - i * 0.05, 0.21 + i * 0.075], [0.1, -0.02 - i * 0.05, 0.21 + i * 0.075], 0.022, 0.022), 0.01);
  const sole = smax(smin(egg(p, [0, -0.5, 0.48], [0.33, 0.6, 0.47]), egg(p, [0, -0.5, 0], [0.27, 0.6, 0.31]), 0.2), Math.abs(p[1] + 0.5) - 0.055, 0.03);
  return Math.min(d, sole);
};

function build(file, lod) {
const chunks = []; let offset = 0; const header = {};
function push(array) {
  const bytes = Buffer.from(array.buffer, array.byteOffset, array.byteLength);
  const pad = Buffer.alloc((4 - (bytes.length % 4)) % 4);
  const start = offset; chunks.push(bytes, pad); offset += bytes.length + pad.length;
  return [start, array.length];
}
function bake(name, sdf, min, max, cell, { color, skin, ao = 0.2 } = {}) {
  const mesh = surfaceNets(sdf, min, max, cell);
  const scale = Math.max(...min.map(Math.abs), ...max.map(Math.abs));
  const count = mesh.verts.length;
  const position = new Int16Array(count * 4), normal = new Int8Array(count * 4), tint = new Uint8Array(count * 4);
  mesh.verts.forEach((p, i) => {
    const n = mesh.normals[i], shade = mix(0.12, 1, occlusion(sdf, p, n, ao));
    const c = color ? color(p) : [255, 255, 255];
    for (let k = 0; k < 3; k++) {
      position[i * 4 + k] = Math.round((p[k] / scale) * 32767);
      normal[i * 4 + k] = Math.round(n[k] * 127);
      tint[i * 4 + k] = Math.round(((c[k] / 255) ** 2.2) * shade * 255);
    }
    tint[i * 4 + 3] = 255;
  });
  const entry = { scale, position: push(position), normal: push(normal), color: push(tint), index: push(new Uint32Array(mesh.index)) };
  if (skin) {
    const ids = new Uint8Array(count * 4), weights = new Uint8Array(count * 4);
    mesh.verts.forEach((p, i) => { const s = skin(p); s.ids.forEach((id, k) => { ids[i * 4 + k] = id; weights[i * 4 + k] = Math.round(s.weights[k] * 255); }); });
    Object.assign(entry, { skinIndex: push(ids), skinWeight: push(weights), fingers: FINGERS.map((f) => f.pts) });
  }
  header[name] = entry;
  console.log(name, count, 'вершин');
}

bake('hand', hand, [-1.25, -2.4, -0.45], [0.95, 0.65, 0.45], 0.022 * lod, { skin: handSkin });
for (const [name, h] of Object.entries(HEADS)) bake(`head_${name}`, head(h), [-1.2, -1.45, -1.15], [1.2, 1.25, 1.85], 0.052 * lod, { color: headColor(h), ao: 0.22 });
bake('palm', palm, [-0.45, -1.25, -0.5], [0.35, 0.3, 0.7], 0.05 * lod);
bake('shoe', shoe, [-0.45, -0.65, -0.45], [0.45, 0.3, 1.1], 0.05 * lod);

let json = JSON.stringify(header);
json += ' '.repeat((4 - (Buffer.byteLength(json) % 4)) % 4);
const size = Buffer.alloc(4); size.writeUInt32LE(Buffer.byteLength(json));
mkdirSync('public/marionette', { recursive: true });
// сжимаем сами: application/octet-stream сервер не жмёт, а страница распаковывает через DecompressionStream
const out = gzipSync(Buffer.concat([size, Buffer.from(json), ...chunks]), { level: 9 });
writeFileSync(`public/marionette/${file}`, out);
console.log(file, 'итого', Math.round(out.length / 1024), 'КБ');
}
build('meshes.bin', 1);
// для телефонов: та же лепка на редкой сетке
build('meshes-lite.bin', 1.45);
