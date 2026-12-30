// Harbour: bulkhead, floating docks, moored craft, bait shop, navigation marks; and the lighthouse.
import * as THREE from 'three';
import { GROUND, MARINA, LIGHTHOUSE, heightAt } from './layout.js';
import { Builder } from './builder.js';
import { loft, wall, gableRoof, car } from './geom.js';
import { house } from './town.js';
import { textTex, signMat, canvasTex } from './assets.js';
import { waveHeight } from './ocean.js';
import { rng } from './util.js';

const G = GROUND;

function hull(b, mat, L, beam, depth, sheer = 0.35) {
  // stern at -z, bow at +z; gunwale height rises towards the bow
  const st = [];
  for (const [t, wk, dk] of [[0, 0.86, 0.8], [0.2, 0.98, 0.95], [0.45, 1, 1], [0.66, 0.9, 1], [0.82, 0.64, 0.92], [0.93, 0.33, 0.75], [1, 0.02, 0.4]]) {
    const top = 0.55 + sheer * Math.pow(t, 2.2);
    st.push([-L / 2 + L * t, beam / 2 * wk, top - (depth) * dk, top, 2.2, 1.9]);
  }
  const g = loft(st, 28, { open: true, capEnd: false });
  b.add(mat, g);
  // deck follows the sheer line
  const deck = [], idx = [];
  st.forEach(([z, w, , top]) => deck.push(-w + 0.03, top - 0.08, z, w - 0.03, top - 0.08, z));
  for (let i = 0; i < st.length - 1; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute(deck, 3)); dg.setIndex(idx); dg.computeVertexNormals();
  b.add('deck', dg);
  for (let i = 0; i < st.length - 1; i++) for (const s of [-1, 1]) {
    b.beam('trim', [s * st[i][1], st[i][3] + 0.02, st[i][0]], [s * st[i + 1][1], st[i + 1][3] + 0.02, st[i + 1][0]], 0.09);
  }
  return st;
}

const railing = (b, st, h = 0.75, from = 2) => {
  for (let i = from; i < st.length - 1; i++) for (const s of [-1, 1]) {
    const [z0, w0, , t0] = st[i], [z1, w1, , t1] = st[i + 1];
    b.cyl('metal', 0.02, 0.02, h, s * w0 * 0.95, t0 + h / 2, z0, 6);
    b.beam('metal', [s * w0 * 0.95, t0 + h, z0], [s * w1 * 0.95, t1 + h, z1], 0.035);
  }
};

