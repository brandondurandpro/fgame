// Petites sculptures : mains gantées du joueur, lambeaux, crânes, cactus.
import { cap, ell, box, cut, Field, mesh, smax } from '../sdf.js';
import { rng, clamp, lerp, sstep, noise3, fbm3, TAU } from '../util.js';

const V = { add: (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], len: a => Math.hypot(...a), norm: a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]] };
/**
 * Mains gantées. Repère : paume vers +x (main droite, tenant un manche vertical), doigts vers -z, pouce en haut, poignet vers +z.
 * Les doigts s'enroulent autour d'un manche de rayon r ; `spread` ouvre la main.
 */
const POSES = {
  grip: { r: 0.0165, trigger: true, thumb: 'over' },      // crosse de revolver, index sur la détente
  wrist: { r: 0.0175, trigger: true, thumb: 'wrap' },     // poignée de fusil
  fore: { r: 0.0225, thumb: 'side', open: 0.06, arcs: [0.78, 1.42, 1.98] },         // main gauche sous le fût
  hold: { r: 0.0120, thumb: 'wrap' },                      // anse de lanterne, bâton de dynamite
  pinch: { r: 0.0060, thumb: 'pinch', open: 0.1 },         // cartouche entre les doigts
};
export function buildHand(name) {
  const o = POSES[name], P = [], R = o.r + 0.0098, open = o.open ?? 0;
  // le manche est l'axe y passant par l'origine ; la main l'entoure depuis -x
  const palm = [-(o.r + 0.017), 0, 0.022], ang = (a, y, q = R) => [-Math.cos(a) * q, y, -Math.sin(a) * q];
  P.push(ell([palm[0] - 0.002, -0.012, 0.030], [0.0175, 0.047, 0.036], 0.012), cap([palm[0] - 0.003, 0.026, 0.040], [palm[0] - 0.004, 0.030, -0.006], 0.0150, 0.0135, 0.012), cap([palm[0] - 0.003, -0.044, 0.036], [palm[0] - 0.003, -0.046, -0.002], 0.0135, 0.0120, 0.012), ell([-0.014 - o.r * 0.4, 0.016, 0.034 + o.r * 0.4], [0.017, 0.026, 0.020], 0.012));
  for (let i = 0; i < 4; i++) {
    const y = 0.031 - i * 0.0218, a0 = 0.30, r0 = 0.0102 - (i === 3 ? 0.0012 : 0), straight = i === 0 && o.trigger; let p = [palm[0] - 0.004 + (i === 3 ? 0.003 : 0), y, 0.000];
    if (straight) { const A = [-(o.r + 0.013), y + 0.010, -0.034], B = [-(o.r + 0.002), y + 0.012, -0.060], C = [0.004, y + 0.010, -0.072]; P.push(cap(p, A, 0.0108, 0.0100, 0.006), cap(A, B, 0.0100, 0.0092, 0.004), cap(B, C, 0.0090, 0.0082, 0.004), ell(A, [0.0108, 0.0108, 0.0108], 0.004)); continue; }
    const arcs = (o.arcs || [0.95, 1.85, 2.62]).map(a => (a0 + a) * (1 - open)); let last = p; arcs.forEach((a, j) => { const q = ang(a, y - j * 0.0012, R + open * 0.045 * (j + 1)); P.push(cap(last, q, r0 - j * 0.0007, r0 - (j + 1) * 0.0007, 0.005), ell(q, Array(3).fill(r0 + 0.0002 - j * 0.0009), 0.004)); last = q; });
  }
  const T = { over: [[-0.022, 0.030, 0.042], [-0.006, 0.050, 0.014], [0.008, 0.052, -0.012], [0.013, 0.050, -0.032]], wrap: [[-0.022, 0.024, 0.044], [0.000 + o.r * 0.3, 0.036, R * 0.95 + 0.002], [R * 0.98, 0.036, 0.004], [R * 0.80, 0.034, -0.022]], side: [[-0.022, 0.028, 0.040], [-0.002, 0.046, 0.026], [0.008, 0.050, 0.004], [0.012, 0.049, -0.019]], pinch: [[-0.022, 0.024, 0.040], [-0.006, 0.030, 0.022], [0.006, 0.028, 0.002], [0.009, 0.026, -0.016]] }[o.thumb];
  P.push(cap(T[0], T[1], 0.0150, 0.0122, 0.012), cap(T[1], T[2], 0.0118, 0.0106, 0.004), cap(T[2], T[3], 0.0106, 0.0086, 0.004), ell(T[2], [0.0114, 0.0114, 0.0114], 0.004));
  // poignet, manchette de cuir puis manche de cache-poussière
  const w0 = [palm[0] + 0.004, -0.010, 0.066], w1 = [palm[0] + 0.004, -0.026, 0.135], w2 = [palm[0] + 0.006, -0.070, 0.40];
  P.push(cap(V.add(w0, [0, 0, -0.02]), w1, 0.0265, 0.0275, 0.016));
  const glove = new Field(P), cuff = new Field([cap([w1[0], w1[1] + 0.004, w1[2] - 0.022], w1, 0.0335, 0.0365, 0.01)]), sleeve = new Field([cap(V.add(w1, [0, -0.002, 0.022]), w2, 0.046, 0.066, 0.01)]);
  let L = 0; const d = (x, y, z) => { const cr = Math.sin(z * 520 + Math.sin(y * 300) * 1.2) * 0.0005 * sstep(0.045, 0.0, Math.abs(z - 0.06)); let a = glove.d(x, y, z) + (noise3(x * 160, y * 160, z * 160) - 0.5) * 0.0014 - cr, L0 = 0;
    const c = smax(cuff.d(x, y, z), w1[2] - 0.026 - z, 0.002); if (c < a) { a = c; L0 = 1; } let s = sleeve.d(x, y, z); if (s < 0.03) { const t = (z - w1[2]) / 0.26; s -= (1 - Math.abs(noise3(x * 26, y * 26, z * 44) * 2 - 1)) * 0.009 + Math.sin(z * 118 + noise3(x * 30, y * 30, z * 9) * 7) * 0.0022 * (1 - t * 0.5); s = smax(s, w1[2] + 0.018 + (noise3(x * 60, y * 60, 2) - 0.5) * 0.006 - z, 0.004); if (s < a) { a = s; L0 = 2; } } L = L0; return a; };
  const model = { lo: [-0.13, -0.17, -0.10], hi: [0.075, 0.085, 0.40], attrs: { color: 3, aLayer: 1 }, slack: 0.012, d, attr(x, y, z, nx, ny, nz, out) { d(x - nx * 0.001, y - ny * 0.001, z - nz * 0.001); const l = L; let ao = 1; for (const [h, k] of [[0.004, 0.9], [0.012, 0.8], [0.026, 0.5]]) ao -= clamp((h - d(x + nx * h, y + ny * h, z + nz * h)) / h, 0, 1) * k * 0.42; ao = clamp(ao, 0.14, 1); const n = 0.75 + noise3(x * 40, y * 40, z * 40) * 0.5, wear = sstep(0.55, 0.9, noise3(x * 90, y * 90, z * 90)) * 0.25; const c = l === 2 ? [0.115, 0.088, 0.064] : l === 1 ? [0.16, 0.095, 0.052] : [0.205 + wear * 0.12, 0.122 + wear * 0.09, 0.064 + wear * 0.06]; out.color.push(...c.map(v => v * ao * n)); out.aLayer.push(l === 2 ? 1 : 0); } };
  return mesh(model, 0.0031, { lip: 1.6, pad: 0.04 });
}

