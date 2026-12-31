// Tous les modèles : maisons, église, phare, bateaux, étals et mobilier. Géométrie construite par code.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { wall, gableRoof, loft } from '../../src/geom.js';
import { signMat } from './textures.js';
import { addLamp } from './lighting.js';
import { rng } from '../../src/util.js';

const V = (x, y) => new THREE.Vector2(x, y);
export const lathe = (b, mat, pts, x, y, z, seg = 14) => b.add(mat, new THREE.LatheGeometry(pts.map(p => V(...p)), seg), x, y, z);
const ball = (b, mat, r, x, y, z, seg = 8) => b.add(mat, new THREE.SphereGeometry(r, seg, seg - 2), x, y, z);
const ring = (b, mat, r, t, x, y, z, rx = Math.PI / 2, ry = 0) => b.add(mat, new THREE.TorusGeometry(r, t, 6, 18), x, y, z, rx, ry);
export const rope = (b, mat, a, c, sag, t = 0.035, n = 10) => {
  let prev = a;
  for (let i = 1; i <= n; i++) {
    const k = i / n, p = [a[0] + (c[0] - a[0]) * k, a[1] + (c[1] - a[1]) * k - Math.sin(k * Math.PI) * sag, a[2] + (c[2] - a[2]) * k];
    b.beam(mat, prev, p, t); prev = p;
  }
};

