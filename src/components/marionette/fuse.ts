import * as THREE from 'three';

type Part = { mesh: THREE.Mesh; bone: number; matrix: THREE.Matrix4 };

// Сотни мелких деталей рисуются за один вызов на материал: подвижные узлы работают костями,
// детали под ними сливаются в общую сетку. solo — узлы, которые остаются отдельными.
export function fuse(nodes: THREE.Object3D[], solo: THREE.Object3D[] = []): THREE.Group {
  const own = new Set(nodes), skip = new Set(solo);
  const batches = new Map<THREE.Material, Part[]>();
  const used: THREE.Mesh[] = [];

  nodes.forEach((node, bone) => {
    const collect = (object: THREE.Object3D, matrix: THREE.Matrix4) => {
      if (object instanceof THREE.Mesh && !Array.isArray(object.material)) {
        const material = object.material as THREE.Material;
        batches.set(material, [...(batches.get(material) ?? []), { mesh: object as THREE.Mesh, bone, matrix }]);
        used.push(object as THREE.Mesh);
      }
      for (const child of object.children) {
        if (own.has(child) || skip.has(child)) continue;
        child.updateMatrix();
        collect(child, matrix.clone().multiply(child.matrix));
      }
    };
    collect(node, new THREE.Matrix4());
  });

  const group = new THREE.Group();
  const skeleton = new THREE.Skeleton(nodes as THREE.Bone[], nodes.map(() => new THREE.Matrix4()));
  const v = new THREE.Vector3(), normalMatrix = new THREE.Matrix3();
  for (const [material, parts] of batches) {
    const vertices = parts.reduce((n, p) => n + p.mesh.geometry.attributes.position.count, 0);
    const indices = parts.reduce((n, p) => n + (p.mesh.geometry.index?.count ?? p.mesh.geometry.attributes.position.count), 0);
    const position = new Float32Array(vertices * 3), normal = new Int8Array(vertices * 4), uv = new Float32Array(vertices * 2);
    const color = new Uint8Array(vertices * 4).fill(255), skinIndex = new Uint8Array(vertices * 4), skinWeight = new Uint8Array(vertices * 4);
    const index = new Uint32Array(indices);
    let at = 0, face = 0;
    for (const { mesh, bone, matrix } of parts) {
      const g = mesh.geometry, count = g.attributes.position.count;
      normalMatrix.getNormalMatrix(matrix);
      for (let i = 0; i < count; i++) {
        const k = at + i;
        v.fromBufferAttribute(g.attributes.position, i).applyMatrix4(matrix).toArray(position, k * 3);
        v.fromBufferAttribute(g.attributes.normal, i).applyMatrix3(normalMatrix).normalize();
        normal[k * 4] = v.x * 127; normal[k * 4 + 1] = v.y * 127; normal[k * 4 + 2] = v.z * 127;
        if (g.attributes.uv) { uv[k * 2] = g.attributes.uv.getX(i); uv[k * 2 + 1] = g.attributes.uv.getY(i); }
        if (g.attributes.color) for (let c = 0; c < 3; c++) color[k * 4 + c] = Math.round(g.attributes.color.getComponent(i, c) * 255);
        skinIndex[k * 4] = bone;
        skinWeight[k * 4] = 255;
      }
      // зеркальная деталь (правая ладонь) выворачивается — меняем обход граней
      const mirrored = matrix.determinant() < 0, size = g.index?.count ?? count;
      for (let i = 0; i < size; i += 3) for (let c = 0; c < 3; c++) {
        const from = i + (mirrored ? 2 - c : c);
        index[face++] = at + (g.index ? g.index.getX(from) : from);
      }
      at += count;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 4, true));
    if ('map' in material && material.map) geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    if (material.vertexColors) geometry.setAttribute('color', new THREE.BufferAttribute(color, 4, true));
    geometry.setAttribute('skinIndex', new THREE.BufferAttribute(skinIndex, 4));
    geometry.setAttribute('skinWeight', new THREE.BufferAttribute(skinWeight, 4, true));
    geometry.setIndex(new THREE.BufferAttribute(index, 1));
    const mesh = new THREE.SkinnedMesh(geometry, material);
    mesh.bindMode = THREE.DetachedBindMode;
    mesh.bind(skeleton, new THREE.Matrix4());
    mesh.frustumCulled = false;
    mesh.castShadow = parts.some((p) => p.mesh.castShadow);
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  // исходные детали больше не рисуются; узлы, которые сами были сетками, остаются костями
  for (const mesh of used) {
    if (own.has(mesh)) mesh.layers.disableAll();
    else mesh.removeFromParent();
    mesh.geometry.dispose();
  }
  return group;
}
