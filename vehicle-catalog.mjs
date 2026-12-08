// Kepsut sürüş prototipindeki oynanabilir araçlar ve sahne araçları.
// Her GLB farklı ölçek/yönlendirme ve parça adlandırması kullandığı için
// buradaki tarifler modele özgü normalleştirme bilgisini tutar.
import * as T from 'three';
import { mergeGeometries } from '/utils/BufferGeometryUtils.js';

const GROUND = 0.023;
const rvrGlass = /^(Glass_F|Inner_glass|windshield_glass_f|GlassWindows|GlassTinted|GlassHeating)/i;

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function toTexture(canvas) {
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export const VEHICLES = [
  {
    id: 'r34',
    name: 'Nissan Skyline GT-R R34',
    short: 'Skyline R34',
    url: '/vehicles/nissan-r34.glb',
    scale: 12.2,
    paint: { materials: ['rNissan_SkylineGTRR34F2_1999Paint_Material1'] },
    greyRims: /^(rim|riminside)$/i,
    glass: /^rNissan_SkylineGTRR34F2_1999Window_Material1/i,
    wheels: { mode: 'group', match: /^3DWheel (Front|Rear) [LR]_/i, axis: 'x', radius: 0.31, steer: true, front: 'front' },
    panels: {},
    physics: {
      top: 24, sportTop: 30, accel: 6.2, sportAccel: 8.6, reverse: 6.5,
      wheelbase: 2.66, brake: 13, drag: 1.5, steering: [0.55, 0.21]
    },
    camera: { cockpit: [0.16, 1.07, -0.34], chase: [-9.2, 4.3], rear: [-2.3, 0.85], target: 1.02 },
    cargo: { x: [-0.20, 0.20], y: 0.68, z: -1.55, size: [0.34, 0.26, 0.34] },
    plateY: 0.34,
  },
  {
    id: 'rvr',
    name: 'Mitsubishi RVR 2026',
    short: 'RVR',
    url: '/vehicle.glb',
    paint: { materials: ['body-RVRES'] },
    glass: rvrGlass,
    turnMaterials: ['GlassLights_Orange'],
    hideMaterials: ['Dash_Icons_TEMP'],
    wheels: { mode: 'rvr', radius: 0.35 },
    panels: { mode: 'rvr' },
    hatch: { mode: 'rvr', node: 'Trunk_door', angle: 1.68 },
    needles: true,
    roofCut: true,
    carrier: true,
    asxPack: true,
    steeringWheel: { match: /^Rull_Hands/i, axis: 'z', ratio: 2.6 },
    plate: 'nodes',
    cargo: { x: [-0.21, 0.21], y: 0.78, z: -1.63, size: [0.38, 0.30, 0.37] },
    physics: {
      top: 17, sportTop: 21, accel: 4.1, sportAccel: 5.8, reverse: 5.5,
      wheelbase: 2.67, brake: 11, drag: 1.65, steering: [0.55, 0.19]
    },
    camera: { cockpit: [0.08, 1.25, 0.38], chase: [-9.5, 4.6], rear: [-2.21, 0.88], target: 1.15 },
  },
  {
    id: 'yeti',
    name: 'Skoda Yeti 2010',
    short: 'Yeti',
    url: '/vehicles/skoda-yeti.glb',
    scale: 0.01,
    rotation: [-Math.PI / 2, 0, 0],
    paint: { materials: ['carpaint'] },
    darkInterior: ['interior'],
    hideMaterials: ['Material__1', 'Material__2', 'Material__3', 'Material__4'],
    glass: /^(clearglass|windowglass|green)$/i,
    wheels: { mode: 'individual', match: /^Object_(112|114)$/, axis: 'x', radius: 0.33, steer: false },
    panels: {},
    physics: {
      top: 16, sportTop: 19, accel: 3.8, sportAccel: 5.2, reverse: 5.0,
      wheelbase: 2.62, brake: 10.5, drag: 1.6, steering: [0.53, 0.19]
    },
    camera: { cockpit: [-0.22, 1.21, 0.30], chase: [-9.0, 4.8], rear: [-2.45, 0.95], target: 1.08 },
    cargo: { x: [-0.22, 0.22], y: 0.82, z: -1.62, size: [0.38, 0.30, 0.37] },
    plateY: 0.29,
  },
  {
    id: 'vaz',
    name: 'VAZ-2101 1970–1980',
    short: 'VAZ',
    url: '/vehicles/vaz-2101.glb',
    paint: { materials: ['Paint_body'] },
    hideNodes: ['Number_27'],
    glass: /Windows_glass/i,
    wheels: { mode: 'none' },
    panels: { hood: { node: 'Hood_19', hinge: 'minZ', angle: -0.88 } },
    hatch: { node: 'Trunk_31', hinge: 'maxZ', angle: 0.92 },
    physics: {
      top: 15, sportTop: 18, accel: 3.4, sportAccel: 4.8, reverse: 4.6,
      wheelbase: 2.42, brake: 10, drag: 1.55, steering: [0.56, 0.20]
    },
    camera: { cockpit: [0.15, 1.08, 0.35], chase: [-8.4, 4.0], rear: [-2.2, 0.8], target: 1.05 },
    cargo: { x: [-0.20, 0.20], y: 0.66, z: -1.58, size: [0.34, 0.27, 0.34] },
    plateY: 0.47,
  },
  {
    id: 'crafter',
    name: 'Volkswagen Crafter',
    short: 'Crafter',
    url: '/vehicles/vw-crafter.glb',
    koopDecal: true,
    paint: { materials: ['Car Paint'] },
    glass: /^(glassClear|glassTint|windowShape|e_(?!.*orange).*(glass|windows))/i,
    steeringWheel: { match: /^i_SteeringWheel/i, axis: 'z', ratio: 2.6 },
    wheels: {
      mode: 'individual', match: /^wheel_front_(tyre|rim|plastic)|^wheel_[12]_back$/,
      axis: 'x', radius: 0.36, steer: true, front: 'zPositive'
    },
    panels: {
      doors: [
        { node: 'frontLeftDoorAction', side: 'left', angle: -1.02 },
        { node: 'frontRightDoorAction', side: 'right', angle: 1.02 },
      ],
      hatch: {
        label: 'Bagaj',
        nodes: [
          { node: 'backLeftDoorAction', angle: -1.28 },
          { node: 'backRightDoorAction', angle: 1.28 },
        ],
      },
    },
    physics: {
      top: 13.5, sportTop: 16, accel: 2.7, sportAccel: 3.6, reverse: 4.2,
      wheelbase: 3.0, brake: 9, drag: 1.4, steering: [0.50, 0.20]
    },
    camera: { cockpit: [1.14, 1.42, 0.33], chase: [-10.5, 5.2], rear: [-2.9, 1.1], target: 1.22 },
    cargo: { x: [-0.24, 0.24], y: 0.86, z: -1.85, size: [0.42, 0.34, 0.40] },
    plateY: 0.24,
  },
  {
    id: 'kodiak',
    name: 'Chevrolet Kodiak C70',
    short: 'Kodiak',
    url: '/vehicles/kodiak-c70.glb',
    yaw: Math.PI / 2,
    paint: { nodes: ['truck_Cabin', 'hp_cab'] },
    glass: /^chevrolet_kodiak_c70_glass_mat$/i,
    wheels: {
      mode: 'individual', match: /^(tire_front|tire_back|rim_front|rim_back)(\.|$)/,
      axis: 'z', order: 'YZX', radius: 0.50, steer: true, front: 'zPositive'
    },
    panels: {},
    truckBed: true,
    physics: {
      top: 11, sportTop: 13, accel: 2.1, sportAccel: 3.0, reverse: 3.6,
      wheelbase: 4.8, brake: 8, drag: 1.2, steering: [0.48, 0.22]
    },
    camera: { cockpit: [2.42, 2.12, 0.54], chase: [-12.5, 6.0], rear: [-7.0, 1.6], target: 1.96 },
    cargo: { x: [-0.36, 0.36], y: 1.52, z: -1.40, size: [0.55, 0.50, 0.62] },
    plateY: 0.28,
  },
  {
    id: 'kaan',
    name: 'TUSAŞ MMU KAAN',
    short: 'KAAN',
    url: '/vehicles/kaan.glb',
    aircraft: true,
    // Ölçülen ham gövde: 24.13 m uzunluk, 17.83 m kanat açıklığı, 7.74 m yükseklik.
    // 0.82 ile KAAN'ın gerçek boyutlarına yakın (19.8 m / 14.6 m) ölçeklenir.
    scale: 0.82,
    // Modelin burnu -X'e bakıyor; oyunun ileri ekseni +Z olduğu için +90° döndür.
    yaw: Math.PI / 2,
    hideMaterials: ['ROKET_GOVDE', 'ROKET_CAM', 'ROKET_ALEV'],
    boundsIgnore: /^(ROKET_|Cylinder002)/i,
    paint: { materials: ['MMU_Dis_Kaplama'] },
    glass: /^MMU_Cam_Kaplama$/i,
    wheels: { mode: 'none' },
    panels: {},
    noPlate: true,
    physics: {
      top: 110, sportTop: 160, accel: 18, sportAccel: 26, reverse: 6,
      wheelbase: 6.5, brake: 16, drag: 2.2, steering: [0.42, 0.28]
    },
    camera: { cockpit: [4.8, 4.15, 0], chase: [-28, 11], rear: [-10, 6], target: 4.15 },
  },
];

export const SCENERY = [
  {
    id: 'bmw',
    name: 'Terk edilmiş BMW E30',
    url: '/vehicles/bmw-e30.glb',
    scale: 0.001,
    yaw: Math.PI / 2,
    radius: 1.6,
  },
  {
    id: 'coffee',
    name: 'Gezici kahve kamyonu',
    url: '/vehicles/coffee-truck.glb',
    radius: 1.75,
  },
];

export function vehicleById(id) {
  return VEHICLES.find(vehicle => vehicle.id === id) ?? VEHICLES[0];
}

const materialsOf = mesh => Array.isArray(mesh.material) ? mesh.material : [mesh.material];
const boxCenter = object => new T.Box3().setFromObject(object).getCenter(new T.Vector3());

function materialMatches(material, pattern) {
  if (!material?.name) return false;
  pattern.lastIndex = 0;
  return pattern.test(material.name);
}

// KAAN gibi bazı modellerde görünmeyen/hatalı füze parçaları gövde sınırlarını
// şişiriyor. boundsIgnore verildiğinde yalnızca gerçek gövde parçalarını ölç.
function measureBounds(model, config) {
  if (!config.boundsIgnore) return new T.Box3().setFromObject(model);
  const box = new T.Box3();
  let found = false;
  model.traverse(mesh => {
    if (!mesh.isMesh) return;
    config.boundsIgnore.lastIndex = 0;
    const skipName = config.boundsIgnore.test(mesh.name ?? '');
    config.boundsIgnore.lastIndex = 0;
    const skipMaterial = materialsOf(mesh).some(material =>
      config.boundsIgnore.test(material?.name ?? ''));
    if (skipName || skipMaterial) return;
    box.expandByObject(mesh);
    found = true;
  });
  return found ? box : new T.Box3().setFromObject(model);
}

function normalize(model, config) {
  model.scale.setScalar(config.scale ?? 1);
  if (config.rotation) model.rotation.set(...config.rotation);
  else model.rotation.set(0, config.yaw ?? 0, 0);
  model.updateMatrixWorld(true);
  const raw = measureBounds(model, config);
  const center = raw.getCenter(new T.Vector3());
  model.position.x -= center.x;
  model.position.z -= center.z;
  model.position.y += GROUND - raw.min.y;
  model.updateMatrixWorld(true);
  const bounds = measureBounds(model, config);
  const size = bounds.getSize(new T.Vector3());
  return { bounds, size };
}

function pivotAt(model, point) {
  const pivot = new T.Group();
  pivot.position.copy(model.worldToLocal(point.clone()));
  // Animasyonlu düğümler birleştirmeden muaf tutulur (kapı, kaput, tekerlek...).
  pivot.userData.dynamic = true;
  model.add(pivot);
  return pivot;
}

// Sabit (animasyonsuz) parçaları malzeme başına tek mesh'te birleştirir.
// Ayrıntılı GLB'ler (ör. R34) 700'den fazla mesh getiriyor; her mesh kare başına
// bir çizim çağrısı demek. Birleştirme görüntüyü bozmadan CPU/GPU yükünü,
// dolayısıyla dizüstü bilgisayarlarda ısınmayı ve şarj tüketimini azaltır.
function mergeStaticMeshes(model, keep = []) {
  model.updateWorldMatrix(true, true);
  const protectedNodes = new Set(keep.filter(Boolean));
  const buckets = new Map();
  // Parçayı en yakın animasyonlu (dinamik) ataya ya da gövde köküne bağlarız;
  // böylece tekerlek/kapı pivotlarının dönüşü birleştirmeden etkilenmez.
  const targetOf = object => {
    for (let node = object.parent; node && node !== model; node = node.parent) {
      if (node.userData.dynamic) return node;
    }
    return model;
  };
  model.traverse(object => {
    if (!object.isMesh || object.isSkinnedMesh || object.isInstancedMesh) return;
    if (!object.material || Array.isArray(object.material)) return;
    if (object.morphTargetInfluences?.length) return;
    if (!object.visible || !object.geometry?.attributes?.position) return;
    for (let node = object; node && node !== model; node = node.parent) {
      if (node.userData.dynamic || protectedNodes.has(node)) return;
    }
    const target = targetOf(object);
    const geometry = object.geometry;
    const signature = Object.keys(geometry.attributes).sort().join('+');
    const key = [target.uuid, object.material.uuid, signature, geometry.index ? 1 : 0,
      object.castShadow ? 1 : 0, object.receiveShadow ? 1 : 0].join('|');
    if (!buckets.has(key)) buckets.set(key, { target, material: object.material, meshes: [] });
    buckets.get(key).meshes.push(object);
  });
  let merged = 0;
  for (const { target, material, meshes } of buckets.values()) {
    if (meshes.length < 2) continue;
    const toTarget = new T.Matrix4().copy(target.matrixWorld).invert();
    const geometries = [];
    for (const mesh of meshes) {
      const geometry = mesh.geometry.clone();
      geometry.applyMatrix4(new T.Matrix4().multiplyMatrices(toTarget, mesh.matrixWorld));
      geometries.push(geometry);
    }
    const combined = mergeGeometries(geometries, false);
    for (const geometry of geometries) geometry.dispose();
    if (!combined) continue;
    const mesh = new T.Mesh(combined, material);
    mesh.name = 'birlesik_' + (material.name || meshes[0].name || 'parca');
    mesh.castShadow = meshes[0].castShadow;
    mesh.receiveShadow = meshes[0].receiveShadow;
    mesh.renderOrder = meshes[0].renderOrder;
    target.add(mesh);
    for (const source of meshes) source.parent?.remove(source);
    merged++;
  }
  return merged;
}

function countMeshes(model) {
  let count = 0;
  model.traverse(object => { if (object.isMesh) count++; });
  return count;
}

function pivotAtObject(model, object) {
  const pivot = pivotAt(model, object.getWorldPosition(new T.Vector3()));
  pivot.attach(object);
  return pivot;
}

function repivot(model, object, hinge) {
  const box = new T.Box3().setFromObject(object);
  const point = box.getCenter(new T.Vector3());
  if (hinge === 'minZ') point.z = box.min.z;
  if (hinge === 'maxZ') point.z = box.max.z;
  point.y = box.max.y - 0.025;
  const pivot = pivotAt(model, point);
  pivot.attach(object);
  return pivot;
}

function buildWheels(model, config, size) {
  const mode = config.wheels?.mode ?? 'none';
  const radius = config.wheels?.radius ?? Math.min(0.38, size.y * 0.24);
  const axis = config.wheels?.axis ?? 'x';
  const steerAxis = config.wheels?.steerAxis ?? 'y';
  const order = config.wheels?.order ?? 'YXZ';
  const pivots = [];
  const add = (objects, front, steer) => {
    const box = new T.Box3();
    for (const object of objects) box.expandByObject(object);
    const center = box.getCenter(new T.Vector3());
    const pivot = new T.Group();
    pivot.position.copy(model.worldToLocal(center.clone()));
    pivot.rotation.order = order;
    pivot.userData.dynamic = true;
    model.add(pivot);
    for (const object of objects) pivot.attach(object);
    pivots.push({ pivot, front: Boolean(front), steer: Boolean(steer) });
  };
  if (mode === 'rvr') {
    const tires = [], parts = [];
    model.traverse(mesh => {
      if (!mesh.isMesh) return;
      if (/Wheel_Tire/.test(mesh.name)) tires.push(mesh);
      if (/wheels_3_elements/.test(mesh.name)) parts.push(mesh);
    });
    for (const tire of tires) {
      const center = boxCenter(tire);
      const group = parts.filter(part => boxCenter(part).distanceTo(center) < 0.36);
      add([...group, tire], center.z > 0, true);
    }
  } else if (mode === 'group') {
    const match = config.wheels.match;
    model.traverse(node => {
      if (!node.name) return;
      match.lastIndex = 0;
      if (!match.test(node.name)) return;
      const box = new T.Box3().setFromObject(node);
      if (box.isEmpty()) return;
      const center = box.getCenter(new T.Vector3());
      const pivot = new T.Group();
      pivot.position.copy(model.worldToLocal(center.clone()));
      pivot.rotation.order = order;
      pivot.userData.dynamic = true;
      model.add(pivot);
      pivot.attach(node);
      const isFront = config.wheels.front === 'front' ? /front/i.test(node.name) : center.z > 0;
      pivots.push({ pivot, front: isFront, steer: Boolean(config.wheels.steer) });
    });
  } else if (mode === 'individual') {
    const match = config.wheels.match;
    const objects = [];
    model.traverse(mesh => {
      if (!mesh.isMesh) return;
      // GLB'lerde tekerlek adı çoğu zaman mesh'in ebeveyn düğümünde durur.
      for (const name of [mesh.name, mesh.parent?.name]) {
        if (!name) continue;
        match.lastIndex = 0;
        if (match.test(name)) { objects.push(mesh); break; }
      }
    });
    for (const object of objects) {
      const center = boxCenter(object);
      const front = config.wheels.front === 'zPositive' ? center.z > 0 : false;
      add([object], front, config.wheels.steer);
    }
  }
  return {
    update(dt, speed, steering) {
      for (const { pivot, front, steer } of pivots) {
        pivot.rotation[axis] += speed * dt / radius;
        if (front && steer) pivot.rotation[steerAxis] = steering;
      }
    },
  };
}

function buildPanels(model, config) {
  const actions = [null, null, null];
  const add = (index, label, parts) => {
    for (const part of parts) part.object.userData.dynamic = true;
    actions[index] = { label, parts, open: false };
  };
  if (config.panels?.mode === 'rvr') {
    ['Door_FL', 'Door_FR'].forEach((name, index) => {
      const door = model.getObjectByName(name);
      if (door) add(index, 'Kapı', [{
        object: door, axis: 'y', angle: [1.04, -1.04][index], rest: door.rotation.y,
      }]);
    });
    const skin = model.getObjectByName('Body_car_hood2');
    const lining = model.getObjectByName('Car_hood_elements');
    if (skin) {
      model.updateWorldMatrix(true, true);
      const limits = new T.Box3().setFromObject(skin);
      const center = limits.getCenter(new T.Vector3());
      center.set(center.x, limits.max.y - 0.04, limits.min.z + 0.06);
      const hood = pivotAt(model, center);
      hood.attach(skin);
      if (lining) hood.attach(lining);
      add(2, 'Kaput', [{ object: hood, axis: 'x', angle: -0.85, rest: 0 }]);
    }
  } else if (config.panels) {
    for (const door of config.panels.doors ?? []) {
      const node = model.getObjectByName(door.node);
      if (!node) continue;
      const index = door.side === 'right' ? 1 : 0;
      add(index, 'Kapı', [{
        object: node, axis: door.axis ?? 'y', angle: door.angle, rest: node.rotation.y,
      }]);
    }
    if (config.panels.hood) {
      const spec = config.panels.hood;
      const node = model.getObjectByName(spec.node);
      if (node) {
        const pivot = repivot(model, node, spec.hinge ?? 'minZ');
        add(2, spec.label ?? 'Kaput', [{ object: pivot, axis: 'x', angle: spec.angle, rest: 0 }]);
      }
    }
    if (config.panels.hatch) {
      const parts = [];
      for (const spec of config.panels.hatch.nodes ?? []) {
        const node = model.getObjectByName(spec.node);
        if (!node) continue;
        const pivot = pivotAtObject(model, node);
        parts.push({ object: pivot, axis: spec.axis ?? 'y', angle: spec.angle, rest: 0 });
      }
      if (parts.length) add(2, config.panels.hatch.label ?? 'Bagaj', parts);
    }
  }
  const labelOf = index => actions[index]?.label ?? (index === 2 ? 'Kaput' : 'Kapı');
  return {
    label: labelOf,
    available: index => Boolean(actions[index]),
    availability: () => actions.map(Boolean),
    toggle(index) {
      const action = actions[index];
      if (!action) return `${labelOf(index)} bu araçta yok.`;
      action.open = !action.open;
      return `${action.label} ${action.open ? 'açıldı' : 'kapandı'}`;
    },
    isOpen: index => Boolean(actions[index]?.open),
    set(index, open) {
      if (actions[index]) actions[index].open = open;
    },
    close() {
      for (const action of actions) if (action) action.open = false;
    },
    update(dt) {
      for (const action of actions) {
        if (!action) continue;
        for (const part of action.parts) {
          part.object.rotation[part.axis] = T.MathUtils.damp(part.object.rotation[part.axis],
            part.rest + (action.open ? part.angle : 0), 8.5, dt);
        }
      }
    },
  };
}

function addPlates(model, decorations, config, size, plateMaterial) {
  if (config.noPlate || config.aircraft) return;
  if (config.plate === 'nodes') {
    // Each holder has its own local axes; use measured outward face normals.
    for (const [name, normal] of [
      ['F_bamper_metal_number_logor_element', new T.Vector3(0, 0, 1)],
      ['number', new T.Vector3(0.0023, 0.2308, -0.973).normalize()],
    ]) {
      const holder = model.getObjectByName(name);
      if (!holder?.geometry) continue;
      const positions = holder.geometry.getAttribute('position');
      holder.geometry.computeBoundingBox();
      const center = holder.geometry.boundingBox.getCenter(new T.Vector3());
      let surface = -Infinity;
      const vertex = new T.Vector3();
      for (let i = 0; i < positions.count; i++) {
        surface = Math.max(surface, vertex.fromBufferAttribute(positions, i).dot(normal));
      }
      const sign = new T.Mesh(new T.PlaneGeometry(0.498, 0.085), plateMaterial);
      sign.lookAt(normal);
      sign.position.copy(center).addScaledVector(normal, surface - center.dot(normal) + 0.0005);
      holder.add(sign);
    }
    return;
  }
  const width = T.MathUtils.clamp(size.x * 0.34, 0.34, 0.62);
  const height = width * 0.17;
  const y = size.y * (config.plateY ?? 0.36);
  const front = new T.Mesh(new T.PlaneGeometry(width, height), plateMaterial);
  front.position.set(0, y, size.z / 2 + 0.02);
  decorations.add(front);
  const rear = new T.Mesh(new T.PlaneGeometry(width, height), plateMaterial);
  rear.position.set(0, y, -size.z / 2 - 0.02);
  rear.rotation.y = Math.PI;
  decorations.add(rear);
}

function addInterior(decorations, config) {
  const spec = config.interior;
  if (!spec) return null;
  const trim = new T.MeshStandardMaterial({
    color: 0x3a3f45, emissive: 0x0d1013, emissiveIntensity: 0.9, roughness: 0.84, metalness: 0.06
  });
  const dark = new T.MeshStandardMaterial({
    color: 0x16191c, emissive: 0x050607, emissiveIntensity: 0.8, roughness: 0.7
  });
  const face = new T.MeshStandardMaterial({ color: 0x0a0c0e, roughness: 0.4 });
  const mark = new T.MeshBasicMaterial({ color: 0xd8dde2 });
  const chrome = new T.MeshStandardMaterial({ color: 0xb9c0c7, metalness: 0.75, roughness: 0.3 });
  const { x, y, z, width, wheelY, wheelZ, radius } = spec;
  const driverX = spec.wheelX ?? x;
  const group = new T.Group();
  const add = (geometry, material, px, py, pz, rotation = [0, 0, 0]) => {
    const mesh = new T.Mesh(geometry, material);
    mesh.position.set(px, py, pz);
    mesh.rotation.set(...rotation);
    group.add(mesh);
    return mesh;
  };
  add(new T.BoxGeometry(width, 0.16, 0.62), trim, x, y, z);
  add(new T.BoxGeometry(width - 0.16, 0.52, 0.20), dark, x, y - 0.32, z + 0.18);
  add(new T.BoxGeometry(width - 0.10, 0.028, 0.02), chrome, x, y + 0.075, z - 0.315);
  add(new T.BoxGeometry(0.36, 0.15, 0.07), dark, driverX, y + 0.18, z - 0.285);
  for (const dx of [-0.095, 0.095]) {
    add(new T.CircleGeometry(0.056, 24), face, driverX + dx, y + 0.18, z - 0.325, [0, Math.PI, 0]);
    add(new T.TorusGeometry(0.059, 0.006, 8, 28), chrome, driverX + dx, y + 0.18, z - 0.328);
    add(new T.BoxGeometry(0.004, 0.040, 0.004), mark, driverX + dx, y + 0.195, z - 0.330);
    add(new T.CircleGeometry(0.008, 12), chrome, driverX + dx, y + 0.18, z - 0.331, [0, Math.PI, 0]);
    for (let tick = 0; tick < 8; tick++) {
      const angle = -Math.PI * 0.72 + tick * Math.PI * 0.48;
      add(new T.BoxGeometry(0.004, 0.011, 0.003), mark,
        driverX + dx + Math.sin(angle) * 0.043, y + 0.18 + Math.cos(angle) * 0.043, z - 0.330,
        [0, 0, -angle]);
    }
  }
  add(new T.BoxGeometry(0.34, 0.24, 0.05), dark, x - 0.02, y - 0.06, z - 0.32);
  add(new T.BoxGeometry(0.27, 0.09, 0.012), face, x - 0.02, y - 0.02, z - 0.345);
  add(new T.BoxGeometry(0.10, 0.10, 0.014), chrome, x - width * 0.38, y - 0.03, z - 0.335);
  add(new T.BoxGeometry(0.10, 0.10, 0.014), chrome, x + width * 0.38, y - 0.03, z - 0.335);
  const wheel = new T.Group();
  wheel.position.set(driverX, wheelY, wheelZ);
  wheel.rotation.x = -0.42;
  wheel.add(new T.Mesh(new T.TorusGeometry(radius, 0.027, 12, 36), trim));
  for (const angle of [0, Math.PI / 3, -Math.PI / 3]) {
    const spoke = new T.Mesh(new T.BoxGeometry(radius * 1.72, 0.032, 0.022), dark);
    spoke.rotation.z = angle;
    wheel.add(spoke);
  }
  const hub = new T.Mesh(new T.CylinderGeometry(0.068, 0.074, 0.075, 16), dark);
  hub.rotation.x = Math.PI / 2;
  wheel.add(hub);
  const cap = new T.Mesh(new T.CircleGeometry(0.052, 20), dark);
  cap.rotation.y = Math.PI;
  cap.position.z = -0.040;
  wheel.add(cap);
  const badge = new T.Mesh(new T.TorusGeometry(0.056, 0.005, 8, 24), chrome);
  badge.position.z = -0.043;
  wheel.add(badge);
  group.add(wheel);
  add(new T.CylinderGeometry(0.045, 0.052, 0.34, 12), dark,
    driverX, wheelY - 0.09, wheelZ + 0.17, [Math.PI / 2 + 0.42, 0, 0]);
  add(new T.BoxGeometry(0.30, 0.085, 0.032), dark, x, 2.34, z + 0.02);
  add(new T.BoxGeometry(0.035, 0.10, 0.03), dark, x, 2.40, z + 0.02);
  group.visible = false;
  group.userData.wheel = wheel;
  decorations.add(group);
  return group;
}

function addTruckBed(decorations, config, size) {
  if (!config.truckBed) return;
  const bed = new T.Group();
  const wood = new T.MeshStandardMaterial({ color: 0x6f5236, roughness: 0.88 });
  const steel = new T.MeshStandardMaterial({ color: 0x3b4046, roughness: 0.55, metalness: 0.45 });
  const bedW = Math.min(2.34, size.x * 0.96);
  const bedL = Math.max(3.6, size.z * 0.52);
  const bedZ = -size.z * 0.22;
  const floorY = 1.06;

  // Ahşap taban
  const floor = new T.Mesh(new T.BoxGeometry(bedW, 0.09, bedL), wood);
  floor.position.set(0, floorY, bedZ);
  bed.add(floor);

  // Çelik yan ve arka kapaklar
  const wallH = 0.58;
  for (const s of [-1, 1]) {
    const side = new T.Mesh(new T.BoxGeometry(0.08, wallH, bedL), steel);
    side.position.set(s * (bedW / 2 - 0.04), floorY + wallH / 2 + 0.04, bedZ);
    bed.add(side);
  }
  const frontWall = new T.Mesh(new T.BoxGeometry(bedW, wallH + 0.18, 0.08), steel);
  frontWall.position.set(0, floorY + (wallH + 0.18) / 2 + 0.04, bedZ + bedL / 2 - 0.04);
  bed.add(frontWall);
  const tailGate = new T.Mesh(new T.BoxGeometry(bedW, wallH, 0.08), steel);
  tailGate.position.set(0, floorY + wallH / 2 + 0.04, bedZ - bedL / 2 + 0.04);
  bed.add(tailGate);

  decorations.add(bed);
}

function addAsxPack(model, decorations, config) {
  if (!config.asxPack) return null;
  const asxGroup = new T.Group();
  const chrome = new T.MeshStandardMaterial({ color: 0xe0e0e0, metalness: 0.95, roughness: 0.15 });
  const rubber = new T.MeshStandardMaterial({ color: 0x1f2122, roughness: 0.85 });

  // 1. Ön krom koruma demiri (Bullbar - asx dış.jpg)
  const barZ = 2.18;
  const barY = 0.32;
  const mainBar = new T.Mesh(new T.CylinderGeometry(0.038, 0.038, 1.48, 16).rotateZ(Math.PI / 2), chrome);
  mainBar.position.set(0, barY, barZ);
  asxGroup.add(mainBar);

  for (const s of [-1, 1]) {
    const elbow = new T.Mesh(new T.CylinderGeometry(0.038, 0.038, 0.22, 12).rotateX(Math.PI / 4), chrome);
    elbow.position.set(s * 0.74, barY + 0.06, barZ - 0.07);
    asxGroup.add(elbow);

    // Şasi montaj ayakları
    const mount = new T.Mesh(new T.BoxGeometry(0.04, 0.04, 0.35), rubber);
    mount.position.set(s * 0.45, barY - 0.02, barZ - 0.16);
    asxGroup.add(mount);
  }

  // 2. Yan krom basamaklar (asx dış.jpg)
  for (const s of [-1, 1]) {
    const step = new T.Mesh(new T.CylinderGeometry(0.035, 0.035, 1.95, 14).rotateX(Math.PI / 2), chrome);
    step.position.set(s * 0.92, 0.26, 0.05);
    asxGroup.add(step);

    // Üst siyah basma pabuçları
    const pad = new T.Mesh(new T.BoxGeometry(0.06, 0.012, 1.6), rubber);
    pad.position.set(s * 0.92, 0.298, 0.05);
    asxGroup.add(pad);
  }

  // 3. Kokpit Android Multimedya Ekranı (asx iç dizaynı.jpg - doğrudan RVR Screen_Black materyaline)
  const [mc, mctx] = makeCanvas(512, 320);
  mctx.fillStyle = '#0f1d3a';
  mctx.fillRect(0, 0, 512, 320);
  mctx.fillStyle = '#1b5fc1';
  mctx.fillRect(24, 38, 170, 175);
  mctx.fillStyle = '#ffffff';
  mctx.font = 'bold 84px sans-serif';
  mctx.textAlign = 'center';
  mctx.fillText('♫', 109, 150);
  mctx.textAlign = 'left';
  mctx.font = 'bold 28px sans-serif';
  mctx.fillText('Müzik', 220, 88);
  mctx.font = '22px sans-serif';
  mctx.fillStyle = '#b9d6ff';
  mctx.fillText('17 KR 263 · ASX', 220, 132);
  mctx.fillText('Kepsut FM · Bluetooth', 220, 170);
  mctx.fillStyle = '#254a84';
  mctx.fillRect(24, 248, 464, 12);
  mctx.fillStyle = '#6ec2ff';
  mctx.fillRect(24, 248, 220, 12);

  const mTex = toTexture(mc);
  model.traverse(mesh => {
    if (!mesh.isMesh) return;
    for (const mat of materialsOf(mesh)) {
      if (mat?.name === 'Glass_Monitor') {
        mat.map = mTex;
        mat.emissive = new T.Color(0xffffff);
        mat.emissiveMap = mTex;
        mat.emissiveIntensity = 0.85;
        mat.transparent = false;
        mat.opacity = 1;
        mat.needsUpdate = true;
      }
    }
  });

  decorations.add(asxGroup);
  return asxGroup;
}

function addKoopDecal(decorations, config, size) {
  if (!config.koopDecal) return;
  const [c, ctx] = makeCanvas(512, 256);
  ctx.clearRect(0, 0, 512, 256);

  // Kırmızı daireli Kepsut Koop logosu (20230814_165340.jpg)
  ctx.fillStyle = '#cc1818';
  ctx.beginPath();
  ctx.arc(82, 128, 62, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 92px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('K', 82, 130);

  ctx.fillStyle = '#1f262c';
  ctx.font = 'bold 64px Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('KEPSUT', 162, 114);
  ctx.fillStyle = '#cc1818';
  ctx.font = 'bold 38px Arial, sans-serif';
  ctx.fillText('KOOP.', 166, 162);

  const tex = toTexture(c);
  const mat = new T.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.35, depthWrite: false });

  // Yan gövdeler
  const halfX = size.x * 0.5 + 0.015;
  for (const s of [-1, 1]) {
    const sign = new T.Mesh(new T.PlaneGeometry(1.5, 0.75), mat);
    sign.position.set(s * halfX, size.y * 0.66, -0.2);
    sign.rotation.y = s * Math.PI / 2;
    decorations.add(sign);
  }
  // Arka kapı üstü (20230814_165340.jpg)
  const rearSign = new T.Mesh(new T.PlaneGeometry(1.15, 0.56), mat);
  rearSign.position.set(0, size.y * 0.84, -size.z * 0.5 - 0.018);
  rearSign.rotation.y = Math.PI;
  decorations.add(rearSign);
}

