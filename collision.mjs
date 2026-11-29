// 2B Yönlü Kutu (OBB) ve Çember tabanlı sıfır-delinmeli bina/araç çarpışma motoru.
// Uzamsal ızgara (spatial hash) ile 700+ bina arasında O(1) sorgu sağlar.

const CELL_SIZE = 24;

export function pointInPolygon(px, py, polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i];
    const b = polygon[j];
    if ((a.y > py) !== (b.y > py) &&
        px < ((b.x - a.x) * (py - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

export function distSqPointToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-10) {
    const ex = px - ax;
    const ey = py - ay;
    return ex * ex + ey * ey;
  }
  let t = ((px - ax) * dx + (py - ay) * dy) / lenSq;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  const cx = ax + t * dx;
  const cy = ay + t * dy;
  const ex = px - cx;
  const ey = py - cy;
  return ex * ex + ey * ey;
}

function orient2D(ax, ay, bx, by, cx, cy) {
  return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
}

export function segmentsIntersect(ax, ay, bx, by, cx, cy, dx, dy) {
  const o1 = orient2D(ax, ay, bx, by, cx, cy);
  const o2 = orient2D(ax, ay, bx, by, dx, dy);
  const o3 = orient2D(cx, cy, dx, dy, ax, ay);
  const o4 = orient2D(cx, cy, dx, dy, bx, by);
  if (((o1 > 0 && o2 < 0) || (o1 < 0 && o2 > 0)) &&
      ((o3 > 0 && o4 < 0) || (o3 < 0 && o4 > 0))) {
    return true;
  }
  return false;
}

export function obbCorners(cx, cy, heading, halfLength, halfWidth) {
  const fx = Math.sin(heading);
  const fy = Math.cos(heading);
  const sx = fy;
  const sy = -fx;
  return [
    { x: cx + fx * halfLength + sx * halfWidth, y: cy + fy * halfLength + sy * halfWidth },
    { x: cx + fx * halfLength - sx * halfWidth, y: cy + fy * halfLength - sy * halfWidth },
    { x: cx - fx * halfLength - sx * halfWidth, y: cy - fy * halfLength - sy * halfWidth },
    { x: cx - fx * halfLength + sx * halfWidth, y: cy - fy * halfLength + sy * halfWidth },
  ];
}

export function pointInOBB(px, py, cx, cy, heading, halfLength, halfWidth) {
  const dx = px - cx;
  const dy = py - cy;
  const fx = Math.sin(heading);
  const fy = Math.cos(heading);
  const sx = fy;
  const sy = -fx;
  const along = Math.abs(dx * fx + dy * fy);
  const across = Math.abs(dx * sx + dy * sy);
  return along <= halfLength && across <= halfWidth;
}

export function obbIntersectsPolygon(cx, cy, heading, halfLength, halfWidth, polygon) {
  const corners = obbCorners(cx, cy, heading, halfLength, halfWidth);
  // 1. Aracın herhangi bir köşesi veya merkezi bina içinde mi?
  if (pointInPolygon(cx, cy, polygon)) return true;
  for (let i = 0; i < 4; i++) {
    if (pointInPolygon(corners[i].x, corners[i].y, polygon)) return true;
  }
  // 2. Binanın herhangi bir köşesi aracın OBB kutusu içinde mi? (9-nokta delinmesini %100 önler)
  for (let i = 0; i < polygon.length; i++) {
    const v = polygon[i];
    if (pointInOBB(v.x, v.y, cx, cy, heading, halfLength, halfWidth)) return true;
  }
  // 3. Araç kenarları ile bina kenarları kesişiyor mu?
  const n = polygon.length;
  for (let i = 0; i < 4; i++) {
    const a = corners[i];
    const b = corners[(i + 1) & 3];
    for (let j = 0; j < n; j++) {
      const c = polygon[j];
      const d = polygon[(j + 1) % n];
      if (segmentsIntersect(a.x, a.y, b.x, b.y, c.x, c.y, d.x, d.y)) return true;
    }
  }
  return false;
}

export function obbIntersectsCircle(cx, cy, heading, halfLength, halfWidth, ox, oy, radius) {
  const dx = ox - cx;
  const dy = oy - cy;
  const fx = Math.sin(heading);
  const fy = Math.cos(heading);
  const sx = fy;
  const sy = -fx;
  const along = Math.max(-halfLength, Math.min(halfLength, dx * fx + dy * fy));
  const across = Math.max(-halfWidth, Math.min(halfWidth, dx * sx + dy * sy));
  const nearX = cx + fx * along + sx * across;
  const nearY = cy + fy * along + sy * across;
  const ex = ox - nearX;
  const ey = oy - nearY;
  return ex * ex + ey * ey < radius * radius;
}

export function obbIntersectsOBB(a, b) {
  const ca = obbCorners(a.x, a.y, a.heading, a.halfLength, a.halfWidth);
  const cb = obbCorners(b.x, b.y, b.heading, b.halfLength, b.halfWidth);
  // SAT on the 4 unique edge normals (2 from A, 2 from B)
  const axes = [
    { x: Math.sin(a.heading), y: Math.cos(a.heading) },
    { x: Math.cos(a.heading), y: -Math.sin(a.heading) },
    { x: Math.sin(b.heading), y: Math.cos(b.heading) },
    { x: Math.cos(b.heading), y: -Math.sin(b.heading) },
  ];
  for (const axis of axes) {
    let minA = Infinity, maxA = -Infinity;
    let minB = Infinity, maxB = -Infinity;
    for (let i = 0; i < 4; i++) {
      const pa = ca[i].x * axis.x + ca[i].y * axis.y;
      const pb = cb[i].x * axis.x + cb[i].y * axis.y;
      if (pa < minA) minA = pa;
      if (pa > maxA) maxA = pa;
      if (pb < minB) minB = pb;
      if (pb > maxB) maxB = pb;
    }
    if (maxA < minB || maxB < minA) return false;
  }
  return true;
}

export function createBuildingIndex(buildings) {
  const grid = new Map();
  const keyOf = (gx, gy) => `${gx},${gy}`;

  for (const b of buildings) {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const p of b.polygon) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    const item = { ...b, minX, maxX, minY, maxY };
    const gx0 = Math.floor(minX / CELL_SIZE);
    const gx1 = Math.floor(maxX / CELL_SIZE);
    const gy0 = Math.floor(minY / CELL_SIZE);
    const gy1 = Math.floor(maxY / CELL_SIZE);
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gy = gy0; gy <= gy1; gy++) {
        const k = keyOf(gx, gy);
        let list = grid.get(k);
        if (!list) {
          list = [];
          grid.set(k, list);
        }
        list.push(item);
      }
    }
  }

  function queryBox(minX, maxX, minY, maxY) {
    const gx0 = Math.floor(minX / CELL_SIZE);
    const gx1 = Math.floor(maxX / CELL_SIZE);
    const gy0 = Math.floor(minY / CELL_SIZE);
    const gy1 = Math.floor(maxY / CELL_SIZE);
    const seen = new Set();
    const out = [];
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gy = gy0; gy <= gy1; gy++) {
        const list = grid.get(keyOf(gx, gy));
        if (!list) continue;
        for (const item of list) {
          if (seen.has(item)) continue;
          if (item.maxX < minX || item.minX > maxX || item.maxY < minY || item.minY > maxY) continue;
          seen.add(item);
          out.push(item);
        }
      }
    }
    return out;
  }

  function pointBlocked(x, y, radius = 0) {
    const candidates = queryBox(x - radius, x + radius, y - radius, y + radius);
    const rSq = radius * radius;
    for (const b of candidates) {
      if (pointInPolygon(x, y, b.polygon)) return true;
      if (radius > 0) {
        const poly = b.polygon;
        for (let i = 0; i < poly.length; i++) {
          const a = poly[i];
          const c = poly[(i + 1) % poly.length];
          if (distSqPointToSegment(x, y, a.x, a.y, c.x, c.y) < rSq) return true;
        }
      }
    }
    return false;
  }

  function obbBlocked(cx, cy, heading, halfLength, halfWidth) {
    const reach = Math.hypot(halfLength, halfWidth);
    const candidates = queryBox(cx - reach, cx + reach, cy - reach, cy + reach);
    for (const b of candidates) {
      if (obbIntersectsPolygon(cx, cy, heading, halfLength, halfWidth, b.polygon)) {
        return true;
      }
    }
    return false;
  }

  return { pointBlocked, obbBlocked, queryBox };
}

