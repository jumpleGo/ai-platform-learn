import * as THREE from 'three';

export const COLORS = {
  night: '#070a24',
  ultramarine: '#2338d6',
  curtain: '#c10f2c',
  gold: '#f2a72e',
  cream: '#fff0d2',
  vermilion: '#ff4d1c',
  emerald: '#0c9c68',
  saffron: '#ffbf1f',
  cobalt: '#1f46ff',
  violet: '#6a35e8',
  wood: '#c98448',
  ink: '#15102b',
} as const;

type Draw = (ctx: CanvasRenderingContext2D, w: number, h: number) => void;

export function paint(w: number, h: number, draw: Draw, repeat?: [number, number]): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) draw(ctx, w, h);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  if (repeat) {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(...repeat);
  }
  return texture;
}

// Повторяемая случайность: сцена одинакова при каждом заходе
export function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const grain = (base: string, dark: string, seed: number): Draw => (ctx, w, h) => {
  const rnd = seeded(seed);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = dark;
  for (let i = 0; i < 90; i++) {
    const x = rnd() * w;
    const bend = (rnd() - 0.5) * 22;
    ctx.globalAlpha = 0.06 + rnd() * 0.26;
    ctx.lineWidth = 0.5 + rnd() * 2.2;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + bend, h * 0.3, x - bend, h * 0.7, x, h);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
};

export const woodTexture = (seed = 1, repeat?: [number, number]) => paint(256, 512, grain('#d6944f', '#6b3310', seed), repeat);

export function lacquer(color: string, options: THREE.MeshPhysicalMaterialParameters = {}) {
  return new THREE.MeshPhysicalMaterial({ color, roughness: 0.42, clearcoat: 0.7, clearcoatRoughness: 0.24, ...options });
}
export function cloth(color: string, options: THREE.MeshPhysicalMaterialParameters = {}) {
  return new THREE.MeshPhysicalMaterial({
    color, roughness: 0.82, sheen: 1, sheenRoughness: 0.42, sheenColor: new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.35), ...options,
  });
}
export const gold = () => new THREE.MeshStandardMaterial({ color: COLORS.gold, metalness: 1, roughness: 0.26 });