const BOATS = {
  fisher(b, r) {
    const st = hull(b, r() < 0.5 ? 'paintWhite' : 'paintBlue', 9, 3.1, 1.25, 0.55);
    b.box('paintWhite', 2.2, 1.3, 2.6, 0, 1.15, 0.2);
    b.box('glass', 2.24, 0.5, 2.0, 0, 1.45, 0.35); b.box('glass', 1.9, 0.55, 0.08, 0, 1.45, 1.52, 0, -0.22);
    b.box('paintWhite', 2.45, 0.1, 3.0, 0, 1.86, 0.1);
    b.cyl('metal', 0.03, 0.03, 2.4, 0.8, 3.0, -0.6, 6); b.cyl('metal', 0.03, 0.03, 2.4, -0.8, 3.0, -0.6, 6); b.box('paintWhite', 2.0, 0.06, 1.2, 0, 3.1, -0.6);
    for (const x of [-1.0, -0.4, 0.4, 1.0]) b.beam('steelDark', [x, 1.9, -1.2], [x * 1.3, 4.0, -2.3], 0.025);
    railing(b, st, 0.55, 3);
    for (const s of [-1, 1]) { b.box('paintBlack', 0.4, 0.75, 0.5, s * 0.5, 0.75, -4.7); b.box('steelDark', 0.15, 0.6, 0.18, s * 0.5, 0.05, -4.72); }
  },
  sail(b, r) {
    const st = hull(b, ['paintWhite', 'paintBlue', 'paintGreen'][r() * 3 | 0], 10, 2.9, 1.5, 0.3);
    b.box('paintWhite', 1.7, 0.5, 4.2, 0, 0.82, -0.2); b.box('glass', 1.74, 0.16, 2.6, 0, 0.9, 0.1);
    b.cyl('metal', 0.06, 0.09, 12, 0, 6.8, 0.8, 10);
    b.cyl('metal', 0.05, 0.05, 3.8, 0, 1.85, -1.05, 8, Math.PI / 2);
    b.cyl('paintBlue', 0.15, 0.15, 3.4, 0, 2.03, -1.05, 10, Math.PI / 2);
    for (const a of [[0, 12.7, 0.8, 0, 0.9, 5], [0, 12.7, 0.8, 0, 0.6, -5], [0, 11, 0.8, 1.4, 0.6, 0.6], [0, 11, 0.8, -1.4, 0.6, 0.6]])
      b.beam('steelDark', [a[0], a[1], a[2]], [a[3], a[4], a[5]], 0.014);
    railing(b, st, 0.6, 0);
  },
  skiff(b, r) {
    hull(b, r() < 0.5 ? 'paintWhite' : 'paintGreen', 5.2, 1.9, 0.8, 0.25);
    b.box('planks', 1.6, 0.07, 0.3, 0, 0.62, 0.3); b.box('planks', 1.5, 0.07, 0.3, 0, 0.62, -1.2);
    b.box('paintBlack', 0.3, 0.55, 0.4, 0, 0.75, -2.75); b.box('steelDark', 0.1, 0.7, 0.12, 0, 0.1, -2.75);
  },
  /** 45 ft Response Boat–Medium: aluminium hull, orange collar, white wheelhouse. */
  rbm(b) {
    const st = hull(b, 'metal', 13.6, 4.3, 1.7, 0.45);
    for (let i = 0; i < st.length - 1; i++) for (const s of [-1, 1]) {
      const [z0, w0, , t0] = st[i], [z1, w1, , t1] = st[i + 1];
      const a = new THREE.Vector3(s * (w0 + 0.12), t0 - 0.12, z0), c = new THREE.Vector3(s * (w1 + 0.12), t1 - 0.12, z1);
      const g = new THREE.CylinderGeometry(0.27, 0.27, a.distanceTo(c) + 0.15, 14);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), c.clone().sub(a).normalize()));
      b.add('paintOrange', g, (a.x + c.x) / 2, (a.y + c.y) / 2, (a.z + c.z) / 2);
    }
    b.box('paintWhite', 3.0, 1.7, 4.4, 0, 1.4, 0);
    b.box('glass', 3.05, 0.75, 3.4, 0, 1.75, 0.25);
    b.box('glass', 2.8, 0.85, 0.08, 0, 1.75, 2.3, 0, -0.3);
    b.box('paintWhite', 3.2, 0.14, 4.6, 0, 2.3, -0.05);
    for (const x of [-1.1, 1.1]) b.beam('paintWhite', [x, 2.35, -1.6], [x * 0.5, 3.8, -1.0], 0.14);
    b.box('paintWhite', 1.3, 0.1, 0.4, 0, 3.82, -1.0);
    b.box('paintWhite', 1.6, 0.14, 0.14, 0, 4.0, -1.0); b.cyl('paintWhite', 0.3, 0.3, 0.22, 0, 2.55, 1.2, 14);
    for (const x of [-0.5, 0.5]) b.cyl('metal', 0.015, 0.015, 1.8, x, 4.7, -1.0, 5);
    b.box('paintBlue', 0.5, 0.2, 0.2, 0, 2.48, 1.9);
    railing(b, st, 0.85, 3);
    const s = signMat(textTex(['U.S. COAST GUARD'], { w: 1024, h: 128, size: 96, bg: null, fg: '#15171a', font: 'Arial Black' }), { transparent: true, alphaTest: 0.3 });
    for (const sx of [-1, 1]) b.plane(s, 3.4, 0.42, sx * 1.53, 1.12, -0.3, sx * Math.PI / 2);
    const num = signMat(textTex(['45631'], { w: 256, h: 128, size: 100, bg: null, fg: '#15171a' }), { transparent: true, alphaTest: 0.3 });
    for (const sx of [-1, 1]) b.plane(num, 0.9, 0.45, sx * 1.53, 1.6, -1.65, sx * Math.PI / 2);
  },
};

