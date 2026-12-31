// Parois de la mine et falaise : le même champ de distance que les collisions, donc rien ne traverse.
import { mesh, Field, ell, box } from '../sdf.js';
import { rockD, voidD, groundH } from '../layout.js';
import { clamp, sstep, noise3, fbm3, rng } from '../util.js';

export function buildRock(b, cell) {
  const model = { lo: b.slice(0, 3), hi: b.slice(3), slack: 0.55, attrs: { color: 3 }, d: rockD,
    prepare(x, y, z, r) { return Math.abs(voidD(x, y, z)) < r + 1.4 || x < 84; },
    attr(x, y, z, nx, ny, nz, out) {
      let ao = 1; for (const [h, k] of [[0.25, 0.8], [0.7, 0.8], [1.5, 0.5]]) ao -= clamp((h - rockD(x + nx * h, y + ny * h, z + nz * h)) / h, 0, 1) * k * 0.42;
      out.color.push(sstep(-0.1, 0.9, voidD(x, y, z) + (x > 72 ? -2 : 0)), clamp(ao, 0.18, 1), 0); } };
  return mesh(model, cell, { lip: 1.7, pad: 0.6 });
}
export function buildBoulder(seed, cell = 0.045) {
  const r = rng(seed), f = new Field([ell([0, 0.34, 0], [0.55 + r() * 0.2, 0.42 + r() * 0.1, 0.45 + r() * 0.15], 0.1), ...Array.from({ length: 3 }, () => ell([r.range(-0.4, 0.4), r.range(0.1, 0.5), r.range(-0.3, 0.3)], [r.range(0.2, 0.4), r.range(0.2, 0.34), r.range(0.2, 0.35)], 0.12))]);
  const planes = Array.from({ length: 13 }, () => { const a = r() * 6.283, y = r.range(-0.5, 0.95), c = Math.sqrt(1 - y * y); return [Math.cos(a) * c, y, Math.sin(a) * c, r.range(0.36, 0.56)]; });
  const d = (x, y, z) => { let v = f.d(x, y, z); for (const p of planes) v = Math.max(v, x * p[0] + (y - 0.32) * p[1] + z * p[2] - p[3]); return v + (fbm3(x * 4 + seed, y * 6, z * 4, 4) - 0.5) * 0.16 - (1 - Math.abs(noise3(x * 5 + seed, y * 9, z * 5) * 2 - 1)) ** 4 * 0.035; };
  return mesh({ lo: [-1, -0.15, -1], hi: [1, 1.05, 1], slack: 0.06, attrs: { color: 3 }, d, attr(x, y, z, nx, ny, nz, out) { let ao = 1; for (const h of [0.05, 0.14]) ao -= clamp((h - d(x + nx * h, y + ny * h, z + nz * h)) / h, 0, 1) * 0.4; out.color.push(1, clamp(ao, 0.2, 1) * (0.55 + 0.45 * sstep(0, 0.3, y)), 0); } }, cell, { lip: 1.5 });
}
void groundH; void box; void noise3;
