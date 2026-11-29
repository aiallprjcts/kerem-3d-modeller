// Eklemli, düşük poligonlu insan rig'i + araca binme/iniş durum makinesi.
// Tarayıcıda `import * as T from 'three'` ile çalışır, dış paket kullanmaz.
// Araç yerel eksenleri: ileri +Z, yukarı +Y, sol +X (vehicle-catalog.mjs ile aynı).
//
// Kullanım:
//   const rig = createHumanRig({ height: 1.8 });
//   scene.add(rig.group);
//   const boarding = createVehicleBoardingController({ rig, vehicle: carGroup, vehicleId: 'r34' });
//   boarding.board();                       // her karede: boarding.update(dt)
//   rig.sit('r34', { wheel: wheelMesh, steer: 0.3 }); // koltuğa otur + direksiyonu tut

import * as T from 'three';
import { getVehicleSpec } from './vehicle-specs.mjs';

const clamp = (value, min, max) => Math.min(max, Math.max(min, Number.isFinite(value) ? value : min));
const damp = (a, b, lambda, dt) => a + (b - a) * (1 - Math.exp(-lambda * Math.max(0, dt)));
const toVector = (value, fallback) => (value?.isVector3
  ? value.clone()
  : new T.Vector3(...(Array.isArray(value) && value.length >= 3 ? value.slice(0, 3) : fallback)));

const DEFAULT_LOOK = {
  height: 1.78,
  skin: 0xc98f6b,
  jacket: 0x2f3d4c,
  trousers: 0x20252c,
  shoes: 0x111315,
  helmet: 0x1a1d21,
  helmetOn: false,
  shadows: true,
};

const DOWN = new T.Vector3(0, -1, 0);

/**
 * Eklemli insan rig'i üretir. Tüm uzuvlar birer `THREE.Group` pivotudur;
 * `bones` altında isimleriyle erişilebilir.
 *
 * @param {{height?: number, skin?: number, jacket?: number, trousers?: number,
 *   shoes?: number, helmet?: number, helmetOn?: boolean, shadows?: boolean}} [options]
 * @returns {{
 *   group: T.Group, bones: object, joints: T.Group[], materials: object,
 *   lengths: object, height: number, proportions: object,
 *   walk: Function, idle: Function, sit: Function, stand: Function,
 *   update: Function, lookAtWorld: Function, steerHands: Function,
 *   releaseWheel: Function, setVisible: Function, dispose: Function,
 *   mode: string, seated: boolean, walking: boolean
 * }}
 */
