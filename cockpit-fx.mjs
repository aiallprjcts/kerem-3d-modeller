// Kokpit görsel efektleri: çift far/stop/sinyal ışıkları, canlı gösterge
// paneli (5 tema + KAAN Fighter HUD) ve gerçek zamanlı dikiz aynası.
// Tarayıcıda `import * as T from 'three'` ile çalışır, dış paket kullanmaz.
// Araç yerel eksenleri: ileri +Z, yukarı +Y, sol +X.
//
// Kullanım:
//   const lights = createVehicleLighting(carGroup, getVehicleSpec('r34'));
//   lights.update({ headlights: true, braking: false, gear: 1 }, nightFactor);
//   const cluster = createDynamicCluster(panelEl);
//   cluster.setVehicle('r34'); cluster.update({ kmh: 90, rpm: 3200, gear: 3 });
//   const mirror = createRearMirror(renderer); mirror.attachTo(carGroup); mirror.update(camera, scene);
import * as T from 'three';
import { getVehicleSpec } from './vehicle-specs.mjs';

const clamp = (value, min, max) => Math.min(max, Math.max(min, Number.isFinite(value) ? value : min));
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = t => {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
};
const nowMs = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const toVector = (value, fallback) => new T.Vector3(
  ...(Array.isArray(value) && value.length >= 3 ? value.slice(0, 3) : fallback),
);

// ---------------------------------------------------------------------------
// 1) Araç ışıkları
// ---------------------------------------------------------------------------

let flareTexture = null;
function getFlareTexture() {
  if (flareTexture) return flareTexture;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0.0, 'rgba(255,255,248,1)');
  gradient.addColorStop(0.18, 'rgba(255,248,214,0.92)');
  gradient.addColorStop(0.45, 'rgba(255,224,150,0.38)');
  gradient.addColorStop(0.72, 'rgba(255,196,90,0.11)');
  gradient.addColorStop(1.0, 'rgba(255,170,40,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  flareTexture = new T.CanvasTexture(canvas);
  flareTexture.colorSpace = T.SRGBColorSpace;
  flareTexture.needsUpdate = true;
  return flareTexture;
}

function measureLights(carGroup, spec) {
  if (spec?.lights) {
    return {
      frontLeft: toVector(spec.lights.frontLeft, [0.6, 0.7, 2]),
      frontRight: toVector(spec.lights.frontRight, [-0.6, 0.7, 2]),
      rearLeft: toVector(spec.lights.rearLeft, [0.6, 0.8, -2]),
      rearRight: toVector(spec.lights.rearRight, [-0.6, 0.8, -2]),
    };
  }
  const box = new T.Box3().setFromObject(carGroup);
  const size = box.getSize(new T.Vector3());
  const halfWidth = Math.max(0.45, size.x / 2 - 0.22);
  const front = Math.max(0.8, size.z / 2 - 0.12);
  return {
    frontLeft: [halfWidth, Math.max(0.55, size.y * 0.45), front],
    frontRight: [-halfWidth, Math.max(0.55, size.y * 0.45), front],
    rearLeft: [halfWidth, Math.max(0.55, size.y * 0.45), -front],
    rearRight: [-halfWidth, Math.max(0.55, size.y * 0.45), -front],
  };
}

/**
 * Araca çift ön far konisi, görünür far parlaması (flare), sağ/sol stop,
 * geri vites ve sinyal lambaları ekler.
 *
 * @param {T.Object3D} carGroup Aracın kök grubu (yerel eksen: +Z ileri).
 * @param {object} spec vehicle-specs.mjs kaydı (lights alanı kullanılır).
 * @returns {{group: T.Group, update: Function, setHeadlights: Function,
 *   headlights: object[], brakeLights: object[], reverseLights: object[],
 *   signals: object, dispose: Function}}
 */
