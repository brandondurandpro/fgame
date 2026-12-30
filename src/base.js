import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
// US Coast Guard air station: hangars, tower, training pool, headquarters, gate and fence.
import * as THREE from 'three';
import { GROUND, BASE, HANGARS, TOWER, POOL_HALL, POOL, HQ, HELIPAD } from './layout.js';
import { Builder } from './builder.js';
import { wall, gableRoof, car } from './geom.js';
import { textTex, signMat, canvasTex } from './assets.js';
import { rng } from './util.js';

const G = GROUND;

function archRoof(w, d, h, rise, n = 26) {
  // closed thin shell following a segmental arch across the width
  const s = new THREE.Shape();
  const y = x => h + rise * (1 - Math.pow(2 * x / w, 2));
  s.moveTo(-w / 2 - 0.6, y(-w / 2) - 0.1);
  for (let i = 0; i <= n; i++) { const x = -w / 2 + w * i / n; s.lineTo(x, y(x) + 0.22); }
  s.lineTo(w / 2 + 0.6, y(w / 2) - 0.1);
  for (let i = n; i >= 0; i--) { const x = -w / 2 + w * i / n; s.lineTo(x, y(x)); }
  const g = new THREE.ExtrudeGeometry(s, { depth: d + 1.2, bevelEnabled: false });
  g.translate(0, 0, -(d + 1.2) / 2);
  return g;
}
function gableInfill(w, h, rise, n = 26) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, h);
  for (let i = 0; i <= n; i++) { const x = -w / 2 + w * i / n; s.lineTo(x, h + rise * (1 - Math.pow(2 * x / w, 2))); }
  s.lineTo(w / 2, h);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.25, bevelEnabled: false });
  g.translate(0, 0, -0.125);
  return g;
}

