// Champ de distance vers le joueur, recalculé en continu : chaque mort descend la pente pour contourner murs et galeries.
import { WORLD, mineD, BOUNDS } from './layout.js';

export const CELL = 0.5; const W = Math.ceil((WORLD.x1 - WORLD.x0) / CELL), H = Math.ceil((WORLD.z1 - WORLD.z0) / CELL), LIM = 170;
const DX = [1, -1, 0, 0, 1, 1, -1, -1], DZ = [0, 0, 1, -1, 1, -1, 1, -1], DC = [5, 5, 5, 5, 7, 7, 7, 7];
export class Nav {
  constructor(world) { this.world = world; this.ok = new Uint8Array(W * H); this.h = new Float32Array(W * H); this.e = new Uint8Array(W * H); this.d = new Uint16Array(W * H); this.q = Array.from({ length: 8 }, () => []); this.stampAt = -1; }
  cell(x, z) { const a = Math.floor((x - WORLD.x0) / CELL), b = Math.floor((z - WORLD.z0) / CELL); return a < 1 || b < 1 || a >= W - 1 || b >= H - 1 ? -1 : b * W + a; }
  center(i, o) { o.x = WORLD.x0 + (i % W + 0.5) * CELL; o.z = WORLD.z0 + (Math.floor(i / W) + 0.5) * CELL; return o; }
  /** Repère une fois pour toutes les cases praticables. */
  async bake(yieldFn) {
    const p = { x: 0, z: 0 }, near = new Uint8Array(W * H); let t = performance.now();
    for (let b = 1; b < H - 1; b++) { const z = WORLD.z0 + (b + 0.5) * CELL; if (z < -40 || z > 56) continue; for (let a = 1; a < W - 1; a++) { const x = WORLD.x0 + (a + 0.5) * CELL; if (x < BOUNDS.x0 || (x < 58 && (z < BOUNDS.z0 || z > BOUNDS.z1)) || (x > 62 && mineD(x, z) > 0)) continue; const i = b * W + a, y = this.world.floor(x, z); p.x = x; p.z = z; this.world.push(p, 0.30, y, y + 1.6); this.h[i] = y; const m = Math.hypot(p.x - x, p.z - z); this.ok[i] = m < 0.16 ? 1 : 0; near[i] = m > 0.001 ? 1 : 0; } if (performance.now() - t > 30) { await yieldFn(); t = performance.now(); } }
    // cloisons minces : elles passent entre deux centres de case, on coupe donc le passage lui-même (bit 1 : vers +x, bit 2 : vers +z)
    for (let i = W; i < W * (H - 1); i++) { if (!this.ok[i]) continue; for (const [bit, dx, dz] of [[1, 1, 0], [2, 0, 1]]) { const j = i + dx + dz * W; if (!this.ok[j] || !(near[i] || near[j])) continue; this.center(i, p); const x = p.x += dx * CELL / 2, z = p.z += dz * CELL / 2, y = Math.max(this.h[i], this.h[j]); this.world.push(p, 0.12, y, y + 1.6); if (Math.hypot(p.x - x, p.z - z) > 0.02) this.e[i] |= bit; } }
  }
  /** Vrai si une cloison sépare la case i de sa voisine k. */
  cut(i, k) {
    const e = this.e; if (k === 0) return e[i] & 1; if (k === 1) return e[i - 1] & 1; if (k === 2) return e[i] & 2; if (k === 3) return e[i - W] & 2;
    const h = DX[k] > 0 ? 0 : 1, v = DZ[k] > 0 ? 2 : 3; return this.cut(i, h) || this.cut(i, v) || this.cut(i + DX[k], v) || this.cut(i + DZ[k] * W, h);
  }
  /** Propage depuis (x, z), par anneaux de coût croissant, jusqu'à lim / 2 mètres de marche. */
  update(x, z, lim = LIM) {
    let s = this.cell(x, z); if (s < 0) return; if (!this.ok[s]) { let best = -1, bd = 99; for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) { const i = s + b * W + a, d = Math.hypot(a, b); if (this.ok[i] && d < bd) { bd = d; best = i; } } if (best < 0) return; s = best; }
    const D = this.d, Q = this.q; D.fill(65535); for (const l of Q) l.length = 0; D[s] = 0; Q[0].push(s); let cost = 0, empty = 0;
    while (empty < 8 && cost < lim * 5) { const l = Q[cost & 7]; if (!l.length) { empty++; cost++; continue; } empty = 0; for (let n = 0; n < l.length; n++) { const i = l[n]; if (D[i] !== cost) continue; for (let k = 0; k < 8; k++) { const j = i + DZ[k] * W + DX[k]; if (!this.ok[j] || Math.abs(this.h[j] - this.h[i]) > 0.42) continue; if (k > 3 && (!this.ok[i + DX[k]] || !this.ok[i + DZ[k] * W])) continue; const c = cost + DC[k]; if (c >= D[j] || this.cut(i, k)) continue; if (c < D[j]) { D[j] = c; Q[c & 7].push(j); } } } l.length = 0; cost++; }
  }
  dist(x, z) { const i = this.cell(x, z); return i < 0 || this.d[i] === 65535 ? Infinity : this.d[i] * 0.1; }
  /** Direction de descente au point donné ; null si le joueur est hors d'atteinte. */
  dir(x, z, out) {
    const i = this.cell(x, z); if (i < 0) return null; let base = this.d[i]; if (base === 65535) { for (let k = 0; k < 8; k++) base = Math.min(base, this.d[i + DZ[k] * W + DX[k]]); if (base === 65535) return null; base++; }
    let gx = 0, gz = 0; for (let k = 0; k < 8; k++) { const j = i + DZ[k] * W + DX[k], d = this.d[j]; if (d >= base) continue; if (k > 3 && (!this.ok[i + DX[k]] || !this.ok[i + DZ[k] * W])) continue; if (this.cut(i, k)) continue; const g = (base - d) / DC[k], w = g * g * g; gx += DX[k] * w / (k > 3 ? 1.414 : 1); gz += DZ[k] * w / (k > 3 ? 1.414 : 1); }
    const l = Math.hypot(gx, gz); if (l < 1e-6) return null; out.x = gx / l; out.z = gz / l; return out;
  }
  /** Case praticable au hasard dont la distance de marche au joueur est comprise entre a et b mètres. */
  pick(r, a, b, test, tries = 260) { const p = { x: 0, z: 0 }; for (let t = 0; t < tries; t++) { const A = r() * Math.PI * 2, q = a * 0.5 + r() * (b - a * 0.5), s = this.src || p, x = s.x + Math.cos(A) * q, z = s.z + Math.sin(A) * q, d = this.dist(x, z); if (d < a || d > b) continue; const i = this.cell(x, z); if (!this.ok[i]) continue; this.center(i, p); if (!test || test(p.x, p.z)) return { x: p.x, z: p.z, d }; } return null; }
}