// ------------------------------------------------------------- petits objets (origine au sol)
export const PROPS = {
  tonneau(b) {
    lathe(b, 'boisSombre', [[0, 0], [0.3, 0], [0.38, 0.25], [0.4, 0.45], [0.38, 0.65], [0.3, 0.9], [0, 0.9]], 0, 0, 0);
    for (const [y, r] of [[0.12, 0.345], [0.3, 0.39], [0.6, 0.39], [0.78, 0.345]]) ring(b, 'fer', r, 0.018, 0, y, 0);
    b.collide(0.7, 0.9, 0.7, 0, 0.45, 0);
  },
  caisse(b, r) {
    const s = 0.55 + r() * 0.25;
    b.box('boisClair', s - 0.08, s - 0.08, s - 0.08, 0, s / 2, 0);
    for (const x of [-1, 1]) for (const z of [-1, 1]) b.box('bois', 0.07, s, 0.07, x * s / 2, s / 2, z * s / 2);
    for (const y of [0.035, s - 0.035]) for (const k of [-1, 1]) { b.box('bois', s, 0.07, 0.07, 0, y, k * s / 2); b.box('bois', 0.07, 0.07, s, k * s / 2, y, 0); }
    for (const k of [-1, 1]) b.beam('bois', [-s / 2, 0.06, k * s / 2], [s / 2, s - 0.06, k * s / 2], 0.05);
    b.collide(s, s, s, 0, s / 2, 0);
  },
  casier(b) {
    for (const x of [-0.4, 0, 0.4]) { ring(b, 'bois', 0.28, 0.022, x, 0.28, 0, 0, Math.PI / 2); b.box('bois', 0.05, 0.05, 0.6, x, 0.03, 0); }
    for (let i = 0; i < 7; i++) { const a = i / 6 * Math.PI; b.beam('corde', [-0.4, 0.28 + Math.sin(a) * 0.28, Math.cos(a) * 0.28], [0.4, 0.28 + Math.sin(a) * 0.28, Math.cos(a) * 0.28], 0.018); }
  },
  bouee(b) { ring(b, 'orange', 0.3, 0.09, 0, 0.1, 0); for (let i = 0; i < 4; i++) b.box('blanc', 0.12, 0.2, 0.2, Math.cos(i * 1.571) * 0.3, 0.1, Math.sin(i * 1.571) * 0.3, -i * 1.571); },
  cordage(b) { for (let i = 0; i < 5; i++) ring(b, 'corde', 0.3 - i * 0.012, 0.035, 0, 0.04 + i * 0.055, 0); },
  seau(b) { lathe(b, 'metal', [[0, 0], [0.13, 0], [0.18, 0.3], [0.165, 0.3], [0.12, 0.03]], 0, 0, 0); ring(b, 'fer', 0.17, 0.008, 0, 0.32, 0, 0.5); },
  pot(b, r) {
    lathe(b, 'terre', [[0, 0], [0.16, 0], [0.24, 0.36], [0.27, 0.36], [0.27, 0.42], [0.2, 0.42]], 0, 0, 0);
    for (let i = 0; i < 14; i++) ball(b, 'vert', 0.09 + r() * 0.05, (r() - 0.5) * 0.3, 0.46 + r() * 0.18, (r() - 0.5) * 0.3, 6);
    const c = ['fruitRouge', 'jaune', 'blanc', 'orange', 'murLavande'][r() * 5 | 0];
    for (let i = 0; i < 16; i++) ball(b, c, 0.035, (r() - 0.5) * 0.45, 0.58 + r() * 0.16, (r() - 0.5) * 0.45, 5);
  },
  banc(b) {
    for (const x of [-0.75, 0.75]) { b.box('fer', 0.07, 0.45, 0.45, x, 0.22, 0); b.box('fer', 0.07, 0.55, 0.07, x, 0.72, -0.22); }
    for (let i = 0; i < 3; i++) { b.box('boisClair', 1.75, 0.05, 0.13, 0, 0.47, -0.15 + i * 0.15); b.box('boisClair', 1.75, 0.11, 0.04, 0, 0.66 + i * 0.14, -0.24); }
    b.collide(1.75, 0.5, 0.5, 0, 0.25, 0);
  },
  table(b, r) {
    b.cyl('blanc', 0.45, 0.45, 0.04, 0, 0.74, 0, 20); b.cyl('fer', 0.035, 0.035, 0.72, 0, 0.37, 0, 8); b.cyl('fer', 0.25, 0.28, 0.04, 0, 0.02, 0, 14);
    for (const k of [-1, 1]) {
      b.box('bleu', 0.42, 0.05, 0.42, k * 0.78, 0.46, 0); b.box('bleu', 0.05, 0.5, 0.4, k * 0.98, 0.72, 0);
      for (const x of [-0.17, 0.17]) for (const z of [-0.17, 0.17]) b.box('fer', 0.035, 0.45, 0.035, k * 0.78 + x, 0.22, z);
      lathe(b, 'blanc', [[0, 0], [0.035, 0], [0.045, 0.09]], k * 0.2, 0.76, (r() - 0.5) * 0.3, 10);
    }
    b.cyl('fer', 0.025, 0.025, 1.7, 0, 1.55, 0, 6);
    b.add(r() < 0.5 ? 'toileRouge' : 'toileBleu', new THREE.ConeGeometry(1.35, 0.5, 10, 1, true), 0, 2.45, 0);
    b.collide(0.9, 0.8, 0.9, 0, 0.4, 0);
  },
  lampadaire(b) {
    b.cyl('fer', 0.11, 0.15, 0.4, 0, 0.2, 0, 10); b.cyl('fer', 0.05, 0.07, 3.1, 0, 1.9, 0, 10);
    for (const x of [-0.14, 0.14]) for (const z of [-0.14, 0.14]) b.box('fer', 0.025, 0.4, 0.025, x, 3.65, z);
    b.box('lampe', 0.22, 0.32, 0.22, 0, 3.65, 0); b.add('fer', new THREE.ConeGeometry(0.3, 0.22, 4), 0, 3.98, 0, 0, Math.PI / 4); ball(b, 'laiton', 0.05, 0, 4.12, 0);
    { const p = b.toWorld(0, 3.6, 0); addLamp(p.x, p.y, p.z, 0xffb060, 17, 15); }
    b.collide(0.25, 3, 0.25, 0, 1.5, 0);
  },
  velo(b) {
    for (const x of [-0.55, 0.55]) { ring(b, 'noir', 0.34, 0.03, x, 0.37, 0, 0); for (let i = 0; i < 6; i++) { const a = i * 0.524; b.beam('metal', [x - Math.cos(a) * 0.33, 0.37 - Math.sin(a) * 0.33, 0], [x + Math.cos(a) * 0.33, 0.37 + Math.sin(a) * 0.33, 0], 0.008); } }
    const F = [[-0.55, 0.37], [-0.12, 0.34], [-0.28, 0.82], [0.35, 0.8], [0.55, 0.37]];
    for (const [i, j] of [[0, 1], [0, 2], [1, 2], [1, 3], [2, 3], [3, 4]]) b.beam('bleu', [...F[i], 0], [...F[j], 0], 0.035);
    b.box('noir', 0.24, 0.06, 0.1, -0.3, 0.88, 0); b.beam('metal', [0.35, 0.8, 0], [0.32, 1.02, 0], 0.03); b.box('noir', 0.04, 0.04, 0.46, 0.32, 1.03, 0);
    b.box('boisClair', 0.3, 0.2, 0.28, 0.55, 0.85, 0);
  },
  charrette(b, r) {
    b.box('bois', 1.6, 0.08, 0.95, 0, 0.6, 0);
    for (const k of [-1, 1]) { b.box('bois', 1.6, 0.25, 0.05, 0, 0.76, k * 0.47); ring(b, 'boisSombre', 0.38, 0.05, -0.2, 0.42, k * 0.56, 0); for (let i = 0; i < 4; i++) b.beam('boisSombre', [-0.2 - Math.cos(i * 0.785) * 0.37, 0.42 - Math.sin(i * 0.785) * 0.37, k * 0.56], [-0.2 + Math.cos(i * 0.785) * 0.37, 0.42 + Math.sin(i * 0.785) * 0.37, k * 0.56], 0.04); b.beam('bois', [0.8, 0.62, k * 0.35], [1.5, 0.75, k * 0.35], 0.06); }
    for (let i = 0; i < 60; i++) ball(b, r() < 0.5 ? 'fruitOrange' : 'fruitVert', 0.09, (r() - 0.5) * 1.4, 0.72 + r() * 0.16, (r() - 0.5) * 0.75, 7);
    b.collide(1.7, 0.9, 1.1, 0, 0.45, 0);
  },
  etal(b, r, o = {}) {
    for (const x of [-1.2, 1.2]) for (const z of [-0.7, 0.7]) b.box('boisSombre', 0.09, z > 0 ? 2.15 : 2.5, 0.09, x, (z > 0 ? 2.15 : 2.5) / 2, z);
    b.box('bois', 2.5, 0.09, 1.3, 0, 0.9, 0); b.box('toileBlanche', 2.52, 0.6, 0.04, 0, 0.56, 0.66);
    const toile = o.toile ?? 'toileRouge';
    b.box(toile, 2.8, 0.04, 1.75, 0, 2.38, 0.02, 0, 0.22);
    for (let i = 0; i < 9; i++) b.add(i % 2 ? toile : 'toileBlanche', new THREE.CircleGeometry(0.155, 8, Math.PI, Math.PI), -1.245 + i * 0.311, 2.19, 0.875);
    const kinds = ['fruitRouge', 'fruitOrange', 'fruitVert', 'pain', 'poisson', 'jaune'];
    for (let c = 0; c < 3; c++) {
      const x = -0.8 + c * 0.8, k = kinds[r() * kinds.length | 0];
      b.box('boisClair', 0.72, 0.1, 0.95, x, 0.99, 0, 0, 0.12);
      for (let i = 0; i < 6; i++) for (let j = 0; j < 7; j++) {
        const px = x - 0.27 + i * 0.108, pz = -0.36 + j * 0.12;
        if (k === 'poisson' || k === 'pain') { if (i % 2) continue; const g = new THREE.SphereGeometry(0.07, 8, 6); g.scale(1, 0.55, 2.1); b.add(k, g, px, 1.09 - pz * 0.12, pz * 0.8, 0, r() * 0.4); }
        else ball(b, k, 0.058, px, 1.09 - pz * 0.12 + r() * 0.02, pz, 6);
      }
    }
    b.collide(2.5, 1.2, 1.3, 0, 0.6, 0);
  },
  puits(b) {
    lathe(b, 'pierre', [[0.75, 0], [0.75, 0.85], [0.9, 0.85], [0.9, 0.98], [0.6, 0.98], [0.6, 0.3]], 0, 0, 0, 16);
    for (const x of [-0.8, 0.8]) b.box('boisSombre', 0.12, 2.2, 0.12, x, 1.1, 0);
    for (const k of [-1, 1]) b.box('tuile', 2.1, 0.08, 0.85, 0, 2.3, k * 0.33, 0, k * 0.65);
    b.cyl('bois', 0.07, 0.07, 1.6, 0, 1.75, 0, 8, 0, Math.PI / 2); b.cyl('corde', 0.015, 0.015, 0.6, 0, 1.45, 0, 4); b.cyl('boisSombre', 0.14, 0.11, 0.22, 0, 1.08, 0, 10);
    b.collide(1.8, 1, 1.8, 0, 0.5, 0);
  },
};
export function prop(b, name, x, y, z, ry = 0, r = rng(Math.abs(x * 71 + z * 13) | 0), o) { b.push(x, y, z, ry); PROPS[name](b, r, o); b.pop(); }