function addCargo(decorations, config, size) {
  if (config.aircraft) return null;
  const spec = config.cargo ?? {
    x: [-0.21, 0.21], y: Math.max(0.5, size.y * 0.42), z: -(size.z / 2 - 0.62),
    size: [0.38, 0.30, 0.37],
  };
  const [width, height, depth] = spec.size;
  const cargo = new T.Group();
  for (const x of spec.x) {
    const carton = new T.Mesh(new T.BoxGeometry(width, height, depth),
      new T.MeshStandardMaterial({ color: 0xb4834f, roughness: 0.86 }));
    carton.position.set(x, spec.y, spec.z);
    cargo.add(carton);
    const tape = new T.Mesh(new T.BoxGeometry(0.055, height + 0.004, depth + 0.003),
      new T.MeshStandardMaterial({ color: 0xd3b783, roughness: 0.8 }));
    tape.position.copy(carton.position);
    cargo.add(tape);
  }
  cargo.visible = false;
  decorations.add(cargo);
  return cargo;
}

export function prepareVehicle(source, config, plateMaterial) {
  const model = source;
  const { bounds, size } = normalize(model, config);
  const paints = new Set();

  if (config.paint?.materials) {
    const names = new Set(config.paint.materials);
    model.traverse(mesh => {
      if (!mesh.isMesh) return;
      for (const material of materialsOf(mesh)) if (names.has(material?.name)) paints.add(material);
    });
  }
  for (const name of config.paint?.nodes ?? []) {
    const node = model.getObjectByName(name);
    node?.traverse(mesh => {
      if (!mesh.isMesh) return;
      const clones = materialsOf(mesh).map(material => {
        if (!material || material === plateMaterial) return material;
        if (/glass|window|lamp|light/i.test(material.name ?? '')) return material;
        const clone = material.clone();
        paints.add(clone);
        return clone;
      });
      mesh.material = Array.isArray(mesh.material) ? clones : clones[0];
    });
  }
  const firstPaint = [...paints][0];
  const defaultPaint = config.defaultPaint ??
    (firstPaint?.color ? '#' + firstPaint.color.getHexString() : '#bdbdbd');

  const glass = [];
  const turns = [];
  const hide = new Set(config.hideMaterials ?? []);
  const hideNodes = new Set(config.hideNodes ?? []);
  const darkInt = new Set(config.darkInterior ?? []);
  const steerParts = [];
  model.traverse(mesh => {
    if (hideNodes.has(mesh.name)) { mesh.visible = false; return; }
    if (!mesh.isMesh) return;
    if (darkInt.size) {
      for (const material of materialsOf(mesh)) {
        if (darkInt.has(material?.name)) {
          material.color.setHex(0x2b2f35);
          material.roughness = 0.84;
          material.metalness = 0.08;
        }
      }
    }
    if (config.greyRims) {
      for (const material of materialsOf(mesh)) {
        if (materialMatches(material, config.greyRims)) {
          material.map = null;
          material.color.setHex(0xa6adb4);
          material.metalness = 0.82;
          material.roughness = 0.28;
          material.needsUpdate = true;
        }
      }
    }
    if (config.steeringWheel?.match) {
      const m = config.steeringWheel.match;
      m.lastIndex = 0;
      if (m.test(mesh.name) || (mesh.parent?.name && m.test(mesh.parent.name))) {
        steerParts.push(mesh);
      }
    }
    if (config.glass) {
      const matchName = config.glass.test(mesh.name);
      config.glass.lastIndex = 0;
      const matchMat = materialsOf(mesh).some(material => materialMatches(material, config.glass));
      if (matchName || matchMat) glass.push(mesh);
    }
    if (hide.size && (hide.has(mesh.name) || materialsOf(mesh).some(material => hide.has(material?.name)))) {
      mesh.visible = false;
    }
    if (config.turnMaterials) {
      const matches = materialsOf(mesh).filter(material =>
        config.turnMaterials.includes(material?.name));
      if (!matches.length) return;
      const side = boxCenter(mesh).x > 0;
      for (const material of matches) {
        const clone = material.clone();
        clone.emissive.setHex(0xff8505);
        clone.emissiveIntensity = 0;
        if (Array.isArray(mesh.material)) {
          mesh.material = mesh.material.map(item => item === material ? clone : item);
        } else {
          mesh.material = clone;
        }
        turns.push({ material: clone, left: side });
      }
    }
  });

  let steerPivot = null;
  if (steerParts.length) {
    const sBox = new T.Box3();
    for (const part of steerParts) sBox.expandByObject(part);
    steerPivot = pivotAt(model, sBox.getCenter(new T.Vector3()));
    for (const part of steerParts) steerPivot.attach(part);
  }

  const decorations = new T.Group();
  addPlates(model, decorations, config, size, plateMaterial);
  addAsxPack(model, decorations, config);
  addKoopDecal(decorations, config, size);
  addTruckBed(decorations, config, size);
  const interior = addInterior(decorations, config);
  const cargo = addCargo(decorations, config, size);
  const panels = buildPanels(model, config);
  const wheels = buildWheels(model, config, size);

  // Kokpit içi sinyal göstergesi (sürücü görüşü açıkken yanıp söner)
  const cockpitSignals = new T.Group();
  const sigLeftMat = new T.MeshBasicMaterial({ color: 0x22ff66, transparent: true, opacity: 0.12 });
  const sigRightMat = new T.MeshBasicMaterial({ color: 0x22ff66, transparent: true, opacity: 0.12 });
  const mkArrow = (dir, mat) => {
    const s = new T.Shape();
    s.moveTo(dir * 0.018, 0);
    s.lineTo(-dir * 0.010, 0.012);
    s.lineTo(-dir * 0.010, -0.012);
    s.closePath();
    return new T.Mesh(new T.ShapeGeometry(s), mat);
  };
  const camSpec = config.camera ?? { cockpit: [0.1, 1.2, 0.3], target: 1.1 };
  const [cd, cy, cw] = camSpec.cockpit;
  const sigL = mkArrow(1, sigLeftMat);
  sigL.position.set(cw + 0.035, cy - 0.14, cd + 0.52);
  sigL.rotation.y = Math.PI;
  const sigR = mkArrow(-1, sigRightMat);
  sigR.position.set(cw - 0.035, cy - 0.14, cd + 0.52);
  sigR.rotation.y = Math.PI;
  cockpitSignals.add(sigL, sigR);
  cockpitSignals.visible = false;
  decorations.add(cockpitSignals);

  let trunk = null;
  let trunkOpen = false;
  if (config.hatch) {
    const node = model.getObjectByName(config.hatch.node);
    if (node) {
      const object = config.hatch.mode === 'rvr' ? node :
        repivot(model, node, config.hatch.hinge ?? 'maxZ');
      object.userData.dynamic = true;
      trunk = {
        object, axis: config.hatch.axis ?? 'x', angle: config.hatch.angle,
        rest: object.rotation[config.hatch.axis ?? 'x'],
      };
    }
  }
  const hatchAction = config.panels?.hatch ? 2 : null;
  const equipment = {
    cargo,
    hatch: Boolean(config.hatch || config.panels?.hatch),
    get open() {
      return hatchAction !== null ? panels.isOpen(hatchAction) : trunkOpen;
    },
    set open(value) {
      if (hatchAction !== null) panels.set(hatchAction, value);
      else trunkOpen = value;
    },
  };

  const needles = [];
  if (config.needles) {
    for (const [name, hub] of [['003', '002'], ['004', '005']]) {
      const needle = model.getObjectByName('elements_of_the_speedometer' + name);
      const boss = model.getObjectByName('elements_of_the_speedometer' + hub);
      if (!needle || !boss) continue;
      const pivot = pivotAt(model, boxCenter(boss));
      pivot.attach(needle);
      needles.push(pivot);
    }
  }

  if (config.roofCut) {
    for (const name of ['Ext_roof_body_color', 'Ineterior_roof']) {
      const roof = model.getObjectByName(name);
      if (!roof?.material) continue;
      roof.material = Array.isArray(roof.material)
        ? roof.material.map(material => material.clone()) : roof.material.clone();
      const material = Array.isArray(roof.material) ? roof.material[0] : roof.material;
      material.onBeforeCompile = shader => {
        shader.vertexShader = 'varying vec3 roofPoint;\n' + shader.vertexShader.replace(
          '#include <begin_vertex>', '#include <begin_vertex>\nroofPoint=position;');
        shader.fragmentShader = 'varying vec3 roofPoint;\n' + shader.fragmentShader.replace(
          '#include <clipping_planes_fragment>',
          '#include <clipping_planes_fragment>\nif(abs(roofPoint.x)<0.455 && roofPoint.z > -1.10 && roofPoint.z < 0.12) discard;');
      };
    }
    const pane = new T.Mesh(new T.BoxGeometry(0.93, 0.014, 1.24), new T.MeshPhysicalMaterial({
      color: 0x77999f, transparent: true, opacity: 0.42, roughness: 0.12, depthWrite: false,
    }));
    pane.position.set(0, 1.587, -0.49);
    model.add(pane);
  }

  // Kare başına çizim çağrısını düşür: sabit parçaları malzeme başına birleştir.
  const meshesBefore = countMeshes(model);
  const mergedGroups = mergeStaticMeshes(model, [...glass, steerPivot, ...needles]);
  const meshStats = { before: meshesBefore, after: countMeshes(model), mergedGroups };

  return {
    model,
    decorations,
    bounds,
    size,
    paints,
    defaultPaint,
    panels,
    equipment,
    steerPivot,
    meshStats,
    update(dt, speed, steering, rpm, left, right, inside) {
      panels.update(dt);
      wheels.update(dt, speed, steering);
      if (trunk) {
        trunk.object.rotation[trunk.axis] = T.MathUtils.damp(
          trunk.object.rotation[trunk.axis], trunk.rest + (trunkOpen ? trunk.angle : 0), 7, dt);
      }
      for (const { material, left: lampLeft } of turns) {
        material.emissiveIntensity = (lampLeft ? left : right) ? 3.8 : 0;
      }
      cockpitSignals.visible = Boolean(inside);
      sigLeftMat.opacity = left ? 0.98 : 0.12;
      sigRightMat.opacity = right ? 0.98 : 0.12;
      for (const mesh of glass) mesh.visible = !inside;
      if (interior) {
        interior.visible = inside;
        if (interior.userData.wheel) interior.userData.wheel.rotation.z = steering * 2.8;
      }
      if (steerPivot) {
        const axis = config.steeringWheel?.axis ?? 'z';
        steerPivot.rotation[axis] = steering * (config.steeringWheel?.ratio ?? 2.6);
      }
      if (needles[0]) needles[0].rotation.z = Math.min(1, Math.abs(speed) * 3.6 / 180) * 4.25;
      if (needles[1]) needles[1].rotation.z = Math.min(1, rpm / 8000) * 4.25;
    },
  };
}

export function prepareScenery(source, config) {
  const model = source;
  const { bounds, size } = normalize(model, config);
  mergeStaticMeshes(model);
  const group = new T.Group();
  group.add(model);
  return { group, model, bounds, size };
}
