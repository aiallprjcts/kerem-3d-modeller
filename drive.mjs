import * as T from 'three';
import { GLTFLoader } from '/GLTFLoader.js';
import { RoomEnvironment } from '/RoomEnvironment.js';
import { mergeGeometries } from '/utils/BufferGeometryUtils.js';
import { person, streetLife } from '/town-life.mjs';
import { VEHICLES, SCENERY, vehicleById, prepareVehicle, prepareScenery } from '/vehicle-catalog.mjs';
import { getVehicleSpec } from '/vehicle-specs.mjs';
import { createVehicleSim, resolveRigidVehicleCollision } from '/drivetrain-sim.mjs';
import { createKaanFlightSim } from '/flight-fdm.mjs';
import { createSimAudio } from '/audio-sim.mjs';
import { createVehicleLighting, createDynamicCluster, createRearMirror } from '/cockpit-fx.mjs';
import { createHumanRig } from '/human-rig.mjs';
import { createTrafficLightNetwork } from '/traffic-lights-system.mjs';
import { createAITrafficController } from '/ai-traffic-sim.mjs';
import { ROAD_SPECS, addSatelliteGround, buildRealisticRoads } from '/roads-realism.mjs';
import { createRoofTexture, createPharmacySign, createCivicSign, addRoofSolarHeater } from '/buildings-realism.mjs';
import { createBuildingIndex, obbIntersectsCircle, obbIntersectsOBB, obbCorners, resolveVehicleStep } from '/collision.mjs';

const status = document.querySelector('#mission');
const speedLabel = document.querySelector('#speed');
const cameraLabel = document.querySelector('#camera');
const destination = document.querySelector('#destination');
const interaction = document.querySelector('#interaction');
const audio = createSimAudio(document.querySelector('#audio'));
const locationOptions = new URLSearchParams(location.search);
const courtyardMode = locationOptions.get('alan') === 'koop';
if (courtyardMode) {
  document.querySelector('#location').textContent = 'Kepsut Koop · Fotoğraf referanslı avlu';
  const route = document.querySelector('#route');
  route.href = '/?donus=koop';
  route.textContent = 'Kasapzade sürüşüne dön';
}
const keys = new Set();
const cameras = ['Takip kamerası', 'Kokpit', 'Geri görüş'];
let mode = 0;
let viewYaw = 0, viewPitch = 0;
let reset = () => { };
let enterCourtyard = () => { };
let vehicleAction = () => { };
let footAction = () => { };
let onFoot = () => false;
function switchCamera() {
  viewYaw = viewPitch = 0;
  if (onFoot()) { footAction('KeyC'); return; }
  mode = (mode + 1) % cameras.length;
  cameraLabel.textContent = cameras[mode];
}
document.querySelector('#mode').onclick = switchCamera;
const controls = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown',
  'ArrowLeft', 'ArrowRight', 'Space', 'ShiftLeft', 'ShiftRight', 'ControlLeft',
  'KeyC', 'KeyR', 'KeyE', 'KeyF', 'KeyG', 'KeyH', 'KeyL'];
addEventListener('keydown', event => {
  if (!document.querySelector('#garage').hidden) return;
  if (!controls.includes(event.code) || event.target instanceof HTMLButtonElement && event.code === 'Space') return;
  event.preventDefault();
  keys.add(event.code);
  if (!event.repeat && event.code === 'KeyC') switchCamera();
  if (!event.repeat && event.code === 'ControlLeft' && onFoot()) footAction('KeyC');
  if (!event.repeat && event.code === 'Space' && onFoot()) footAction('Space');
  if (!event.repeat && event.code === 'KeyR') reset();
  if (!event.repeat && event.code === 'KeyE') {
    if (onFoot()) footAction('KeyE');
    else enterCourtyard();
  }
  if (!event.repeat && ['KeyF', 'KeyG', 'KeyH'].includes(event.code)) vehicleAction(event.code);
});
addEventListener('keyup', event => keys.delete(event.code));
addEventListener('blur', () => keys.clear());

const set = (x, z) => new T.Vector2(x, z);
const box = (width, height, depth, x, y, z, angle = 0) =>
  new T.BoxGeometry(width, height, depth).rotateY(angle).translate(x, y, z);
function inside(point, polygon) {
  let result = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i], b = polygon[j];
    if ((a.y > point.y) !== (b.y > point.y) &&
      point.x < (b.x - a.x) * (point.y - a.y) / (b.y - a.y) + a.x) result = !result;
  }
  return result;
}
function placeSign(scene, title, subtitle, point, angle, width) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 192;
  const ink = canvas.getContext('2d');
  ink.fillStyle = '#202a2d';
  ink.fillRect(0, 0, 1024, 192);
  ink.fillStyle = '#e9e6dd';
  ink.textAlign = 'center';
  ink.font = '700 45px sans-serif';
  ink.fillText(title, 512, 70, 940);
  ink.font = '700 56px sans-serif';
  ink.fillText(subtitle, 512, 143, 940);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  const sign = new T.Mesh(new T.PlaneGeometry(width, width * 0.1875),
    new T.MeshBasicMaterial({ map: texture }));
  sign.position.set(point.x, 2.3, point.y);
  sign.rotation.y = angle;
  scene.add(sign);
}
const latitude = 39.68605;
const longitude = 28.15718;
const longitudeScale = 111320 * Math.cos(latitude * Math.PI / 180);
const koopPin = set((28.157732 - longitude) * longitudeScale, (latitude - 39.687867) * 111320);
const palette = [0xe0c8a2, 0xc3a486, 0xe4d9c3, 0xb9a38d, 0xd6b291];

function parseMap(xml) {
  const nodes = new Map();
  const poiNodes = [];
  for (const node of xml.querySelectorAll('node')) {
    const pt = set(
      (Number(node.getAttribute('lon')) - longitude) * longitudeScale,
      (latitude - Number(node.getAttribute('lat'))) * 111320,
    );
    nodes.set(node.id, pt);
    const tagEls = node.querySelectorAll('tag');
    if (tagEls.length) {
      const tags = Object.fromEntries([...tagEls].map(tag => [tag.getAttribute('k'), tag.getAttribute('v')]));
      if (tags.name || tags.amenity) poiNodes.push({ id: Number(node.id), point: pt, tags });


    }
  }
  const ways = [...xml.querySelectorAll('way')].map(way => ({
    id: Number(way.id),
    tags: Object.fromEntries([...way.querySelectorAll('tag')].map(tag =>
      [tag.getAttribute('k'), tag.getAttribute('v')])),
    points: [...way.querySelectorAll('nd')].map(nd => nodes.get(nd.getAttribute('ref'))),
  })).filter(way => way.points.length >= 2 && way.points.every(Boolean));
  ways.poiNodes = poiNodes;
  return ways;
}

