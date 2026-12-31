// Anatomie des morts : chair, vêtements déchirés, bottes, tête sculptée, cheveux. Produit des maillages pondérés pour un squelette de 20 os.
import { cap, ell, box, cut, smin, smax, Field, mesh, join } from '../sdf.js';
import { rng, clamp, lerp, sstep, noise3, fbm3, TAU } from '../util.js';

export const BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'jaw', 'armL', 'foreL', 'handL', 'fingL', 'armR', 'foreR', 'handR', 'fingR', 'legL', 'shinL', 'footL', 'legR', 'shinR', 'footR'];
export const PARENT = [-1, 0, 1, 2, 3, 4, 2, 6, 7, 8, 2, 10, 11, 12, 0, 14, 15, 0, 17, 18];
const U = [0.66, -0.7513, 0], LU = 0.285, LF = 0.255;
const arm = [0.172, 1.405, -0.02], fore = arm.map((v, i) => v + U[i] * LU), hand = fore.map((v, i) => v + U[i] * LF), fing = hand.map((v, i) => v + U[i] * 0.088);
const H = [0, 1.655, 0];
const mir = p => [-p[0], p[1], p[2]];
export const JOINTS = [[0, 0.95, 0], [0, 1.07, -0.01], [0, 1.22, -0.015], [0, 1.475, -0.025], [0, 1.565, -0.005], [0, 1.632, 0.004], arm, fore, hand, fing, mir(arm), mir(fore), mir(hand), mir(fing), [0.092, 0.915, 0], [0.102, 0.49, 0.005], [0.108, 0.085, -0.02], [-0.092, 0.915, 0], [-0.102, 0.49, 0.005], [-0.108, 0.085, -0.02]];

/** Réglages par type. gaunt = maigreur, girth = corpulence. */
export const KINDS = {
  cowboy: { gaunt: 0.5, girth: 0, top: 'shirt', vest: true, belt: true, bottom: 'pants', boots: true, hair: 'short', beard: 'moustache', wound: 'cheek', holes: 0.60 },
  mineur: { gaunt: 0.35, girth: 0.35, top: 'shirt', braces: true, rolled: true, belt: true, bottom: 'pants', boots: true, hair: 'short', beard: 'full', wound: 'belly', holes: 0.62 },
  femme: { gaunt: 0.55, girth: -0.25, top: 'dress', bottom: 'skirt', boots: true, hair: 'long', beard: null, wound: 'neck', holes: 0.63, fem: true },
  maigre: { gaunt: 1, girth: -0.5, top: null, bottom: 'pants', short: true, boots: false, hair: 'wisps', beard: null, wound: 'ribs', holes: 0.55, noseless: true },
  gros: { gaunt: -0.4, girth: 1.6, top: 'shirt', burst: true, braces: true, belt: true, bottom: 'pants', boots: true, hair: 'wisps', beard: null, wound: 'boils', holes: 0.62 },
  notable: { gaunt: 0.7, girth: 0, top: 'coat', bottom: 'pants', boots: true, hair: 'wisps', beard: 'moustache', wound: 'jaw', holes: 0.66 },
  contremaitre: { gaunt: 0.2, girth: 0.9, top: 'coat', bottom: 'pants', boots: true, hair: 'wisps', beard: 'full', wound: 'skull', holes: 0.58 },
  bagnard: { gaunt: 0.75, girth: -0.15, top: 'shirt', bottom: 'pants', boots: true, hair: 'wisps', beard: null, wound: 'neck', holes: 0.61 },
  gardien: { gaunt: 0.3, girth: 0.15, top: 'shirt', belt: true, bottom: 'pants', boots: true, hair: 'short', beard: 'moustache', wound: 'jaw', holes: 0.65 },
  bourreau: { gaunt: 0.0, girth: 1.1, top: 'shirt', rolled: true, braces: true, belt: true, bottom: 'pants', boots: true, hair: 'none', beard: null, wound: 'belly', holes: 0.63, hood: true },
};

const L3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const both = f => [f(1), f(-1)].flat();