function hangar(scene, M, world, H, index, props) {
  const b = new Builder(M, world);
  const { w, d, h } = H, rise = 4.2;
  b.push(H.x, G, H.z);
  b.slab('hangarFloor', w, 0.2, d, 0, 0.08, 0);
  // floor markings
  for (const s of [-1, 1]) {
    b.box('markYellow', 0.15, 0.01, d - 8, s * 11, 0.09, 1);
    b.box('markRed', 0.15, 0.01, d - 4, s * (w / 2 - 3.2), 0.09, 0);
  }
  b.box('markYellow', 22, 0.01, 0.15, 0, 0.09, -d / 2 + 5);
  b.box('markYellow', 0.2, 0.01, d - 2, 0, 0.092, 1);
  const windows = n => Array.from({ length: n }, (_, i) => ({ x: -d / 2 + (i + 0.5) * d / n, w: 3.4, y0: 8.2, y1: 10.2, type: 'window', glass: 'glassClear' }));
  wall(b, 'corrugated', -w / 2, 0, -Math.PI / 2, d, h, windows(5), { t: 0.3, frame: 'trimDark' });
  wall(b, 'corrugated', w / 2, 0, Math.PI / 2, d, h, windows(5), { t: 0.3, frame: 'trimDark' });
  wall(b, 'corrugated', 0, -d / 2, Math.PI, w, h, [
    { x: -w / 2 + 4, w: 1.2, y0: 0, y1: 2.3, type: 'door' }, { x: w / 2 - 4, w: 1.2, y0: 0, y1: 2.3, type: 'door' },
    ...[-15, -5, 5, 15].map(x => ({ x, w: 4, y0: 7.5, y1: 9.8, type: 'window', glass: 'glassClear' }))], { t: 0.3, frame: 'trimDark' });
  // concrete plinth
  b.box('concrete', 0.4, 0.9, d, -w / 2 - 0.05, 0.45, 0); b.box('concrete', 0.4, 0.9, d, w / 2 + 0.05, 0.45, 0);
  b.add('corrugatedRoof', archRoof(w, d, h, rise));
  b.add('corrugated', gableInfill(w, h, rise), 0, 0, -d / 2);
  b.add('corrugated', gableInfill(w, h, rise), 0, 0, d / 2);
  // steel frames
  for (let z = -d / 2 + 0.6; z <= d / 2; z += (d - 1.2) / 6) {
    for (const s of [-1, 1]) b.box('steelDark', 0.35, h, 0.35, s * (w / 2 - 0.4), h / 2, z);
    b.box('steelDark', w - 0.8, 0.22, 0.22, 0, h - 0.6, z);
    let px = -w / 2 + 0.4, py = h - 0.1;
    for (let i = 1; i <= 16; i++) {
      const x = -w / 2 + 0.4 + (w - 0.8) * i / 16, y = h - 0.1 + rise * (1 - Math.pow(2 * x / w, 2)) * 0.97;
      b.beam('steelDark', [px, py, z], [x, y, z], 0.18);
      b.beam('steelDark', [x, h - 0.6, z], [x, y, z], 0.09);
      b.beam('steelDark', [px, h - 0.6, z], [x, y, z], 0.07);
      px = x; py = y;
    }
  }
  // door header, pilasters and signage
  b.box('corrugated', w, 1.6, 0.5, 0, h - 0.4, d / 2);
  for (const s of [-1, 1]) { b.solid('concrete', 1.2, h, 1.0, s * (w / 2 - 0.3), h / 2, d / 2); }
  b.box('steelDark', w + 8, 0.25, 0.7, 0, h - 1.3, d / 2 + 0.55);
  b.plane(signMat(textTex([`U.S. COAST GUARD   ${H.name}`], { w: 2048, h: 160, size: 110 })), 26, 2.0, 0, h + 1.1, d / 2 + 0.32);
  // high-bay luminaires
  for (let x = -18; x <= 18; x += 12) for (let z = -14; z <= 14; z += 9.4) {
    b.cyl('steelDark', 0.03, 0.03, 1.4, x, h - 0.2, z, 6);
    b.cyl('steelDark', 0.18, 0.42, 0.35, x, h - 1.0, z, 14);
    b.cyl('lamp', 0.36, 0.36, 0.05, x, h - 1.2, z, 14);
  }
  // workshop along the back wall
  const r = rng(40 + index);
  for (const x of [-19, -8, 8, 19]) {
    b.solid('steelDark', 3.2, 0.08, 0.9, x, 0.95, -d / 2 + 1.1);
    for (const sx of [-1.5, 1.5]) for (const sz of [-0.38, 0.38]) b.box('steelDark', 0.07, 0.9, 0.07, x + sx, 0.5, -d / 2 + 1.1 + sz);
    b.box('paintRed', 1.1, 0.55, 0.5, x - 0.7, 1.27, -d / 2 + 0.95);
    for (let i = 0; i < 4; i++) b.box('metal', 0.9, 0.015, 0.02, x - 0.7, 1.08 + i * 0.13, -d / 2 + 1.21);
    b.box('planks', 1.6, 1.3, 0.06, x + 0.6, 2.2, -d / 2 + 0.2);
    for (let i = 0; i < 9; i++) b.box('steelDark', 0.06, 0.2 + r() * 0.4, 0.04, x + 0.0 + i * 0.15, 2.2 + r() * 0.3, -d / 2 + 0.25);
  }
  const put = (name, x, z, ry = 0, y = 0.08) => props.push({ name, x: H.x + x, y: G + y, z: H.z + z, ry, s: name === 'steel_frame_shelves_01' ? 0.1 : 1 });
  const L = -w / 2 + 1.4, R = w / 2 - 1.4;
  for (let i = 0; i < 6; i++) { put('steel_frame_shelves_01', L, -16 + i * 1.25, Math.PI / 2); put('worn_metal_rack', R, -16 + i * 1.05, -Math.PI / 2); }
  for (let i = 0; i < 7; i++) put(i % 3 ? 'Barrel_01' : 'Barrel_02', L + (i % 2) * 0.7, -4 + i * 0.6, r() * 6);
  put('tool_cart', -13, -13, 0.3); put('tool_cart', 13, 4, -1.2); put('metal_tool_chest', -17, -d / 2 + 2.2, 0);
  put('portable_generator', 17, 8, 2); put('old_military_compressor', R - 0.5, 2, -1.6); put('hand_truck', -20, 6, 1);
  put('korean_fire_extinguisher_01', L - 0.6, 10, 0); put('korean_fire_extinguisher_01', R + 0.6, 10, 0); put('korean_fire_extinguisher_01', -w / 2 + 6, -d / 2 + 0.6, 0);
  for (let i = 0; i < 6; i++) put('wooden_crate_01', R - 0.4 - (i % 2) * 0.9, 9 + i * 0.5, r() * 0.4, 0.08 + (i % 3 === 0 ? 0.42 : 0));
  for (let i = 0; i < 4; i++) put('metal_jerrycan', L + 0.2 + i * 0.4, 12, 1.57);
  put('medical_box', -w / 2 + 5.8, -d / 2 + 0.25, 0, 1.6);
  put('old_tyre', 20, -12, 0); put('old_tyre', 20, -12, 0.5, 0.25);
  // maintenance stand
  b.push(-17, 0, 2);
  for (let i = 0; i < 7; i++) b.box('paintYellow', 1.1, 0.06, 0.28, 0, 0.3 + i * 0.3, 1.6 - i * 0.27);
  b.solid('paintYellow', 1.2, 0.1, 1.4, 0, 2.2, -0.7);
  for (const sx of [-0.55, 0.55]) {
    for (const pz of [-1.3, -0.1]) { b.cyl('paintYellow', 0.035, 0.035, 2.2, sx, 1.1, pz, 8); b.cyl('paintYellow', 0.025, 0.025, 1.0, sx, 2.7, pz, 8); b.cyl('rubber', 0.1, 0.1, 0.07, sx, 0.1, pz, 12, 0, Math.PI / 2); }
    b.beam('paintYellow', [sx, 3.2, -1.3], [sx, 3.2, -0.1], 0.05);
    b.beam('paintYellow', [sx, 1.3, 1.6], [sx, 3.2, -0.1], 0.05);
  }
  b.pop();
  b.pop();
  b.build(scene);

  // sliding doors: two leaves per side that stack outward
  const doors = [];
  const leafW = (w - 2) / 4, dh = h - 1.3;
  for (let i = 0; i < 4; i++) {
    const lb = new Builder(M, world);
    lb.box('corrugated', leafW, dh, 0.16, 0, dh / 2, 0);
    for (let y = 0.2; y < dh; y += dh / 4 - 0.07) lb.box('steelDark', leafW, 0.16, 0.2, 0, y, 0);
    for (const s of [-1, 1]) lb.box('steelDark', 0.14, dh, 0.2, s * (leafW / 2 - 0.07), dh / 2, 0);
    for (let k = -1; k <= 1; k++) lb.box('glass', leafW / 4, 1.0, 0.2, k * leafW / 3.4, 3.4, 0);
    const mesh = lb.build(scene);
    const left = i < 2, inner = i === 1 || i === 2;
    const closedX = H.x - (w - 2) / 2 + leafW * (i + 0.5);
    const openX = H.x + (left ? -1 : 1) * (w / 2 + leafW * 0.45) + (inner ? (left ? 0.4 : -0.4) : 0);
    const z = H.z + H.d / 2 + (inner ? 0.75 : 0.45);
    mesh.position.set(openX, G + 0.05, z);
    const collider = world.addBox(openX, z, leafW / 2, 0.15, 0, G, G + dh);
    doors.push({ mesh, closedX, openX, collider });
  }
  let open = true, t = 1;
  world.interactables.push({
    x: H.x + w / 2 - 2, z: H.z + d / 2 + 2, r: 5, y: G,
    label: () => open ? `Close ${H.name} doors` : `Open ${H.name} doors`, action: () => { open = !open; },
  });
  world.updaters.push(dt => {
    const target = open ? 1 : 0;
    if (t === target) return;
    t = open ? Math.min(1, t + dt / 6) : Math.max(0, t - dt / 6);
    for (const o of doors) {
      o.mesh.position.x = o.closedX + (o.openX - o.closedX) * t;
      o.mesh.updateMatrixWorld(true);
      o.mesh.children.forEach(c => c.updateMatrix());
      o.collider.on = false;
      o.collider = world.addBox(o.mesh.position.x, o.mesh.position.z, leafW / 2, 0.15, 0, G, G + dh);
    }
  });
}

