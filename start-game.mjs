import { createServer } from 'node:http';
import { createReadStream, existsSync, openSync, readSync, closeSync } from 'node:fs';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const files = new Map([
  ['/', ['drive.html', 'text/html']],
  ['/drive.mjs', ['drive.mjs', 'text/javascript']],
  ['/collision.mjs', ['collision.mjs', 'text/javascript']],
  ['/town-life.mjs', ['town-life.mjs', 'text/javascript']],
  ['/roads-realism.mjs', ['roads-realism.mjs', 'text/javascript']],
  ['/buildings-realism.mjs', ['buildings-realism.mjs', 'text/javascript']],
  ['/vehicle-catalog.mjs', ['vehicle-catalog.mjs', 'text/javascript']],
  ['/vehicle-specs.mjs', ['vehicle-specs.mjs', 'text/javascript']],
  ['/drivetrain-sim.mjs', ['drivetrain-sim.mjs', 'text/javascript']],
  ['/flight-fdm.mjs', ['flight-fdm.mjs', 'text/javascript']],
  ['/engine-worklet.js', ['engine-worklet.js', 'text/javascript']],
  ['/audio-sim.mjs', ['audio-sim.mjs', 'text/javascript']],
  ['/cockpit-fx.mjs', ['cockpit-fx.mjs', 'text/javascript']],
  ['/human-rig.mjs', ['human-rig.mjs', 'text/javascript']],
  ['/traffic-lights-system.mjs', ['traffic-lights-system.mjs', 'text/javascript']],
  ['/ai-traffic-sim.mjs', ['ai-traffic-sim.mjs', 'text/javascript']],
  ['/viewer', ['kaan-viewer.html', 'text/html']],
  ['/kepsut-satellite.jpg', ['source/kepsut-satellite.jpg', 'image/jpeg']],
  ['/kepsut-satellite.json', ['source/kepsut-satellite.json', 'application/json']],
  ['/three.mjs', ['node_modules/three/build/three.module.js', 'text/javascript']],
  ['/three.core.js', ['node_modules/three/build/three.core.js', 'text/javascript']],
  ['/GLTFLoader.js', ['node_modules/three/examples/jsm/loaders/GLTFLoader.js', 'text/javascript']],
  ['/utils/BufferGeometryUtils.js', ['node_modules/three/examples/jsm/utils/BufferGeometryUtils.js', 'text/javascript']],
  ['/utils/SkeletonUtils.js', ['node_modules/three/examples/jsm/utils/SkeletonUtils.js', 'text/javascript']],
  ['/RoomEnvironment.js', ['node_modules/three/examples/jsm/environments/RoomEnvironment.js', 'text/javascript']],
  ['/kasapzade.osm', ['kasapzade.osm', 'application/xml']],
  ['/vehicle.glb', ['source/Mitsubishi_RVR_2026_ES_FWD.glb', 'model/gltf-binary']],
  ['/vehicles/nissan-r34.glb', ['yeni araçlar/nissan-r34-brians-fast-furious-wwwvecarzcom (1)/source/brians_r34_from_2_fast_2_furious.glb', 'model/gltf-binary']],
  ['/vehicles/skoda-yeti.glb', ['yeni araçlar/skoda_yeti_2010.glb', 'model/gltf-binary']],
  ['/vehicles/vaz-2101.glb', ['yeni araçlar/vaz-2101_1970-1980.glb', 'model/gltf-binary']],
  ['/vehicles/vw-crafter.glb', ['yeni araçlar/volkswagen-crafter/source/crafter_custom.glb', 'model/gltf-binary']],
  ['/vehicles/kodiak-c70.glb', ['yeni araçlar/chevrolet-kodiak-c70/source/Chevrolet_Kodiak_C70_HQ.glb', 'model/gltf-binary']],
  ['/vehicles/bmw-e30.glb', ['yeni araçlar/abandoned_car_-_bmw_e30_sedan.glb', 'model/gltf-binary']],
  ['/vehicles/coffee-truck.glb', ['yeni araçlar/just_a_truck.glb', 'model/gltf-binary']],
  ['/vehicles/kaan.glb', ['yeni araçlar/source/TUSAS_MMU_KAAN_V5_Nete.glb', 'model/gltf-binary']],
  ['/park-sokak.glb', ['source/Park-Sokak.glb', 'model/gltf-binary']],
]);
function readGlbMeta(filePath) {
  let fd;
  try {
    fd = openSync(filePath, 'r');
    const hdr = Buffer.alloc(20);
    if (readSync(fd, hdr, 0, 20, 0) < 20) return {};
    if (hdr.toString('ascii', 0, 4) !== 'glTF') return {};
    const jsonLen = hdr.readUInt32LE(12);
    const jsonBuf = Buffer.alloc(jsonLen);
    readSync(fd, jsonBuf, 0, jsonLen, 20);
    const parsed = JSON.parse(jsonBuf.toString('utf8'));
    const ex = parsed.asset?.extras ?? {};
    return {
      title: ex.title ?? null,
      author: ex.author ?? null,
      license: ex.license ?? parsed.asset?.copyright ?? null,
      source: ex.source ?? null,
    };
  } catch {
    return {};
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
}

function buildCreditsPayload() {
  const models = [];
  for (const [route, [file, type]] of files.entries()) {
    if (type !== 'model/gltf-binary') continue;
    const fullPath = fileURLToPath(new URL(file, import.meta.url));
    if (!existsSync(fullPath)) continue;
    const meta = readGlbMeta(fullPath);
    models.push({
      route,
      file: basename(file),
      title: meta.title || basename(file, '.glb').replace(/[_-]+/g, ' '),
      author: meta.author || 'Belirtilmemiş (kaynak paketinden kontrol edilmeli)',
      license: meta.license || 'Gömülü lisans yok (kaynak sayfasından kontrol edilmeli)',
      source: meta.source || null,
      verified: Boolean(meta.license && /CC-BY|CC0|MIT|Apache/i.test(meta.license)),
    });
  }
  return {
    generatedAt: new Date().toISOString(),
    core: [
      { name: 'OpenStreetMap (Kepsut / Kasapzade)', license: 'ODbL 1.0', url: 'https://www.openstreetmap.org/copyright' },
      { name: 'Three.js 3B Motoru', license: 'MIT', url: 'https://threejs.org/' },
      { name: 'Kepsut Sürüşü Fizik, Uçuş, Ses & Trafik Modülleri', license: 'Özgün Proje Kodu', url: null },
    ],
    models,
  };
}

const server = createServer((request, response) => {
  const cleanUrl = request.url.split('?', 1)[0];
  if (cleanUrl === '/credits.json') {
    const body = JSON.stringify(buildCreditsPayload());
    response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    response.end(body);
    return;
  }
  const entry = files.get(cleanUrl);
  if (!entry) { response.writeHead(404).end(); return; }
  const [file, type] = entry;
  const path = fileURLToPath(new URL(file, import.meta.url));
  if (!existsSync(path)) { response.writeHead(404).end(); return; }
  response.writeHead(200, { 'Content-Type': type });
  createReadStream(path).pipe(response);
});
server.listen(Number(process.env.KEPSUT_PORT ?? 4173), '127.0.0.1',
  () => console.log('http://127.0.0.1:' + server.address().port));
