import * as T from 'three';
import { mergeGeometries } from '/utils/BufferGeometryUtils.js';

export const ROAD_SPECS = {
  trunk:         { width: 9.6, surface: 'asphalt',   layer: 5, markings: 'trunk',     sidewalk: true,  curb: true },
  trunk_link:    { width: 6.4, surface: 'asphalt',   layer: 4, markings: 'dashed',    sidewalk: false, curb: true },
  primary:       { width: 8.6, surface: 'asphalt',   layer: 4, markings: 'double',    sidewalk: true,  curb: true },
  secondary:     { width: 7.6, surface: 'asphalt',   layer: 3, markings: 'dashed',    sidewalk: true,  curb: true },
  tertiary:      { width: 6.8, surface: 'fanCobble', layer: 2, markings: 'none',      sidewalk: true,  curb: true },
  residential:   { width: 5.4, surface: 'cobble',    layer: 1, markings: 'none',      sidewalk: true,  curb: true },
  unclassified:  { width: 5.2, surface: 'cobble',    layer: 1, markings: 'none',      sidewalk: false, curb: true },
  living_street: { width: 4.4, surface: 'fanCobble', layer: 1, markings: 'none',      sidewalk: false, curb: false },
  service:       { width: 4.0, surface: 'cobble',    layer: 0, markings: 'none',      sidewalk: false, curb: false },
  track:         { width: 3.2, surface: 'dirt',      layer: 0, markings: 'none',      sidewalk: false, curb: false },
};

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function toTexture(canvas, colorSpace = T.SRGBColorSpace, repeat = true) {
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = colorSpace;
  if (repeat) {
    tex.wrapS = T.RepeatWrapping;
    tex.wrapT = T.RepeatWrapping;
  }
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

export function createRoadMaterials() {
  const rand = mulberry32(10102026);

  // 1. Realistic worn Turkish asphalt (albedo + bump)
  const [ac, ag] = makeCanvas(512, 512);
  const [abc, abg] = makeCanvas(512, 512);
  ag.fillStyle = '#3d4044';
  ag.fillRect(0, 0, 512, 512);
  abg.fillStyle = '#808080';
  abg.fillRect(0, 0, 512, 512);

  // Subtle wheel tracks (left & right lanes)
  for (const cx of [140, 215, 297, 372]) {
    const grad = ag.createLinearGradient(cx - 28, 0, cx + 28, 0);
    grad.addColorStop(0, 'rgba(25,27,30,0)');
    grad.addColorStop(0.5, 'rgba(22,24,27,0.22)');
    grad.addColorStop(1, 'rgba(25,27,30,0)');
    ag.fillStyle = grad;
    ag.fillRect(cx - 28, 0, 56, 512);
  }
  // Dusty gutter edges
  for (const [x0, x1] of [[0, 34], [512, 478]]) {
    const g = ag.createLinearGradient(x0, 0, x1, 0);
    g.addColorStop(0, 'rgba(130,126,116,0.34)');
    g.addColorStop(1, 'rgba(130,126,116,0)');
    ag.fillStyle = g;
    ag.fillRect(Math.min(x0, x1), 0, 34, 512);
  }
  // Aggregate speckles
  for (let i = 0; i < 18000; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const v = 42 + Math.floor(rand() * 48);
    const sz = rand() < 0.8 ? 1.5 : 2.6;
    ag.fillStyle = `rgb(${v},${v + 1},${v + 2})`;
    ag.fillRect(x, y, sz, sz);
    const bv = 95 + Math.floor(rand() * 65);
    abg.fillStyle = `rgb(${bv},${bv},${bv})`;
    abg.fillRect(x, y, sz, sz);
  }
  // Faint asphalt seams/cracks
  ag.strokeStyle = 'rgba(22,23,25,0.45)';
  ag.lineWidth = 1.2;
  for (let c = 0; c < 6; c++) {
    let x = 40 + rand() * 432, y = rand() * 512;
    ag.beginPath(); ag.moveTo(x, y);
    for (let s = 0; s < 8; s++) {
      x += (rand() - 0.5) * 18;
      y += 8 + rand() * 20;
      ag.lineTo(x, y);
    }
    ag.stroke();
  }

  // 2. Kepsut interlocking concrete pavers (kilit parke tasi)
  const [cc, cg] = makeCanvas(512, 512);
  const [cbc, cbg] = makeCanvas(512, 512);
  cg.fillStyle = '#4c4e4a';
  cg.fillRect(0, 0, 512, 512);
  cbg.fillStyle = '#2a2a2a';
  cbg.fillRect(0, 0, 512, 512);

  const cols = 12, rows = 16;
  const bw = 512 / cols, bh = 512 / rows;
  for (let r = -1; r <= rows; r++) {
    const stagger = (r % 2) * (bw * 0.5);
    for (let c = -1; c <= cols + 1; c++) {
      const bx = c * bw + stagger;
      const by = r * bh;
      const tone = 122 + Math.floor((rand() - 0.5) * 26);
      const warm = Math.floor((rand() - 0.5) * 8);
      cg.fillStyle = `rgb(${tone + warm},${tone + 1},${tone - warm})`;
      cg.beginPath();
      const pad = 2.0;
      const indent = 3.2;
      cg.moveTo(bx + pad, by + pad);
      cg.lineTo(bx + bw - pad, by + pad);
      cg.lineTo(bx + bw - pad - indent, by + bh * 0.5);
      cg.lineTo(bx + bw - pad, by + bh - pad);
      cg.lineTo(bx + pad, by + bh - pad);
      cg.lineTo(bx + pad + indent, by + bh * 0.5);
      cg.closePath();
      cg.fill();

      const bt = 195 + Math.floor((rand() - 0.5) * 30);
      cbg.fillStyle = `rgb(${bt},${bt},${bt})`;
      cbg.fillRect(bx + pad + 1, by + pad + 1, bw - pad * 2 - 2, bh - pad * 2 - 2);
    }
  }
  // Light grit on pavers
  for (let i = 0; i < 4500; i++) {
    const x = rand() * 512, y = rand() * 512;
    const g = 85 + Math.floor(rand() * 70);
    cg.fillStyle = `rgba(${g},${g},${g},0.22)`;
    cg.fillRect(x, y, 2, 2);
  }

  // 3. Kepsut Carsi Fan/Arch Cobblestone with Center Gutter (IMG_20250125_231114.jpg)
  const [fc, fg] = makeCanvas(512, 512);
  const [fbc, fbg] = makeCanvas(512, 512);
  fg.fillStyle = '#3a3a38';
  fg.fillRect(0, 0, 512, 512);
  fbg.fillStyle = '#404040';
  fbg.fillRect(0, 0, 512, 512);

  // Arched fan pattern (yelpaze parke)
  const fanRadius = 42;
  for (let row = -1; row <= 14; row++) {
    const yCenter = row * 38;
    const stagger = (row % 2) * (fanRadius * 0.9);
    for (let col = -2; col <= 14; col++) {
      const xCenter = col * (fanRadius * 1.8) + stagger;
      for (let r = 8; r <= fanRadius; r += 7.5) {
        const stoneAngleStep = 0.22;
        for (let th = Math.PI * 0.15; th <= Math.PI * 0.85; th += stoneAngleStep) {
          const px = xCenter + Math.cos(th) * r;
          const py = yCenter + Math.sin(th) * r;
          if (px < -10 || px > 522 || py < -10 || py > 522) continue;
          const tone = 135 + Math.floor((rand() - 0.5) * 32);
          const warm = Math.floor((rand() - 0.5) * 10);
          fg.fillStyle = `rgb(${tone + warm},${tone + 2},${tone - warm})`;
          fg.fillRect(px - 2.8, py - 2.8, 5.6, 5.6);
          const bv = 190 + Math.floor((rand() - 0.5) * 35);
          fbg.fillStyle = `rgb(${bv},${bv},${bv})`;
          fbg.fillRect(px - 2.8, py - 2.8, 5.6, 5.6);
        }
      }
    }
  }

  // Center stone gutter (orta su oluğu)
  fg.fillStyle = '#2d2e2c';
  fg.fillRect(238, 0, 36, 512);
  fbg.fillStyle = '#202020';
  fbg.fillRect(238, 0, 36, 512);
  for (let y = 0; y < 512; y += 24) {
    fg.fillStyle = '#6e706c';
    fg.fillRect(240, y + 2, 32, 20);
    fbg.fillStyle = '#e0e0e0';
    fbg.fillRect(240, y + 2, 32, 20);
  }

  // 4. Sidewalk concrete tiles
  const [sc, sg] = makeCanvas(256, 256);
  const [sbc, sbg] = makeCanvas(256, 256);
  sg.fillStyle = '#7c786e';
  sg.fillRect(0, 0, 256, 256);
  sbg.fillStyle = '#404040';
  sbg.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const v = 166 + Math.floor((rand() - 0.5) * 18);
      sg.fillStyle = `rgb(${v + 2},${v},${v - 5})`;
      sg.fillRect(c * 64 + 2, r * 64 + 2, 60, 60);
      sbg.fillStyle = '#d2d2d2';
      sbg.fillRect(c * 64 + 2, r * 64 + 2, 60, 60);
    }
  }
  for (let i = 0; i < 1600; i++) {
    const v = 135 + Math.floor(rand() * 50);
    sg.fillStyle = `rgba(${v},${v},${v - 4},0.25)`;
    sg.fillRect(rand() * 256, rand() * 256, 2, 2);
  }

  // 4. Dirt / stabilized track texture
  const [dc, dg] = makeCanvas(256, 256);
  dg.fillStyle = '#8b7a62';
  dg.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 5000; i++) {
    const v = 105 + Math.floor(rand() * 55);
    dg.fillStyle = `rgb(${v + 12},${v + 2},${v - 14})`;
    dg.fillRect(rand() * 256, rand() * 256, 2.5, 2.5);
  }

  return {
    asphalt: new T.MeshStandardMaterial({
      map: toTexture(ac),
      bumpMap: toTexture(abc, T.NoColorSpace),
      bumpScale: 0.035,
      roughness: 0.86,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
    cobble: new T.MeshStandardMaterial({
      map: toTexture(cc),
      bumpMap: toTexture(cbc, T.NoColorSpace),
      bumpScale: 0.05,
      roughness: 0.88,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
    fanCobble: new T.MeshStandardMaterial({
      map: toTexture(fc),
      bumpMap: toTexture(fbc, T.NoColorSpace),
      bumpScale: 0.045,
      roughness: 0.86,
      metalness: 0.03,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
    dirt: new T.MeshStandardMaterial({
      map: toTexture(dc),
      roughness: 0.96,
      metalness: 0.0,
    }),
    sidewalk: new T.MeshStandardMaterial({
      map: toTexture(sc),
      bumpMap: toTexture(sbc, T.NoColorSpace),
      bumpScale: 0.03,
      roughness: 0.88,
    }),
    curb: new T.MeshStandardMaterial({
      color: 0xc8c3b8,
      roughness: 0.84,
    }),
    whiteLine: new T.MeshStandardMaterial({
      color: 0xe9e6dc,
      roughness: 0.72,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
    yellowLine: new T.MeshStandardMaterial({
      color: 0xe3b848,
      roughness: 0.72,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
    iron: new T.MeshStandardMaterial({
      color: 0x3b3f42,
      roughness: 0.65,
      metalness: 0.55,
    }),
    pole: new T.MeshStandardMaterial({
      color: 0x5c6469,
      roughness: 0.55,
      metalness: 0.45,
    }),
    lampHead: new T.MeshStandardMaterial({
      color: 0xf4ecd4,
      emissive: 0xffd28a,
      emissiveIntensity: 0,
      roughness: 0.3,
    }),
  };
}

function makeRoadStrip(a, b, width, y, uScale = 1, vTile = 6.0) {
  const dx = b.x - a.x;
  const dz = b.y - a.y;
  const len = Math.hypot(dx, dz);
  if (len < 0.08) return null;
  const nx = -dz / len;
  const nz = dx / len;
  const hw = width * 0.5;

  const p0x = a.x - nx * hw, p0z = a.y - nz * hw;
  const p1x = a.x + nx * hw, p1z = a.y + nz * hw;
  const p2x = b.x + nx * hw, p2z = b.y + nz * hw;
  const p3x = b.x - nx * hw, p3z = b.y - nz * hw;

  const vMax = len / vTile;
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute([
    p0x, y, p0z,  p1x, y, p1z,  p2x, y, p2z,
    p0x, y, p0z,  p2x, y, p2z,  p3x, y, p3z,
  ], 3));
  geo.setAttribute('normal', new T.Float32BufferAttribute([
    0, 1, 0,  0, 1, 0,  0, 1, 0,
    0, 1, 0,  0, 1, 0,  0, 1, 0,
  ], 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute([
    0, 0,      uScale, 0,     uScale, vMax,
    0, 0,      uScale, vMax,  0, vMax,
  ], 2));
  return geo;
}

function makeJunctionDisc(center, radius, y, tileMeters = 5.0) {
  const segs = 14;
  const pos = [];
  const norm = [];
  const uv = [];
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    const x0 = center.x + Math.cos(a0) * radius;
    const z0 = center.y + Math.sin(a0) * radius;
    const x1 = center.x + Math.cos(a1) * radius;
    const z1 = center.y + Math.sin(a1) * radius;
    // Counter-clockwise when viewed from +Y
    pos.push(center.x, y, center.y, x1, y, z1, x0, y, z0);
    norm.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
    uv.push(
      center.x / tileMeters, center.y / tileMeters,
      x1 / tileMeters, z1 / tileMeters,
      x0 / tileMeters, z0 / tileMeters,
    );
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new T.Float32BufferAttribute(norm, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  return geo;
}

function makeBoxUV(width, height, depth, x, y, z, angle, vTile = 1.6) {
  const g = new T.BoxGeometry(width, height, depth);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * (width / vTile), uv.getY(i) * (depth / vTile));
  }
  g.rotateY(angle).translate(x, y, z);
  const nonIdx = g.toNonIndexed();
  g.dispose();
  return nonIdx;
}

function addStreetSign(scene, name, point, angle) {
  const [canvas, ctx] = makeCanvas(512, 112);
  ctx.fillStyle = '#0e4c8a';
  ctx.fillRect(0, 0, 512, 112);
  ctx.strokeStyle = '#f2f4f7';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 96);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 36px system-ui, sans-serif';
  ctx.fillText(name, 256, 58, 464);

  const tex = toTexture(canvas, T.SRGBColorSpace, false);
  const group = new T.Group();
  group.position.set(point.x, 0, point.y);
  group.rotation.y = angle;

  const pole = new T.Mesh(
    new T.CylinderGeometry(0.035, 0.04, 2.75, 8),
    new T.MeshStandardMaterial({ color: 0x676f74, roughness: 0.55, metalness: 0.4 }),
  );
  pole.position.y = 1.375;
  group.add(pole);

  const board = new T.Mesh(
    new T.BoxGeometry(1.18, 0.26, 0.03),
    new T.MeshStandardMaterial({ map: tex, roughness: 0.45 }),
  );
  board.position.set(0, 2.55, 0);
  group.add(board);
  scene.add(group);
}

export function addSatelliteGround(scene, satTexture, satMeta) {
  // Distant apron outside satellite footprint
  const apron = new T.Mesh(
    new T.PlaneGeometry(2800, 2800),
    new T.MeshStandardMaterial({ color: 0x5d6945, roughness: 0.98 }),
  );
  apron.rotation.x = -Math.PI / 2;
  apron.position.y = -0.08;
  scene.add(apron);

  if (satTexture && satMeta) {
    satTexture.colorSpace = T.SRGBColorSpace;
    satTexture.anisotropy = 16;
    satTexture.minFilter = T.LinearMipmapLinearFilter;
    satTexture.magFilter = T.LinearFilter;
    const plane = new T.Mesh(
      new T.PlaneGeometry(satMeta.widthMeters, satMeta.heightMeters),
      new T.MeshStandardMaterial({
        map: satTexture,
        roughness: 0.95,
        metalness: 0.0,
      }),
    );
    plane.rotation.x = -Math.PI / 2;
    plane.position.set(satMeta.centerX, -0.025, satMeta.centerZ);
    plane.receiveShadow = true;
    scene.add(plane);
  }
}

export function buildRealisticRoads(scene, ways, blocked, park) {
  const mats = createRoadMaterials();
  const buckets = {
    asphalt: [],
    cobble: [],
    fanCobble: [],
    dirt: [],
    sidewalk: [],
    curb: [],
    whiteLine: [],
    yellowLine: [],
    iron: [],
    pole: [],
    lampHead: [],
  };

  const nodeInfo = new Map(); // point -> { maxWidth, maxLayer, surface, degree }
  const rawSegments = [];

  for (const { tags, points } of ways) {
    const spec = ROAD_SPECS[tags.highway];
    if (!spec) continue;
    const surface = ['paving_stones', 'sett', 'cobblestone'].includes(tags.surface)
      ? 'cobble'
      : tags.surface === 'asphalt'
        ? 'asphalt'
        : spec.surface;
    const layerY = 0.006 + spec.layer * 0.0045;

    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1];
      const b = points[i];
      const length = a.distanceTo(b);
      if (length < 0.1) continue;
      const axis = b.clone().sub(a).divideScalar(length);
      const across = new T.Vector2(axis.y, -axis.x);
      const angle = Math.atan2(axis.x, axis.y);
      const middle = a.clone().lerp(b, 0.5);

      rawSegments.push({
        a, b, length, axis, across, angle, middle,
        spec, surface, layerY,
        highway: tags.highway,
        name: tags.name ?? tags.ref ?? '',
      });

      for (const pt of [a, b]) {
        const prev = nodeInfo.get(pt);
        if (!prev) {
          nodeInfo.set(pt, { maxWidth: spec.width, maxLayer: spec.layer, surface, layerY, degree: 1 });
        } else {
          prev.degree += 1;
          if (spec.layer > prev.maxLayer || (spec.layer === prev.maxLayer && spec.width > prev.maxWidth)) {
            prev.maxWidth = spec.width;
            prev.maxLayer = spec.layer;
            prev.surface = surface;
            prev.layerY = layerY;
          }
        }
      }
    }
  }

  // Build road strips, lane markings, crosswalks, manholes
  const namedPlaced = new Set();
  const lampSites = [];

  for (const seg of rawSegments) {
    const { a, b, length, axis, across, angle, spec, surface, layerY } = seg;
    const uScale = surface === 'cobble' ? Math.max(1, spec.width / 2.2) : 1;
    const vTile = surface === 'cobble' ? 2.4 : 6.0;

    const strip = makeRoadStrip(a, b, spec.width, layerY, uScale, vTile);
    if (strip) buckets[surface].push(strip);

    const markY = layerY + 0.006;

    // Road markings for main avenues
    if (spec.markings === 'trunk' || spec.markings === 'double') {
      // Edge solid lines
      for (const s of [-1, 1]) {
        const edgeA = a.clone().addScaledVector(across, s * (spec.width * 0.5 - 0.35));
        const edgeB = b.clone().addScaledVector(across, s * (spec.width * 0.5 - 0.35));
        const edgeLine = makeRoadStrip(edgeA, edgeB, 0.12, markY, 1, 10);
        if (edgeLine) buckets.whiteLine.push(edgeLine);
      }
      // Double yellow center line
      for (const s of [-1, 1]) {
        const cA = a.clone().addScaledVector(across, s * 0.11);
        const cB = b.clone().addScaledVector(across, s * 0.11);
        const cLine = makeRoadStrip(cA, cB, 0.11, markY, 1, 10);
        if (cLine) buckets.yellowLine.push(cLine);
      }
    } else if (spec.markings === 'dashed' && length > 5.5) {
      // Edge solid lines on secondary/tertiary
      if (spec.width >= 7.2) {
        for (const s of [-1, 1]) {
          const edgeA = a.clone().addScaledVector(across, s * (spec.width * 0.5 - 0.28));
          const edgeB = b.clone().addScaledVector(across, s * (spec.width * 0.5 - 0.28));
          const edgeLine = makeRoadStrip(edgeA, edgeB, 0.10, markY, 1, 10);
          if (edgeLine) buckets.whiteLine.push(edgeLine);
        }
      }
      // Center dashed line
      for (let d = 3.0; d < length - 3.5; d += 6.0) {
        const p0 = a.clone().addScaledVector(axis, d);
        const p1 = a.clone().addScaledVector(axis, Math.min(d + 2.4, length - 2.5));
        const dash = makeRoadStrip(p0, p1, 0.11, markY, 1, 4);
        if (dash) buckets.whiteLine.push(dash);
      }
    }

    // Zebra crosswalks at major intersections (degree >= 3)
    if (spec.layer >= 2 && length > 11) {
      for (const [endPt, dir] of [[a, 1], [b, -1]]) {
        const info = nodeInfo.get(endPt);
        if (!info || info.degree < 3) continue;
        const offset = Math.max(info.maxWidth * 0.5 + 1.4, 4.6);
        if (offset + 2.5 > length * 0.5) continue;
        const zCenter = endPt.clone().addScaledVector(axis, dir * offset);
        const stripeCount = Math.floor((spec.width - 1.1) / 0.85);
        for (let k = 0; k < stripeCount; k++) {
          const lat = (k - (stripeCount - 1) / 2) * 0.85;
          const p0 = zCenter.clone().addScaledVector(across, lat).addScaledVector(axis, -1.2);
          const p1 = zCenter.clone().addScaledVector(across, lat).addScaledVector(axis, 1.2);
          const stripe = makeRoadStrip(p0, p1, 0.42, markY + 0.002, 1, 4);
          if (stripe) buckets.whiteLine.push(stripe);
        }
      }
    }

    // Manhole covers along residential & avenue roads near town center
    if (length > 18 && seg.middle.length() < 320 && spec.layer >= 1) {
      const mPt = a.clone().addScaledVector(axis, length * 0.5).addScaledVector(across, spec.width * 0.22);
      const manhole = new T.CylinderGeometry(0.32, 0.32, 0.012, 12)
        .translate(mPt.x, layerY + 0.006, mPt.y);
      buckets.iron.push(manhole.toNonIndexed());
      manhole.dispose();
    }

    // Continuous 3D curbs & sidewalks (skip overlapping park segment curbs & buildings)
    const isParkSeg = park && seg.middle.distanceToSquared(park.middle) < 1.5;
    if (spec.curb && !isParkSeg && seg.middle.length() < 420) {
      const degA = nodeInfo.get(a)?.degree ?? 1;
      const degB = nodeInfo.get(b)?.degree ?? 1;
      const trimA = degA >= 3 ? (nodeInfo.get(a).maxWidth * 0.5 + 0.6) : 0.4;
      const trimB = degB >= 3 ? (nodeInfo.get(b).maxWidth * 0.5 + 0.6) : 0.4;
      const usable = length - trimA - trimB;
      if (usable > 3.2) {
        const pieceLen = 4.2;
        const pieces = Math.max(1, Math.round(usable / pieceLen));
        const step = usable / pieces;
        const swWidth = spec.layer >= 2 ? 1.25 : 0.95;

        for (const sideSign of [-1, 1]) {
          for (let p = 0; p < pieces; p++) {
            const dMid = trimA + (p + 0.5) * step;
            const centerOnRoad = a.clone().addScaledVector(axis, dMid);
            const curbPt = centerOnRoad.clone().addScaledVector(across, sideSign * (spec.width * 0.5 + 0.11));
            const swPt = centerOnRoad.clone().addScaledVector(across, sideSign * (spec.width * 0.5 + 0.20 + swWidth * 0.5));
            if (blocked(curbPt, 0.25) || blocked(swPt, 0.50)) continue;

            buckets.curb.push(makeBoxUV(0.20, 0.13, step + 0.04, curbPt.x, 0.065, curbPt.y, angle, 1.0));
            if (spec.sidewalk) {
              buckets.sidewalk.push(makeBoxUV(swWidth, 0.10, step + 0.04, swPt.x, 0.05, swPt.y, angle, 1.5));
            }
          }
        }
      }
    }

    // Street lamps along main streets & central Kasapzade
    if (spec.layer >= 1 && seg.middle.length() < 260 && length > 14) {
      const spacing = spec.layer >= 2 ? 26 : 34;
      for (let d = 7; d < length - 7; d += spacing) {
        const base = a.clone().addScaledVector(axis, d).addScaledVector(across, spec.width * 0.5 + 0.35);
        if (blocked(base, 0.35)) continue;
        if (lampSites.some(p => p.distanceToSquared(base) < 18 * 18)) continue;
        lampSites.push(base);

        const poleH = spec.layer >= 2 ? 6.2 : 5.0;
        const pole = new T.CylinderGeometry(0.06, 0.095, poleH, 7).translate(base.x, poleH * 0.5, base.y);
        buckets.pole.push(pole.toNonIndexed());
        pole.dispose();

        const armDir = across.clone().multiplyScalar(-1);
        const armMid = base.clone().addScaledVector(armDir, 0.65);
        buckets.pole.push(makeBoxUV(0.08, 0.08, 1.35, armMid.x, poleH - 0.12, armMid.y, Math.atan2(armDir.x, armDir.y), 1));

        const lampPt = base.clone().addScaledVector(armDir, 1.25);
        buckets.lampHead.push(makeBoxUV(0.24, 0.09, 0.42, lampPt.x, poleH - 0.2, lampPt.y, Math.atan2(armDir.x, armDir.y), 1));
      }
    }

    // Real OSM street name signs (once per named street near center)
    if (seg.name && !namedPlaced.has(seg.name) && seg.middle.length() < 340 && length > 10) {
      const signPt = a.clone().addScaledVector(axis, Math.min(8, length * 0.4))
        .addScaledVector(across, spec.width * 0.5 + 0.55);
      if (!blocked(signPt)) {
        namedPlaced.add(seg.name);
        addStreetSign(scene, seg.name, signPt, angle + Math.PI / 2);
      }
    }
  }

  // Smooth rounded junction caps at every road node
  for (const [pt, info] of nodeInfo) {
    if (info.degree < 2) continue;
    const radius = info.maxWidth * 0.5 + 0.06;
    const disc = makeJunctionDisc(pt, radius, info.layerY - 0.001, info.surface === 'cobble' ? 2.4 : 6.0);
    buckets[info.surface].push(disc);
  }

  // Merge and add each bucket to scene
  for (const [key, list] of Object.entries(buckets)) {
    if (!list.length) continue;
    const merged = mergeGeometries(list, false);
    if (merged) {
      const mesh = new T.Mesh(merged, mats[key]);
      mesh.receiveShadow = true;
      scene.add(mesh);
    }
    for (const g of list) g.dispose();
  }

  return {
    lampMaterial: mats.lampHead,
  };
}
