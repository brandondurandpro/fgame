// Residential neighbourhood: lots facing their street, with porches, yards, utilities and a water tower.
import * as THREE from 'three';
import { GROUND, BEACH_WALK_Z, heightAt } from './layout.js';
import { Builder } from './builder.js';
import { wall, gableRoof, car } from './geom.js';
import { textTex, signMat } from './assets.js';
import { rng } from './util.js';

const SIDINGS = ['siding_white', 'siding_blue', 'siding_sage', 'siding_sand', 'siding_yellow', 'siding_slate', 'siding_white', 'brick'];
const G = GROUND;

/** A house centred on the origin, front facing +z. Returns nothing; call inside b.push(). */
export function house(b, r, o = {}) {
  const w = o.w ?? 9 + Math.floor(r() * 3) * 1.2, d = o.d ?? 8 + r() * 1.5, floors = o.floors ?? (r() < 0.55 ? 2 : 1);
  const mat = o.mat ?? SIDINGS[r() * SIDINGS.length | 0];
  const roof = o.roof ?? (r() < 0.3 ? 'shingleRed' : 'shingle');
  const fy = 0.55, fh = 2.85, H = floors * fh;
  const shutters = r() < 0.55 ? (r() < 0.5 ? 'trimDark' : 'paintGreen') : null;
  const doorMat = ['door', 'doorRed', 'paintGreen', 'trimDark'][r() * 4 | 0];
  const doorX = (r() < 0.5 ? -1 : 1) * w * 0.12;
  b.box('brick', w + 0.08, fy, d + 0.08, 0, fy / 2, 0);
  b.collide(w, fy, d, 0, fy / 2, 0);

  const win = (x, floor, ww = 1.15) => ({ x, w: ww, y0: floor * fh + 0.85, y1: floor * fh + 2.25, type: 'window', glass: r() < 0.6 ? 'glassLit' : 'glass' });
  const front = [], back = [], side = [];
  for (let f = 0; f < floors; f++) {
    for (const x of [-w * 0.33, w * 0.33, ...(f ? [0] : [])]) front.push(win(x, f, f ? 1.1 : 1.5));
    for (const x of [-w * 0.3, 0, w * 0.3]) back.push(win(x, f));
    for (const x of [-d * 0.24, d * 0.24]) side.push(win(x, f, 1.0));
  }
  front.push({ x: doorX, w: 1.05, y0: 0, y1: 2.25, type: 'door', mat: doorMat });
  const opts = { y: fy, t: 0.2 };
  wall(b, mat, 0, d / 2 - 0.1, 0, w, H, front, opts);
  wall(b, mat, 0, -d / 2 + 0.1, Math.PI, w, H, back, opts);
  wall(b, mat, w / 2 - 0.1, 0, Math.PI / 2, d - 0.4, H, side, opts);
  wall(b, mat, -w / 2 + 0.1, 0, -Math.PI / 2, d - 0.4, H, side, opts);
  b.box('paintBlack', w - 0.6, H - 0.1, d - 0.6, 0, fy + H / 2, 0);        // dark interior behind the glass
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('trim', 0.16, H, 0.16, sx * (w / 2), fy + H / 2, sz * (d / 2));
  b.box('trim', w + 0.12, 0.2, d + 0.12, 0, fy + H - 0.05, 0);
  if (shutters) for (const o2 of front) if (o2.type === 'window') for (const s of [-1, 1])
    b.box(shutters, 0.3, o2.y1 - o2.y0 + 0.1, 0.05, o2.x + s * (o2.w / 2 + 0.28), fy + (o2.y0 + o2.y1) / 2, d / 2 + 0.03);

  const rise = d / 2 * (0.5 + r() * 0.22);
  gableRoof(b, roof, mat, w, d, fy + H, rise, 0.45);
  for (const s of [-1, 1]) b.box('glass', 0.05, 0.55, 0.55, s * (w / 2 + 0.11), fy + H + rise * 0.3, 0);
  // chimney, vents, gutters and downpipes
  if (r() < 0.65) { const cx = (r() - 0.5) * w * 0.6; b.box('brick', 0.7, rise + 0.9, 0.7, cx, fy + H + (rise + 0.9) / 2, -d * 0.12); b.box('concrete', 0.85, 0.12, 0.85, cx, fy + H + rise + 0.96, -d * 0.12); }
  b.cyl('steelDark', 0.07, 0.07, 0.45, w * 0.3, fy + H + rise * 0.55, -d * 0.22, 8);
  for (const sx of [-1, 1]) b.cyl('trim', 0.045, 0.045, H + fy - 0.2, sx * (w / 2 + 0.09), (H + fy) / 2, d / 2 - 0.3, 8);

  // porch
  const pw = r() < 0.5 ? w : Math.max(3.4, w * 0.45), px = pw === w ? 0 : doorX, pd = 2.3;
  b.slab('deck', pw, 0.14, pd, px, fy, d / 2 + pd / 2);
  b.box('planks', pw, fy - 0.14, 0.1, px, (fy - 0.14) / 2, d / 2 + pd - 0.1);
  for (let i = 0; i < 2; i++) { b.slab('deck', 1.6, 0.14, 0.34, doorX, fy - 0.19 * (i + 1), d / 2 + pd + 0.17 + i * 0.32); }
  const posts = pw === w ? 4 : 2;
  for (let i = 0; i < posts; i++) {
    const x = px - pw / 2 + 0.12 + (pw - 0.24) * i / (posts - 1);
    b.solid('trim', 0.14, 2.45, 0.14, x, fy + 1.22, d / 2 + pd - 0.12);
  }
  b.box('trim', pw + 0.1, 0.18, 0.18, px, fy + 2.5, d / 2 + pd - 0.12);
  b.box(roof, pw + 0.4, 0.09, pd + 0.45, px, fy + 2.75, d / 2 + pd / 2 + 0.05, 0, 0.16);
  // railing
  for (let x = px - pw / 2 + 0.12; x <= px + pw / 2 - 0.1; x += 0.16) {
    if (Math.abs(x - doorX) < 0.9) continue;
    b.box('trim', 0.035, 0.85, 0.035, x, fy + 0.45, d / 2 + pd - 0.12);
  }
  for (const [x0, x1] of [[px - pw / 2, doorX - 0.9], [doorX + 0.9, px + pw / 2]]) if (x1 - x0 > 0.2) b.box('trim', x1 - x0, 0.07, 0.1, (x0 + x1) / 2, fy + 0.9, d / 2 + pd - 0.12);
  b.box('lamp', 0.12, 0.22, 0.1, doorX + 0.8, fy + 1.9, d / 2 + 0.06);
  return { w, d, doorX };
}