function headPrims(K) {
  const g = K.gaunt, h = (x, y, z) => [x, H[1] + y, z], P = [];
  P.push(ell(h(0, 0.036, -0.014), [0.074, 0.083, 0.094], 0.02), ell(h(0, -0.012, 0.03), [0.058 - g * 0.003, 0.080, 0.062], 0.03));
  P.push(...both(s => [cap(h(s * 0.056, -0.030, -0.002), h(s * 0.047, -0.078, 0.022), 0.015, 0.014, 0.02), cap(h(s * 0.047, -0.078, 0.022), h(s * 0.012, -0.104, 0.071), 0.014, 0.0145, 0.02)]), ell(h(0, -0.100, 0.076), [0.020, 0.014, 0.014], 0.014));
  P.push(...both(s => [cap(h(s * 0.014, 0.021, 0.083), h(s * 0.046, 0.020, 0.064), 0.0085, 0.0085, 0.014), ell(h(s * 0.047, -0.020, 0.052), [0.017, 0.010, 0.022], 0.018), cap(h(s * 0.053, -0.018, 0.038), h(s * 0.066, -0.006, 0.004), 0.007, 0.006, 0.022)]));
  P.push(...both(s => [cut(ell(h(s * 0.066, 0.018, 0.045), [0.012, 0.026, 0.026], 0.018)), cut(ell(h(s * 0.0325, 0.001, 0.087), [0.0205, 0.0165, 0.022], 0.012)), cut(ell(h(s * (0.064 - g * 0.004), -0.056, 0.042), [0.012 + g * 0.007, 0.026, 0.028], 0.018))]));
  // paupières autour des globes
  P.push(...both(s => [cap(h(s * 0.019, 0.0072, 0.0755), h(s * 0.046, 0.0050, 0.0655), 0.0052, 0.0048, 0.006), cap(h(s * 0.019, -0.0088, 0.0742), h(s * 0.045, -0.0070, 0.0652), 0.0046, 0.0042, 0.006), ell(h(s * 0.032, -0.018, 0.066), [0.015, 0.006, 0.008], 0.008)]));
  if (K.noseless) P.push(cut(ell(h(0, -0.018, 0.092), [0.011, 0.018, 0.020], 0.007)), cap(h(0, 0.010, 0.082), h(0, -0.012, 0.079), 0.0045, 0.002, 0.004));
  else P.push(cap(h(0, 0.012, 0.0815), h(0, -0.024, 0.1015), 0.0068, 0.0088, 0.010), ell(h(0, -0.029, 0.100), [0.0095, 0.0085, 0.0095], 0.008), ...both(s => ell(h(s * 0.0115, -0.031, 0.0905), [0.0062, 0.0062, 0.0085], 0.006)), ...both(s => cut(ell(h(s * 0.0062, -0.0385, 0.0955), [0.0036, 0.0045, 0.006], 0.003))));
  // bouche entrouverte, lèvres rétractées
  P.push(ell(h(0, -0.052, 0.070), [0.034, 0.026, 0.024], 0.014), cap(h(-0.021, -0.050, 0.081), h(0, -0.0465, 0.0935), 0.0046, 0.0052, 0.007), cap(h(0.021, -0.050, 0.081), h(0, -0.0465, 0.0935), 0.0046, 0.0052, 0.007), cap(h(-0.020, -0.066, 0.0785), h(0, -0.0715, 0.0895), 0.0046, 0.0056, 0.007), cap(h(0.020, -0.066, 0.0785), h(0, -0.0715, 0.0895), 0.0046, 0.0056, 0.007));
  P.push(cut(ell(h(0, -0.0585, 0.080), [0.0235, 0.0088, 0.036], 0.004)), cut(ell(h(0, -0.058, 0.050), [0.026, 0.017, 0.030], 0.006)));
  P.push(...both(s => [ell(h(s * 0.077, -0.004, -0.010), [0.0065, 0.029, 0.0165], 0.005), cap(h(s * 0.080, 0.018, -0.020), h(s * 0.081, -0.012, -0.024), 0.0042, 0.0038, 0.004), cut(ell(h(s * 0.0845, 0.0, -0.007), [0.0052, 0.015, 0.009], 0.004)), cap(h(s * 0.036, -0.046, 0.072), h(s * 0.021, -0.026, 0.080), 0.0045, 0.004, 0.018)]));
  if (K.wound === 'cheek') P.push(cut(ell(h(0.045, -0.052, 0.060), [0.017, 0.017, 0.024], 0.005)));
  if (K.wound === 'jaw') P.push(cut(ell(h(-0.044, -0.075, 0.046), [0.018, 0.030, 0.034], 0.005)), cap(h(-0.040, -0.076, 0.018), h(-0.016, -0.100, 0.064), 0.0075, 0.0075, 0.004));
  if (K.wound === 'skull') P.push(cut(ell(h(0.052, 0.086, 0.028), [0.034, 0.026, 0.032], 0.006)));
  // cou : trachée et tendons saillants
  P.push(cap([0, 1.435, -0.032], [0, 1.585, -0.012], 0.054 - g * 0.006 + Math.max(0, K.girth) * 0.014, 0.050 - g * 0.004 + Math.max(0, K.girth) * 0.016, 0.022), ...both(s => [cap([s * 0.050, 1.612, -0.016], [s * 0.012, 1.432, 0.030], 0.0105, 0.009, 0.012), cap([s * 0.035, 1.50, -0.055], [s * 0.05, 1.60, -0.04], 0.016, 0.014, 0.02)]), cap([0, 1.545, 0.030], [0, 1.445, 0.022], 0.0125, 0.012, 0.012));
  if (K.girth > 1) P.push(ell(h(0, -0.108, 0.036), [0.056, 0.030, 0.046], 0.03));
  if (K.wound === 'neck') P.push(cut(ell([0.052, 1.515, 0.012], [0.026, 0.034, 0.030], 0.006)), cap([0.018, 1.57, 0.0], [0.024, 1.45, 0.006], 0.008, 0.008, 0.003));
  return P;
}

function handPrims(s, curl = 0.35) {
  const P = [], u = [U[0] * s, U[1], 0], w = [0, 0, 1], m = [U[1] * s, -U[0], 0], h = [hand[0] * s, hand[1], hand[2]];   // u : vers les doigts, w : vers l'avant, m : vers la paume
  const at = (o, a, b, c) => [o[0] + u[0] * a + w[0] * b + m[0] * c, o[1] + u[1] * a + w[1] * b + m[1] * c, o[2] + u[2] * a + w[2] * b + m[2] * c];
  P.push(cap(at(h, -0.02, 0, 0), at(h, 0.02, 0, 0), 0.024, 0.023, 0.012), cap(at(h, 0.018, -0.014, 0), at(h, 0.078, -0.024, 0), 0.0150, 0.0125, 0.010), cap(at(h, 0.018, 0.006, 0), at(h, 0.086, 0.004, -0.001), 0.0155, 0.0125, 0.010), cap(at(h, 0.016, 0.014, 0), at(h, 0.082, 0.028, 0), 0.0150, 0.0120, 0.010));
  const len = [0.031, 0.037, 0.040, 0.036]; // auriculaire → index
  for (let i = 0; i < 4; i++) { const z = (i - 1.5) * 0.0205; let p = at(h, 0.084 + (i === 1 || i === 2 ? 0.006 : i === 0 ? -0.008 : 0), z, 0), a = curl * 0.5, sp = (i - 1.5) * 0.06; for (let j = 0; j < 3; j++) { const l = len[i] * [1, 0.68, 0.56][j], q = at(p, Math.cos(a) * l, sp * l * 4, Math.sin(a) * l); P.push(cap(p, q, [0.0108, 0.0100, 0.0092][j], [0.0100, 0.0090, 0.0072][j], 0.005), ell(q, [0.0106, 0.0106, 0.0106].map(v => v * [1, 0.94, 0.68][j]), 0.004)); p = q; a += curl * (0.8 + 0.3 * j); } }
  let p = at(h, 0.018, 0.022, 0.006); for (const [l, r0, r1, f, g] of [[0.044, 0.0135, 0.0105, 0.70, 0.35], [0.032, 0.0102, 0.0088, 0.80, 0.45], [0.026, 0.0085, 0.0058, 0.86, 0.55]]) { const q = at(p, l * f, l * 0.62, l * g); P.push(cap(p, q, r0, r1, 0.006)); p = q; }
  return P;
}