// ------------------------------------------------------------- architecture
export function house(b, M, world, r, o) {
  const w = o.w, d = o.d ?? 7, floors = o.floors ?? 2, H = floors * 2.8, rise = d * 0.34, mur = o.mur, toit = r() < 0.75 ? 'tuile' : 'ardoise';
  const volet = ['bleu', 'vert', 'rouge', 'boisSombre'][r() * 4 | 0];
  b.box('pierre', w + 0.16, 0.5, d + 0.16, 0, 0.25, 0); b.box('pierre', w + 0.1, 1.8, d + 0.1, 0, -0.9, 0);
  const front = [{ x: o.shop ? -w * 0.28 : 0, w: 1.15, y0: 0, y1: 2.25, type: 'door', mat: volet }];
  const side = [], back = [];
  const win = (x, f, ww = 0.95) => ({ x, w: ww, y0: f * 2.8 + 0.95, y1: f * 2.8 + 2.25, type: 'window', glass: r() < 0.6 ? 'fenetre' : 'vitre' });
  if (o.shop) front.push(win(w * 0.18, 0, w * 0.4)); else for (const s of [-1, 1]) front.push(win(s * w * 0.31, 0));
  for (let f = 1; f < floors; f++) for (const s of [-1, 0, 1]) if (s || w > 8) front.push(win(s * w * 0.31, f));
  for (let f = 0; f < floors; f++) { for (const s of [-1, 1]) back.push(win(s * w * 0.27, f)); side.push(win(0, f)); }
  const opt = { y: 0, t: 0.22, frame: 'blanc' };
  wall(b, mur, 0, d / 2 - 0.11, 0, w, H, front, opt);
  wall(b, mur, 0, -d / 2 + 0.11, Math.PI, w, H, back, opt);
  wall(b, mur, w / 2 - 0.11, 0, Math.PI / 2, d - 0.44, H, side, opt);
  wall(b, mur, -w / 2 + 0.11, 0, -Math.PI / 2, d - 0.44, H, side, opt);
  b.box('noir', w - 0.7, H - 0.2, d - 0.7, 0, H / 2, 0);
  for (const x of [-1, 1]) for (const z of [-1, 1]) for (let i = 0; i < H / 0.42 - 1; i++) b.box('pierre', i % 2 ? 0.45 : 0.28, 0.3, i % 2 ? 0.28 : 0.45, x * (w / 2 - (i % 2 ? 0.2 : 0.11)), 0.66 + i * 0.42, z * (d / 2 - (i % 2 ? 0.11 : 0.2)));
  b.box('blanc', w + 0.2, 0.16, d + 0.2, 0, H - 0.04, 0);
  // volets, jardinières et balcon
  for (const f of front) if (f.type === 'window' && f.w < 1.5) {
    for (const s of [-1, 1]) { const x = f.x + s * (f.w / 2 + 0.31); b.box(volet, 0.42, f.y1 - f.y0, 0.05, x, (f.y0 + f.y1) / 2, d / 2 + 0.05); for (let i = 0; i < 6; i++) b.box('blanc', 0.34, 0.018, 0.02, x, f.y0 + 0.15 + i * 0.2, d / 2 + 0.085); }
    b.box('terre', f.w, 0.18, 0.24, f.x, f.y0 - 0.16, d / 2 + 0.17);
    const bloom = ['fruitRouge', 'orange', 'murRose', 'blanc'][r() * 4 | 0];
    for (let i = 0; i < 22; i++) ball(b, i % 3 ? 'vert' : bloom, 0.05 + r() * 0.04, f.x + (r() - 0.5) * f.w, f.y0 - 0.03 + r() * 0.08, d / 2 + 0.2 + r() * 0.08, 5);
  }
  if (floors > 1 && r() < 0.4 && !o.shop) {
    b.box('pierre', w * 0.5, 0.12, 0.8, 0, 2.8, d / 2 + 0.4);
    for (let i = 0; i <= 12; i++) b.box('fer', 0.03, 0.9, 0.03, -w * 0.25 + i * w / 24, 3.3, d / 2 + 0.76);
    b.box('fer', w * 0.5, 0.05, 0.07, 0, 3.76, d / 2 + 0.76);
  }
  gableRoof(b, toit, mur, w, d, H, rise, 0.45);
  const cx = (r() - 0.5) * w * 0.55, top = H + rise + 0.75;
  b.box('pierre', 0.65, rise + 0.7, 0.65, cx, H + (rise + 0.7) / 2, -d * 0.14);
  for (const s of [-0.15, 0.15]) b.cyl('terre', 0.09, 0.11, 0.3, cx + s, top + 0.12, -d * 0.14, 8);
  if (r() < 0.5) world.smoke.push(b.toWorld(cx, top + 0.3, -d * 0.14));
  for (const s of [-1, 1]) { b.cyl('fer', 0.05, 0.05, H, s * (w / 2 + 0.1), H / 2, d / 2 - 0.35, 6); b.box('fer', 0.1, 0.1, d + 0.9, s * (w / 2 + 0.48), H - 0.05, 0); }
  if (o.shop) {
    b.plane(signMat(M, o.shop), Math.min(w * 0.8, 5), 0.85, 0, 2.72, d / 2 + 0.13);
    for (let i = 0; i < 10; i++) b.box(i % 2 ? 'toileBlanche' : o.toile, w * 0.048, 0.05, 1.15, w * 0.18 - w * 0.216 + i * w * 0.048, 2.3, d / 2 + 0.56, 0, 0.35);
    prop(b, 'pot', -w * 0.45, 0, d / 2 + 0.45, 0, r); prop(b, 'caisse', w * 0.44, 0, d / 2 + 0.55, 0.3, r);
  } else {
    for (const s of [-1, 1]) prop(b, 'pot', s * 1.05, 0, d / 2 + 0.4, 0, r);
  }
  // lanterne de porte
  const dx = front[0].x + 0.85; b.box('fer', 0.05, 0.05, 0.25, dx, 2.3, d / 2 + 0.12); b.box('lampe', 0.14, 0.2, 0.14, dx, 2.15, d / 2 + 0.24); b.add('fer', new THREE.ConeGeometry(0.14, 0.1, 4), dx, 2.31, d / 2 + 0.24);
  { const p = b.toWorld(dx, 2.15, d / 2 + 0.55); addLamp(p.x, p.y, p.z, 0xffa050, 5, 8); }
  if (o.shop) { const p = b.toWorld(w * 0.18, 1.9, d / 2 + 0.9); addLamp(p.x, p.y, p.z, 0xffc080, 8, 9); }
}

