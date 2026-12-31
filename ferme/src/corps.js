// Le personnage : corps habillé sculpté par champs de distance (veste de toile, jean, bottes, casquette, sac à dos). Tourne dans un worker.
import { cap, ell, box, cut, smax, Field, mesh, join } from '../../zombie/src/sdf.js';
import { clamp, lerp, sstep, noise3, fbm3, TAU } from '../../zombie/src/util.js';

const U = [0.66, -0.7513, 0], LU = 0.285, LF = 0.255, H = 1.655;
const arm = [0.172, 1.405, -0.02], fore = arm.map((v, i) => v + U[i] * LU), hand = fore.map((v, i) => v + U[i] * LF);
const L3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)], both = f => [f(1), f(-1)].flat(), h = (x, y, z) => [x, H + y, z];

function tete() {
  const P = [ell(h(0, 0.036, -0.014), [0.0745, 0.083, 0.094], 0.02), ell(h(0, -0.012, 0.03), [0.061, 0.080, 0.062], 0.03)];
  P.push(...both(s => [cap(h(s * 0.058, -0.030, -0.002), h(s * 0.050, -0.076, 0.022), 0.017, 0.016, 0.022), cap(h(s * 0.050, -0.076, 0.022), h(s * 0.013, -0.100, 0.071), 0.016, 0.016, 0.022)]), ell(h(0, -0.097, 0.077), [0.022, 0.016, 0.015], 0.016));
  P.push(...both(s => [cap(h(s * 0.014, 0.019, 0.083), h(s * 0.046, 0.019, 0.066), 0.0085, 0.0080, 0.014), ell(h(s * 0.045, -0.022, 0.055), [0.020, 0.014, 0.023], 0.020)]));
  P.push(...both(s => [cut(ell(h(s * 0.0325, 0.001, 0.090), [0.0195, 0.0145, 0.018], 0.012)), ell(h(s * 0.0318, -0.0005, 0.0655), [0.0145, 0.0135, 0.0145], 0.003), cap(h(s * 0.019, 0.0072, 0.0765), h(s * 0.046, 0.0045, 0.0665), 0.0050, 0.0046, 0.005), cap(h(s * 0.019, -0.0095, 0.0750), h(s * 0.045, -0.0070, 0.0660), 0.0042, 0.0038, 0.006)]));
  P.push(cap(h(0, 0.012, 0.0820), h(0, -0.024, 0.1020), 0.0070, 0.0092, 0.010), ell(h(0, -0.029, 0.1005), [0.0105, 0.0090, 0.0100], 0.008), ...both(s => ell(h(s * 0.0125, -0.031, 0.0910), [0.0070, 0.0066, 0.0090], 0.006)), ...both(s => cut(ell(h(s * 0.0066, -0.0395, 0.0955), [0.0036, 0.0040, 0.006], 0.003))));
  P.push(ell(h(0, -0.056, 0.074), [0.034, 0.026, 0.023], 0.014), cap(h(-0.021, -0.0585, 0.084), h(0, -0.0560, 0.0955), 0.0040, 0.0052, 0.007), cap(h(0.021, -0.0585, 0.084), h(0, -0.0560, 0.0955), 0.0040, 0.0052, 0.007), cap(h(-0.018, -0.0655, 0.083), h(0, -0.0680, 0.0940), 0.0042, 0.0062, 0.007), cap(h(0.018, -0.0655, 0.083), h(0, -0.0680, 0.0940), 0.0042, 0.0062, 0.007), cut(cap(h(-0.022, -0.0620, 0.0920), h(0.022, -0.0620, 0.0920), 0.0014, 0.0014, 0.003)));
  P.push(...both(s => [ell(h(s * 0.077, -0.004, -0.010), [0.0068, 0.030, 0.0170], 0.005), cap(h(s * 0.080, 0.018, -0.020), h(s * 0.081, -0.012, -0.024), 0.0044, 0.0040, 0.004), cut(ell(h(s * 0.0845, 0.0, -0.007), [0.0052, 0.015, 0.009], 0.004))]));
  P.push(cap([0, 1.435, -0.032], [0, 1.585, -0.012], 0.060, 0.056, 0.024), ...both(s => [cap([s * 0.050, 1.612, -0.016], [s * 0.012, 1.432, 0.030], 0.011, 0.010, 0.016)]), cap([0, 1.545, 0.030], [0, 1.445, 0.022], 0.0135, 0.012, 0.014));
  return P;
}
/** Main gantée : u vers les doigts, w vers l'avant, m vers la paume. */
function main(s, g = 0) {
  const P = [], u = [U[0] * s, U[1], 0], m = [U[1] * s, -U[0], 0], o = [hand[0] * s, hand[1], hand[2]], at = (p, a, b, c) => [p[0] + u[0] * a + m[0] * c, p[1] + u[1] * a + m[1] * c, p[2] + b];
  P.push(cap(at(o, -0.03, 0, 0), at(o, 0.02, 0, 0), 0.030 + g, 0.026 + g, 0.012), cap(at(o, 0.018, -0.014, 0), at(o, 0.078, -0.024, 0), 0.0170, 0.0145, 0.010), cap(at(o, 0.018, 0.006, 0), at(o, 0.086, 0.004, -0.001), 0.0175, 0.0145, 0.010), cap(at(o, 0.016, 0.014, 0), at(o, 0.082, 0.028, 0), 0.0170, 0.0140, 0.010));
  const len = [0.031, 0.037, 0.040, 0.036]; for (let i = 0; i < 4; i++) { const z = (i - 1.5) * 0.0215; let p = at(o, 0.084 + [-0.008, 0.006, 0.006, 0][i], z, 0), a = 0.30, sp = (i - 1.5) * 0.05; for (let j = 0; j < 3; j++) { const l = len[i] * [1, 0.68, 0.54][j], q = at(p, Math.cos(a) * l, sp * l * 4, Math.sin(a) * l); P.push(cap(p, q, [0.0122, 0.0114, 0.0106][j], [0.0114, 0.0104, 0.0088][j], 0.005)); p = q; a += 0.42 + 0.14 * j; } }
  let p = at(o, 0.018, 0.022, 0.006); for (const [l, r0, r1, f, k] of [[0.044, 0.0150, 0.0122, 0.70, 0.35], [0.032, 0.0118, 0.0104, 0.80, 0.45], [0.026, 0.0100, 0.0074, 0.86, 0.55]]) { const q = at(p, l * f, l * 0.62, l * k); P.push(cap(p, q, r0, r1, 0.006)); p = q; } return P;
}
function champs() {
  const torse = (o, k) => [ell([0, 1.27, -0.012], [0.150 + o, 0.185 + o, 0.108 + o], k), cap([-0.120, 1.402, -0.022], [0.120, 1.402, -0.022], 0.055 + o * 0.9, 0.055 + o * 0.9, k), ...both(s => [ell([s * 0.068, 1.322, 0.062], [0.076 + o, 0.054 + o, 0.034 + o], k), ell([s * 0.108, 1.24, -0.042], [0.050 + o, 0.13, 0.056 + o], k), cap([s * 0.03, 1.488, -0.038], [s * 0.135, 1.418, -0.03], 0.032 + o, 0.038 + o, k)]), ell([0, 1.085, 0.004], [0.134 + o, 0.140 + o, 0.098 + o], k + 0.012), ell([0, 0.955, -0.006], [0.150 + o, 0.108 + o, 0.106 + o], k + 0.01), ...both(s => ell([s * 0.068, 0.920, -0.052], [0.078 + o, 0.088 + o, 0.064 + o], k))];
  const bras = (o, k, fin) => both(s => { const m = p => [p[0] * s, p[1], p[2]], a = m(arm), f = m(fore), e = m(L3(fore, hand, fin)); return [ell([s * 0.186, 1.392, -0.022], [0.058 + o, 0.064 + o, 0.056 + o], k), cap(a, f, 0.050 + o, 0.043 + o, k), cap(f, e, 0.043 + o, 0.035 + o, k)]; });
  const jambes = (o, k, y1) => both(s => { const a = [s * 0.092, 0.915, 0], c = [s * 0.102, 0.49, 0.005], e = [s * 0.108, y1, -0.02]; return [cap(a, c, 0.083 + o, 0.055 + o, k), ell([s * 0.098, 0.70, 0.012], [0.073 + o, 0.16, 0.073 + o], k), cap(c, e, 0.051 + o, 0.044 + o, k), ell([s * 0.106, 0.36, -0.030], [0.046 + o, 0.105, 0.045 + o], k)]; });
  const veste = [...torse(0.024, 0.05), ...bras(0.017, 0.03, 0.86), ell([0, 0.905, -0.008], [0.176, 0.075, 0.136], 0.05), ...both(s => { const q = L3(fore, hand, 0.84), t = [(q[0] - U[0] * 0.045) * s, q[1] - U[1] * 0.045, q[2]]; return cap(t, [q[0] * s, q[1], q[2]], 0.050, 0.049, 0.004); }),
    ...both(s => [box([s * 0.078, 1.330, 0.118], [0.040, 0.046, 0.012], 0.008, 0.008, [[1, 0, -s * 0.30], [0, 1, 0], [s * 0.30, 0, 1]].map(v => { const l = Math.hypot(...v); return v.map(x => x / l); })), box([s * 0.098, 0.985, 0.112], [0.044, 0.058, 0.014], 0.010, 0.010, [[1, 0, -s * 0.55], [0, 1, 0], [s * 0.55, 0, 1]].map(v => { const l = Math.hypot(...v); return v.map(x => x / l); }))])];
  const col = both(s => [cap([0, 1.520, -0.082], [s * 0.066, 1.505, -0.030], 0.021, 0.021, 0.010), cap([s * 0.066, 1.505, -0.030], [s * 0.034, 1.462, 0.056], 0.021, 0.016, 0.010)]);
  const pantalon = [ell([0, 0.955, -0.006], [0.160, 0.112, 0.118], 0.03), ...both(s => ell([s * 0.068, 0.915, -0.050], [0.092, 0.096, 0.078], 0.03)), ...jambes(0.016, 0.04, 0.12), ...both(s => cap([s * 0.108, 0.24, -0.014], [s * 0.110, 0.135, -0.014], 0.062, 0.066, 0.03))];
  const bottes = both(s => [cap([s * 0.106, 0.26, -0.020], [s * 0.109, 0.085, -0.022], 0.055, 0.047, 0.02), cap([s * 0.109, 0.057, -0.045], [s * 0.121, 0.040, 0.118], 0.045, 0.039, 0.02), ell([s * 0.122, 0.042, 0.142], [0.040, 0.034, 0.050], 0.02), cap([s * 0.109, 0.10, -0.02], [s * 0.118, 0.056, 0.09], 0.042, 0.033, 0.02), box([s * 0.110, 0.014, -0.045], [0.040, 0.016, 0.042], 0.006, 0.003), box([s * 0.119, 0.012, 0.080], [0.044, 0.012, 0.106], 0.010, 0.003)]);
  const sac = [box([0, 1.225, -0.205], [0.140, 0.175, 0.062], 0.045, 0.02), box([0, 1.140, -0.278], [0.100, 0.080, 0.022], 0.018, 0.012), box([0, 1.375, -0.212], [0.146, 0.040, 0.074], 0.030, 0.012), ...both(s => box([s * 0.158, 1.130, -0.200], [0.022, 0.075, 0.042], 0.018, 0.010)), cap([-0.185, 1.478, -0.205], [0.185, 1.478, -0.205], 0.062, 0.062, 0.004)];
  const brin = [...both(s => [cap([s * 0.088, 1.478, -0.110], [s * 0.095, 1.440, 0.050], 0.016, 0.016, 0.004), cap([s * 0.095, 1.440, 0.050], [s * 0.108, 1.300, 0.118], 0.016, 0.016, 0.004), cap([s * 0.108, 1.300, 0.118], [s * 0.150, 1.120, 0.050], 0.015, 0.013, 0.004), cap([s * 0.150, 1.120, 0.050], [s * 0.125, 1.070, -0.150], 0.013, 0.012, 0.004)]), ...both(s => cap([s * 0.105, 1.410, -0.205], [s * 0.105, 1.545, -0.205], 0.012, 0.012, 0.003))];
  return { peau: new Field(tete()), gants: new Field([...main(1), ...main(-1)]), veste: new Field([...veste]), col: new Field(col), pantalon: new Field(pantalon), bottes: new Field(bottes), sac: new Field(sac), brin: new Field(brin) };
}

