// Champ de distance vers le joueur, recalculé en continu : chaque mort descend la pente pour contourner murs et galeries.
// Un lieu à étages a plusieurs couches de cases superposées, reliées là où les hauteurs se touchent (escaliers).
export const CELL = 0.5; const LIM = 170, NONE = 65535, STEP = 0.42;
const DX = [1, -1, 0, 0, 1, 1, -1, -1], DZ = [0, 0, 1, -1, 1, -1, 1, -1], DC = [5, 5, 5, 5, 7, 7, 7, 7];
export class Nav {
  constructor(world) {
    const R = world.plan.WORLD; this.world = world; this.x0 = R.x0; this.z0 = R.z0; this.W = Math.ceil((R.x1 - R.x0) / CELL); this.H = Math.ceil((R.z1 - R.z0) / CELL); this.L = world.plan.layers || 1; this.n = this.W * this.H; const N = this.n * this.L;
    this.ok = new Uint8Array(N); this.lv = new Uint8Array(N); this.near = new Uint8Array(N); this.h = new Float32Array(N); this.e = new Uint8Array(N); this.d = new Uint16Array(N); this.q = Array.from({ length: 8 }, () => []);
  }
  /** Case sous le point ; y choisit l'étage le plus proche. */
  cell(x, z, y) {
    const a = Math.floor((x - this.x0) / CELL), b = Math.floor((z - this.z0) / CELL); if (a < 1 || b < 1 || a >= this.W - 1 || b >= this.H - 1) return -1; const i = b * this.W + a; if (this.L === 1 || y === undefined) return i;
    let best = i, bd = 1e9; for (let l = 0; l < this.L; l++) { const j = i + l * this.n; if (!this.lv[j]) continue; const d = Math.abs(this.h[j] - y); if (d < bd) { bd = d; best = j; } } return best;
  }
  center(i, o) { i %= this.n; o.x = this.x0 + (i % this.W + 0.5) * CELL; o.z = this.z0 + (Math.floor(i / this.W) + 0.5) * CELL; return o; }
  /** Voisine praticable dans la direction k, à l'étage que l'on peut atteindre d'un pas ; -1 sinon. */
  nb(i, k) { const j = i + DZ[k] * this.W + DX[k], h = this.h[i]; if (this.ok[j] && Math.abs(this.h[j] - h) <= STEP) return j; if (this.L > 1) for (let m = j % this.n; m < this.ok.length; m += this.n) if (this.ok[m] && Math.abs(this.h[m] - h) <= STEP) return m; return -1; }