function lot(b, r, props, x, z, ry, index) {
  b.push(x, G, z, ry);
  const at = (name, lx, lz, lry = 0, y = 0) => { const p = b.toWorld(lx, y, lz); props.push({ name, x: p.x, y: p.y, z: p.z, ry: ry + lry }); };
  const h = house(b, r);
  const side = r() < 0.5 ? -1 : 1, dx = side * (h.w / 2 + 2.6);
  // driveway up to the sidewalk (the street is 13 m in front of the house centre)
  b.box('pavement', 3.2, 0.06, 13.3, dx, 0.035, 2.6);
  if (r() < 0.65) car(b, dx, 1.5 + r() * 3, r() < 0.5 ? 0 : Math.PI, ['paintWhite', 'paintBlue', 'paintRed', 'metal', 'paintBlack', 'paintGreen'][r() * 6 | 0], 0.06, r() < 0.35);
  else if (r() < 0.5) at('covered_car', dx, 3);
  b.box('pavement', 1.1, 0.05, 6.4, h.doorX, 0.03, h.d / 2 + 6);
  // mailbox at the kerb
  const mx = dx - side * 2.1;
  b.box('planks', 0.1, 1.05, 0.1, mx, 0.52, 9.2);
  b.cyl(r() < 0.5 ? 'paintBlack' : 'paintBlue', 0.14, 0.14, 0.45, mx, 1.15, 9.2, 12, Math.PI / 2);
  b.box('paintRed', 0.02, 0.2, 0.1, mx + 0.16, 1.28, 9.1);
  // back-yard fence, shed, equipment
  const fence = (x0, z0, x1, z1) => {
    const len = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(-(z1 - z0), x1 - x0);
    b.push((x0 + x1) / 2, 0, (z0 + z1) / 2, a);
    for (let p = -len / 2; p <= len / 2; p += 0.19) b.box('trim', 0.09, 0.95 + 0.05 * (Math.round(p * 5) % 2), 0.025, p, 0.5, 0);
    for (const y of [0.3, 0.75]) b.box('trim', len, 0.07, 0.04, 0, y, -0.03);
    b.collide(len, 1.05, 0.08, 0, 0.52, 0);
    b.pop();
  };
  if (r() < 0.7) { fence(-10, -13, 10, -13); fence(-10, -13, -10, -2); fence(10, -13, 10, -2); }
  if (r() < 0.45) {
    b.push(-side * 6, 0, -9.5);
    b.solid('planks', 2.6, 2.2, 2.0, 0, 1.1, 0);
    gableRoof(b, 'shingle', 'planks', 2.6, 2.0, 2.2, 0.6, 0.2);
    b.box('trimDark', 0.9, 1.8, 0.05, 0, 0.9, 1.02);
    b.pop();
  } else at('wooden_picnic_table', -side * 4, -8.5, r() * 3);
  b.box('metal', 0.85, 0.75, 0.7, -side * (h.w / 2 + 0.5), 0.45, -2); b.cyl('steelDark', 0.28, 0.28, 0.03, -side * (h.w / 2 + 0.5), 0.84, -2, 14);
  at('metal_trash_can', -side * (h.w / 2 + 0.7), 0.8, Math.PI / 2);
  if (r() < 0.3) { at('old_tyre', dx, -5.5); at('wooden_crate_01', dx + 0.5, -6, 0.4); }
  if (index % 4 === 1) at('propane_tank', side * 2, -h.d / 2 - 0.6);
  b.pop();
}