class Corps {
  constructor() { this.f = champs(); this.on = {}; this.layer = 0; this.slack = 0.03; this.attrs = { color: 3, aSurf: 4, skinIndex: 4, skinWeight: 4 }; }
  prepare(x, y, z, r) { let n = 0; for (const k in this.f) { const c = this.f[k].prepare(x, y, z, r); this.on[k] = c > 0; n += c; } return n; }
  plis(x, y, z) { const a = noise3(x * 9 + 3, y * 5.5, z * 9), b = noise3(x * 21 + 3, y * 13 + 4, z * 21), br = Math.abs(x) > 0.2 && y > 0.95, al = br ? Math.abs(x) * U[0] + y * U[1] : y, j = br ? Math.exp(-(((Math.abs(x) - fore[0]) * U[0] + (y - fore[1]) * U[1]) ** 2) / 0.006) : Math.exp(-((y - 0.50) ** 2) / 0.008) + Math.exp(-((y - 0.17) ** 2) / 0.004) * 1.4 + Math.exp(-((y - 0.86) ** 2) / 0.004) * 0.5; return (1 - Math.abs(a * 2 - 1)) * 0.012 + (1 - Math.abs(b * 2 - 1)) * 0.0045 + Math.sin(al * 150 + a * 9 + Math.atan2(z, x) * 2) * 0.0040 * j; }
  d(x, y, z) {
    const on = this.on, f = this.f; let d = 1, L = 0; const t = (v, l) => { if (v < d) { d = v; L = l; } };
    if (on.peau !== false) { t(f.peau.d(x, y, z), 0); if (y > 1.50) { // cheveux courts, casquette
      const cy = y - H, ch = ell([0, H + 0.030, -0.018], [0.0815, 0.086, 0.100]).d(x, y, z) + (noise3(x * 120, y * 60, z * 120) - 0.5) * 0.005; t(smax(ch, Math.max(z - 0.030 - Math.max(0, cy - 0.02) * 0.5, -0.062 - cy - (z < -0.02 ? 0.02 : 0), Math.abs(x) > 0.06 && cy < 0.02 && z > -0.03 ? 0.01 : -1), 0.004), 9);
      let c = ell([0, H + 0.050, -0.012], [0.0885, 0.078 + (z > 0 ? 0.006 : 0), 0.107]).d(x, y, z); c = smax(c, 0.036 - cy + z * -0.03, 0.004); c -= 0.0012 * Math.exp(-((Math.abs(x) / 0.004) ** 2)); t(c, 7);
      const vy = cy - (0.046 - x * x * 3.2 - Math.max(0, z - 0.09) * 0.22), vz = z - 0.080, bord = Math.hypot(x / 0.078, (z - 0.075) / 0.098) - 1; t(Math.max(Math.abs(vy) - 0.0034, bord * 0.075, -vz - 0.03) * 0.9, 7); const bt = ell([0, H + 0.129, -0.012], [0.007, 0.004, 0.007]).d(x, y, z); t(bt, 7); } }
    if (on.gants !== false) t(f.gants.d(x, y, z) + (noise3(x * 90, y * 90, z * 90) - 0.5) * 0.0016, 4);
    if (on.pantalon !== false) { let p = f.pantalon.d(x, y, z); if (p < 0.06) { p -= this.plis(x, y, z) * 1.15; p = smax(smax(p, y - 1.03, 0.006), 0.112 - y, 0.004); t(p, 2); } }
    if (on.veste !== false) { let v = f.veste.d(x, y, z); if (v < 0.06) { v -= this.plis(x + 5, y, z); v += 0.0035 * Math.exp(-((x / 0.0035) ** 2)) * (z > 0 ? 1 : 0) - (z > 0 && Math.abs(x - 0.012) < 0.014 ? 0.002 : 0); v -= 0.003 * sstep(0.905, 0.895, y); v = smax(v, 0.865 - y, 0.006); v = smax(v, y - 1.500, 0.004); t(v, 1); } }
    if (on.col !== false) t(smax(f.col.d(x, y, z) - (noise3(x * 30, y * 30, z * 30) - 0.5) * 0.004, 1.440 - y, 0.004), 1);
    if (on.bottes !== false) { let b = f.bottes.d(x, y, z); if (b < 0.05) { b -= (1 - Math.abs(noise3(x * 30, y * 24, z * 30) * 2 - 1)) * 0.004 * sstep(0.03, 0.09, y) + 0.0035 * (Math.sin(y * 260) > 0.55 && z > 0.02 && Math.abs(Math.abs(x) - 0.113) < 0.02 && y > 0.09 ? 1 : 0); b = smax(b, -y, 0.002); t(b, 3); } }
    if (on.sac !== false) { let b = f.sac.d(x, y, z); if (b < 0.05) { const roul = y > 1.415 && Math.hypot(y - 1.478, z + 0.205) < 0.09, a = Math.atan2(y - 1.478, z + 0.205), rr = Math.hypot(y - 1.478, z + 0.205); b -= roul ? (noise3(x * 14, y * 20, z * 20) * 0.006 - (Math.abs(x) > 0.17 ? 0.004 * Math.sin(rr * 420 + a) : 0)) : (1 - Math.abs(noise3(x * 11, y * 9, z * 11) * 2 - 1)) * 0.008; t(b, roul ? 8 : 5); } }
    if (on.brin !== false) t(f.brin.d(x, y, z), 6); this.layer = L; return d;
  }
  poids(x, y, z, L, out) {
    const w = new Float32Array(20), sd = x >= 0 ? 0 : 1, ax = Math.abs(x); let hk = y - z * 0.25; if (L === 5 || L === 8 || L === 6) { hk = Math.min(hk, 1.44); }
    const wh = L === 1 ? 0 : sstep(1.555, 1.60, hk + 0.012), wn = sstep(1.44, 1.51, hk) * (1 - wh), wc = sstep(1.12, 1.24, y) * (1 - sstep(1.44, 1.51, hk)), ws = sstep(0.97, 1.07, y) * (1 - sstep(1.12, 1.24, y)), wp = 1 - sstep(0.97, 1.07, y); w[0] = wp; w[1] = ws; w[2] = wc; w[3] = wn; w[4] = wh; let held = 0;
    if (L === 5 || L === 8 || L === 6) { w.fill(0); w[2] = sstep(1.0, 1.20, y); w[1] = 1 - w[2]; }
    else {
      if (y > 0.72 && ax > 0.10) { const px = ax - arm[0], py = y - arm[1], pz = z - arm[2], al = px * U[0] + py * U[1], da = Math.hypot(px - U[0] * al, py - U[1] * al, pz), k = sstep(-0.045, 0.060, al) * (1 - sstep(0.105, 0.165, da)) * sstep(0.10, 0.15, ax); if (k > 0) { held = k; for (let i = 0; i < 5; i++) w[i] *= 1 - k; const f = sstep(LU - 0.05, LU + 0.05, al), e = sstep(LU + LF - 0.025, LU + LF + 0.02, al), g = sstep(LU + LF + 0.078, LU + LF + 0.102, al) * (z > 0.042 && al < LU + LF + 0.12 ? 0 : 1), o = 6 + sd * 4; w[o] += k * (1 - f); w[o + 1] += k * f * (1 - e); w[o + 2] += k * e * (1 - g); w[o + 3] += k * e * g; } }
      if (y < 1.0) { const k = (1 - held) * (1 - sstep(0.82, 0.97, y)) * (L === 1 ? 0.6 : 1), sw = L === 1 ? 0.07 : 0.028, l = sstep(-sw, sw, x), sn = 1 - sstep(0.445, 0.535, y), ft = 1 - sstep(0.065, 0.125, y); for (let i = 0; i < 5; i++) w[i] *= 1 - k; for (const [o, m] of [[14, l], [17, 1 - l]]) { w[o] += k * m * (1 - sn); w[o + 1] += k * m * sn * (1 - ft); w[o + 2] += k * m * sn * ft; } }
    }
    const b = [...w.keys()].sort((a, c) => w[c] - w[a]).slice(0, 4), t = b.reduce((a, i) => a + w[i], 0) || 1; out.skinIndex.push(...b); out.skinWeight.push(...b.map(i => w[i] / t));
  }
  attr(x, y, z, nx, ny, nz, out) {
    const e = 0.002; this.d(x - nx * e, y - ny * e, z - nz * e); const L = this.layer; let ao = 1; for (const [q, k] of [[0.006, 1.4], [0.014, 1.2], [0.030, 0.9], [0.060, 0.5]]) ao -= clamp((q - this.d(x + nx * q, y + ny * q, z + nz * q)) / q, 0, 1) * k * 0.22; ao = clamp(ao, 0.15, 1);
    const n = fbm3(x * 7 + 3, y * 7, z * 7, 3), m = noise3(x * 24, y * 24, z * 24), hy = y - H; let c, kind = 0, sale = 0.1;
    if (L === 0) { // peau hâlée, joues et nez plus rouges, barbe courte, yeux
      c = L3([0.40, 0.235, 0.155], [0.46, 0.275, 0.185], n); const jo = Math.exp(-(((Math.abs(x) - 0.042) / 0.018) ** 2) - ((hy + 0.026) / 0.018) ** 2) + Math.exp(-((x / 0.014) ** 2) - ((hy + 0.028) / 0.014) ** 2); c = L3(c, [0.46, 0.18, 0.12], clamp(jo, 0, 1) * 0.22); if (hy < -0.050 && hy > -0.074 && Math.abs(x) < 0.026 && z > 0.076) c = L3(c, [0.36, 0.13, 0.10], 0.7);
      const ba = sstep(-0.030, -0.048, hy + Math.max(0, 0.05 - Math.abs(x)) * -0.15 + (m - 0.5) * 0.02) * sstep(-0.045, -0.01, z) * (1 - Math.exp(-((x / 0.022) ** 2) - ((hy + 0.062) / 0.0085) ** 2)) * sstep(1.505, 1.535, y); c = L3(c, [0.070, 0.045, 0.030], ba * (0.42 + 0.3 * noise3(x * 300, y * 160, z * 300))); if (Math.abs(hy - 0.020 + Math.abs(Math.abs(x) - 0.030) * 0.15) < 0.0048 && Math.abs(Math.abs(x) - 0.031) < 0.017 && z > 0.06) c = [0.075, 0.048, 0.032];
      const ox = Math.abs(x) - 0.0318, ed = Math.hypot(ox, hy + 0.0002), ez = z - 0.0655; if (Math.hypot(ox, hy + 0.0005, ez) < 0.0152 && ed < 0.0128) { kind = 3; c = ed < 0.0026 ? [0.01, 0.01, 0.01] : ed < 0.0058 ? [0.09, 0.075, 0.045] : [0.36, 0.31, 0.27]; }
    } else if (L === 9) c = [0.060 + n * 0.02, 0.040, 0.027];
    else if (L === 7) { kind = 1; c = L3([0.115, 0.085, 0.052], [0.17, 0.13, 0.082], n); if (z > 0.088) c = c.map(v => v * 0.8); sale = 0.35; }
    else if (L === 4) { kind = 2; c = [0.235, 0.150, 0.078].map(v => v * (0.7 + n * 0.5)); sale = 0.4; }
    else if (L === 3) { kind = 2; c = y < 0.026 ? [0.05, 0.036, 0.026] : [0.125, 0.074, 0.042]; sale = 0.35 + sstep(0.22, 0.0, y) * 0.6; }
    else if (L === 2) { kind = 1; const u = noise3(x * 5, y * 4, z * 5), g = Math.exp(-((y - 0.50) ** 2) / 0.006) * (z > 0 ? 1 : 0); c = L3([0.060, 0.080, 0.112], [0.125, 0.145, 0.170], clamp(u * 0.6 + g * 0.6 + sstep(0.7, 0.75, y) * 0.15, 0, 1)); sale = 0.12 + sstep(0.55, 0.12, y) * 0.75 + g * 0.3; }
    else if (L === 5) { kind = 1; c = L3([0.075, 0.080, 0.045], [0.125, 0.125, 0.075], n); sale = 0.25; }
    else if (L === 8) { kind = 1; const r = Math.abs(((x * 11 + 40) % 1) - 0.5) < 0.14; c = r ? [0.055, 0.040, 0.034] : [0.27, 0.092, 0.055]; sale = 0.3; }
    else if (L === 6) { kind = 2; c = [0.115, 0.070, 0.038]; }
    else { kind = 1; c = L3([0.215, 0.130, 0.062], [0.31, 0.200, 0.105], n); const cl = y > 1.475; if (cl) c = [0.105, 0.066, 0.040]; if (z > 0 && Math.abs(x) < 0.0035 && !cl) c = [0.32, 0.25, 0.13]; sale = 0.16 + sstep(0.62, 0.78, m) * 0.18 + sstep(1.05, 0.88, y) * 0.35 + (Math.abs(x) > 0.42 ? 0.3 : 0); }
    out.color.push(...c); out.aSurf.push(kind, ao, clamp(sale, 0, 1), L); this.poids(x, y, z, L, out);
  }
}

/** Renvoie les tableaux d'attributs du maillage complet. fin : 1 = gros plan, 2 = grossier. */
export function sculpter({ fin = 1 } = {}) {
  const b = new Corps(), parts = [], zone = (lo, hi, c) => { b.lo = lo; b.hi = hi; parts.push(mesh(b, c, { lip: 1.5, pad: 0.10 })); };
  zone([-0.115, 1.515, -0.140], [0.115, 1.800, 0.190], 0.0034 * Math.max(1, fin * 0.8)); zone([-0.44, 0.0, -0.36], [0.44, 1.528, 0.36], 0.0098 * fin); for (const s of [1, -1]) zone(s > 0 ? [0.425, 0.74, -0.10] : [-0.72, 0.74, -0.10], s > 0 ? [0.72, 1.20, 0.12] : [-0.425, 1.20, 0.12], 0.0055 * fin); void TAU; return join(parts);
}
