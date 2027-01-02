// Relief de la cour et de la campagne : cour boueuse, flaques, ornières, boucle de piste. Sans dépendance (tourne dans des workers).
import { bruit, fbm, clamp, lerp, doux } from './calcul.js';

export const EAU = -0.045, DEMI = 185;
export const CAMION = { x: 0.6, z: 0.4, ry: 0.50 }, MAISON = { x: -2.2, z: -9.6, ry: 0.10 };
/** Emprise de l'escalier du bunker, dans le repère de la maison. */
export const PUITS = { x0: -1.45, x1: 3.30, z0: -6.05, z1: -4.85 };
const FLAQUES = [[3.9, 3.9, 1.35, 0.85, 0.5], [2.7, 5.2, 0.8, 0.5, -0.4], [-3.4, 3.2, 1.0, 0.55, 0.9], [-4.6, -2.6, 1.5, 0.8, 0.2], [5.6, -2.8, 1.7, 0.9, -0.5], [0.4, 8.6, 1.2, 0.6, 0.2], [7.5, 6.5, 1.6, 1.0, 0.7]];
const lisser = (P, ferme = false) => { const o = [], n = P.length, k = i => ferme ? P[(i + n) % n] : P[clamp(i, 0, n - 1)]; for (let i = 0; i < (ferme ? n : n - 1); i++) { const a = k(i - 1), b = k(i), c = k(i + 1), d = k(i + 2), m = Math.max(2, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / 4)); for (let j = 0; j < m; j++) { const t = j / m, q = u => 0.5 * (2 * b[u] + (c[u] - a[u]) * t + (2 * a[u] - 5 * b[u] + 4 * c[u] - d[u]) * t * t + (3 * b[u] - a[u] - 3 * c[u] + d[u]) * t * t * t); o.push([q(0), q(1)]); } } o.push(ferme ? o[0] : P[n - 1]); return o; };
export const BOUCLE = lisser([[-16, 9.5], [-8, 6.8], [-2, 6.4], [4, 7.4], [10, 9.6], [18, 13], [34, 21], [58, 20], [82, 4], [92, -30], [76, -64], [38, -86], [-8, -80], [-46, -64], [-70, -30], [-62, 4], [-40, 15]], true);
export const ACCES = lisser([[13, 11], [9.6, 9.0], [6.2, 5.8], [3.2, 4.0], [1.9, 2.8], [0.6, 0.4], [-0.6, -1.8], [-2.6, -4.2], [-6.5, -5.0], [-14, -4.0]], false);
/** Route de la ferme à la ville : elle quitte l'est de la boucle et finit dans les ornières de la grande rue. */
export const ROUTE = lisser([[92, -30], [106, -30.4], [128, -34], [156, -41], [186, -43], [211, -39.5], [232, -37.4], [254, -37.5]]);
/** Bande de sol entre la grille de la cour et celle de la ville (voir route.js). */
export const PASSAGE = { x0: DEMI, x1: 230, z0: -100, z1: 130 };
/** Écart signé à la route, 99 loin d'elle. */
export const versRoute = (x, z) => x < 55 || x > 300 || z < -130 || z > 50 ? 99 : vers(ROUTE, x, z)[0];
/** Distance à l'emprise des rues, nulle dedans. */
export const horsVille = (x, z) => Math.hypot(Math.max(VILLE.x + VILLE.u0 - x, 0, x - VILLE.x - VILLE.u1), Math.max(VILLE.z + VILLE.v0 - z, 0, z - VILLE.z - VILLE.v1));
/** 0 dans la ville et sous ses tours lointaines, 1 là où les collines peuvent se dresser. */
export const plat = (x, z) => doux(12, 110, Math.hypot(Math.max(230 - x, 0, x - 630), Math.max(-135 - z, 0, z - 150)));
export function vers(P, x, z) { let m = 1e9, sg = 1, L = 0, l = 0; for (let i = 0; i < P.length - 1; i++) { const ax = P[i][0], az = P[i][1], dx = P[i + 1][0] - ax, dz = P[i + 1][1] - az, n = dx * dx + dz * dz, s = Math.sqrt(n), t = clamp(((x - ax) * dx + (z - az) * dz) / n), px = x - ax - dx * t, pz = z - az - dz * t, d = px * px + pz * pz; if (d < m) { m = d; sg = px * dz - pz * dx < 0 ? -1 : 1; L = l + t * s; } l += s; } return [Math.sqrt(m) * sg, L]; }
const roues = (() => { const c = Math.cos(CAMION.ry), s = Math.sin(CAMION.ry); return [[0.84, 1.49], [-0.84, 1.49], [0.84, -1.49], [-0.84, -1.49]].map(([x, z]) => [CAMION.x + x * c + z * s, CAMION.z - x * s + z * c]); })();
export const versMaison = (x, z) => { const dx = x - MAISON.x, dz = z - MAISON.z, k = Math.cos(MAISON.ry), s = Math.sin(MAISON.ry); return [dx * k - dz * s, dx * s + dz * k]; };
export const deMaison = (u, v) => { const k = Math.cos(MAISON.ry), s = Math.sin(MAISON.ry); return [MAISON.x + u * k + v * s, MAISON.z - u * s + v * k]; };
const cour = (x, z) => 1 - doux(7.5, 14, Math.hypot(x * 0.82 - 0.5, (z - 1) * 0.95) + (fbm(x * 0.25, z * 0.25, 4) - 0.5) * 7);