// GTA tarzı duvar kayması (wall-sliding) + alt adımlı (substep) güvenli hareket çözücü
export function resolveVehicleStep(curX, curY, curHeading, nextX, nextY, nextHeading, halfLength, halfWidth, isBlocked) {
  const dx = nextX - curX;
  const dy = nextY - curY;
  const dist = Math.hypot(dx, dy);
  const steps = Math.max(1, Math.min(4, Math.ceil(dist / 0.35)));
  let x = curX;
  let y = curY;
  let h = curHeading;
  let hit = false;

  const dh = (nextHeading - curHeading) / steps;
  const sx = dx / steps;
  const sy = dy / steps;

  for (let i = 0; i < steps; i++) {
    const tx = x + sx;
    const ty = y + sy;
    const th = h + dh;

    if (!isBlocked(tx, ty, th, halfLength, halfWidth)) {
      x = tx;
      y = ty;
      h = th;
      continue;
    }

    hit = true;
    // Duvara takılıp kilitlenmek yerine X veya Y ekseninde sürtünerek kaymayı dene
    const canSlideX = Math.abs(sx) > 1e-5 && !isBlocked(x + sx * 0.75, y, h, halfLength, halfWidth);
    const canSlideY = Math.abs(sy) > 1e-5 && !isBlocked(x, y + sy * 0.75, h, halfLength, halfWidth);
    if (canSlideX && (!canSlideY || Math.abs(sx) >= Math.abs(sy))) {
      x += sx * 0.75;
    } else if (canSlideY) {
      y += sy * 0.75;
    } else {
      // Hareket edemedik; en azından dönüş çakışmıyorsa küçük yön düzeltmesine izin ver
      if (Math.abs(dh) > 1e-5 && !isBlocked(x, y, h + dh * 0.5, halfLength, halfWidth)) {
        h += dh * 0.5;
      }
      break;
    }
  }

  return { x, y, heading: h, hit };
}