  _col(a, b, p) {
    const w = this.world, x = this.x0 + (a + 0.5) * CELL, z = this.z0 + (b + 0.5) * CELL, i = b * this.W + a, ys = this.L === 1 ? [w.floor(x, z)] : w.levels(x, z);
    for (let l = 0; l < this.L; l++) { const j = i + l * this.n, y = ys[l]; this.lv[j] = y === undefined ? 0 : 1; if (y === undefined) { this.ok[j] = 0; continue; } p.x = x; p.z = z; w.push(p, 0.30, y, y + 1.6); this.h[j] = y; const m = Math.hypot(p.x - x, p.z - z); this.ok[j] = m < 0.16 ? 1 : 0; this.near[j] = m > 0.001 ? 1 : 0; }
  }
  // cloisons minces : elles passent entre deux centres de case, on coupe donc le passage lui-même (bit 1 : vers +x, bit 2 : vers +z)
  _edge(i, p) { this.e[i] = 0; if (!this.ok[i]) return; for (const [bit, k] of [[1, 0], [2, 2]]) { const j = this.nb(i, k); if (j < 0 || !(this.near[i] || this.near[j])) continue; this.center(i, p); const x = p.x += DX[k] * CELL / 2, z = p.z += DZ[k] * CELL / 2, y = Math.max(this.h[i], this.h[j]); this.world.push(p, 0.12, y, y + 1.6); if (Math.hypot(p.x - x, p.z - z) > 0.02) this.e[i] |= bit; } }
  /** Repère les cases praticables. */
  async bake(yieldFn) {
    const p = { x: 0, z: 0 }, on = this.world.plan.walkable; let t = performance.now();
    for (let b = 1; b < this.H - 1; b++) { for (let a = 1; a < this.W - 1; a++) if (on(this.x0 + (a + 0.5) * CELL, this.z0 + (b + 0.5) * CELL)) this._col(a, b, p); if (performance.now() - t > 30) { await yieldFn(); t = performance.now(); } }
    for (let l = 0; l < this.L; l++) for (let i = l * this.n + this.W; i < (l + 1) * this.n - this.W; i++) this._edge(i, p);
  }
  /** Recalcule un rectangle après l'ouverture ou la fermeture d'une porte. */
  patch(x0, z0, x1, z1) {
    const p = { x: 0, z: 0 }, on = this.world.plan.walkable, c = (v, o, m) => Math.max(1, Math.min(m - 2, Math.floor((v - o) / CELL))), a0 = c(x0, this.x0, this.W), a1 = c(x1, this.x0, this.W), b0 = c(z0, this.z0, this.H), b1 = c(z1, this.z0, this.H);
    for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) if (on(this.x0 + (a + 0.5) * CELL, this.z0 + (b + 0.5) * CELL)) this._col(a, b, p);
    for (let l = 0; l < this.L; l++) for (let b = Math.max(1, b0 - 1); b <= b1; b++) for (let a = Math.max(1, a0 - 1); a <= a1; a++) this._edge(l * this.n + b * this.W + a, p);
  }
  /** Voisine géométrique, praticable ou non. */
  raw(i, k) { if (this.L > 1) { const j = this.nb(i, k); if (j >= 0) return j; } return i + DZ[k] * this.W + DX[k]; }
  /** Vrai si une cloison sépare la case i de sa voisine k. */
  cut(i, k) {
    const e = this.e; if (k === 0) return e[i] & 1; if (k === 1) return e[this.raw(i, 1)] & 1; if (k === 2) return e[i] & 2; if (k === 3) return e[this.raw(i, 3)] & 2;
    const h = DX[k] > 0 ? 0 : 1, v = DZ[k] > 0 ? 2 : 3; return this.cut(i, h) || this.cut(i, v) || this.cut(this.raw(i, h), v) || this.cut(this.raw(i, v), h);
  }
  /** Propage depuis (x, z), par anneaux de coût croissant, jusqu'à lim / 2 mètres de marche. */
  update(x, z, lim = LIM, y) {
    const W = this.W; let s = this.cell(x, z, y); if (s < 0) return; if (!this.ok[s]) { let best = -1, bd = 99; for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) { const i = s + b * W + a, d = Math.hypot(a, b); if (this.ok[i] && d < bd && Math.abs(this.h[i] - this.h[s]) < 0.9) { bd = d; best = i; } } if (best < 0) return; s = best; }
    const D = this.d, Q = this.q; D.fill(NONE); for (const l of Q) l.length = 0; D[s] = 0; Q[0].push(s); let cost = 0, empty = 0;
    while (empty < 8 && cost < lim * 5) { const l = Q[cost & 7]; if (!l.length) { empty++; cost++; continue; } empty = 0; for (let n = 0; n < l.length; n++) { const i = l[n]; if (D[i] !== cost) continue; for (let k = 0; k < 8; k++) { const j = this.nb(i, k), c = cost + DC[k]; if (j < 0 || c >= D[j]) continue; if (k > 3 && (this.nb(i, DX[k] > 0 ? 0 : 1) < 0 || this.nb(i, DZ[k] > 0 ? 2 : 3) < 0)) continue; if (this.cut(i, k)) continue; D[j] = c; Q[c & 7].push(j); } } l.length = 0; cost++; }
  }
  dist(x, z, y) { const i = this.cell(x, z, y); return i < 0 || this.d[i] === NONE ? Infinity : this.d[i] * 0.1; }
  /** Direction de descente au point donné ; null si le joueur est hors d'atteinte. */
  dir(x, z, out, y) {
    const i = this.cell(x, z, y); if (i < 0) return null; let base = this.d[i]; if (base === NONE) { for (let k = 0; k < 8; k++) base = Math.min(base, this.d[i + DZ[k] * this.W + DX[k]]); if (base === NONE) return null; base++; }
    let gx = 0, gz = 0; for (let k = 0; k < 8; k++) { if (this.L > 1 && this.ok[i] && this.nb(i, k) < 0) continue; const j = this.raw(i, k), d = this.d[j]; if (d >= base) continue; if (k > 3 && (!this.ok[this.raw(i, DX[k] > 0 ? 0 : 1)] || !this.ok[this.raw(i, DZ[k] > 0 ? 2 : 3)])) continue; if (this.cut(i, k)) continue; const g = (base - d) / DC[k], w = g * g * g; gx += DX[k] * w / (k > 3 ? 1.414 : 1); gz += DZ[k] * w / (k > 3 ? 1.414 : 1); }
    const l = Math.hypot(gx, gz); if (l < 1e-6) return null; out.x = gx / l; out.z = gz / l; return out;
  }
  /** Case praticable au hasard dont la distance de marche au joueur est comprise entre a et b mètres. */
  pick(r, a, b, test, tries = 260) { const p = { x: 0, z: 0 }; for (let t = 0; t < tries; t++) { const A = r() * Math.PI * 2, q = a * 0.5 + r() * (b - a * 0.5), s = this.src || p, c = this.cell(s.x + Math.cos(A) * q, s.z + Math.sin(A) * q); if (c < 0) continue; const i = this.L > 1 ? c + Math.floor(r() * this.L) * this.n : c; if (!this.ok[i] || this.d[i] === NONE) continue; const d = this.d[i] * 0.1; if (d < a || d > b) continue; this.center(i, p); if (!test || test(p.x, p.z, this.h[i])) return { x: p.x, z: p.z, y: this.h[i], d }; } return null; }
}