export function createHumanRig(options = {}) {
  const opts = { ...DEFAULT_LOOK, ...(options && typeof options === 'object' ? options : {}) };
  const height = clamp(Number(opts.height) || DEFAULT_LOOK.height, 1.15, 2.25);
  const dims = {
    hipHeight: 0.534 * height,
    seatedHipHeight: 0.326 * height,
    thigh: 0.245 * height,
    shin: 0.215 * height,
    torso: 0.260 * height,
    neck: 0.034 * height,
    headRadius: 0.066 * height,
    shoulderHalf: 0.112 * height,
    upperArm: 0.186 * height,
    forearm: 0.146 * height,
    hand: 0.095 * height,
    hipHalf: 0.062 * height,
    foot: 0.145 * height,
  };

  const materials = {
    skin: new T.MeshStandardMaterial({ color: opts.skin, roughness: 0.78, metalness: 0 }),
    jacket: new T.MeshStandardMaterial({ color: opts.jacket, roughness: 0.82, metalness: 0.05 }),
    trousers: new T.MeshStandardMaterial({ color: opts.trousers, roughness: 0.9, metalness: 0 }),
    shoes: new T.MeshStandardMaterial({ color: opts.shoes, roughness: 0.62, metalness: 0.08 }),
    helmet: new T.MeshStandardMaterial({ color: opts.helmet, roughness: 0.36, metalness: 0.35 }),
    visor: new T.MeshStandardMaterial({ color: 0x0a1418, roughness: 0.12, metalness: 0.8 }),
  };
  const geometries = [];
  const own = geometry => {
    geometries.push(geometry);
    return geometry;
  };
  const capsule = (radius, length, radialSegments = 8) => own(new T.CapsuleGeometry(
    radius,
    Math.max(0.015, length - radius * 2),
    3,
    radialSegments,
  ));
  const mesh = (geometry, material) => {
    const part = new T.Mesh(geometry, material);
    part.castShadow = Boolean(opts.shadows);
    part.receiveShadow = false;
    return part;
  };
  const pivot = (name, parent, x = 0, y = 0, z = 0) => {
    const joint = new T.Group();
    joint.name = name;
    joint.position.set(x, y, z);
    parent.add(joint);
    return joint;
  };

  const group = new T.Group();
  group.name = 'HumanRig';
  const root = new T.Group();
  root.name = 'HumanRoot';
  group.add(root);

  // --- gövde ---------------------------------------------------------------
  const hips = pivot('hips', root, 0, dims.hipHeight, 0);
  const pelvis = mesh(own(new T.BoxGeometry(0.29 * height, 0.15 * height, 0.19 * height)), materials.trousers);
  pelvis.position.y = -0.01 * height;
  hips.add(pelvis);

  const spine = pivot('spine', hips, 0, 0.03 * height, 0);
  const belly = mesh(capsule(0.13 * height, dims.torso * 0.9, 10), materials.jacket);
  belly.position.y = dims.torso * 0.48;
  belly.scale.z = 0.74;
  spine.add(belly);

  const chest = pivot('chest', spine, 0, dims.torso * 0.94, 0);
  const neck = pivot('neck', chest, 0, dims.neck, 0);
  neck.rotation.order = 'YXZ';
  const head = pivot('head', neck, 0, dims.neck * 2, 0);
  head.rotation.order = 'YXZ';
  const skull = mesh(own(new T.SphereGeometry(dims.headRadius, 12, 9)), materials.skin);
  skull.scale.set(0.92, 1.06, 0.98);
  head.add(skull);
  if (opts.helmetOn) {
    const shell = mesh(own(new T.SphereGeometry(
      dims.headRadius * 1.08, 12, 9, 0, Math.PI * 2, 0, Math.PI * 0.62,
    )), materials.helmet);
    shell.position.y = 0.012 * height;
    head.add(shell);
    const visor = mesh(own(new T.SphereGeometry(
      dims.headRadius * 0.92, 12, 6, Math.PI * 0.15, Math.PI * 0.7, Math.PI * 0.34, Math.PI * 0.22,
    )), materials.visor);
    visor.position.set(0, 0.004 * height, dims.headRadius * 0.42);
    head.add(visor);
  }

  // --- bacaklar ------------------------------------------------------------
  const makeLeg = sign => {
    const side = sign > 0 ? 'L' : 'R';
    const hip = pivot(`hip${side}`, hips, sign * dims.hipHalf, -0.03 * height, 0);
    const thigh = mesh(capsule(0.062 * height, dims.thigh), materials.trousers);
    thigh.position.y = -dims.thigh / 2;
    hip.add(thigh);
    const knee = pivot(`knee${side}`, hip, 0, -dims.thigh, 0);
    const shin = mesh(capsule(0.05 * height, dims.shin), materials.trousers);
    shin.position.y = -dims.shin / 2;
    knee.add(shin);
    const foot = pivot(`foot${side}`, knee, 0, -dims.shin, 0);
    const shoe = mesh(own(new T.BoxGeometry(0.104 * height, 0.05 * height, dims.foot)), materials.shoes);
    shoe.position.set(0, -0.018 * height, dims.foot * 0.3);
    foot.add(shoe);
    return { hip, knee, foot };
  };
  const leftLeg = makeLeg(1);
  const rightLeg = makeLeg(-1);

  // --- kollar --------------------------------------------------------------
  const makeArm = sign => {
    const side = sign > 0 ? 'L' : 'R';
    const shoulder = pivot(`shoulder${side}`, chest, sign * dims.shoulderHalf, -0.015 * height, 0);
    shoulder.rotation.order = 'YXZ';
    shoulder.rotation.z = sign * 0.08;
    const cap = mesh(own(new T.SphereGeometry(0.058 * height, 9, 7)), materials.jacket);
    shoulder.add(cap);
    const upper = mesh(capsule(0.046 * height, dims.upperArm), materials.jacket);
    upper.position.y = -dims.upperArm / 2;
    shoulder.add(upper);
    const elbow = pivot(`elbow${side}`, shoulder, 0, -dims.upperArm, 0);
    elbow.rotation.order = 'YXZ';
    const fore = mesh(capsule(0.038 * height, dims.forearm), materials.skin);
    fore.position.y = -dims.forearm / 2;
    elbow.add(fore);
    const hand = pivot(`hand${side}`, elbow, 0, -dims.forearm, 0);
    const palm = mesh(own(new T.BoxGeometry(0.062 * height, dims.hand, 0.038 * height)), materials.skin);
    palm.position.y = -dims.hand * 0.45;
    hand.add(palm);
    return { shoulder, elbow, hand };
  };
  const leftArm = makeArm(1);
  const rightArm = makeArm(-1);

  const bones = {
    root, hips, spine, chest, neck, head,
    shoulderL: leftArm.shoulder, elbowL: leftArm.elbow, handL: leftArm.hand,
    shoulderR: rightArm.shoulder, elbowR: rightArm.elbow, handR: rightArm.hand,
    hipL: leftLeg.hip, kneeL: leftLeg.knee, footL: leftLeg.foot,
    hipR: rightLeg.hip, kneeR: rightLeg.knee, footR: rightLeg.foot,
  };
  const joints = [
    hips, spine, chest, neck, head,
    bones.shoulderL, bones.elbowL, bones.handL,
    bones.shoulderR, bones.elbowR, bones.handR,
    bones.hipL, bones.kneeL, bones.footL,
    bones.hipR, bones.kneeR, bones.footR,
  ];
  const lengths = {
    thigh: dims.thigh,
    shin: dims.shin,
    upperArm: dims.upperArm,
    forearm: dims.forearm,
    hand: dims.hand,
    shoulderHalf: dims.shoulderHalf,
    hipHeight: dims.hipHeight,
    seatedHipHeight: dims.seatedHipHeight,
  };


  // --- durum ---------------------------------------------------------------
  const targets = new Map();
  const sitPosition = new T.Vector3(0, 0, 0);
  let mode = 'idle';
  let walkSpeed = 0;
  let walkPhase = 0;
  let phaseDriven = false;
  let elapsed = 0;
  let ikActive = false;
  let seatYaw = 0;
  let sitHipHeight = dims.seatedHipHeight;

  const setTarget = (joint, x = 0, y = 0, z = 0) => {
    targets.set(joint, { x, y, z });
  };
  const clearTargets = () => targets.clear();

  /**
   * Hedef açıları kemiklere uygular. `immediate` true iken doğrudan yazar
   * (drive.mjs her karede update çağırmadığı için pozlar anında görünür),
   * aksi hâlde `update` içinde yumuşak sönümleme yapılır.
   */
  function applyPose(immediate = false, dt = 1 / 60) {
    for (const joint of joints) {
      const target = targets.get(joint);
      if (!target) continue;
      if (ikActive && (joint === bones.shoulderL || joint === bones.elbowL
        || joint === bones.shoulderR || joint === bones.elbowR)) continue;
      if (immediate) {
        joint.rotation.set(target.x, target.y, target.z);
      } else {
        joint.rotation.x = damp(joint.rotation.x, target.x, 11, dt);
        joint.rotation.y = damp(joint.rotation.y, target.y, 11, dt);
        joint.rotation.z = damp(joint.rotation.z, target.z, 11, dt);
      }
    }
  }

  function applyLook() {
    bones.neck.rotation.y = lookYaw * 0.35;
    bones.neck.rotation.x = lookPitch * 0.35;
    bones.head.rotation.y = lookYaw * 0.65;
    bones.head.rotation.x = lookPitch * 0.65;
  }

  function poseIdle() {
    clearTargets();
    setTarget(bones.hipL, 0, 0, 0.02);
    setTarget(bones.hipR, 0, 0, -0.02);
    setTarget(bones.kneeL, 0.02, 0, 0);
    setTarget(bones.kneeR, 0.02, 0, 0);
    setTarget(bones.footL, 0, 0, 0);
    setTarget(bones.footR, 0, 0, 0);
    setTarget(bones.spine, 0.01, 0, 0);
    setTarget(bones.chest, 0, 0, 0);
    setTarget(bones.shoulderL, 0.02, 0, 0.08);
    setTarget(bones.shoulderR, 0.02, 0, -0.08);
    setTarget(bones.elbowL, 0.16, 0, 0);
    setTarget(bones.elbowR, 0.16, 0, 0);
    setTarget(bones.handL, 0, 0, 0);
    setTarget(bones.handR, 0, 0, 0);
    setTarget(bones.neck, 0, 0, 0);
    setTarget(bones.head, 0, 0, 0);
    applyPose(true);
  }

  function poseSit() {
    clearTargets();
    setTarget(bones.hipL, -1.42, 0, 0.07);
    setTarget(bones.hipR, -1.42, 0, -0.07);
    setTarget(bones.kneeL, 1.44, 0, 0);
    setTarget(bones.kneeR, 1.44, 0, 0);
    setTarget(bones.footL, 0.02, 0, 0);
    setTarget(bones.footR, 0.02, 0, 0);
    setTarget(bones.spine, 0.05, 0, 0);
    setTarget(bones.chest, -0.03, 0, 0);
    setTarget(bones.shoulderL, -0.32, 0, 0.16);
    setTarget(bones.shoulderR, -0.32, 0, -0.16);
    setTarget(bones.elbowL, 0.85, 0, 0);
    setTarget(bones.elbowR, 0.85, 0, 0);
    setTarget(bones.handL, 0, 0, 0);
    setTarget(bones.handR, 0, 0, 0);
    setTarget(bones.neck, 0, 0, 0);
    setTarget(bones.head, 0, 0, 0);
    applyPose(true);
  }

  /**
   * Yürüyüş animasyonunu başlatır.
   * @param {number} [speed=1.35] Yürüme hızı (m/s); negatif değer geri yürür.
   * @param {number|null} [phase=null] Dışarıdan sürülen adım fazı (radyan).
   *   Verildiğinde iç sayaç yerine bu faz kullanılır (yaya/NPC senkronu).
   */
  function walk(speed = 1.35, phase = null) {
    walkSpeed = clamp(Number(speed) || 0, -4, 4);
    if (walkSpeed === 0) {
      idle();
      return;
    }
    if (Number.isFinite(phase)) {
      walkPhase = phase;
      phaseDriven = true;
    } else if (phase === null) {
      phaseDriven = false;
    }
    if (mode !== 'walk') {
      mode = 'walk';
      ikActive = false;
    }
    buildWalkTargets();
    applyPose(true);
  }

  function idle() {
    mode = 'idle';
    walkSpeed = 0;
    phaseDriven = false;
    ikActive = false;
    poseIdle();
    hips.position.y = dims.hipHeight;
  }

  /**
   * Ayakta duruş pozuna döner; konum ve yön çağıran tarafından yönetilir.
   * @returns {T.Vector3} Rig kökünün güncel konumu.
   */
  function stand() {
    mode = 'idle';
    walkSpeed = 0;
    phaseDriven = false;
    ikActive = false;
    poseIdle();
    hips.position.y = dims.hipHeight;
    return group.position;
  }

  /**
   * Aracın `driverSeat` noktasına göre oturma pozunu uygular. Varsayılan olarak
   * yalnızca kemikleri pozlar; rig'in konumunu çağıran taraf belirler
   * (`drive.mjs` sürücüyü araca kendisi yerleştirir). `place: true` verilirse
   * kök doğrudan koltuk noktasına taşınır. Koltuk kaydı/dizisi verilirse kalça
   * koltuk yüksekliğine iner; `sit(null)` genel çömelme-oturma pozudur.
   * @param {object|string|number[]} [specOrSeat] vehicle-specs kaydı, id'si veya [x,y,z] koltuk.
   * @param {{rotationY?: number, yaw?: number, lateral?: number, longitudinal?: number,
   *   seat?: number[], vehicleId?: string, place?: boolean,
   *   wheel?: T.Object3D|object|number, steer?: number}} [options]
   * @returns {T.Vector3} Koltuğa oturmak için gereken kök konumu (paylaşılan vektör).
   */
  function sit(specOrSeat, options = {}) {
    const record = getVehicleSpec(specOrSeat);
    const seatArray = record?.driverSeat
      ?? (Array.isArray(specOrSeat) ? specOrSeat : options.seat)
      ?? [0, 0.55, 0.25];
    const seat = toVector(seatArray, [0, 0.55, 0.25]);
    const record2 = record ?? getVehicleSpec(options.vehicleId);
    const hasSeat = Boolean(record?.driverSeat) || Array.isArray(specOrSeat) || Array.isArray(options.seat);
    sitHipHeight = hasSeat ? dims.seatedHipHeight : dims.hipHeight;
    seatYaw = Number(options.rotationY ?? options.yaw ?? group.rotation.y) || 0;
    mode = 'sit';
    walkSpeed = 0;
    phaseDriven = false;
    ikActive = false;
    poseSit();
    const lateral = Number(options.lateral ?? 0);
    const longitudinal = Number(options.longitudinal ?? 0);
    sitPosition.set(
      seat.x + lateral,
      seat.y + 0.055 * height - sitHipHeight,
      seat.z + longitudinal,
    );
    if (options.place) {
      group.position.copy(sitPosition);
      group.rotation.set(0, seatYaw, 0);
    }
    hips.position.y = sitHipHeight;
    if (options.wheel) {
      steerHands(options.wheel, options.steer ?? 0, record2 ?? record);
    }
    return sitPosition;
  }


  let lookYaw = 0;
  let lookPitch = 0;
  let lookStamp = -10;

  function buildWalkTargets() {
    const speed = Math.abs(walkSpeed);
    const amp = clamp(0.26 + speed * 0.2, 0.26, 0.8);
    const swing = Math.sin(walkPhase) * amp;
    const kneeL = Math.max(0, Math.sin(walkPhase + 0.7)) * amp * 1.3;
    const kneeR = Math.max(0, Math.sin(walkPhase + Math.PI + 0.7)) * amp * 1.3;
    clearTargets();
    setTarget(bones.hipL, -swing, 0, 0.02);
    setTarget(bones.hipR, swing, 0, -0.02);
    setTarget(bones.kneeL, kneeL, 0, 0);
    setTarget(bones.kneeR, kneeR, 0, 0);
    setTarget(bones.footL, -kneeL * 0.45, 0, 0);
    setTarget(bones.footR, -kneeR * 0.45, 0, 0);
    setTarget(bones.spine, 0.035 + speed * 0.012, -swing * 0.1, 0);
    setTarget(bones.chest, 0, swing * 0.14, 0);
    setTarget(bones.shoulderL, swing * 0.85, 0, 0.09);
    setTarget(bones.shoulderR, -swing * 0.85, 0, -0.09);
    setTarget(bones.elbowL, 0.22 + speed * 0.06, 0, 0);
    setTarget(bones.elbowR, 0.22 + speed * 0.06, 0, 0);
    setTarget(bones.handL, 0, 0, 0);
    setTarget(bones.handR, 0, 0, 0);
    hips.position.y = dims.hipHeight + Math.abs(Math.cos(walkPhase)) * 0.016 * amp;
  }

  function update(delta = 1 / 60) {
    const dt = clamp(Number(delta) || 0, 0, 0.1);
    elapsed += dt;
    if (mode === 'walk') {
      if (!phaseDriven) {
        const rate = 3.1 + Math.abs(walkSpeed) * 1.9;
        walkPhase += dt * rate * (walkSpeed < 0 ? -1 : 1);
      }
      buildWalkTargets();
    }
    applyPose(false, dt);
    if (elapsed - lookStamp > 0.35) {
      lookYaw = damp(lookYaw, 0, 3.4, dt);
      lookPitch = damp(lookPitch, 0, 3.4, dt);
    }
    applyLook();
    if (mode === 'idle') {
      const breathe = Math.sin(elapsed * 1.6) * 0.004;
      hips.position.y = damp(hips.position.y, dims.hipHeight + breathe, 8, dt);
      const spineTarget = targets.get(bones.spine);
      if (spineTarget) spineTarget.x = 0.01 + Math.sin(elapsed * 1.6) * 0.012;
    }
    if (mode === 'sit') {
      hips.position.y = damp(hips.position.y, sitHipHeight, 10, dt);
    }
  }

  function lookAtWorld(target) {
    if (!target) {
      lookYaw = 0;
      lookPitch = 0;
      lookStamp = elapsed;
      applyLook();
      return null;
    }
    const point = target.isVector3
      ? target.clone()
      : target.isObject3D
        ? target.getWorldPosition(new T.Vector3())
        : Array.isArray(target)
          ? toVector(target, [0, 1.5, 1])
          : Number.isFinite(target.x) && Number.isFinite(target.z)
            ? new T.Vector3(target.x, Number.isFinite(target.y) ? target.y : 1.5, target.z)
            : toVector(target, [0, 1.5, 1]);
    const eye = bones.neck.getWorldPosition(new T.Vector3());
    const direction = point.sub(eye);
    if (direction.lengthSq() < 1e-6) return null;
    const chestInverse = bones.chest.getWorldQuaternion(new T.Quaternion()).invert();
    const local = direction.applyQuaternion(chestInverse).normalize();
    lookYaw = clamp(Math.atan2(local.x, local.z), -1.15, 1.15);
    lookPitch = clamp(Math.atan2(local.y, Math.hypot(local.x, local.z)), -0.5, 0.55);
    lookStamp = elapsed;
    applyLook();
    return { yaw: lookYaw, pitch: lookPitch };
  }


  const parentQuaternion = new T.Quaternion();
  function aimBone(bone, fromWorld, toWorld) {
    const direction = toWorld.clone().sub(fromWorld);
    if (direction.lengthSq() < 1e-8) return;
    direction.normalize();
    const parent = bone.parent ?? group;
    parent.getWorldQuaternion(parentQuaternion);
    const worldQuaternion = new T.Quaternion().setFromUnitVectors(DOWN, direction);
    bone.quaternion.copy(parentQuaternion.invert().multiply(worldQuaternion));
    bone.updateMatrixWorld(true);
  }

  function solveArm(side, targetWorld) {
    const shoulder = bones[`shoulder${side}`];
    const elbow = bones[`elbow${side}`];
    const hand = bones[`hand${side}`];
    const upper = lengths.upperArm;
    const lower = lengths.forearm;
    const shoulderPosition = shoulder.getWorldPosition(new T.Vector3());
    const toTarget = targetWorld.clone().sub(shoulderPosition);
    const distance = clamp(toTarget.length(), 0.08, upper + lower - 0.001);
    const direction = toTarget.normalize();
    const cosAngle = clamp(
      (upper * upper + distance * distance - lower * lower) / (2 * upper * distance),
      -1,
      1,
    );
    const bend = Math.acos(cosAngle);
    const pole = new T.Vector3(side === 'L' ? 0.55 : -0.55, -0.85, -0.1).normalize();
    const bendDirection = pole.clone().sub(direction.clone().multiplyScalar(pole.dot(direction)));
    if (bendDirection.lengthSq() < 1e-6) bendDirection.set(0, -1, 0);
    bendDirection.normalize();
    const elbowDirection = direction.clone()
      .multiplyScalar(Math.cos(bend))
      .add(bendDirection.multiplyScalar(Math.sin(bend)))
      .normalize();
    const elbowPosition = shoulderPosition.clone().add(elbowDirection.multiplyScalar(upper));
    const handPosition = shoulderPosition.clone().add(direction.clone().multiplyScalar(distance));
    aimBone(shoulder, shoulderPosition, elbowPosition);
    aimBone(elbow, elbowPosition, handPosition);
    hand.rotation.set(0, 0, 0);
  }

  /**
   * Direksiyon simidi üzerine iki eli yerleştirir (iki kemikli analitik IK).
   * @param {T.Object3D|{position: number[]|T.Vector3, rotation?: number[], radius?: number}|number} wheel
   *   Direksiyon düğümü, basit konum tanımı veya doğrudan yarıçap.
   * @param {number} [steerAngle=0] Simidin dönüş açısı (radyan).
   * @param {object|string} [spec] Aracın vehicle-specs kaydı veya id'si.
   */
  function steerHands(wheel, steerAngle = 0, spec = null) {
    const record = getVehicleSpec(spec) ?? getVehicleSpec(opts.vehicleId);
    const wheelObject = wheel?.isObject3D ? wheel : null;
    let wheelPosition;
    let wheelQuaternion;
    if (wheelObject) {
      wheelObject.updateWorldMatrix(true, false);
      wheelPosition = wheelObject.getWorldPosition(new T.Vector3());
      wheelQuaternion = wheelObject.getWorldQuaternion(new T.Quaternion());
    } else if (wheel && !Number.isFinite(wheel) && (wheel.position || Array.isArray(wheel))) {
      wheelPosition = toVector(wheel.position ?? wheel, [0, 1, 0.5]);
      const rotation = wheel.rotation;
      wheelQuaternion = rotation?.isQuaternion
        ? rotation.clone()
        : new T.Quaternion().setFromEuler(
          rotation?.isEuler ? rotation : new T.Euler(
            Array.isArray(rotation) ? rotation[0] ?? 0 : 0,
            Array.isArray(rotation) ? rotation[1] ?? 0 : 0,
            Array.isArray(rotation) ? rotation[2] ?? 0 : 0,
          ),
        );
    } else {
      const seat = record?.driverSeat ?? [0, 0.6, 0.3];
      const eye = record?.cameraEye ?? [0, 1.2, 0.4];
      wheelPosition = new T.Vector3(
        seat[0] * 0.85,
        (seat[1] + eye[1]) * 0.5 - 0.05 * height,
        eye[2] + 0.3,
      );
      wheelQuaternion = new T.Quaternion();
    }
    const radius = Math.max(0.12, Number(
      (Number.isFinite(wheel) ? wheel : wheel?.radius)
      ?? record?.steeringWheelRadius
      ?? (record?.steeringWheelHandOffset ?? 0.185) * 1.5,
    ));
    const grip = radius * 0.68;
    const angle = Number(steerAngle) || 0;
    const rotation = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), angle);
    for (const side of ['L', 'R']) {
      const rimOffset = new T.Vector3(side === 'L' ? grip : -grip, -radius * 0.12, 0);
      rimOffset.applyQuaternion(rotation);
      rimOffset.applyQuaternion(wheelQuaternion);
      solveArm(side, wheelPosition.clone().add(rimOffset));
    }
    ikActive = true;
    return { radius, wheelPosition };
  }

  function releaseWheel() {
    ikActive = false;
    if (mode === 'sit') poseSit();
    else poseIdle();
  }

  function setVisible(visible) {
    group.visible = Boolean(visible);
  }

  function dispose() {
    group.removeFromParent?.();
    for (const geometry of geometries) geometry.dispose();
    geometries.length = 0;
    for (const material of Object.values(materials)) material.dispose();
  }

  return {
    group, bones, joints, materials, lengths, height, proportions: dims,
    walk, idle, sit, stand, update, lookAtWorld, steerHands, releaseWheel,
    setVisible, dispose,
    get mode() { return mode; },
    get seated() { return mode === 'sit'; },
    get walking() { return mode === 'walk'; },
  };
}


