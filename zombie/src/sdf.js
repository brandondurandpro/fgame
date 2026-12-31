// Sculpture par champs de distance : primitives, unions lissées, puis maillage « surface nets ». Sans dépendance (tourne dans un worker).
import { clamp } from './util.js';

/** Capsule conique de a vers b, rayons r0 → r1. */
export function cap(a, b, r0, r1 = r0, k = 0.012, o = {}) {
  const ax = a[0], ay = a[1], az = a[2], ux = b[0] - ax, uy = b[1] - ay, uz = b[2] - az, l2 = ux * ux + uy * uy + uz * uz || 1e-9, m = Math.max(r0, r1);
  return { k, ...o, lo: [Math.min(ax, b[0]) - m, Math.min(ay, b[1]) - m, Math.min(az, b[2]) - m], hi: [Math.max(ax, b[0]) + m, Math.max(ay, b[1]) + m, Math.max(az, b[2]) + m],
    d(x, y, z) { const px = x - ax, py = y - ay, pz = z - az; let t = (px * ux + py * uy + pz * uz) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t; const dx = px - ux * t, dy = py - uy * t, dz = pz - uz * t; return Math.sqrt(dx * dx + dy * dy + dz * dz) - r0 - (r1 - r0) * t; } };
}
export function ell(c, r, k = 0.012, o = {}) {
  const [cx, cy, cz] = c, ix = 1 / r[0], iy = 1 / r[1], iz = 1 / r[2], mr = Math.min(...r);
  return { k, ...o, lo: [cx - r[0], cy - r[1], cz - r[2]], hi: [cx + r[0], cy + r[1], cz + r[2]],
    d(x, y, z) { const px = (x - cx) * ix, py = (y - cy) * iy, pz = (z - cz) * iz, k0 = Math.sqrt(px * px + py * py + pz * pz), qx = px * ix, qy = py * iy, qz = pz * iz, k1 = Math.sqrt(qx * qx + qy * qy + qz * qz); return k1 > 1e-9 ? k0 * (k0 - 1) / k1 : -mr; } };
}
/** Boîte arrondie orientée (axes = 3 vecteurs unitaires). */
export function box(c, h, r = 0.004, k = 0.004, axes = null, o = {}) {
  const [cx, cy, cz] = c, m = Math.hypot(...h) + r, A = axes;
  return { k, ...o, lo: [cx - m, cy - m, cz - m], hi: [cx + m, cy + m, cz + m],
    d(x, y, z) { let px = x - cx, py = y - cy, pz = z - cz; if (A) { const a = px * A[0][0] + py * A[0][1] + pz * A[0][2], b = px * A[1][0] + py * A[1][1] + pz * A[1][2], d = px * A[2][0] + py * A[2][1] + pz * A[2][2]; px = a; py = b; pz = d; }
      const qx = Math.abs(px) - h[0] + r, qy = Math.abs(py) - h[1] + r, qz = Math.abs(pz) - h[2] + r, ox = Math.max(qx, 0), oy = Math.max(qy, 0), oz = Math.max(qz, 0); return Math.sqrt(ox * ox + oy * oy + oz * oz) + Math.min(Math.max(qx, qy, qz), 0) - r; } };
}
export const cut = p => ({ ...p, cut: true });
export const smin = (a, b, k) => { const h = k - Math.abs(a - b); return h <= 0 ? (a < b ? a : b) : (a < b ? a : b) - h * h / (4 * k); };
export const smax = (a, b, k) => -smin(-a, -b, k);

/** Suite ordonnée de primitives ; `prepare` ne garde que celles proches du bloc courant. */
export class Field {
  constructor(prims) { this.prims = prims; this.act = prims; this.lo = [1e9, 1e9, 1e9]; this.hi = [-1e9, -1e9, -1e9]; for (const p of prims) if (!p.cut) for (let i = 0; i < 3; i++) { this.lo[i] = Math.min(this.lo[i], p.lo[i]); this.hi[i] = Math.max(this.hi[i], p.hi[i]); } }
  prepare(x, y, z, r) { this.act = this.prims.filter(p => { const m = r + p.k; return x > p.lo[0] - m && x < p.hi[0] + m && y > p.lo[1] - m && y < p.hi[1] + m && z > p.lo[2] - m && z < p.hi[2] + m; }); return this.act.length; }
  d(x, y, z) { let d = 1; const a = this.act; for (let i = 0; i < a.length; i++) { const p = a[i], v = p.d(x, y, z); d = p.cut ? -smin(-d, v, p.k) : smin(d, v, p.k); } return d; }
}

