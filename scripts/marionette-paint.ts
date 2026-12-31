// Живопись для /kuklovod: небо, глазница, белок и радужка. Пишет мазками на canvas в браузере и сохраняет WebP.
//   npx tsx scripts/marionette-paint.ts [путь к Chromium]   → public/marionette/{sky,socket,ball,iris}[-lite].webp
import { writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { transformSync } from 'esbuild';

const PAINTING = String.raw`
type Draw = (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
function paint(w: number, h: number, draw: Draw): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  draw(canvas.getContext('2d')!, w, h);
  return canvas;
}
function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Живопись кодом: каждый мазок — пучок щетинок одного цвета с разной густотой краски
type Rgb = readonly [number, number, number];
type Stroke = { x: number; y: number; angle: number; length: number; width: number; color: Rgb; bend?: number; alpha?: number };

function dab(ctx: CanvasRenderingContext2D, rnd: () => number, s: Stroke) {
  const bristles = Math.max(3, Math.round(s.width / 2.2));
  const light = (rnd() - 0.5) * 34;
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(s.angle);
  ctx.lineCap = 'round';
  for (let i = 0; i < bristles; i++) {
    const v = (i / (bristles - 1) - 0.5) * s.width;
    // у края мазка краска собирается в светлый гребень
    const ridge = light + (rnd() - 0.5) * 30 + (i === 0 ? 20 : i === bristles - 1 ? -22 : 0);
    ctx.strokeStyle = \`rgba(\${s.color.map((c) => Math.max(0, Math.min(255, Math.round(c + ridge)))).join(',')},\${(s.alpha ?? 0.9) * (0.55 + rnd() * 0.45)})\`;
    ctx.lineWidth = 1.2 + rnd() * 2.4;
    const from = -s.length / 2 + rnd() * s.length * 0.16, to = s.length / 2 - rnd() * s.length * 0.24;
    ctx.beginPath();
    ctx.moveTo(from, v);
    ctx.quadraticCurveTo(0, v + (s.bend ?? 0) * s.length, to, v);
    ctx.stroke();
  }
  ctx.restore();
}
const blend = (a: Rgb, b: Rgb, t: number): Rgb => {
  const k = Math.max(0, Math.min(1, t));
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
};

/** Ночное небо вихрями вокруг глаз. */
function paintedSky() {
  return paint(2048, 1228, (ctx, w, h) => {
    const rnd = seeded(17);
    ctx.fillStyle = '#0b1152';
    ctx.fillRect(0, 0, w, h);
    const eddies = [[0.345, 0.44, 1], [0.655, 0.44, -1], [0.5, 0.1, 1], [0.13, 0.2, -1], [0.87, 0.2, 1]].map(([x, y, d]) => [x * w, y * h, d]);
    for (let pass = 0; pass < 3; pass++) {
      const count = [2600, 3000, 1500][pass], size = [34, 20, 11][pass];
      for (let i = 0; i < count; i++) {
        const x = rnd() * w, y = rnd() * h;
        let fx = 0.35, fy = Math.sin(x / 190) * 0.3;
        let near = 1e9;
        for (const [ex, ey, d] of eddies) {
          const dx = x - ex, dy = (y - ey) * 1.25, r = Math.hypot(dx, dy) + 1;
          const k = (d * 190) / (r + 60);
          fx += (-dy / r) * k; fy += (dx / r) * k;
          near = Math.min(near, r);
        }
        const wave = 0.5 + 0.5 * Math.sin(near / 23);
        let color = blend([15, 22, 104], [42, 74, 232], wave * 0.75 + rnd() * 0.25);
        if (rnd() < 0.13) color = blend([96, 48, 190], [60, 150, 255], rnd());
        if (pass === 2 && rnd() < 0.09) color = [250, 178, 60];
        color = blend(color, [7, 9, 44], Math.hypot(x / w - 0.5, (y / h - 0.45) * 0.8) * 1.75 - 0.32);
        dab(ctx, rnd, { x, y, angle: Math.atan2(fy, fx), length: size * (1.7 + rnd() * 2), width: size * (0.45 + rnd() * 0.3), color, bend: 0.06 });
      }
    }
  });
}

/** Веки, глазница и бровь: края неровные, холст просвечивает между мазками. */
const socket = () => paint(1024, 1024, (ctx, w, h) => {
  const rnd = seeded(23);
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < 3600; i++) {
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * 1.02;
    const px = Math.cos(a) * r, py = Math.sin(a) * r * 0.82;
    if (rnd() < (r - 0.62) * 2.7) continue;
    // мазки обтекают глаз кругами, у века свет, в глубине глазницы тень
    const ring = Math.hypot(px, py * 1.55);
    let color = blend([14, 9, 48], [52, 34, 138], Math.sin(ring * 21) * 0.5 + 0.4);
    if (py < 0 && ring < 0.72) color = blend(color, [214, 38, 62], 0.35 + rnd() * 0.45);
    if (py > 0.16 && py < 0.4 && Math.abs(px) < 0.65) color = blend(color, [92, 116, 255], 0.35 + rnd() * 0.35);
    dab(ctx, rnd, { x: (px * 0.5 + 0.5) * w, y: (0.5 - py * 0.5) * h, angle: Math.atan2(px, py * 1.55), length: 34 + rnd() * 44, width: pass ? 9 : 19, color, bend: 0.08, alpha: 0.92 });
  }
  // бровь: тяжёлая, у переносицы ниже
  for (let i = 0; i < 420; i++) {
    const t = rnd(), px = -0.86 + t * 1.68;
    const py = 0.6 + Math.sin(t * Math.PI) * 0.1 - t * t * 0.34 + (rnd() - 0.5) * 0.19 * Math.sin(Math.min(1, t * 1.25 + 0.15) * Math.PI * 0.75);
    dab(ctx, rnd, { x: (px * 0.5 + 0.5) * w, y: (0.5 - py * 0.5) * h, angle: 0.2 + t * 0.45 + (rnd() - 0.5) * 0.7, length: 50 + rnd() * 55, width: 8, color: rnd() < 0.16 ? [196, 40, 62] : rnd() < 0.2 ? [74, 92, 236] : [8, 5, 26], bend: 0.12 });
  }
});

const eyeball = () => paint(1024, 1024, (ctx, w, h) => {
  const rnd = seeded(31);
  ctx.fillStyle = '#d9c08c';
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 2600; i++) {
    const x = rnd() * w, y = rnd() * h, px = (x / w) * 2 - 1, py = 1 - (y / h) * 2;
    let color = blend([255, 240, 200], [222, 176, 104], rnd() * 0.75);
    color = blend(color, [150, 34, 52], Math.abs(px) * 1.25 - 0.45 + rnd() * 0.12);
    color = blend(color, [86, 60, 130], (py - 0.1) * 2.1);
    dab(ctx, rnd, { x, y, angle: py * 1.2 * Math.sign(px) + (rnd() - 0.5) * 0.5, length: 40 + rnd() * 40, width: 13, color, bend: 0.1 });
  }
  // лопнувшие сосуды тянутся от углов к радужке
  for (let i = 0; i < 34; i++) {
    const side = i % 2 ? 1 : -1;
    let x = w / 2 + side * w * 0.47, y = h * (0.42 + rnd() * 0.2), a = side > 0 ? Math.PI : 0;
    ctx.strokeStyle = \`rgba(\${190 + rnd() * 40},\${14 + rnd() * 24},30,.8)\`;
    ctx.lineWidth = 4.5;
    for (let k = 0; k < 13; k++) {
      ctx.beginPath(); ctx.moveTo(x, y);
      a += (rnd() - 0.5) * 0.9;
      x += Math.cos(a) * 17; y += Math.sin(a) * 13;
      ctx.lineTo(x, y); ctx.stroke();
      ctx.lineWidth *= 0.88;
    }
  }
});

const iris = () => paint(1024, 1024, (ctx, w) => {
  const rnd = seeded(41), c = w / 2;
  const at = (r: number, a: number) => ({ x: c + Math.cos(a) * r * c, y: c + Math.sin(a) * r * c });
  ctx.fillStyle = '#5a0d10';
  ctx.beginPath(); ctx.arc(c, c, c * 0.95, 0, 7); ctx.fill();
  for (let i = 0; i < 2300; i++) {
    const r = 0.3 + rnd() * 0.6, a = rnd() * Math.PI * 2;
    const flame = Math.sin(a * 11 + Math.sin(a * 5) * 2) * 0.12;
    let color = blend([255, 226, 84], [255, 92, 14], (r - 0.36 + flame) * 2.7);
    color = blend(color, [112, 10, 26], (r - 0.68 + flame) * 3.6);
    if (rnd() < 0.08) color = [255, 246, 178];
    dab(ctx, rnd, { ...at(r, a), angle: a + (rnd() - 0.5) * 0.24, length: 56 + rnd() * 80, width: 10, color, bend: 0.05 });
  }
  for (let i = 0; i < 460; i++) { const a = rnd() * 7; dab(ctx, rnd, { ...at(0.9 + rnd() * 0.05, a), angle: a + Math.PI / 2, length: 70, width: 13, color: [20, 5, 22], bend: 0.05 }); }
  // зрачок рваный, внутри него отражение окна театра
  for (let i = 0; i < 620; i++) { const a = rnd() * 7, r = Math.sqrt(rnd()) * 0.33; dab(ctx, rnd, { ...at(r, a), angle: a + Math.PI / 2, length: 46, width: 15, color: [6, 2, 12] }); }
  for (let i = 0; i < 26; i++) dab(ctx, rnd, { x: c * 0.72 + rnd() * 74, y: c * 0.62 + rnd() * 52, angle: -0.5, length: 58, width: 13, color: [255, 248, 224] });
});

`;

async function main() {
  const browser = await chromium.launch({ executablePath: process.argv[2] });
  const page = await browser.newPage();
  const { code } = transformSync(PAINTING.replaceAll('\\`', '`').replaceAll('\\${', '${'), { loader: 'ts' });
  const files = await page.evaluate(async (source) => {
    const works = new Function(`${source}; return { sky: paintedSky(), socket: socket(), ball: eyeball(), iris: iris() };`)() as Record<string, HTMLCanvasElement>;
    const out: [string, string][] = [];
    for (const [name, canvas] of Object.entries(works)) for (const lite of [false, true]) {
      const copy = document.createElement('canvas');
      copy.width = canvas.width / (lite ? 2 : 1); copy.height = canvas.height / (lite ? 2 : 1);
      const ctx = copy.getContext('2d')!;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(canvas, 0, 0, copy.width, copy.height);
      out.push([`${name}${lite ? '-lite' : ''}`, copy.toDataURL('image/webp', 0.8).split(',')[1]]);
    }
    return out;
  }, code);
  for (const [name, data] of files) {
    const bytes = Buffer.from(data, 'base64');
    writeFileSync(`public/marionette/${name}.webp`, bytes);
    console.log(name, Math.round(bytes.length / 1024), 'КБ');
  }
  await browser.close();
}
void main();
