import * as T from 'three';
import { createVehicleSim, resolveRigidVehicleCollision } from './drivetrain-sim.mjs';

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const headingTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
const angleDelta = (target, source) => Math.atan2(Math.sin(target - source), Math.cos(target - source));
// streetSections come from the current map as THREE.Vector2 values. In that
// representation Vector2.y maps to the game's world Z axis.
const point = value => ({ x: Number(value?.x ?? value?.[0]) || 0, z: Number(value?.z ?? value?.y ?? value?.[1]) || 0 });

function roadPaths(network) {
  const paths = [];
  for (const road of network?.roads ?? network?.streetSections ?? []) {
    let points = (road.points ?? road.path ?? []).map(point);
    if (points.length < 2 && road.a && road.axis && road.length) {
      const a = point(road.a), axis = point(road.axis), half = road.length / 2;
      points = [{ x: a.x - axis.x * half, z: a.z - axis.z * half }, { x: a.x + axis.x * half, z: a.z + axis.z * half }];
    }
    if (points.length > 1) paths.push({ id: road.id ?? `road-${paths.length}`, points, surface: road.surface ?? 'asphalt' });
  }
  return paths;
}

function makeMesh() {
  const mesh = new T.Group();
  const body = new T.Mesh(new T.BoxGeometry(1.72, .62, 4.15), new T.MeshStandardMaterial({ color: 0x3572a9, roughness: .5 }));
  body.position.y = .55;
  mesh.add(body);
  return mesh;
}

function vehicleSpec(index, position, heading) {
  return { id: `ai-${index}`, x: position.x, z: position.z, heading, massKg: 1420, driveType: index % 3 === 0 ? 'RWD' : 'FWD', wheelbase: 2.62, trackWidth: 1.55, cgHeight: .52, gearRatios: [3.55, 2.1, 1.38, 1.04, .82], finalDrive: 3.8, idleRpm: 750, redlineRpm: 6200, torqueCurve: [[750, 105], [2400, 180], [4500, 174], [6200, 110]], turboBoostBar: .25, springRate: 34000, damping: 3000, tireGrip: .92 };
}

