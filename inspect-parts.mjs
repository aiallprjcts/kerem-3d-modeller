// Her GLB için düğüm yolu, materyal ve dünya uzayı sınırlarını satır satır yazar.
// Kullanım: node inspect-parts.mjs dosya.glb [dosya.glb ...] > parcalar.txt
import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { Matrix4, Quaternion, Vector3 } from 'three';

function readGlb(buffer) {
  const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  let offset = 12, json;
  while (offset < buffer.byteLength) {
    const length = view.getUint32(offset, true);
    const type = view.getUint32(offset + 4, true);
    if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(buffer.subarray(offset + 8, offset + 8 + length)));
    offset += 8 + length;
  }
  return json;
}
for (const file of process.argv.slice(2)) {
  const gltf = readGlb(await readFile(file));
  console.log(`# ${basename(file)}`);
  const nodes = gltf.nodes ?? [], meshes = gltf.meshes ?? [], accessors = gltf.accessors ?? [];
  const materials = gltf.materials ?? [];
  const local = (node) => {
    const matrix = new Matrix4();
    if (node.matrix) return matrix.fromArray(node.matrix);
    const t = node.translation ?? [0, 0, 0], r = node.rotation ?? [0, 0, 0, 1], s = node.scale ?? [1, 1, 1];
    return matrix.compose(new Vector3(...t), new Quaternion(...r), new Vector3(...s));
  };
  const walk = (index, parent, path) => {
    const node = nodes[index];
    const world = parent.clone().multiply(local(node));
    const here = path + '/' + (node.name ?? '(' + index + ')');
    if (node.mesh !== undefined) {
      const min = new Vector3(Infinity, Infinity, Infinity), max = new Vector3(-Infinity, -Infinity, -Infinity);
      const mats = new Set();
      for (const primitive of meshes[node.mesh].primitives ?? []) {
        const position = accessors[primitive.attributes.POSITION];
        if (primitive.material !== undefined) mats.add(materials[primitive.material]?.name ?? primitive.material);
        if (!position?.min) continue;
        for (let corner = 0; corner < 8; corner++) {
          const point = new Vector3(corner & 1 ? position.max[0] : position.min[0],
            corner & 2 ? position.max[1] : position.min[1],
            corner & 4 ? position.max[2] : position.min[2]).applyMatrix4(world);
          min.min(point); max.max(point);
        }
      }
      const size = max.clone().sub(min), center = min.clone().add(max).multiplyScalar(0.5);
      console.log([here, meshes[node.mesh].name ?? '', [...mats].join('+'),
        center.toArray().map(v => v.toFixed(3)).join(','),
        size.toArray().map(v => v.toFixed(3)).join(',')].join('\t'));
    }
    for (const child of node.children ?? []) walk(child, world, here);
  };
  for (const root of gltf.scenes?.[gltf.scene ?? 0]?.nodes ?? []) walk(root, new Matrix4(), '');
}