function buildFields(K) {
  const g = K.gaunt, b = K.girth, bp = Math.max(0, b), n = K.fem, F = [];
  const W = 1 + b * 0.10 - g * 0.05, D = 1 + b * 0.16 - g * 0.07;
  const torso = (o, k) => [
    ell([0, 1.27, -0.012], [0.142 * W * (n ? 0.90 : 1) + o, 0.185 + o, 0.104 * D + o], k), cap([-0.118, 1.402, -0.022], [0.118, 1.402, -0.022], 0.052 + o * 0.9, 0.052 + o * 0.9, k),
    ...both(s => [ell([s * 0.068, n ? 1.300 : 1.322, n ? 0.082 : 0.062], n ? [0.060 + o, 0.056 + o, 0.050 + o] : [0.074 + o, 0.052 + o, 0.032 + o], k), ell([s * 0.108 * W, 1.24, -0.042], [0.048 + o, 0.13, 0.056 + o], k), cap([s * 0.03, 1.488, -0.038], [s * 0.135, 1.418, -0.03], 0.030 + o, 0.036 + o, k)]),
    ell([0, 1.085, 0.0 + bp * 0.035], [0.122 * W * (n ? 0.92 : 1) - g * 0.014 + bp * 0.030 + o, 0.135 + bp * 0.02 + o, 0.086 * D - g * 0.010 + bp * 0.050 + o], k + 0.012), ell([0, 0.955, -0.006 + bp * 0.012], [0.146 * (1 + b * 0.07) + o, 0.108 + o, 0.102 * (1 + b * 0.10) + o], k + 0.01), ...both(s => ell([s * 0.068, 0.920, -0.052], [0.078 + o, 0.088 + o, 0.064 + o], k))];
  const armP = (o, k, end = 1) => both(s => { const m = p => [p[0] * s, p[1], p[2]], a = m(arm), f = m(fore), h = m(L3(fore, hand, end)), q = 1 + bp * 0.14 - g * 0.10; return [ell([s * 0.186, 1.392, -0.022], [(0.056 + o) * q, (0.064 + o) * q, (0.054 + o) * q], k), cap(a, f, 0.046 * q + o, 0.037 * q + o, k), ell(m(L3(arm, fore, 0.52)).map((v, i) => v + (i === 2 ? 0.010 : 0)), [0.040 * q + o, 0.062, 0.040 * q + o], k), cap(f, h, 0.038 * q + o, lerp(0.038, 0.0245, end) + o, k), ell(m(L3(fore, hand, 0.25)), [0.041 * q + o, 0.055, 0.039 * q + o], k)]; });
  const legP = (o, k, y1 = 0.085) => both(s => { const a = [s * 0.092, 0.915, 0], c = [s * 0.102, 0.49, 0.005], e = [s * 0.108, y1, -0.02 + (y1 - 0.085) * 0.05], q = 1 + bp * 0.12 - g * 0.10; return [cap(a, c, 0.080 * q + o, 0.051 * q + o, k), ell([s * 0.098, 0.70, 0.012], [0.070 * q + o, 0.16, 0.070 * q + o], k), cap(c, e, 0.048 * q + o, 0.032 + o * (y1 > 0.2 ? 1.2 : 1), k), ell([s * 0.106, 0.36, -0.030], [0.044 * q + o, 0.105, 0.042 * q + o], k), ell([s * 0.102, 0.495, 0.040], [0.034 + o, 0.040, 0.022 + o], k)]; });
  // chair
  const flesh = [...torso(0, 0.028), ...armP(0, 0.018), ...both(s => handPrims(s)), ...legP(0, 0.02)];
  flesh.push(...both(s => cap([s * 0.018, 1.432, 0.020], [s * 0.150, 1.425, -0.006], 0.0085, 0.0085, 0.012)));                          // clavicules
  if (g > 0.6) { for (let i = 0; i < 6; i++) flesh.push(...both(s => { const y = 1.345 - i * 0.034, w = 0.128 - i * 0.003; return [cap([s * 0.030, y - 0.012, 0.092 - i * 0.004], [s * w * 0.86, y - 0.022, 0.048], 0.0065, 0.0065, 0.010), cap([s * w * 0.86, y - 0.022, 0.048], [s * w * 0.98, y + 0.006, -0.025], 0.0065, 0.0065, 0.010)]; })); for (let i = 0; i < 9; i++) flesh.push(ell([0, 1.43 - i * 0.042, -0.112 + Math.abs(i - 4) * 0.004], [0.011, 0.012, 0.013], 0.010)); flesh.push(...both(s => ell([s * 0.112, 1.005, 0.052], [0.022, 0.030, 0.026], 0.018))); }
  if (K.wound === 'ribs') { flesh.push(cut(ell([0.062, 1.205, 0.082], [0.068, 0.088, 0.062], 0.006))); for (let i = 0; i < 4; i++) { const y = 1.262 - i * 0.036; flesh.push(cap([0.012, y - 0.008, 0.086 - i * 0.004], [0.074, y - 0.022, 0.078 - i * 0.003], 0.0072, 0.0068, 0.003), cap([0.074, y - 0.022, 0.078 - i * 0.003], [0.122, y - 0.010, 0.018], 0.0068, 0.0070, 0.003)); } flesh.push(ell([0.05, 1.20, 0.028], [0.045, 0.06, 0.034], 0.01), cap([0.02, 1.13, 0.06], [0.09, 1.10, 0.066], 0.014, 0.015, 0.008), cap([0.09, 1.10, 0.066], [0.04, 1.06, 0.084], 0.015, 0.013, 0.008), cap([0.04, 1.06, 0.084], [0.055, 0.95, 0.106], 0.013, 0.009, 0.006)); }
  if (K.wound === 'belly') { flesh.push(cut(ell([-0.045, 1.095, 0.110], [0.066, 0.058, 0.060], 0.006))); let p = [-0.09, 1.115, 0.070]; const r = rng(9); for (let i = 0; i < 7; i++) { const q = [-0.045 + (i % 2 ? 0.042 : -0.042) * (0.7 + r() * 0.5), 1.125 - i * 0.022, 0.082 + r() * 0.018]; flesh.push(cap(p, q, 0.0125, 0.0125, 0.004)); p = q; } flesh.push(cap(p, [-0.02, 0.90, 0.138], 0.012, 0.010, 0.004), cap([-0.02, 0.90, 0.138], [-0.028, 0.80, 0.128], 0.010, 0.008, 0.004)); }
  if (K.wound === 'boils') { const r = rng(3); for (let i = 0; i < 22; i++) { const a = r.range(-1.4, 1.4), y = r.range(0.98, 1.36), q = 0.14 + bp * 0.02; flesh.push(ell([Math.sin(a) * q, y, Math.cos(a) * (0.118 + bp * 0.045) * (y < 1.2 ? 1 : 0.82)], Array(3).fill(r.range(0.010, 0.026)), 0.006)); } }
  const bare = !K.boots; if (bare) flesh.push(...both(s => [cap([s * 0.110, 0.045, -0.050], [s * 0.120, 0.030, 0.085], 0.032, 0.026, 0.02), ...[0, 1, 2, 3, 4].map(i => cap([s * (0.092 + i * 0.014), 0.022, 0.085 - Math.abs(i - 1) * 0.005], [s * (0.090 + i * 0.016), 0.012, 0.135 - i * 0.010], 0.011, i ? 0.007 : 0.0105, 0.006))]));
  // vêtements
  const o = 0.013, shirt = K.top ? [...torso(o + (K.top === 'coat' ? 0.010 : 0), 0.05), ...armP(o + (K.top === 'coat' ? 0.012 : 0.004), 0.03, K.rolled ? 0.30 : 0.93)] : [];
  if (K.top && K.top !== 'dress') shirt.push(...both(s => cap([s * 0.050, 1.486, -0.050], [s * 0.034, 1.448, 0.036], 0.017, 0.013, 0.012)));
  if (K.rolled) shirt.push(...both(s => { const q = L3(fore, hand, 0.24); return cap([q[0] * s, q[1], q[2]], [(q[0] - U[0] * 0.035) * s, q[1] - U[1] * 0.035, q[2]], 0.052, 0.053, 0.006); }));
  const pants = K.bottom === 'pants' ? [ell([0, 0.955, -0.006 + bp * 0.012], [0.158 * (1 + b * 0.07), 0.112, 0.116 * (1 + b * 0.10)], 0.03), ...both(s => ell([s * 0.068, 0.915, -0.050], [0.092, 0.096, 0.078], 0.03)), ...legP(0.018, 0.04, 0.10), ...both(s => cap([s * 0.108, 0.20, -0.012], [s * 0.110, 0.115, -0.014], 0.060, 0.064, 0.03))] : [];
  const boots = K.boots ? both(s => [cap([s * 0.106, 0.30, -0.020], [s * 0.109, 0.085, -0.022], 0.053, 0.044, 0.02), cap([s * 0.109, 0.055, -0.045], [s * 0.121, 0.036, 0.120], 0.043, 0.036, 0.02), ell([s * 0.122, 0.034, 0.150], [0.034, 0.028, 0.048], 0.02), cap([s * 0.109, 0.10, -0.02], [s * 0.118, 0.052, 0.09], 0.040, 0.030, 0.02), box([s * 0.109, 0.018, -0.052], [0.032, 0.018, 0.030], 0.004, 0.003), box([s * 0.118, 0.008, 0.075], [0.036, 0.007, 0.100], 0.005, 0.003)]) : [];
  return { flesh: new Field([...flesh, ...headPrims(K)]), shirt: new Field(shirt), pants: new Field(pants), boots: new Field(boots) };
}