function tower(scene, M, world) {
  const b = new Builder(M, world);
  b.push(TOWER.x, G, TOWER.z);
  b.solid('concrete', 6.4, 17, 6.4, 0, 8.5, 0);
  for (let y = 3; y < 16; y += 3.4) for (const s of [-1, 1]) { b.box('glass', 0.9, 1.3, 0.08, s * 1.5, y, 3.22); b.box('trimDark', 1.0, 0.08, 0.14, s * 1.5, y - 0.69, 3.24); }
  wall(b, 'brick', 0, 3.6, 0, 6.4, 3.2, [{ x: 0, w: 1.6, y0: 0, y1: 2.4, type: 'door' }], { t: 0.2 });
  b.box('trimDark', 7, 0.2, 1.4, 0, 3.3, 3.9);
  b.cyl('concrete', 5.2, 4.0, 1.0, 0, 17.4, 0, 8);
  b.cyl('trim', 5.5, 5.5, 0.25, 0, 18.0, 0, 8);
  b.cyl('glass', 5.0, 4.2, 2.8, 0, 19.55, 0, 8);
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4 + Math.PI / 8;
    b.beam('trim', [Math.sin(a - Math.PI / 8) * 4.22, 18.15, Math.cos(a - Math.PI / 8) * 4.22], [Math.sin(a - Math.PI / 8) * 5.03, 20.95, Math.cos(a - Math.PI / 8) * 5.03], 0.16);
  }
  b.cyl('trim', 5.6, 5.3, 0.45, 0, 21.15, 0, 8);
  b.cyl('corrugatedRoof', 1.2, 4.6, 0.9, 0, 21.8, 0, 8);
  for (let i = 0; i < 20; i++) {
    const a = i / 20 * Math.PI * 2;
    b.cyl('metal', 0.03, 0.03, 1.0, Math.sin(a) * 5.45, 18.6, Math.cos(a) * 5.45, 6);
  }
  b.add('metal', new THREE.TorusGeometry(5.45, 0.035, 6, 48), 0, 19.1, 0, Math.PI / 2);
  b.cyl('metal', 0.08, 0.08, 5, 1.2, 24.4, 0, 8); b.cyl('metal', 0.04, 0.04, 3, -1.6, 23.4, 0.8, 6);
  b.cyl('paintRed', 0.18, 0.18, 0.35, 1.2, 27.0, 0, 10);
  b.add('paintWhite', new THREE.SphereGeometry(0.9, 18, 12), -1.0, 23.0, -1.6);
  b.pop();
  b.build(scene);
}