export function createVehicleLighting(carGroup, spec) {
  if (!carGroup?.isObject3D) throw new TypeError('createVehicleLighting: carGroup bir THREE.Object3D olmalı');

  const anchor = measureLights(carGroup, spec);
  const group = new T.Group();
  group.name = 'VehicleLighting';
  carGroup.add(group);

  const lensGeometry = new T.SphereGeometry(1, 16, 10);
  const headMaterial = new T.MeshStandardMaterial({
    color: 0x2a3033, emissive: 0xfff0c4, emissiveIntensity: 0, roughness: 0.22, metalness: 0.15, toneMapped: false,
  });
  const brakeMaterialLeft = new T.MeshStandardMaterial({
    color: 0x3a0704, emissive: 0xff1608, emissiveIntensity: 0.12, roughness: 0.3, metalness: 0.05, toneMapped: false,
  });
  const brakeMaterialRight = brakeMaterialLeft.clone();
  const reverseMaterialLeft = new T.MeshStandardMaterial({
    color: 0x2c2c2c, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.3, metalness: 0.05, toneMapped: false,
  });
  const reverseMaterialRight = reverseMaterialLeft.clone();
  const signalMaterialFrontLeft = new T.MeshStandardMaterial({
    color: 0x3a2200, emissive: 0xff9a12, emissiveIntensity: 0, roughness: 0.35, toneMapped: false,
  });
  const signalMaterialFrontRight = signalMaterialFrontLeft.clone();
  const signalMaterialRearLeft = signalMaterialFrontLeft.clone();
  const signalMaterialRearRight = signalMaterialFrontLeft.clone();

  const makeLens = (material, position, scale) => {
    const mesh = new T.Mesh(lensGeometry, material);
    mesh.position.copy(position);
    mesh.scale.set(scale[0], scale[1], scale[2]);
    mesh.renderOrder = 1;
    group.add(mesh);
    return mesh;
  };

  const makeFlare = (position, color, size, opacity = 0) => {
    const material = new T.SpriteMaterial({
      map: getFlareTexture(), color, transparent: true, opacity,
      blending: T.AdditiveBlending, depthWrite: false, depthTest: true, toneMapped: false,
    });
    const sprite = new T.Sprite(material);
    sprite.position.copy(position);
    sprite.scale.set(size, size, 1);
    sprite.renderOrder = 2;
    group.add(sprite);
    return sprite;
  };

  const headlights = [];
  const frontSignalLenses = [];
  const brakeLights = [];
  const reverseLights = [];
  const rearSignalLenses = [];
  const brakeFlares = [];
  const reverseFlares = [];

  for (const side of [{ key: 'Left', sign: 1 }, { key: 'Right', sign: -1 }]) {
    const frontPoint = anchor[`front${side.key}`];
    const rearPoint = anchor[`rear${side.key}`];

    // Ön far: görünür cam + iki ayrı spot konisi.
    const headLens = makeLens(headMaterial, frontPoint, [0.11, 0.058, 0.028]);
    headLens.visible = false;
    const beam = new T.SpotLight(0xfff2d2, 0, 64, 0.42, 0.55, 1.25);
    beam.position.copy(frontPoint);
    beam.castShadow = false;
    const target = new T.Object3D();
    target.position.set(frontPoint.x * 1.35, Math.max(0.05, frontPoint.y * 0.2), frontPoint.z + 30);
    group.add(beam, target);
    beam.target = target;
    const flare = makeFlare(frontPoint.clone().add(new T.Vector3(0, 0.01, 0.06)), 0xfff1c2, 0.85);
    headlights.push({ side: side.key, lens: headLens, beam, target, flare, position: frontPoint.clone() });

    // Ön sinyal (farın köşesinde, kaporta sınırları içinde).
    const frontSignalMaterial = side.key === 'Left' ? signalMaterialFrontLeft : signalMaterialFrontRight;
    const frontSignalMesh = makeLens(frontSignalMaterial,
      new T.Vector3(frontPoint.x * 0.98, frontPoint.y - 0.04, frontPoint.z + 0.01), [0.065, 0.04, 0.025]);
    frontSignalMesh.visible = false;
    frontSignalLenses.push({
      material: frontSignalMaterial,
      mesh: frontSignalMesh,
    });

    // Stop lambası.
    const brakeMaterial = side.key === 'Left' ? brakeMaterialLeft : brakeMaterialRight;
    const brakeMesh = makeLens(brakeMaterial, rearPoint, [0.125, 0.055, 0.028]);
    brakeMesh.visible = false;
    const brakeFlare = makeFlare(rearPoint.clone().add(new T.Vector3(0, 0, -0.05)), 0xff2a12, 0.48);
    brakeLights.push({
      material: brakeMaterial,
      mesh: brakeMesh,
      flare: brakeFlare,
    });
    brakeFlares.push(brakeFlare);

    // Geri vites lambası (stop lambasının iç tarafında, beyaz).
    const reverseMaterial = side.key === 'Left' ? reverseMaterialLeft : reverseMaterialRight;
    const reverseMesh = makeLens(reverseMaterial,
      new T.Vector3(rearPoint.x * 0.55, rearPoint.y - 0.02, rearPoint.z - 0.01), [0.075, 0.048, 0.028]);
    reverseMesh.visible = false;
    const reverseFlare = makeFlare(
      new T.Vector3(rearPoint.x * 0.55, rearPoint.y - 0.02, rearPoint.z - 0.06), 0xffffff, 0.36);
    reverseLights.push({
      material: reverseMaterial,
      mesh: reverseMesh,
      flare: reverseFlare,
    });
    reverseFlares.push(reverseFlare);

    // Arka sinyal (stop lambasının dış köşesi, kaporta içinde).
    const rearSignalMaterial = side.key === 'Left' ? signalMaterialRearLeft : signalMaterialRearRight;
    const rearSignalMesh = makeLens(rearSignalMaterial,
      new T.Vector3(rearPoint.x * 0.96, rearPoint.y + 0.01, rearPoint.z - 0.01), [0.06, 0.04, 0.025]);
    rearSignalMesh.visible = false;
    rearSignalLenses.push({
      material: rearSignalMaterial,
      mesh: rearSignalMesh,
    });
  }

  const rearCenterZ = (anchor.rearLeft.z + anchor.rearRight.z) / 2;
  const brakePoint = new T.PointLight(0xff2208, 0, 8, 1.7);
  brakePoint.position.set(0, anchor.rearLeft.y, rearCenterZ - 0.15);
  const reversePoint = new T.PointLight(0xffffff, 0, 6, 1.8);
  reversePoint.position.set(0, anchor.rearLeft.y - 0.05, rearCenterZ - 0.2);
  group.add(brakePoint, reversePoint);

  let manualHeadlights = null;
  let disposed = false;

  function setHeadlights(value) {
    manualHeadlights = value === null || value === undefined ? null : Boolean(value);
  }

  function update(telemetry = {}, nightFactor) {
    if (disposed) return;
    const night = clamp(nightFactor ?? telemetry?.nightFactor ?? 0, 0, 1);
    const headOn = manualHeadlights ?? (telemetry?.headlights ?? night > 0.3);
    const beamIntensity = headOn ? 22 + 34 * night : 0;
    headMaterial.emissiveIntensity = headOn ? 2.4 + 4.6 * night : 0;
    for (const head of headlights) {
      head.lens.visible = headOn;
      head.beam.intensity = beamIntensity;
      head.flare.material.opacity = headOn ? 0.22 + 0.78 * night : 0;
      head.flare.visible = headOn;
    }

    const braking = Boolean(
      telemetry?.brakeLights ?? telemetry?.braking ?? (Number(telemetry?.brake ?? 0) > 0.04),
    );
    const gear = Number(telemetry?.gear ?? 1);
    const reversing = Boolean(telemetry?.reverseLights ?? telemetry?.reverse ?? gear < 0);
    const tailGlow = headOn ? 0.55 + 0.35 * night : 0;
    const brakeGlow = braking ? 5.2 : tailGlow;
    brakeMaterialLeft.emissiveIntensity = brakeGlow;
    brakeMaterialRight.emissiveIntensity = brakeGlow;
    brakePoint.intensity = braking ? 4.2 : 0;
    for (const brake of brakeLights) {
      brake.mesh.visible = braking || headOn;
      brake.flare.material.opacity = braking ? 0.55 + 0.35 * night : 0;
      brake.flare.visible = braking;
    }

    const reverseGlow = reversing ? 4.4 : 0;
    reverseMaterialLeft.emissiveIntensity = reverseGlow;
    reverseMaterialRight.emissiveIntensity = reverseGlow;
    reversePoint.intensity = reversing ? 3.2 : 0;
    for (const light of reverseLights) {
      light.mesh.visible = reversing;
      light.flare.material.opacity = reversing ? 0.6 : 0;
      light.flare.visible = reversing;
    }

    const hazard = Boolean(telemetry?.hazards);
    const leftBlink = hazard || Boolean(telemetry?.signalLeft ?? telemetry?.leftSignal ?? telemetry?.left);
    const rightBlink = hazard || Boolean(telemetry?.signalRight ?? telemetry?.rightSignal ?? telemetry?.right);
    const blinkOn = telemetry?.signalPhase !== undefined
      ? Boolean(telemetry.signalPhase)
      : (nowMs() % 820) < 410;
    const nativeTurns = Boolean(spec?.hasNativeTurnSignals);
    const leftOn = !nativeTurns && leftBlink && blinkOn;
    const rightOn = !nativeTurns && rightBlink && blinkOn;
    signalMaterialFrontLeft.emissiveIntensity = leftOn ? 5.5 : 0;
    signalMaterialRearLeft.emissiveIntensity = leftOn ? 4.5 : 0;
    signalMaterialFrontRight.emissiveIntensity = rightOn ? 5.5 : 0;
    signalMaterialRearRight.emissiveIntensity = rightOn ? 4.5 : 0;
    if (frontSignalLenses[0]) frontSignalLenses[0].mesh.visible = leftOn;
    if (rearSignalLenses[0]) rearSignalLenses[0].mesh.visible = leftOn;
    if (frontSignalLenses[1]) frontSignalLenses[1].mesh.visible = rightOn;
    if (rearSignalLenses[1]) rearSignalLenses[1].mesh.visible = rightOn;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    carGroup.remove(group);
    lensGeometry.dispose();
    for (const material of [
      headMaterial, brakeMaterialLeft, brakeMaterialRight, reverseMaterialLeft, reverseMaterialRight,
      signalMaterialFrontLeft, signalMaterialFrontRight, signalMaterialRearLeft, signalMaterialRearRight,
    ]) material.dispose();
    group.traverse(object => {
      if (object.isSprite) object.material.dispose();
    });
  }

  update({}, 0);

  return {
    group, update, setHeadlights, headlights, brakeLights, reverseLights,
    signals: { front: frontSignalLenses, rear: rearSignalLenses },
    frontSignalLenses, rearSignalLenses, brakeFlares, reverseFlares, dispose,
  };
}

// ---------------------------------------------------------------------------
// 2) Canlı gösterge paneli / Fighter HUD
// ---------------------------------------------------------------------------

const CLUSTER_W = 760;
const CLUSTER_H = 320;
const damp = (a, b, lambda, dt) => a + (b - a) * (1 - Math.exp(-lambda * Math.max(0, dt)));