/** Champ complet : renvoie la distance et note la couche la plus proche dans `this.layer`. */
class Body {
  constructor(kind) { this.kind = kind; this.K = KINDS[kind]; this.f = buildFields(this.K); this.layer = 0; this.seed = Object.keys(KINDS).indexOf(kind) * 13.7; this.on = {}; this.attrs = { color: 3, aSurf: 4, aFac: 1, skinIndex: 4, skinWeight: 4 }; this.slack = 0.03; }
  prepare(x, y, z, r) { let n = 0; for (const k in this.f) { const c = this.f[k].prepare(x, y, z, r); this.on[k] = c > 0; n += c; } this.big = (this.K.bottom === 'skirt' && y < 1.15) || (this.K.top === 'coat' && y < 1.2 && y > 0.3); return n || this.big; }
  folds(x, y, z) { const s = this.seed, a = noise3(x * 9 + s, y * 5.5, z * 9), b = noise3(x * 21 + s, y * 13 + 4, z * 21), arm = Math.abs(x) > 0.2 && y > 0.95 ? 1 : 0;
    const j = arm ? Math.exp(-(((Math.abs(x) - fore[0]) * U[0] + (y - fore[1]) * U[1]) ** 2) / 0.006) : Math.exp(-((y - 0.50) ** 2) / 0.008) + Math.exp(-((y - 0.15) ** 2) / 0.004) * 1.3 + Math.exp(-((y - 0.86) ** 2) / 0.004) * 0.7;
    const al = arm ? (Math.abs(x) * U[0] + y * U[1]) : y; return (1 - Math.abs(a * 2 - 1)) * 0.013 + (1 - Math.abs(b * 2 - 1)) * 0.005 + Math.sin(al * 150 + a * 9 + Math.atan2(z, x) * 2) * 0.0042 * j; }
  hole(x, y, z, k = 1) { return (fbm3(x * 6.2 + this.seed * 3, y * 6.2, z * 6.2 + 5, 3) - (this.K.holes ?? 0.62) - (1 - k) * 0.2) * -0.13; }          // négatif dans les trous
  d(x, y, z) {
    const K = this.K, on = this.on, s = this.seed; let d = 1, L = 0;
    if (on.flesh !== false) { d = this.f.flesh.d(x, y, z); if (d < 0.03) d += (noise3(x * 60, y * 60, z * 60 + s) - 0.5) * 0.0022 + (y > 1.54 ? (noise3(x * 46, y * 130, z * 30 + s) - 0.5) * 0.0026 * sstep(1.66, 1.70, y) * sstep(0.03, 0.06, z) : 0); }
    this.flesh = d; let sh = 1;
    if (on.shirt !== false && K.top) { sh = this.f.shirt.d(x, y, z); if (sh < 0.06) { sh -= this.folds(x, y, z); const rag = (noise3(x * 26 + s, y * 9, z * 26) - 0.5) * 0.07; let c = sh; this.shirtRaw = sh;
      if (K.top === 'shirt') c = smax(c, (K.belt ? 0.985 : 0.90 + rag) - y, 0.004); if (K.top === 'dress' || K.top === 'coat') c = smax(c, 0.95 - y, 0.01);
      if (K.burst) c = smax(c, 0.045 + (y - 1.02) * -0.16 + rag * 0.5 - Math.abs(x) - (z < 0 ? 1 : 0) - (y > 1.34 ? 0.1 : 0), 0.004);                                                                                                     // chemise éclatée sur le ventre
      if (K.top === 'coat') c = smax(c, (0.030 + sstep(1.44, 1.10, y) * 0.02) - Math.abs(x) - (z < 0 ? 1 : 0), 0.006);
      if (K.top === 'dress') c = smax(c, y - 1.44 - (Math.abs(x) > 0.10 ? 0.1 : 0), 0.006);
      if (K.wound === 'neck') c = smax(c, 0.055 - Math.hypot(x - 0.07, y - 1.46, z - 0.04), 0.004); if (K.wound === 'belly') c = smax(c, 0.078 + rag * 0.4 - Math.hypot(x + 0.045, y - 1.09, (z - 0.12) * 0.7), 0.004);
      const arm = Math.abs(x) > 0.24 ? 0.6 : 1; c = smax(c, -this.hole(x, y, z, arm), 0.005); if (c < d) { d = c; L = 1; } } }
    if (on.pants !== false && K.bottom === 'pants') { let p = this.f.pants.d(x, y, z); if (p < 0.06) { p -= this.folds(x, y, z) * 1.15; const rag = (noise3(x * 24 + s, 3, z * 24) - 0.5) * 0.14; p = smax(p, y - 1.03, 0.006); p = smax(p, (K.short ? 0.27 + rag : 0.10 + rag * 0.35) - y, 0.004); p = smax(p, -this.hole(x, y + 3, z, 0.75), 0.005); if (p < d) { d = p; L = 2; } } }
    if (this.big) {
      // jupe ou basques de redingote : coque mince et plissée
      const coat = K.top === 'coat', y0 = coat ? 1.02 : 1.05, y1 = coat ? 0.52 : 0.10, t = clamp((y0 - y) / (y0 - y1), 0, 1), a = Math.atan2(z, x), w = noise3(Math.cos(a) * 3 + s, y * 2, Math.sin(a) * 3), rx = (coat ? 0.168 + t * 0.055 : 0.128 + sstep(0, 0.35, t) * 0.085 + t * 0.10) + (K.girth > 0 ? K.girth * 0.022 : 0), rz = rx * (coat ? 0.86 : 0.92) - (coat ? 0.004 : 0), pl = (Math.sin(a * (coat ? 9 : 13) + w * 5) * 0.6 + Math.sin(a * 5 + w * 7 + 1) * 0.4) * (0.004 + t * (coat ? 0.012 : 0.022));
      const kx = x / (rx + pl), kz = (z + (coat ? 0.012 : 0)) / (rz + pl); let q = (Math.hypot(kx, kz) - 1) * Math.min(rx, rz) * 0.94; q = Math.abs(q) - 0.0068; const rag = (noise3(Math.cos(a) * 7 + s, 1, Math.sin(a) * 7) - 0.5) * 0.24; q = smax(q, y - y0, 0.01); q = smax(q, y1 + rag - y, 0.004); if (coat) q = smax(q, 0.05 + t * 0.05 - Math.abs(x) - (z < 0 ? 1 : 0), 0.004); q = smax(q, -this.hole(x, y + 7, z, 0.85), 0.005); if (q < d) { d = q; L = coat ? 1 : 5; }
    }
    if (on.boots !== false && K.boots) { let q = this.f.boots.d(x, y, z); if (q < 0.05) { q -= (1 - Math.abs(noise3(x * 30, y * 24 + s, z * 30) * 2 - 1)) * 0.004 * sstep(0.03, 0.09, y); q = smax(q, y - 0.325, 0.003); q = smax(q, -y, 0.002); if (q < d) { d = q; L = 3; } } }
    // pièces qui épousent la chemise
    if (sh < 0.05) {
      if (K.vest) { let v = this.shirtRaw - 0.010; v = smax(v, 1.0 + (Math.abs(x) < 0.08 && z > 0 ? -0.03 + Math.abs(x) * 0.5 : 0) - y, 0.004); v = smax(v, y - 1.462, 0.004); v = smax(v, Math.abs(x) - 0.150 + (y > 1.3 ? (y - 1.3) * 0.25 : 0), 0.006); if (z > 0) v = smax(v, 0.022 + sstep(1.22, 1.46, y) * 0.055 - Math.abs(x), 0.004); v = smax(v, -this.hole(x + 3, y, z, 0.7), 0.004); if (v < d) { d = v; L = 4; } }
      if (K.braces) { const c = 0.082 + (z < 0 ? -0.03 * sstep(1.4, 1.0, y) : 0), v = Math.max(this.shirtRaw - 0.0075, Math.abs(Math.abs(x) - c) - 0.0165, 0.99 - y, (y > 1.3 ? -1 : 0) + (Math.abs(x) > 0.15 ? 1 : 0)); if (v < d && !(K.burst && x > 0)) { d = v; L = 6; } }
    }
    // cagoule : sac de toile fendu aux yeux, resserré au cou, déchiré sur les épaules
    if (K.hood && y > 1.40) {
      const f = sstep(1.565, 1.43, y), rx = 0.0915 + f * 0.048, rz = 0.117 + f * 0.022, pl = (Math.sin(Math.atan2(z, x) * 7 + noise3(x * 12, y * 6, z * 12) * 6) * 0.0022 + (noise3(x * 34, y * 16 + s, z * 34) - 0.5) * 0.006) * (0.5 + f), rag = (noise3(x * 22 + s, 2, z * 22) - 0.5) * 0.05, t = sstep(1.60, 1.545, y) * sstep(1.50, 1.545, y) * 0.010;
      let q = y > 1.672 ? (Math.hypot(x / rx, (y - 1.672) / 0.098, (z - 0.002) / rz) - 1) * 0.092 : (Math.hypot(x / (rx - t), (z - 0.002) / (rz - t)) - 1) * rx * 0.95; q = Math.abs(q - pl) - 0.0055; q = smax(q, 1.438 + rag - y, 0.004); for (const k of [1, -1]) q = smax(q, 0.0165 - Math.hypot((x - k * 0.0325) * 0.72, (y - H[1] - 0.002) * 1.25) - (z < 0 ? 1 : 0), 0.004); if (q < d) { d = q; L = 8; }
    }
    if (K.belt && y > 0.93 && y < 1.06) { const base = Math.min(on.pants === false ? 1 : this.f.pants.d(x, y, z), on.shirt === false ? 1 : this.f.shirt.d(x, y, z)), v = Math.max(base - 0.013, Math.abs(y - 0.995 + (K.girth > 1 ? 0.02 : 0)) - 0.021); if (v < d) { d = v; L = 6; } const bk = box([0, 0.995 - (K.girth > 1 ? 0.02 : 0), 0.128 + Math.max(0, K.girth) * 0.036], [0.024, 0.019, 0.010], 0.003).d(x, y, z); if (bk < d) { d = bk; L = 7; } }
    this.layer = L; return d;
  }
  weights(x, y, z, L, out) {
    const w = new Float32Array(20), sd = x >= 0 ? 0 : 1, ax = Math.abs(x);
    const hk = y - z * 0.25, wh = sstep(1.555, 1.60, hk + 0.012), wn = sstep(1.44, 1.51, hk) * (1 - wh), wc = sstep(1.12, 1.24, y) * (1 - sstep(1.44, 1.51, hk)), ws = sstep(0.97, 1.07, y) * (1 - sstep(1.12, 1.24, y)), wp = 1 - sstep(0.97, 1.07, y);
    w[0] = wp; w[1] = ws; w[2] = wc; w[3] = wn; w[4] = wh; let held = 0;   // part déjà prise par le bras : les jambes n'y touchent pas
    if (wh > 0) { const my = H[1] - 0.0575 + (0.075 - Math.max(z, -0.01)) * 0.36, jk = wh * sstep(-0.002, 0.004, my - y) * sstep(-0.012, 0.018, z) * sstep(1.522, 1.545, y); w[5] = jk; w[4] -= jk; }
    if (y > 0.72 && ax > 0.10 && L !== 5) {
      const px = ax - arm[0], py = y - arm[1], pz = z - arm[2], al = px * U[0] + py * U[1], da = Math.hypot(px - U[0] * al, py - U[1] * al, pz), k = sstep(-0.045, 0.060, al) * (1 - sstep(0.105, 0.165, da)) * sstep(0.10, 0.15, ax);
      if (k > 0) { held = k; for (let i = 0; i < 5; i++) w[i] *= 1 - k; const f = sstep(LU - 0.04, LU + 0.04, al), h = sstep(LU + LF - 0.025, LU + LF + 0.02, al), g = sstep(LU + LF + 0.078, LU + LF + 0.102, al) * (z > 0.042 && al < LU + LF + 0.12 ? 0 : 1), o = 6 + sd * 4; w[o] += k * (1 - f); w[o + 1] += k * f * (1 - h); w[o + 2] += k * h * (1 - g); w[o + 3] += k * h * g; }
    }
    if (y < 1.0) {
      const loose = L === 5 || (this.K.top === 'coat' && L === 1), k = (1 - held) * (loose ? 0.62 * (1 - sstep(0.45, 1.0, y)) : 1 - sstep(0.82, 0.97, y)), sw = loose ? 0.20 : 0.028, l = sstep(-sw, sw, x), sn = loose ? 0.45 * (1 - sstep(0.15, 0.55, y)) : 1 - sstep(0.445, 0.535, y), ft = loose ? 0 : 1 - sstep(0.065, 0.125, y);
      for (let i = 0; i < 5; i++) w[i] *= 1 - k; for (const [o, m] of [[14, l], [17, 1 - l]]) { w[o] += k * m * (1 - sn); w[o + 1] += k * m * sn * (1 - ft); w[o + 2] += k * m * sn * ft; }
    }
    const b = [...w.keys()].sort((a, c) => w[c] - w[a]).slice(0, 4), t = b.reduce((a, i) => a + w[i], 0) || 1; out.skinIndex.push(...b); out.skinWeight.push(...b.map(i => w[i] / t));
  }
  attr(x, y, z, nx, ny, nz, out) {
    const e = 0.0025, K = this.K; this.d(x - nx * e, y - ny * e, z - nz * e); let L = this.layer; const s = this.seed;
    let ao = 1; for (const [h, k] of [[0.006, 1.6], [0.014, 1.3], [0.030, 0.9], [0.060, 0.5]]) ao -= clamp((h - this.d(x + nx * h, y + ny * h, z + nz * h)) / h, 0, 1) * k * 0.22; ao = clamp(ao, 0.12, 1);
    const n = fbm3(x * 7 + s, y * 7, z * 7, 3), m = noise3(x * 24, y * 24 + s, z * 24); let c, kind = 0, blood = 0, dirt = 0, fac = 0;
    if (L === 0) {
      c = [0.345, 0.285, 0.215]; const pale = [0.30, 0.30, 0.225], bruise = [0.17, 0.115, 0.135]; c = L3(c, pale, sstep(0.35, 0.65, n)); c = L3(c, bruise, sstep(0.60, 0.78, noise3(x * 9 + 3, y * 9, z * 9 + s)) * 0.75);
      const hy = y - H[1]; if (y > 1.53) {
        const ex = Math.min(Math.hypot(x - 0.0325, hy, (z - 0.078) * 0.8), Math.hypot(x + 0.0325, hy, (z - 0.078) * 0.8)); c = L3(c, [0.085, 0.045, 0.050], sstep(0.027, 0.011, ex) * 0.70);
        const mo = Math.hypot(x * 0.75, hy + 0.058, (z - 0.085) * 0.9); blood += sstep(0.036, 0.014, mo) * 0.46 + sstep(0.03, 0.0, Math.abs(x)) * sstep(-0.055, -0.075, hy) * sstep(0.05, 0.08, z) * 0.3; c = L3(c, [0.12, 0.035, 0.03], sstep(0.024, 0.014, mo));
        if (z < 0.066 && z > -0.02 && Math.abs(x) < 0.030 && hy < -0.035 && hy > -0.085) { c = [0.07, 0.012, 0.010]; blood = 0.95; }
        if (K.noseless) { const nd = Math.hypot(x, hy + 0.018, z - 0.085); if (nd < 0.024) { c = L3([0.05, 0.012, 0.01], c, sstep(0.012, 0.024, nd)); blood += 0.4 * sstep(0.024, 0.014, nd); } }
        c = L3(c, [0.10, 0.075, 0.055], sstep(0.045, 0.075, hy + (m - 0.5) * 0.03 - Math.max(0, z) * 0.45) * (K.hair === 'wisps' ? 0.3 : 0.75));
      }
      const wounds = { cheek: [0.045, H[1] - 0.052, 0.062, 0.030], jaw: [-0.044, H[1] - 0.074, 0.046, 0.045], skull: [0.05, H[1] + 0.082, 0.028, 0.046], neck: [0.052, 1.515, 0.014, 0.046], ribs: [0.062, 1.195, 0.075, 0.105], belly: [-0.045, 1.085, 0.095, 0.085] }[K.wound];
      if (wounds) { const wd = Math.hypot(x - wounds[0], y - wounds[1], z - wounds[2]) / wounds[3] + (m - 0.5) * 0.3; blood += sstep(1.25, 0.75, wd) * 0.8 + sstep(0.02, 0.0, Math.abs(x - wounds[0] + (m - 0.5) * 0.05) - wounds[3] * 0.7) * sstep(0, 0.02, wounds[1] - y) * sstep(0.32, 0.0, wounds[1] - y) * sstep(-0.02, 0.03, z) * 0.45; if (wd < 1) c = L3([0.16, 0.030, 0.025], c, sstep(0.6, 1.0, wd)); if (K.wound === 'ribs' && wd < 0.95 && this.d(x - nx * 0.007, y - ny * 0.007, z - nz * 0.007) > -0.0062) { c = [0.52, 0.43, 0.31]; blood -= 0.35; } if (K.wound === 'jaw' && wd < 0.8 && this.d(x - nx * 0.009, y - ny * 0.009, z - nz * 0.009) > -0.007) { c = [0.50, 0.42, 0.30]; blood -= 0.4; } }
      if (K.wound === 'boils' && y < 1.4 && y > 0.95 && z > 0.02) { const bo = this.d(x - nx * 0.02, y - ny * 0.02, z - nz * 0.02) > -0.013; c = L3(c, bo ? [0.42, 0.33, 0.13] : [0.30, 0.18, 0.15], bo ? 0.8 : 0.4); }
      const hd = Math.hypot(Math.abs(x) - fing[0], y - fing[1], z); if (y < 1.05 && Math.abs(x) > 0.45) { blood += sstep(0.15, 0.02, hd) * 0.42; dirt = 0.28; c = L3(c, [0.12, 0.09, 0.07], sstep(0.10, 0.0, hd) * 0.55); const tip = (Math.abs(x) - hand[0]) * U[0] + (y - hand[1]) * U[1]; if (tip > 0.158) c = [0.055, 0.042, 0.032]; }
      if (y < 0.2) dirt += 0.45; dirt += 0.05;
    } else if (L === 7) { kind = 2; c = [0.42, 0.33, 0.20]; fac = 0; }
    else if (L === 3) { kind = 2; c = [0.105, 0.066, 0.042]; dirt = sstep(0.32, 0.0, y) * 0.55 + 0.1; }
    else if (L === 6) { kind = 2; c = [0.13, 0.080, 0.048]; dirt = 0.15; }
    else if (L === 8) { kind = 1; fac = 0; const w = 0.7 + n * 0.6; c = [0.115 * w, 0.098 * w, 0.082 * w]; dirt = 0.12 + sstep(0.55, 0.75, m) * 0.2; blood = sstep(0.075, 0.02, Math.hypot(x * 0.8, y - H[1] + 0.065)) * (z > 0 ? 0.75 : 0) + sstep(1.56, 1.45, y) * 0.35 * m; for (const k of [1, -1]) c = L3([0.03, 0.02, 0.018], c, sstep(0.016, 0.030, Math.hypot((x - k * 0.0325) * 0.72, (y - H[1] - 0.002) * 1.25) + (z < 0 ? 1 : 0))); }
    else { kind = 1; fac = L === 2 ? 2 : L === 4 ? 0 : 1; c = L === 4 ? [0.095, 0.080, 0.070] : [0.62, 0.62, 0.62]; const w = 0.75 + n * 0.5; c = c.map(v => v * w); dirt = 0.12 + sstep(0.6, 0.05, y) * 0.55 + sstep(0.6, 0.75, m) * 0.12; blood = (y > 1.0 && z > 0 ? sstep(0.17, 0.0, Math.abs(x) + (m - 0.5) * 0.08) * sstep(1.0, 1.42, y) * 0.50 : 0) + sstep(0.62, 0.8, noise3(x * 5 + s, y * 5, z * 5 + 9)) * 0.55;
      if (K.wound === 'belly') blood += sstep(0.19, 0.08, Math.hypot(x + 0.045, y - 1.05, z - 0.12)) * 0.75; if (K.wound === 'neck') blood += sstep(0.26, 0.05, Math.hypot(x - 0.06, (y - 1.40) * 0.7, z - 0.05)) * 0.8; if (Math.abs(x) > 0.42) blood += 0.22; }
    if (L === 5 || L === 1 || L === 2) ao = Math.max(ao, 0.3);
    out.color.push(...c); out.aSurf.push(kind, blood, ao, clamp(dirt, 0, 1)); out.aFac.push(fac); this.weights(x, y, z, L, out);
  }
}

