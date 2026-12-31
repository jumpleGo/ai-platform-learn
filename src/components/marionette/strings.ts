import * as THREE from 'three';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';

const POINTS = 11;
type Strand = { p: THREE.Vector3[]; o: THREE.Vector3[]; length: number; tied: number; loose: boolean };

export type Strings = {
  object: LineSegments2;
  resize: (width: number, height: number) => void;
  /** Натянуть нить index между a и b; pull — рывок пальца, tied = false — нить обрезана */
  set: (index: number, a: THREE.Vector3, b: THREE.Vector3, pull: number, tied: boolean, time: number, dt: number) => void;
  commit: () => void;
};

export function createStrings(count: number): Strings {
  const segments = count * (POINTS - 1);
  const positions = new Float32Array(segments * 6);
  const colors = new Float32Array(segments * 6);
  const geometry = new LineSegmentsGeometry();
  geometry.setPositions(positions);
  geometry.setColors(colors);
  const start = geometry.attributes.instanceStart as THREE.InterleavedBufferAttribute;
  const tint = geometry.attributes.instanceColorStart as THREE.InterleavedBufferAttribute;
  const material = new LineMaterial({ linewidth: 1.7, vertexColors: true, transparent: true, opacity: 0.95 });
  const object = new LineSegments2(geometry, material);
  object.frustumCulled = false;

  const strands: Strand[] = Array.from({ length: count }, () => ({
    p: Array.from({ length: POINTS }, () => new THREE.Vector3()),
    o: Array.from({ length: POINTS }, () => new THREE.Vector3()),
    length: 1, tied: 1, loose: false,
  }));
  const line = new THREE.Vector3(), d = new THREE.Vector3();

  return {
    object,
    resize: (w, h) => { material.resolution.set(w, h); material.linewidth = w < 700 ? 1.05 : 1.8; },
    set: (index, a, b, pull, tied, time, dt) => {
      const s = strands[index];
      if (!tied && !s.loose) {
        // обрыв: нить сохраняет длину и начинает падать
        s.length = a.distanceTo(b) * 0.8;
        s.p.forEach((p, i) => s.o[i].copy(p));
        s.loose = true;
        s.tied = 0;
      }
      if (tied) { s.tied = Math.min(1, s.tied + dt * 1.5); if (s.tied === 1) s.loose = false; }
      if (s.loose) {
        const rest = s.length / (POINTS - 1), h = Math.min(dt, 1 / 40);
        for (let i = 1; i < POINTS; i++) {
          const p = s.p[i], o = s.o[i];
          d.subVectors(p, o).multiplyScalar(0.985);
          o.copy(p);
          p.add(d);
          p.y -= 9.8 * h * h;
          p.x += Math.sin(time * 2 + index + i * 0.4) * 0.0006;
          p.y = Math.max(p.y, 0.03);
        }
        for (let n = 0; n < 8; n++) {
          s.p[0].copy(a);
          for (let i = 0; i < POINTS - 1; i++) {
            d.subVectors(s.p[i + 1], s.p[i]);
            const l = d.length() || 1e-4, f = (l - rest) / l;
            if (i === 0) s.p[1].addScaledVector(d, -f);
            else { s.p[i].addScaledVector(d, f * 0.5); s.p[i + 1].addScaledVector(d, -f * 0.5); }
          }
        }
      }
      const k = s.tied * s.tied * (3 - 2 * s.tied);
      for (let i = 0; i < POINTS; i++) {
        const t = i / (POINTS - 1);
        if (!s.loose || s.tied > 0) {
          line.lerpVectors(a, b, t);
          const wave = Math.sin(Math.PI * t);
          line.x += wave * Math.sin(time * 27 + index) * 0.012 * pull;
          line.y -= wave * 0.07 * (1 - pull);
          if (s.loose) s.p[i].lerp(line, k); else s.p[i].copy(line);
        }
      }
      // по нити от пальца к кукле бежит импульс
      const beat = (time * 1.35 + index * 0.13) % 1.6;
      for (let i = 0; i < POINTS - 1; i++) {
        const at = (index * (POINTS - 1) + i) * 6;
        const p = s.p[i], q = s.p[i + 1];
        positions[at] = p.x; positions[at + 1] = p.y; positions[at + 2] = p.z;
        positions[at + 3] = q.x; positions[at + 4] = q.y; positions[at + 5] = q.z;
        for (let e = 0; e < 2; e++) {
          const t = (i + e) / (POINTS - 1);
          const glow = Math.exp(-(((t - beat) * 7) ** 2)) * k * (0.35 + pull);
          const base = 0.36 + 0.42 * k;
          colors[at + e * 3] = base * 1.15 + glow * 2.6;
          colors[at + e * 3 + 1] = base * 0.92 + glow * 1.7;
          colors[at + e * 3 + 2] = base * 0.62 + glow * 0.55;
        }
      }
    },
    commit: () => {
      (start.data.array as Float32Array).set(positions);
      (tint.data.array as Float32Array).set(colors);
      start.data.needsUpdate = true;
      tint.data.needsUpdate = true;
    },
  };
}
