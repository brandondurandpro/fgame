// Boîte à outils : hasard, bruit, contours 2D et `Lot`, qui accumule des pièces dans une seule géométrie.
import * as THREE from 'three';
import { clamp, lerp, doux, suite, hasard, bruit, fbm } from './calcul.js';
export { clamp, lerp, doux, suite, hasard, bruit, fbm };
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** Courbe passant par des points [t, valeur], sans dépassement. */
export function courbe(pts) {
  const n = pts.length, d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((pts[i + 1][1] - pts[i][1]) / (pts[i + 1][0] - pts[i][0]));
  for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]));
  return x => {
    if (x <= pts[0][0]) return pts[0][1]; if (x >= pts[n - 1][0]) return pts[n - 1][1];
    let i = 0; while (x > pts[i + 1][0]) i++;
    const h = pts[i + 1][0] - pts[i][0], t = (x - pts[i][0]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * pts[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * pts[i + 1][1] + (t3 - t2) * h * m[i + 1];
  };
}

/** Couleur sRVB '#rrggbb' en composantes linéaires. */
export const teinte = (hex, k = 1) => { const c = new THREE.Color(hex); return [c.r * k, c.g * k, c.b * k]; };

// ---------------------------------------------------------------- contours 2D
/** Polygone aux coins arrondis ; rayon commun ou [rayon par coin]. */
export function arrondi(pts, rayon, seg = 8) {
  const out = [], n = pts.length;
  for (let i = 0; i < n; i++) {
    const p = pts[i], a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], r = Array.isArray(rayon) ? rayon[i] : rayon;
    const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
    const ua = [(a[0] - p[0]) / la, (a[1] - p[1]) / la], ub = [(b[0] - p[0]) / lb, (b[1] - p[1]) / lb];
    const ang = Math.acos(clamp(ua[0] * ub[0] + ua[1] * ub[1], -1, 1)), t = Math.min(r / Math.tan(ang / 2), la * 0.49, lb * 0.49);
    for (let k = 0; k <= seg; k++) { const s = k / seg, A = [p[0] + ua[0] * t, p[1] + ua[1] * t], B = [p[0] + ub[0] * t, p[1] + ub[1] * t]; const i1 = (1 - s) * (1 - s), i2 = 2 * s * (1 - s) * 0.82, i3 = s * s, w = i1 + i2 + i3; out.push([(A[0] * i1 + p[0] * i2 + B[0] * i3) / w, (A[1] * i1 + p[1] * i2 + B[1] * i3) / w]); }
  }
  return out;
}
/** Redécoupe un contour en pas réguliers. */
export function regulier(pts, pas, ferme = true) {
  const out = [], n = pts.length;
  for (let i = 0; i < (ferme ? n : n - 1); i++) { const a = pts[i], b = pts[(i + 1) % n], k = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / pas)); for (let j = 0; j < k; j++) out.push([lerp(a[0], b[0], j / k), lerp(a[1], b[1], j / k)]); }
  if (!ferme) out.push(pts[n - 1]);
  return out;
}
export const cercle = (cx, cy, rx, ry = rx, n = 32, e = 2) => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); return [cx + rx * Math.sign(c) * Math.abs(c) ** (2 / e), cy + ry * Math.sign(s) * Math.abs(s) ** (2 / e)]; });
export function dedans(p, x, y) { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > y !== p[j][1] > y && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; }
export function proche(p, x, y) {
  let best = Infinity, q = null;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const ax = p[j][0], ay = p[j][1], dx = p[i][0] - ax, dy = p[i][1] - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)), X = ax + dx * t, Y = ay + dy * t, d = (X - x) ** 2 + (Y - y) ** 2; if (d < best) { best = d; q = [X, Y]; } }
  return { d: Math.sqrt(best), x: q[0], y: q[1] };
}

// ---------------------------------------------------------------- accumulateur
class Tampon {
  constructor(t) { this.t = t; this.a = new Float32Array(4096 * t); this.n = 0; }
  push(...v) { if (this.n + v.length > this.a.length) { const b = new Float32Array(this.a.length * 2); b.set(this.a); this.a = b; } for (const x of v) this.a[this.n++] = x; }
  attribut() { return new THREE.BufferAttribute(this.a.slice(0, this.n), this.t); }
}

