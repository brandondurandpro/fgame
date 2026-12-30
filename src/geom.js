// Shared geometry: lofted hulls, walls with openings, pitched roofs, vehicles.
import * as THREE from 'three';

/**
 * Smooth hull lofted through superellipse cross-sections along +z.
 * station: [z, halfWidth, yBottom, yTop, exponentTop=2.4, exponentBottom=2.4]
 * UV: u runs nose→tail by z, v around the section (0 = right side, .25 = top, .75 = bottom).
 */
export function loft(stations, segs = 40, { capStart = true, capEnd = true, open = false } = {}) {
  const pos = [], uv = [], idx = [];
  const zMin = Math.min(...stations.map(s => s[0])), zMax = Math.max(...stations.map(s => s[0]));
  const N = open ? segs : segs;
  for (const [z, w, y0, y1, et = 2.4, eb = 2.4] of stations) {
    const cy = (y0 + y1) / 2, hy = (y1 - y0) / 2;
    for (let j = 0; j <= N; j++) {
      // open hulls (boats) only sweep the lower half, gunwale to gunwale
      const a = open ? Math.PI + j / N * Math.PI : j / N * Math.PI * 2;
      const c = Math.cos(a), s = Math.sin(a), e = s >= 0 ? et : eb;
      const x = w * Math.sign(c) * Math.pow(Math.abs(c), 2 / e);
      const y = open ? y1 + (y1 - y0) * Math.sign(s) * Math.pow(Math.abs(s), 2 / e) : cy + hy * Math.sign(s) * Math.pow(Math.abs(s), 2 / e);
      pos.push(x, y, z);
      uv.push((z - zMin) / (zMax - zMin), j / N);
    }
  }
  const R = N + 1;
  const up = stations[stations.length - 1][0] > stations[0][0];
  for (let i = 0; i < stations.length - 1; i++) for (let j = 0; j < N; j++) {
    const a = i * R + j, b = a + 1, c = a + R, d = c + 1;
    if (up) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d);
  }
  const cap = (i, flip) => {
    const st = stations[i], base = pos.length / 3;
    pos.push(0, open ? (st[2] + st[3]) / 2 : (st[2] + st[3]) / 2, st[0]); uv.push(i ? 1 : 0, 0.5);
    for (let j = 0; j <= N; j++) {
      const k = (i * R + j) * 3; pos.push(pos[k], pos[k + 1], pos[k + 2]); uv.push(uv[(i * R + j) * 2], uv[(i * R + j) * 2 + 1]);
    }
    for (let j = 0; j < N; j++) { if (flip) idx.push(base, base + 1 + j, base + 2 + j); else idx.push(base, base + 2 + j, base + 1 + j); }
  };
  if (capStart) cap(0, !up);
  if (capEnd) cap(stations.length - 1, up);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * Wall along local x, centred at (cx, y, cz), facing local +z after rotation ry.
 * openings: { x, w, y0, y1, type: 'window'|'door'|'hole', mat?, glass? }
 */
export function wall(b, mat, cx, cz, ry, len, h, openings = [], { y = 0, t = 0.22, frame = 'trim', collide = true } = {}) {
  b.push(cx, y, cz, ry);
  const seg = (x0, x1, y0, y1) => {
    if (x1 - x0 < 0.02 || y1 - y0 < 0.02) return;
    b.box(mat, x1 - x0, y1 - y0, t, (x0 + x1) / 2, (y0 + y1) / 2, 0);
    if (collide && y0 < 2) b.collide(x1 - x0, y1 - y0, t, (x0 + x1) / 2, (y0 + y1) / 2, 0);
  };
  // split into vertical strips at every opening edge, then fill around the openings in each strip
  const xs = [...new Set([-len / 2, len / 2, ...openings.flatMap(o => [o.x - o.w / 2, o.x + o.w / 2])])].sort((a, c) => a - c);
  for (let i = 0; i < xs.length - 1; i++) {
    const x0 = xs[i], x1 = xs[i + 1], mid = (x0 + x1) / 2;
    const here = openings.filter(o => mid > o.x - o.w / 2 && mid < o.x + o.w / 2).sort((a, c) => a.y0 - c.y0);
    let cur = 0;
    for (const o of here) { seg(x0, x1, cur, o.y0); cur = o.y1; }
    seg(x0, x1, cur, h);
  }
  for (const o of openings) {
    const hh = o.y1 - o.y0, cyo = (o.y0 + o.y1) / 2;
    const f = 0.09, z = t / 2 + 0.02;
    b.box(frame, o.w + f * 2, f, 0.08, o.x, o.y1 + f / 2, z);
    for (const s of [-1, 1]) b.box(frame, f, hh, 0.08, o.x + s * (o.w + f) / 2, cyo, z);
    if (o.type === 'window') {
      b.box(frame, o.w + f * 3, 0.07, 0.16, o.x, o.y0 - 0.035, z + 0.03);
      b.box(o.glass || 'glass', o.w, hh, 0.04, o.x, cyo, o.glass === 'glassClear' ? 0 : t / 2 - 0.07);
      const nv = Math.max(0, Math.round(o.w / 0.65) - 1);
      for (let k = 1; k <= nv; k++) b.box(frame, 0.035, hh, 0.05, o.x - o.w / 2 + o.w * k / (nv + 1), cyo, t / 2 - 0.03);
      b.box(frame, o.w, 0.05, 0.05, o.x, cyo, t / 2 - 0.03);
      if (collide) b.collide(o.w, hh, t, o.x, cyo, 0);
    } else if (o.type === 'door') {
      b.box(o.mat || 'door', o.w, hh, 0.07, o.x, cyo, t / 2 - 0.06);
      for (const py of [0.3, 0.72]) b.box(o.mat || 'door', o.w * 0.7, hh * 0.3, 0.03, o.x, o.y0 + hh * py, t / 2 - 0.012);
      b.box('metal', 0.05, 0.14, 0.08, o.x + o.w * 0.36, o.y0 + 1.0, t / 2);
      if (collide) b.collide(o.w, hh, t, o.x, cyo, 0);
    }
  }
  b.pop();
}