function poolHall(scene, M, world, props) {
  const b = new Builder(M, world);
  const { x: cx, z: cz, w, d, h } = POOL_HALL;
  const deckY = G + 0.25;
  // tiled deck around the basin
  const deck = (x0, x1, z0, z1) => b.slab('tileDeck', x1 - x0, 0.45, z1 - z0, (x0 + x1) / 2, deckY, (z0 + z1) / 2);
  deck(cx - w / 2, POOL.x0, cz - d / 2, cz + d / 2);
  deck(POOL.x1, cx + w / 2, cz - d / 2, cz + d / 2);
  deck(POOL.x0, POOL.x1, cz - d / 2, POOL.z0);
  deck(POOL.x0, POOL.x1, POOL.z1, cz + d / 2);
  // basin
  const pw = POOL.x1 - POOL.x0, pd = POOL.z1 - POOL.z0, px = (POOL.x0 + POOL.x1) / 2, pz = (POOL.z0 + POOL.z1) / 2, depth = deckY - 0.1 - POOL.floor;
  b.box('poolTile', pw, 0.2, pd, px, POOL.floor - 0.1, pz);
  b.floor(pw, pd, px, POOL.floor, pz);
  for (const [sx, sz, ww, dd] of [[POOL.x0 - 0.15, pz, 0.3, pd + 0.6], [POOL.x1 + 0.15, pz, 0.3, pd + 0.6], [px, POOL.z0 - 0.15, pw, 0.3], [px, POOL.z1 + 0.15, pw, 0.3]]) {
    b.solid('poolTile', ww, depth, dd, sx, POOL.floor + depth / 2, sz);
    b.box('paintBlue', ww + 0.02, 0.18, dd + 0.02, sx, deckY - 0.45, sz);
    b.box('trim', ww + 0.2, 0.1, dd + 0.2, sx + (sz === pz ? Math.sign(sx - px) * 0.05 : 0), deckY - 0.03, sz + (sz === pz ? 0 : Math.sign(sz - pz) * 0.05));
  }
  // lane lines and ropes
  for (let i = 0; i < 6; i++) {
    const x = POOL.x0 + (i + 0.5) * pw / 6;
    b.box('paintBlack', 0.25, 0.01, pd - 4, x, POOL.floor + 0.01, pz);
    for (const e of [-1, 1]) b.box('paintBlack', 1.0, 0.01, 0.25, x, POOL.floor + 0.01, pz + e * (pd / 2 - 2));
    b.box('paintBlue', 0.6, 0.35, 0.5, x, deckY + 0.18, POOL.z0 - 0.6);
    b.box('paintWhite', 0.65, 0.06, 0.55, x, deckY + 0.39, POOL.z0 - 0.6);
    b.plane(signMat(textTex([String(i + 1)], { w: 128, h: 128, size: 90, border: false }), {}), 0.3, 0.3, x, deckY + 0.18, POOL.z0 - 0.34);
    if (i > 0) for (let z = POOL.z0 + 0.3; z < POOL.z1; z += 0.42) {
      const near = z - POOL.z0 < 5 || POOL.z1 - z < 5;
      b.cyl(near ? 'paintRed' : 'paintWhite', 0.07, 0.07, 0.3, POOL.x0 + i * pw / 6, POOL.level, z, 8, Math.PI / 2);
    }
  }
  // ladders
  for (const [lx, lz, s] of [[POOL.x0, POOL.z0 + 4, 1], [POOL.x0, POOL.z1 - 4, 1], [POOL.x1, POOL.z1 - 4, -1]]) {
    for (const dz of [-0.3, 0.3]) {
      b.cyl('metal', 0.035, 0.035, 2.4, lx + s * 0.12, deckY - 0.6, lz + dz, 8);
      b.add('metal', new THREE.TorusGeometry(0.3, 0.035, 8, 16, Math.PI), lx - s * 0.18, deckY + 0.6, lz + dz);
      b.cyl('metal', 0.035, 0.035, 0.6, lx - s * 0.48, deckY + 0.3, lz + dz, 8);
    }
    for (let i = 0; i < 5; i++) b.box('metal', 0.1, 0.05, 0.6, lx + s * 0.12, POOL.level - 1.3 + i * 0.3, lz);
  }
  // rescue training platform with hoist
  b.push(POOL.x1 + 2.6, deckY, POOL.z0 + 8);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.solid('steelDark', 0.14, 4, 0.14, sx, 2, sz);
  b.box('steelDark', 2.3, 0.12, 2.3, 0, 4, 0);
  for (let i = 0; i < 13; i++) b.box('metal', 0.7, 0.04, 0.05, 0, 0.3 * (i + 1), 1.15);
  for (const sx of [-0.38, 0.38]) b.box('metal', 0.05, 4.2, 0.05, sx, 2.1, 1.15);
  b.beam('paintYellow', [-0.8, 5.4, 0], [-3.6, 5.6, 0], 0.18); b.box('paintYellow', 0.2, 1.5, 0.2, -0.8, 4.75, 0);
  b.cyl('steelDark', 0.015, 0.015, 3.2, -3.5, 4.0, 0, 6);
  b.add('paintOrange', new THREE.TorusGeometry(0.45, 0.07, 8, 20), -3.5, 2.4, 0, Math.PI / 2);
  b.pop();
  // bleachers
  for (let i = 0; i < 4; i++) b.solid('metal', 0.8, 0.08, 24, cx - w / 2 + 1.2 + (3 - i) * 0.75, deckY + 0.45 + (3 - i) * 0.4, cz);
  for (let z = -12; z <= 12; z += 4) for (let i = 0; i < 4; i++) b.box('steelDark', 0.08, 0.45 + (3 - i) * 0.4, 0.08, cx - w / 2 + 1.2 + (3 - i) * 0.75, deckY + (0.45 + (3 - i) * 0.4) / 2, cz + z);
  // shell
  const win = (len, n, y0, y1) => Array.from({ length: n }, (_, i) => ({ x: -len / 2 + (i + 0.5) * len / n, w: 2.6, y0, y1, type: 'window', glass: 'glassClear' }));
  b.push(cx, G, cz);
  wall(b, 'brick', -w / 2, 0, -Math.PI / 2, d, h, win(d, 8, 3.2, 7.2), { t: 0.4 });
  wall(b, 'brick', w / 2, 0, Math.PI / 2, d, h, [...win(d, 8, 3.2, 7.2).filter((_, i) => i !== 4), { x: -d / 2 + 4.5 * d / 8, w: 2.4, y0: 0, y1: 2.7, type: 'hole' }], { t: 0.4 });
  wall(b, 'brick', 0, d / 2, 0, w, h, [{ x: -8, w: 3, y0: 0, y1: 2.8, type: 'hole' }, { x: 2, w: 2.6, y0: 3.2, y1: 6.5, type: 'window', glass: 'glassClear' }, { x: 10, w: 2.6, y0: 3.2, y1: 6.5, type: 'window', glass: 'glassClear' }], { t: 0.4 });
  wall(b, 'brick', 0, -d / 2, Math.PI, w, h, win(w, 4, 3.2, 7.2), { t: 0.4 });
  // roof with skylight strips
  for (const [x0, x1] of [[-w / 2 - 0.4, -7], [-4.5, 4.5], [7, w / 2 + 0.4]]) b.box('corrugatedRoof', x1 - x0, 0.25, d + 0.8, (x0 + x1) / 2, h + 0.3, 0);
  for (const s of [-1, 1]) b.box('glassClear', 2.5, 0.05, d, s * 5.75, h + 0.3, 0);
  for (let z = -d / 2 + 4; z < d / 2; z += 6) {
    b.box('steelDark', w, 0.18, 0.18, 0, h - 0.05, z); b.box('steelDark', w, 0.12, 0.12, 0, h - 0.95, z);
    for (let i = 0; i < 16; i++) b.beam('steelDark', [-w / 2 + i * w / 16, h - (i % 2 ? 0.05 : 0.95), z], [-w / 2 + (i + 1) * w / 16, h - (i % 2 ? 0.95 : 0.05), z], 0.07);
    for (const x of [-10, 0, 10]) b.box('lamp', 1.6, 0.06, 0.4, x, h - 1.05, z);
  }
  b.box('trim', w + 1.2, 0.5, 0.15, 0, h + 0.3, d / 2 + 0.45);
  b.plane(signMat(textTex(['AVIATION SURVIVAL TRAINING CENTER'], { w: 2048, h: 160, size: 100 })), 18, 1.4, 2, 7.6, d / 2 + 0.23);
  b.plane(signMat(textTex(['SO OTHERS MAY LIVE'], { w: 1024, h: 160, size: 80, bg: '#8c1c13' })), 9, 1.4, -w / 2 + 0.22, 6, 8, Math.PI / 2);
  b.plane(signMat(textTex(['POOL DEPTH 2.7 m  •  NO RUNNING'], { w: 1024, h: 160, size: 60, bg: '#e8e8e2', fg: '#8c1c13' })), 4, 0.65, 8, 2.2, -d / 2 + 0.23);
  b.pop();
  b.build(scene);
  for (let i = 0; i < 4; i++) {
    props.push({ name: 'lifebuoy', x: cx + w / 2 - 0.33, y: deckY + 1.6, z: cz - 18 + i * 11, ry: -Math.PI / 2 });
    props.push({ name: 'life_jacket', x: cx - 9 + i * 0.9, y: deckY, z: cz + d / 2 - 2, ry: 0.2 * i });
    props.push({ name: 'plastic_crate_01', x: cx + 10 + i * 0.8, y: deckY, z: cz - d / 2 + 1.5, ry: 0 });
  }

  // water
  const nor = canvasTex(256, 256, (g, W) => {
    const img = g.createImageData(W, W);
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
      const a = x / W * 6.283, c = y / W * 6.283;
      const gx = Math.cos(3 * a + 2 * c) * 0.5 + Math.cos(7 * a - 3 * c) * 0.3, gy = Math.cos(2 * c - 4 * a) * 0.5 + Math.sin(5 * c + 6 * a) * 0.3;
      const i = (y * W + x) * 4; img.data.set([128 + gx * 38, 128 + gy * 38, 245, 255], i);
    }
    g.putImageData(img, 0, 0);
  }, { srgb: false });
  nor.repeat.set(4, 8);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(pw, pd).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x2aa3b8, transparent: true, opacity: 0.55, roughness: 0.04, metalness: 0.2, normalMap: nor, depthWrite: false }));
  water.position.set(px, POOL.level, pz); water.renderOrder = 2;
  scene.add(water);
  world.updaters.push((dt, t) => nor.offset.set(t * 0.02, t * 0.035));
}