function makeWorld(scene, ways, satTexture, satMeta) {
  const batches = new Map();
  const buildings = [];
  const segments = [];
  const roadGraph = new Map();
  const streetSections = [];
  const landmarks = [];
  const eveningWindows = [];
  const panes = [0x40545a, 0x495c67, 0x61777a, 0x51585f, 0x526657, 0x686565];
  function add(color, geometry) {
    if (!batches.has(color)) batches.set(color, []);
    if (geometry.index) {
      batches.get(color).push(geometry.toNonIndexed());
      geometry.dispose();
    } else {
      batches.get(color).push(geometry);


    }
  }
  addSatelliteGround(scene, satTexture, satMeta);
  for (const { tags, points, id } of ways) {
    const spec = ROAD_SPECS[tags.highway];
    const width = spec?.width;
    if (width) {
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1], b = points[i], length = a.distanceTo(b);
        if (length < 0.1) continue;
        const middle = a.clone().lerp(b, 0.5);
        const angle = Math.atan2(b.x - a.x, b.y - a.y);
        const axis = b.clone().sub(a).normalize();
        streetSections.push({ a, axis, length, name: tags.name ?? tags.ref ?? '', width, surface: spec.surface });
        if (tags.highway !== 'track') {
          if (!roadGraph.has(a)) roadGraph.set(a, []);
          if (!roadGraph.has(b)) roadGraph.set(b, []);
          roadGraph.get(a).push([b, length]);
          roadGraph.get(b).push([a, length]);
        }
        if (tags.highway === 'residential' && length > 15) {
          segments.push({ length, middle, axis, angle, width, a, b });
        }
      }
    }
    if (!tags.building || points.length < 4 || points[0] !== points.at(-1)) continue;
    const polygon = points.slice(0, -1);
    const center = polygon.reduce((sum, point) => sum.add(point), set(0, 0)).divideScalar(polygon.length);
    const shape = new T.Shape(polygon.map(point => set(point.x, -point.y)));
    const youth = id === 1409351788;
    const post = tags.amenity === 'post_office' && tags.operator === 'PTT';
    const levels = youth ? 1 : Math.max(1, Math.min(8, Number(tags['building:levels']) || 1 + id % 3));
    const height = levels * 2.9;
    if (youth || post) {
      landmarks.push({ point: center, label: youth ? 'Gençlik Merkezi' : 'PTT' });
      const frontage = polygon.map((a, i) => [a, polygon[(i + 1) % polygon.length]])
        .filter(([a, b]) => a.distanceTo(b) > 5)
        .sort(([a, b], [c, d]) => a.clone().lerp(b, 0.5).distanceToSquared(koopPin) -
          c.clone().lerp(d, 0.5).distanceToSquared(koopPin))[0];
      if (frontage) {
        const [a, b] = frontage;
        const front = a.clone().lerp(b, 0.5);
        const normal = set(b.y - a.y, a.x - b.x).normalize();
        if (normal.dot(center.clone().sub(front)) > 0) normal.negate();
        placeSign(scene, youth ? 'KEPSUT BELEDİYESİ' : 'KEPSUT', youth ? 'ŞEHİT EREN BÜLBÜL GENÇLİK MERKEZİ' : 'PTT',
          front.addScaledVector(normal, 0.17), Math.atan2(normal.x, normal.y), youth ? 4.85 : 2.7);
      }
    } else if (tags.name && (tags.amenity || tags.building === 'yes' || tags.office)) {
      const name = tags.name;
      landmarks.push({ point: center, label: name });
      const frontage = polygon.map((a, i) => [a, polygon[(i + 1) % polygon.length]])
        .filter(([a, b]) => a.distanceTo(b) > 4)[0];
      if (frontage) {
        const [a, b] = frontage;
        const front = a.clone().lerp(b, 0.5);
        const normal = set(b.y - a.y, a.x - b.x).normalize();
        if (normal.dot(center.clone().sub(front)) > 0) normal.negate();
        const signPos = front.addScaledVector(normal, 0.22);
        const signAngle = Math.atan2(normal.x, normal.y);
        if (/eczane/i.test(name)) {
          createPharmacySign(scene, name, { x: signPos.x, y: 1.8, z: signPos.y }, signAngle);
        } else if (/hastane|kaymakamlık|emniyet|jandarma|okul|belediye|müdürlüğü/i.test(name)) {
          createCivicSign(scene, 'T.C. BALIKESİR KEPSUT', name.toUpperCase(),
            { x: signPos.x, y: 1.6, z: signPos.y }, signAngle, Math.min(5.0, a.distanceTo(b) * 0.8));
        }
      }
    }
    // Bazı çatılara tipik güneş enerjili su ısıtıcı ekle
    if (id % 5 === 0 && polygon.length >= 4 && center.length() < 220) {
      addRoofSolarHeater(scene, { x: center.x, y: height + 0.05, z: center.y }, (id % 4) * Math.PI / 2);
    }
    add(youth ? 0xe4e2dc : palette[id % palette.length], new T.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false })
      .rotateX(-Math.PI / 2));
    const roofColor = youth ? 0x353c42 : id % 4 ? 0x865141 : 0x616365;
    if (polygon.length === 4 && inside(center, polygon) && id % 4 !== 0) {
      const roofPoints = polygon.map(point => center.clone().lerp(point, 1.045));
      const top = height + Math.min(2.1, Math.min(...polygon.map((point, index) =>
        point.distanceTo(polygon[(index + 1) % 4]))) * 0.19);
      const roof = new T.BufferGeometry();
      const vertices = roofPoints.flatMap((a, index) => {
        const b = roofPoints[(index + 1) % 4];
        return [a.x, height + 0.025, a.y, center.x, top, center.y, b.x, height + 0.025, b.y];
      });
      const winding = (roofPoints[1].x - roofPoints[0].x) * (center.y - roofPoints[0].y) -
        (roofPoints[1].y - roofPoints[0].y) * (center.x - roofPoints[0].x);
      if (winding < 0) {
        for (let i = 0; i < vertices.length; i += 9) {
          for (let j = 0; j < 3; j++) [vertices[i + j], vertices[i + 6 + j]] = [vertices[i + 6 + j], vertices[i + j]];
        }
      }
      roof.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
      roof.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(24), 2));
      roof.computeVertexNormals();
      add(roofColor, roof);
    } else {
      add(roofColor, new T.ShapeGeometry(shape).rotateX(-Math.PI / 2).translate(0, height + 0.018, 0));
    }
    buildings.push({ polygon, center, radius: Math.max(...polygon.map(point => point.distanceTo(center))) });
    if (center.length() > 155 && !youth && center.distanceTo(koopPin) > 65) continue;
    for (let i = 0; i < polygon.length; i++) {
      const a = polygon[i], b = polygon[(i + 1) % polygon.length], length = a.distanceTo(b);
      const count = Math.floor(length / (2.45 + id % 5 * 0.19));
      if (!count) continue;
      const angle = Math.atan2(a.y - b.y, b.x - a.x);
      for (let j = 0; j < count; j++) {
        const point = a.clone().lerp(b, (j + 0.5) / count);
        for (let level = 0; level < levels; level++) {
          const y = level * 2.9 + 1.55;
          const shop = level === 0 && tags.building === 'commercial';
          const width = shop ? 1.83 : 0.92 + id % 4 * 0.12;
          const pane = shop ? 1.9 : 0.96 + id % 3 * 0.17;
          add(youth ? 0xa2a6a7 : 0xe5ddd0, box(width + 0.14, pane + 0.16, 0.16, point.x, y, point.y, angle));
          add(panes[(id + level * 3 + j * 7 + i) % panes.length], box(width, pane, 0.22, point.x, y, point.y, angle));
          if ((id + j + level) % 4 === 0) add(0xada397, box(0.055, pane, 0.24, point.x, y, point.y, angle));
          if (level && id % 5 === 0 && j % 2 === 0) add(0xc4b49d, box(width + 0.52, 0.25, 0.64, point.x, y - pane / 2 - 0.13, point.y, angle));
          add(0xb6aca0, box(width + 0.19, 0.07, 0.27, point.x, y - pane / 2, point.y, angle));
        }
      }


    }
  }
  const buildingIndex = createBuildingIndex(buildings);
  const blocked = (point, radius = 0) => buildingIndex.pointBlocked(point.x, point.y, radius);
  const obbBlocked = (cx, cy, h, hl, hw) => buildingIndex.obbBlocked(cx, cy, h, hl, hw);
  const ordered = segments.sort((a, b) => a.middle.lengthSq() - b.middle.lengthSq());
  let park;
  for (const segment of ordered) {
    const { middle, axis } = segment;
    const across = set(axis.y, -axis.x);
    const target = middle.clone().addScaledVector(across, 1.4);
    const spawn = middle.clone().addScaledVector(across, -1.05).addScaledVector(axis, 6.8);
    if ([-3, 0, 3].some(d => [-1.2, 0, 1.2].some(w =>
      blocked(target.clone().addScaledVector(axis, d).addScaledVector(across, w))))) continue;
    park = { ...segment, across, target, spawn };
    break;
  }
  if (!park) throw new Error('Park alanı bulunamadı.');
  const reachable = new Set([park.a]);
  const pending = [park.a];
  for (const node of pending) {
    for (const [neighbor] of roadGraph.get(node) ?? []) {
      if (!reachable.has(neighbor)) {
        reachable.add(neighbor);
        pending.push(neighbor);
      }


    }
  }
  let access;
  for (const a of reachable) {
    for (const [b, length] of roadGraph.get(a)) {
      if (length < 4) continue;
      const axis = b.clone().sub(a).divideScalar(length);
      const offset = T.MathUtils.clamp(koopPin.clone().sub(a).dot(axis), 1, length - 1);
      const point = a.clone().addScaledVector(axis, offset);
      const distance = point.distanceToSquared(koopPin);
      if (!access || distance < access.distance) access = { point, axis, distance, a, b };


    }
  }
  if (access) {
    const ring = new T.RingGeometry(2.25, 2.5, 40).rotateX(-Math.PI / 2);
    add(0x55dbc5, ring.translate(access.point.x, 0.067, access.point.y));
    const light = new T.Mesh(new T.CylinderGeometry(0.10, 0.32, 3.0, 8),
      new T.MeshBasicMaterial({ color: 0x55dbc5, transparent: true, opacity: 0.40, depthWrite: false }));
    light.position.set(access.point.x, 1.5, access.point.y);
    scene.add(light);
  }
  for (const sign of [-1, 1]) {
    const edge = park.target.clone().addScaledVector(park.across, sign * 1.2);
    add(0xfad381, box(0.10, 0.025, 6.1, edge.x, 0.042, edge.y, park.angle));
    const end = park.target.clone().addScaledVector(park.axis, sign * 3);
    add(0xfad381, box(2.4, 0.025, 0.10, end.x, 0.042, end.y, park.angle));
    const curb = park.middle.clone().addScaledVector(park.across, sign * (park.width / 2 + 0.16));
    const sidewalk = curb.clone().addScaledVector(park.across, sign * 0.5);
    const length = Math.min(park.length - 1.2, 22);
    // The area's reported paving repairs inform this representative streetscape.
    add(0xb6ac99, box(0.22, 0.13, length, curb.x, 0.065, curb.y, park.angle));
    add(0x9d9689, box(0.85, 0.10, length, sidewalk.x, 0.05, sidewalk.y, park.angle));
    for (let d = -length / 2 + 0.2; d < length / 2 - 0.2; d += 0.36) {
      const joint = sidewalk.clone().addScaledVector(park.axis, d);
      add(0x898377, box(0.82, 0.004, 0.016, joint.x, 0.102, joint.y, park.angle));


    }
  }
  // OSM nokta (node) tabanlı 7 Eczane ve 2 Akaryakıt İstasyonunu sahneye yerleştir
  for (const poi of ways.poiNodes ?? []) {
    const { point, tags } = poi;
    if (point.length() > 480) continue;
    if (tags.amenity === 'pharmacy' || /eczane/i.test(tags.name ?? '')) {
      const label = tags.name || 'Eczane';
      landmarks.push({ point, label });
      createPharmacySign(scene, label, { x: point.x, y: 2.1, z: point.y }, 0);
    } else if (tags.amenity === 'fuel') {
      const label = tags.name || 'Akaryakıt';
      landmarks.push({ point, label });
      createCivicSign(scene, 'KEPSUT AKARYAKIT', label.toUpperCase(), { x: point.x, y: 2.6, z: point.y }, 0, 3.8);


    }
  }
  // Ufukta Kepsut'u çevreleyen Çataldağ (kuzey) ve Alaçam Dağları (güneydoğu) silüeti
  const ridgeGeo = new T.BufferGeometry();
  const ridgeVerts = [];
  const ridgeSegs = 48;
  const ridgeR = 680;
  for (let i = 0; i < ridgeSegs; i++) {
    const a0 = (i / ridgeSegs) * Math.PI * 2;
    const a1 = ((i + 1) / ridgeSegs) * Math.PI * 2;
    const h0 = 28 + Math.max(0, -Math.cos(a0)) * 54 + Math.max(0, Math.sin(a0 - 0.6)) * 32 + Math.sin(a0 * 7) * 9;
    const h1 = 28 + Math.max(0, -Math.cos(a1)) * 54 + Math.max(0, Math.sin(a1 - 0.6)) * 32 + Math.sin(a1 * 7) * 9;
    const x0 = Math.sin(a0) * ridgeR, z0 = Math.cos(a0) * ridgeR;
    const x1 = Math.sin(a1) * ridgeR, z1 = Math.cos(a1) * ridgeR;
    ridgeVerts.push(x0, -2, z0, x1, -2, z1, x1, h1, z1, x0, -2, z0, x1, h1, z1, x0, h0, z0);
  }
  ridgeGeo.setAttribute('position', new T.Float32BufferAttribute(ridgeVerts, 3));
  ridgeGeo.computeVertexNormals();
  scene.add(new T.Mesh(ridgeGeo, new T.MeshStandardMaterial({ color: 0x6f8074, roughness: 1, side: T.DoubleSide })));

  const roofTex = createRoofTexture();
  const roadExtras = buildRealisticRoads(scene, ways, blocked, park);
  if (roadExtras?.lampMaterial) eveningWindows.push(roadExtras.lampMaterial);
  for (const [color, geometries] of batches) {
    const geometry = mergeGeometries(geometries);
    const isRoof = color === 0x865141;
    const material = new T.MeshStandardMaterial({
      color: isRoof ? 0xffffff : color,
      map: isRoof ? roofTex : null,
      roughness: 0.9,
    });
    if ([panes[2], panes[5]].includes(color)) { material.emissive.setHex(0xffb866); material.emissiveIntensity = 0; eveningWindows.push(material); }
    const mesh = new T.Mesh(geometry, material);
    mesh.receiveShadow = true;
    mesh.castShadow = color !== 0x865141 && color !== 0xfad381;
    scene.add(mesh);
    for (const item of geometries) item.dispose();
  }
  const footpaths = [];
  const near = access?.point ?? park.middle;
  const local = [...segments].sort((a, b) =>
    Math.min(a.middle.distanceToSquared(park.middle), a.middle.distanceToSquared(near)) -
    Math.min(b.middle.distanceToSquared(park.middle), b.middle.distanceToSquared(near)));
  for (const segment of local.slice(0, 30)) {
    const side = set(segment.axis.y, -segment.axis.x);
    for (const sign of [-1, 1]) {
      const shift = sign * (segment.width / 2 + 0.4);
      const a = segment.a.clone().addScaledVector(side, shift).addScaledVector(segment.axis, 2);
      const b = segment.b.clone().addScaledVector(side, shift).addScaledVector(segment.axis, -2);
      if ([0, 0.25, 0.5, 0.75, 1].every(t => !blocked(a.clone().lerp(b, t)))) {
        footpaths.push([a, b]);
      }
    }
    if (footpaths.length >= 14) break;
  }
  return { blocked, obbBlocked, park, access, roads: roadGraph, footpaths, streetSections, landmarks, eveningWindows, reachable, buildings };
}

function makeCourtyard(scene, courtyard) {
  scene.add(courtyard);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const brush = canvas.getContext('2d');
  brush.fillStyle = '#555856';
  brush.fillRect(0, 0, 128, 128);
  for (let row = 0; row < 4; row++) {
    for (let column = -1; column < 3; column++) {
      const gray = 110 + (row * 11 + (column + 2) % 2 * 7) % 26;
      brush.fillStyle = `rgb(${gray}, ${gray + 2}, ${gray + 2})`;
      brush.fillRect(column * 64 + (row % 2) * 32 + 1, row * 32 + 1, 62, 30);


    }
  }
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.repeat.set(23 / 0.42, 31 / 0.42);
  texture.anisotropy = 8;
  const paving = new T.Mesh(new T.PlaneGeometry(23, 31), new T.MeshStandardMaterial({
    map: texture, roughness: 0.72,
  }));
  paving.rotation.x = -Math.PI / 2;
  paving.position.set(0, 0.001, 6);
  scene.add(paving);
  const blocked = (point, radius = 0) => (
    Math.abs(point.x) > 11.4 - radius || point.y < -8.9 + radius || point.y > 21.4 - radius ||
    point.x >= -6.45 - radius && point.x <= -1.95 + radius && point.y >= -4.175 - radius && point.y <= -1.625 + radius ||
    point.x >= -6.4 - radius && point.x <= 6.4 + radius && point.y <= -6.12 + radius
  );
  const obbBlocked = (cx, cy, h, hl, hw) => {
    const corners = obbCorners(cx, cy, h, hl, hw);
    if (blocked({ x: cx, y: cy })) return true;
    for (const c of corners) if (blocked(c)) return true;
    // Gişe köşeleri araç OBB içine giriyor mu kontrol et
    for (const gx of [-6.45, -1.95]) {
      for (const gy of [-4.175, -1.625]) {
        const dx = gx - cx, dy = gy - cy;
        const fx = Math.sin(h), fy = Math.cos(h), sx = fy, sy = -fx;
        if (Math.abs(dx * fx + dy * fy) <= hl && Math.abs(dx * sx + dy * sy) <= hw) return true;
      }
    }
    return false;
  };
  return { blocked, obbBlocked, start: { spawn: set(1.5, 9.5), angle: Math.PI } };
}