export function church(b, world) {
  const W = 9, D = 15, H = 6;
  const win = x => ({ x, w: 1, y0: 1.8, y1: 4.4, type: 'window', glass: 'fenetre' });
  const opt = { y: 0, t: 0.4, frame: 'blanc' };
  b.box('pierre', W + 0.6, 1.6, D + 0.6, 0, -0.55, 0);
  wall(b, 'murBlanc', W / 2 - 0.2, 0, Math.PI / 2, D, H, [-4.5, 0, 4.5].map(win), opt);
  wall(b, 'murBlanc', -W / 2 + 0.2, 0, -Math.PI / 2, D, H, [-4.5, 0, 4.5].map(win), opt);
  wall(b, 'murBlanc', 0, -D / 2 + 0.2, Math.PI, W - 0.8, H, [win(0)], opt);
  wall(b, 'murBlanc', 0, D / 2 - 0.2, 0, W - 0.8, H, [{ x: 0, w: 2, y0: 0, y1: 3, type: 'door', mat: 'bleu' }], opt);
  b.box('noir', W - 1.4, H - 0.3, D - 1.4, 0, H / 2, 0);
  b.push(0, 0, 0, Math.PI / 2); gableRoof(b, 'ardoise', 'murBlanc', D, W, H, 3.4, 0.4); b.pop();
  const T = D / 2 + 1.5;
  b.solid('pierre', 4, 11, 4, -W / 2 - 1.8, 5.5, T - 4);
  for (const k of [[0, 2.05], [0, -2.05], [2.05, 0], [-2.05, 0]]) b.box('noir', k[1] ? 1 : 0.08, 1.7, k[1] ? 0.08 : 1, -W / 2 - 1.8 + k[0], 9.5, T - 4 + k[1]);
  b.add('ardoise', new THREE.ConeGeometry(3.1, 5.5, 4), -W / 2 - 1.8, 13.75, T - 4, 0, Math.PI / 4);
  b.box('laiton', 0.08, 1.1, 0.08, -W / 2 - 1.8, 16.9, T - 4); b.box('laiton', 0.55, 0.08, 0.08, -W / 2 - 1.8, 17.1, T - 4);
  lathe(b, 'laiton', [[0.55, 0], [0.4, 0.15], [0.3, 0.65], [0, 0.75]], -W / 2 - 1.8, 9, T - 4);
  ring(b, 'blanc', 0.9, 0.12, 0, H + 1.2, D / 2 + 0.05, 0);
  b.add('vitre', new THREE.CircleGeometry(0.85, 24), 0, H + 1.2, D / 2 + 0.06);
  for (let i = 0; i < 3; i++) b.slab('pierre', 3.6 - i * 0.4, 0.17, 0.5, 0, 0.5 - i * 0.17, D / 2 + 0.3 + i * 0.45);
}