/** Moignon : chair déchirée et os. */
export function buildGore(seed) {
  const r = rng(seed), P = [ell([0, 0, 0], [0.046, 0.030, 0.046], 0.02), cap([0, -0.03, 0], [0.006, 0.050, 0], 0.013, 0.012, 0.004), cap([0.006, 0.050, 0], [0.003, 0.066, 0.004], 0.012, 0.005, 0.003)]; for (let i = 0; i < 11; i++) { const a = r() * TAU, q = 0.028 + r() * 0.016; P.push(cap([Math.cos(a) * q, -0.01, Math.sin(a) * q], [Math.cos(a) * (q + 0.012), r.range(0.005, 0.045), Math.sin(a) * (q + 0.012)], 0.012, 0.004, 0.008)); }
  const f = new Field(P); return mesh({ lo: [-0.09, -0.06, -0.09], hi: [0.09, 0.09, 0.09], attrs: { color: 3 }, d: (x, y, z) => f.d(x, y, z) + (noise3(x * 90, y * 90, z * 90) - 0.5) * 0.007, attr(x, y, z, nx, ny, nz, out) { const b = Math.hypot(x - 0.004, z) < 0.017 && y > 0.018; out.color.push(...(b ? [0.42, 0.34, 0.24] : [0.13 + noise3(x * 70, y * 70, z * 70) * 0.10, 0.013, 0.010])); } }, 0.0045);
}
/** Crâne humain ou de bœuf longhorn. */
export function buildSkull(kind) {
  let P;
  if (kind === 'boeuf') { P = [ell([0, 0.05, -0.02], [0.105, 0.075, 0.12], 0.03), cap([0, 0.03, 0.05], [0, -0.02, 0.34], 0.075, 0.048, 0.04), ell([0, -0.02, 0.36], [0.060, 0.032, 0.05], 0.03)]; for (const s of [1, -1]) { P.push(cap([s * 0.08, 0.075, -0.05], [s * 0.16, 0.085, -0.055], 0.036, 0.034, 0.02), cut(ell([s * 0.088, 0.035, 0.065], [0.034, 0.030, 0.034], 0.008)), cut(ell([s * 0.026, 0.012, 0.345], [0.015, 0.024, 0.045], 0.006)), cap([s * 0.095, 0.03, 0.02], [s * 0.070, -0.01, 0.16], 0.018, 0.014, 0.015)); let p = [s * 0.16, 0.085, -0.055]; for (let i = 0; i < 7; i++) { const t = (i + 1) / 7, q = [s * (0.16 + 0.46 * Math.sin(t * 1.35)), 0.085 + 0.20 * t * t, -0.055 + 0.12 * Math.sin(t * 3)]; P.push(cap(p, q, 0.034 * (1 - t * 0.85) + 0.006, 0.034 * (1 - (t + 0.14) * 0.85) + 0.004, 0.006)); p = q; } } const f = new Field(P); return mesh({ lo: [-0.70, -0.12, -0.20], hi: [0.70, 0.36, 0.44], attrs: { color: 3 }, d: (x, y, z) => f.d(x, y, z) + (fbm3(x * 22, y * 22, z * 22, 2) - 0.5) * 0.008, attr(x, y, z, nx, ny, nz, out) { const h = Math.abs(x) > 0.15, n = 0.7 + noise3(x * 30, y * 30, z * 30) * 0.45; out.color.push(...(h ? lerp3([0.34, 0.27, 0.19], [0.07, 0.055, 0.045], sstep(0.2, 0.6, Math.abs(x))) : [0.55, 0.47, 0.36]).map(v => v * n)); } }, 0.010, { lip: 1.5 }); }
  P = [ell([0, 0.036, -0.014], [0.070, 0.079, 0.090], 0.02), ell([0, -0.012, 0.034], [0.050, 0.060, 0.052], 0.025), cap([-0.040, 0.018, 0.076], [0.040, 0.018, 0.076], 0.009, 0.009, 0.012), ell([0, -0.050, 0.066], [0.026, 0.020, 0.022], 0.012)]; for (const s of [1, -1]) P.push(cap([s * 0.058, -0.016, 0.045], [s * 0.066, -0.008, 0.0], 0.0065, 0.006, 0.006), cut(ell([s * 0.030, -0.002, 0.082], [0.019, 0.017, 0.030], 0.006)), cut(ell([s * 0.064, 0.012, 0.035], [0.014, 0.028, 0.028], 0.014)), cap([s * 0.054, -0.030, 0.0], [s * 0.040, -0.082, 0.028], 0.010, 0.010, 0.006), cap([s * 0.040, -0.082, 0.028], [s * 0.008, -0.092, 0.074], 0.010, 0.012, 0.008)); P.push(cut(ell([0, -0.022, 0.092], [0.010, 0.017, 0.020], 0.004)), cut(ell([0, -0.069, 0.060], [0.030, 0.0045, 0.040], 0.003)));
  const f = new Field(P); return mesh({ lo: [-0.10, -0.13, -0.13], hi: [0.10, 0.14, 0.13], attrs: { color: 3 }, d: (x, y, z) => f.d(x, y, z) + (noise3(x * 90, y * 90, z * 90) - 0.5) * 0.002, attr(x, y, z, nx, ny, nz, out) { let ao = 1; for (const h of [0.008, 0.022]) ao -= clamp((h - f.d(x + nx * h, y + ny * h, z + nz * h)) / h, 0, 1) * 0.42; const n = (0.7 + noise3(x * 40, y * 40, z * 40) * 0.45) * clamp(ao, 0.15, 1); out.color.push(0.52 * n, 0.43 * n, 0.31 * n); } }, 0.0048);
}
const lerp3 = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));