// ---------------------------------------------------------------------------
// 4) Araca binme / inme durum makinesi
// ---------------------------------------------------------------------------

/** Durum makinesinin aşamaları: dışarıda → yaklaş → içeri gir → oturdu. */
export const BOARDING_STAGES = ['outside', 'approach', 'enter', 'seated'];

const lerpAngle = (a, b, t) => {
  const delta = Math.atan2(Math.sin(b - a), Math.cos(b - a));
  return a + delta * clamp(t, 0, 1);
};
const easeInOut = t => {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
};

/**
 * Araca binme/iniş akışını yönetir. Rig'i kendi başına sahneye eklemez;
 * `rig.group` çağıran tarafından sahneye eklenmelidir.
 *
 * @param {{rig?: object, rigOptions?: object, vehicle?: T.Object3D,
 *   spec?: object|string, vehicleId?: string, side?: 'left'|'right',
 *   approachTime?: number, enterTime?: number, exitTime?: number,
 *   walkSpeed?: number, onStage?: Function, onDoor?: Function}} [options]
 * @returns {{rig: object, vehicle: T.Object3D|null, spec: object|null,
 *   board: Function, exit: Function, update: Function, setSide: Function,
 *   snapToSeat: Function, reset: Function, dispose: Function,
 *   doorWorld: Function, seatWorld: Function,
 *   stage: string, side: string, busy: boolean, seated: boolean}}
 */
