import * as T from 'three';

const CYCLE = [
  { state: 'green', seconds: 18 },
  { state: 'yellow', seconds: 3 },
  { state: 'red', seconds: 21 },
];
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const forwardDistance = (from, heading, target) => {
  const dx = target.x - from.x, dz = target.z - from.z;
  return dx * Math.sin(heading) + dz * Math.cos(heading);
};

function pointOf(value) {
  // The existing Kepsut renderer stores road points in THREE.Vector2, where
  // the world Z coordinate is named y. Plain game data can still use { x, z }.
  return { x: Number(value?.x ?? value?.[0]) || 0, z: Number(value?.z ?? value?.y ?? value?.[1]) || 0 };
}

function deriveIntersections(roadNetwork) {
  const hits = [];
  const roads = roadNetwork?.roads ?? roadNetwork?.streetSections ?? [];
  for (const road of roads) {
    const points = road.points ?? road.path ?? [];
    for (const value of points.slice(1, -1)) hits.push(pointOf(value));
  }
  return hits.filter((point, index) => hits.findIndex(other => Math.hypot(point.x - other.x, point.z - other.z) < 3) === index)
    .map((point, index) => ({ id: `junction-${index}`, ...point }));
}

function makePole(state, direction = 0) {
  const group = new T.Group();
  const metal = new T.MeshStandardMaterial({ color: 0x6c7075, roughness: .55, metalness: .72 });
  const housing = new T.MeshStandardMaterial({ color: 0x111214, roughness: .5, metalness: .2 });
  const pole = new T.Mesh(new T.CylinderGeometry(.055, .075, 4.1, 10), metal);
  pole.position.y = 2.05;
  const arm = new T.Mesh(new T.BoxGeometry(.1, .1, .6), metal);
  arm.position.set(0, 3.55, .28);
  const box = new T.Mesh(new T.BoxGeometry(.48, 1.25, .32), housing);
  box.position.set(0, 3.1, .62);
  const materials = [0xff1717, 0xffbf18, 0x19ed4d].map(color => new T.MeshStandardMaterial({
    color: 0x161616, emissive: color, emissiveIntensity: .035, roughness: .3,
  }));
  const lenses = materials.map((material, index) => {
    const lens = new T.Mesh(new T.SphereGeometry(.135, 12, 8), material);
    lens.position.set(0, 3.48 - index * .4, .81);
    return lens;
  });
  group.add(pole, arm, box, ...lenses);
  group.position.set(state.x + Math.sin(direction) * 3.2, 0, state.z + Math.cos(direction) * 3.2);
  group.rotation.y = direction;
  group.userData = { trafficLight: true, intersectionId: state.id, direction, lenses };
  return group;
}

export function createTrafficLightNetwork(options = {}) {
  const supplied = options.intersections ?? deriveIntersections(options.roadNetwork);
  const intersections = supplied.map((source, index) => ({
    id: source.id ?? `junction-${index}`,
    ...pointOf(source),
    headings: source.headings?.length ? source.headings : [0, Math.PI / 2, Math.PI, -Math.PI / 2],
    phase: clamp(Number(source.phase) || 0, 0, CYCLE.length - 1),
    elapsed: 0,
    state: CYCLE[clamp(Number(source.phase) || 0, 0, CYCLE.length - 1)].state,
    mesh: null,
  }));
  const root = new T.Group();
  root.name = 'traffic-lights';
  const refresh = intersection => {
    if (!intersection.mesh) return;
    const active = intersection.state === 'green' ? 2 : intersection.state === 'yellow' ? 1 : 0;
    intersection.mesh.traverse(object => {
      const lenses = object.userData?.lenses;
      if (lenses) lenses.forEach((lens, index) => lens.material.emissiveIntensity = index === active ? 2.4 : .035);
    });
  };
  const createLightPoleMesh = (intersection = intersections[0] ?? { id: 'preview', x: 0, z: 0 }) => {
    const junction = typeof intersection === 'string' ? intersections.find(item => item.id === intersection) : intersection;
    const assembly = new T.Group();
    const headings = junction.headings?.length ? junction.headings : [0, Math.PI / 2, Math.PI, -Math.PI / 2];
    for (const heading of headings) assembly.add(makePole(junction, heading));
    junction.mesh = assembly;
    refresh(junction);
    return assembly;
  };
  for (const intersection of intersections) root.add(createLightPoleMesh(intersection));
  return {
    intersections,
    mesh: root,
    createLightPoleMesh,
    update(dt = 0) {
      let remaining = clamp(dt, 0, 120);
      for (const intersection of intersections) {
        let changed = false;
        while (remaining > 0) {
          const duration = CYCLE[intersection.phase].seconds;
          const advance = Math.min(remaining, duration - intersection.elapsed);
          intersection.elapsed += advance;
          remaining -= advance;
          if (intersection.elapsed >= duration - 1e-9) {
            intersection.elapsed = 0;
            intersection.phase = (intersection.phase + 1) % CYCLE.length;
            intersection.state = CYCLE[intersection.phase].state;
            changed = true;
          }
        }
        if (changed) refresh(intersection);
        remaining = clamp(dt, 0, 120);
      }
    },
    isLightRedOrYellow(x, z, heading, lookaheadDist = 18) {
      let closest = null;
      for (const intersection of intersections) {
        if (intersection.state === 'green') continue;
        const direction = Math.atan2(intersection.x - x, intersection.z - z);
        const angle = Math.atan2(Math.sin(direction - heading), Math.cos(direction - heading));
        const distance = forwardDistance({ x, z }, heading, intersection) - 3.2;
        if (Math.abs(angle) > .72 || distance < -2 || distance > lookaheadDist) continue;
        if (!closest || distance < closest.distanceToStop) closest = { stop: true, distanceToStop: Math.max(0, distance), intersectionId: intersection.id, state: intersection.state };
      }
      return closest ?? { stop: false, distanceToStop: Infinity, intersectionId: null, state: 'green' };
    },
  };
}