/** Petites pièces ajoutées au maillage : yeux, dents, mèches. */
function extras(kind, lod) {
  const K = KINDS[kind], o = { position: [], normal: [], color: [], aSurf: [], aFac: [], skinIndex: [], skinWeight: [], index: [] }, r = rng(kind.length * 77 + kind.charCodeAt(0));
  const add = (p, n, c, sf, bones) => { o.position.push(...p); o.normal.push(...n); o.color.push(...c); o.aSurf.push(...sf); o.aFac.push(0); o.skinIndex.push(bones[0], bones[2] ?? 0, 0, 0); o.skinWeight.push(bones[1], bones[3] ?? 0, 0, 0); return o.position.length / 3 - 1; };
  const sphere = (c, rad, cu, cv, col, sf, bone) => { const s0 = o.position.length / 3; for (let j = 0; j <= cv; j++) for (let i = 0; i <= cu; i++) { const a = j / cv * Math.PI, b = i / cu * TAU, n = [Math.sin(a) * Math.cos(b), Math.sin(a) * Math.sin(b), Math.cos(a)]; add([c[0] + n[0] * rad[0], c[1] + n[1] * rad[1], c[2] + n[2] * rad[2]], n, col(a, b), sf, [bone, 1]); } for (let j = 0; j < cv; j++) for (let i = 0; i < cu; i++) { const a = s0 + j * (cu + 1) + i, b = a + cu + 1; o.index.push(a, b, a + 1, b, b + 1, a + 1); } };
  const blind = kind === 'contremaitre';
  for (const s of [1, -1]) sphere([s * 0.0322, H[1] - 0.0002, 0.0640], [0.0118, 0.0118, 0.0122], lod ? 8 : 18, lod ? 5 : 14, (a, b) => { const v = noise3(a * 5 + s, b * 3, 1); return a < 0.13 ? (blind && s > 0 ? [0.4, 0.38, 0.3] : [0.05, 0.05, 0.045]) : a < 0.46 ? [0.46 + v * 0.1, 0.50, 0.44] : a < 0.52 ? [0.18, 0.17, 0.13] : [0.52 - v * 0.12, 0.42 - v * 0.24, 0.30 - v * 0.2]; }, [-1, 0, 1, 0.10], 4);
  if (lod < 2) for (const up of [1, 0]) for (let i = 0; i < 12; i++) { if (r() < 0.14) continue; const a = (i - 5.5) / 5.5 * 1.12, x = Math.sin(a) * 0.0225, z = 0.0585 + Math.cos(a) * 0.0275, w = (up ? [0.0030, 0.0032, 0.0037][Math.min(2, Math.abs(Math.floor(i - 5.5 + 0.5)) > 2 ? 0 : 2)] : 0.0027), y = H[1] + (up ? -0.0525 : -0.0655), g = 0.7 + r() * 0.4; const col = [0.46 * g, 0.36 * g, 0.20 * g]; sphere([x, y + (r() - 0.5) * 0.002, z], [w, 0.0062, 0.0026], 7, 5, (q, b) => Math.sin(b) * (up ? 1 : -1) > 0.4 ? [0.16, 0.06, 0.04] : col, [-1, 0, 0.8, 0.34], up ? 4 : 5); }
  // cheveux et barbe : mèches effilées à trois pans
  const strand = (p, dir, len, rad, col, bones, seg, droop) => { let q = [...p], d = [...dir]; const s0 = o.position.length / 3; for (let j = 0; j <= seg; j++) { const t = j / seg, rr = rad * (1 - t * 0.85), c = H; for (let k = 0; k < 3; k++) { const a = k / 3 * TAU, n = [Math.cos(a), 0.2, Math.sin(a)]; add([q[0] + n[0] * rr, q[1], q[2] + n[2] * rr], [n[0] * 0.5 + (q[0] - c[0]) * 6, 0.3, n[2] * 0.5 + (q[2] - c[2]) * 6].map(v => v / 1.1), col.map(v => v * (0.7 + t * 0.5)), [1, 0.1, 0.55 + t * 0.4, 0.1], t > 0.35 && bones[2] !== undefined ? bones : [bones[0], 1]); } if (j < seg) { const l = len / seg; q = q.map((v, i) => v + d[i] * l); d[1] -= droop / seg; const out = Math.hypot(q[0] / 0.080, (q[1] - c[1] - 0.03) / 0.092, (q[2] + 0.012) / 0.100); if (out < 1.05 && q[1] > H[1] - 0.09) { q[0] *= 1.05 / out; q[2] = (q[2] + 0.012) * 1.05 / out - 0.012; } d[0] += (r() - 0.5) * 0.25; d[2] += (r() - 0.5) * 0.25; const m = Math.hypot(...d); d = d.map(v => v / m); const a = s0 + j * 3; for (let k = 0; k < 3; k++) { const b = (k + 1) % 3; o.index.push(a + k, a + b, a + 3 + k, a + b, a + 3 + b, a + 3 + k); } } } };
  const hc = kind === 'femme' ? [0.060, 0.032, 0.018] : kind === 'mineur' ? [0.045, 0.030, 0.020] : kind === 'notable' ? [0.17, 0.155, 0.14] : [0.050, 0.036, 0.026], N = { long: [520, 170, 60], short: [420, 130, 40], wisps: [130, 80, 30], none: [0, 0, 0] }[K.hair][lod], fat = K.hair === 'wisps' ? [0.8, 1.05, 1.9][lod] : [1, 1.7, 3][lod];
  if (K.hair !== 'none') for (let i = 0; i < N; i++) { const a = r() * TAU, e = Math.acos(1 - r() * (K.hair === 'long' ? 0.98 : 0.80)), n = [Math.sin(e) * Math.cos(a), Math.cos(e), Math.sin(e) * Math.sin(a)]; if (n[2] > 0.60 && n[1] < 0.70) continue; const p = [n[0] * 0.0745, H[1] + 0.036 + n[1] * 0.0835, -0.014 + n[2] * 0.0945]; const L = K.hair === 'long' ? r.range(0.16, 0.36) : K.hair === 'wisps' ? r.range(0.05, 0.16) : r.range(0.025, 0.065); strand(p, K.hair === 'long' ? [n[0] * 0.55, -0.35 + n[1] * 0.35, n[2] * 0.5 - 0.35] : [n[0] * 0.28, -0.35 + n[1] * 0.25, n[2] * 0.30 - 0.45], L, 0.0016 * fat * (K.hair === 'long' ? 1.25 : 1), hc, K.hair === 'long' ? [4, 0.45, 3, 0.55] : [4, 1], lod ? 3 : 6, 4.5); }
  if (K.beard) for (let i = 0; i < (K.beard === 'full' ? 300 : 90) / [1, 3, 9][lod]; i++) { const m = K.beard === 'moustache' || r() < 0.22, a = (r() - 0.5) * 2, x = m ? a * 0.024 : a * 0.052, y = m ? -0.040 - r() * 0.005 : -0.080 - (1 - Math.abs(a)) * 0.028 + r() * 0.012, z = m ? 0.0955 - Math.abs(a) * 0.012 : 0.086 - a * a * 0.060; strand([x, H[1] + y, z], [a * 0.6, -0.75, 0.35], m ? r.range(0.014, 0.032) : r.range(0.02, 0.065), 0.0012 * fat, hc, [m ? 4 : 5, 1], 3, 0.6); }
  const out = {}; for (const k in o) out[k] = k === 'index' ? new Uint32Array(o[k]) : new Float32Array(o[k]); return out;
}