const EDGES = [0, 1, 2, 3, 4, 5, 6, 7, 0, 2, 1, 3, 4, 6, 5, 7, 0, 4, 1, 5, 2, 6, 3, 7];
/**
 * Maille la surface d = 0. `model` : { lo, hi, d(x,y,z), prepare?(x,y,z,r), attrs?: {nom: taille}, attr?(p, n, write) }.
 * Seuls les blocs traversés par la surface sont évalués. Les surfaces restent ouvertes au bord de la boîte.
 */
export function mesh(model, cell, { lip = 1.35, pad = 0.09 } = {}) {
  const { lo, hi } = model, B = 6, nx = Math.ceil((hi[0] - lo[0]) / cell) + 1, ny = Math.ceil((hi[1] - lo[1]) / cell) + 1, nz = Math.ceil((hi[2] - lo[2]) / cell) + 1;
  const F = new Float32Array(nx * ny * nz).fill(1), half = (B - 1) / 2 * cell, rad = half * 1.7321, reach = Math.max(pad, rad * lip * 1.5), done = [];
  for (let k = 0; k < ny; k += B) for (let j = 0; j < nz; j += B) for (let i = 0; i < nx; i += B) {
    const cx = lo[0] + i * cell + half, cy = lo[1] + k * cell + half, cz = lo[2] + j * cell + half; let v = 1;
    if (!model.prepare || model.prepare(cx, cy, cz, rad + reach)) v = model.d(cx, cy, cz);
    const near = Math.abs(v) < rad * lip + (model.slack ?? 0), i1 = Math.min(i + B, nx), j1 = Math.min(j + B, nz), k1 = Math.min(k + B, ny); if (near) done.push(i, j, k);
    for (let c = k; c < k1; c++) for (let b = j; b < j1; b++) { const row = (c * nz + b) * nx; if (near) for (let a = i; a < i1; a++) F[row + a] = model.d(lo[0] + a * cell, lo[1] + c * cell, lo[2] + b * cell); else if (v < 0) F.fill(v, row + i, row + i1); }
  }
  const id = new Int32Array(F.length).fill(-1), pos = [], nor = [], idx = [], c = new Float32Array(8), names = Object.entries(model.attrs ?? {}), extra = Object.fromEntries(names.map(([n]) => [n, []])), e = cell * 0.6, sx = nx, sz = nx * nz;
  for (let q = 0; q < done.length; q += 3) {
    const bi = done[q], bj = done[q + 1], bk = done[q + 2]; let ready = false;
    // chaque bloc traite aussi la rangée de cases qui le précède, pour couvrir les jointures
    for (let k = Math.max(0, bk - 1); k < Math.min(bk + B, ny - 1); k++) for (let j = Math.max(0, bj - 1); j < Math.min(bj + B, nz - 1); j++) for (let i = Math.max(0, bi - 1); i < Math.min(bi + B, nx - 1); i++) {
      const o = (k * nz + j) * nx + i; if (id[o] >= 0) continue; let mask = 0;
      for (let v = 0; v < 8; v++) { c[v] = F[o + (v & 1) + (v >> 1 & 1) * sx + (v >> 2) * sz]; if (c[v] < 0) mask |= 1 << v; }
      if (!mask || mask === 255) continue;
      let X = 0, Y = 0, Z = 0, m = 0;
      for (let t = 0; t < 24; t += 2) { const a = EDGES[t], b = EDGES[t + 1]; if ((c[a] < 0) === (c[b] < 0)) continue; const w = c[a] / (c[a] - c[b]); X += (a & 1) + ((b & 1) - (a & 1)) * w; Z += (a >> 1 & 1) + ((b >> 1 & 1) - (a >> 1 & 1)) * w; Y += (a >> 2) + ((b >> 2) - (a >> 2)) * w; m++; }
      if (!ready) { ready = true; model.prepare?.(lo[0] + bi * cell + half, lo[1] + bk * cell + half, lo[2] + bj * cell + half, rad + reach + cell * 2); }
      const x = lo[0] + (i + X / m) * cell, y = lo[1] + (k + Y / m) * cell, z = lo[2] + (j + Z / m) * cell;
      const f1 = model.d(x + e, y - e, z - e), f2 = model.d(x - e, y - e, z + e), f3 = model.d(x - e, y + e, z - e), f4 = model.d(x + e, y + e, z + e);
      let gx = f1 - f2 - f3 + f4, gy = -f1 - f2 + f3 + f4, gz = -f1 + f2 - f3 + f4; const l = Math.hypot(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l;
      id[o] = pos.length / 3; pos.push(x, y, z); nor.push(gx, gy, gz); model.attr?.(x, y, z, gx, gy, gz, extra);
    }
  }
  const quad = (a, b, c2, d, flip) => { if (a < 0 || b < 0 || c2 < 0 || d < 0) return; if (flip) idx.push(a, c2, b, a, d, c2); else idx.push(a, b, c2, a, c2, d); };
  for (let q = 0; q < done.length; q += 3) {
    const bi = done[q], bj = done[q + 1], bk = done[q + 2];
    for (let k = Math.max(1, bk - 0); k < Math.min(bk + B, ny - 1); k++) for (let j = Math.max(1, bj); j < Math.min(bj + B, nz - 1); j++) for (let i = Math.max(1, bi); i < Math.min(bi + B, nx - 1); i++) {
      const o = (k * nz + j) * nx + i, s = F[o] < 0;
      if (s !== F[o + 1] < 0) quad(id[o - sx - sz], id[o - sz], id[o], id[o - sx], s);
      if (s !== F[o + sx] < 0) quad(id[o - 1 - sz], id[o - 1], id[o], id[o - sz], s);
      if (s !== F[o + sz] < 0) quad(id[o - 1 - sx], id[o - sx], id[o], id[o - 1], s);
    }
  }
  const out = { position: new Float32Array(pos), normal: new Float32Array(nor), index: new Uint32Array(idx) };
  for (const [n] of names) out[n] = new Float32Array(extra[n]);
  // sens des faces : vérifié une fois sur la première face non dégénérée, puis appliqué partout
  let score = 0; const P = out.position, N = out.normal, I = out.index;
  for (let t = 0; t < I.length && t < 900; t += 3) { const a = I[t] * 3, b = I[t + 1] * 3, d = I[t + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[d] - P[a], vy = P[d + 1] - P[a + 1], vz = P[d + 2] - P[a + 2]; score += Math.sign((uy * vz - uz * vy) * N[a] + (uz * vx - ux * vz) * N[a + 1] + (ux * vy - uy * vx) * N[a + 2]); }
  if (score < 0) for (let t = 0; t < I.length; t += 3) { const s = I[t + 1]; I[t + 1] = I[t + 2]; I[t + 2] = s; }
  return out;
}

/** Réunit plusieurs maillages portant les mêmes attributs. */
export function join(parts) {
  const out = {}, keys = Object.keys(parts[0]).filter(k => k !== 'index'), off = []; let n = 0, m = 0;
  for (const p of parts) { off.push(n); n += p.position.length / 3; m += p.index.length; }
  for (const k of keys) { const size = parts[0][k].length / (parts[0].position.length / 3) || 1, a = out[k] = new Float32Array(Math.round(n * size)); let o = 0; for (const p of parts) { a.set(p[k], o); o += p[k].length; } }
  out.index = new Uint32Array(m); let o = 0; parts.forEach((p, i) => { for (let t = 0; t < p.index.length; t++) out.index[o + t] = p.index[t] + off[i]; o += p.index.length; });
  return out;
}