function moor(scene, M, world, type, x, z, ry, seed) {
  const b = new Builder(M, world);
  BOATS[type](b, rng(seed));
  const g = b.build(scene);
  g.position.set(x, 0, z); g.rotation.order = 'YXZ'; g.rotation.y = ry;
  const len = { fisher: 9, sail: 10, skiff: 5.2, rbm: 13.6 }[type];
  const f = [Math.sin(ry), Math.cos(ry)];
  world.addBox(x, z, 1.1, len / 2 - 0.5, ry, -2, 1.5);
  world.updaters.push((dt, t) => {
    const h0 = waveHeight(x + f[0] * len * 0.35, z + f[1] * len * 0.35), h1 = waveHeight(x - f[0] * len * 0.35, z - f[1] * len * 0.35);
    const l = waveHeight(x + f[1] * 1.5, z - f[0] * 1.5), rr = waveHeight(x - f[1] * 1.5, z + f[0] * 1.5);
    g.position.y = (h0 + h1) / 2 + Math.sin(t * 1.1 + seed) * 0.025;
    g.rotation.x = Math.atan2(h1 - h0, len * 0.7);
    g.rotation.z = Math.atan2(l - rr, 3) + Math.sin(t * 0.8 + seed * 2) * 0.015;
    g.updateMatrixWorld(true);
  });
}