function flag(scene, world, M, x, z) {
  const b = new Builder(M, world);
  b.cyl('metal', 0.07, 0.12, 14, x, G + 7, z, 12);
  b.add('paintYellow', new THREE.SphereGeometry(0.16, 12, 8), x, G + 14.1, z);
  b.collide(0.25, 3, 0.25, x, G + 1.5, z);
  b.build(scene);
  const tex = canvasTex(570, 300, (g, W, H) => {
    for (let i = 0; i < 13; i++) { g.fillStyle = i % 2 ? '#e9e9e4' : '#a51c30'; g.fillRect(0, i * H / 13, W, H / 13 + 1); }
    g.fillStyle = '#1f2a5c'; g.fillRect(0, 0, W * 0.4, H * 7 / 13);
    g.fillStyle = '#fff';
    for (let r = 0; r < 9; r++) for (let c = r % 2; c < 11; c += 2) { g.beginPath(); g.arc(W * 0.4 * (c + 0.5) / 11, H * 7 / 13 * (r + 0.5) / 9, 3.4, 0, 7); g.fill(); }
  }, { repeat: false });
  const geo = new THREE.PlaneGeometry(3.6, 1.9, 24, 8).translate(1.8, 0, 0);
  const base = geo.attributes.position.array.slice();
  const cloth = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.8 }));
  cloth.position.set(x + 0.08, G + 12.9, z); cloth.rotation.y = 0.85; cloth.castShadow = true;
  scene.add(cloth);
  world.updaters.push((dt, t, wind) => {
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const fx = base[i * 3], k = fx / 3.6;
      p.setZ(i, Math.sin(fx * 3.1 - t * (3 + wind * 5)) * 0.2 * k);
      p.setY(i, base[i * 3 + 1] - k * k * Math.max(0, 0.9 - wind) * 1.1);
    }
    p.needsUpdate = true; geo.computeVertexNormals();
  });
}