/** Les deux villages dans les bois : centre, rayon, sentier depuis la piste. */
export const VILLAGES = [
  { cle: 'fort', nom: 'Les Palissades', x: -118, z: -28, r: 30, sentier: [[-70, -30], [-80, -28], [-88, -28]] },
  { cle: 'perche', nom: 'Les Hautes-Branches', x: 72, z: 96, r: 30, sentier: [[34, 21], [46, 45], [58.4, 69]] },
];
/** Le village qui contient le point (à m près), ou null. */
export const village = (x, z, m = 0) => VILLAGES.find(q => Math.hypot(x - q.x, z - q.z) < q.r + m) || null;
/** Distance au sentier le plus proche. */
export const versSentier = (x, z) => Math.min(...VILLAGES.map(q => Math.hypot(x - q.x, z - q.z) > 110 ? 999 : Math.abs(vers(q.sentier, x, z)[0])));

/** [hauteur, humidité, cour (1) ou nature (0), écart signé à la piste, distance le long de la piste] */
export function relief(x, z) {
  const c = cour(x, z), loin = Math.hypot(x, z), fin = 1 - doux(15, 26, loin); let hum = 0;
  let h = (fbm(x * 0.16, z * 0.16, 1) - 0.5) * 0.22 + 0.012; if (fin > 0) h += fin * ((fbm(x * 0.9, z * 0.9, 2) - 0.5) * 0.085 + (fbm(x * 3.4, z * 3.4, 3, 3) - 0.5) * 0.045 * c);
  const [d, l] = vers(BOUCLE, x, z), [e, m] = vers(ACCES, x, z), rte = Math.abs(versRoute(x, z)), surRoute = rte < Math.abs(d), ecart = surRoute ? rte : Math.abs(d);
  // au loin : vallons doux, la piste restant presque plane
  h += doux(16, 70, loin) * ((fbm(x * 0.017, z * 0.017, 6, 3) - 0.42) * 9 * doux(3, 22, ecart) + (fbm(x * 0.017, z * 0.017, 6, 2) - 0.42) * 3.0 + 0.30); h = lerp(h, Math.max(h, 0.05), doux(13, 20, loin));
  if (loin < 16) for (const [fx, fz, a, b, r] of FLAQUES) { const dx = x - fx, dz = z - fz, u = (dx * Math.cos(r) + dz * Math.sin(r)) / a, v = (-dx * Math.sin(r) + dz * Math.cos(r)) / b, q = Math.hypot(u, v) + (fbm(x * 1.3, z * 1.3, 8, 3) - 0.5) * 0.9; h -= 0.105 * doux(1.15, 0.35, q); hum = Math.max(hum, doux(2.1, 0.9, q)); }
  if (fin > 0) for (const [D, L, k] of [[e, m, 1], [d, l, 0.62]]) { const w = (fbm(L * 0.4, 3, 0, 2) - 0.5) * 0.16, a = Math.abs(Math.abs(D + w) - 0.84); if (a > 0.6) continue; const cr = doux(0.19, 0.10, a), bo = Math.exp(-(((a - 0.21) / 0.065) ** 2)), sc = 0.5 + 0.5 * Math.sin(L * 34 + (D > 0 ? 1.6 : 0) + Math.sign(Math.abs(D) - 0.84) * a * 22); h += fin * k * (-0.062 * cr + 0.036 * bo * (0.5 + bruit(L * 5, D * 4)) + 0.012 * cr * sc); hum = Math.max(hum, fin * k * 0.75 * doux(0.42, 0.12, a)); }
  if (loin < 6) for (const [rx, rz] of roues) { const q = Math.hypot(x - rx, z - rz); h = lerp(h, 0.012 + 0.03 * Math.exp(-(((q - 0.36) / 0.09) ** 2)), doux(0.55, 0.22, q)); }
  const [u, v] = versMaison(x, z); h = lerp(h, 0.02, doux(1.2, 0, Math.max(Math.abs(u + 0.9) - 6, Math.abs(v + 1.6) - 4.8)));
  const piste = 1 - doux(1.5, 3.2, ecart + (fbm(x * 0.7, z * 0.7, 5, 2) - 0.5) * 1.2); let mouille = hum * c, terre = Math.max(c, piste);
  // vers l'est, le terrain s'aplanit le long de la route puis se fond dans le sol des rues
  if (x > 130) { const pres = 1 - doux(16, 70, Math.min(rte, horsVille(x, z))); h = lerp(h, 0.01, doux(130, 215, x) * pres); if (x > 205) { const V = reliefVille(x, z), k = doux(205, 230, x) * pres; h = lerp(h, V[0], k); mouille = lerp(mouille, V[1], k); terre = lerp(terre, V[2], k); } }
  // villages : terrain aplani et terre battue, sentiers depuis la piste
  for (const q of VILLAGES) { const k = 1 - doux(q.r - 2, q.r + 14, Math.hypot(x - q.x, z - q.z)); if (k > 0) { h = lerp(h, 0.3, k); mouille *= 1 - k; terre = Math.max(terre, k * (q.cle === 'fort' ? 0.75 : 0.35)); } }
  if (loin > 30) terre = Math.max(terre, 1 - doux(1.1, 2.6, versSentier(x, z)));
  return [h, mouille, terre, surRoute ? -Math.min(rte, 9) : Math.abs(d) < Math.abs(e) || fin <= 0 ? clamp(d, -9, 9) : 99, l];
}
/** Lignes de la grille : serrées au centre, lâches au loin. */
export const axe = N => { const o = new Float32Array(N + 1); for (let i = 0; i <= N; i++) { const t = i / N * 2 - 1; o[i] = Math.sign(t) * (Math.abs(t) * 10 + Math.abs(t) ** 4.2 * (DEMI - 10)); } return o; };
export function bande(N, j0, j1) { const ax = axe(N), n = N + 1, out = new Float32Array(n * (j1 - j0) * 5); let o = 0; for (let j = j0; j < j1; j++) for (let i = 0; i < n; i++, o += 5) out.set(relief(ax[i], ax[j]), o); return out; }