export function buildMarina(scene, M, world, props) {
  const b = new Builder(M, world);
  const { x0, x1, z } = MARINA;
  // bulkhead and quay boardwalk
  b.box('planks', x1 - x0, 6.8, 0.5, (x0 + x1) / 2, G - 3.45, z + 0.15);
  for (let x = x0; x <= x1; x += 3.2) b.cyl('planks', 0.19, 0.19, 7, x, G - 3.1, z + 0.55, 10);
  b.slab('deck', x1 - x0, 0.24, 9, (x0 + x1) / 2, G + 0.12, z - 4.1);
  for (let x = x0 + 2; x < x1; x += 8) { b.cyl('steelDark', 0.1, 0.14, 0.34, x, G + 0.29, z - 0.3, 10); b.box('steelDark', 0.5, 0.08, 0.14, x, G + 0.47, z - 0.3); }
  // piers: gangway down to fixed docks with finger slips
  const PY = 1.15;
  const piling = (x, pz, top = 2.3) => { b.cyl('planks', 0.17, 0.2, 7, x, top - 3.5, pz, 10); b.cyl('paintWhite', 0.19, 0.19, 0.14, x, top + 0.05, pz, 10); b.collide(0.36, 4, 0.36, x, top - 2, pz); };
  const piers = [20, 90, 165];
  for (const px of piers) {
    const ramp = 7, steps = 10;
    for (let i = 0; i < steps; i++) b.slab('deck', 2.6, 0.12, ramp / steps + 0.02, px, G + 0.1 - (G + 0.1 - PY) * (i + 1) / steps, z + (i + 0.5) * ramp / steps);
    for (const s of [-1.3, 1.3]) { b.beam('metal', [px + s, G + 1.1, z], [px + s, PY + 1, z + ramp], 0.07); for (const t of [0, 0.5, 1]) b.cyl('metal', 0.03, 0.03, 1, px + s, G + 0.6 - (G + 0.1 - PY) * t, z + ramp * t, 6); }
    b.slab('deck', 3, 0.24, 46, px, PY, z + ramp + 23);
    for (let pz = z + 8; pz <= z + ramp + 46; pz += 5.4) for (const s of [-1.65, 1.65]) piling(px + s, pz);
    for (let k = 0; k < 3; k++) {
      const fz = z + 18 + k * 13;
      for (const s of [-1, 1]) {
        b.slab('deck', 9, 0.2, 1.3, px + s * 6, PY, fz);
        piling(px + s * 10.6, fz, 2.0);
        b.box('steelDark', 0.45, 0.1, 0.14, px + s * 6, PY + 0.06, fz + 0.55);
      }
    }
    for (let k = 0; k < 3; k++) {
      const pz = z + 12 + k * 15;
      b.box('paintWhite', 0.32, 1.0, 0.32, px + 1.2, PY + 0.5, pz); b.box('lamp', 0.24, 0.12, 0.24, px + 1.2, PY + 1.06, pz); b.box('paintBlue', 0.36, 0.1, 0.36, px + 1.2, PY + 1.16, pz);
      props.push({ name: ['lifebuoy', 'wooden_crate_01', 'metal_jerrycan'][k], x: px - 1.2, y: PY + (k === 0 ? 0.55 : 0), z: pz + 1, ry: k });
      if (k === 0) b.box('planks', 0.1, 1.1, 0.1, px - 1.3, PY + 0.55, pz + 1);
    }
  }
  // fuel dispensers
  for (const x of [118, 122]) { b.solid('paintRed', 0.7, 1.6, 0.45, x, G + 1.04, z - 1.4); b.box('paintWhite', 0.55, 0.4, 0.48, x, G + 1.5, z - 1.4); b.box('rubber', 0.05, 0.7, 0.1, x + 0.4, G + 1.0, z - 1.4); }
  // bait shop and harbour office
  b.push(35, G, 172);
  house(b, rng(5), { w: 12, d: 8, floors: 1, mat: 'planks', roof: 'corrugatedRoof' });
  b.plane(signMat(textTex(['HARBOR BAIT & TACKLE', 'ICE • FUEL • CHARTERS'], { w: 1024, h: 220, size: 80, bg: '#e9e2cc', fg: '#1d3b52' })), 6, 1.3, 0, 4.3, 4.65);
  b.solid('paintWhite', 1.8, 1.4, 0.9, 7.2, 0.7, 4.4);
  b.plane(signMat(textTex(['ICE'], { w: 256, h: 128, size: 100, bg: '#1e63a8' })), 1.2, 0.6, 7.2, 0.9, 4.87);
  b.pop();
  // crab pots, fish boxes
  const r = rng(77);
  const pot = (x, y, pz, ry) => {
    b.push(x, y, pz, ry);
    for (const sx of [-0.35, 0.35]) for (const sz of [-0.35, 0.35]) b.box('steelDark', 0.025, 0.45, 0.025, sx, 0.225, sz);
    for (const h of [0.02, 0.45]) { for (const s of [-0.35, 0.35]) { b.box('steelDark', 0.72, 0.025, 0.025, 0, h, s); b.box('steelDark', 0.025, 0.025, 0.72, s, h, 0); } }
    for (let i = -0.21; i < 0.3; i += 0.14) { b.box('metal', 0.008, 0.44, 0.008, i, 0.23, 0.35); b.box('metal', 0.008, 0.44, 0.008, i, 0.23, -0.35); b.box('metal', 0.008, 0.44, 0.008, 0.35, 0.23, i); b.box('metal', 0.008, 0.44, 0.008, -0.35, 0.23, i); b.box('metal', 0.008, 0.008, 0.7, i, 0.45, 0); }
    b.cyl(r() < 0.5 ? 'paintOrange' : 'paintYellow', 0.1, 0.1, 0.3, 0.1, 0.57, 0, 10, 0, 1.2);
    b.pop();
  };
  for (let i = 0; i < 16; i++) pot(180 + (i % 5) * 0.82, G + 0.12 + Math.floor(i / 10) * 0.47, z - 6.5 + Math.floor((i % 10) / 5) * 0.82, r() * 0.1);
  for (let i = 0; i < 14; i++) props.push({ name: ['Barrel_01', 'wooden_crate_01', 'plastic_crate_01', 'Barrel_02'][i % 4], x: 140 + r() * 14, y: G + 0.12, z: z - 7.5 + r() * 3, ry: r() * 6 });
  for (let x = 8; x < 220; x += 38) {
    b.cyl('metal', 0.06, 0.08, 4, x, G + 2, z - 7.8, 8); b.box('lamp', 0.3, 0.24, 0.3, x, G + 4.1, z - 7.8); b.box('trimDark', 0.45, 0.1, 0.45, x, G + 4.28, z - 7.8);
    props.push({ name: 'lifebuoy', x: x + 1, y: G + 1.2, z: z - 7.8, ry: 0 }); b.box('planks', 0.12, 1.6, 0.12, x + 1, G + 0.8, z - 7.9);
  }
  b.plane(signMat(textTex(['ELIZABETH CITY HARBOR', 'NO WAKE ZONE'], { w: 1024, h: 256, size: 90, bg: '#e9e2cc', fg: '#1d3b52' })), 3.2, 0.8, 55, G + 2.2, z - 8, Math.PI);
  for (const s of [-1.5, 1.5]) b.box('planks', 0.14, 2.6, 0.14, 55 + s, G + 1.3, z - 7.95);
  const cr = rng(19), paints = ['paintWhite', 'paintBlue', 'metal', 'paintRed', 'paintBlack', 'paintGreen'];
  for (let i = 0; i < 25; i++) for (const row of [154.8, 182.8]) {
    if (cr() < 0.68) car(b, 75.4 + i * 2.8, row, cr() < 0.5 ? 0 : Math.PI, paints[cr() * 6 | 0], G + 0.03, cr() < 0.4);
  }
  for (let i = 0; i < 11; i++) if (cr() < 0.6) car(b, 392 + i * 2.8, -28, 0, paints[cr() * 6 | 0], heightAt(405, -16) + 0.05, cr() < 0.5);
  b.build(scene);

  // moored craft in the slips
  const kinds = ['fisher', 'sail', 'skiff', 'fisher', 'sail'];
  let n = 0;
  for (const px of piers) for (let k = 0; k < 3; k++) for (const s of [-1, 1]) {
    if ((n + k * 2 + (s > 0 ? 1 : 0)) % 7 === 3) { n++; continue; }
    const type = kinds[n % kinds.length];
    moor(scene, M, world, type, px + s * (type === 'skiff' ? 4.4 : 6.6), z + 18 + k * 13 + (k === 2 ? 4 : 6.5), s * Math.PI / 2, 100 + n++);
  }
  moor(scene, M, world, 'rbm', 210, z + 16, 0, 3);
  moor(scene, M, world, 'rbm', -250, 224, Math.PI / 2, 4);

  // breakwater and channel markers
  const rocks = new Builder(M, world);
  const rr = rng(31);
  for (let i = 0; i < 520; i++) {
    const t = i / 520;
    const bx = t < 0.55 ? -22 + (rr() - 0.5) * 6 : 242 + (rr() - 0.5) * 6;
    const bz = z + 8 + (t < 0.55 ? t / 0.55 : (t - 0.55) / 0.45) * 66 + (rr() - 0.5) * 3;
    const g = new THREE.IcosahedronGeometry(0.7 + rr() * 1.1, 1);
    const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) { const s = 1 + Math.sin(p.getX(k) * 5.1 + i) * Math.cos(p.getZ(k) * 4.3 + p.getY(k) * 3.7) * 0.22; p.setXYZ(k, p.getX(k) * s, p.getY(k) * s * 0.68, p.getZ(k) * s); }
    g.computeVertexNormals();
    rocks.add('rock', g, bx, -0.5 + rr() * 1.1, bz, rr(), rr() * 6, rr());
  }
  rocks.build(scene);
  for (const [bx, bz] of [[-22, z + 77], [242, z + 77]]) props.push({ name: 'lateral_sea_marker', x: bx, y: 0.6, z: bz, ry: 0 });
  for (const [bx, bz, i] of [[55, 345, 0], [130, 345, 1], [30, 420, 2], [160, 430, 3], [-200, 330, 4], [-320, 300, 5], [520, 80, 6]]) props.push({ name: 'ocean_buoy', x: bx, y: -0.5, z: bz, ry: i, float: true });
}