export function lighthouse(b) {
  lathe(b, 'pierre', [[4.2, -1], [4.2, 0.4], [3.4, 0.6], [0, 0.6]], 0, 0, 0, 28);
  const bands = 6, h = 2.6;
  for (let i = 0; i < bands; i++) { const r0 = 2.8 - i * 0.17, r1 = r0 - 0.17; lathe(b, i % 2 ? 'rouge' : 'murBlanc', [[r0, 0], [r1, h]], 0, 0.6 + i * h, 0, 28); }
  const top = 0.6 + bands * h;
  b.cyl('fer', 2.5, 2.3, 0.3, 0, top + 0.15, 0, 28);
  for (let i = 0; i < 20; i++) b.box('fer', 0.06, 1, 0.06, Math.cos(i / 20 * 6.283) * 2.35, top + 0.8, Math.sin(i / 20 * 6.283) * 2.35);
  ring(b, 'fer', 2.35, 0.05, 0, top + 1.3, 0);
  b.cyl('lampe', 1.15, 1.15, 1.7, 0, top + 1.15, 0, 16);
  for (let i = 0; i < 8; i++) b.box('fer', 0.09, 1.8, 0.09, Math.cos(i * 0.785) * 1.2, top + 1.15, Math.sin(i * 0.785) * 1.2);
  lathe(b, 'rouge', [[1.6, 0], [1.3, 0.55], [0.4, 1.1], [0, 1.25]], 0, top + 2, 0, 20); ball(b, 'laiton', 0.22, 0, top + 3.4, 0);
  b.box('bleu', 1.1, 2.1, 0.3, 0, 1.65, 2.75); b.collide(5, 16, 5, 0, 8, 0);
  return top + 1.15;
}