function headquarters(scene, M, world) {
  const b = new Builder(M, world);
  const { x, z, w, d } = HQ;
  const row = (len, n, y0, y1, glass) => Array.from({ length: n }, (_, i) => ({ x: -len / 2 + (i + 0.5) * len / n, w: 1.7, y0, y1, type: 'window', glass }));
  b.push(x, G, z);
  const front = [...row(w, 9, 0.9, 2.6, 'glassLit').filter((_, i) => i !== 4), { x: 0, w: 2.6, y0: 0, y1: 2.7, type: 'door', mat: 'glass' }, ...row(w, 9, 4.4, 6.1, 'glassLit')];
  wall(b, 'brick', 0, d / 2, 0, w, 7.2, front, { t: 0.35 });
  wall(b, 'brick', 0, -d / 2, Math.PI, w, 7.2, [...row(w, 9, 0.9, 2.6), ...row(w, 9, 4.4, 6.1)], { t: 0.35 });
  for (const s of [-1, 1]) wall(b, 'brick', s * w / 2, 0, s * Math.PI / 2, d, 7.2, [...row(d, 4, 0.9, 2.6), ...row(d, 4, 4.4, 6.1)], { t: 0.35 });
  b.box('concrete', w + 0.5, 0.3, d + 0.5, 0, 3.55, 0);
  b.box('asphalt', w, 0.2, d, 0, 7.15, 0);
  for (const s of [-1, 1]) { b.box('trim', w + 0.7, 0.55, 0.35, 0, 7.45, s * d / 2); b.box('trim', 0.35, 0.55, d + 0.7, s * w / 2, 7.45, 0); }
  b.box('concrete', 7, 0.3, 3.2, 0, 3.2, d / 2 + 1.6);
  for (const s of [-1, 1]) b.solid('trim', 0.3, 3.1, 0.3, s * 3, 1.55, d / 2 + 2.9);
  b.slab('pavement', 7.4, 0.2, 4, 0, 0.1, d / 2 + 2);
  b.plane(signMat(textTex(['UNITED STATES COAST GUARD', 'AIR STATION ELIZABETH CITY'], { w: 1536, h: 256, size: 100 })), 9.6, 1.6, 0, 7.0, d / 2 + 0.4);
  for (const [ux, uz] of [[-10, -3], [-4, 2], [9, -2]]) { b.box('metal', 2.4, 1.0, 1.6, ux, 7.75, uz); b.cyl('steelDark', 0.55, 0.55, 0.08, ux, 8.3, uz, 16); }
  b.pop();
  b.build(scene);
  flag(scene, world, M, x - 8, z + d / 2 + 7);
}