/** Figuier de Barbarie, cactus-baril, yucca sec (tige). Côtes et bourrelets modelés, épines ajoutées ailleurs. */
export function buildCactus(kind, seed) {
  const r = rng(seed), P = [], tint = [];
  if (kind === 'barrel') { const h = r.range(0.28, 0.5); return mesh({ lo: [-0.36, -0.06, -0.36], hi: [0.36, 0.75, 0.36], slack: 0.03, attrs: { color: 3 }, d: (x, y, z) => { const a = Math.atan2(z, x), q = Math.hypot(x, z), rr = 0.23 * Math.sqrt(Math.max(0.0, 1 - ((y - h * 0.5) / (h * 0.62)) ** 2)); return (q - rr - Math.abs(Math.sin(a * 11)) * 0.035 * rr * 4 + 0.02) * 0.62; }, attr(x, y, z, nx, ny, nz, out) { const a = Math.atan2(z, x), e = Math.abs(Math.sin(a * 11)), n = 0.7 + noise3(x * 20, y * 20, z * 20) * 0.5; out.color.push(lerp(0.10, 0.34, e * e * e) * n, lerp(0.12, 0.27, e * e * e) * n, lerp(0.05, 0.14, e) * n); } }, 0.022, { lip: 2 }); }
  const pad = (p, dir, s, depth) => { const n = V.norm([Math.sin(dir), r.range(1.0, 2.2), Math.cos(dir) * 0.4]), c = V.add(p, n, s * 0.62), side = V.norm(V.cross(n, [Math.cos(r() * TAU), 0.1, Math.sin(r() * TAU)])), nor = V.cross(side, n); P.push({ c, n, side, nor, s, k: 0.012, lo: c.map(v => v - s), hi: c.map(v => v + s), d(x, y, z) { const q = [x - c[0], y - c[1], z - c[2]], a = (q[0] * side[0] + q[1] * side[1] + q[2] * side[2]) / (s * 0.46), b = (q[0] * n[0] + q[1] * n[1] + q[2] * n[2]) / (s * 0.66), e = (q[0] * nor[0] + q[1] * nor[1] + q[2] * nor[2]) / (s * 0.11), l = Math.hypot(a * (1 + b * -0.18), b, e); return (l - 1) * s * 0.11 * (l < 1 ? 1 : lerp(1, 3.2, clamp(l - 1, 0, 1))); } }); tint.push(r()); if (depth > 0) for (let i = 0, m = 1 + Math.floor(r() * 2.7); i < m; i++) pad(V.add(c, n, s * 0.58), dir + r.range(-1.5, 1.5) + (i - 0.5) * 1.3, s * r.range(0.72, 0.95), depth - 1); };
  for (let i = 0, m = 3 + Math.floor(r() * 3); i < m; i++) pad([r.range(-0.16, 0.16), -0.05, r.range(-0.16, 0.16)], r() * TAU, r.range(0.20, 0.29), 2);
  const f = new Field(P); return mesh({ lo: [-0.95, -0.06, -0.95], hi: [0.95, 1.25, 0.95], slack: 0.05, attrs: { color: 3 }, d: (x, y, z) => f.d(x, y, z), attr(x, y, z, nx, ny, nz, out) { const n = 0.65 + fbm3(x * 9, y * 9, z * 9, 3) * 0.6, dead = sstep(0.5, 0.75, noise3(x * 3 + seed, y * 3, z * 3)); out.color.push(lerp(0.155, 0.30, dead) * n, lerp(0.205, 0.225, dead) * n, lerp(0.095, 0.12, dead) * n); } }, 0.026, { lip: 2.6, pad: 0.06 });
}