function powerLine(b, x0, x1, z) {
  let prev = null;
  for (let x = x0; x <= x1; x += 35) {
    b.cyl('planks', 0.14, 0.2, 10, x, G + 5, z, 10); b.collide(0.4, 3, 0.4, x, G + 1.5, z);
    b.box('planks', 0.12, 0.12, 2.2, x, G + 9.6, z);
    b.cyl('metal', 0.28, 0.28, 0.75, x + 0.32, G + 8.4, z, 12);
    if (prev !== null) for (const oz of [-0.95, 0, 0.95]) {
      let py = G + 9.75, px = prev;
      for (let i = 1; i <= 8; i++) {
        const t = i / 8, nx = prev + (x - prev) * t, ny = G + 9.75 - Math.sin(t * Math.PI) * 0.55;
        b.beam('paintBlack', [px, py, z + oz], [nx, ny, z + oz], 0.025);
        px = nx; py = ny;
      }
    }
    prev = x;
  }
}

function waterTower(scene, M, world, x, z) {
  const b = new Builder(M, world);
  b.push(x, G, z);
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3, c = Math.cos(a), s = Math.sin(a), n = Math.cos(a + Math.PI / 3), m = Math.sin(a + Math.PI / 3);
    b.beam('paintWhite', [c * 7, 0, s * 7], [c * 4.6, 30, s * 4.6], 0.5);
    b.collide(0.8, 4, 0.8, c * 7, 2, s * 7);
    for (const [y0, y1] of [[1, 10], [10, 19], [19, 28]]) {
      const r0 = 7 - 2.4 * y0 / 30, r1 = 7 - 2.4 * y1 / 30;
      b.beam('paintWhite', [c * r0, y0, s * r0], [n * r1, y1, m * r1], 0.1);
      b.beam('paintWhite', [n * r0, y0, m * r0], [c * r1, y1, s * r1], 0.1);
      b.beam('paintWhite', [c * r1, y1, s * r1], [n * r1, y1, m * r1], 0.16);
    }
  }
  b.cyl('paintWhite', 0.8, 0.8, 30, 0, 15, 0, 14);
  const tank = new THREE.SphereGeometry(7.5, 40, 24); tank.scale(1, 0.72, 1);
  b.add('paintWhite', tank, 0, 34, 0);
  b.cyl('paintWhite', 7.55, 7.55, 2.2, 0, 34, 0, 40);
  b.add('metal', new THREE.TorusGeometry(8.2, 0.07, 6, 48), 0, 33.2, 0, Math.PI / 2);
  b.add('metal', new THREE.TorusGeometry(8.2, 0.07, 6, 48), 0, 32.1, 0, Math.PI / 2);
  for (let i = 0; i < 28; i++) { const a = i / 28 * 6.283; b.cyl('metal', 0.04, 0.04, 1.1, Math.cos(a) * 8.2, 32.65, Math.sin(a) * 8.2, 5); }
  b.cyl('paintRed', 0.25, 0.25, 0.5, 0, 39.7, 0, 10);
  const label = signMat(textTex(['ELIZABETH CITY'], { w: 2048, h: 128, size: 110, bg: null, fg: '#17325f' }), { transparent: true, alphaTest: 0.3 });
  for (const off of [0, Math.PI]) b.add(label, new THREE.CylinderGeometry(7.6, 7.6, 1.6, 48, 1, true, -1.05 + off, 2.1), 0, 34, 0);
  b.pop();
  b.build(scene);
}

