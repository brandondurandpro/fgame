// Plan du monde, partagé par la page et les workers : relief, ville, galeries. Sans dépendance à Three.js.
import { clamp, lerp, sstep, noise2, noise3, fbm2, fbm3, seg2 } from './util.js';

export const WORLD = { x0: -90, z0: -60, x1: 210, z1: 90 };
export const PORTAL = { x: 63, z: 4 };
/** Salles et galeries : [x, y du sol, z, rayon horizontal, hauteur]. */
export const NODES = {
  P: [56, 0, 4], A: [82, -0.9, 4], B: [95, -2.2, 8, 5.2, 4.4], C: [112, -4.8, 22], D: [128, -8, 19], X: [147, -11, 3, 13.5, 11], E: [105, -3.6, -9], F: [122, -7, -20, 7.0, 5.0],
  F2: [136, -9.4, -13], G: [121, -6.6, 39, 5.4, 4.2], G2: [139, -9.4, 31], Hh: [168, -14, -5], N: [187, -16, 5, 12.5, 9.5],
};
export const TUNNELS = [['P', 'A'], ['A', 'B'], ['B', 'C'], ['C', 'D'], ['D', 'X'], ['B', 'E'], ['E', 'F'], ['F', 'F2'], ['F2', 'X'], ['C', 'G'], ['G', 'G2'], ['G2', 'X'], ['X', 'Hh'], ['Hh', 'N']];
const SEG = TUNNELS.map(([a, b]) => { const A = NODES[a], B = NODES[b], L = Math.hypot(A[0] - B[0], A[2] - B[2]); return [...A.slice(0, 3), ...B.slice(0, 3), (A[3] || 0) / L, 1 - (B[3] || 0) / L]; }), ROOMS = Object.values(NODES).filter(n => n[3]);
/** Sol d'une galerie : la pente ne commence qu'au bord des salles, pour s'y raccorder sans marche. */
const segY = (s, t) => lerp(s[1], s[4], clamp((t - s[6]) / (s[7] - s[6]), 0, 1));
export const HALF = 1.75, TALL = 2.95;
export const NEST = [187, -13, 5, 30];

const smin = (a, b, k) => { const h = k - Math.abs(a - b); return h <= 0 ? Math.min(a, b) : Math.min(a, b) - h * h / (4 * k); };
const roomD = (r, x, z) => { const a = Math.atan2(z - r[2], x - r[0]); return Math.hypot(x - r[0], z - r[2]) - r[3] * (1 + 0.13 * Math.sin(a * 3 + r[0]) + 0.07 * Math.sin(a * 5 + r[2] * 2)); };
/** Distance signée, vue de dessus, au bord des galeries (négatif = à l'intérieur). */
export function mineD(x, z) {
  let d = 1e3; for (const s of SEG) d = smin(d, seg2(x, z, s[0], s[2], s[3], s[5])[0] - HALF, 1.2);
  for (const r of ROOMS) d = smin(d, roomD(r, x, z), 1.6); return d;
}
/** Altitude du sol des galeries, mélangée en douceur entre tronçons. */
export function mineFloor(x, z) {
  let w = 0, y = 0;
  for (const s of SEG) { const [d, t] = seg2(x, z, s[0], s[2], s[3], s[5]), k = 1 / Math.pow(Math.max(d - HALF * 0.6, 0) + 0.12, 3); w += k; y += k * segY(s, t); }
  for (const r of ROOMS) { const k = 1.5 / Math.pow(Math.max(roomD(r, x, z) + 1.4, 0) + 0.12, 3); w += k; y += k * r[1]; }
  y /= w; return y + (x > 62 ? (fbm2(x * 0.45, z * 0.45, 3) - 0.5) * 0.28 * sstep(62, 66, x) : 0);
}
/** Vide creusé dans la roche (négatif = air). */
export function voidD(x, y, z) {
  let d = 1e3;
  for (const s of SEG) { const [l, t] = seg2(x, z, s[0], s[2], s[3], s[5]), fy = segY(s, t), v = Math.abs(y - fy - 1.30) - 0.65, u = l - (HALF - 1.0); d = smin(d, Math.hypot(Math.max(u, 0), Math.max(v, 0)) + Math.min(Math.max(u, v), 0) - 1.0, 0.9); }
  for (const r of ROOMS) { const h = r[4], q = roomD(r, x, z) + r[3], v = (y - r[1] - h * 0.18) / (h * 0.82), k = Math.hypot(q / r[3], v); d = smin(d, (k - 1) * Math.min(r[3], h * 0.82) * 0.9, 1.4); }
  return d;
}
/** Avancée du pied de falaise. */
export const bluffFront = z => 64.5 + Math.pow(Math.abs(z - 4) / 24, 2) * 7 + (fbm2(z * 0.09, 3, 3) - 0.5) * 7 * sstep(4, 10, Math.abs(z - 4));
export const bluffTop = (x, z) => 12.5 + (fbm2(x * 0.03, z * 0.03, 4) - 0.5) * 9 + sstep(70, 130, x) * 9;
export function rockD(x, y, z) {
  const nz = fbm3(x * 0.5, y * 0.62, z * 0.5, 3) - 0.5, f1 = Math.abs(noise3(x * 0.93 + 7, y * 1.25, z * 0.93) * 2 - 1), f2 = Math.abs(noise3(x * 2.3, y * 2.9 + 5, z * 2.3) * 2 - 1);
  let v = voidD(x, y, z); if (v < 3) { const fl = mineFloor(x, z) + (f2 - 0.5) * 0.05; v += (nz * 0.95 - f1 * 0.24 - f2 * 0.12) * (x < 66 ? 0.35 : 1); v = Math.max(v, fl - y); }
  // falaise : bancs horizontaux en surplomb
  const band = Math.floor(y * 0.62 + nz), bz = noise3(band * 3.7, z * 0.10, 1) , fr = bluffFront(z) + y * 0.20 - (bz - 0.5) * 2.3 - nz * 1.7 - f1 * 0.35, bl = Math.max((fr - x) * 0.72, y - bluffTop(x, z) + 0.4 - nz * 1.2);
  return Math.max(bl, -v);
}

