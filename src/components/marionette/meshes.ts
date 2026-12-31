import * as THREE from 'three';

type Slice = [offset: number, length: number];
type Entry = {
  scale: number;
  position: Slice;
  normal: Slice;
  color: Slice;
  index: Slice;
  skinIndex?: Slice;
  skinWeight?: Slice;
  fingers?: [number, number, number][][];
};

export type Meshes = {
  geometry: (name: string) => THREE.BufferGeometry;
  fingers: THREE.Vector3[][];
};

// Формат файла — в scripts/marionette-meshes.mjs: длина заголовка, JSON, массивы подряд
export async function loadMeshes(url: string): Promise<Meshes> {
  const response = await fetch(url);
  if (!response.ok || !response.body) throw new Error(`Не загрузились модели: ${response.status}`);
  const data = await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const headerSize = new DataView(data).getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, headerSize))) as Record<string, Entry>;
  const base = 4 + headerSize;

  const geometry = (name: string) => {
    const e = header[name];
    const g = new THREE.BufferGeometry();
    // позиции распаковываем во float: нормализованные int16 ломают расчёт границ у скелета
    const raw = new Int16Array(data, base + e.position[0], e.position[1]);
    const position = new Float32Array((raw.length / 4) * 3);
    for (let i = 0, k = 0; i < raw.length; i += 4) {
      position[k++] = (raw[i] / 32767) * e.scale;
      position[k++] = (raw[i + 1] / 32767) * e.scale;
      position[k++] = (raw[i + 2] / 32767) * e.scale;
    }
    g.setAttribute('position', new THREE.BufferAttribute(position, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(data, base + e.normal[0], e.normal[1]), 4, true));
    g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(data, base + e.color[0], e.color[1]), 4, true));
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(data, base + e.index[0], e.index[1]), 1));
    if (e.skinIndex && e.skinWeight) {
      g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(data, base + e.skinIndex[0], e.skinIndex[1]), 4));
      g.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(data, base + e.skinWeight[0], e.skinWeight[1]), 4, true));
    }
    return g;
  };
  const fingers = (header.hand.fingers ?? []).map((f) => f.map((p) => new THREE.Vector3(...p)));
  return { geometry, fingers };
}
