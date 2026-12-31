import * as THREE from 'three';
import type { Meshes } from './meshes';
import { cloth, COLORS, gold, paint } from './materials';

export type Hand = {
  root: THREE.Group;
  /** Кончики пальцев в мировых координатах: большой, указательный … мизинец */
  tips: THREE.Vector3[];
  update: (curl: number[], time: number) => void;
};

const X = new THREE.Vector3(1, 0, 0);

export function createHand(meshes: Meshes): Hand {
  const root = new THREE.Group();
  const geometry = meshes.geometry('hand');
  const material = new THREE.MeshPhysicalMaterial({
    color: '#fff6e6', vertexColors: true, roughness: 0.62, sheen: 1, sheenRoughness: 0.35, sheenColor: new THREE.Color('#ffd9b0'),
  });
  const mesh = new THREE.SkinnedMesh(geometry, material);
  mesh.castShadow = true;
  mesh.frustumCulled = false;

  const palm = new THREE.Bone();
  const bones: THREE.Bone[] = [palm];
  const tipNodes: THREE.Object3D[] = [];
  const chains = meshes.fingers.map((points, finger) => {
    let parent: THREE.Bone = palm;
    const from = new THREE.Vector3();
    const chain = points.slice(0, 3).map((p) => {
      const bone = new THREE.Bone();
      bone.position.copy(p).sub(from);
      from.copy(p);
      parent.add(bone);
      parent = bone;
      bones.push(bone);
      return bone;
    });
    const tip = new THREE.Object3D();
    tip.position.copy(points[3]).sub(from);
    parent.add(tip);
    tipNodes.push(tip);

    // золотое кольцо, к которому привязана нить
    const direction = points[3].clone().sub(points[2]).normalize();
    const ring = new THREE.Mesh(new THREE.TorusGeometry(finger === 4 ? 0.09 : 0.105, 0.02, 12, 32), gold());
    ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), direction);
    ring.position.copy(tip.position).multiplyScalar(0.62);
    ring.castShadow = true;
    parent.add(ring);
    // ось сгиба перпендикулярна пальцу и лежит в плоскости ладони
    const axis = finger === 0
      ? new THREE.Vector3(0.62, -0.5, -0.45).normalize()
      : new THREE.Vector3(direction.y, -direction.x, 0).negate().normalize();
    return { chain, axis };
  });
  mesh.add(palm);
  mesh.bind(new THREE.Skeleton(bones));
  root.add(mesh);

  // бархатный рукав с золотым кантом и пуговицами
  const sleevePattern = paint(1024, 512, (ctx, w, h) => {
    ctx.fillStyle = '#a30d2b';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#ffb63d';
    ctx.lineWidth = 5;
    for (let i = 0; i < 16; i++) {
      const x = (i + 0.5) * (w / 16);
      ctx.beginPath();
      ctx.moveTo(x, h);
      ctx.bezierCurveTo(x - 34, h - 60, x - 30, h - 130, x, h - 160);
      ctx.bezierCurveTo(x + 30, h - 130, x + 34, h - 60, x, h);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, h - 190, 9, 0, Math.PI * 2);
      ctx.stroke();
    }
  });
  const profile = [[0.6, 0.36], [0.64, 0.4], [0.63, 0.5], [0.55, 0.75], [0.5, 1.2], [0.56, 2], [0.62, 4.2]].map(([r, y]) => new THREE.Vector2(r, y));
  const sleeveGeometry = new THREE.LatheGeometry(new THREE.SplineCurve(profile).getPoints(60), 96);
  const pos = sleeveGeometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const a = Math.atan2(pos.getZ(i), pos.getX(i));
    const y = pos.getY(i);
    const fold = 1 + 0.028 * Math.sin(a * 9 + y * 2) + 0.02 * Math.sin(y * 9 + a * 2) * Math.min(1, Math.max(0, y - 0.6));
    pos.setXYZ(i, pos.getX(i) * fold, y, pos.getZ(i) * fold * 0.82);
  }
  sleeveGeometry.computeVertexNormals();
  sleevePattern.repeat.set(1, -1);
  sleevePattern.wrapT = THREE.RepeatWrapping;
  const sleeve = new THREE.Mesh(sleeveGeometry, cloth('#ffffff', { map: sleevePattern, side: THREE.DoubleSide, sheenColor: new THREE.Color('#ff7a68') }));
  sleeve.castShadow = true;
  root.add(sleeve);
  const trim = new THREE.Mesh(new THREE.TorusGeometry(0.61, 0.045, 16, 96), gold());
  trim.rotation.x = Math.PI / 2;
  trim.scale.y = 0.82;
  trim.position.y = 0.38;
  root.add(trim);
  for (let i = 0; i < 3; i++) {
    const button = new THREE.Mesh(new THREE.SphereGeometry(0.055, 24, 16), gold());
    button.scale.z = 0.6;
    button.position.set(0.24, 0.62 + i * 0.2, 0.44 - i * 0.035);
    root.add(button);
  }
  const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.042, 24, 16), new THREE.MeshPhysicalMaterial({ color: COLORS.cream, roughness: 0.2, clearcoat: 1 }));
  pearl.position.set(0, -0.2, 0.2);
  root.add(pearl);

  const tips = tipNodes.map(() => new THREE.Vector3());
  const update = (curl: number[], time: number) => {
    chains.forEach(({ chain, axis }, f) => {
      const c = curl[f];
      const drift = Math.sin(time * 0.9 + f * 1.3) * 0.025;
      chain[0].quaternion.setFromAxisAngle(axis, c * 0.75 + drift);
      chain[1].quaternion.setFromAxisAngle(axis, c * 1.05 + drift);
      chain[2].quaternion.setFromAxisAngle(axis, c * 0.6);
    });
    palm.quaternion.setFromAxisAngle(X, 0);
    root.updateWorldMatrix(true, true);
    tipNodes.forEach((node, i) => node.getWorldPosition(tips[i]));
  };
  return { root, tips, update };
}