/** Working boatyard, homes on Harbor Street and stilted cottages behind the dunes. */
export function buildWaterfront(scene, M, world, props) {
  const b = new Builder(M, world);
  const r = rng(404);
  const sidings = ['siding_white', 'siding_blue', 'siding_sand', 'siding_sage', 'siding_red', 'siding_slate'];
  for (const [x, ry, zs] of [[40, Math.PI / 2, [14, 39, 64, 89, 114]], [80, -Math.PI / 2, [14, 39, 100]]]) {
    for (const z of zs) {
      b.push(x, G, z, ry);
      const h = house(b, r, { d: 8, mat: sidings[r() * sidings.length | 0] });
      b.box('pavement', 1.1, 0.05, 6, h.doorX, 0.03, h.d / 2 + 5.4);
      if (r() < 0.6) car(b, -h.w / 2 - 2, 2, r() < 0.5 ? 0 : Math.PI, ['paintWhite', 'paintRed', 'paintBlue', 'metal'][r() * 4 | 0], 0.03, r() < 0.5);
      b.pop();
    }
  }
  // cottages raised on pilings, facing the ocean
  for (let i = 0; i < 6; i++) {
    b.push(368, G, 20 + i * 22, Math.PI / 2);
    for (const px of [-3.8, 0, 3.8]) for (const pz of [-3, 0, 3]) b.solid('planks', 0.28, 2.2, 0.28, px, 1.1, pz);
    for (const s of [-1, 1]) { b.beam('planks', [s * 3.8, 0.2, -3], [s * 3.8, 2, 0], 0.1); b.beam('planks', [s * 3.8, 2, 0], [s * 3.8, 0.2, 3], 0.1); }
    b.push(0, 2.1, 0);
    house(b, r, { w: 8.4, d: 7, floors: 1, mat: sidings[(i * 2 + 1) % sidings.length] });
    b.pop();
    for (let k = 0; k < 11; k++) b.box('planks', 1.2, 0.08, 0.3, 5, 2.55 - k * 0.235, 3.8 + k * 0.29);
    b.pop();
  }
  // boatyard: steel shed, hulls on keel blocks, masts, stacked gear
  b.push(130, G, 46);
  wall(b, 'corrugated', 0, -8, Math.PI, 26, 6, [], { t: 0.2 });
  for (const s of [-1, 1]) wall(b, 'corrugated', s * 13, 0, s * Math.PI / 2, 16, 6, [{ x: 0, w: 3, y0: 2.5, y1: 4, type: 'window' }], { t: 0.2 });
  wall(b, 'corrugated', 0, 8, 0, 26, 6, [{ x: -4, w: 9, y0: 0, y1: 5, type: 'hole' }, { x: 8, w: 1.1, y0: 0, y1: 2.3, type: 'door' }], { t: 0.2 });
  gableRoof(b, 'corrugatedRoof', 'corrugated', 26, 16, 6, 2.6, 0.5);
  b.plane(signMat(textTex(['ALBEMARLE BOAT WORKS', 'HAUL-OUT  •  REPAIR'], { w: 1024, h: 220, size: 80 })), 8, 1.7, 7, 4.2, 8.15);
  b.pop();
  const kinds = ['fisher', 'sail', 'skiff', 'fisher', 'skiff', 'sail'];
  kinds.forEach((k, i) => {
    const x = 108 + (i % 3) * 26 + r() * 4, z = 76 + Math.floor(i / 3) * 24, lift = k === 'sail' ? 1.75 : k === 'skiff' ? 0.9 : 1.5;
    b.push(x, G + lift, z, Math.PI / 2 + (r() - 0.5) * 0.3);
    BOATS[k](b, rng(i + 5));
    for (const bz of [-2, 2]) {
      if (k === 'skiff') b.box('planks', 1.6, lift - 0.2, 0.3, 0, -lift / 2 - 0.1, bz * 0.6);
      else b.box('planks', 0.5, lift - 0.9, 0.8, 0, -lift + (lift - 0.9) / 2, bz);
      if (k !== 'skiff') for (const s of [-1, 1]) b.beam('paintBlue', [s * 1.9, -lift, bz], [s * 1.25, 0.1, bz], 0.09);
    }
    b.collide(3, 2.5, 9, 0, 0, 0);
    b.pop();
  });
  for (const [x, z, ry, pk] of [[104, 108, 1.6, true], [110, 108, 1.55, false], [122, 109, 1.62, true], [184, 36, 0.1, true], [176, 35, -0.05, false]]) car(b, x, z, ry - 1.57, ['paintWhite', 'metal', 'paintBlue'][r() * 3 | 0], G + 0.03, pk);
  // boat trailers, dunnage and a travel lift
  for (let i = 0; i < 26; i++) b.box('planks', 2.4, 0.14, 0.18, 172 + r() * 14, G + 0.1 + (i % 4) * 0.14, 60 + (i % 5) * 0.3, 0.05 * r());
  b.push(176, G, 92);
  for (const sx of [-4, 4]) {
    for (const sz of [-4, 4]) { b.solid('paintBlue', 0.35, 6, 0.35, sx, 3.4, sz); b.cyl('rubber', 0.55, 0.55, 0.45, sx, 0.55, sz, 18, 0, Math.PI / 2); }
    b.box('paintBlue', 0.3, 0.45, 8.4, sx, 6.5, 0); b.box('paintBlue', 0.3, 0.3, 8.4, sx, 1.0, 0);
  }
  b.box('paintBlue', 8.4, 0.45, 0.3, 0, 6.5, -4);
  for (const sz of [-2, 2]) { for (const sx of [-4, 4]) b.cyl('steelDark', 0.02, 0.02, 4.5, sx * 0.9, 4.2, sz, 5, 0, sx * 0.06); b.box('paintYellow', 7.2, 0.08, 0.4, 0, 1.9, sz); }
  b.pop();
  for (let i = 0; i < 40; i++) props.push({ name: ['Barrel_01', 'wooden_crate_01', 'old_tyre', 'Barrel_02', 'plastic_crate_01', 'propane_tank'][i % 6], x: 100 + r() * 16, y: G + 0.02, z: 30 + r() * 30, ry: r() * 6 });
  for (let x = 100; x <= 190; x += 3) for (const z of [116]) { b.cyl('metal', 0.04, 0.04, 1.6, x, G + 0.8, z, 6); b.box('metal', 3, 0.04, 0.04, x + 1.5, G + 1.5, z); }
  b.build(scene);
}

