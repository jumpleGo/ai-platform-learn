import * as THREE from 'three';
import { createGaze, type Art, type Gaze } from './gaze';
import { cloth, COLORS, gold, lacquer, paint, seeded } from './materials';

export type Theatre = {
  root: THREE.Group;
  /** edge — где стоит открытая кулиса, open — 0 закрыт … 1 открыт */
  setCurtain: (open: number, edge: number, top: number) => void;
  gaze: Gaze;
  update: (time: number, power: number) => void;
};

function curtainPanel(side: 1 | -1) {
  const geometry = new THREE.PlaneGeometry(1, 1, 150, 20);
  const material = cloth(COLORS.curtain, {
    side: THREE.DoubleSide, roughness: 0.7, sheenColor: new THREE.Color('#ff5a4a'), sheenRoughness: 0.3,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  const fringe = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 150, 1), cloth(COLORS.gold, { side: THREE.DoubleSide, metalness: 0.4 }));
  fringe.frustumCulled = false;
  const shape = (open: number, edge: number, top: number) => {
    const outer = edge + 7;
    const inner = -0.25 + (edge + 0.25) * open;
    const fill = (g: THREE.BufferGeometry, y0: number, y1: number, push: number) => {
      const p = g.attributes.position, uv = g.attributes.uv;
      for (let i = 0; i < p.count; i++) {
        const u = uv.getX(i), v = uv.getY(i);
        // открытая кулиса подхвачена: у середины высоты ткань уходит к краю
        const tie = open * Math.exp(-(((v - 0.36) * 4.2) ** 2)) * 1.3 + open * Math.max(0, v - 0.36) * -1.2;
        const x = inner + tie * (1 - u) + (outer - inner) * u;
        const phase = u * 46 + Math.sin(v * 5 + u * 9) * 0.35;
        const depth = 0.2 + open * 0.13;
        const z = Math.sin(phase) * depth + Math.sin(phase * 2.3 + 1) * depth * 0.28;
        p.setXYZ(i, side * x, y0 + (y1 - y0) * v, z + push);
      }
      g.computeVertexNormals();
      p.needsUpdate = true;
    };
    fill(geometry, 0.04, top, 0);
    fill(fringe.geometry, 0.02, 0.3, 0.02);
  };
  return { mesh, fringe, shape };
}

