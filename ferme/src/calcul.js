// Calculs purs, sans dépendance : servent aussi dans les workers.
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const doux = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const suite = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);

export function hasard(graine) {
  let a = graine * 2654435761 >>> 0;
  const r = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  r.entre = (x, y) => x + (y - x) * r();
  r.pm = x => (r() * 2 - 1) * x;
  r.choix = l => l[Math.floor(r() * l.length)];
  return r;
}

const H = (x, y, z) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647 ^ 0x5bd1e995) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
/** Bruit de valeur 3D lissé, entre 0 et 1. */
export function bruit(x, y = 0, z = 0) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), q = t => t * t * t * (t * (t * 6 - 15) + 10), u = q(x - i), v = q(y - j), w = q(z - k);
  const c = (a, b) => lerp(H(i, j + a, k + b), H(i + 1, j + a, k + b), u);
  return lerp(lerp(c(0, 0), c(1, 0), v), lerp(c(0, 1), c(1, 1), v), w);
}
export function fbm(x, y = 0, z = 0, octaves = 4) {
  let s = 0, a = 0.5, n = 0;
  for (let o = 0; o < octaves; o++) { s += a * bruit(x, y, z); n += a; a *= 0.5; x = x * 2.03 + 17.1; y = y * 2.03 + 5.3; z = z * 2.03 + 9.7; }
  return s / n;
}