/**
 * Pièces fusionnées partageant une matière. Attributs, en plus de position, normale et uv (en mètres) :
 *   color : teinte de la peinture ;
 *   aU    : usure (rouille ou peinture restante), creux sale, hasard de la pièce, option de la matière ;
 *   aL    : métal → métallisé, rugosité, boue, 0 ; bois → position en long, longueur, position en travers, largeur.
 */
export class Lot {
  constructor() { this.p = new Tampon(3); this.n = new Tampon(3); this.uv = new Tampon(2); this.c = new Tampon(3); this.u = new Tampon(4); this.l = new Tampon(4); this.i = []; this.m = new THREE.Matrix4(); this.pile = []; this.s = { c: [1, 1, 1], u: [0, 0, 0, 0], l: [0, 0.6, 1, 0] }; this.nm = new THREE.Matrix3(); }
  get nb() { return this.p.n / 3; }
  entrer(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, e = 1) { this.pile.push(this.m.clone()); const s = typeof e === 'number' ? V(e, e, e) : V(...e); this.m.multiply(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), s)); this.nm.getNormalMatrix(this.m); return this; }
  sortir() { this.m = this.pile.pop(); this.nm.getNormalMatrix(this.m); return this; }
  dans(pose, f) { this.entrer(...pose); f(this); return this.sortir(); }
  /** Style courant : { c: teinte, u: [...], l: [...] }, fusionné avec le précédent. */
  style(o) { this.s = { ...this.s, ...o }; return this; }
  sommet(p, n, u = 0, v = 0, S = this.s) {
    const a = _a.copy(p).applyMatrix4(this.m), b = _b.copy(n).applyMatrix3(this.nm).normalize(); this.p.push(a.x, a.y, a.z); this.n.push(b.x, b.y, b.z); this.uv.push(u, v); this.c.push(...S.c); this.u.push(...S.u); this.l.push(...S.l); return this.nb - 1;
  }
  /** Le sens de rotation est déduit des normales des sommets. */
  tri(a, b, c) {
    const p = this.p.a, n = this.n.a, A = a * 3, B = b * 3, C = c * 3, ux = p[B] - p[A], uy = p[B + 1] - p[A + 1], uz = p[B + 2] - p[A + 2], vx = p[C] - p[A], vy = p[C + 1] - p[A + 1], vz = p[C + 2] - p[A + 2];
    const s = (uy * vz - uz * vy) * (n[A] + n[B] + n[C]) + (uz * vx - ux * vz) * (n[A + 1] + n[B + 1] + n[C + 1]) + (ux * vy - uy * vx) * (n[A + 2] + n[B + 2] + n[C + 2]); if (s >= 0) this.i.push(a, b, c); else this.i.push(a, c, b);
  }

  /**
   * Surface P(u, v) échantillonnée sur les lignes `us` × `vs`.
   * trous : polygones retirés (en u, v), dont le bord est recollé au contour ; garde : polygone hors duquel tout est retiré.
   * usure(u, v) → [usure, creux] ; envers inverse le côté visible.
   */
  nappe(us, vs, P, { trous = [], garde = null, usure = null, envers = false, uv = null, su = 1, sv = 1, eps = 1e-3 } = {}) {
    const nu = us.length, nv = vs.length, hors = new Uint8Array(nu * nv), id = new Int32Array(nu * nv).fill(-1), T = trous.map(t => t.map(q => [q[0] * su, q[1] * sv])), K = garde && garde.map(q => [q[0] * su, q[1] * sv]);
    const which = new Int16Array(nu * nv).fill(-1), S = this.s;
    if (T.length || K) for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const x = us[i] * su, y = vs[j] * sv; if (K && !dedans(K, x, y)) { hors[j * nu + i] = 1; which[j * nu + i] = -2; } T.forEach((t, k) => { if (dedans(t, x, y)) { hors[j * nu + i] = 1; which[j * nu + i] = k; } }); }
    const put = (i, j) => {
      const k = j * nu + i; if (id[k] >= 0) return id[k];
      let u = us[i], v = vs[j]; if (hors[k]) { const q = proche(which[k] === -2 ? K : T[which[k]], u * su, v * sv); u = q.x / su; v = q.y / sv; }
      const p = P(u, v), n = V(); for (let e = eps, t = 0; t < 3 && n.lengthSq() < 1e-16; t++, e *= 6) n.crossVectors(P(u + e, v).clone().sub(P(u - e, v)), P(u, v + e).clone().sub(P(u, v - e))); n.normalize(); if (envers) n.negate();
      const w = usure ? usure(u, v) : null, s = w ? { c: w[3] || S.c, u: [S.u[0] + w[0], Math.max(S.u[1], w[1] || 0), S.u[2], S.u[3]], l: w[2] == null ? S.l : [S.l[0], S.l[1], w[2], S.l[3]] } : S, t = uv ? uv(u, v) : [u, v];
      return id[k] = this.sommet(p, n, t[0], t[1], s);
    };
    const tri = (a, b, c) => { if (hors[a[1] * nu + a[0]] && hors[b[1] * nu + b[0]] && hors[c[1] * nu + c[0]]) return; const x = put(...a), y = put(...b), z = put(...c); if (envers) this.tri(x, z, y); else this.tri(x, y, z); };
    for (let j = 0; j < nv - 1; j++) for (let i = 0; i < nu - 1; i++) { const a = [i, j], b = [i + 1, j], c = [i + 1, j + 1], d = [i, j + 1]; if ((i + j) % 2) { tri(a, b, d); tri(b, c, d); } else { tri(a, b, c); tri(a, c, d); } }
    return this;
  }
  /** Solide de révolution autour de Y ; profil : [[rayon, y], ...] de bas en haut côté extérieur. */
  tour(profil, seg = 32, { vif = true, usure = null, arc = Math.PI * 2 } = {}) {
    for (let k = 0; k < profil.length - 1; k++) {
      const [r0, y0] = profil[k], [r1, y1] = profil[k + 1], l = Math.hypot(r1 - r0, y1 - y0); if (l < 1e-6) continue;
      const nrm = q => { const [a, b] = q; const L = Math.hypot(a, b) || 1; return [a / L, b / L]; }, seul = nrm([y1 - y0, r0 - r1]);
      const moy = (x, y) => { const L = Math.hypot(y[0] - x[0], y[1] - x[1]) || 1; return [(y[1] - x[1]) / L, (x[0] - y[0]) / L]; };
      const lissage = (a, b) => a[0] * b[0] + a[1] * b[1] > (vif === true ? 0.82 : vif) ? nrm([a[0] + b[0], a[1] + b[1]]) : null;
      const n0 = k > 0 && lissage(moy(profil[k - 1], profil[k]), seul) || seul, n1 = k < profil.length - 2 && lissage(seul, moy(profil[k + 1], profil[k + 2])) || seul, S = this.s;
      const base = this.nb;
      for (let i = 0; i <= seg; i++) { const a = i / seg * arc, c = Math.cos(a), s = Math.sin(a); for (const [r, y, n, t] of [[r0, y0, n0, 0], [r1, y1, n1, 1]]) { const w = usure ? usure(a, k + t) : null; this.sommet(V(c * r, y, s * r), V(n[0] * c, n[1], n[0] * s), a * 0.3, y, w ? { ...S, u: [S.u[0] + w[0], Math.max(S.u[1], w[1] || 0), S.u[2], S.u[3]] } : S); } }
      for (let i = 0; i < seg; i++) { const a = base + i * 2; this.tri(a, a + 1, a + 2); this.tri(a + 1, a + 3, a + 2); }
    }
    return this;
  }
  /**
   * Profil [[côté, hors], ...] balayé le long d'un chemin ; `normale(i)` donne la direction « hors » en chaque point.
   * Les arêtes du profil restent vives sauf si `lisse`.
   */
  balayage(chemin, normale, profil, { ferme = false, lisse = false, bouts = true, usure = null, k = null } = {}) {
    const n = chemin.length, F = [], np = profil.length;
    for (let i = 0; i < n; i++) {
      const a = chemin[ferme ? (i + n - 1) % n : Math.max(0, i - 1)], b = chemin[ferme ? (i + 1) % n : Math.min(n - 1, i + 1)], t = b.clone().sub(a).normalize(), N = (typeof normale === 'function' ? normale(i) : normale).clone(); N.addScaledVector(t, -N.dot(t)).normalize(); F.push({ p: chemin[i], t, N, B: t.clone().cross(N) });
    }
    const S = this.s, pt = (i, q) => { const f = F[i], e = k ? k(i / (n - 1)) : 1; return f.p.clone().addScaledVector(f.B, q[0] * e).addScaledVector(f.N, q[1] * e); };
    let lon = 0; const L = F.map((f, i) => i ? lon += f.p.distanceTo(F[i - 1].p) : 0);
    for (let s = 0; s < np - 1; s++) {
      const a = profil[s], b = profil[s + 1], d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...d); if (l < 1e-7) continue; const nn = [d[1] / l, -d[0] / l];
      const mix = (q, z) => { if (!lisse) return nn; const e = [z[0] - q[0], z[1] - q[1]], m = Math.hypot(...e) || 1; return [nn[0] + e[1] / m, nn[1] - e[0] / m]; };
      const na = s > 0 ? mix(profil[s - 1], a) : lisse && profil[0][0] === profil[np - 1][0] && profil[0][1] === profil[np - 1][1] ? mix(profil[np - 2], a) : nn, nb = s < np - 2 ? mix(b, profil[s + 2]) : lisse && profil[0][0] === profil[np - 1][0] && profil[0][1] === profil[np - 1][1] ? mix(b, profil[1]) : nn, base = this.nb;
      for (let i = 0; i <= (ferme ? n : n - 1); i++) { const f = F[i % n]; for (const [q, m, w] of [[a, na, 0], [b, nb, 1]]) { const z = usure ? usure(i / n, s + w) : null; this.sommet(pt(i % n, q), f.B.clone().multiplyScalar(m[0]).addScaledVector(f.N, m[1]), s * 0.05 + w * l, L[i % n], z ? { ...S, u: [S.u[0] + z[0], Math.max(S.u[1], z[1] || 0), S.u[2], S.u[3]] } : S); } }
      for (let i = 0; i < (ferme ? n : n - 1); i++) { const q = base + i * 2; this.tri(q, q + 2, q + 1); this.tri(q + 1, q + 2, q + 3); }
    }
    if (bouts && !ferme) for (const e of [0, n - 1]) { const f = F[e], t = f.t.clone().multiplyScalar(e ? 1 : -1), c = profil.reduce((q, r) => [q[0] + r[0] / np, q[1] + r[1] / np], [0, 0]), o = this.sommet(pt(e, c), t, 0, 0), ids = profil.map(q => this.sommet(pt(e, q), t, q[0], q[1])); for (let s = 0; s < np - 1; s++) if (e) this.tri(o, ids[s + 1], ids[s]); else this.tri(o, ids[s], ids[s + 1]); }
    return this;
  }
  /** Tube le long de points (Vector3). */
  tube(pts, r, { seg = 8, pas = 0.05, tendu = 0.5, ferme = false } = {}) {
    const c = new THREE.CatmullRomCurve3(pts, ferme, 'catmullrom', tendu), n = Math.max(2, Math.ceil(c.getLength() / pas)), P = c.getSpacedPoints(n); if (ferme) P.pop();
    let N = Math.abs(c.getTangent(0).y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0); const L = P.map((p, i) => { const t = P[Math.min(P.length - 1, i + 1)].clone().sub(P[Math.max(0, i - 1)]).normalize(); N = N.clone().addScaledVector(t, -N.dot(t)).normalize(); return N; });
    const prof = Array.from({ length: seg + 1 }, (_, i) => { const a = -i / seg * Math.PI * 2; return [Math.cos(a) * r, Math.sin(a) * r]; }); prof[seg] = prof[0];
    return this.balayage(P, i => L[i], prof.reverse(), { lisse: true, ferme });
  }
  /** Boîte chanfreinée centrée. Les chanfreins reçoivent plus d'usure. */
  boite(w, h, d, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, ch = Math.min(w, h, d) * 0.12, arete = 0.35 } = {}) {
    this.entrer(x, y, z, ry, rx, rz); const e = [w / 2, h / 2, d / 2], S = this.s, vif = { ...S, u: [S.u[0] >= 0 ? S.u[0] + arete : S.u[0], S.u[1], S.u[2], S.u[3]] };
    const axe = (a, s) => { const v = [0, 0, 0]; v[a] = s; return v; };
    const poly = (pts, n, st) => { const N = V(...n).normalize(), ids = pts.map(q => this.sommet(V(...q), N, Math.abs(n[0]) > 0.7 ? q[2] : q[0], Math.abs(n[1]) > 0.7 ? q[2] : q[1], st)); const c = V(...pts[1]).sub(V(...pts[0])).cross(V(...pts[2]).sub(V(...pts[0]))).dot(N) > 0; for (let i = 1; i < ids.length - 1; i++) if (c) this.tri(ids[0], ids[i], ids[i + 1]); else this.tri(ids[0], ids[i + 1], ids[i]); };
    for (let a = 0; a < 3; a++) for (const s of [-1, 1]) { const b = (a + 1) % 3, c = (a + 2) % 3, q = (i, j) => { const v = [0, 0, 0]; v[a] = s * e[a]; v[b] = i * (e[b] - ch); v[c] = j * (e[c] - ch); return v; }; poly([q(-1, -1), q(1, -1), q(1, 1), q(-1, 1)], axe(a, s), S); }
    if (ch > 0) {
      for (let a = 0; a < 3; a++) { const b = (a + 1) % 3, c = (a + 2) % 3; for (const s of [-1, 1]) for (const t of [-1, 1]) { const q = (i, k) => { const v = [0, 0, 0]; v[a] = i * (e[a] - ch); v[b] = s * (e[b] - (k ? ch : 0)); v[c] = t * (e[c] - (k ? 0 : ch)); return v; }, n = [0, 0, 0]; n[b] = s; n[c] = t; poly([q(-1, 0), q(1, 0), q(1, 1), q(-1, 1)], n, vif); } }
      for (const s of [-1, 1]) for (const t of [-1, 1]) for (const r of [-1, 1]) poly([[s * e[0], t * (e[1] - ch), r * (e[2] - ch)], [s * (e[0] - ch), t * e[1], r * (e[2] - ch)], [s * (e[0] - ch), t * (e[1] - ch), r * e[2]]], [s, t, r], vif);
    }
    return this.sortir();
  }
  /** Cylindre de A à B. */
  cylindre(A, B, r0, r1 = r0, seg = 16, { ch = Math.min(r0, r1) * 0.12 } = {}) {
    const d = B.clone().sub(A), l = d.length(), q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()); this.pile.push(this.m.clone()); this.m.multiply(new THREE.Matrix4().compose(A, q, V(1, 1, 1))); this.nm.getNormalMatrix(this.m);
    this.tour([[0, 0], [r0 - ch, 0], [r0, ch], [r1, l - ch], [r1 - ch, l], [0, l]].map(([r, y]) => [Math.max(0, r), y]), seg); return this.sortir();
  }
  /**
   * Planche ou poutre de A à B : gauchie, bouts irréguliers, uv de fil de bois décalées par pièce.
   * h : largeur selon `haut` ; e : épaisseur ; courbe : flèche ; vrille : torsion ; coin : inclinaison du dessus (bardage).
   */
  barre(A, B, h, e, { haut = V(0, 1, 0), r = this.r, courbe: fl = 0.004, vrille = 0.01, ch = Math.min(h, e) * 0.1, bout = 0.004, creux = 0, coin = 0, uv = true } = {}) {
    const X = B.clone().sub(A), L = X.length(); X.normalize(); const Y = haut.clone().addScaledVector(X, -haut.dot(X)).normalize(), Z = X.clone().cross(Y), n = Math.max(1, Math.min(14, Math.ceil(L / 0.4)));
    const y = h / 2, z = e / 2, prof = [[-y + ch, z], [y - ch, z - coin], [y, z - ch - coin], [y, -z + ch], [y - ch, -z], [-y + ch, -z], [-y, -z + ch], [-y, z - ch]], S = this.s, g = r.entre(0, 40), g2 = r.entre(0, 40), ou = uv ? r.entre(0, 7) : 0, ov = uv ? r.entre(0, 7) : 0, al = r();
    const b0 = [r.pm(bout), r.pm(bout)], b1 = [r.pm(bout), r.pm(bout)];
    const dep = (t, q) => { const s = t * L, f1 = (bruit(g + s * 0.55) - 0.5) * 2 * fl * Math.min(1, L), f2 = (bruit(g2 + s * 0.5) - 0.5) * 2 * fl * 0.6 * Math.min(1, L), a = (bruit(g + 9 + s * 0.4) - 0.5) * 2 * vrille, c = Math.cos(a), k = Math.sin(a), Yy = q[0] * c - q[1] * k + f2, Zz = q[0] * k + q[1] * c + f1, fin = t === 0 ? lerp(b0[0], b0[1], q[0] / h + 0.5) : t === 1 ? lerp(b1[0], b1[1], q[0] / h + 0.5) : 0; return A.clone().addScaledVector(X, s + fin).addScaledVector(Y, Yy).addScaledVector(Z, Zz); };
    let per = 0;
    for (let i = 0; i < 8; i++) {
      const a = prof[i], b = prof[(i + 1) % 8], l = Math.hypot(b[0] - a[0], b[1] - a[1]), N = Y.clone().multiplyScalar((a[1] - b[1]) / -l * -1).addScaledVector(Z, (b[0] - a[0]) / l), arete = i % 2; const base = this.nb; if (N.dot(Y.clone().multiplyScalar(a[0] + b[0]).addScaledVector(Z, a[1] + b[1])) < 0) N.negate();
      for (let k = 0; k <= n; k++) { const t = k / n; for (const [q, w] of [[a, 0], [b, 1]]) this.sommet(dep(t, q), N, ou + per + w * l, ov + t * L, { c: S.c, u: [arete ? S.u[0] * 0.45 : S.u[0], Math.max(creux, S.u[1]), al, S.u[3]], l: [t * L, L, w * l, l] }); }
      for (let k = 0; k < n; k++) { const q = base + k * 2; this.tri(q, q + 2, q + 1); this.tri(q + 1, q + 2, q + 3); }
      per += l;
    }
    for (const t of [0, 1]) { const N = X.clone().multiplyScalar(t ? 1 : -1), ids = prof.map(q => this.sommet(dep(t, q), N, ou + q[0], ov + q[1], { c: S.c, u: [0, Math.max(0.35, creux), al, S.u[3]], l: [0, L, q[0] + y, h] })); for (let i = 1; i < 7; i++) if (t) this.tri(ids[0], ids[i], ids[i + 1]); else this.tri(ids[0], ids[i + 1], ids[i]); }
    return this;
  }
  /** Ajoute une géométrie Three.js existante. */
  geo(g) { const p = g.attributes.position, n = g.attributes.normal, t = g.attributes.uv, b = this.nb; for (let i = 0; i < p.count; i++) this.sommet(V().fromBufferAttribute(p, i), V().fromBufferAttribute(n, i), t ? t.getX(i) : 0, t ? t.getY(i) : 0); const ix = g.index ? g.index.array : Array.from({ length: p.count }, (_, i) => i); for (let i = 0; i < ix.length; i += 3) this.tri(b + ix[i], b + ix[i + 1], b + ix[i + 2]); return this; }
  geometrie() {
    const g = new THREE.BufferGeometry(); for (const [k, t] of [['position', this.p], ['normal', this.n], ['uv', this.uv], ['color', this.c], ['aU', this.u], ['aL', this.l]]) g.setAttribute(k, t.attribut()); g.setIndex(new THREE.BufferAttribute(new Uint32Array(this.i), 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
  maillage(mat, nom = '') { const m = new THREE.Mesh(this.geometrie(), mat); m.name = nom; m.castShadow = m.receiveShadow = true; return m; }
}
const _a = V(), _b = V();