export function createTheatre(art: Art, lite: boolean): Theatre {
  const root = new THREE.Group();
  const rnd = seeded(7);
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  };

  // --- доски сцены ---
  const planks = paint(2048, 1024, (ctx, w, h) => {
    const n = 16, r = seeded(3);
    for (let i = 0; i < n; i++) {
      const x = (i * w) / n, light = 27 + r() * 13;
      ctx.fillStyle = `hsl(${17 + r() * 8} 62% ${light * 0.62}%)`;
      ctx.fillRect(x, 0, w / n, h);
      for (let k = 0; k < 34; k++) {
        const gx = x + r() * (w / n);
        ctx.strokeStyle = `rgba(30,8,12,${0.08 + r() * 0.26})`;
        ctx.lineWidth = 0.6 + r() * 2;
        ctx.beginPath(); ctx.moveTo(gx, 0); ctx.bezierCurveTo(gx + 9 * (r() - 0.5), h * 0.3, gx + 9 * (r() - 0.5), h * 0.6, gx, h); ctx.stroke();
      }
      const cut = r() * h;
      ctx.fillStyle = 'rgba(8,2,12,.85)';
      ctx.fillRect(x, 0, 3, h); ctx.fillRect(x, cut, w / n, 3);
      for (const dx of [14, w / n - 14]) for (const dy of [-14, 16]) { ctx.beginPath(); ctx.arc(x + dx, cut + dy, 3.4, 0, 7); ctx.fill(); }
    }
  }, [4.5, 1.4]);
  add(new THREE.PlaneGeometry(66, 15), new THREE.MeshStandardMaterial({ map: planks, roughness: 0.36 }), 0, 0, -2).rotation.x = -Math.PI / 2;
  add(new THREE.BoxGeometry(66, 1.6, 0.3), lacquer('#5c0b1f'), 0, -0.82, 5.55);
  add(new THREE.BoxGeometry(66, 0.09, 0.4), gold(), 0, -0.02, 5.58);
  // рампа: раковины с тёплыми лампами
  const bulb = new THREE.MeshStandardMaterial({ color: '#ffe6b0', emissive: '#ffb347', emissiveIntensity: 5 });
  const shell = new THREE.SphereGeometry(0.24, 24, 12, 0, Math.PI, 0, Math.PI / 2);
  const brass = gold();
  brass.side = THREE.DoubleSide;
  const shells = new THREE.InstancedMesh(shell, brass, 17), bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.075, 16, 12), bulb, 17);
  for (let i = 0; i < 17; i++) {
    shells.setMatrixAt(i, new THREE.Matrix4().makeTranslation((i - 8) * 1.25, 0.02, 5.2));
    bulbs.setMatrixAt(i, new THREE.Matrix4().makeTranslation((i - 8) * 1.25, 0.09, 5.08));
  }
  root.add(shells, bulbs);

  // --- бумажный задник ---
  const skyMaterial = new THREE.MeshBasicMaterial({ map: art.sky });
  // на сверхшироких экранах небо продолжается зеркально
  art.sky.wrapS = THREE.MirroredRepeatWrapping;
  art.sky.repeat.x = 1.5;
  art.sky.offset.x = -0.25;
  add(new THREE.PlaneGeometry(60, 24), skyMaterial, 0, 7, -9);
  const gaze = createGaze(art);
  root.add(gaze.root);

  // город из картона: окна горят строками кода
  const layer = (z: number, color: string, height: number, seed: number, lit: number) => {
    const r = seeded(seed), shape = new THREE.Shape(), windows: THREE.Matrix4[] = [];
    let x = -23;
    shape.moveTo(x, -0.2);
    while (x < 23) {
      const w = 0.9 + r() * 1.3, h = height * (0.5 + r() * 0.75);
      shape.lineTo(x, h);
      if (r() > 0.55) shape.lineTo(x + w / 2, h + 0.35 + r() * 0.7);
      else if (r() > 0.4) { shape.lineTo(x + w * 0.35, h); shape.lineTo(x + w * 0.35, h + 0.4); shape.lineTo(x + w * 0.55, h + 0.4); shape.lineTo(x + w * 0.55, h); }
      shape.lineTo(x + w, h);
      for (let y = 0.4; y < h - 0.25; y += 0.26) {
        let cx = x + 0.14;
        while (cx < x + w - 0.24) {
          const l = 0.08 + r() * 0.24;
          if (r() < lit && cx + l < x + w - 0.1) windows.push(new THREE.Matrix4().compose(new THREE.Vector3(cx + l / 2, y, 0.13), new THREE.Quaternion(), new THREE.Vector3(l, 0.085, 1)));
          cx += l + 0.09;
        }
      }
      x += w;
    }
    shape.lineTo(x, -0.2);
    const block = add(new THREE.ExtrudeGeometry(shape, { depth: 0.1, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 1 }), new THREE.MeshStandardMaterial({ color, roughness: 0.95 }), 0, 0, z);
    block.castShadow = true;
    const lights = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ toneMapped: false }), windows.length);
    const tones = ['#ffbf1f', '#ff7a3d', '#39f0ff', '#fff0d2'].map((c) => new THREE.Color(c));
    windows.forEach((m, i) => { lights.setMatrixAt(i, m); lights.setColorAt(i, tones[Math.floor(rnd() * tones.length)]); });
    lights.position.z = z;
    root.add(lights);
    return lights;
  };
  const windows = [layer(-6.6, '#1c2a9c', 3.3, 21, 0.24), layer(-5.2, '#121a6b', 2.1, 34, 0.34)];

  // звёзды из латуни на нитях
  const star = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.42 : 1; star[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
  const starGeometry = new THREE.ExtrudeGeometry(star, { depth: 0.18, bevelSize: 0.08, bevelThickness: 0.1, bevelSegments: 2 });
  const starThread = new THREE.LineBasicMaterial({ color: '#8b8fd8', transparent: true, opacity: 0.5 });
  const stars = Array.from({ length: 14 }, (_, i) => ({
    scale: 0.1 + rnd() * 0.13,
    position: new THREE.Vector3((i - 6.5) * 1.35 + rnd(), 5.6 + rnd() * 3.6, -4.6 - rnd() * 2),
  }));
  const starMesh = new THREE.InstancedMesh(starGeometry, gold(), stars.length);
  starMesh.frustumCulled = false;
  const pin = new THREE.Object3D();
  root.add(starMesh, new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(stars.flatMap((s) => [s.position, s.position.clone().setY(16)])), starThread));

  // --- лучи прожекторов ---
  const beamMaterial = (color: string) => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { color: { value: new THREE.Color(color) }, power: { value: 1 }, time: { value: 0 } },
    vertexShader: 'varying vec3 vN; varying vec3 vV; varying vec2 vUv; void main(){ vUv=uv; vec4 p=modelViewMatrix*vec4(position,1.); vN=normalMatrix*normal; vV=-p.xyz; gl_Position=projectionMatrix*p; }',
    fragmentShader: 'uniform vec3 color; uniform float power; uniform float time; varying vec3 vN; varying vec3 vV; varying vec2 vUv; void main(){ float f=pow(clamp(abs(dot(normalize(vN),normalize(vV))),0.,1.),2.6); float dust=.86+.14*sin(vUv.x*40.+time*.4+vUv.y*7.); gl_FragColor=vec4(color*f*pow(clamp(vUv.y,0.,1.),1.7)*dust*power,1.); }',
  });
  const beams = ([[-6.5, 13, -1, -2.2, '#ffcf8a', 0.13], [6.5, 13, -2, 2.4, '#7f9bff', 0.16], [0, 14, -3, 0, '#ff8f6a', 0.05]] as const).map(([x, y, z, tx, color, power]) => {
    const target = new THREE.Vector3(tx, 0, 0), from = new THREE.Vector3(x, y, z), length = from.distanceTo(target);
    const beam = new THREE.Mesh(new THREE.ConeGeometry(2.7, length, 64, 1, true), beamMaterial(color));
    beam.position.lerpVectors(from, target, 0.5);
    beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), from.clone().sub(target).normalize());
    root.add(beam);
    return { material: beam.material, power };
  });

  // --- пыль в лучах ---
  const dustGeometry = new THREE.BufferGeometry();
  dustGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(Array.from({ length: lite ? 160 : 420 }, () => [(rnd() - 0.5) * 17, rnd() * 10, (rnd() - 0.4) * 9]).flat()), 3));
  const dust = new THREE.Points(dustGeometry, new THREE.PointsMaterial({
    color: '#ffdca0', size: 0.045, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending,
    map: paint(32, 32, (ctx) => { const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, 32, 32); }),
  }));
  root.add(dust);

  // --- занавес ---
  const curtain = new THREE.Group();
  curtain.position.z = 3.6;
  const panels = [curtainPanel(-1), curtainPanel(1)];
  panels.forEach((p) => curtain.add(p.mesh, p.fringe));
  root.add(curtain);
  let last = '';

  return {
    root,
    gaze,
    setCurtain: (open, edge, top) => {
      const key = `${open.toFixed(4)}|${edge.toFixed(2)}|${top}`;
      if (key === last) return;
      last = key;
      panels.forEach((p) => p.shape(open, edge, top));
    },
    update: (time, power) => {
      stars.forEach((s, i) => {
        pin.position.copy(s.position); pin.scale.setScalar(s.scale); pin.rotation.y = time * 0.5 + i;
        pin.updateMatrix();
        starMesh.setMatrixAt(i, pin.matrix);
      });
      starMesh.instanceMatrix.needsUpdate = true;
      beams.forEach((b, i) => { b.material.uniforms.power.value = b.power * power * (0.9 + Math.sin(time * 0.7 + i * 2) * 0.1); b.material.uniforms.time.value = time; });
      dust.position.set(Math.sin(time * 0.09) * 0.5, Math.sin(time * 0.13) * 0.3, 0);
      skyMaterial.color.setScalar(0.1 + power * 0.72);
      windows.forEach((w) => { (w.material as THREE.MeshBasicMaterial).color.setScalar(0.12 + power * 0.8); });
    },
  };
}