export function fountain(b) {
  lathe(b, 'pierre', [[3.1, 0], [3.1, 0.6], [2.75, 0.6], [2.75, 0.2], [0, 0.2]], 0, 0, 0, 32);
  lathe(b, 'pierre', [[0.55, 0.2], [0.3, 0.5], [0.25, 1.5], [1.2, 1.75], [1.25, 1.9], [0.2, 1.85], [0.18, 2.5], [0.55, 2.65], [0.1, 2.7], [0, 3]], 0, 0, 0, 24);
  b.cyl('eau', 2.75, 2.75, 0.02, 0, 0.47, 0, 32); b.cyl('eau', 1.1, 1.1, 0.02, 0, 1.86, 0, 24);
  for (let i = 0; i < 6; i++) { const c = Math.cos(i * 1.047), s = Math.sin(i * 1.047); rope(b, 'eau', [c * 1.2, 1.88, s * 1.2], [c * 2.1, 0.5, s * 2.1], -0.35, 0.04, 8); }
  b.collide(5.6, 0.6, 5.6, 0, 0.3, 0);
}

export function boat(b, r, hull, sail) {
  b.add(hull, loft([[-2.4, 0.75, -0.25, 0.55, 3, 2], [-1, 1.05, -0.45, 0.55, 3, 2], [0.8, 0.95, -0.45, 0.6, 3, 2], [2, 0.5, -0.25, 0.7, 2, 2], [2.6, 0.02, 0.25, 0.82, 2, 2]], 24, { open: true, capEnd: false }), 0, 0, 0);
  b.box('boisClair', 1.7, 0.06, 3.6, 0, 0.3, -0.4);
  for (const s of [-1, 1]) { rope(b, 'blanc', [s * 0.77, 0.57, -2.4], [s * 1.07, 0.57, -1], 0, 0.1, 1); rope(b, 'blanc', [s * 1.07, 0.57, -1], [s * 0.97, 0.62, 0.8], 0, 0.1, 1); rope(b, 'blanc', [s * 0.97, 0.62, 0.8], [0, 0.84, 2.6], 0, 0.1, 1); }
  for (const z of [-1.4, 0.2]) b.box('bois', 1.85, 0.07, 0.3, 0, 0.5, z);
  if (sail) {
    b.cyl('boisClair', 0.05, 0.08, 5.4, 0, 3, 0.5, 8);
    b.cyl('boisClair', 0.045, 0.045, 2.6, 0, 1.45, -0.75, 8, Math.PI / 2);
    b.cyl(sail, 0.14, 0.14, 2.4, 0, 1.58, -0.75, 10, Math.PI / 2);
    b.beam('corde', [0, 5.7, 0.5], [0, 0.8, 2.55], 0.02); b.beam('corde', [0, 5.7, 0.5], [0, 0.6, -2.4], 0.02);
    b.box('rouge', 0.02, 0.22, 0.45, 0, 5.6, 0.25);
  } else {
    b.box('murBlanc', 1.15, 0.95, 1.1, 0, 0.8, -0.7); b.box('vitre', 1.18, 0.35, 1.13, 0, 1.02, -0.7); b.box('rouge', 1.35, 0.1, 1.35, 0, 1.32, -0.7);
    b.box('noir', 0.3, 0.5, 0.35, 0, 0.45, -2.45);
  }
  prop(b, 'cordage', 0.35, 0.33, 0.9, 0, r); prop(b, 'bouee', -0.3, 0.33, -1.85, 0, r);
}