export function createAITrafficController(roadNetwork, options = {}) {
  const paths = roadPaths(roadNetwork);
  const random = options.random ?? Math.random;
  const minVehicles = clamp(options.minVehicles ?? 6, 1, 30);
  const maxVehicles = clamp(options.maxVehicles ?? 10, minVehicles, 30);
  const vehicles = [];
  let nextId = 0;
  const create = (player = { x: 0, z: 0 }) => {
    if (!paths.length) return null;
    const path = paths[Math.floor(random() * paths.length)];
    const reverse = random() < .5;
    const start = reverse ? path.points.at(-1) : path.points[0];
    const nearby = { x: player.x + (random() < .5 ? -1 : 1) * (35 + random() * 75), z: player.z + (random() < .5 ? -1 : 1) * (35 + random() * 75) };
    const spawn = distance(start, player) < 30 ? nearby : start;
    const destination = reverse ? path.points.at(-2) : path.points[1];
    const sim = createVehicleSim(vehicleSpec(nextId++, spawn, headingTo(spawn, destination)));
    const entry = { id: sim.state.id, sim, state: sim.state, mesh: options.createVehicleMesh?.(sim.state) ?? makeMesh(), path, waypoint: reverse ? path.points.length - 2 : 1, direction: reverse ? -1 : 1, desiredSpeed: 7 + random() * 4, stuckSeconds: 0, reverseSeconds: 0, hazards: false, hazardSeconds: 0, horn: false, lights: { headlights: false, brake: false, reverse: false, hazards: false } };
    vehicles.push(entry);
    return entry;
  };
  const chooseNextPath = (entry) => {
    const end = entry.path.points[entry.direction > 0 ? entry.path.points.length - 1 : 0];
    const candidates = paths.filter(path => path !== entry.path && path.points.some(value => distance(value, end) < 5));
    if (candidates.length) {
      entry.path = candidates[Math.floor(random() * candidates.length)];
      const startAtEnd = distance(entry.path.points[0], end) < distance(entry.path.points.at(-1), end);
      entry.direction = startAtEnd ? 1 : -1;
      entry.waypoint = startAtEnd ? 1 : entry.path.points.length - 2;
    } else {
      entry.direction *= -1;
      entry.waypoint = entry.direction > 0 ? 1 : entry.path.points.length - 2;
    }
  };
  const publicVehicle = entry => ({ id: entry.id, position: entry.state, heading: entry.state.heading, speed: entry.state.speed, lights: entry.lights, mesh: entry.mesh, state: entry.state, hazards: entry.hazards });
  const controller = {
    getTrafficVehicles: () => vehicles.map(publicVehicle),
    reportCollision(id, collider) {
      const entry = vehicles.find(vehicle => vehicle.id === id || vehicle === id);
      if (!entry) return false;
      resolveRigidVehicleCollision(entry.state, collider);
      entry.hazards = true; entry.hazardSeconds = 8; entry.horn = true;
      entry.lights.hazards = true;
      options.onHorn?.(publicVehicle(entry));
      return true;
    },
    update(dt, playerState = {}, worldCollisionFn, trafficLights) {
      const elapsed = clamp(dt, 0, .2);
      const player = { x: Number(playerState.x) || 0, z: Number(playerState.z) || 0, massKg: playerState.massKg ?? 1550, vx: playerState.vx ?? 0, vz: playerState.vz ?? 0, heading: playerState.heading ?? 0 };
      while (vehicles.length < minVehicles) create(player);
      for (const entry of vehicles) {
        if (distance(entry.state, player) > 210) {
          const replacement = create(player);
          if (replacement) { Object.assign(entry, replacement); vehicles.pop(); }
        }
        const target = entry.path.points[entry.waypoint];
        if (!target) { chooseNextPath(entry); continue; }
        const targetHeading = headingTo(entry.state, target);
        const turn = clamp(angleDelta(targetHeading, entry.state.heading) * 1.7, -1, 1);
        let desired = entry.desiredSpeed;
        const targetDistance = distance(entry.state, target);
        if (targetDistance < 4) { entry.waypoint += entry.direction; if (!entry.path.points[entry.waypoint]) chooseNextPath(entry); }
        let obstacleDistance = Infinity;
        for (const other of vehicles) {
          if (other === entry) continue;
          const ahead = (other.state.x - entry.state.x) * Math.sin(entry.state.heading) + (other.state.z - entry.state.z) * Math.cos(entry.state.heading);
          const lateral = Math.abs((other.state.x - entry.state.x) * Math.cos(entry.state.heading) - (other.state.z - entry.state.z) * Math.sin(entry.state.heading));
          if (ahead > 0 && lateral < 1.7) obstacleDistance = Math.min(obstacleDistance, ahead);
        }
        const playerAhead = (player.x - entry.state.x) * Math.sin(entry.state.heading) + (player.z - entry.state.z) * Math.cos(entry.state.heading);
        const playerSide = Math.abs((player.x - entry.state.x) * Math.cos(entry.state.heading) - (player.z - entry.state.z) * Math.sin(entry.state.heading));
        if (playerAhead > 0 && playerSide < 2.2) obstacleDistance = Math.min(obstacleDistance, playerAhead);
        const signal = trafficLights?.isLightRedOrYellow?.(entry.state.x, entry.state.z, entry.state.heading, 25);
        if (signal?.stop) obstacleDistance = Math.min(obstacleDistance, signal.distanceToStop);
        const gap = 2.4 + Math.max(0, entry.state.speed) * 1.35;
        const braking = obstacleDistance < gap ? clamp((gap - obstacleDistance) / Math.max(gap, .1), 0, 1) : 0;
        const acceleration = clamp((desired - entry.state.speed) / Math.max(desired, 1), 0, 1) * (1 - braking);
        if (Math.abs(entry.state.speed) < .35 && acceleration > .25 && targetDistance > 3) entry.stuckSeconds += elapsed; else entry.stuckSeconds = 0;
        if (entry.stuckSeconds > 5) { entry.reverseSeconds = 1.35; entry.stuckSeconds = 0; chooseNextPath(entry); }
        const reversing = entry.reverseSeconds > 0;
        entry.reverseSeconds = Math.max(0, entry.reverseSeconds - elapsed);
        entry.sim.step(elapsed, { throttle: reversing ? .42 : acceleration, brake: braking, steer: reversing ? -turn : turn, reverse: reversing }, entry.path.surface, state => worldCollisionFn?.(state, entry));
        entry.hazardSeconds = Math.max(0, entry.hazardSeconds - elapsed);
        entry.hazards = entry.hazardSeconds > 0;
        Object.assign(entry.lights, { brake: braking > .05 || entry.state.brakeLights, reverse: entry.state.reverseLights, hazards: entry.hazards });
        entry.mesh.position.set(entry.state.x, entry.mesh.position.y, entry.state.z);
        entry.mesh.rotation.y = entry.state.heading;
      }
      while (vehicles.length > maxVehicles) vehicles.pop();
    },
  };
  return controller;
}