function fenceAndGate(scene, M, world, props) {
  const link = canvasTex(64, 64, g => {
    g.clearRect(0, 0, 64, 64); g.strokeStyle = '#aab0b4'; g.lineWidth = 4;
    for (let i = -64; i <= 64; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 64, 64); g.moveTo(i + 64, 0); g.lineTo(i, 64); g.stroke(); }
  });
  const mesh = new THREE.MeshStandardMaterial({ map: link, alphaTest: 0.35, side: THREE.DoubleSide, metalness: 0.7, roughness: 0.5 });
  mesh.userData.tile = 0.16; mesh.name = 'chainlink';
  const b = new Builder(M, world);
  const run = (x0, z0, x1, z1) => {
    const len = Math.hypot(x1 - x0, z1 - z0), ry = Math.atan2(-(z1 - z0), x1 - x0), n = Math.ceil(len / 3);
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    b.push(cx, G, cz, ry);
    b.add(mesh, new THREE.PlaneGeometry(len, 2.1), 0, 1.12, 0);
    for (let i = 0; i <= n; i++) {
      const px = -len / 2 + len * i / n;
      b.cyl('metal', 0.035, 0.035, 2.3, px, 1.15, 0, 6);
      b.beam('metal', [px, 2.28, 0], [px, 2.6, 0.28], 0.03);
    }
    for (const y of [2.18, 0.1]) b.box('metal', len, 0.04, 0.04, 0, y, 0);
    for (const [y, oz] of [[2.38, 0.08], [2.5, 0.18], [2.6, 0.28]]) b.box('steelDark', len, 0.012, 0.012, 0, y, oz);
    b.collide(len, 2.4, 0.1, 0, 1.2, 0);
    b.pop();
  };
  const { x0, x1, z0, z1 } = BASE;
  run(x0, z0, -212, z0); run(-188, z0, x1, z0);
  run(x1, z0, x1, z1 - 2); run(x0, z1 - 2, x0, z0);
  // guard house and barrier
  b.push(-211, G, z0 + 7);
  wall(b, 'siding_white', 0, 1.3, 0, 2.6, 2.7, [{ x: 0, w: 1.6, y0: 1.0, y1: 2.2, type: 'window' }], { t: 0.12 });
  wall(b, 'siding_white', 0, -1.3, Math.PI, 2.6, 2.7, [{ x: 0, w: 1.6, y0: 1.0, y1: 2.2, type: 'window' }], { t: 0.12 });
  wall(b, 'siding_white', 1.3, 0, Math.PI / 2, 2.6, 2.7, [{ x: 0, w: 1.9, y0: 1.0, y1: 2.2, type: 'window' }], { t: 0.12 });
  wall(b, 'siding_white', -1.3, 0, -Math.PI / 2, 2.6, 2.7, [{ x: 0, w: 0.95, y0: 0, y1: 2.2, type: 'door' }], { t: 0.12 });
  b.box('trimDark', 3.4, 0.18, 3.4, 0, 2.8, 0);
  b.pop();
  for (let i = 0; i < 4; i++) { props.push({ name: 'concrete_road_barrier', x: -209.5, y: G, z: z0 + 1 + i * 1.7 - 6, ry: Math.PI / 2 }); props.push({ name: 'concrete_road_barrier', x: -190.5, y: G, z: z0 - 5 + i * 1.7, ry: Math.PI / 2 }); }
  // entrance sign by the main road
  b.push(-176, G, z0 - 8);
  b.solid('brick', 9, 1.8, 0.7, 0, 0.9, 0);
  b.box('concrete', 9.3, 0.18, 0.95, 0, 1.88, 0);
  const s = signMat(textTex(['U.S. COAST GUARD AIR STATION', 'ELIZABETH CITY, NORTH CAROLINA', 'SEMPER PARATUS'], { w: 1536, h: 280, size: 84 }));
  b.plane(s, 8.2, 1.45, 0, 0.95, -0.36, Math.PI);
  b.plane(s, 8.2, 1.45, 0, 0.95, 0.36);
  b.pop();
  // seawall with cap and launching ramp rail
  b.box('concrete', x1 - x0 + 4, 7.4, 0.9, (x0 + x1) / 2, G - 3.62, z1 + 0.35);
  b.floor(x1 - x0 + 4, 1.2, (x0 + x1) / 2, G + 0.08, z1 + 0.25);
  for (let x = x0 + 4; x < x1; x += 6) { b.cyl('steelDark', 0.14, 0.18, 0.4, x, G + 0.28, z1 + 0.2, 10); b.cyl('planks', 0.24, 0.24, 5.5, x + 3, G - 2.2, z1 + 0.95, 10); }
  b.build(scene);

  // barrier arm
  const ab = new Builder(M, world);
  for (let i = 0; i < 8; i++) ab.box(i % 2 ? 'paintRed' : 'paintWhite', 1.1, 0.12, 0.08, 0.55 + i * 1.1, 0, 0);
  const arm = ab.build(scene);
  arm.position.set(-205.5, G + 1.05, z0 + 4);
  const pb = new Builder(M, world); pb.solid('paintYellow', 0.4, 1.2, 0.4, -205.8, G + 0.6, z0 + 4); pb.build(scene);
  let col = world.addBox(-201, z0 + 4, 4.4, 0.1, 0, G, G + 1.3), up = false, a = 0;
  world.interactables.push({ x: -201, z: z0 + 4, r: 5, y: G, label: () => up ? 'Lower gate barrier' : 'Raise gate barrier', action: () => { up = !up; col.on = !up; } });
  world.updaters.push(dt => { a += ((up ? 1.45 : 0) - a) * Math.min(1, dt * 2.5); arm.rotation.z = a; });
}