/** Gable roof with ridge along local x over a w×d box whose eaves are at yEave. */
export function gableRoof(b, roofMat, gableMat, w, d, yEave, rise, over = 0.45) {
  const ang = Math.atan2(rise, d / 2), half = d / 2 + over, len = half / Math.cos(ang);
  for (const s of [-1, 1]) {
    const cz = s * half / 2, cy = yEave + rise - Math.tan(ang) * half / 2 + 0.07;
    b.box(roofMat, w + over * 2, 0.12, len, 0, cy, cz, 0, s * ang);
    // fascia along the eave and barge boards up the rakes
    b.box('trim', w + over * 2, 0.18, 0.05, 0, yEave + rise - Math.tan(ang) * half, s * (half + 0.02));
    for (const sx of [-1, 1]) b.box('trim', 0.06, 0.17, len, sx * (w / 2 + over), cy - 0.04, cz, 0, s * ang);
  }
  b.box('trimDark', w + over * 2 + 0.05, 0.1, 0.22, 0, yEave + rise + 0.13, 0);
  const tri = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, rise)]);
  for (const s of [-1, 1]) {
    const g = new THREE.ExtrudeGeometry(tri, { depth: 0.2, bevelEnabled: false });
    g.translate(0, 0, -0.1); g.rotateY(Math.PI / 2);
    b.add(gableMat, g, s * (w / 2 - 0.0), yEave, 0);
  }
}

/** Parked car or pickup, 4.6 m long, facing local +z. */
export function car(b, x, z, ry, paint, y = 0, pickup = false) {
  b.push(x, y, z, ry);
  b.add(paint, loft(pickup
    ? [[-2.5, .8, .55, 1.0, 5, 4], [-2.42, .92, .46, 1.08, 6, 4], [-0.6, .93, .42, 1.08, 6, 4], [1.45, .93, .42, 1.13, 4, 4], [2.15, .9, .45, 1.02, 3.5, 3.5], [2.45, .74, .55, .86, 3, 3]]
    : [[-2.3, .68, .55, .9, 3, 3], [-2.12, .88, .4, 1.03, 4, 4], [-1.45, .93, .36, 1.07, 4, 5], [0.4, .93, .36, 1.02, 4, 5], [1.45, .91, .37, .94, 3.5, 4], [2.1, .84, .42, .8, 3, 3], [2.32, .6, .52, .68, 2.5, 2.5]], 28));
  b.add('glass', loft(pickup
    ? [[-0.6, .86, 1.0, 1.1, 4, 6], [-0.45, .82, 1.0, 1.8, 4, 6], [0.7, .82, 1.0, 1.8, 4, 6], [1.45, .86, 1.0, 1.14, 4, 6]]
    : [[-1.75, .8, .95, 1.07, 4, 6], [-1.0, .77, .95, 1.5, 3.5, 6], [-0.2, .77, .95, 1.6, 3.5, 6], [0.45, .77, .95, 1.53, 3.5, 6], [1.3, .82, .95, 1.03, 4, 6]], 28));
  const top = pickup ? 1.77 : 1.52, rz = pickup ? [-0.48, 0.66] : [-0.95, 0.38];
  b.add(paint, loft([[rz[0], .62, top, top + .06, 3, 3], [rz[0] + 0.25, .71, top, top + .11, 4, 3], [rz[1] - 0.2, .71, top, top + .11, 4, 3], [rz[1], .63, top, top + .05, 3, 3]], 20));
  for (const s of [-1, 1]) {
    b.beam(paint, [s * 0.8, 1.04, pickup ? 1.42 : 1.26], [s * 0.67, top + 0.06, rz[1]], 0.07);
    b.beam(paint, [s * 0.8, 1.05, pickup ? -0.58 : -1.65], [s * 0.67, top + 0.06, rz[0]], 0.09);
    b.box(paint, 0.04, top - 1.0, 0.09, s * 0.775, (top + 1.05) / 2, pickup ? 0.0 : -0.3);
  }
  const wz = pickup ? [-1.6, 1.55] : [-1.42, 1.45];
  for (const pz of wz) for (const s of [-1, 1]) {
    b.cyl('paintBlack', 0.43, 0.43, 0.04, s * 0.925, 0.4, pz, 24, 0, Math.PI / 2);
    b.add('rubber', new THREE.TorusGeometry(0.25, 0.11, 8, 18), s * 0.91, 0.36, pz, 0, Math.PI / 2);
    b.cyl('metal', 0.2, 0.2, 0.2, s * 0.91, 0.36, pz, 20, 0, Math.PI / 2);
    b.cyl('steelDark', 0.07, 0.07, 0.22, s * 0.92, 0.36, pz, 12, 0, Math.PI / 2);
  }
  for (const s of [-1, 1]) {
    b.box('lamp', 0.3, 0.1, 0.08, s * 0.52, 0.7, pickup ? 2.43 : 2.23);
    b.box('paintRed', 0.3, 0.13, 0.08, s * 0.6, 0.82, pickup ? -2.48 : -2.22);
    b.box(paint, 0.22, 0.13, 0.12, s * 1.0, 1.1, pickup ? 1.2 : 1.05);
  }
  b.box('trimDark', 0.8, 0.18, 0.08, 0, 0.6, pickup ? 2.44 : 2.3);
  b.collide(1.9, 1.5, pickup ? 4.9 : 4.6, 0, 0.75, 0);
  b.pop();
}
