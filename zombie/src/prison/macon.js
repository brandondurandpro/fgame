// Outils de maçonnerie : murs percés dont l'appareil suit les coordonnées du lieu, blocs, dalles d'étage, garde-corps, escaliers.
import { mat } from '../builder.js';

const IRON = [0.42, 0.40, 0.38];
/** Quadrilatère texturé en coordonnées locales. */
function quad(B, name, P, N, uv, c) { const b = B.bucket(name), a = P.map((p, i) => B.vert(b, B.frame, ...p, ...N, uv[i][0], uv[i][1], c)); b.i.push(a[0], a[1], a[2], a[0], a[2], a[3]); }
const me = (B, n) => B.M[n]?.userData.metres || 1;
const faceZ = (B, n, x0, x1, y0, y1, z, s, c) => { const m = me(B, n), P = s > 0 ? [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]] : [[x1, y0, z], [x0, y0, z], [x0, y1, z], [x1, y1, z]]; quad(B, n, P, [0, 0, s], P.map(p => [p[0] / m, p[1] / m]), c); };
const faceX = (B, n, x, y0, y1, z0, z1, s, c) => { const m = me(B, n), P = s > 0 ? [[x, y0, z1], [x, y0, z0], [x, y1, z0], [x, y1, z1]] : [[x, y0, z0], [x, y0, z1], [x, y1, z1], [x, y1, z0]]; quad(B, n, P, [s, 0, 0], P.map(p => [p[2] / m + 0.37, p[1] / m]), c); };
const faceY = (B, n, x0, x1, y, z0, z1, s, c) => { const m = me(B, n), P = s > 0 ? [[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]] : [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]]; quad(B, n, P, [0, s, 0], P.map(p => [p[0] / m, p[2] / m]), c); };