/** Relief lointain, au-delà de la cour : la campagne se relève en collines boisées. */
export function colline(x, z) { const r = Math.hypot(x, z), a = Math.atan2(z, x), m = doux(170, 1050, r), c = 0.55 + 0.45 * Math.sin(a * 2 + 1.2) * Math.sin(a * 3 - 0.6); let h = r < 700 ? relief(x, z)[0] : 3; h += plat(x, z) * m * (26 + 118 * c * fbm(x * 0.0021, z * 0.0021, 12, 4) + 60 * (fbm(x * 0.0052, z * 0.0052, 13, 4) - 0.4)); return x > 218 ? lerp(h, -0.35, doux(218, 232, x) * (1 - doux(4, 50, Math.hypot(Math.max(x - 630, 0), Math.max(-135 - z, 0, z - 150))))) : h; }
/** Anneau de collines : na secteurs, rayons serrés près de la cour. */
export const RAYONS = Array.from({ length: 64 }, (_, i) => 172 * Math.pow(1500 / 172, i / 63));
export function anneau(na, i0, i1) { const o = new Float32Array((i1 - i0) * (na + 1)); let k = 0; for (let i = i0; i < i1; i++) for (let j = 0; j <= na; j++) { const a = j / na * Math.PI * 2, r = RAYONS[i], x = Math.cos(a) * r, z = Math.sin(a) * r; let h = colline(x, z); if (Math.max(Math.abs(x), Math.abs(z)) < DEMI + 3) h -= 1.2; else if (x > PASSAGE.x0 - 8 && x < PASSAGE.x1 && z > PASSAGE.z0 && z < PASSAGE.z1) h -= x < PASSAGE.x1 - 8 && z > PASSAGE.z0 + 12 && z < PASSAGE.z1 - 12 ? 1.2 : 0.3; o[k++] = h; } return o; }