export function createVehicleBoardingController(options = {}) {
  const opts = options && typeof options === 'object' ? options : {};
  const ownsRig = !opts.rig;
  const rig = opts.rig ?? createHumanRig(opts.rigOptions);
  const spec = getVehicleSpec(opts.spec ?? opts.vehicleId) ?? getVehicleSpec(opts.vehicleId);
  const vehicle = opts.vehicle?.isObject3D ? opts.vehicle : null;
  const durations = {
    approach: Math.max(0.2, Number(opts.approachTime) || 1.15),
    enter: Math.max(0.2, Number(opts.enterTime) || 0.85),
    exit: Math.max(0.2, Number(opts.exitTime) || 0.9),
  };
  const walkSpeed = Number(opts.walkSpeed) || 1.55;
  const defaultSide = Number(spec?.driverSeat?.[0]) < -0.05 ? 'right' : 'left';
  let side = opts.side === 'right' ? 'right' : opts.side === 'left' ? 'left' : defaultSide;
  let stage = 'outside';
  let elapsed = 0;
  let approachDuration = durations.approach;
  let fromYaw = 0;
  let toYaw = 0;
  const from = new T.Vector3();
  const to = new T.Vector3();
  const tmp = new T.Vector3();

  function emit(nextStage) {
    stage = nextStage;
    if (typeof opts.onStage === 'function') opts.onStage(nextStage, side);
  }
  function doorOpen(open) {
    if (typeof opts.onDoor === 'function') opts.onDoor(side, open);
  }

  function doorLocal() {
    return toVector(
      side === 'right' ? spec?.doorEntryRight : spec?.doorEntryLeft,
      side === 'right' ? [-1.02, 0.05, 0.3] : [1.02, 0.05, 0.3],
    );
  }
  function seatLocal() {
    return toVector(spec?.driverSeat, [0.08, 0.55, 0.28]);
  }
  function toWorld(local) {
    if (!vehicle) return local.clone();
    vehicle.updateWorldMatrix(true, false);
    return vehicle.localToWorld(local.clone());
  }
  function groundY() {
    if (!vehicle) return 0;
    return vehicle.getWorldPosition(tmp).y;
  }
  function doorGround() {
    const door = toWorld(doorLocal());
    return new T.Vector3(door.x, groundY(), door.z);
  }
  function seatRoot() {
    const seat = toWorld(seatLocal());
    const hip = spec?.driverSeat
      ? (rig.lengths?.seatedHipHeight ?? 0.58)
      : (rig.lengths?.hipHeight ?? 0.95);
    return new T.Vector3(
      seat.x,
      seat.y + 0.055 * (rig.height ?? 1.78) - hip,
      seat.z,
    );
  }
  function vehicleYaw() {
    if (!vehicle) return 0;
    const forward = new T.Vector3(0, 0, 1).applyQuaternion(vehicle.getWorldQuaternion(new T.Quaternion()));
    return Math.atan2(forward.x, forward.z);
  }
  function faceTowards(point, dt) {
    const delta = tmp.copy(point).sub(rig.group.position);
    if (delta.lengthSq() < 1e-6) return;
    const yaw = Math.atan2(delta.x, delta.z);
    rig.group.rotation.y = lerpAngle(rig.group.rotation.y, yaw, clamp(dt * 6, 0, 1));
  }

  function board() {
    if (stage !== 'outside') return false;
    doorOpen(true);
    from.copy(rig.group.position);
    to.copy(doorGround());
    approachDuration = clamp(from.distanceTo(to) / Math.max(0.5, Math.abs(walkSpeed)), 0.35, 4);
    elapsed = 0;
    emit('approach');
    rig.walk(walkSpeed);
    return true;
  }

  function exit() {
    if (stage !== 'seated') return false;
    doorOpen(true);
    from.copy(rig.group.position);
    to.copy(doorGround());
    fromYaw = rig.group.rotation.y;
    toYaw = Math.atan2(to.x - from.x, to.z - from.z);
    elapsed = 0;
    emit('exit');
    return true;
  }

  function beginEnter() {
    from.copy(rig.group.position);
    to.copy(seatRoot());
    fromYaw = rig.group.rotation.y;
    toYaw = vehicleYaw();
    elapsed = 0;
    rig.sit(spec, { rotationY: toYaw });
    rig.group.position.copy(from);
    emit('enter');
  }

  function finishBoarding() {
    to.copy(seatRoot());
    rig.sit(spec, { rotationY: vehicleYaw() });
    rig.group.position.copy(to);
    rig.group.rotation.y = vehicleYaw();
    elapsed = 0;
    emit('seated');
    doorOpen(false);
  }

  function finishExit() {
    to.copy(doorGround());
    rig.stand();
    rig.group.position.copy(to);
    rig.group.rotation.y = toYaw;
    elapsed = 0;
    emit('outside');
    doorOpen(false);
  }


  /**
   * Durum makinesini ilerletir; her karede çağrılmalıdır.
   * @param {number} [dt] Saniye cinsinden geçen süre.
   */
  function update(dt = 1 / 60) {
    const step = clamp(Number(dt) || 0, 0, 0.1);
    elapsed += step;
    if (stage === 'approach') {
      const t = clamp(elapsed / approachDuration, 0, 1);
      const eased = easeInOut(t);
      rig.group.position.lerpVectors(from, to, eased);
      faceTowards(to, step);
      if (t >= 1) beginEnter();
    } else if (stage === 'enter') {
      const t = clamp(elapsed / durations.enter, 0, 1);
      const eased = easeInOut(t);
      rig.group.position.lerpVectors(from, to, eased);
      rig.group.rotation.y = lerpAngle(fromYaw, toYaw, eased);
      if (t >= 1) finishBoarding();
    } else if (stage === 'exit') {
      const t = clamp(elapsed / durations.exit, 0, 1);
      const eased = easeInOut(t);
      rig.group.position.lerpVectors(from, to, eased);
      rig.group.rotation.y = lerpAngle(fromYaw, toYaw, eased);
      if (t >= 1) finishExit();
    }
    rig.update(step);
  }

  function setSide(next) {
    if (stage === 'approach' || stage === 'enter' || stage === 'exit') return false;
    side = next === 'right' ? 'right' : 'left';
    return true;
  }

  function snapToSeat() {
    to.copy(seatRoot());
    rig.sit(spec, { rotationY: vehicleYaw() });
    rig.group.position.copy(to);
    rig.group.rotation.y = vehicleYaw();
    elapsed = 0;
    emit('seated');
  }

  function reset() {
    rig.stand();
    rig.group.position.copy(doorGround());
    rig.group.rotation.y = vehicleYaw() + Math.PI * 0.5 * (side === 'left' ? 1 : -1);
    elapsed = 0;
    emit('outside');
    doorOpen(false);
  }

  function dispose() {
    if (ownsRig) rig.dispose();
  }

  return {
    rig, vehicle, spec,
    board, exit, update, setSide, snapToSeat, reset, dispose,
    doorWorld: () => doorGround(),
    seatWorld: () => seatRoot(),
    get stage() { return stage; },
    get side() { return side; },
    get busy() { return stage === 'approach' || stage === 'enter' || stage === 'exit'; },
    get seated() { return stage === 'seated'; },
  };
}

