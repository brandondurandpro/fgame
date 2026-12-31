// Collisions, hauteurs de marche et lancer de rayons sur les volumes simples du décor.
import * as THREE from 'three';
import { mineD, mineFloor, voidD, bluffFront, rockD, PLAN } from './layout.js';
import { clamp, sstep } from './util.js';

const CELL = 2, UP = 0.55;   // UP : hauteur de marche au-dessus des pieds encore considérée comme le sol
export class World {
  constructor(plan = PLAN) { this.plan = plan; this.x0 = plan.WORLD.x0; this.z0 = plan.WORLD.z0; this.W = Math.ceil((plan.WORLD.x1 - this.x0) / CELL); this.uses = []; this.solids = []; this.grid = new Map(); this.decks = []; this.deckGrid = new Map(); this.lamps = []; this.fires = []; this.items = []; this.updaters = []; this.stamp = 0; }
  _key(x, z) { return Math.floor((z - this.z0) / CELL) * this.W + Math.floor((x - this.x0) / CELL); }
  _put(grid, o, x, z, ex, ez) { for (let c = Math.floor((z - ez - this.z0) / CELL); c <= Math.floor((z + ez - this.z0) / CELL); c++) for (let a = Math.floor((x - ex - this.x0) / CELL); a <= Math.floor((x + ex - this.x0) / CELL); a++) { const k = c * this.W + a; let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(o); } }
  addBox(x, z, hx, hz, y0, y1, yaw = 0, o = {}) { const c = Math.cos(yaw), s = Math.sin(yaw), b = { x, z, hx, hz, y0, y1, c, s, mark: 0, mat: 'wood', ...o }; this.solids.push(b); this._put(this.grid, b, x, z, Math.abs(hx * c) + Math.abs(hz * s), Math.abs(hx * s) + Math.abs(hz * c)); return b; }
  addCyl(x, z, r, y0, y1, o = {}) { const b = { x, z, r, y0, y1, mark: 0, mat: 'wood', ...o }; this.solids.push(b); this._put(this.grid, b, x, z, r, r); return b; }
  /** Plancher. slab : épaisseur d'une dalle qui arrête balles et regards, sans gêner la marche. */
  addDeck(x, z, hx, hz, y, yaw = 0, { slab = 0, mat = 'bois' } = {}) { const c = Math.cos(yaw), s = Math.sin(yaw), b = { x, z, hx, hz, y, c, s, mat }; if (slab) b.box = this.addBox(x, z, hx, hz, y - slab, y - 0.004, yaw, { ghost: true, mat: { bois: 'wood', fer: 'metal', pierre: 'stone' }[mat] || 'dirt' }); this.decks.push(b); this._put(this.deckGrid, b, x, z, Math.abs(hx * c) + Math.abs(hz * s), Math.abs(hx * s) + Math.abs(hz * c)); return b; }
  remove(b) { b.off = true; }
  /** Hauteur du sol, des trottoirs de bois et des planchers. y : hauteur des pieds, pour ignorer les étages au-dessus. */
  floor(x, z, y) {
    const lim = y === undefined ? 1e9 : y + UP, l = this.deckGrid.get(this._key(x, z)); let h = this.bare(x, z);
    if (l) for (const d of l) { if (d.y <= h || d.y > lim) continue; const px = x - d.x, pz = z - d.z, a = px * d.c - pz * d.s, b = px * d.s + pz * d.c; if (Math.abs(a) <= d.hx && Math.abs(b) <= d.hz) { h = d.y; } }
    return h;
  }
  /** Tous les niveaux où l'on tient debout, du bas vers le haut. */
  levels(x, z) { const l = this.deckGrid.get(this._key(x, z)), H = [this.bare(x, z)]; if (l) for (const d of l) { const px = x - d.x, pz = z - d.z; if (Math.abs(px * d.c - pz * d.s) <= d.hx && Math.abs(px * d.s + pz * d.c) <= d.hz) H.push(d.y); } H.sort((a, b) => a - b); return H.filter((h, i) => i === H.length - 1 || H[i + 1] - h > 1.7); }
  /** Sol nu, sans plancher. */
  bare(x, z) { return this.plan.mine && x > 61 && (mineD(x, z) < 0.6 || x > 66) ? mineFloor(x, z) : this.plan.ground(x, z); }
  inMine(x, z) { return !!this.plan.mine && x > 62 && mineD(x, z) < 1.5; }
  /** Matière sous les pieds : terre, bois, pierre, fer. */
  stepMat(x, z, y) { if (this.plan.mine && x > 64) return 'pierre'; const f = this.floor(x, z, y); if (f - this.bare(x, z) < 0.08) return 'terre'; const l = this.deckGrid.get(this._key(x, z)); for (const d of l || []) if (d.y === f && d.mat !== 'bois') return d.mat; return 'bois'; }
  /** Repousse un cercle hors des obstacles. p : {x, z}, y0-y1 : tranche occupée. */
  push(p, r, y0, y1) {
    let hit = false;
    for (let pass = 0; pass < 3; pass++) {
      let moved = false; const st = ++this.stamp;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        const l = this.grid.get(this._key(p.x + dx * CELL, p.z + dz * CELL)); if (!l) continue;
        for (const b of l) {
          if (b.mark === st || b.off || b.ghost || b.y1 < y0 + 0.36 || b.y0 > y1) continue; b.mark = st;
          const px = p.x - b.x, pz = p.z - b.z;
          if (b.r !== undefined) { const d = Math.hypot(px, pz), m = b.r + r; if (d < m) { const k = d > 1e-5 ? (m - d) / d : 1; p.x += px * k; p.z += pz * k || (d > 1e-5 ? 0 : m); moved = true; } continue; }
          const a = px * b.c - pz * b.s, c = px * b.s + pz * b.c, qa = clamp(a, -b.hx, b.hx), qc = clamp(c, -b.hz, b.hz); let da = a - qa, dc = c - qc; const d2 = da * da + dc * dc; if (d2 >= r * r) continue;
          let ma, mc; if (d2 > 1e-9) { const d = Math.sqrt(d2), k = (r - d) / d; ma = da * k; mc = dc * k; } else { const ea = b.hx - Math.abs(a), ec = b.hz - Math.abs(c); if (ea < ec) { ma = Math.sign(a || 1) * (ea + r); mc = 0; } else { ma = 0; mc = Math.sign(c || 1) * (ec + r); } }
          p.x += ma * b.c + mc * b.s; p.z += -ma * b.s + mc * b.c; moved = true;
        }
      }
      // limites : falaise et galeries à l'est, désert ailleurs
      const E = this.plan.BOUNDS; if (this.plan.mine && p.x > 58) { const d = mineD(p.x, p.z), out = Math.max(p.x + r - (bluffFront(p.z) - 1.6), 0), m = d + r * 0.9 + 0.12; if (out > 0 && m > 0) { if (out < m && p.x < 64) { p.x -= out; } else { const e = 0.2, gx = mineD(p.x + e, p.z) - mineD(p.x - e, p.z), gz = mineD(p.x, p.z + e) - mineD(p.x, p.z - e), g = Math.hypot(gx, gz) || 1; p.x -= gx / g * m; p.z -= gz / g * m; } moved = true; } }
      else { const o = [p.x, p.z]; p.x = this.plan.mine ? Math.max(p.x, E.x0) : clamp(p.x, E.x0, E.x1); p.z = clamp(p.z, E.z0, E.z1); moved ||= o[0] !== p.x || o[1] !== p.z; }
      if (!moved) break; hit = true;
    }
    return hit;
  }
  /** Rayon contre le décor : { t, n, mat } ou null. */
  ray(o, d, max = 120) {
    let best = max, n = null, mat = 'dirt', obj = null; const seen = ++this.stamp, step = CELL * 0.5, len = Math.hypot(d.x, d.z) || 1e-6, end = Math.min(max, 160);
    for (let t = 0; t <= Math.min(end, best) + step; t += step / Math.max(len, 0.05)) {
      const x = o.x + d.x * t, z = o.z + d.z * t;
      for (let k = 0; k < 4; k++) { const l = this.grid.get(this._key(x + (k & 1 ? 0.9 : -0.9), z + (k & 2 ? 0.9 : -0.9))); if (l) for (const b of l) { if (b.mark === seen || b.off || b.thin) continue; b.mark = seen; const h = b.r !== undefined ? rayCyl(o, d, b) : rayBox(o, d, b); if (h && h.t < best && h.t > 0) { best = h.t; n = h.n; mat = b.mat; obj = b; } } }
      if (len < 0.05) break;
    }
    // sol et roche : marche le long du rayon
    const low = this.plan.layers > 1 ? (x, z) => this.bare(x, z) : (x, z) => this.floor(x, z);   // à étages, les dalles sont des volumes : seul le terrain se marche
    let prev = 0; for (let t = 0.1; t < best;) {
      const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t, mine = this.plan.mine && x > 60, h = mine && (x > 66 || voidD(x, y, z) < 1.5) ? Math.min(-rockD(x, y, z) * -0.8, 2) : y - low(x, z);
      if (h < 0.01) { let a = prev, b = t; for (let i = 0; i < 9; i++) { const m = (a + b) / 2, X = o.x + d.x * m, Y = o.y + d.y * m, Z = o.z + d.z * m, q = mine && (X > 66 || voidD(X, Y, Z) < 1.5) ? rockD(X, Y, Z) : Y - low(X, Z); if (q < 0.0) b = m; else a = m; } best = b; obj = null; const X = o.x + d.x * b, Y = o.y + d.y * b, Z = o.z + d.z * b;
        if (mine && X > 63) { const e = 0.08; n = new THREE.Vector3(rockD(X + e, Y, Z) - rockD(X - e, Y, Z), rockD(X, Y + e, Z) - rockD(X, Y - e, Z), rockD(X, Y, Z + e) - rockD(X, Y, Z - e)).normalize(); mat = 'stone'; } else { const e = 0.15; n = new THREE.Vector3(low(X - e, Z) - low(X + e, Z), 2 * e, low(X, Z - e) - low(X, Z + e)).normalize(); if (n.y < 0.4) n.set(0, 1, 0); mat = low(X, Z) - this.bare(X, Z) > 0.1 && X < 62 ? 'wood' : 'dirt'; } break; }
      prev = t; t += clamp(mine ? h * 0.55 : h * 0.7, 0.05, 2.5);
    }
    return n ? { t: best, n, mat, obj, p: new THREE.Vector3(o.x + d.x * best, o.y + d.y * best, o.z + d.z * best) } : null;
  }
  /** Vue dégagée entre deux points (murs seulement). body : les barreaux comptent aussi. */
  clear(ax, ay, az, bx, by, bz, body = false) { const d = { x: bx - ax, y: by - ay, z: bz - az }, L = Math.hypot(d.x, d.y, d.z) || 1e-6, seen = ++this.stamp; for (let t = 0; t <= L; t += 1) { const l = this.grid.get(this._key(ax + d.x * t / L, az + d.z * t / L)); if (l) for (const b of l) { if (b.mark === seen || b.off || (b.y1 - b.y0 < 1 && !b.ghost) || (b.bars && !body)) continue; b.mark = seen; const h = b.r !== undefined ? rayCyl({ x: ax, y: ay, z: az }, d, b) : rayBox({ x: ax, y: ay, z: az }, d, b); if (h && h.t > 0 && h.t < 1) return false; } if (this.plan.mine && ax + d.x * t / L > 64 && mineD(ax + d.x * t / L, az + d.z * t / L) > 0.2) return false; } return true; }
}
function rayBox(o, d, b) {
  const px = o.x - b.x, pz = o.z - b.z, O = [px * b.c - pz * b.s, o.y - (b.y0 + b.y1) / 2, px * b.s + pz * b.c], D = [d.x * b.c - d.z * b.s, d.y, d.x * b.s + d.z * b.c], H = [b.hx, (b.y1 - b.y0) / 2, b.hz]; let t0 = -1e9, t1 = 1e9, ax = 0, sg = 1;
  for (let i = 0; i < 3; i++) { if (Math.abs(D[i]) < 1e-9) { if (Math.abs(O[i]) > H[i]) return null; continue; } const a = (-H[i] - O[i]) / D[i], c = (H[i] - O[i]) / D[i], lo = Math.min(a, c), hi = Math.max(a, c); if (lo > t0) { t0 = lo; ax = i; sg = -Math.sign(D[i]); } t1 = Math.min(t1, hi); if (t0 > t1) return null; }
  if (t0 <= 0) return null; const n = ax === 1 ? new THREE.Vector3(0, sg, 0) : ax === 0 ? new THREE.Vector3(sg * b.c, 0, -sg * b.s) : new THREE.Vector3(sg * b.s, 0, sg * b.c); return { t: t0, n };
}
function rayCyl(o, d, b) { const px = o.x - b.x, pz = o.z - b.z, A = d.x * d.x + d.z * d.z, B = px * d.x + pz * d.z, C = px * px + pz * pz - b.r * b.r; if (A < 1e-9) return null; const D = B * B - A * C; if (D < 0) return null; const t = (-B - Math.sqrt(D)) / A, y = o.y + d.y * t; if (t <= 0 || y < b.y0 || y > b.y1) return null; return { t, n: new THREE.Vector3((px + d.x * t) / b.r, 0, (pz + d.z * t) / b.r) }; }
void sstep;
