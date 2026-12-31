import * as THREE from 'three';
import { paint, seeded } from './materials';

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
    ctx.strokeStyle = `rgba(${s.color.map((c) => Math.max(0, Math.min(255, Math.round(c + ridge)))).join(',')},${(s.alpha ?? 0.9) * (0.55 + rnd() * 0.45)})`;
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
export function paintedSky(): THREE.CanvasTexture {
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
    ctx.strokeStyle = `rgba(${190 + rnd() * 40},${14 + rnd() * 24},30,.8)`;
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

export type Gaze = {
  root: THREE.Group;
  place: (narrow: boolean) => void;
  /** x, y — куда смотреть (−1…1); wake — насколько проснулся; rage — красный акт */
  update: (time: number, dt: number, x: number, y: number, wake: number, rage: number) => void;
};

export function createGaze(): Gaze {
  const root = new THREE.Group();
  const uniforms = {
    socket: { value: socket() }, ball: { value: eyeball() }, iris: { value: iris() },
    open: { value: 0 }, rage: { value: 0 }, time: { value: 0 }, wake: { value: 0 },
  };
  const geometry = new THREE.PlaneGeometry(2, 2);
  const eyes = [1, -1].map((side) => {
    const look = { value: new THREE.Vector2() };
    const material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { ...uniforms, look },
      vertexShader: 'varying vec2 p; void main(){ p=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `
        uniform sampler2D socket, ball, iris; uniform vec2 look; uniform float open, rage, time, wake; varying vec2 p;
        void main(){
          vec4 skin=texture2D(socket,p*.5+.5);
          // край века дрожит, как линия от руки; внутренний угол (x=+1) опущен
          float shake=sin(p.x*31.+floor(time*5.)*1.7)*.007+sin(p.x*13.)*.012;
          float x=p.x/.74, body=pow(max(0.,1.-x*x),.72);
          float slope=-.17*p.x, up=slope+body*mix(-.2,.36,open)+shake, down=slope-body*.25+shake;
          float inside=smoothstep(0.,.016,min(up-p.y,p.y-down))*step(abs(x),1.);
          vec3 eye=texture2D(ball,p*.5+.5).rgb;
          vec2 q=(p-look*vec2(.27,.12)-vec2(0.,.03))/.31;
          vec4 disc=texture2D(iris,clamp(q*.5+.5,0.,1.));
          float hot=step(length(q),1.)*disc.a;
          eye=mix(eye*(.62+.2*rage),disc.rgb*(1.12+rage*.75),hot);
          eye*=mix(.28,1.,smoothstep(0.,.17,up-p.y));
          float line=1.-smoothstep(.012,.05,abs(p.y-up)), rim=1.-smoothstep(.006,.024,abs(p.y-down));
          float ink=max(line,rim*.85)*step(abs(x),1.);
          vec3 color=mix(skin.rgb*(1.-.35*rage),eye,inside);
          color=mix(color,vec3(.018,.006,.035),ink);
          float alpha=max(skin.a,max(inside,ink));
          gl_FragColor=vec4(color*color*mix(.12,1.,wake),alpha*mix(.4,1.,wake));
        }`,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.renderOrder = -3;
    root.add(mesh);
    return { mesh, look, side };
  });

  let lids = 0, blink = 3;
  return {
    root,
    place: (narrow) => eyes.forEach(({ mesh, side }) => {
      const size = narrow ? 2.15 : 4.1;
      mesh.position.set(-side * (narrow ? 2.3 : 6.1), narrow ? 10.4 : 8.35, -8.7);
      mesh.scale.set(side * size, size, 1);
    }),
    update: (time, dt, x, y, wake, rage) => {
      blink -= dt;
      if (blink < -0.16) blink = 2.6 + (Math.sin(time * 7.3) * 0.5 + 0.5) * 4;
      const wanted = blink < 0 ? 0 : wake * (0.8 + rage * 0.35);
      lids += (wanted - lids) * (1 - Math.exp(-dt * (blink < 0 ? 26 : 7)));
      uniforms.open.value = lids;
      uniforms.rage.value = rage;
      uniforms.time.value = time;
      uniforms.wake.value = wake;
      eyes.forEach(({ look, side }) => {
        // взгляд прыгает рывками, как у живого глаза, и чуть сходится к переносице
        const tx = Math.max(-1, Math.min(1, x + side * 0.16)) * side, ty = Math.max(-1, Math.min(1, y));
        look.value.x += (tx - look.value.x) * (1 - Math.exp(-dt * 9));
        look.value.y += (ty - look.value.y) * (1 - Math.exp(-dt * 9));
      });
    },
  };
}