/** Le lotissement des Pommiers, entre la cour et la piste : la rue (chaussée et trottoirs) et les huit parcelles. Tout est déjà plat là. */
export const RUE = [[9.6, -2], [18, -3.4], [23, -7], [28, -9.4], [34, -10], [88.6, -10]];
export const PARCELLES = [['n1', 30, 43], ['n2', 43, 56], ['n3', 56, 69], ['n4', 69, 82], ['s1', 28.8, 39], ['s2', 39, 52], ['s3', 52, 65], ['s4', 65, 78]].map(([cle, x0, x1]) => {
  const nord = cle[0] === 'n', s = nord ? 1 : -1, x = { n1: 31.2, n2: 44.2, n3: 56.2, n4: 71, s1: 29.4, s2: 42, s3: 53.2, s4: 66.4 }[cle], w = { n2: 8, s2: 8, s3: 8 }[cle] || 9;
  return { cle, x0, x1, z0: nord ? -26 : -6.2, z1: nord ? -13.8 : { s3: 9, s4: 6.5 }[cle] || 9, s, x, w, zf: nord ? -16.5 : -3.5 };
});
/** Le point est-il dans le lotissement (à m près) : une parcelle ou la rue. */
export const lotissement = (x, z, m = 0) => x > 9 - m && x < 90 + m && z > -26 - m && z < 9 + m && (PARCELLES.some(p => x > p.x0 - m && x < p.x1 + m && z > p.z0 - m && z < p.z1 + m) || Math.abs(vers(RUE, x, z)[0]) < 3.6 + m);
/** Sous une maison (ou son garage) : rien n'y pousse. */
export const dansMaison = (x, z, m = 0) => x > 28 && x < 82 && PARCELLES.some(p => { const b = p.zf - p.s * 7; return x > p.x - m && x < p.x + p.w + (p.cle === 'n3' ? 3.6 : 0) + m && z > Math.min(p.zf, b) - m && z < Math.max(p.zf, b) + m; });
/** Sur la chaussée ou ses trottoirs. */
export const surRue = (x, z, m = 3.5) => x > 9 && x < 90 && z > -15 && z < 3 && Math.abs(vers(RUE, x, z)[0]) < m;
/** Le segment qui part de o (direction d, longueur l) survole-t-il le lotissement ou la ferme : pour les balles et la caméra tirées de loin. */
export function versLotissement(o, d, l) {
  return [[8, 90, -28, 11], [RANCH.x0 - 1, RANCH.x1 + 1, RANCH.z0 - 1, RANCH.z1 + 1]].some(([x0, x1, z0, z1]) => {
    let a = 0, b = l; for (const [p, v, m, M] of [[o.x, d.x, x0, x1], [o.z, d.z, z0, z1]]) { if (Math.abs(v) < 1e-7) { if (p < m || p > M) return false; continue; } const u = (m - p) / v, w = (M - p) / v; a = Math.max(a, Math.min(u, w)); b = Math.min(b, Math.max(u, w)); }
    return a <= b;
  });
}