// ------------------------------------------------------------------ ville
/** Bâtiments : x0, x1, façade z, profondeur (signe = côté), porche. */
export const TOWN = {
  stable: { x0: -47, x1: -34, z: -9.5, d: -13, name: 'livery' }, smith: { x0: -31, x1: -23, z: -9.5, d: -8 }, saloon: { x0: -19, x1: -5, z: -9.5, d: -13, porch: 2.6 },
  under: { x0: -2, x1: 5.5, z: -9.5, d: -9, porch: 2.2 }, hotel: { x0: 9, x1: 22, z: -9.5, d: -12, porch: 2.6 }, ruin: { x0: 27, x1: 38, z: -9.5, d: -11 },
  church: { x0: -60, x1: -51, z: 15, d: 17 }, store: { x0: -33, x1: -22, z: 9.5, d: 11, porch: 2.4 }, bank: { x0: -18, x1: -8, z: 9.5, d: 10 }, sheriff: { x0: -4, x1: 6, z: 9.5, d: 10, porch: 2.4 },
  doctor: { x0: 10, x1: 17, z: 9.5, d: 9, porch: 2.2 }, assay: { x0: 23, x1: 33, z: 9.5, d: 10, porch: 2.4 },
};
/** Limites jouables dehors (rectangle adouci) ; à l'est, la falaise. */
export const BOUNDS = { x0: -72, x1: 61, z0: -27, z1: 34 };
export function groundH(x, z) {
  const inX = sstep(-78, -66, x), inZ = sstep(44, 32, z) * sstep(-40, -28, z), flat = inX * inZ, n = fbm2(x * 0.035 + 40, z * 0.035, 4) - 0.5;
  let y = lerp(n * 5.5 + (fbm2(x * 0.009, z * 0.009, 3) - 0.45) * 13 * sstep(60, 200, Math.hypot(x, z)), n * 0.5, flat);
  if (Math.abs(z) < 9 && x > -80 && x < 62) { const k = sstep(9, 5.5, Math.abs(z)) * flat; y = lerp(y, (noise2(x * 0.3, z * 0.3) - 0.5) * 0.07, k); for (const r of [-3.1, -1.55, 1.7, 3.2]) { const w = z - r - Math.sin(x * 0.05 + r) * 0.8; y -= Math.exp(-w * w / 0.035) * 0.055 * k; } }
  else if (flat > 0.5) y *= 0.6;
  const f = bluffFront(z), up = sstep(f + 3.0, f + 9, x); if (x > 58) y = lerp(y * sstep(66, 60, x), bluffTop(x, z), up);
  return y;
}
/** Le relief laisse un trou là où la falaise sculptée et les galeries prennent le relais. */
export const holeAt = (x, z) => x > 62.5 && x < 71.5 && Math.abs(z - PORTAL.z) < 3.4;
/** Ce que le moteur doit savoir du lieu : étendue, limites, relief, cases où l'on peut marcher. */
export const PLAN = { WORLD, BOUNDS, ground: groundH, mine: true, layers: 1, walkable: (x, z) => z >= -40 && z <= 56 && x >= BOUNDS.x0 && !(x < 58 && (z < BOUNDS.z0 || z > BOUNDS.z1)) && !(x > 62 && mineD(x, z) > 0) };
