// Collisions : boîtes orientées et sols praticables (l'île est assez petite pour une liste par cellule).
import { heightAt } from './layout.js';
const CELL = 8, key = (i, j) => (i + 512) * 1024 + j + 512;
export class World {
  constructor() { this.boxes = new Map(); this.floors = new Map(); this.interactables = []; this.updaters = []; this.smoke = []; }
  _add(map, o) {
    const c = Math.abs(Math.cos(o.ry)), s = Math.abs(Math.sin(o.ry)), ex = o.hw * c + o.hd * s, ez = o.hw * s + o.hd * c;
    for (let i = Math.floor((o.x - ex) / CELL); i <= Math.floor((o.x + ex) / CELL); i++)
      for (let j = Math.floor((o.z - ez) / CELL); j <= Math.floor((o.z + ez) / CELL); j++) (map.get(key(i, j)) ?? map.set(key(i, j), []).get(key(i, j))).push(o);
  }
  addBox(x, z, hw, hd, ry, y0, y1) { this._add(this.boxes, { x, z, hw, hd, ry, y0, y1 }); }
  addFloor(x, z, hw, hd, ry, y) { this._add(this.floors, { x, z, hw, hd, ry, y }); }
  near(map, x, z) { return map.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) || []; }
  local(o, x, z) { const c = Math.cos(o.ry), s = Math.sin(o.ry), dx = x - o.x, dz = z - o.z; return [dx * c - dz * s, dx * s + dz * c]; }
  groundAt(x, z, y = 1e4, step = 0.55) {
    let g = heightAt(x, z);
    for (const f of this.near(this.floors, x, z)) {
      if (f.y > y + step || f.y <= g) continue;
      const [a, b] = this.local(f, x, z);
      if (Math.abs(a) <= f.hw && Math.abs(b) <= f.hd) g = f.y;
    }
    return g;
  }
  resolve(p, r = 0.3, h = 1.7) {
    for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) for (const b of this.near(this.boxes, p.x + ox * r, p.z + oz * r)) {
      if (p.y + h < b.y0 || p.y + 0.45 > b.y1) continue;
      const [lx, lz] = this.local(b, p.x, p.z);
      let dx = lx - Math.max(-b.hw, Math.min(b.hw, lx)), dz = lz - Math.max(-b.hd, Math.min(b.hd, lz)), d = Math.hypot(dx, dz);
      if (d > r) continue;
      if (d > 1e-5) { dx *= (r - d) / d; dz *= (r - d) / d; }
      else if (b.hw - Math.abs(lx) < b.hd - Math.abs(lz)) { dx = Math.sign(lx || 1) * (b.hw - Math.abs(lx) + r); dz = 0; }
      else { dz = Math.sign(lz || 1) * (b.hd - Math.abs(lz) + r); dx = 0; }
      const c = Math.cos(b.ry), s = Math.sin(b.ry);
      p.x += dx * c + dz * s; p.z += -dx * s + dz * c;
    }
  }
  blocked(x, y, z) {
    if (y < heightAt(x, z) + 0.2) return true;
    return this.near(this.boxes, x, z).some(b => { if (y < b.y0 || y > b.y1) return false; const [a, c] = this.local(b, x, z); return Math.abs(a) < b.hw + 0.15 && Math.abs(c) < b.hd + 0.15; });
  }
}