function roundedPath(ctx, x, y, w, h, radius) {
  const r = Math.min(radius, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function paletteText(ctx, value, x, y, size = 16, color = '#ffffff', align = 'left', weight = '600', baseline = 'middle') {
  ctx.font = `${weight} ${size}px "Segoe UI", system-ui, -apple-system, sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  ctx.fillText(value, x, y);
}

function monoText(ctx, value, x, y, size = 16, color = '#ffffff', align = 'left', weight = '600', baseline = 'middle') {
  ctx.font = `${weight} ${size}px ui-monospace, "Cascadia Mono", Consolas, monospace`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  ctx.fillText(value, x, y);
}

function strokeArc(ctx, cx, cy, radius, start, end, color, width) {
  ctx.beginPath();
  ctx.arc(cx, cy, radius, start, end);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.stroke();
}

function dialNeedle(ctx, cx, cy, angle, length, color, width = 4, tail = 14) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(-tail, 0);
  ctx.lineTo(length, 0);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.restore();
}

function hub(ctx, cx, cy, radius, color, inner = '#111111') {
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, Math.max(1, radius * 0.42), 0, Math.PI * 2);
  ctx.fillStyle = inner;
  ctx.fill();
}

function indicatorArrow(ctx, x, y, direction, active, color) {
  ctx.save();
  ctx.globalAlpha = active ? 1 : 0.16;
  ctx.fillStyle = color;
  ctx.beginPath();
  if (direction < 0) {
    ctx.moveTo(x - 14, y);
    ctx.lineTo(x + 9, y - 11);
    ctx.lineTo(x + 9, y + 11);
  } else {
    ctx.moveTo(x + 14, y);
    ctx.lineTo(x - 9, y - 11);
    ctx.lineTo(x - 9, y + 11);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function background(ctx, top, bottom) {
  const gradient = ctx.createLinearGradient(0, 0, 0, CLUSTER_H);
  gradient.addColorStop(0, top);
  gradient.addColorStop(1, bottom);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, CLUSTER_W, CLUSTER_H);
}

function readTelemetry(spec, telemetry) {
  const t = telemetry ?? {};
  const rawSpeed = Number(t.kmh ?? (Number(t.speed) || 0) * 3.6);
  const speed = clamp(Math.abs(rawSpeed), 0, 4000);
  const rpm = clamp(Number(t.rpm ?? (spec?.idleRpm ?? 800)), 0, 14000);
  const gear = Number(t.gear ?? 1);
  const gearLabel = t.gearLabel ?? (gear < 0 ? 'R' : gear === 0 ? 'N' : String(gear));
  const redline = spec?.redlineRpm ?? 7000;
  const topSpeed = spec?.topSpeedKmh ?? 220;
  const boost = clamp(Number(t.boost ?? 0), 0, 6);
  const boostMax = Math.max(0.4, spec?.turboBoostBar ?? 1.2);
  const blinkOn = (nowMs() % 820) < 410;
  return {
    speed, rpm, gear, gearLabel, redline, topSpeed, boost, boostMax,
    throttle: clamp(Number(t.throttle ?? 0), 0, 1),
    brake: clamp(Number(t.brake ?? (t.braking ? 1 : 0)), 0, 1),
    load: clamp(Number(t.load ?? t.throttle ?? 0), 0, 1),
    left: blinkOn && Boolean(t.signalLeft ?? t.leftSignal ?? t.left),
    right: blinkOn && Boolean(t.signalRight ?? t.rightSignal ?? t.right),
    hazard: blinkOn && Boolean(t.hazards),
    fuel: clamp(Number(t.fuel ?? 0.68), 0, 1),
    temp: clamp(Number(t.coolantC ?? t.tempC ?? 88), -40, 140),
    night: clamp(Number(t.nightFactor ?? 0), 0, 1),
  };
}

/**
 * Seçilen aracın `dashTheme` değerine göre canlı bir gösterge paneli üretir.
 * KAAN seçiliyken kokpitte yeşil askeri Fighter HUD çizilir.
 *
 * @param {HTMLElement} [parentDom] Panelin ekleneceği kapsayıcı (yoksa body).
 * @returns {{el: HTMLElement, canvas: HTMLCanvasElement, update: Function,
 *   setVehicle: Function, setTheme: Function, destroy: Function}}
 */
export function createDynamicCluster(parentDom) {
  const root = document.createElement('div');
  root.className = 'vehicle-cluster';
  root.style.cssText = [
    'position:relative', 'width:100%', 'max-width:760px', 'margin:0 auto',
    'border-radius:14px', 'overflow:hidden', 'background:#05080b',
    'box-shadow:0 12px 34px rgba(0,0,0,.45), inset 0 0 0 1px rgba(255,255,255,.07)',
    'user-select:none', 'pointer-events:none',
  ].join(';');
  const canvas = document.createElement('canvas');
  canvas.width = CLUSTER_W;
  canvas.height = CLUSTER_H;
  canvas.style.cssText = 'display:block;width:100%;height:auto';
  canvas.setAttribute('aria-label', 'Araç gösterge paneli');
  root.appendChild(canvas);
  if (parentDom?.appendChild) parentDom.appendChild(root);

  const ctx = canvas.getContext('2d');
  let spec = null;
  let theme = 'modern-digital';
  let lastDraw = 0;
  let lastTime = nowMs();
  let drawnOnce = false;
  let odometer = 0;
  const shown = { speed: 0, rpm: 0, boost: 0, mach: 0 };

  function setTheme(next) {
    theme = next ?? spec?.dashTheme ?? 'modern-digital';
    root.dataset.theme = theme;
    drawnOnce = false;
  }

  function setVehicle(value) {
    const resolved = getVehicleSpec(value) ?? (value && typeof value === 'object' ? value : null);
    spec = resolved;
    setTheme(spec?.dashTheme ?? 'modern-digital');
    root.dataset.vehicle = spec?.id ?? '';
    root.setAttribute('aria-label', `${spec?.name ?? 'Araç'} gösterge paneli`);
    drawnOnce = false;
  }

  function update(telemetry = {}) {
    if (!ctx) return;
    const now = nowMs();
    if (drawnOnce && now - lastDraw < 32) return;
    const dt = Math.min(0.2, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    lastDraw = now;

    const data = readTelemetry(spec, telemetry);
    if (!drawnOnce) {
      shown.speed = data.speed;
      shown.rpm = data.rpm;
      shown.boost = data.boost;
    } else {
      shown.speed = damp(shown.speed, data.speed, 9, dt);
      shown.rpm = damp(shown.rpm, data.rpm, 12, dt);
      shown.boost = damp(shown.boost, data.boost, 8, dt);
    }
    odometer += (data.speed / 3600) * dt;

    ctx.clearRect(0, 0, CLUSTER_W, CLUSTER_H);
    if (theme === 'fighter-hud') drawFighterHud(ctx, spec, telemetry ?? {}, data, shown);
    else if (theme === 'jdm-amber') drawJdm(ctx, spec, data, odometer, shown);
    else if (theme === 'classic-analog') drawClassic(ctx, spec, data, odometer, shown);
    else if (theme === 'commercial-green') drawCommercial(ctx, spec, data, odometer, shown);
    else drawModern(ctx, spec, data, odometer, shown);
    drawnOnce = true;
  }

  function destroy() {
    root.remove?.();
    spec = null;
    drawnOnce = false;
  }

  setVehicle(null);
  return {
    el: root, canvas, update, setVehicle, setTheme, destroy,
    get spec() { return spec; },
    get theme() { return theme; },
    get odometer() { return odometer; },
  };
}

function drawJdm(ctx, spec, d, odometer, shown) {
  background(ctx, '#0c0904', '#000000');
  ctx.save();
  ctx.globalAlpha = 0.05;
  ctx.strokeStyle = '#ff9a2a';
  ctx.lineWidth = 1;
  for (let y = 0; y < CLUSTER_H; y += 4) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(CLUSTER_W, y);
    ctx.stroke();
  }
  ctx.restore();

  const amber = '#ffb347';
  const bright = '#ffe6b0';
  const dim = '#6b3d12';
  const hot = '#ff5b1a';
  const cx = 218;
  const cy = 176;
  const R = 128;
  const start = Math.PI * 0.75;
  const end = Math.PI * 2.25;
  const maxRpm = Math.max(8000, d.redline);
  strokeArc(ctx, cx, cy, R, start, end, '#2a1808', 10);
  strokeArc(ctx, cx, cy, R, start + (end - start) * (d.redline / maxRpm), end, '#7e1f10', 10);
  const rpmShown = clamp(shown.rpm, 0, maxRpm);
  strokeArc(ctx, cx, cy, R - 12, start, start + (end - start) * (rpmShown / maxRpm), amber, 4);

  ctx.save();
  ctx.font = '600 13px ui-monospace, "Cascadia Mono", Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let rpm = 0; rpm <= maxRpm; rpm += 500) {
    const angle = start + (end - start) * (rpm / maxRpm);
    const major = rpm % 1000 === 0;
    const inner = R - (major ? 20 : 12);
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
    ctx.lineTo(cx + Math.cos(angle) * (R - 4), cy + Math.sin(angle) * (R - 4));
    ctx.strokeStyle = major ? amber : dim;
    ctx.lineWidth = major ? 2 : 1;
    ctx.stroke();
    if (major) {
      ctx.fillStyle = rpm >= d.redline ? hot : '#c98a3c';
      ctx.fillText(String(rpm / 1000), cx + Math.cos(angle) * (R - 34), cy + Math.sin(angle) * (R - 34));
    }
  }
  ctx.restore();

  dialNeedle(ctx, cx, cy, start + (end - start) * (rpmShown / maxRpm), R - 26, hot, 5, 18);
  hub(ctx, cx, cy, 14, '#2b2b2b', '#0a0a0a');
  monoText(ctx, String(Math.round(shown.speed)).padStart(3, '0'), cx, cy + 66, 54, bright, 'center', '700');
  monoText(ctx, 'km/h', cx, cy + 100, 15, '#b5762c', 'center', '600');

  roundedPath(ctx, cx + 66, cy + 40, 58, 58, 10);
  ctx.fillStyle = 'rgba(255,140,30,.08)';
  ctx.fill();
  ctx.strokeStyle = dim;
  ctx.lineWidth = 1;
  ctx.stroke();
  monoText(ctx, d.gearLabel, cx + 95, cy + 70, 38, amber, 'center', '700');

  const shift = rpmShown / d.redline;
  for (let i = 0; i < 6; i++) {
    const on = shift > 0.55 + i * 0.07;
    ctx.beginPath();
    ctx.arc(470 + i * 42, 48, 6, 0, Math.PI * 2);
    ctx.fillStyle = !on ? '#221306' : shift > 0.97 ? hot : shift > 0.85 ? '#ffd166' : '#7de08a';
    if (on) {
      ctx.shadowColor = ctx.fillStyle;
      ctx.shadowBlur = 12;
    }
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  paletteText(ctx, 'NISSAN GT-R', 470, 88, 16, '#b5762c', 'left', '700');
  monoText(ctx, 'RB26DETT · ATTESA E-TS', 470, 110, 12, '#7d4d18', 'left', '500');
  monoText(ctx, 'TURBO', 470, 150, 12, '#c98a3c', 'left', '600');
  monoText(ctx, `${d.boost.toFixed(2)} bar`, 706, 150, 13, amber, 'right', '700');
  const bx = 470;
  const by = 163;
  const bw = 238;
  const bh = 16;
  roundedPath(ctx, bx, by, bw, bh, 6);
  ctx.fillStyle = '#1a0f05';
  ctx.fill();
  ctx.strokeStyle = dim;
  ctx.lineWidth = 1;
  ctx.stroke();
  const boostFill = clamp(shown.boost / d.boostMax, 0, 1);
  if (boostFill > 0.01) {
    const gradient = ctx.createLinearGradient(bx, 0, bx + bw, 0);
    gradient.addColorStop(0, '#ff8a1e');
    gradient.addColorStop(1, '#ffe08a');
    roundedPath(ctx, bx + 2, by + 2, Math.max(3, (bw - 4) * boostFill), bh - 4, 4);
    ctx.fillStyle = gradient;
    ctx.fill();
  }
  for (let i = 1; i < 8; i++) {
    ctx.beginPath();
    ctx.moveTo(bx + (bw * i) / 8, by + 2);
    ctx.lineTo(bx + (bw * i) / 8, by + bh - 2);
    ctx.strokeStyle = 'rgba(0,0,0,.55)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  monoText(ctx, `YAKIT ${Math.round(d.fuel * 100)}%`, 470, 200, 12, '#8a5a20', 'left', '600');
  monoText(ctx, `SU ${Math.round(d.temp)}°C`, 706, 200, 12, '#8a5a20', 'right', '600');
  monoText(ctx, 'AWD · 6 İLERİ', 470, 228, 12, '#6b3d12', 'left', '600');
  indicatorArrow(ctx, 40, 290, -1, d.left || d.hazard, '#7de08a');
  indicatorArrow(ctx, 720, 290, 1, d.right || d.hazard, '#7de08a');
  monoText(ctx, `ODO ${String(Math.floor(odometer)).padStart(6, '0')}`, 380, 300, 11, '#7d4d18', 'center', '500');
}


function drawModern(ctx, spec, d, odometer, shown) {
  background(ctx, '#06121c', '#02060a');
  ctx.save();
  ctx.strokeStyle = 'rgba(80,210,255,.06)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= CLUSTER_W; x += 40) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, CLUSTER_H);
    ctx.stroke();
  }
  for (let y = 0; y <= CLUSTER_H; y += 40) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(CLUSTER_W, y);
    ctx.stroke();
  }
  ctx.restore();

  const cyan = '#59e1ff';
  const white = '#eafcff';
  const muted = '#4f8fa4';
  indicatorArrow(ctx, 44, 26, -1, d.left || d.hazard, cyan);
  indicatorArrow(ctx, 716, 26, 1, d.right || d.hazard, cyan);
  paletteText(ctx, (spec?.short ?? 'ARAÇ').toUpperCase(), 76, 26, 14, cyan, 'left', '700');
  monoText(ctx, spec?.name ?? '—', 30, 48, 11, muted, 'left', '500');
  monoText(ctx, `${Math.round(shown.speed)} km/h`, 730, 48, 12, cyan, 'right', '600');

  const segments = 42;
  const x0 = 30;
  const y0 = 68;
  const segW = 700 / segments;
  for (let i = 0; i < segments; i++) {
    const ratio = i / segments;
    const filled = ratio < shown.rpm / d.redline;
    const hot = ratio >= 0.82;
    roundedPath(ctx, x0 + i * segW + 1, y0, segW - 2, 10, 2);
    ctx.fillStyle = filled ? (hot ? '#ff5566' : ratio > 0.7 ? cyan : '#2fbfe0') : '#0d2530';
    ctx.fill();
  }
  monoText(ctx, `${Math.round(shown.rpm)} d/d`, 730, 92, 11, muted, 'right', '500');

  roundedPath(ctx, 34, 118, 132, 138, 12);
  ctx.fillStyle = 'rgba(20,60,80,.35)';
  ctx.fill();
  ctx.strokeStyle = '#174657';
  ctx.lineWidth = 1;
  ctx.stroke();
  monoText(ctx, 'VİTES', 100, 146, 11, muted, 'center', '600');
  monoText(ctx, d.gearLabel, 100, 200, 72, white, 'center', '700');
  monoText(ctx, spec?.driveType ?? '', 100, 240, 11, cyan, 'center', '600');

  monoText(ctx, String(Math.round(shown.speed)), 390, 192, 112, white, 'center', '700');
  monoText(ctx, 'km/h', 390, 250, 15, cyan, 'center', '600');

  const stats = [
    ['TURBO', `${d.boost.toFixed(2)} bar`, clamp(shown.boost / d.boostMax, 0, 1), cyan],
    ['YAKIT', `${Math.round(d.fuel * 100)} %`, d.fuel, '#7de08a'],
    ['SU', `${Math.round(d.temp)} °C`, clamp(d.temp / 120, 0, 1), cyan],
  ];
  stats.forEach(([name, value, fill, color], index) => {
    const y = 122 + index * 56;
    monoText(ctx, name, 556, y, 11, muted, 'left', '600');
    monoText(ctx, value, 728, y, 15, cyan, 'right', '600');
    ctx.fillStyle = '#0c2530';
    ctx.fillRect(556, y + 10, 172, 5);
    ctx.fillStyle = color;
    ctx.fillRect(556, y + 10, 172 * fill, 5);
  });

  monoText(ctx, 'GAZ', 34, 288, 10, muted, 'left', '600');
  ctx.fillStyle = '#0c2530';
  ctx.fillRect(68, 284, 282, 6);
  ctx.fillStyle = cyan;
  ctx.fillRect(68, 284, 282 * d.throttle, 6);
  monoText(ctx, 'FREN', 410, 288, 10, muted, 'left', '600');
  ctx.fillStyle = '#0c2530';
  ctx.fillRect(452, 284, 274, 6);
  ctx.fillStyle = '#ff5566';
  ctx.fillRect(452, 284, 274 * d.brake, 6);
  monoText(ctx, `ODO ${String(Math.floor(odometer)).padStart(6, '0')} km`, 380, 308, 10, muted, 'center', '500');
}


function drawClassic(ctx, spec, d, odometer, shown) {
  background(ctx, '#0b0d10', '#000000');
  const face = ctx.createRadialGradient(380, 120, 40, 380, 170, 520);
  face.addColorStop(0, '#f3eddd');
  face.addColorStop(0.65, '#e4dcc8');
  face.addColorStop(1, '#cdc4ae');
  roundedPath(ctx, 14, 14, 732, 292, 20);
  ctx.fillStyle = face;
  ctx.fill();
  ctx.strokeStyle = '#2c3136';
  ctx.lineWidth = 6;
  ctx.stroke();
  roundedPath(ctx, 24, 24, 712, 272, 16);
  ctx.strokeStyle = 'rgba(90,80,60,.4)';
  ctx.lineWidth = 1;
  ctx.stroke();

  const ink = '#2b2620';
  const red = '#8c1c13';
  const speedCx = 204;
  const speedCy = 168;
  const speedR = 112;
  const start = Math.PI * 0.75;
  const end = Math.PI * 2.25;
  const maxSpeed = Math.ceil((d.topSpeed + 20) / 40) * 40;
  strokeArc(ctx, speedCx, speedCy, speedR, start, end, '#b9ae95', 2);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let kmh = 0; kmh <= maxSpeed; kmh += 20) {
    const angle = start + (end - start) * (kmh / maxSpeed);
    const major = kmh % 40 === 0;
    const inner = speedR - (major ? 15 : 8);
    ctx.beginPath();
    ctx.moveTo(speedCx + Math.cos(angle) * inner, speedCy + Math.sin(angle) * inner);
    ctx.lineTo(speedCx + Math.cos(angle) * (speedR - 2), speedCy + Math.sin(angle) * (speedR - 2));
    ctx.strokeStyle = major ? ink : '#7d725c';
    ctx.lineWidth = major ? 2 : 1;
    ctx.stroke();
    if (major) {
      ctx.font = '600 13px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = ink;
      ctx.fillText(String(kmh), speedCx + Math.cos(angle) * (speedR - 30), speedCy + Math.sin(angle) * (speedR - 30));
    }
  }
  ctx.restore();
  dialNeedle(ctx, speedCx, speedCy, start + (end - start) * clamp(shown.speed / maxSpeed, 0, 1), speedR - 22, red, 3, 16);
  hub(ctx, speedCx, speedCy, 10, '#8d8574', '#3a3630');
  paletteText(ctx, 'km/h', speedCx, speedCy + 58, 12, '#5f5747', 'center', '600');
  monoText(ctx, String(Math.round(shown.speed)), speedCx, speedCy + 30, 26, ink, 'center', '700');

  const tachCx = 552;
  const tachCy = 168;
  const tachR = 92;
  const tachMax = Math.max(7000, Math.ceil(d.redline / 500) * 500);
  strokeArc(ctx, tachCx, tachCy, tachR, start, end, '#b9ae95', 2);
  strokeArc(ctx, tachCx, tachCy, tachR, start + (end - start) * (d.redline / tachMax), end, 'rgba(160,32,24,.55)', 5);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let rpm = 0; rpm <= tachMax; rpm += 500) {
    const angle = start + (end - start) * (rpm / tachMax);
    const major = rpm % 1000 === 0;
    ctx.beginPath();
    ctx.moveTo(tachCx + Math.cos(angle) * (tachR - (major ? 14 : 7)), tachCy + Math.sin(angle) * (tachR - (major ? 14 : 7)));
    ctx.lineTo(tachCx + Math.cos(angle) * (tachR - 2), tachCy + Math.sin(angle) * (tachR - 2));
    ctx.strokeStyle = major ? ink : '#7d725c';
    ctx.lineWidth = major ? 2 : 1;
    ctx.stroke();
    if (major) {
      ctx.font = '600 11px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = ink;
      ctx.fillText(String(rpm / 1000), tachCx + Math.cos(angle) * (tachR - 26), tachCy + Math.sin(angle) * (tachR - 26));
    }
  }
  ctx.restore();
  dialNeedle(ctx, tachCx, tachCy, start + (end - start) * clamp(shown.rpm / tachMax, 0, 1), tachR - 20, red, 3, 12);
  hub(ctx, tachCx, tachCy, 9, '#8d8574', '#3a3630');
  paletteText(ctx, 'x1000 d/d', tachCx, tachCy + 52, 11, '#5f5747', 'center', '600');

  roundedPath(ctx, 350, 148, 56, 52, 6);
  ctx.fillStyle = 'rgba(255,255,255,.45)';
  ctx.fill();
  ctx.strokeStyle = '#8d8574';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  monoText(ctx, d.gearLabel, 378, 176, 32, ink, 'center', '700');
  paletteText(ctx, 'VİTES', 378, 138, 10, '#5f5747', 'center', '600');

  indicatorArrow(ctx, 344, 44, -1, d.left || d.hazard, '#1f7a2e');
  indicatorArrow(ctx, 412, 44, 1, d.right || d.hazard, '#1f7a2e');
  paletteText(ctx, (spec?.short ?? 'KLASİK').toUpperCase(), 380, 70, 12, '#5f5747', 'center', '700');

  ctx.fillStyle = '#d8d0bb';
  roundedPath(ctx, 336, 232, 84, 10, 4);
  ctx.fill();
  ctx.fillStyle = '#2f7a3a';
  roundedPath(ctx, 338, 234, Math.max(2, 80 * d.fuel), 6, 3);
  ctx.fill();
  paletteText(ctx, 'YAKIT', 378, 222, 9, '#5f5747', 'center', '600');
  monoText(ctx, `ODO ${String(Math.floor(odometer)).padStart(6, '0')}`, 552, 268, 12, ink, 'center', '600');
  paletteText(ctx, spec?.name ?? '', 204, 268, 10, '#5f5747', 'center', '500');
}


function drawCommercial(ctx, spec, d, odometer, shown) {
  background(ctx, '#03140c', '#010603');
  ctx.save();
  ctx.globalAlpha = 0.5;
  ctx.strokeStyle = 'rgba(80,255,150,.06)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= CLUSTER_W; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, CLUSTER_H);
    ctx.stroke();
  }
  for (let y = 0; y <= CLUSTER_H; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(CLUSTER_W, y);
    ctx.stroke();
  }
  ctx.restore();

  const green = '#57f08a';
  const soft = '#9dffbc';
  const dim = '#1d5b34';
  const warn = '#ffd166';

  roundedPath(ctx, 16, 16, 728, 288, 10);
  ctx.strokeStyle = dim;
  ctx.lineWidth = 1;
  ctx.stroke();
  roundedPath(ctx, 22, 22, 716, 276, 8);
  ctx.strokeStyle = 'rgba(87,240,138,.18)';
  ctx.stroke();

  paletteText(ctx, (spec?.short ?? 'TİCARİ').toUpperCase(), 34, 40, 13, green, 'left', '700');
  monoText(ctx, spec?.name ?? '', 34, 58, 10, dim, 'left', '500');
  monoText(ctx, spec?.driveType ? spec.driveType.toUpperCase() : '', 726, 40, 11, dim, 'right', '600');

  roundedPath(ctx, 30, 76, 300, 200, 8);
  ctx.fillStyle = 'rgba(87,240,138,.04)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(87,240,138,.22)';
  ctx.stroke();
  monoText(ctx, 'HIZ', 48, 98, 10, dim, 'left', '600');
  monoText(ctx, String(Math.round(shown.speed)), 180, 160, 84, soft, 'center', '700');
  monoText(ctx, 'km/h', 180, 206, 13, green, 'center', '600');
  ctx.fillStyle = 'rgba(87,240,138,.12)';
  roundedPath(ctx, 46, 228, 268, 8, 4);
  ctx.fill();
  const speedFill = clamp(shown.speed / Math.max(80, d.topSpeed), 0, 1);
  ctx.fillStyle = green;
  roundedPath(ctx, 46, 228, Math.max(3, 268 * speedFill), 8, 4);
  ctx.fill();
  for (let i = 1; i < 10; i++) {
    ctx.beginPath();
    ctx.moveTo(46 + (268 * i) / 10, 228);
    ctx.lineTo(46 + (268 * i) / 10, 236);
    ctx.strokeStyle = 'rgba(3,20,12,.8)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  monoText(ctx, `MENZİL ${Math.round(320 + d.fuel * 480)} km`, 180, 256, 10, dim, 'center', '500');

  monoText(ctx, 'VİTES', 378, 96, 10, dim, 'center', '600');
  roundedPath(ctx, 344, 108, 68, 64, 8);
  ctx.fillStyle = 'rgba(87,240,138,.08)';
  ctx.fill();
  ctx.strokeStyle = dim;
  ctx.stroke();
  monoText(ctx, d.gearLabel, 378, 140, 36, soft, 'center', '700');

  const tempRatio = clamp((d.temp + 40) / 160, 0, 1);
  monoText(ctx, 'MOTOR', 344, 202, 9, dim, 'left', '600');
  monoText(ctx, `${Math.round(d.temp)}°C`, 412, 202, 11, d.temp > 110 ? warn : green, 'right', '600');
  ctx.fillStyle = 'rgba(87,240,138,.12)';
  ctx.fillRect(344, 210, 68, 5);
  ctx.fillStyle = d.temp > 110 ? warn : green;
  ctx.fillRect(344, 210, 68 * tempRatio, 5);

  monoText(ctx, 'YAKIT', 344, 234, 9, dim, 'left', '600');
  monoText(ctx, `${Math.round(d.fuel * 100)}%`, 412, 234, 11, green, 'right', '600');
  ctx.fillStyle = 'rgba(87,240,138,.12)';
  ctx.fillRect(344, 242, 68, 5);
  ctx.fillStyle = green;
  ctx.fillRect(344, 242, 68 * d.fuel, 5);

  monoText(ctx, 'ADBLUE', 344, 266, 9, dim, 'left', '600');
  monoText(ctx, '%42', 412, 266, 10, green, 'right', '600');

  monoText(ctx, 'DEVİR', 440, 86, 10, dim, 'left', '600');
  monoText(ctx, `${Math.round(shown.rpm)} d/d`, 726, 86, 11, green, 'right', '600');
  const segments = 30;
  const barX = 440;
  const barW = 286;
  const segW = barW / segments;
  for (let i = 0; i < segments; i++) {
    const ratio = i / segments;
    const filled = ratio < shown.rpm / d.redline;
    ctx.fillStyle = filled ? (ratio >= 0.85 ? warn : green) : 'rgba(87,240,138,.12)';
    ctx.fillRect(barX + i * segW + 1, 96, segW - 2, 14);
  }

  monoText(ctx, 'TURBO', 440, 136, 10, dim, 'left', '600');
  monoText(ctx, `${d.boost.toFixed(2)} bar`, 726, 136, 11, green, 'right', '600');
  ctx.fillStyle = 'rgba(87,240,138,.12)';
  ctx.fillRect(440, 146, barW, 8);
  ctx.fillStyle = green;
  ctx.fillRect(440, 146, barW * clamp(shown.boost / d.boostMax, 0, 1), 8);

  monoText(ctx, 'YÜK', 440, 180, 10, dim, 'left', '600');
  monoText(ctx, `${Math.round(d.load * 100)}%`, 726, 180, 11, green, 'right', '600');
  ctx.fillStyle = 'rgba(87,240,138,.12)';
  ctx.fillRect(440, 190, barW, 8);
  ctx.fillStyle = soft;
  ctx.fillRect(440, 190, barW * d.load, 8);

  const badges = [['DPF', true], ['ABS', true], ['ESP', d.brake > 0.2]];
  badges.forEach(([name, on], index) => {
    const x = 440 + index * 62;
    roundedPath(ctx, x, 216, 52, 20, 4);
    ctx.fillStyle = on ? 'rgba(87,240,138,.12)' : 'rgba(87,240,138,.04)';
    ctx.fill();
    ctx.strokeStyle = on ? dim : 'rgba(87,240,138,.1)';
    ctx.stroke();
    monoText(ctx, name, x + 26, 227, 9, on ? green : 'rgba(87,240,138,.28)', 'center', '600');
  });

  monoText(ctx, `ODO ${String(Math.floor(odometer)).padStart(6, '0')} km`, 440, 262, 10, dim, 'left', '500');
  monoText(ctx, `${spec?.gearbox ?? ''}`, 726, 262, 9, dim, 'right', '500');

  indicatorArrow(ctx, 42, 290, -1, d.left || d.hazard, green);
  indicatorArrow(ctx, 718, 290, 1, d.right || d.hazard, green);
}


function hudHeadingTape(ctx, cx, y, heading, green, dim) {
  const width = 200;
  const span = 60;
  ctx.save();
  ctx.beginPath();
  ctx.rect(cx - width / 2, y - 16, width, 30);
  ctx.clip();
  for (let deg = Math.floor((heading - 40) / 10) * 10; deg <= heading + 40; deg += 10) {
    const x = cx + ((deg - heading) / span) * width;
    const norm = ((deg % 360) + 360) % 360;
    const major = norm % 30 === 0;
    ctx.beginPath();
    ctx.moveTo(x, y + (major ? 6 : 3));
    ctx.lineTo(x, y + 12);
    ctx.strokeStyle = major ? green : dim;
    ctx.lineWidth = 1;
    ctx.stroke();
    if (major) {
      const label = norm === 0 ? 'N' : norm === 90 ? 'E' : norm === 180 ? 'S' : norm === 270 ? 'W' : String(norm);
      monoText(ctx, label, x, y - 4, 9, green, 'center', '600');
    }
  }
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(cx, y - 12);
  ctx.lineTo(cx - 5, y - 18);
  ctx.lineTo(cx + 5, y - 18);
  ctx.closePath();
  ctx.fillStyle = green;
  ctx.fill();
}

function drawFighterHud(ctx, spec, telemetry, d, shown) {
  const t = telemetry ?? {};
  background(ctx, '#03150b', '#000502');
  ctx.save();
  ctx.strokeStyle = 'rgba(125,255,155,.05)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= CLUSTER_W; x += 26) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, CLUSTER_H);
    ctx.stroke();
  }
  for (let y = 0; y <= CLUSTER_H; y += 26) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(CLUSTER_W, y);
    ctx.stroke();
  }
  ctx.restore();

  const green = '#7dff9b';
  const bright = '#dcffe5';
  const dim = '#1e7040';
  const amber = '#ffcc55';
  const mach = Number(t.mach ?? shown.speed / 1225);
  const altitude = Number(t.altitude ?? t.alt ?? 0);
  const verticalSpeed = Number(t.verticalSpeed ?? t.vy ?? 0);
  const heading = Number(t.heading ?? 0);
  const gForce = Number(t.gForce ?? 1);
  const pitch = Number(t.pitch ?? 0);
  const roll = Number(t.roll ?? 0);
  const afterburner = Boolean(t.afterburner);

  roundedPath(ctx, 14, 14, 732, 292, 6);
  ctx.strokeStyle = dim;
  ctx.lineWidth = 1;
  ctx.stroke();
  const corners = [[14, 14, 1, 1], [746, 14, -1, 1], [14, 306, 1, -1], [746, 306, -1, -1]];
  ctx.strokeStyle = green;
  ctx.lineWidth = 2;
  for (const [x, y, sx, sy] of corners) {
    ctx.beginPath();
    ctx.moveTo(x + 22 * sx, y);
    ctx.lineTo(x, y);
    ctx.lineTo(x, y + 22 * sy);
    ctx.stroke();
  }

  paletteText(ctx, 'KAAN', 32, 36, 20, bright, 'left', '700');
  monoText(ctx, 'MMU · HAVA KUVVETLERİ', 32, 54, 9, dim, 'left', '500');
  monoText(ctx, `MAÇ ${mach.toFixed(2)}`, 728, 36, 14, green, 'right', '600');
  monoText(ctx, `G ${gForce.toFixed(1)}`, 728, 54, 10, dim, 'right', '500');
  hudHeadingTape(ctx, 380, 42, heading, green, dim);

  const cx = 380;
  const cy = 158;
  const pxPerDeg = 3.4;
  ctx.save();
  ctx.beginPath();
  ctx.rect(262, 68, 236, 180);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate((-roll * Math.PI) / 180);
  ctx.translate(0, pitch * pxPerDeg);
  ctx.strokeStyle = 'rgba(125,255,155,.5)';
  ctx.lineWidth = 1;
  for (let deg = -30; deg <= 30; deg += 10) {
    const y = -deg * pxPerDeg;
    const half = deg === 0 ? 104 : 58;
    ctx.beginPath();
    ctx.moveTo(-half, y);
    ctx.lineTo(-20, y);
    ctx.moveTo(20, y);
    ctx.lineTo(half, y);
    ctx.stroke();
    if (deg !== 0) {
      monoText(ctx, String(Math.abs(deg)), half + 14, y, 9, dim, 'left', '500');
      monoText(ctx, String(Math.abs(deg)), -half - 14, y, 9, dim, 'right', '500');
    }
  }
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = bright;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 7, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 30, cy);
  ctx.lineTo(cx - 11, cy);
  ctx.moveTo(cx + 11, cy);
  ctx.lineTo(cx + 30, cy);
  ctx.moveTo(cx, cy - 11);
  ctx.lineTo(cx, cy - 22);
  ctx.stroke();
  ctx.restore();

  const box = (x, y, w, h) => {
    ctx.beginPath();
    ctx.moveTo(x + 8, y);
    ctx.lineTo(x, y);
    ctx.lineTo(x, y + 8);
    ctx.moveTo(x + w - 8, y);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x + w, y + 8);
    ctx.moveTo(x, y + h - 8);
    ctx.lineTo(x, y + h);
    ctx.lineTo(x + 8, y + h);
    ctx.moveTo(x + w, y + h - 8);
    ctx.lineTo(x + w, y + h);
    ctx.lineTo(x + w - 8, y + h);
    ctx.strokeStyle = green;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  };

  box(30, 112, 208, 76);
  monoText(ctx, 'HIZ', 46, 128, 10, dim, 'left', '600');
  monoText(ctx, String(Math.round(shown.speed)), 46, 162, 40, bright, 'left', '700');
  monoText(ctx, 'km/h', 222, 168, 10, green, 'right', '600');
  monoText(ctx, `TAS ${Math.round(shown.speed * 0.54)} kt`, 46, 182, 9, dim, 'left', '500');

  box(522, 112, 208, 76);
  monoText(ctx, 'İRTİFA', 538, 128, 10, dim, 'left', '600');
  monoText(ctx, String(Math.round(altitude)), 538, 162, 36, bright, 'left', '700');
  monoText(ctx, 'm', 714, 168, 10, green, 'right', '600');
  monoText(ctx, `V/S ${verticalSpeed >= 0 ? '+' : ''}${Math.round(verticalSpeed)} m/s`, 538, 182, 9, dim, 'left', '500');

  monoText(ctx, 'GAZ', 32, 246, 9, dim, 'left', '600');
  ctx.fillStyle = 'rgba(125,255,155,.12)';
  ctx.fillRect(32, 254, 210, 8);
  ctx.fillStyle = afterburner ? amber : green;
  ctx.fillRect(32, 254, 210 * d.throttle, 8);
  for (let i = 1; i < 10; i++) {
    ctx.beginPath();
    ctx.moveTo(32 + (210 * i) / 10, 254);
    ctx.lineTo(32 + (210 * i) / 10, 262);
    ctx.strokeStyle = 'rgba(0,5,2,.8)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  monoText(ctx, afterburner ? 'ART YAKICI' : 'SEYİR', 242, 246, 9, afterburner ? amber : dim, 'right', '600');

  monoText(ctx, 'YAKIT', 32, 280, 9, dim, 'left', '600');
  ctx.fillStyle = 'rgba(125,255,155,.12)';
  ctx.fillRect(32, 288, 210, 6);
  ctx.fillStyle = d.fuel < 0.22 ? amber : green;
  ctx.fillRect(32, 288, 210 * d.fuel, 6);

  const warnings = [];
  if (t.stall) warnings.push('STALL');
  if (t.overspeed) warnings.push('AŞIRI HIZ');
  if (t.targetLocked ?? t.locked) warnings.push('HEDEF KİLİTLİ');
  if (t.gearDown) warnings.push('İNİŞ TAKIMI');
  if (warnings.length) {
    const blink = (nowMs() % 640) < 400;
    ctx.globalAlpha = blink ? 1 : 0.28;
    monoText(ctx, warnings.join('  ·  '), 380, 286, 12, amber, 'center', '700');
    ctx.globalAlpha = 1;
  }

  ctx.beginPath();
  ctx.arc(660, 246, 34, 0, Math.PI * 2);
  ctx.strokeStyle = dim;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(660, 246, 20, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(125,255,155,.18)';
  ctx.stroke();
  const sweep = (nowMs() / 1000) % (Math.PI * 2);
  ctx.beginPath();
  ctx.moveTo(660, 246);
  ctx.lineTo(660 + Math.cos(sweep) * 34, 246 + Math.sin(sweep) * 34);
  ctx.strokeStyle = 'rgba(125,255,155,.5)';
  ctx.stroke();
  const contacts = Array.isArray(t.contacts) ? t.contacts.slice(0, 6) : [];
  contacts.forEach((contact, index) => {
    const bearing = Number(contact?.bearing ?? index * 60);
    const range = clamp(Number(contact?.range ?? 0.6), 0, 1);
    const angle = (bearing * Math.PI) / 180;
    const x = 660 + Math.cos(angle) * 32 * range;
    const y = 246 + Math.sin(angle) * 32 * range;
    ctx.beginPath();
    ctx.arc(x, y, 2.4, 0, Math.PI * 2);
    ctx.fillStyle = contact?.hostile ? '#ff6b6b' : green;
    ctx.fill();
  });
  monoText(ctx, 'RDR', 660, 292, 8, dim, 'center', '600');

  indicatorArrow(ctx, 500, 246, -1, d.left || d.hazard, green);
  indicatorArrow(ctx, 520, 246, 1, d.right || d.hazard, green);
}


// ---------------------------------------------------------------------------
// 3) Gerçek zamanlı dikiz aynası
// ---------------------------------------------------------------------------

/**
 * Kokpit içine monte edilen, arkasını gerçek zamanlı gösteren dikiz aynası.
 * Aynaya bakan sanal kamera her `interval` karede bir kez render alır.
 *
 * @param {T.WebGLRenderer} renderer
 * @param {number} [width=512] Render hedefi genişliği (px).
 * @param {number} [height=160] Render hedefi yüksekliği (px).
 * @param {{worldWidth?: number, interval?: number, fov?: number, scene?: T.Scene}} [options]
 * @returns {{group: T.Group, camera: T.PerspectiveCamera, target: T.WebGLRenderTarget,
 *   texture: T.Texture, update: Function, attachTo: Function, setScene: Function,
 *   setEnabled: Function, dispose: Function}}
 */
export function createRearMirror(renderer, width = 512, height = 160, options = {}) {
  if (!renderer?.isWebGLRenderer) throw new TypeError('createRearMirror: renderer bir THREE.WebGLRenderer olmalı');
  const opts = options && typeof options === 'object' ? options : {};
  const targetWidth = Math.max(64, Math.round(Number(width) || 512));
  const targetHeight = Math.max(48, Math.round(Number(height) || 160));
  const worldWidth = Number(opts.worldWidth) || 0.32;
  const worldHeight = worldWidth * (targetHeight / targetWidth);
  const interval = Math.max(1, Math.round(Number(opts.interval) || 2));

  const target = new T.WebGLRenderTarget(targetWidth, targetHeight, {
    minFilter: T.LinearFilter,
    magFilter: T.LinearFilter,
    wrapS: T.ClampToEdgeWrapping,
    wrapT: T.ClampToEdgeWrapping,
    depthBuffer: true,
    stencilBuffer: false,
    generateMipmaps: false,
    colorSpace: T.SRGBColorSpace,
  });
  target.texture.name = 'RearMirrorTarget';
  // Ayna görüntüsü yatay olarak ters çevrilir (gerçek ayna davranışı).
  target.texture.repeat.set(-1, 1);
  target.texture.offset.set(1, 0);

  const camera = new T.PerspectiveCamera(Number(opts.fov) || 38, targetWidth / targetHeight, 0.12, 400);
  camera.name = 'RearMirrorCamera';

  const group = new T.Group();
  group.name = 'RearMirror';

  const screenMaterial = new T.MeshBasicMaterial({
    map: target.texture,
    toneMapped: false,
    transparent: false,
  });
  const screenGeometry = new T.PlaneGeometry(worldWidth, worldHeight);
  const screen = new T.Mesh(screenGeometry, screenMaterial);
  screen.name = 'RearMirrorScreen';
  screen.position.z = 0.012;
  screen.renderOrder = 2;
  group.add(screen);

  const frameMaterial = new T.MeshStandardMaterial({
    color: 0x14171a,
    roughness: 0.55,
    metalness: 0.35,
  });
  const frameGeometry = new T.BoxGeometry(worldWidth + 0.042, worldHeight + 0.042, 0.026);
  const frame = new T.Mesh(frameGeometry, frameMaterial);
  frame.name = 'RearMirrorBezel';
  frame.castShadow = false;
  frame.receiveShadow = false;
  group.add(frame);

  const armMaterial = new T.MeshStandardMaterial({ color: 0x1c2024, roughness: 0.8, metalness: 0.2 });
  const armGeometry = new T.CylinderGeometry(0.008, 0.008, 0.09, 8);
  const arm = new T.Mesh(armGeometry, armMaterial);
  arm.rotation.x = Math.PI / 2;
  arm.position.set(0, worldHeight / 2 + 0.03, -0.02);
  group.add(arm);

  let sceneRef = opts.scene ?? null;
  let enabled = true;
  let frameCount = 0;
  let disposed = false;
  const tmpPosition = new T.Vector3();
  const tmpQuaternion = new T.Quaternion();
  const tmpScale = new T.Vector3();

  function attachTo(parent, position = [0, 1.22, -0.16], rotation = [0, 0, 0]) {
    if (!parent?.isObject3D) return group;
    parent.add(group);
    group.position.set(...(Array.isArray(position) ? position : [0, 1.22, -0.16]));
    group.rotation.set(...(Array.isArray(rotation) ? rotation : [0, 0, 0]));
    return group;
  }

  function setScene(scene) {
    sceneRef = scene ?? null;
  }

  function setEnabled(value) {
    enabled = Boolean(value);
    group.visible = enabled;
  }

  function update(mainCamera, scene, force = false) {
    if (disposed || !enabled) return;
    if (scene?.isScene) sceneRef = scene;
    if (!sceneRef || !renderer) return;
    frameCount += 1;
    if (!force && frameCount % interval !== 0) return;

    const source = group.parent ? group : mainCamera;
    if (source?.updateWorldMatrix) {
      source.updateWorldMatrix(true, false);
      source.matrixWorld.decompose(tmpPosition, tmpQuaternion, tmpScale);
      camera.position.copy(tmpPosition);
      camera.quaternion.copy(tmpQuaternion);
    } else if (mainCamera?.isCamera) {
      mainCamera.getWorldPosition(camera.position);
      mainCamera.getWorldQuaternion(camera.quaternion);
      camera.translateZ(0.05);
      camera.rotateY(Math.PI);
    }
    camera.aspect = targetWidth / targetHeight;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);

    const previousTarget = renderer.getRenderTarget();
    const previousXr = renderer.xr?.enabled ?? false;
    const screenVisible = screen.visible;
    const frameVisible = frame.visible;
    const armVisible = arm.visible;
    screen.visible = false;
    frame.visible = false;
    arm.visible = false;
    if (renderer.xr) renderer.xr.enabled = false;
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(sceneRef, camera);
    renderer.setRenderTarget(previousTarget);
    if (renderer.xr) renderer.xr.enabled = previousXr;
    screen.visible = screenVisible;
    frame.visible = frameVisible;
    arm.visible = armVisible;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    group.removeFromParent?.();
    screenGeometry.dispose();
    screenMaterial.dispose();
    frameGeometry.dispose();
    frameMaterial.dispose();
    armGeometry.dispose();
    armMaterial.dispose();
    target.dispose();
  }

  return { group, camera, target, texture: target.texture, screen, frame, update, attachTo, setScene, setEnabled, dispose };
}