/** Guirlande d'ampoules entre deux points. */
export function bulbs(b, a, c, sag = 0.9) {
  rope(b, 'fer', a, c, sag, 0.014, 20); const n = Math.round(Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]) / 0.62);
  for (let i = 1; i < n; i++) { const k = i / n, x = a[0] + (c[0] - a[0]) * k, y = a[1] + (c[1] - a[1]) * k - Math.sin(k * Math.PI) * sag, z = a[2] + (c[2] - a[2]) * k; b.cyl('fer', 0.02, 0.02, 0.06, x, y - 0.03, z, 5); ball(b, 'ampoule', 0.05, x, y - 0.1, z, 7); }
  for (const k of [0.25, 0.75]) addLamp(a[0] + (c[0] - a[0]) * k, a[1] + (c[1] - a[1]) * k - sag, a[2] + (c[2] - a[2]) * k, 0xffa248, 6, 9);
}
/** Aire d'hélicoptère : dalle, cercle, H, balises vertes et manche à air. */
export function helipad(b, M, r) {
  b.cyl('beton', r, r + 0.12, 0.6, 0, -0.3, 0, 48); b.floor(r * 1.6, r * 1.6, 0, 0, 0);
  const flat = (mat, geo, x = 0, z = 0) => b.add(mat, geo.rotateX(-Math.PI / 2), x, 0.012, z);
  flat('jaune', new THREE.RingGeometry(r - 0.55, r - 0.25, 64)); flat('blanc', new THREE.RingGeometry(3.1, 3.4, 56));
  for (const s of [-1, 1]) flat('blanc', new THREE.PlaneGeometry(0.5, 3.2), s * 1); flat('blanc', new THREE.PlaneGeometry(1.6, 0.5));
  for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, x = Math.cos(a) * (r - 0.1), z = Math.sin(a) * (r - 0.1); b.cyl('fer', 0.11, 0.13, 0.1, x, 0.05, z, 10); ball(b, 'balise', 0.08, x, 0.12, z); if (i % 3 === 0) { const p = b.toWorld(x, 0.5, z); addLamp(p.x, p.y, p.z, 0x40ff80, 1.6, 6); } }
  b.push(r + 1.5, 0, -r * 0.55); b.cyl('blanc', 0.05, 0.07, 4.6, 0, 2, 0, 8); for (let i = 0; i < 5; i++) b.add(i % 2 ? 'toileBlanche' : 'orange', new THREE.CylinderGeometry(0.3 - i * 0.035, 0.265 - i * 0.035, 0.46, 12, 1, true), 0.32 + i * 0.44, 4.15 - i * i * 0.035, 0, 0, 0, Math.PI / 2 - 0.1 - i * 0.05); b.pop();
}