export function buildTown(scene, M, world, props, lamps) {
  const b = new Builder(M, world);
  const r = rng(123);
  let n = 0;
  // Two lots deep between each pair of streets, each facing its own street.
  const rows = [
    { z: -110, ry: Math.PI },  // south of Pine Street, facing north
    { z: -141, ry: 0 },        // north of Pine, facing south
    { z: -184, ry: Math.PI },  // south of Oak
    { z: -215.5, ry: 0 },      // north of Oak
  ];
  for (const row of rows) for (const x of [-23, 2, 27, 52, 77, 117, 142, 167, 192, 214]) {
    const rz = row.z + (row.z === -110 ? -2 : row.z === -141 ? 0 : 0);
    lot(b, r, props, x + (r() - 0.5), rz, row.ry, n++);
  }
  // Main-road frontage: gardens and a few street trees only, plus utilities.
  powerLine(b, -100, 320, -50);
  b.build(scene);

  // Chunk the lamps along streets.
  for (let x = -30; x <= 220; x += 36) for (const z of [-125, -200]) lamps.push({ x: x + 10, z: z + 4.6, ry: Math.PI });
  for (let x = -180; x <= 380; x += 40) lamps.push({ x, z: -34.6, ry: Math.PI });
  for (const [x, z] of [[-40, -70], [90, -160], [230, -100]]) props.push({ name: 'fire_hydrant', x: x + 1, y: G, z, ry: 0 });
  for (const [x, z] of [[-6, -118], [120, -193], [200, -46]]) props.push({ name: 'utility_box_01', x, y: G, z, ry: 0 });

  // Street name signs and stop signs at the junctions.
  const sb = new Builder(M, world);
  const names = { '-45': 'FIRST AVE', '95': 'SECOND AVE', '235': 'THIRD AVE' };
  for (const x of [-45, 95, 235]) for (const [z, street] of [[-40, 'COAST GUARD RD'], [-125, 'PINE ST'], [-200, 'OAK ST']]) {
    const px = x + 5.2, pz = z - 5.2;
    sb.cyl('metal', 0.04, 0.04, 2.9, px, G + 1.45, pz, 8);
    for (const [txt, ry, y] of [[street, 0, 3.0], [names[x], Math.PI / 2, 2.75]]) {
      const s = signMat(textTex([txt], { w: 512, h: 96, size: 60, bg: '#1c6b3c' }));
      sb.plane(s, 1.2, 0.23, px, G + y, pz + 0.011, ry);
      sb.plane(s, 1.2, 0.23, px, G + y, pz - 0.011, ry + Math.PI);
    }
    if (z !== -40) continue;
    sb.cyl('metal', 0.04, 0.04, 2.4, x - 4.6, G + 1.2, -46, 8);
    sb.add('paintRed', new THREE.CylinderGeometry(0.42, 0.42, 0.03, 8).rotateY(Math.PI / 8).rotateX(Math.PI / 2), x - 4.6, G + 2.6, -46);
    sb.plane(signMat(textTex(['STOP'], { w: 256, h: 128, size: 100, bg: '#a4251c', border: false })), 0.6, 0.3, x - 4.6, G + 2.6, -46.02, Math.PI);
  }
  sb.build(scene);
  waterTower(scene, M, world, 300, -150);

  // Ocean beach: lifeguard stands, warning signs and sand fences.
  const bb = new Builder(M, world);
  for (const z of BEACH_WALK_Z) {
    let x = 430; while (heightAt(x, z + 9) > 0.75 || (heightAt(x, z + 9) > 0.6 && x < 470)) x++;
    x = Math.min(x, 468) - 4;
    const y = heightAt(x, z + 9);
    bb.push(x, y, z + 9, Math.PI / 2);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) bb.beam('planks', [sx * 1.2, -0.3, sz * 1.2], [sx * 0.8, 2.2, sz * 0.8], 0.14);
    bb.collide(2.2, 2.2, 2.2, 0, 1.1, 0);
    bb.box('deck', 2.1, 0.12, 2.1, 0, 2.25, 0);
    wall(bb, 'siding_white', 0, -0.9, Math.PI, 1.9, 1.7, [], { y: 2.3, t: 0.08, collide: false });
    for (const s of [-1, 1]) wall(bb, 'siding_white', s * 0.9, -0.1, s * Math.PI / 2, 1.6, 1.2, [], { y: 2.3, t: 0.08, collide: false });
    bb.box('paintRed', 2.5, 0.1, 2.4, 0, 4.15, -0.1, 0, 0.12);
    bb.cyl('metal', 0.03, 0.03, 2, 0.9, 5, -0.9, 6); bb.box('paintRed', 0.7, 0.45, 0.02, 1.27, 5.7, -0.9);
    for (let i = 0; i < 8; i++) bb.box('planks', 0.8, 0.06, 0.18, 0, 0.1 + i * 0.28, 2.9 - i * 0.24);
    bb.pop();
    props.push({ name: 'lifebuoy', x: x + 1.15, y: y + 3.0, z: z + 9, ry: Math.PI / 2 });
  }
  const fr = rng(8);
  for (let z = -330; z < 180; z += 0.45) {
    if (BEACH_WALK_Z.some(w => Math.abs(z - w) < 12) || Math.floor((z + 1000) / 26) % 3 !== 0) continue;
    const x = 446 + Math.sin(z * 0.11) * 1.5 + (z % 26) * 0.12, y = heightAt(x, z);
    if (y < 0.6) continue;
    bb.box('planks', 0.025, 0.85 + fr() * 0.2, 0.06, x, y + 0.4, z, 0, (fr() - 0.5) * 0.12, (fr() - 0.5) * 0.16);
  }
  bb.build(scene);
}