/** Fabrique un niveau de détail. 0 = gros plan, 1 = moyen, 2 = loin. */
export function buildUndead(kind, lod) {
  const b = new Body(kind), parts = [], region = (lo, hi, cell) => { b.lo = lo; b.hi = hi; parts.push(mesh(b, cell, { lip: 1.5, pad: 0.10 })); };
  const wide = 0.30 + Math.max(0, b.K.girth) * 0.05;
  if (lod === 0) {
    region([-0.105, 1.50, -0.135], [0.105, 1.785, 0.125], 0.0030);
    region([-0.44, 0.0, -0.36], [0.44, 1.512, 0.36], 0.0105);
    for (const s of [1, -1]) region(s > 0 ? [0.425, 0.76, -0.09] : [-0.70, 0.76, -0.09], s > 0 ? [0.70, 1.20, 0.12] : [-0.425, 1.20, 0.12], 0.0050);
  } else if (lod === 1) { region([-0.105, 1.50, -0.135], [0.105, 1.785, 0.125], 0.0058); region([-0.44, 0.0, -0.36], [0.44, 1.515, 0.36], 0.0190); for (const s of [1, -1]) region(s > 0 ? [0.42, 0.76, -0.09] : [-0.70, 0.76, -0.09], s > 0 ? [0.70, 1.20, 0.12] : [-0.42, 1.20, 0.12], 0.0085); } else { region([-0.44, 0.0, -0.36], [0.44, 1.785, 0.36], 0.0270); for (const s of [1, -1]) region(s > 0 ? [0.40, 0.76, -0.09] : [-0.70, 0.76, -0.09], s > 0 ? [0.70, 1.20, 0.12] : [-0.40, 1.20, 0.12], 0.0135); }
  void wide; parts.push(extras(kind, lod)); return join(parts);
}