/** Le Ranch Rouge, la ferme à l’est du lotissement, de l’autre côté de la piste : son enclos, et le chemin qui prolonge la rue des Pommiers. Le terrain y est plat. */
export const RANCH = { x0: 95, x1: 143, z0: -25, z1: 24 };
export const CHEMIN = [[88.4, -10], [95, -10], [99, -8.6], [103, -5], [108, -2.8], [118, -2.2], [123, -1], [130, 0]];
/** La maison du ranch (coin sud-ouest de la façade, largeur vers l’est, profondeur vers le nord) et la grange. */
export const LOGIS = { x: 108, z: -10, w: 18, d: 12 }, GRANGE = { x0: 129, x1: 140, z0: -7, z1: 7 };
/** Le point est-il à la ferme (à m près) : dans l’enclos ou sur le chemin qui y mène. */
export const ranch = (x, z, m = 0) => x > RANCH.x0 - m && x < RANCH.x1 + m && z > RANCH.z0 - m && z < RANCH.z1 + m || x > 88 - m && x < RANCH.x0 + 1 && Math.abs(z + 10) < 2.5 + m;
/** Le lotissement ou la ferme : là où il y a des murs, et des morts qui restent chez eux. */
export const hameau = (x, z, m = 0) => lotissement(x, z, m) || ranch(x, z, m);
/** Bâti, terre battue ou labour de la ferme (à m près) : l’herbe haute n’y pousse pas. */
const NUS = [[108, 126, -22, -7.2], [129, 140, -7, 7], [99, 129, -7.4, 5], [124, 141, 9.5, 22], [97, 106.5, -23, -12.5], [134.5, 139.5, -17, -11], [99, 104.5, -8, -2]];
export const solNu = (x, z, m = 0) => x > 90 - m && (NUS.some(([x0, x1, z0, z1]) => x > x0 - m && x < x1 + m && z > z0 - m && z < z1 + m) || x < 131 + m && z > -13 && z < 3 && Math.abs(vers(CHEMIN, x, z)[0]) < 1.7 + m);