/** Fil de fanions ou de linge entre deux points. */
export function garland(b, r, a, c, linen = false) {
  rope(b, 'corde', a, c, 0.45, 0.015, 14);
  const n = Math.round(Math.hypot(c[0] - a[0], c[2] - a[2]) / (linen ? 1 : 0.5)), ry = Math.atan2(-(c[2] - a[2]), c[0] - a[0]);
  for (let i = 1; i < n; i++) {
    const k = i / n, x = a[0] + (c[0] - a[0]) * k, y = a[1] + (c[1] - a[1]) * k - Math.sin(k * Math.PI) * 0.45, z = a[2] + (c[2] - a[2]) * k;
    const col = ['toileRouge', 'toileBleu', 'toileJaune', 'toileVert', 'toileBlanche'][r() * 5 | 0];
    if (linen) { const h = 0.5 + r() * 0.5; b.add(col, new THREE.PlaneGeometry(0.5 + r() * 0.3, h, 4, 4), x, y - h / 2, z, 0, ry); }
    else b.add(col, new THREE.CircleGeometry(0.2, 3, -Math.PI / 2, Math.PI * 2), x, y - 0.17, z, 0, ry);
  }
}
export const rounded = (w, h, d, r) => new RoundedBoxGeometry(w, h, d, 3, r);