async function run() {
  const scene = new T.Scene();
  scene.background = new T.Color(0xc3d2d8);
  scene.fog = new T.FogExp2(0xc3d2d8, 0.004);
  const skyLight = new T.HemisphereLight(0xd9e8ff, 0x807663, 1.55);
  scene.add(skyLight);
  const sun = new T.DirectionalLight(0xffe2be, 2.45);
  sun.position.set(-55, 48, -28);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.near = 5;
  sun.shadow.camera.far = 220;
  sun.shadow.camera.left = -90;
  sun.shadow.camera.right = 90;
  sun.shadow.camera.top = 90;
  sun.shadow.camera.bottom = -90;
  sun.shadow.bias = -0.0012;
  scene.add(sun);
  scene.add(sun.target);
  const camera = new T.PerspectiveCamera(62, innerWidth / innerHeight, 0.04, 850);
  const renderer = new T.WebGLRenderer({ antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.toneMapping = T.ACESFilmicToneMapping;
  // ---- Güç ve ısı yönetimi ------------------------------------------------
  // Dizüstü bilgisayarlarda ısınma/şarj tüketiminin ana nedenleri: (1) kare hızının
  // sınırsız olması (144 Hz panelde saniyede 144 kare), (2) yüksek çözünürlük ölçeği
  // (HiDPI ekranda 1.5 kat ölçek = 2.25 kat fazla piksel). Varsayılan: 60 kare/sn
  // sınırı ve 1.0 piksel ölçeği; kare süresi 26 ms'yi aşarsa ölçek kademeli düşer.
  // ?fps=0 sınırsız, ?fps=120 başka sınır, ?olcek=1.5 sabit (otomatik düşmeyen) ölçek.
  const fpsOption = locationOptions.get('fps');
  let ecoMode = locationOptions.get('serin') === '1';
  let frameBudget = fpsOption === '0' ? 0
    : 1000 / Math.min(144, Math.max(24, Number(fpsOption) || (ecoMode ? 45 : 60)));
  const scaleOption = Number(locationOptions.get('olcek'));
  let baseRatio = Math.min(devicePixelRatio, scaleOption > 0 ? Math.min(scaleOption, 2) : (ecoMode ? 0.8 : 1));
  const ratioSteps = [1, 0.85, 0.75, 0.62];
  const autoScale = !(scaleOption > 0);
  const quality = { level: 0, frameMs: 0 };
  function applyQuality() {
    renderer.setPixelRatio(Math.max(0.5, baseRatio * ratioSteps[quality.level]));
    renderer.setSize(innerWidth, innerHeight);
  }
  applyQuality();
  const ecoBtn = document.querySelector('#eco-mode');
  if (ecoBtn) {
    ecoBtn.setAttribute('aria-pressed', String(ecoMode));
    ecoBtn.onclick = () => {
      ecoMode = !ecoMode;
      frameBudget = ecoMode ? 1000 / 45 : (fpsOption === '0' ? 0 : 1000 / (Number(fpsOption) || 60));
      baseRatio = Math.min(devicePixelRatio, ecoMode ? 0.8 : 1);
      renderer.shadowMap.enabled = !ecoMode;
      applyQuality();
      ecoBtn.setAttribute('aria-pressed', String(ecoMode));
      ecoBtn.textContent = ecoMode ? 'Serin mod: Açık' : 'Serin mod';
    };
  }
  // Dinamik Emeği Geçenler & Lisanslar penceresi (/credits.json canlı taraması)
  const creditsBox = document.querySelector('#credits');
  const creditsBody = document.querySelector('#credits-body');
  const creditsOpen = document.querySelector('#credits-open');
  const creditsClose = document.querySelector('#credits-close');
  async function refreshCredits() {
    if (!creditsBody) return;
    creditsBody.textContent = 'Modeller taranıyor…';
    try {
      const data = await fetch('/credits.json').then(r => r.json());
      const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
      const coreRows = (data.core ?? []).map(item =>
        `<li><strong>${esc(item.name)}</strong> — <span style="color:#86efac">${esc(item.license)}</span>${item.url ? ` · <a href="${esc(item.url)}" target="_blank" rel="noopener">Kaynak</a>` : ''}</li>`
      ).join('');
      const modelRows = (data.models ?? []).map(m => {
        const badge = m.verified
          ? '<span style="background:#14532d;color:#86efac;padding:1px 6px;border-radius:4px;font-size:11px">Doğrulandı</span>'
          : '<span style="background:#713f12;color:#fde047;padding:1px 6px;border-radius:4px;font-size:11px">Kontrol Gerekli</span>';
        return `<li style="margin-bottom:6px">${badge} <strong>${esc(m.title)}</strong> <code style="opacity:.7">(${esc(m.file)})</code><br><span style="color:#cbd5e1">Lisans: ${esc(m.license)} · Yapımcı: ${esc(m.author)}</span></li>`;
      }).join('');
      creditsBody.innerHTML = `<h3 style="margin:6px 0;font-size:14px;color:#f9dba0">Harita & Motor</h3><ul style="padding-left:18px;margin:4px 0 12px">${coreRows}</ul>` +
        `<h3 style="margin:6px 0;font-size:14px;color:#f9dba0">3B Modeller (${data.models?.length ?? 0} dosya)</h3><ul style="padding-left:18px;margin:4px 0">${modelRows}</ul>`;
    } catch {
      creditsBody.textContent = 'Lisans listesi okunamadı.';
    }
  }
  if (creditsOpen && creditsBox) {
    creditsOpen.onclick = () => { creditsBox.hidden = false; refreshCredits(); };
  }
  if (creditsClose && creditsBox) {
    creditsClose.onclick = () => { creditsBox.hidden = true; };
  }
  const reflections = new T.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  scene.environment = reflections.fromScene(room, 0.04).texture;
  scene.environmentIntensity = 0.65;
  room.dispose();
  reflections.dispose();
  document.body.append(renderer.domElement);
  const surface = renderer.domElement;
  surface.style.touchAction = 'none';
  let drag = null;
  surface.addEventListener('pointerdown', event => {
    if (event.button !== 0 || drag || !document.querySelector('#garage').hidden) return;
    surface.setPointerCapture(event.pointerId);
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
  });
  surface.addEventListener('pointermove', event => {
    if (event.pointerId !== drag?.id) return;
    viewYaw -= (event.clientX - drag.x) * 0.006;
    viewPitch = T.MathUtils.clamp(viewPitch + (event.clientY - drag.y) * 0.005, -0.25, 0.9);
    drag.x = event.clientX;
    drag.y = event.clientY;
  });
  surface.addEventListener('lostpointercapture', () => { drag = null; });
  function size() {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  }
  addEventListener('resize', size);
  size();
  const loader = new GLTFLoader();
  const textureLoader = new T.TextureLoader();
  const storageKey = 'kepsut.garage.v1';
  let storedSettings = null;
  try { storedSettings = JSON.parse(localStorage.getItem(storageKey)); } catch { }
  let vehicleConfig = vehicleById(storedSettings?.vehicle);
  const loadSatellite = () => Promise.all([
    textureLoader.loadAsync('/kepsut-satellite.jpg').catch(() => null),
    fetch('/kepsut-satellite.json').then(r => r.ok ? r.json() : null).catch(() => null),
  ]);
  const loadVehicle = () => loader.loadAsync(vehicleConfig.url).catch(async error => {
    if (vehicleConfig.id === VEHICLES[0].id) throw error;
    vehicleConfig = VEHICLES[0];
    return loader.loadAsync(vehicleConfig.url);
  });
  const [map, gltf, satAssets] = await Promise.all([
    courtyardMode ? loader.loadAsync('/park-sokak.glb') :
      fetch('/kasapzade.osm').then(response => response.text()),
    loadVehicle(),
    courtyardMode ? Promise.resolve([null, null]) : loadSatellite(),
  ]);
  const [satTexture, satMeta] = satAssets;
  const world = courtyardMode ? makeCourtyard(scene, map.scene) :
    makeWorld(scene, parseMap(new DOMParser().parseFromString(map, 'application/xml')), satTexture, satMeta);
  const { park, access } = world;
  const sceneryObstacles = [];
  const blocked = (point, radius = 0) => world.blocked(point, radius) || sceneryObstacles.some(item =>
    point.distanceTo(item.point) < item.radius + radius);
  const isVehicleBlocked = (cx, cy, h, hl, hw) => {
    if (Math.abs(cx) >= 470 || Math.abs(cy) >= 420) return true;
    if (world.obbBlocked(cx, cy, h, hl, hw)) return true;
    for (const item of sceneryObstacles) {
      if (item.halfLength && item.halfWidth) {
        if (obbIntersectsOBB({ x: cx, y: cy, heading: h, halfLength: hl, halfWidth: hw }, item)) return true;
      } else if (obbIntersectsCircle(cx, cy, h, hl, hw, item.point.x, item.point.y, item.radius)) {
        return true;
      }
    }
    return false;
  };
  const minimap = document.querySelector('#minimap');
  const mapInk = access ? minimap.getContext('2d') : null;
  if (mapInk) minimap.hidden = false;
  const returning = access && locationOptions.get('donus') === 'koop';
  // KAAN için şehir dışında, önü 210 m açık bir pist yeri bul ve pisti kur.
  let aircraftStart = null, runwayGroup = null;
  const ensureAirfield = () => {
    if (!aircraftStart) {
      const clear = (x, y, angle) => {
        const fx = Math.sin(angle), fy = Math.cos(angle);
        const sx = fy, sy = -fx;
        return [0, 20, 40, 60, 90, 120, 150, 180, 210].every(d =>
          [-20, 0, 20].every(w => !isVehicleBlocked(x + fx * d + sx * w, y + fy * d + sy * w, angle, 4, 4)));
      };
      for (let radius = 170; radius <= 390 && !aircraftStart; radius += 15) {
        for (let step = 0; step < 36; step++) {
          const angle = step * Math.PI / 18;
          const x = Math.sin(angle) * radius, y = Math.cos(angle) * radius;
          if (clear(x, y, angle)) { aircraftStart = { spawn: set(x, y), angle }; break; }
        }
      }
      if (!aircraftStart) aircraftStart = { spawn: set(-220, -220), angle: Math.PI / 4 };
    }
    if (!runwayGroup) {
      runwayGroup = new T.Group();
      const strip = new T.Mesh(
        new T.PlaneGeometry(26, 260).rotateX(-Math.PI / 2),
        new T.MeshStandardMaterial({ color: 0x33383d, roughness: 0.92 }),
      );
      strip.position.set(0, 0.04, 115);
      strip.receiveShadow = true;
      runwayGroup.add(strip);
      const lineMat = new T.MeshBasicMaterial({ color: 0xf4f0dc });
      for (let z = 0; z < 235; z += 16) {
        const dash = new T.Mesh(new T.PlaneGeometry(0.55, 8).rotateX(-Math.PI / 2), lineMat);
        dash.position.set(0, 0.055, z);
        runwayGroup.add(dash);
      }
      runwayGroup.position.set(aircraftStart.spawn.x, 0, aircraftStart.spawn.y);
      runwayGroup.rotation.y = aircraftStart.angle;
      scene.add(runwayGroup);
    }
    return aircraftStart;
  };
  const carStart = returning ? { spawn: access.point, angle: Math.atan2(access.axis.x, access.axis.y) } :
    world.start ?? park;
  const start = vehicleConfig.aircraft ? ensureAirfield() : carStart;
  const car = new T.Group();
  const source = gltf.scene;
  const street = streetLife(scene, world);
  const avatarRig = createHumanRig({ jacket: 0x2d534d, skin: 0xc58d6a, shadows: false });
  const avatar = {
    group: avatarRig.group,
    rig: avatarRig,
    stride(phase, strength) {
      if (strength > 0.05) avatarRig.walk(strength * 2.4, phase);
      else avatarRig.idle();
    },
    pose(m) {
      if (m === 'sit') { avatarRig.group.scale.y = 0.92; avatarRig.sit(null); }
      else if (m === 'crouch') { avatarRig.group.scale.y = 0.72; avatarRig.idle(); }
      else { avatarRig.group.scale.y = 1.0; avatarRig.stand(); }
    },
  };
  avatar.group.visible = false;
  scene.add(avatar.group);
  const driverRig = createHumanRig({ jacket: 0x243b4d, skin: 0xc58d6a, shadows: false });
  driverRig.group.visible = false;
  car.add(driverRig.group);
  const crowd = (world.footpaths ?? []).map(([a, b], index) => {
    if (index === 3 && park) {
      const from = park.middle.clone().addScaledVector(park.across, -park.width / 2 - 0.35);
      const to = park.middle.clone().addScaledVector(park.across, park.width / 2 + 0.35);
      if (!blocked(from) && !blocked(to)) { a = from; b = to; }
    }
    const pedestrian = person([0x284e73, 0x7c303a, 0x2f5c46, 0x41464f, 0x8d4c27][index % 5]);
    let droplet;
    if (index % 3 === 0) {
      const cap = pedestrian.group.children[2]; cap.material = cap.material.clone(); cap.material.color.setHex(0x99958d);
      pedestrian.group.scale.y = 0.95;
      const cane = new T.Mesh(new T.CylinderGeometry(0.025, 0.025, 0.92, 7), new T.MeshStandardMaterial({ color: 0x59442f }));
      cane.position.set(0.28, 0.47, 0.13); pedestrian.group.add(cane);
      droplet = new T.Mesh(new T.SphereGeometry(0.012, 5, 4), new T.MeshBasicMaterial({ color: 0xc1c2ae }));
      pedestrian.group.add(droplet); droplet.visible = false;
    }
    scene.add(pedestrian.group);
    return { ...pedestrian, droplet, a, b, travelTime: a.distanceTo(b) / (droplet ? 0.67 : 0.8 + index % 4 * 0.16), index };
  });
  const shadowSize = 64;
  const shadowPixels = new Uint8Array(shadowSize * shadowSize * 4);
  for (let y = 0; y < shadowSize; y++) {
    for (let x = 0; x < shadowSize; x++) {
      const distance = Math.hypot((x + 0.5) / 32 - 1, (y + 0.5) / 32 - 1);
      shadowPixels[(y * shadowSize + x) * 4 + 3] = Math.round(Math.max(0, 1 - distance) * 185);


    }
  }
  const shadowMap = new T.DataTexture(shadowPixels, shadowSize, shadowSize);
  shadowMap.needsUpdate = true;
  const makeShadow = (width, length) => {
    const shadow = new T.Mesh(new T.PlaneGeometry(width * 1.5, length * 1.28),
      new T.MeshBasicMaterial({ map: shadowMap, transparent: true, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.026;
    return shadow;
  };
  scene.add(car);
  const position = start.spawn.clone();
  const walker = start.spawn.clone();
  let walking = false;
  const garage = document.querySelector('#garage');
  const plate = document.querySelector('#plate');
  const defaultPlate = plate.defaultValue;
  const cleanPlate = value => value.toUpperCase().replace(/[^A-Z0-9 ]/g, '').slice(0, 12);
  const plateCanvas = document.createElement('canvas');
  plateCanvas.width = 512;
  plateCanvas.height = 112;
  const ink = plateCanvas.getContext('2d');
  const plateTexture = new T.CanvasTexture(plateCanvas);
  plateTexture.colorSpace = T.SRGBColorSpace;
  const plateMaterial = new T.MeshStandardMaterial({ map: plateTexture, roughness: 0.55 });
  let rig = prepareVehicle(source, vehicleConfig, plateMaterial);
  let panels = rig.panels;
  let equipment = rig.equipment;
  function drawPlate() {
    plate.value = cleanPlate(plate.value);
    ink.fillStyle = '#222628';
    ink.fillRect(0, 0, 512, 112);
    ink.fillStyle = '#f4f4eb';
    ink.fillRect(5, 5, 502, 102);
    ink.fillStyle = '#164693';
    ink.fillRect(5, 5, 51, 102);
    ink.fillStyle = 'white';
    ink.textAlign = 'center';
    ink.font = 'bold 27px Arial';
    ink.fillText('TR', 30, 92);
    ink.fillStyle = '#121514';
    ink.font = 'bold 78px Arial';
    ink.fillText(plate.value.trim() || defaultPlate, 281, 84, 430);
    plateTexture.needsUpdate = true;
  }
  plate.oninput = drawPlate;
  const paint = document.querySelector('#paint');
  const rack = document.querySelector('#rack');
  const tune = document.querySelector('#tune');
  const workroom = new T.Scene();
  workroom.background = new T.Color(0x273039);
  workroom.environment = scene.environment;
  workroom.add(new T.HemisphereLight(0xfff6df, 0x748594, 2));
  const workLight = new T.DirectionalLight(0xffeedc, 3);
  workLight.position.set(-3, 5, 4);
  workroom.add(workLight);
  function fixture(size, pos, color) {
    const mesh = new T.Mesh(new T.BoxGeometry(...size), new T.MeshStandardMaterial({ color }));
    mesh.position.set(...pos);
    workroom.add(mesh);
  }
  fixture([20, 0.16, 20], [0, -0.09, 0], 0x5d6466);
  fixture([20, 5, 0.2], [0, 2.4, -7], 0x42494b);
  fixture([3.6, 0.12, 0.85], [-3, 0.98, -5.8], 0x99816a);
  for (const x of [-4.5, -1.5]) fixture([0.16, 1, 0.68], [x, 0.49, -5.8], 0x293138);
  for (const x of [-1.44, 1.44]) fixture([0.07, 0.016, 5.6], [x, 0.005, 0], 0xe9ba5e);
  const carrier = new T.Group();
  for (const z of [-0.52, 0.52]) {
    const bar = new T.Mesh(new T.BoxGeometry(1.30, 0.055, 0.085), new T.MeshStandardMaterial({ color: 0x343a40, metalness: 0.65, roughness: 0.37 }));
    bar.position.set(0, 1.65, z);
    carrier.add(bar);
    for (const x of [-0.54, 0.54]) {
      const foot = new T.Mesh(new T.BoxGeometry(0.09, 0.13, 0.12), bar.material);
      foot.position.set(x, 1.58, z);
      carrier.add(foot);


    }
  }
  car.add(carrier);
  const paintsByVehicle = storedSettings?.paints && typeof storedSettings.paints === 'object'
    ? { ...storedSettings.paints } : {};
  const legacyVehicle = storedSettings?.vehicle ?? 'rvr';
  if (/^#[0-9a-f]{6}$/i.test(storedSettings?.paint ?? '') && !paintsByVehicle[legacyVehicle]) {
    paintsByVehicle[legacyVehicle] = storedSettings.paint;
  }
  if (typeof storedSettings?.plate === 'string') {
    plate.value = cleanPlate(storedSettings.plate).trim() || defaultPlate;
  }
  rack.checked = storedSettings?.rack === true;
  tune.value = storedSettings?.tune === 'sport' ? 'sport' : 'standard';

  function applyGarage() {
    for (const material of rig.paints) material.color.set(paint.value);
    carrier.visible = Boolean(vehicleConfig.carrier && rack.checked);
    rack.disabled = !vehicleConfig.carrier;
  }
  function vehicleHint() {
    const available = panels.availability();
    let html = '<kbd>F</kbd> Araçtan in / bin';
    if (available[0] || available[1]) html += ' · <kbd>G</kbd> Kapı';
    if (available[2]) html += ` · <kbd>H</kbd> ${panels.label(2)}`;
    html += ' · <kbd>B</kbd> Bagaj';
    return html;
  }
  function disposeObject(root) {
    root.traverse(node => {
      if (!node.isMesh) return;
      node.geometry?.dispose();
      for (const material of [].concat(node.material ?? [])) {
        if (!material || material === plateMaterial) continue;
        for (const key of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap']) {
          material[key]?.dispose();
        }
        material.dispose();
      }
    });
  }
  let shadowMesh = null;
  let headlightsOn = false;
  let vehicleLighting = null;
  let vehicleSim = null;
  let flightSim = null;
  let kaanGearDown = 1;
  const clusterHost = document.querySelector('#cluster-host');
  const cluster = clusterHost ? createDynamicCluster(clusterHost) : null;
  const rearMirror = createRearMirror(renderer, 320, 100, { interval: 3, scene });
  rearMirror.setEnabled(false);

  function syncVehicleSystems(spawnPos, spawnHeading) {
    const spec = getVehicleSpec(vehicleConfig.id);
    if (vehicleLighting) { vehicleLighting.dispose(); vehicleLighting = null; }
    vehicleLighting = createVehicleLighting(car, spec);
    if (typeof headlightsOn === 'boolean') vehicleLighting.setHeadlights(headlightsOn);
    cluster?.setVehicle(spec);
    const eye = spec?.cameraEye ?? [0, 1.22, 0.2];
    rearMirror.attachTo(car, [0, eye[1] + 0.14, eye[2] + 0.36], [0, Math.PI, 0]);
    const seat = spec?.driverSeat ?? [0.08, 0.55, 0.22];
    driverRig.sit(spec);
    driverRig.group.position.set(seat[0], Math.max(-0.24, seat[1] - 0.64), seat[2]);
    driverRig.group.rotation.set(0, 0, 0);
    const px = spawnPos?.x ?? position.x;
    const pz = spawnPos?.y ?? position.y;
    const h = spawnHeading ?? heading;
    vehicleSim = createVehicleSim({ ...spec, x: px, z: pz, heading: h });
    flightSim = createKaanFlightSim(px, pz, h);
    kaanGearDown = 1;
  }

  function attachRig(next) {
    car.add(next.model);
    car.add(next.decorations);
    if (shadowMesh) {
      car.remove(shadowMesh);
      shadowMesh.geometry.dispose();
      shadowMesh.material.dispose();
    }
    shadowMesh = makeShadow(next.size.x, next.size.z);
    car.add(shadowMesh);
  }
  attachRig(rig);
  paint.value = paintsByVehicle[vehicleConfig.id] ?? rig.defaultPaint;
  applyGarage();
  drawPlate();
  paint.oninput = rack.onchange = applyGarage;

  const vehicleSelect = document.querySelector('#vehicle');
  vehicleSelect.innerHTML = VEHICLES.map(vehicle =>
    `<option value="${vehicle.id}">${vehicle.name}</option>`).join('');
  vehicleSelect.value = vehicleConfig.id;
  let switchingVehicle = false;
  vehicleSelect.onchange = async () => {
    const next = vehicleById(vehicleSelect.value);
    if (next.id === vehicleConfig.id || switchingVehicle) {
      vehicleSelect.value = vehicleConfig.id;
      return;
    }
    switchingVehicle = true;
    vehicleSelect.disabled = true;
    try {
      const nextGltf = await loader.loadAsync(next.url);
      const nextRig = prepareVehicle(nextGltf.scene, next, plateMaterial);
      const previousRig = rig;
      vehicleConfig = next;
      rig = nextRig;
      panels = nextRig.panels;
      equipment = nextRig.equipment;
      car.remove(previousRig.model, previousRig.decorations);
      clearDolmusPassengers();
      disposeObject(previousRig.model);
      disposeObject(previousRig.decorations);
      attachRig(nextRig);
      if (next.aircraft) {
        const airfield = ensureAirfield();
        position.copy(airfield.spawn);
        heading = airfield.angle;
        speed = steering = 0;
        altitude = pitchAngle = rollAngle = 0;
        viewYaw = viewPitch = 0;
      } else {
        altitude = pitchAngle = rollAngle = 0;
        car.position.y = 0;
        car.rotation.set(0, heading, 0, 'YXZ');
      }
      syncVehicleSystems(position, heading);
      // Aynı araçtan dünyada park edilmiş kopya varsa kaldır (çift Yeti vb. önlenir)
      for (let i = worldVehicles.length - 1; i >= 0; i--) {
        const wv = worldVehicles[i];
        if (wv.config.id === next.id) {
          worldVehicles.splice(i, 1);
          const obsIdx = sceneryObstacles.indexOf(wv.obstacle);
          if (obsIdx >= 0) sceneryObstacles.splice(obsIdx, 1);
          scene.remove(wv.group);
          disposeObject(wv.rig.model);
          disposeObject(wv.rig.decorations);
          if (wv.shadow) { wv.shadow.geometry.dispose(); wv.shadow.material.dispose(); }
        }
      }
      paint.value = paintsByVehicle[next.id] ?? nextRig.defaultPaint;
      applyGarage();
      vehicleSelect.value = next.id;
      interaction.textContent = `${next.name} hazır.`;
    } catch (error) {
      vehicleSelect.value = vehicleConfig.id;
      interaction.textContent = 'Araç yüklenemedi: ' + (error?.message ?? 'bilinmeyen hata');
    } finally {
      switchingVehicle = false;
      vehicleSelect.disabled = false;


    }
  };

  const garageButton = document.querySelector('#garage-open');
  garageButton.disabled = false;
  garageButton.onclick = () => {
    if (walking || Math.abs(speed) > 0.4) { interaction.textContent = 'Garaja girmek için araçta dur.'; return; }
    if (switchingVehicle) return;
    keys.clear();
    garage.hidden = false;
    document.querySelectorAll('header,aside,footer,#garage-open').forEach(el => el.hidden = true);
    workroom.add(car);
    car.position.set(0, 0, 0);
    car.rotation.y = 0;
  };
  document.querySelector('#garage-close').onclick = () => {
    if (switchingVehicle) { interaction.textContent = 'Araç yükleniyor, biraz bekle.'; return; }
    plate.value = plate.value.trim() || defaultPlate;
    drawPlate();
    paintsByVehicle[vehicleConfig.id] = paint.value;
    try {
      localStorage.setItem(storageKey, JSON.stringify({
        paints: paintsByVehicle, vehicle: vehicleConfig.id,
        paint: paint.value, rack: rack.checked, tune: tune.value, plate: plate.value,
      }));
    } catch { interaction.textContent = 'Modifiye uygulandı. Tarayıcı kalıcı kaydı engelledi.'; }
    scene.add(car);
    garage.hidden = true;
    document.querySelectorAll('header,aside,footer,#garage-open').forEach(el => el.hidden = false);
  };
  onFoot = () => walking;
  let walkingPhase = 0;
  let heading = start.angle, speed = 0, steering = 0, parked = 0, finished = false;
  let altitude = 0, pitchAngle = 0, rollAngle = 0;
  const instruction = park ? 'Altın çizgili alana paralel park et.' : 'Avluda serbest sürüş';
  const seatedModels = [];
  function clearDolmusPassengers() {
    while (seatedModels.length) {
      const pax = seatedModels.pop();
      scene.add(pax.group);
      pax.pose('stand');
      pax.group.position.set(pax.home.x, 0.105, pax.home.y);
      pax.state = 'waiting';
    }
  }
  reset = () => {
    viewYaw = viewPitch = 0;
    const origin = vehicleConfig.aircraft ? ensureAirfield() : carStart;
    position.copy(origin.spawn);
    heading = origin.angle;
    speed = steering = parked = 0;
    speedLabel.textContent = '0';
    altitude = pitchAngle = rollAngle = 0;
    finished = false;
    walking = false;
    avatar.group.visible = false;
    clearDolmusPassengers();
    panels.close();
    equipment.open = false;
    if (equipment.cargo) equipment.cargo.visible = false;
    syncVehicleSystems(position, heading);
    cameraLabel.textContent = cameras[mode];
    interaction.innerHTML = vehicleHint();
    status.textContent = instruction;
  };
  reset();
  enterCourtyard = () => {
    if (!access) return;
    const nearAccess = position.distanceTo(access.point) < 20 || position.distanceTo(koopPin) < 24;
    if (nearAccess && Math.abs(speed) < 3.5) {
      location.assign('/?alan=koop');


    }
  };
  const down = (a, b) => keys.has(a) || keys.has(b);
  const forward = () => set(Math.sin(heading), Math.cos(heading));
  const ui = id => document.getElementById(id);
  let signal = '', flashPreviously = false, reverseBeep = 0, rpm = 800, cabinTemp = 20, clockSeconds = 0;
  let shipment = 'idle', completed = 0, dropPoint;
  const depot = start.spawn.clone();
  const stops = [...(world.reachable ?? [])].filter(p => p.distanceTo(depot) > 30 && p.distanceTo(depot) < 95 && !blocked(p));
  if (park && !returning) {
    const firstDoor = park.spawn.clone().addScaledVector(park.axis, -Math.min(32, park.length / 2 + 4));
    if (!blocked(firstDoor)) stops.unshift(firstDoor);
  }
  const marker = new T.Mesh(new T.RingGeometry(1.5, 1.73, 36).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: 0xef5652 }));
  marker.visible = false; scene.add(marker);
  if (park) {
    const site = depot.clone().addScaledVector(park.across, park.width / 2 + 0.6);
    placeSign(scene, 'ARAS KARGO', 'OYUN İÇİ DAĞITIM NOKTASI', site, park.angle, 3.1);
  }
  // GTA tarzı dünyada park etmiş binilebilir araçlar ve sahne araçları
  const worldVehicles = [];
  function syncWorldVehicleObstacles() {
    for (const wv of worldVehicles) {
      wv.obstacle.x = wv.position.x;
      wv.obstacle.y = wv.position.y;
      wv.obstacle.heading = wv.heading;
      wv.obstacle.point.copy(wv.position);
      wv.group.position.set(wv.position.x, 0, wv.position.y);
      wv.group.rotation.y = wv.heading;


    }
  }
  function findNearestWorldVehicle(pt, maxDist = 4.2) {
    let best = null, bestD = maxDist;
    for (const wv of worldVehicles) {
      const d = pt.distanceTo(wv.position);
      if (d < bestD) { bestD = d; best = wv; }
    }
    return best;
  }
  function boardWorldVehicle(target) {
    // Mevcut aktif aracı olduğu yere park edilmiş dünya aracı olarak bırak
    const parkedGroup = new T.Group();
    parkedGroup.add(rig.model, rig.decorations);
    const parkedShadow = makeShadow(rig.size.x, rig.size.z);
    parkedGroup.add(parkedShadow);
    parkedGroup.position.set(position.x, 0, position.y);
    parkedGroup.rotation.y = heading;
    scene.add(parkedGroup);
    const oldObs = {
      x: position.x, y: position.y, heading,
      halfLength: Math.max(1.2, rig.size.z / 2 - 0.06),
      halfWidth: Math.max(0.7, rig.size.x / 2 - 0.05),
      point: position.clone(), radius: Math.max(1.2, rig.size.x * 0.6),
    };
    sceneryObstacles.push(oldObs);
    worldVehicles.push({
      config: vehicleConfig, rig, group: parkedGroup, shadow: parkedShadow,
      position: position.clone(), heading, obstacle: oldObs,
    });

    // Hedef aracı dünya listesinden çıkarıp aktif oyuncu aracı yap
    const idx = worldVehicles.indexOf(target);
    if (idx >= 0) worldVehicles.splice(idx, 1);
    const obsIdx = sceneryObstacles.indexOf(target.obstacle);
    if (obsIdx >= 0) sceneryObstacles.splice(obsIdx, 1);
    scene.remove(target.group);
    if (target.shadow) {
      target.shadow.geometry.dispose();
      target.shadow.material.dispose();
    }

    vehicleConfig = target.config;
    rig = target.rig;
    panels = rig.panels;
    equipment = rig.equipment;
    clearDolmusPassengers();
    attachRig(rig);
    position.copy(target.position);
    heading = target.heading;
    speed = steering = 0;
    syncVehicleSystems(position, heading);
    paint.value = paintsByVehicle[vehicleConfig.id] ?? rig.defaultPaint;
    applyGarage();
    vehicleSelect.value = vehicleConfig.id;
  }
  // Ağır sahne araçları test tarayıcılarında atlanır; ?sahne=1 ile zorlanabilir.
  const sceneryEnabled = !navigator.webdriver || locationOptions.get('sahne') === '1';
  function scenerySpot(along, side) {
    if (!park) return null;
    for (const shift of [0, 3, -3, 6, -6, 10, -10]) {
      const point = park.spawn.clone().addScaledVector(park.axis, along + shift)
        .addScaledVector(park.across, side * (park.width / 2 + 1.15));
      if (!world.blocked(point, 1.35)) return point;
    }
    return null;
  }
  async function loadScenery() {
    const baseAngle = Math.atan2(park?.axis.x ?? 0, park?.axis.y ?? 1);
    const slots = [
      { point: scenerySpot(15, -1), angle: baseAngle },
      { point: scenerySpot(26, 1), angle: baseAngle + Math.PI },
    ];
    for (const [index, config] of SCENERY.entries()) {
      const slot = slots[index];
      if (!slot?.point) continue;
      try {
        const gltf = await loader.loadAsync(config.url);
        const item = prepareScenery(gltf.scene, config);
        item.group.position.set(slot.point.x, 0, slot.point.y);
        item.group.rotation.y = slot.angle;
        scene.add(item.group);
        sceneryObstacles.push({
          x: slot.point.x, y: slot.point.y, heading: slot.angle,
          halfLength: Math.max(1.2, item.size.z / 2 - 0.1),
          halfWidth: Math.max(0.7, item.size.x / 2 - 0.1),
          point: slot.point.clone(), radius: config.radius ?? Math.max(1.2, item.size.z * 0.4),
        });
      } catch (error) {
        console.warn('Sahne aracı yüklenemedi:', config.id, error);
      }
    }
    // Diğer oynanabilir araçları yakın sokaklara GTA tarzı binilebilir olarak park et
    if (park) {
      const fleetSlots = [
        { along: -14, side: -1, flip: false },
        { along: -26, side: 1, flip: true },
        { along: 34, side: -1, flip: false },
        { along: -38, side: -1, flip: false },
      ];
      let slotIdx = 0;
      for (const cfg of VEHICLES) {
        if (cfg.id === vehicleConfig.id || slotIdx >= fleetSlots.length) continue;
        if (cfg.aircraft) continue;
        const spec = fleetSlots[slotIdx++];
        const pt = scenerySpot(spec.along, spec.side);
        if (!pt || pt.distanceTo(park.target) < 7 || pt.distanceTo(park.spawn) < 7) continue;
        try {
          const gltf = await loader.loadAsync(cfg.url);
          const vRig = prepareVehicle(gltf.scene, cfg, plateMaterial);
          const vGroup = new T.Group();
          vGroup.add(vRig.model, vRig.decorations);
          const vShadow = makeShadow(vRig.size.x, vRig.size.z);
          vGroup.add(vShadow);
          const vAngle = baseAngle + (spec.flip ? Math.PI : 0);
          vGroup.position.set(pt.x, 0, pt.y);
          vGroup.rotation.y = vAngle;
          scene.add(vGroup);
          const obs = {
            x: pt.x, y: pt.y, heading: vAngle,
            halfLength: Math.max(1.2, vRig.size.z / 2 - 0.06),
            halfWidth: Math.max(0.7, vRig.size.x / 2 - 0.05),
            point: pt.clone(), radius: Math.max(1.2, vRig.size.x * 0.6),
          };
          sceneryObstacles.push(obs);
          worldVehicles.push({
            config: cfg, rig: vRig, group: vGroup, shadow: vShadow,
            position: pt.clone(), heading: vAngle, obstacle: obs,
          });
        } catch (error) {
          console.warn('Binilebilir araç yüklenemedi:', cfg.id, error);
        }
      }
    }
    // TUSAŞ MMU KAAN: Kepsut pistinde (ensureAirfield) binilebilir ve uçurulabilir olarak konuşlandır
    const kaanCfg = VEHICLES.find(v => v.id === 'kaan');
    if (kaanCfg && vehicleConfig.id !== 'kaan') {
      const airfield = ensureAirfield();
      const kaanPt = airfield.spawn.clone();
      try {
        const gltf = await loader.loadAsync(kaanCfg.url);
        const vRig = prepareVehicle(gltf.scene, kaanCfg, plateMaterial);
        const vGroup = new T.Group();
        vGroup.add(vRig.model, vRig.decorations);
        const vShadow = makeShadow(vRig.size.x, vRig.size.z);
        vGroup.add(vShadow);
        const vAngle = airfield.angle;
        vGroup.position.set(kaanPt.x, 0, kaanPt.y);
        vGroup.rotation.y = vAngle;
        scene.add(vGroup);
        const obs = {
          x: kaanPt.x, y: kaanPt.y, heading: vAngle,
          halfLength: 8.5, halfWidth: 5.5,
          point: kaanPt.clone(), radius: 7.5,
        };
        sceneryObstacles.push(obs);
        worldVehicles.push({
          config: kaanCfg, rig: vRig, group: vGroup, shadow: vShadow,
          position: kaanPt.clone(), heading: vAngle, obstacle: obs,
        });
      } catch (error) {
        console.warn('KAAN yüklenemedi:', error);
      }
    }
  }
  if (sceneryEnabled) setTimeout(() => loadScenery(), 900);

  // Kepsut Koop VW Crafter dolmuş yolcuları (duraklarda bekler, Crafter durunca binip koltuklara oturur)
  const dolmusPassengers = [];
  const cabinSeats = [
    [-0.55, 0.56, -0.35], [0.55, 0.56, -0.35],
    [-0.55, 0.56, -1.15], [0.55, 0.56, -1.15],
    [-0.55, 0.56, -1.95], [0.55, 0.56, -1.95],
  ];
  // 3 renkli trafik ışıkları ve IDM tabanlı akan AI şehir trafiği
  const trafficEnabled = !courtyardMode && (!navigator.webdriver || locationOptions.get('trafik') === '1');
  let trafficLights = null;
  let aiTraffic = null;
  if (trafficEnabled && world.streetSections?.length) {
    const junctionPts = [];
    const seen = new Set();
    for (const s of world.streetSections) {
      const k = `${Math.round(s.a.x / 18)},${Math.round(s.a.y / 18)}`;
      if (seen.has(k) || junctionPts.length >= 8) continue;
      if (s.a.distanceTo(start.spawn) < 22) continue;
      seen.add(k);
      junctionPts.push({ id: `j-${junctionPts.length}`, x: s.a.x, z: s.a.y, phase: junctionPts.length % 3 });
    }
    if (junctionPts.length) {
      trafficLights = createTrafficLightNetwork({ intersections: junctionPts });
      scene.add(trafficLights.mesh);
    }
    aiTraffic = createAITrafficController({ streetSections: world.streetSections }, {
      minVehicles: 5,
      maxVehicles: 6,
      onHorn: () => audio.horn('rvr', false),
    });
    aiTraffic.update(0.016, { x: position.x, z: position.y, heading, vx: 0, vz: 0 }, null, trafficLights);
    for (const tv of aiTraffic.getTrafficVehicles()) scene.add(tv.mesh);
  }
  if (park) {
    const stopPoints = [
      park.spawn.clone().addScaledVector(park.axis, 18).addScaledVector(park.across, -(park.width / 2 + 0.55)),
      park.spawn.clone().addScaledVector(park.axis, -18).addScaledVector(park.across, (park.width / 2 + 0.55)),
      ...stops.slice(0, 4).map(p => p.clone()),
    ];
    const jacketColors = [0x2c4d6e, 0x7c343d, 0x3b6149, 0x564b6b, 0x82572d, 0x3f474f];
    stopPoints.forEach((pt, idx) => {
      if (blocked(pt, 0.35)) return;
      const pax = person(jacketColors[idx % jacketColors.length]);
      pax.group.position.set(pt.x, 0.105, pt.y);
      scene.add(pax.group);
      // Küçük mavi DURAK direği
      const post = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 2.2, 6), new T.MeshStandardMaterial({ color: 0x555d62 }));
      post.position.set(pt.x + 0.45, 1.1, pt.y + 0.45);
      const sign = new T.Mesh(new T.BoxGeometry(0.42, 0.42, 0.04), new T.MeshStandardMaterial({ color: 0x1656a8 }));
      sign.position.set(pt.x + 0.45, 2.15, pt.y + 0.45);
      scene.add(post, sign);
      dolmusPassengers.push({ ...pax, home: pt.clone(), state: 'waiting', seatIndex: idx % cabinSeats.length });
    });
  }
  const delivery = ui('delivery');
  function toggleSignal(next) {
    if (walking) return;
    signal = signal === next ? '' : next;
    for (const [id, value] of [['left-signal', 'left'], ['right-signal', 'right'], ['hazards', 'both']])
      ui(id).setAttribute('aria-pressed', String(value === signal));
  }
  ui('left-signal').onclick = () => toggleSignal('left');
  ui('right-signal').onclick = () => toggleSignal('right');
  ui('hazards').onclick = () => toggleSignal('both');
  ui('dispatch').disabled = !stops.length;
  if (!stops.length) delivery.textContent = 'Teslimatlar Kasapzade’de başlar.';
  ui('dispatch').onclick = () => {
    if (!stops.length || shipment !== 'idle') return;
    dropPoint = stops[completed % stops.length];
    shipment = 'pickup'; ui('dispatch').disabled = true;
    marker.position.set(depot.x, 0.08, depot.y); marker.visible = true;
    delivery.textContent = 'Dağıtım noktasında dur. Bagajı aç (B), kolileri yükle (K).';
  };
  ui('hatch').onclick = () => {
    if (Math.abs(speed) > 0.2 || walking && walker.distanceTo(position) > 4) { interaction.textContent = 'Bagaj için dur ve araca yaklaş.'; return; }
    equipment.open = !equipment.open;
    interaction.textContent = equipment.open ? 'Bagaj açıldı.' : 'Bagaj kapandı.';
    audio.doorSound(vehicleConfig.id, equipment.open, !walking && mode === 1);
  };
  ui('parcel').onclick = () => {
    if (shipment === 'idle') { delivery.textContent = 'Önce teslimat al.'; return; }
    const point = shipment === 'pickup' ? depot : dropPoint;
    if (position.distanceTo(point) > 6 || Math.abs(speed) > 0.2 || !equipment.open || walking && walker.distanceTo(position) > 4) {
      delivery.textContent = 'İşaretin yanında durup bagajı aç.'; return;
    }
    if (shipment === 'pickup') {
      equipment.cargo.visible = true; shipment = 'loaded';
      marker.position.set(dropPoint.x, 0.08, dropPoint.y);
      delivery.textContent = 'Koliler yüklendi. Bagajı kapatıp kırmızı noktaya git.';
    } else {
      equipment.cargo.visible = false; shipment = 'idle'; marker.visible = false;
      ui('dispatch').disabled = false;
      delivery.textContent = 'Teslim edildi · Tamamlanan teslimat: ' + (++completed);


    }
  };
  // Ön farlar (L tuşu veya panel düğmesi — çift far + parlama vehicleLighting üzerinden)
  function toggleHeadlights() {
    headlightsOn = !headlightsOn;
    vehicleLighting?.setHeadlights(headlightsOn);
    const btn = ui('headlights');
    if (btn) btn.setAttribute('aria-pressed', String(headlightsOn));
    interaction.textContent = headlightsOn ? 'Farlar açıldı' : 'Farlar kapatıldı';
  }
  ui('headlights').onclick = toggleHeadlights;

  let audioAutoStarted = false;
  renderer.domElement.addEventListener('pointerdown', () => {
    if (!audioAutoStarted && ui('audio')?.getAttribute('aria-pressed') === 'false') {
      audioAutoStarted = true;
      ui('audio').click();
    }
  }, { passive: true });
  addEventListener('keydown', event => {
    if (event.repeat || !garage.hidden || event.target.matches?.('input,select,textarea')) return;
    if (event.code === 'KeyL') { event.preventDefault(); toggleHeadlights(); return; }
    if (event.code === 'KeyN' && !walking) { event.preventDefault(); audio.horn(vehicleConfig.id, mode === 1); return; }
    const id = { KeyZ: 'left-signal', KeyX: 'right-signal', KeyV: 'hazards', KeyB: 'hatch', KeyK: 'parcel' }[event.code];
    if (id) { event.preventDefault(); ui(id).click(); }
  });
  const nightSky = new T.Color(0x172239), daySky = new T.Color(0xc3d2d8);
  let walkerY = 0, walkerVy = 0, crouching = false, sitting = false;
  footAction = code => {
    if (!walking) return;
    if (code === 'Space' && walkerY <= 0.01) {
      sitting = false;
      crouching = false;
      walkerVy = 5.8;
      audio.effect('step', 0.8);
    } else if (code === 'KeyC') {
      sitting = false;
      crouching = !crouching;
      interaction.textContent = crouching ? 'Eğildin (C ile kalk)' : 'Ayağa kalktın';
    } else if (code === 'KeyE') {
      if (access && (walker.distanceTo(access.point) < 20 || walker.distanceTo(koopPin) < 24)) {
        location.assign('/?alan=koop');
        return;
      }
      crouching = false;
      sitting = !sitting;
      interaction.textContent = sitting ? 'Oturdun (E veya WASD ile kalk)' : 'Ayağa kalktın';


    }
  };
  vehicleAction = code => {
    const facing = forward();
    const side = set(facing.y, -facing.x);
    if (code === 'KeyF' && !walking) {
      if (Math.abs(speed) > 0.4) { interaction.textContent = 'İnmek için aracı durdur.'; return; }
      const exit = [-1, 1].flatMap(sign => [0, 0.8, -0.8].map(shift =>
        position.clone().addScaledVector(side, sign * (rig.size.x / 2 + 0.72)).addScaledVector(facing, shift)))
        .find(point => !blocked(point, 0.36));
      if (!exit) { interaction.textContent = 'Kapı yanında çıkış için yer yok.'; return; }
      walker.copy(exit);
      walkerY = walkerVy = 0;
      crouching = sitting = false;
      speed = 0;
      speedLabel.textContent = '0';
      walking = true;
      avatar.group.visible = true;
      avatar.pose('stand');
      cameraLabel.textContent = 'Yaya kamerası';
      interaction.innerHTML = 'Yürüyüş · Shift Koş · Boşluk Zıpla · C Eğil · E Otur · ' + vehicleHint();
      return;
    }
    if (!walking) return;
    if (code === 'KeyF') {
      const distOwn = walker.distanceTo(position);
      const other = findNearestWorldVehicle(walker, 4.2);
      if (other && other.position.distanceTo(walker) < distOwn) {
        panels.close();
        boardWorldVehicle(other);
        walking = false;
        crouching = sitting = false;
        avatar.group.visible = false;
        cameraLabel.textContent = cameras[mode];
        interaction.textContent = `${vehicleConfig.name} aracına bindin.`;
        return;
      }
      if (distOwn > 4) {
        interaction.textContent = 'Etkileşim için araca yaklaş.';
        return;
      }
      panels.close();
      walking = false;
      crouching = sitting = false;
      avatar.group.visible = false;
      cameraLabel.textContent = cameras[mode];
      interaction.innerHTML = vehicleHint();
      return;
    }
    if (walker.distanceTo(position) > 4) {
      interaction.textContent = 'Etkileşim için araca yaklaş.';
      return;
    }
    const panel = code === 'KeyH' ? 2 : walker.clone().sub(position).dot(side) < 0 ? 0 : 1;
    interaction.textContent = panels.toggle(panel);
    audio.doorSound(vehicleConfig.id, panels.isOpen(panel), false);
  };
  let previous = performance.now();
  const perf = { frames: 0, start: previous, windowFrames: 0, windowAt: previous };
  const performanceLabel = document.querySelector('#performance');
  function updatePerformanceLabel(now) {
    perf.windowFrames++;
    if (now - perf.windowAt < 1000) return;
    const fps = Math.round(perf.windowFrames * 1000 / (now - perf.windowAt));
    perf.windowFrames = 0;
    perf.windowAt = now;
    if (performanceLabel) {
      performanceLabel.textContent = `${fps} kare/sn · ölçek ${renderer.getPixelRatio().toFixed(2)}` +
        (renderer.shadowMap.enabled ? '' : ' · gölge kapalı');
    }
  }
  window.kepsutDebug = {
    renderer, scene, perf,
    info() {
      const seconds = (performance.now() - perf.start) / 1000;
      return {
        fps: Math.round(perf.frames / Math.max(seconds, 0.001)),
        frames: perf.frames,
        draws: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        pixelRatio: Number(renderer.getPixelRatio().toFixed(2)),
        shadows: renderer.shadowMap.enabled,
        quality: quality.level,
        frameMs: quality.frameMs,
        maxFps: frameBudget ? Math.round(1000 / frameBudget) : 0,
      };
    },
    reset() { perf.frames = 0; perf.start = performance.now(); },
  };
  let currentSurface = 'cobble';
  let lastGear = 1;
  let lastMapDraw = -Infinity;
  const locationLabel = document.querySelector('#location');
  function drawMap() {
    const { width, height } = minimap;
    const scale = 1.38;
    const screenX = point => width / 2 + (point.x - position.x) * scale;
    const screenY = point => height / 2 + (point.y - position.y) * scale;
    mapInk.fillStyle = '#172321';
    mapInk.fillRect(0, 0, width, height);
    if (satTexture?.image && satMeta) {
      const dx = screenX(set(satMeta.westX, satMeta.northZ));
      const dy = screenY(set(satMeta.westX, satMeta.northZ));
      const dw = satMeta.widthMeters * scale;
      const dh = satMeta.heightMeters * scale;
      mapInk.save();
      mapInk.globalAlpha = 0.85;
      mapInk.drawImage(satTexture.image, dx, dy, dw, dh);
      mapInk.restore();
      mapInk.fillStyle = 'rgba(15, 24, 22, 0.28)';
      mapInk.fillRect(0, 0, width, height);
    }
    mapInk.beginPath();
    mapInk.strokeStyle = satTexture?.image ? 'rgba(245, 240, 222, 0.55)' : '#758581';
    mapInk.lineWidth = satTexture?.image ? 2.5 : 4;
    for (const [a, edges] of world.roads) {
      for (const [b] of edges) {
        mapInk.moveTo(screenX(a), screenY(a));
        mapInk.lineTo(screenX(b), screenY(b));
      }
    }
    mapInk.stroke();
    const pins = [[park.target, '#f7d27a'], [access.point, '#55dbc5']];
    if (marker.visible) pins.push([shipment === 'pickup' ? depot : dropPoint, '#ff4e49']);
    for (const [point, color] of pins) {
      mapInk.fillStyle = color;
      mapInk.beginPath();
      mapInk.arc(T.MathUtils.clamp(screenX(point), 12, width - 12),
        T.MathUtils.clamp(screenY(point), 12, height - 12), 8, 0, 2 * Math.PI);
      mapInk.fill();
    }
    mapInk.font = '700 17px system-ui';
    for (const { point, label } of world.landmarks) {
      const x = screenX(point), y = screenY(point);
      if (x < 10 || x > width - 28 || y < 18 || y > height - 8) continue;
      mapInk.fillStyle = '#1a2425';
      mapInk.fillRect(x, y - 17, mapInk.measureText(label).width + 10, 23);
      mapInk.fillStyle = '#f7e8ba';
      mapInk.fillText(label, x + 4, y);
    }
    mapInk.save();
    mapInk.translate(width / 2, height / 2);
    mapInk.rotate(Math.PI - heading);
    mapInk.fillStyle = '#fff';
    mapInk.beginPath();
    mapInk.moveTo(0, -13);
    mapInk.lineTo(8, 9);
    mapInk.lineTo(0, 5);
    mapInk.lineTo(-8, 9);
    mapInk.closePath();
    mapInk.fill();
    mapInk.restore();
    const playerPosition = walking ? walker : position;
    let currentRoad = '';
    let best = 9 ** 2;
    for (const { a, axis, length, name, surface } of world.streetSections) {
      const along = T.MathUtils.clamp(playerPosition.clone().sub(a).dot(axis), 0, length);
      const distance = playerPosition.distanceToSquared(a.clone().addScaledVector(axis, along));
      if (distance < best) {
        best = distance;
        currentRoad = name;
        if (surface) currentSurface = surface;
      }
    }
    const area = currentRoad || 'Kasapzade Mahallesi';
    if (area !== locationLabel.textContent) locationLabel.textContent = area;
  }
  let paintAt = previous;
  renderer.setAnimationLoop(now => {
    if (frameBudget && now - paintAt < frameBudget - 1) return;
    paintAt = now;
    const dt = T.MathUtils.clamp((now - previous) / 1000, 0, 0.04);
    previous = now;
    perf.frames++;
    updatePerformanceLabel(now);
    if (!garage.hidden) {
      if (clusterHost) clusterHost.hidden = true;
      rearMirror.setEnabled(false);
      driverRig.group.visible = false;
      const orbit = 0.72 + Math.sin(now * 0.00021) * 0.45;
      const radius = Math.max(5.4, rig.size.z * 1.42);
      const height = Math.max(2.35, rig.size.y * 1.22);
      camera.position.set(Math.sin(orbit) * radius, height, Math.cos(orbit) * radius);
      camera.lookAt(0, rig.size.y * 0.45, 0);
      if (document.activeElement === plate) {
        camera.position.set(0.16, rig.size.y * 0.48, rig.size.z / 2 + 1.55);
        camera.lookAt(0, rig.size.y * 0.36, rig.size.z / 2);
      }
      audio.update(0, 0, true, false);
      renderer.render(workroom, camera);
      return;
    }
    const physics = vehicleConfig.physics;
    const cameraSpec = vehicleConfig.camera;
    const aircraft = Boolean(vehicleConfig.aircraft);
    const realPhysics = !navigator.webdriver || locationOptions.get('fizik') === '1';
    const throttle = equipment.open && !walking ? 0 : Number(down('KeyW', 'ArrowUp')) - Number(down('KeyS', 'ArrowDown'));
    const turn = Number(down('KeyA', 'ArrowLeft')) - Number(down('KeyD', 'ArrowRight'));
    const braking = !aircraft && keys.has('Space');
    const [slowSteer, fastSteer] = physics.steering;
    const maxSteering = T.MathUtils.lerp(slowSteer, fastSteer, Math.min(Math.abs(speed) / physics.top, 1));
    steering = T.MathUtils.damp(steering, (walking ? 0 : turn) * maxSteering, 10, dt);
    let simState = null;
    let flightState = null;
    if (vehicleConfig.aircraft && !walking && flightSim) {
      const climbInput = (keys.has('Space') ? 1 : 0) - (keys.has('ShiftLeft') || keys.has('ControlLeft') ? 1 : 0);
      const jetThrottle = throttle > 0 ? 1 : throttle < 0 ? 0 : (altitude > 2 ? 0.55 : 0);
      const jetBurner = throttle > 0 ? (tune.value === 'sport' || altitude > 2 || Math.abs(speed) > 10 ? 1 : 0.85) : 0;
      const jetBrake = throttle < 0 && altitude < 1.5 ? 1 : 0;
      if (altitude > 12) kaanGearDown = 0;
      else if (altitude < 8 && jetThrottle < 0.4) kaanGearDown = 1;
      flightState = flightSim.step(dt, {
        throttle: jetThrottle,
        afterburner: jetBurner,
        brake: jetBrake,
        pitch: climbInput,
        roll: altitude > 1.5 ? -turn : 0,
        yaw: altitude <= 1.5 ? turn : 0,
        gearDown: kaanGearDown,
      }, () => 0);
      // Yerdeyken binalarla çarpışma koruması
      if (flightState.altitude <= 2.2) {
        const moveResult = resolveVehicleStep(
          position.x, position.y, heading,
          flightState.position.x, flightState.position.z, flightState.headingRad,
          Math.max(1.2, rig.size.z / 2 - 0.5), Math.max(0.7, rig.size.x / 2 - 0.5), isVehicleBlocked,
        );
        if (moveResult.hit) {
          flightSim.position.x = moveResult.x;
          flightSim.position.z = moveResult.y;
          flightSim.velocity.multiplyScalar(0.5);
        }
      }
      flightSim.position.x = T.MathUtils.clamp(flightSim.position.x, -560, 560);
      flightSim.position.z = T.MathUtils.clamp(flightSim.position.z, -520, 520);
      position.set(flightSim.position.x, flightSim.position.z);
      heading = flightState.headingRad;
      speed = flightState.airspeedMs;
      altitude = Math.max(0, flightState.altitude - 1.8);
      pitchAngle = T.MathUtils.degToRad(flightState.pitchDeg);
      rollAngle = T.MathUtils.degToRad(flightState.rollDeg);
      car.position.set(position.x, altitude, position.y);
      car.quaternion.copy(flightSim.quaternion);
      if (shadowMesh) {
        shadowMesh.position.y = 0.026 - altitude;
        shadowMesh.material.opacity = T.MathUtils.clamp(1 - altitude / 90, 0.12, 1);
      }
    } else if (!aircraft && !walking && realPhysics && vehicleSim) {
      altitude = pitchAngle = rollAngle = 0;
      let gasPedal = 0;
      let brakePedal = 0;
      let wantReverse = false;
      if (throttle > 0) {
        if (speed < -0.45) {
          brakePedal = throttle;
          wantReverse = true;
        } else {
          gasPedal = throttle;
          wantReverse = false;
        }
      } else if (throttle < 0) {
        if (speed > 0.45) {
          brakePedal = Math.abs(throttle);
          wantReverse = false;
        } else {
          gasPedal = Math.abs(throttle);
          wantReverse = true;
        }
      } else {
        wantReverse = vehicleSim.state.gear < 0 && speed <= 0.45;
      }
      const halfLength = Math.max(1.2, rig.size.z / 2 - 0.06);
      const halfWidth = Math.max(0.7, rig.size.x / 2 - 0.05);
      const prevX = vehicleSim.state.x, prevZ = vehicleSim.state.z, prevH = vehicleSim.state.heading;
      simState = vehicleSim.step(dt, {
        throttle: gasPedal * (tune.value === 'sport' ? 1.15 : 1.0),
        brake: brakePedal,
        handbrake: braking ? 1 : 0,
        steer: turn,
        reverse: wantReverse,
      }, currentSurface, s => {
        const res = resolveVehicleStep(prevX, prevZ, prevH, s.x, s.z, s.heading, halfLength, halfWidth, isVehicleBlocked);
        if (res.hit) {
          s.x = res.x; s.z = res.y; s.heading = res.heading;
          s.vx *= 0.45; s.vz *= 0.45; s.yawRate *= 0.4;
        }
      });
      position.set(simState.x, simState.z);
      heading = simState.heading;
      speed = simState.speed;
      steering = simState.steerAngle;
      car.position.set(position.x, Math.max(-0.08, Math.min(0.12, simState.chassisHeave * 0.6)), position.y);
      car.rotation.set(T.MathUtils.clamp(simState.pitch, -0.09, 0.09), heading, T.MathUtils.clamp(-simState.roll, -0.11, 0.11), 'YXZ');
      if (shadowMesh) {
        shadowMesh.position.y = 0.026;
        shadowMesh.material.opacity = 1;
      }
    } else {
      if (throttle && !braking && !walking) {
        const acceleration = tune.value === 'sport' ? physics.sportAccel : physics.accel;
        const top = tune.value === 'sport' ? physics.sportTop : physics.top;
        speed = T.MathUtils.clamp(speed + throttle * (speed * throttle < 0 ? 9 : acceleration) * dt,
          -physics.reverse, top);
      } else {
        const drag = physics.drag;
        speed = Math.sign(speed) * Math.max(0, Math.abs(speed) - (braking ? physics.brake : drag) * dt);
      }
      const nextHeading = heading + speed * Math.tan(steering) * dt / physics.wheelbase;
      const axis = set(Math.sin(nextHeading), Math.cos(nextHeading));
      const next = position.clone().addScaledVector(axis, speed * dt);
      altitude = pitchAngle = rollAngle = 0;
      const halfLength = Math.max(1.2, rig.size.z / 2 - 0.06);
      const halfWidth = Math.max(0.7, rig.size.x / 2 - 0.05);
      const moveResult = resolveVehicleStep(
        position.x, position.y, heading,
        next.x, next.y, nextHeading,
        halfLength, halfWidth, isVehicleBlocked,
      );
      const movedDist = Math.hypot(moveResult.x - position.x, moveResult.y - position.y);
      position.set(moveResult.x, moveResult.y);
      heading = moveResult.heading;
      if (moveResult.hit) {
        speed = movedDist < Math.abs(speed * dt) * 0.25 ? 0 : speed * 0.68;
      }
      car.position.set(position.x, 0, position.y);
      car.rotation.set(0, heading, 0, 'YXZ');
    }
    const halfLength = Math.max(1.2, rig.size.z / 2 - 0.06);
    const halfWidth = Math.max(0.7, rig.size.x / 2 - 0.05);
    sun.position.set(position.x - 55, 48, position.y - 28);
    sun.target.position.set(position.x, 0, position.y);
    sun.target.updateMatrixWorld();
    const facing = forward();
    const side = set(facing.y, -facing.x);
    const eye = (d, y, w = 0) => new T.Vector3(position.x + facing.x * d + side.x * w,
      y + altitude, position.y + facing.y * d + side.y * w);
    const cameraPosition = mode === 1 ? eye(...cameraSpec.cockpit) :
      mode === 2 ? eye(...cameraSpec.rear) : eye(...cameraSpec.chase);
    if (walking) {
      const viewForward = set(Math.sin(heading + viewYaw), Math.cos(heading + viewYaw));
      const direction = viewForward.clone().multiplyScalar(throttle)
        .addScaledVector(set(viewForward.y, -viewForward.x), turn);
      const sprinting = (keys.has('ShiftLeft') || keys.has('ShiftRight')) && !crouching;
      if (direction.lengthSq()) {
        sitting = false;
        direction.normalize();
        const moveSpeed = crouching ? 1.55 : sprinting ? 5.6 : 2.75;
        const nextStep = walker.clone().addScaledVector(direction, dt * moveSpeed);
        const fromCar = nextStep.clone().sub(position);
        if (!blocked(nextStep, 0.32) && (Math.abs(fromCar.dot(facing)) > halfLength + 0.12 ||
          Math.abs(fromCar.dot(side)) > halfWidth + 0.10)) {
          walker.copy(nextStep);
          const previousStep = Math.floor(walkingPhase / Math.PI);
          walkingPhase += dt * (sprinting ? 17 : crouching ? 7.5 : 11);
          if (walkerY <= 0.02 && Math.floor(walkingPhase / Math.PI) !== previousStep) {
            audio.effect('step', sprinting ? 1.35 : crouching ? 0.55 : 1.0);
          }
        }
        avatar.group.rotation.y = Math.atan2(direction.x, direction.y);
      }
      if (walkerY > 0 || walkerVy !== 0) {
        walkerY += walkerVy * dt;
        walkerVy -= 18 * dt;
        if (walkerY <= 0) {
          walkerY = 0;
          walkerVy = 0;
          audio.effect('step', 1.2);
        }
      }
      const sitDrop = sitting ? -0.34 : 0;
      avatar.group.position.set(walker.x, 0.025 + walkerY + sitDrop, walker.y);
      avatar.pose(sitting ? 'sit' : crouching ? 'crouch' : 'stand');
      if (!sitting) {
        avatar.stride(walkingPhase, direction.lengthSq() ? (sprinting ? 0.95 : crouching ? 0.42 : 0.68) : 0);
      }
      const camH = sitting ? 1.95 : crouching ? 2.05 : 2.85;
      camera.position.set(walker.x - facing.x * 4.5 + side.x * 0.65, camH + walkerY,
        walker.y - facing.y * 4.5 + side.y * 0.65);
      camera.lookAt(walker.x, (crouching || sitting ? 0.72 : 1.1) + walkerY, walker.y);
    } else {
      camera.position.copy(cameraPosition);
      camera.lookAt(mode === 2 ? eye(-8, 0.0) :
        eye(mode === 1 ? 9 : 0, mode === 1 ? cameraSpec.target : 0.85));
    }
    if (viewYaw || viewPitch) {
      if (walking || mode === 0) {
        const target = walking ? new T.Vector3(walker.x, 1.1, walker.y) : eye(0, 0.85);
        const orbit = new T.Spherical().setFromVector3(camera.position.clone().sub(target));
        orbit.theta += viewYaw;
        orbit.phi = T.MathUtils.clamp(orbit.phi - viewPitch, 0.18, Math.PI / 2);
        camera.position.setFromSpherical(orbit).add(target);
        camera.lookAt(target);
      } else {
        camera.rotateOnWorldAxis(new T.Vector3(0, 1, 0), viewYaw);
        camera.rotateX(-viewPitch);
      }
    }
    // Takip / yaya kamerasının bina duvarlarının arkasına veya içine geçmesini önle
    if (walking || mode === 0) {
      if (altitude > 2.5) { /* Uçuşta kamera engellenmez */ } else {
        const targetPt = walking ? new T.Vector3(walker.x, 1.15, walker.y) : eye(0, 1.05);
        const camVec = camera.position.clone().sub(targetPt);
        const totalDist = camVec.length();
        if (totalDist > 0.8) {
          const steps = Math.ceil(totalDist / 0.45);
          for (let s = 1; s <= steps; s++) {
            const t = s / steps;
            const px = targetPt.x + camVec.x * t;
            const pz = targetPt.z + camVec.z * t;
            if (world.blocked({ x: px, y: pz }, 0.42)) {
              const safeT = Math.max(0.22, (s - 1) / steps);
              camera.position.set(
                targetPt.x + camVec.x * safeT,
                Math.max(camera.position.y, targetPt.y + 0.6),
                targetPt.z + camVec.z * safeT,
              );
              camera.lookAt(targetPt);
              break;
            }
          }
        }
      }
    }
    clockSeconds+=dt;
    const hours=(15+clockSeconds/12)%24;
    const sunlight=T.MathUtils.smoothstep(Math.sin((hours-6)*Math.PI/12),-0.13,0.26);
    scene.background.copy(nightSky).lerp(daySky,sunlight); scene.fog.color.copy(scene.background);
    skyLight.intensity=0.38+sunlight*1.17; sun.intensity=0.12+sunlight*2.33;
    scene.environmentIntensity=0.28+sunlight*0.72;
    for(const mat of world.eveningWindows??[]) mat.emissiveIntensity=(1-sunlight)*1.35;
    street.update(clockSeconds,sunlight<0.25,walking?walker:position,audio,!walking&&mode===1);
    const outside=16+7*Math.cos((hours-15)*Math.PI/12);
    const seat=Number(ui('seat').value), climate=Number(ui('climate').value);
    cabinTemp=T.MathUtils.damp(cabinTemp,climate||outside+sunlight*2.5,climate?0.13:0.035,dt);
    ui('temperatures').textContent='Dış '+outside.toFixed(0)+' °C · Kabin '+cabinTemp.toFixed(1)+' °C · Koltuk '+(cabinTemp+seat*4).toFixed(0)+' °C';
    ui('clock').textContent=String(Math.floor(hours)).padStart(2,'0')+':'+String(Math.floor(hours%1*60)).padStart(2,'0');
    const kmh=Math.abs(speed)*3.6;
    const gear = simState ? (simState.gear < 0 ? -1 : simState.gear) : Math.min(5, 1 + Math.floor(kmh / 21));
    if (vehicleConfig.aircraft && !walking) {
      const gTxt = flightState ? ` · ${flightState.gLoad.toFixed(1)}G · AoA ${flightState.aoaDeg.toFixed(0)}°` : '';
      status.textContent = `KAAN · ${altitude > 0.35 ? Math.max(1, Math.round(altitude)) + ' m irtifa' : 'pistte'} · ${Math.round(kmh)} km/sa${gTxt}`;
    }
    if (!walking && !aircraft && speed > 0.5 && gear !== lastGear) {
      audio.gearShift(gear > lastGear, mode === 1);
      lastGear = gear;
    }
    audio.setVehicle(vehicleConfig.id);
    if (simState) {
      rpm = simState.rpm;
    } else if (flightState) {
      rpm = flightState.rpmPct * 65;
    } else {
      rpm = T.MathUtils.damp(rpm, Math.min(6100, 800 + kmh * (speed < 0 ? 115 : 140 / Math.max(1, gear)) + Math.abs(walking ? 0 : throttle) * 450), 5, dt);
    }
    ui('gear').textContent=aircraft ? (altitude > 1.5 ? 'UÇ' : 'YER') :
      (speed < -0.04 || gear < 0) ? 'R' : kmh < 0.15 ? 'N' : 'D' + Math.max(1, gear);
    // Hız göstergesinin üst sınırı seçili araca/ayara göre ölçeklenir.
    const speedBar = ui('speed-bar');
    const speedMax = Math.round((tune.value === 'sport' ? physics.sportTop : physics.top) * 3.6);
    if (Number(speedBar.max) !== speedMax) speedBar.max = speedMax;
    speedBar.value=kmh; ui('rpm-bar').value=rpm; ui('rpm').textContent=Math.round(rpm/50)*50+' d/d';
    const flash=Boolean(signal) && now%820<410;
    const left=flash && signal!=='right', right=flash && signal!=='left';
    ui('blink-left').classList.toggle('lit',left); ui('blink-right').classList.toggle('lit',right);
    if (signal && flash !== flashPreviously) audio.signalTick(vehicleConfig.id, flash, !walking && mode === 1);
    flashPreviously=flash;
    let clearance=Infinity;
    if(speed< -0.04 && !walking) {
      for(let d=0.25;d<=4.0;d+=0.25) {
        if([-halfWidth,0,halfWidth].some(w=>{
          const probe=position.clone().addScaledVector(facing,-halfLength-d).addScaledVector(side,w);
          return blocked(probe)||street.obstacle(probe)||crowd.some(npc=>npc.group.visible &&
            Math.hypot(npc.group.position.x-probe.x,npc.group.position.z-probe.y)<0.35);
        })) {clearance=d;break;}
      }
      if (Number.isFinite(clearance) && now >= reverseBeep) { audio.tone(1120, 0.08); reverseBeep = now + 100 + clearance * 130; }
    }
    ui('proximity').textContent = speed < -0.04 ? 'Arka sensör · ' + (Number.isFinite(clearance) ? clearance.toFixed(1) + ' m' : 'Açık') : '';
    rig.update(dt, speed, steering, rpm, left, right, !walking && mode === 1);

    // Canlı araç ışıkları (çift far + stop + geri vites + sinyaller)
    const telemetry = {
      id: vehicleConfig.id,
      speed,
      kmh,
      rpm,
      rpmPct: flightState?.rpmPct,
      afterburner: flightState?.afterburner ?? 0,
      load: simState ? simState.load : Math.abs(walking ? 0 : throttle),
      boost: simState?.boost ?? 0,
      gear: aircraft ? 1 : (speed < -0.04 ? -1 : Math.max(1, gear)),
      brakeLights: simState ? simState.brakeLights : (braking || (!walking && throttle < 0 && speed > 0.3)),
      reverseLights: simState ? simState.reverseLights : speed < -0.04,
      headlights: headlightsOn,
      left, right,
      signalLeft: signal === 'left' || signal === 'both',
      signalRight: signal === 'right' || signal === 'both',
      signalPhase: flash,
      hazards: signal === 'both',
      slipRatio: simState?.slipRatio ?? 0,
      suspension: simState?.suspension,
      walking,
      inside: !walking && mode === 1,
      surface: currentSurface,
      altitude,
      mach: flightState?.mach ?? 0,
      gLoad: flightState?.gLoad ?? 1,
      aoaDeg: flightState?.aoaDeg ?? 0,
      pitchDeg: flightState?.pitchDeg ?? 0,
      rollDeg: flightState?.rollDeg ?? 0,
      headingDeg: ((heading * 180 / Math.PI) % 360 + 360) % 360,
      stall: flightState?.stalled ?? false,
      gearDown: kaanGearDown > 0.5,
    };
    vehicleLighting?.update(telemetry, 1 - sunlight);
    if (clusterHost) clusterHost.hidden = walking || !garage.hidden;
    if (!walking && garage.hidden) cluster?.update(telemetry);

    // Şoför koltuğundaki eklemli karakter ve direksiyon elleri
    driverRig.group.visible = !walking && mode !== 1 && !aircraft;
    if (driverRig.group.visible) {
      let wheelTarget = rig.steerPivot;
      if (!wheelTarget) {
        const spec = getVehicleSpec(vehicleConfig.id);
        const seat = spec?.driverSeat ?? [0, 0.55, 0.2];
        const eye = spec?.cameraEye ?? [0, 1.2, 0.3];
        const wheelWorld = car.localToWorld(new T.Vector3(seat[0], (seat[1] + eye[1]) * 0.5 - 0.04, eye[2] + 0.30));
        wheelTarget = { position: wheelWorld, rotation: car.getWorldQuaternion(new T.Quaternion()), radius: (spec?.steeringWheelHandOffset ?? 0.185) * 1.5 };
      }
      driverRig.steerHands(wheelTarget, steering * 2.4, vehicleConfig.id);
    }

    // Kokpit içi gerçek zamanlı dikiz aynası (sadece kokpit kamerasında aktif)
    const mirrorActive = !walking && mode === 1 && !aircraft && garage.hidden;
    rearMirror.setEnabled(mirrorActive);
    if (mirrorActive) rearMirror.update(camera, scene);

    // Trafik ışıkları ve akan AI şehir trafiği + çarpışma tepkisi
    trafficLights?.update(dt);
    if (aiTraffic) {
      const pState = simState ?? { x: position.x, z: position.y, heading, vx: Math.sin(heading) * speed, vz: Math.cos(heading) * speed, massKg: 1550, length: rig.size.z, width: rig.size.x };
      aiTraffic.update(dt, pState, (s) => {
        if (world.obbBlocked(s.x, s.z, s.heading, 2.0, 0.9)) {
          s.vx *= -0.3; s.vz *= -0.3;
        }
      }, trafficLights);
      if (!walking && !aircraft) {
        for (const tv of aiTraffic.getTrafficVehicles()) {
          if (Math.hypot(tv.position.x - pState.x, tv.position.z - pState.z) < 4.4) {
            if (resolveRigidVehicleCollision(pState, tv.state, 0.34)) {
              aiTraffic.reportCollision(tv.id, pState);
              if (simState) { position.set(simState.x, simState.z); heading = simState.heading; speed = simState.speed; }
              else { speed *= -0.35; }
              audio.effect('suspensionHit', 0.9);
            }
          }
        }
      }
    }

    audio.update(telemetry);
    for (const npc of crowd) {
      const phase = (now / (1000 * npc.travelTime) + npc.index * 0.47) % 2;
      const leg = phase < 1 ? phase : 2 - phase;
      const point = npc.a.clone().lerp(npc.b, leg);
      npc.group.visible = point.distanceToSquared(walking ? walker : position) < 115 ** 2;
      if (!npc.group.visible) continue;
      const npcY = npc.index === 3 ? 0.03 : 0.105;
      npc.group.position.set(point.x, npcY, point.y);
      npc.group.rotation.y = Math.atan2(npc.b.x - npc.a.x, npc.b.y - npc.a.y) + (phase < 1 ? 0 : Math.PI);
      npc.stride(now * 0.007 + npc.index, 0.46);
      if (npc.droplet) {
        const t = (clockSeconds + npc.index * 3) % 24;
        npc.droplet.visible = t < 0.55;
        npc.group.rotation.x = 0.07 + (t < 0.55 ? 0.12 * Math.sin(t / 0.55 * Math.PI) : 0);
        if (t < 0.55) npc.droplet.position.set(0.06, 1.53 - 4.85 * t * t, 0.16 + t * 0.85);
      }
    }
    // Kepsut Koop VW Crafter dolmuş yolcuları binme/inme döngüsü
    if (dolmusPassengers.length) {
      const isCrafter = vehicleConfig.id === 'crafter' && !walking;
      for (const pax of dolmusPassengers) {
        if (pax.state === 'waiting') {
          pax.pose('stand');
          pax.stride(0, 0);
          pax.group.rotation.y = Math.atan2(position.x - pax.home.x, position.y - pax.home.y);
          if (isCrafter && Math.abs(speed) < 0.8 && pax.home.distanceTo(position) < 6.8 && seatedModels.length < cabinSeats.length) {
            pax.state = 'boarding';
          }
        } else if (pax.state === 'boarding') {
          const cur = set(pax.group.position.x, pax.group.position.z);
          const dir = position.clone().sub(cur);
          const dist = dir.length();
          if (dist < 1.65 || !isCrafter) {
            if (isCrafter) {
              pax.state = 'aboard';
              pax.pose('sit');
              pax.stride(0, 0);
              const [sx, sy, sz] = cabinSeats[seatedModels.length % cabinSeats.length];
              pax.group.position.set(sx, sy, sz);
              pax.group.rotation.y = 0;
              car.add(pax.group);
              seatedModels.push(pax);
              audio.effect('panel', 0.7);
              interaction.textContent = `Kepsut Koop · Yolcu bindi (${seatedModels.length}/${cabinSeats.length})`;
            } else {
              pax.state = 'waiting';
              pax.group.position.set(pax.home.x, 0.105, pax.home.y);
            }
          } else {
            dir.divideScalar(dist);
            cur.addScaledVector(dir, dt * 2.6);
            pax.group.position.set(cur.x, 0.105, cur.y);
            pax.group.rotation.y = Math.atan2(dir.x, dir.y);
            pax.stride(now * 0.011, 0.6);
          }
        }
      }
      if (isCrafter && seatedModels.length > 0 && access && Math.abs(speed) < 0.8 && position.distanceTo(access.point) < 14) {
        const count = seatedModels.length;
        while (seatedModels.length) {
          const pax = seatedModels.pop();
          scene.add(pax.group);
          pax.pose('stand');
          pax.group.position.set(pax.home.x, 0.105, pax.home.y);
          pax.state = 'waiting';
        }
        interaction.textContent = `Kepsut Koop · ${count} yolcu indi!`;
      }
    }
    if (park && !finished && !vehicleConfig.aircraft) {
      const offset = position.clone().sub(park.target);
      const aligned = Math.abs(facing.dot(park.axis)) > 0.985;
      const inBay = Math.abs(offset.dot(park.across)) < 0.23 &&
        Math.abs(offset.dot(park.axis)) < 0.7 && aligned;
      parked = inBay && Math.abs(speed) < 0.12 ? parked + dt : 0;
      finished = parked > 0.75;
      status.textContent = finished ? 'Park tamamlandı. R ile yeniden başla.' : inBay ? 'Dur ve konumu koru.' : instruction;
    }
    speedLabel.textContent = Math.round(Math.abs(speed) * 3.6);
    if (access) {
      const distance = Math.min(position.distanceTo(access.point), position.distanceTo(koopPin));
      const direction = access.point.clone().sub(position);
      const bearing = (Math.atan2(direction.x, direction.y) - heading + 4 * Math.PI) % (2 * Math.PI);
      const arrows = ['↑', '↖', '←', '↙', '↓', '↘', '→', '↗'];
      destination.textContent = distance < 20 ?
        (Math.abs(speed) < 3.5 ? 'E · Kepsut Koop avlusuna gir' : 'Kepsut Koop · giriş için yavaşla') :
        `${arrows[Math.round(bearing / (Math.PI / 4)) % 8]} Kepsut Koop · ${Math.round(distance)} m`;
    }
    if (shipment !== 'idle') {
      const point = shipment === 'pickup' ? depot : dropPoint;
      const label = shipment === 'pickup' ? 'Aras Kargo · Dağıtım noktası' : 'Aras Kargo · Teslimat adresi';
      destination.textContent = label + ' · ' + Math.round(position.distanceTo(point)) + ' m';
    }
    if (mapInk && now - lastMapDraw > 120) {
      drawMap();
      lastMapDraw = now;
    }
    renderer.render(scene, camera);
  });
}

run().catch(error => {
  console.error(error);
  status.textContent = 'Sahne açılamadı. Yerel sunucuyu ve WebGL desteğini kontrol et.';
});