// ---------------------------------------------------------------- la ville, à l'est : repère local (u vers l'est, v vers le sud), centre en VILLE
export const VILLE = { x: 330, z: -40, u0: -100, u1: 175, v0: -40, v1: 150 }, TROTTOIR = 0.15;
/** Îlots bordés d'un trottoir : [u0, v0, u1, v1, rayon des coins]. */
export const ILOTS = [[-100, -40, 175, -7, 0.5], [5, 7, 92, 118, 4.5], [-100, 7, -10, 118, 4.5]];
export const enVille = (x, z, m = 0) => { const u = x - VILLE.x, v = z - VILLE.z; return u > VILLE.u0 - m && u < VILLE.u1 + m && v > VILLE.v0 - m && v < VILLE.v1 + m; };
/** Distance signée au bord d'un îlot, négative dessus. */
export const bordIlot = (u, v) => { let d = 1e9; for (const [a, b, c, e, r] of ILOTS) { const X = Math.abs(u - (a + c) / 2) - (c - a) / 2 + r, Y = Math.abs(v - (b + e) / 2) - (e - b) / 2 + r; d = Math.min(d, Math.hypot(Math.max(X, 0), Math.max(Y, 0)) + Math.min(Math.max(X, Y), 0) - r); } return d; };
const TRACES = [lisser([[-120, 2.6], [-60, 2.3], [-20, 2.9], [10, 2.0], [60, 2.7], [180, 2.2]]), lisser([[-120, -2.4], [-50, -2.9], [0, -2.0], [50, -2.8], [180, -2.4]]), lisser([[-70, 3.4], [-26, 2.4], [-13, 3.4], [-6.2, 8.5], [-4.6, 18], [-5.2, 50], [-4.4, 150]]), lisser([[70, -1.2], [24, -1.6], [8, 0.6], [1.4, 7.4], [-0.6, 17], [0.2, 50], [-0.8, 150]])];
const MARES = [[-9.5, 0.4, 2.6, 0.9, 0.12], [3.5, 3.2, 3.4, 0.8, -0.25], [-13.5, -3.6, 2.1, 0.7, 0.1], [-2.2, 12.5, 0.9, 2.6, 0.1], [14, -0.5, 3.4, 0.8, 0.05], [24, 4.4, 2.2, 0.7, 0], [-26, 1.2, 3.0, 0.9, -0.05], [-34, -4.4, 2.0, 0.6, 0], [38, 0.8, 3.6, 0.9, 0.04], [54, -3.4, 2.6, 0.8, 0], [-6.5, 30, 1.0, 3.2, 0], [1.5, 42, 0.9, 2.4, 0], [-48, 2.0, 3.4, 0.9, 0], [72, 2.4, 3.0, 1.0, 0]];
/** Même contenu que relief(), pour les rues boueuses. */
export function reliefVille(x, z) {
  const u = x - VILLE.x, v = z - VILLE.z, b = bordIlot(u, v); if (b < -0.6) return [-0.12, 0.2, 1, 2.8, 0];
  const fin = 1 - doux(24, 46, Math.hypot(u + 4, v - 2)); let hum = 0.35 + 0.3 * fbm(u * 0.11, v * 0.11, 41, 2), h = 0.004 + (fbm(u * 0.14, v * 0.14, 42) - 0.5) * 0.16 + fin * ((fbm(u * 1.1, v * 1.1, 43) - 0.5) * 0.07 + (fbm(u * 3.7, v * 3.7, 44, 2) - 0.5) * 0.035);
  h += 0.075 * doux(1.5, 0.1, b) * (0.4 + fbm(u * 0.5, v * 0.5, 45, 2)); for (const [a, c, p, q, r] of MARES) { const du = u - a, dv = v - c, s = Math.hypot((du * Math.cos(r) + dv * Math.sin(r)) / p, (-du * Math.sin(r) + dv * Math.cos(r)) / q) + (fbm(u * 0.9, v * 0.9, 46, 3) - 0.5) * 1.0; h -= 0.11 * doux(1.2, 0.35, s); hum = Math.max(hum, doux(2.4, 0.9, s)); }
  for (const P of TRACES) { const [D, L] = vers(P, u, v), a = Math.abs(Math.abs(D + (fbm(L * 0.35, 5, 7, 2) - 0.5) * 0.3) - 0.84); if (a > 0.7) continue; hum = Math.max(hum, 0.8 * doux(0.5, 0.12, a)); h += (0.3 + 0.7 * fin) * (-0.060 * doux(0.21, 0.09, a) + 0.042 * Math.exp(-(((a - 0.24) / 0.075) ** 2)) * (0.4 + bruit(L * 4, D * 4)) + 0.012 * doux(0.19, 0.1, a) * Math.sin(L * 34 + a * 22)); }
  return [h, hum, 1 - 0.22 * doux(0.9, 0.1, b), 2.8, 0];
}
/** Lignes de la grille de la ville, serrées autour du carrefour. */
export const axeVille = (N, c, a, b) => { const o = new Float32Array(N + 1); for (let i = 0; i <= N; i++) { const t = i / N * 2 - 1, k = Math.abs(t); o[i] = c + (t < 0 ? -1 : 1) * (k * 24 + k ** 3.6 * ((t < 0 ? c - a : b - c) - 24)); } return o; };
export const grilleVille = N => [axeVille(N, -4, VILLE.u0, VILLE.u1), axeVille(N, 2, VILLE.v0, VILLE.v1)];
export function bandeVille(N, j0, j1) { const [au, av] = grilleVille(N), n = N + 1, out = new Float32Array(n * (j1 - j0) * 5); let o = 0; for (let j = j0; j < j1; j++) for (let i = 0; i < n; i++, o += 5) out.set(reliefVille(au[i] + VILLE.x, av[j] + VILLE.z), o); return out; }