export function buildLighthouse(scene, M, world, props) {
  const { x, z, h } = LIGHTHOUSE;
  const b = new Builder(M, world);
  const y0 = 3.1;
  // banded brick tower
  const bands = canvasTex(64, 1024, (g, W, H) => {
    const r = rng(2);
    for (let i = 0; i < 7; i++) { g.fillStyle = i % 2 ? '#1b1c1e' : '#e5e2da'; g.fillRect(0, i * H / 7, W, H / 7 + 1); }
    for (let y = 0; y < H; y += 5) { g.fillStyle = 'rgba(0,0,0,.09)'; g.fillRect(0, y, W, 1); }
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(90,75,55,${r() * 0.12})`; g.fillRect(r() * W, r() * H, 1 + r() * 2, 4 + r() * 30); }
  });
  const skin = signMat(bands, { roughness: 0.82 });
  skin.name = 'lighthouseSkin';
  const towerH = h - 8;
  b.push(x, y0, z);
  b.cyl('concrete', 5.6, 6.0, 2.2, 0, 1.1, 0, 8);
  b.add(skin, new THREE.CylinderGeometry(2.7, 4.4, towerH, 48, 1, true), 0, 2.2 + towerH / 2, 0);
  b.collide(7.6, 10, 7.6, 0, 5, 0);
  b.box('door', 1.3, 2.4, 0.3, -4.33, 3.4, 0, -Math.PI / 2);
  for (let i = 0; i < 5; i++) b.slab('concrete', 0.45, 0.45, 2.4, -7.4 + i * 0.45, 0.44 * (i + 1), 0);
  for (let i = 1; i <= 4; i++) {
    const y = 2.2 + towerH * i / 5, rr = 4.4 - 1.7 * i / 5;
    b.box('glass', 0.3, 1.1, 0.7, -rr + 0.02, y, 0); b.box('trim', 0.4, 0.14, 0.95, -rr, y + 0.65, 0);
  }
  const top = 2.2 + towerH;
  b.cyl('paintBlack', 3.7, 2.8, 0.7, 0, top + 0.3, 0, 32);
  b.add('paintBlack', new THREE.TorusGeometry(3.6, 0.05, 6, 40), 0, top + 1.8, 0, Math.PI / 2);
  for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283; b.cyl('paintBlack', 0.035, 0.035, 1.15, Math.cos(a) * 3.6, top + 1.22, Math.sin(a) * 3.6, 5); }
  b.cyl('paintBlack', 2.3, 2.3, 0.9, 0, top + 1.1, 0, 16);
  b.cyl('glassClear', 2.15, 2.15, 2.3, 0, top + 2.7, 0, 16);
  for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; b.cyl('paintBlack', 0.05, 0.05, 2.3, Math.cos(a) * 2.18, top + 2.7, Math.sin(a) * 2.18, 5); }
  b.cyl('lamp', 0.55, 0.55, 1.1, 0, top + 2.6, 0, 14);
  b.cyl('paintBlack', 0.25, 2.55, 1.5, 0, top + 4.6, 0, 16);
  b.add('paintBlack', new THREE.SphereGeometry(0.42, 12, 8), 0, top + 5.55, 0);
  b.cyl('metal', 0.03, 0.03, 1.6, 0, top + 6.5, 0, 5);
  b.pop();
  // keeper's house and oil store
  b.push(x - 17, heightAt(x - 17, z - 9) - 0.05, z - 9, 0.3);
  house(b, rng(9), { w: 10, d: 8, floors: 2, mat: 'siding_white', roof: 'shingleRed' });
  b.pop();
  b.push(x - 9, heightAt(x - 9, z + 15) - 0.05, z + 15);
  b.solid('brick', 4, 2.6, 3, 0, 1.3, 0);
  gableRoof(b, 'shingle', 'brick', 4, 3, 2.6, 0.9, 0.25);
  b.pop();
  // riprap around the point
  const rr = rng(55);
  for (let i = 0; i < 420; i++) {
    const a = rr() * Math.PI * 2;
    let d = 34;
    while (d < 70 && heightAt(x + Math.cos(a) * d, z + Math.sin(a) * d) > 0.1) d += 0.8;
    if (d >= 70) continue;
    d += (rr() - 0.4) * 3.5;
    const g = new THREE.IcosahedronGeometry(0.5 + rr() * 1.2, 1); g.scale(1, 0.65, 1);
    const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) { const s = 1 + Math.sin(p.getX(k) * 6 + i) * Math.cos(p.getY(k) * 5 + p.getZ(k) * 4) * 0.2; p.setXYZ(k, p.getX(k) * s, p.getY(k) * s, p.getZ(k) * s); }
    g.computeVertexNormals();
    b.add('rock', g, x + Math.cos(a) * d, -0.15 + rr() * 0.6, z + Math.sin(a) * d, rr(), rr() * 6, rr());
  }
  b.build(scene);

  // rotating beam
  const beamMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uOpacity: { value: 0.1 } },
    vertexShader: `varying float vT; varying vec3 vN, vV; void main(){ vT = uv.y; vec4 m = modelViewMatrix * vec4(position,1.0); vN = normalMatrix * normal; vV = -m.xyz; gl_Position = projectionMatrix * m; }`,
    fragmentShader: `uniform float uOpacity; varying float vT; varying vec3 vN, vV; void main(){ float e = pow(abs(dot(normalize(vN), normalize(vV))), 1.6); gl_FragColor = vec4(vec3(1.0,0.93,0.72), uOpacity * e * pow(max(vT, 0.0), 1.8)); }`,
  });
  const beam = new THREE.Group();
  for (const s of [0, Math.PI]) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(9, 150, 24, 1, true).translate(0, -75, 0).rotateZ(Math.PI / 2), beamMat);
    cone.rotation.y = s; beam.add(cone);
  }
  beam.position.set(x, y0 + 2.2 + towerH + 2.6, z);
  scene.add(beam);
  let on = true;
  world.interactables.push({ x: x - 8, z, r: 4.5, y: y0, label: () => on ? 'Switch the beacon off' : 'Switch the beacon on', action: () => { on = !on; } });
  world.updaters.push((dt, t, wind, weather) => {
    beam.rotation.y = t * 0.7; beam.visible = on && weather !== 'clear';
    beamMat.uniforms.uOpacity.value = weather === 'storm' ? 0.22 : 0.07;
  });
}
