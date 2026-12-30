// Collision and walkable-surface registry with a uniform spatial hash.
import { heightAt, POOL, inRect } from './layout.js';

const CELL = 8;
const key = (i, j) => (i + 2048) * 4096 + (j + 2048);

export class World {
  constructor() {
    this.boxes = new Map(); this.floors = new Map();
    this.interactables = []; this.updaters = [];
  }
  _insert(map, o) {
    const c = Math.abs(Math.cos(o.ry)), s = Math.abs(Math.sin(o.ry));
    const ex = o.hw * c + o.hd * s, ez = o.hw * s + o.hd * c;
    for (let i = Math.floor((o.x - ex) / CELL); i <= Math.floor((o.x + ex) / CELL); i++)
      for (let j = Math.floor((o.z - ez) / CELL); j <= Math.floor((o.z + ez) / CELL); j++) {
        const k = key(i, j);
        if (!map.has(k)) map.set(k, []);
        map.get(k).push(o);
      }
    return o;
  }
  addBox(x, z, hw, hd, ry, y0, y1) { return this._insert(this.boxes, { x, z, hw, hd, ry, y0, y1, on: true }); }
  addFloor(x, z, hw, hd, ry, y) { return this._insert(this.floors, { x, z, hw, hd, ry, y }); }

  _local(o, x, z) {
    const c = Math.cos(o.ry), s = Math.sin(o.ry), dx = x - o.x, dz = z - o.z;
    return [dx * c - dz * s, dx * s + dz * c];
  }
  near(map, x, z) { return map.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) || []; }

  /** Highest walkable surface under a body whose feet are at y (allows 0.6 m steps). */
  groundAt(x, z, y = 1e4, step = 0.6) {
    let g = heightAt(x, z);
    for (const f of this.near(this.floors, x, z)) {
      if (f.y > y + step || f.y <= g) continue;
      const [lx, lz] = this._local(f, x, z);
      if (Math.abs(lx) <= f.hw && Math.abs(lz) <= f.hd) g = f.y;
    }
    return g;
  }

  /** Push a vertical capsule (radius r, from y to y+h) out of every box. Mutates p. */
  resolve(p, r, h = 1.8) {
    for (let iter = 0; iter < 2; iter++) {
      const seen = new Set();
      for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
        for (const b of this.near(this.boxes, p.x + ox * r, p.z + oz * r)) {
          if (!b.on || seen.has(b)) continue;
          seen.add(b);
          if (p.y + h < b.y0 || p.y + 0.45 > b.y1) continue;
          const [lx, lz] = this._local(b, p.x, p.z);
          const cx = Math.max(-b.hw, Math.min(b.hw, lx)), cz = Math.max(-b.hd, Math.min(b.hd, lz));
          let dx = lx - cx, dz = lz - cz;
          const d2 = dx * dx + dz * dz;
          if (d2 > r * r) continue;
          let px, pz;
          if (d2 > 1e-8) { const d = Math.sqrt(d2); px = dx / d * (r - d); pz = dz / d * (r - d); }
          else {
            const ex = b.hw - Math.abs(lx), ez = b.hd - Math.abs(lz);
            if (ex < ez) { px = (lx < 0 ? -1 : 1) * (ex + r); pz = 0; }
            else { px = 0; pz = (lz < 0 ? -1 : 1) * (ez + r); }
          }
          const c = Math.cos(b.ry), s = Math.sin(b.ry);
          p.x += px * c + pz * s; p.z += -px * s + pz * c;
        }
      }
    }
  }

  /** True if a point is inside a solid box (used for the camera). */
  blocked(x, y, z) {
    if (y < heightAt(x, z) + 0.25) return true;
    for (const b of this.near(this.boxes, x, z)) {
      if (!b.on || y < b.y0 - 0.15 || y > b.y1 + 0.15) continue;
      const [lx, lz] = this._local(b, x, z);
      if (Math.abs(lx) <= b.hw + 0.15 && Math.abs(lz) <= b.hd + 0.15) return true;
    }
    return false;
  }
  isPool(x, z) { return inRect(x, z, POOL); }
}