function apronEquipment(scene, M, world, props) {
  const b = new Builder(M, world);
  // helipad paint
  const ring = (r0, r1, mat, y) => b.add(mat, new THREE.RingGeometry(r0, r1, 64).rotateX(-Math.PI / 2), HELIPAD.x, y, HELIPAD.z);
  b.add('asphalt', new THREE.CircleGeometry(HELIPAD.r + 1, 64).rotateX(-Math.PI / 2), HELIPAD.x, G + 0.055, HELIPAD.z);
  ring(HELIPAD.r - 0.5, HELIPAD.r, 'markYellow', G + 0.07);
  ring(HELIPAD.r - 2.6, HELIPAD.r - 2.35, 'markWhite', G + 0.07);
  for (const s of [-1, 1]) b.box('markWhite', 1.1, 0.01, 9, HELIPAD.x + s * 8.6, G + 0.07, HELIPAD.z);
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * Math.PI * 2, x = HELIPAD.x + Math.cos(a) * (HELIPAD.r + 0.6), z = HELIPAD.z + Math.sin(a) * (HELIPAD.r + 0.6);
    b.cyl('steelDark', 0.14, 0.17, 0.14, x, G + 0.1, z, 10); b.cyl('lamp', 0.07, 0.07, 0.08, x, G + 0.21, z, 8);
  }
  // fuel truck
  b.push(-430, G + 0.04, 100, 0.25);
  b.box('steelDark', 2.2, 0.35, 8.2, 0, 0.9, 0);
  b.solid('paintWhite', 2.5, 2.2, 2.3, 0, 2.1, 2.9);
  b.box('glass', 2.3, 0.85, 0.06, 0, 2.62, 4.07); for (const s of [-1, 1]) b.box('glass', 0.06, 0.8, 1.2, s * 1.26, 2.62, 3.2);
  b.add('paintWhite', new THREE.CapsuleGeometry(1.2, 3.6, 8, 24), 0, 2.3, -1.2, Math.PI / 2);
  b.box('paintRed', 2.45, 0.22, 4.4, 0, 2.3, -1.2);
  b.collide(2.6, 3.5, 5.8, 0, 1.75, -1.2);
  for (const z of [3.0, -1.6, -3.0]) for (const s of [-1, 1]) { b.cyl('rubber', 0.55, 0.55, 0.45, s * 1.12, 0.55, z, 20, 0, Math.PI / 2); b.cyl('metal', 0.3, 0.3, 0.48, s * 1.13, 0.55, z, 12, 0, Math.PI / 2); }
  b.plane(signMat(textTex(['JET A — NO SMOKING'], { w: 512, h: 96, size: 56, bg: '#a4251c' })), 2.6, 0.5, 1.23, 2.75, -1.2, Math.PI / 2);
  b.pop();
  // tow tractor and ground power unit
  b.push(-262, G + 0.04, 128, -0.7);
  const rr = (mat, w, h, d, x, y, z, rad = 0.12, rx = 0) => b.add(mat, new RoundedBoxGeometry(w, h, d, 4, Math.min(rad, w / 2.1, h / 2.1, d / 2.1)), x, y, z, rx);
  b.collide(1.8, 1.4, 3.0, 0, 0.75, 0);
  rr('paintYellow', 1.55, 0.5, 2.9, 0, 0.68, 0);
  rr('paintYellow', 1.45, 0.45, 1.15, 0, 1.1, 0.82, 0.2);                   // engine hood
  for (let i = 0; i < 6; i++) b.box('steelDark', 0.8, 0.028, 0.02, 0, 0.94 + i * 0.062, 1.4);   // grille
  for (const s of [-0.55, 0.55]) { b.add('lamp', new THREE.SphereGeometry(0.09, 14, 10), s, 1.13, 1.39); rr('paintRed', 0.22, 0.12, 0.05, s, 0.75, -1.47, 0.02); }
  rr('rubber', 0.55, 0.16, 0.5, 0, 1.0, -0.6, 0.07); rr('rubber', 0.55, 0.6, 0.13, 0, 1.33, -0.9, 0.06, -0.12); // seat
  rr('paintYellow', 1.45, 0.3, 0.2, 0, 1.0, -1.32, 0.08);
  b.beam('steelDark', [0, 1.1, 0.3], [0, 1.55, -0.05], 0.05);
  b.add('rubber', new THREE.TorusGeometry(0.2, 0.025, 8, 24), 0, 1.57, -0.07, -0.95);
  b.cyl('steelDark', 0.055, 0.055, 0.7, 0.55, 1.65, 0.45, 10); b.cyl('paintOrange', 0.09, 0.09, 0.12, -0.6, 1.42, 0.35, 14);
  for (const z of [-1, 1]) for (const s of [-1, 1]) {
    b.add('rubber', new THREE.TorusGeometry(0.28, 0.12, 14, 28), s * 0.9, 0.4, z, 0, Math.PI / 2);
    b.cyl('metal', 0.19, 0.19, 0.2, s * 0.9, 0.4, z, 18, 0, Math.PI / 2); b.cyl('steelDark', 0.07, 0.07, 0.24, s * 0.9, 0.4, z, 10, 0, Math.PI / 2);
    rr('paintYellow', 0.42, 0.1, 0.95, s * 0.88, 0.9, z, 0.05);
  }
  b.beam('steelDark', [0, 0.5, 1.5], [0, 0.4, 3.2], 0.12);
  b.pop();
  // apron floodlight masts
  for (let x = -440; x <= -228; x += 53) {
    b.cyl('metal', 0.12, 0.22, 14, x, G + 7, 189, 10); b.collide(0.4, 4, 0.4, x, G + 2, 189);
    b.box('steelDark', 2.2, 0.15, 0.15, x, G + 14, 189);
    for (const s of [-0.8, 0.8]) { b.box('steelDark', 0.6, 0.4, 0.3, x + s, G + 13.8, 188.8, 0, 0.5); b.box('lamp', 0.5, 0.3, 0.05, x + s, G + 13.72, 188.62, 0, 0.5); }
  }
  // wind sock mast
  b.cyl('paintRed', 0.06, 0.1, 7, -436, G + 3.5, 172, 8);
  for (let i = 0; i < 5; i++) b.cyl(i % 2 ? 'paintWhite' : 'paintOrange', 0.4 - i * 0.06, 0.46 - i * 0.06, 0.55, -435.7 + i * 0.52, G + 7 - i * 0.07, 172, 14, 0, -Math.PI / 2 - 0.12);
  // parked service vehicles
  const r = rng(61);
  for (let i = 0; i < 34; i++) {
    if (r() < 0.45) continue;
    const row = i % 3, x = -189.6 + (i % 17) * 2.8, z = [-23.2, 0.8, 24.8][row];
    car(b, x, z, r() < 0.5 ? 0 : Math.PI, ['paintWhite', 'paintBlue', 'paintBlack', 'metal', 'paintRed', 'paintWhite'][r() * 6 | 0], G + 0.03, r() < 0.3);
  }
  car(b, -424, 70, 1.9, 'paintWhite', G + 0.04, true);
  b.build(scene);
  for (const [name, x, z, ry] of [['portable_generator', -272, 133, 1], ['tool_cart', -296, 128, 2.5], ['metal_tool_chest', -297, 130, 0.4], ['korean_fire_extinguisher_01', -269, 152, 0],
    ['korean_fire_extinguisher_01', -301, 152, 0], ['plastic_crate_01', -268, 134, 0.6], ['old_tyre', -263, 124, 0], ['metal_jerrycan', -270, 131, 0.3], ['wooden_crate_01', -228, 58, 0.2], ['wooden_crate_01', -229, 59, 1.3]])
    props.push({ name, x, y: G + 0.06, z, ry });
}

export function buildBase(scene, M, world, props) {
  HANGARS.forEach((h, i) => hangar(scene, M, world, h, i, props));
  tower(scene, M, world);
  poolHall(scene, M, world, props);
  headquarters(scene, M, world);
  fenceAndGate(scene, M, world, props);
  apronEquipment(scene, M, world, props);
}