/** Bloc plein. top, bottom : matières des faces horizontales. */
export function bloc(B, name, x0, x1, y0, y1, z0, z1, { c = [1, 1, 1], solid = true, top = name, bottom = null, sides = 'xXzZ', kind = 'stone' } = {}) {
  if (sides.includes('z')) faceZ(B, name, x0, x1, y0, y1, z0, -1, c); if (sides.includes('Z')) faceZ(B, name, x0, x1, y0, y1, z1, 1, c); if (sides.includes('x')) faceX(B, name, x0, y0, y1, z0, z1, -1, c); if (sides.includes('X')) faceX(B, name, x1, y0, y1, z0, z1, 1, c);
  if (top) faceY(B, top, x0, x1, y1, z0, z1, 1, c); if (bottom) faceY(B, bottom, x0, x1, y0, z0, z1, -1, c); if (solid) B.solid(x0, x1, y0, y1, z0, z1, { mat: kind }); return B;
}
/** Mur selon x, percé d'ouvertures [x0, x1, y0, y1]. front : face +z, back : face -z. */
export function mur(B, x0, x1, y0, y1, z0, z1, open = [], { front = 'ashlar', back = front, c = [1, 1, 1], cb = c, solid = true, ends = true, top = true, kind = 'stone', lisse = false } = {}) {
  const xs = [...new Set([x0, x1, ...open.flatMap(o => [Math.max(x0, o[0]), Math.min(x1, o[1])])])].sort((a, b) => a - b);
  for (let i = 0; i < xs.length - 1; i++) { const a = xs[i], b = xs[i + 1], m = (a + b) / 2; let sp = [[y0, y1]]; for (const o of open) if (m > o[0] && m < o[1]) sp = sp.flatMap(([s, e]) => o[3] <= s || o[2] >= e ? [[s, e]] : [[s, o[2]], [o[3], e]].filter(k => k[1] - k[0] > 0.01)); for (const [s, e] of sp) { faceZ(B, front, a, b, s, e, z1, 1, c); faceZ(B, back, a, b, s, e, z0, -1, cb); if (solid && !lisse) B.solid(a, b, s, e, z0, z1, { mat: kind }); } }
  if (solid && lisse) B.solid(x0, x1, y0, y1, z0, z1, { mat: kind });
  for (const [a, b, s, e] of open) { faceX(B, back, a, s, e, z0, z1, 1, cb); faceX(B, back, b, s, e, z0, z1, -1, cb); if (s > y0 + 0.01) faceY(B, back, a, b, s, z0, z1, 1, cb); if (e < y1 - 0.01) faceY(B, back, a, b, e, z0, z1, -1, cb); }
  if (ends) { faceX(B, front, x0, y0, y1, z0, z1, -1, c); faceX(B, front, x1, y0, y1, z0, z1, 1, c); } if (top) faceY(B, front, x0, x1, y1, z0, z1, 1, c); return B;
}
/** Mur selon z : même chose, tourné d'un quart de tour. front regarde +x. */
export function murZ(B, z0, z1, y0, y1, x0, x1, open = [], o) { B.at(mat(0, 0, 0, Math.PI / 2), () => mur(B, -z1, -z0, y0, y1, x0, x1, open.map(([a, b, s, e]) => [-b, -a, s, e]), o)); return B; }
/** Dalle d'étage : on marche dessus, elle arrête les balles. */
export function dalle(B, x0, x1, z0, z1, y, { t = 0.22, top = 'flags', under = 'plaster', edge = 'stone', c = [1, 1, 1], cu = [0.8, 0.78, 0.74], kind = 'pierre', bord = '' } = {}) {
  faceY(B, top, x0, x1, y, z0, z1, 1, c); faceY(B, under, x0, x1, y - t, z0, z1, -1, cu); if (bord.includes('z')) faceZ(B, edge, x0, x1, y - t, y, z0, -1, c); if (bord.includes('Z')) faceZ(B, edge, x0, x1, y - t, y, z1, 1, c); if (bord.includes('x')) faceX(B, edge, x0, y - t, y, z0, z1, -1, c); if (bord.includes('X')) faceX(B, edge, x1, y - t, y, z0, z1, 1, c);
  const p = B.point((x0 + x1) / 2, 0, (z0 + z1) / 2); B.world.addDeck(p.x, p.z, (x1 - x0) / 2, (z1 - z0) / 2, B.frame.elements[13] + y, B.yaw, { slab: t, mat: kind }); return B;
}
/** Garde-corps de fer entre deux points, à la hauteur y. */
export function rampe(B, x0, z0, x1, z1, y, { y1 = y, solid = true, h = 1.02 } = {}) {
  const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 1.2)), at = (t, k) => [x0 + (x1 - x0) * t, y + (y1 - y) * t + k, z0 + (z1 - z0) * t]; for (let i = 0; i <= n; i++) { const a = at(i / n, -0.05), b = at(i / n, h); B.tube('iron', a, b, 0.019, 0.017, 7, { c: IRON }); B.lathe('iron', mat(...b), [[0, -0.02], [0.030, 0.0], [0.030, 0.03], [0, 0.055]], 9, { c: IRON }); }
  for (const k of [0.38, 0.70, h - 0.01]) B.tube('iron', at(0, k), at(1, k), k > 0.9 ? 0.020 : 0.012, undefined, 7, { c: IRON });
  if (solid) { const p = B.point((x0 + x1) / 2, 0, (z0 + z1) / 2), lo = Math.min(y, y1), hi = Math.max(y, y1); B.world.addBox(p.x, p.z, L / 2 + 0.02, 0.04, B.frame.elements[13] + lo, B.frame.elements[13] + hi + 1.9, B.yaw + Math.atan2(-(z1 - z0), x1 - x0), { thin: true, bars: true, mat: 'metal' }); } return B;
}
/** Escalier de fer le long de z : de (y0, z0) à (y1, z1). */
export function escalier(B, x0, x1, y0, z0, y1, z1, n = 15) {
  const d = Math.sign(z1 - z0), run = Math.abs(z1 - z0) / n, h = (y1 - y0) / n, w = x1 - x0, xm = (x0 + x1) / 2;
  for (let i = 0; i < n; i++) { const y = y0 + (i + 1) * h, z = z0 + d * (i + 0.5) * run; B.box('iron', mat(xm, y - 0.015, z), w, 0.030, run + 0.03, { c: [0.52, 0.50, 0.47], bev: 0.005 }); B.box('iron', mat(xm, y - h / 2 - 0.01, z + d * run * 0.48), w, h * 0.7, 0.006, { c: [0.34, 0.32, 0.31], bev: 0 }); const p = B.point(xm, 0, z); B.world.addDeck(p.x, p.z, w / 2, run / 2 + 0.005, B.frame.elements[13] + y, B.yaw, { mat: 'fer' }); }
  for (const x of [x0, x1]) { B.beam('iron', [x, y0 + 0.02, z0 - d * 0.05], [x, y1 - 0.10, z1], 0.24, 0.035, { c: IRON }); rampe(B, x, z0, x, z1, y0 + h, { y1, solid: false }); const m = 4; for (let k = 0; k < m; k++) { const a = z0 + (z1 - z0) * k / m, b = z0 + (z1 - z0) * (k + 1) / m, lo = y0 + (y1 - y0) * k / m; B.solid(x - 0.04, x + 0.04, Math.max(y0, lo - 0.4), lo + (y1 - y0) / m + 1.5, Math.min(a, b), Math.max(a, b), { thin: true, bars: true, mat: 'metal' }); } } return B;
}
/** Barreaux verticaux entre x0 et x1, plan z. */
export function barreaux(B, x0, x1, y0, y1, z, { pas = 0.125, r = 0.0135, cadre = true, trav = [0.5] } = {}) { const n = Math.max(1, Math.round((x1 - x0) / pas)); for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n; B.tube('iron', [x, y0, z], [x, y1, z], r, r, 7, { c: IRON }); } if (cadre) for (const y of [y0 + 0.02, y1 - 0.02]) B.box('iron', mat((x0 + x1) / 2, y, z), x1 - x0 + 0.03, 0.05, 0.034, { c: IRON, bev: 0.004 }); for (const t of trav) B.box('iron', mat((x0 + x1) / 2, y0 + (y1 - y0) * t, z), x1 - x0 + 0.02, 0.045, 0.022, { c: IRON, bev: 0.003 }); return B; }
export { faceX, faceY, faceZ, IRON };
