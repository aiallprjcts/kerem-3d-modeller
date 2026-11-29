// GLB araçlarının düğüm adlarını, boyutlarını ve doku kaynaklarını özetler.
// Kullanım: node inspect-vehicles.mjs [dosya.glb ...]
import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { Matrix4, Quaternion, Vector3 } from 'three';

const defaults = [
  'source/Mitsubishi_RVR_2026_ES_FWD.glb',
  'yeni araçlar/abandoned_car_-_bmw_e30_sedan.glb',
  'yeni araçlar/just_a_truck.glb',
  'yeni araçlar/skoda_yeti_2010.glb',
  'yeni araçlar/vaz-2101_1970-1980.glb',
  'yeni araçlar/chevrolet-kodiak-c70/source/Chevrolet_Kodiak_C70_HQ.glb',
  'yeni araçlar/volkswagen-crafter/source/crafter_custom.glb',
];
const files = process.argv.slice(2).length ? process.argv.slice(2) : defaults;

function readGlb(buffer) {
  const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  if (view.getUint32(0, true) !== 0x46546c67) throw new Error('GLB değil');
  let offset = 12, json;
  while (offset < buffer.byteLength) {
    const length = view.getUint32(offset, true);
    const type = view.getUint32(offset + 4, true);
    const chunk = buffer.subarray(offset + 8, offset + 8 + length);
    if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(chunk));
    offset += 8 + length;
  }
  return json;
}

for (const file of files) {
  const buffer = await readFile(file);
  const gltf = readGlb(buffer);
  console.log('\n=== ' + basename(file) + ' ===');
  console.log('boyut:', (buffer.byteLength / 1048576).toFixed(1) + ' MB',
    '| üretici:', gltf.asset?.generator, '| sürüm:', gltf.asset?.version);
  const images = gltf.images ?? [];
  const embedded = images.filter(image => image.bufferView !== undefined).length;
  console.log('doku:', images.length, '(gömülü:', embedded + ')',
    images.filter(image => image.uri).slice(0, 6).map(image => image.uri).join(', '));
  console.log('materyal:', (gltf.materials ?? []).map(material => material.name).slice(0, 40).join(', '));
  const accessors = gltf.accessors ?? [];
  const meshes = gltf.meshes ?? [];
  const nodes = gltf.nodes ?? [];
  const meshNodes = nodes.filter(node => node.mesh !== undefined);
  console.log('düğüm:', nodes.length, '| ağ:', meshes.length, '| örnek:', meshNodes.slice(0, 24).map(node => node.name).join(', '));
  const identity = new Matrix4();
  const overall = { min: new Vector3(Infinity, Infinity, Infinity), max: new Vector3(-Infinity, -Infinity, -Infinity) };
  const parts = [];
  const local = (node) => {
    const matrix = new Matrix4();
    if (node.matrix) return matrix.fromArray(node.matrix);
    const t = node.translation ?? [0, 0, 0];
    const r = node.rotation ?? [0, 0, 0, 1];
    const s = node.scale ?? [1, 1, 1];
    return matrix.compose(new Vector3(t[0], t[1], t[2]),
      new Quaternion(r[0], r[1], r[2], r[3]), new Vector3(s[0], s[1], s[2]));
  };
  const walk = (index, parent) => {
    const node = nodes[index];
    const world = parent.clone().multiply(local(node));
    if (node.mesh !== undefined) {
      const min = new Vector3(Infinity, Infinity, Infinity), max = new Vector3(-Infinity, -Infinity, -Infinity);
      for (const primitive of meshes[node.mesh].primitives ?? []) {
        const position = accessors[primitive.attributes.POSITION];
        if (!position?.min) continue;
        for (let corner = 0; corner < 8; corner++) {
          const point = new Vector3(
            corner & 1 ? position.max[0] : position.min[0],
            corner & 2 ? position.max[1] : position.min[1],
            corner & 4 ? position.max[2] : position.min[2],
          ).applyMatrix4(world);
          min.min(point); max.max(point);
        }
      }
      if (Number.isFinite(min.x)) {
        overall.min.min(min); overall.max.max(max);
        const size = max.clone().sub(min);
        parts.push({ name: meshes[node.mesh].name ?? node.name, size, center: min.clone().add(max).multiplyScalar(0.5) });
      }
    }
    for (const child of node.children ?? []) walk(child, world);
  };
  for (const root of gltf.scenes?.[gltf.scene ?? 0]?.nodes ?? nodes.map((_, index) => index)) {
    if (!nodes[root].parent) walk(root, identity.clone());
  }
  const size = overall.max.clone().sub(overall.min);
  const center = overall.min.clone().add(overall.max).multiplyScalar(0.5);
  console.log('sınır:', 'genişlik(x)=' + size.x.toFixed(2), 'yükseklik(y)=' + size.y.toFixed(2),
    'uzunluk(z)=' + size.z.toFixed(2), '| merkez:', center.toArray().map(value => value.toFixed(2)).join(','));
  const wheels = parts.filter(part => Math.abs(part.size.y - part.size.x) < 0.16 &&
      part.size.y > 0.25 && part.size.y < 1.3 && Math.abs(part.size.z - part.size.x) < 0.26)
    .sort((a, b) => a.center.z - b.center.z || a.center.x - b.center.x);
  if (wheels.length) console.log('tekerlek adayları:', wheels.map(wheel =>
    `${wheel.name}@(${wheel.center.x.toFixed(2)},${wheel.center.y.toFixed(2)},${wheel.center.z.toFixed(2)}) d=${wheel.size.x.toFixed(2)}`).join(' | '));
  console.log('ilk 40 parça:', parts.slice(0, 40).map(part => part.name).join(', '));
  const interesting = /door|hood|bonnet|trunk|tailgate|hatch|kap[ıi]|bagaj|wheel|tire|tyre|rim|lastik|jant|kaput/i;
  console.log('ilgili düğümler:', nodes.map(node => node.name).filter(name => name && interesting.test(name)).slice(0, 80).join(', '));
  console.log('ilgili ağlar:', meshes.map(mesh => mesh.name).filter(name => name && interesting.test(name)).slice(0, 80).join(', '));
}
