// Charpente des Hautes-Branches : troncs géants, tabliers, rambardes, ponts de corde, escaliers, cabanes tressées et leurs collisions.
// Chaque fonction pose à la fois ce qu'on voit (dans des `Lot` par matière) et ce qui arrête (dans `monde`). Repère du monde.
import * as THREE from 'three';
import { equiper } from './matieres.js';
import { CASE, caseUv } from './feuillage.js';
import { V, Lot, hasard, teinte, clamp, lerp } from './outils.js';

const PI = Math.PI;
/** Largeur libre des ponts et des volées : les rambardes sont juste au-dehors. */
export const PONT = 1.4, VOLEE = 1.8;

/** L'écorce des arbres géants, sur les textures de la forêt : plus claire, plus en relief, moussue au pied seulement. */
export function ecorce(foret) { return equiper(new THREE.MeshStandardMaterial({ map: foret.map, normalMap: foret.normalMap, normalScale: new THREE.Vector2(1.6, 1.6), vertexColors: true, roughness: 0.95 }), { nom: 'ecorce-perche', surface: `{ float l = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(l) * vec3(1.08, 0.94, 0.76), 0.45) * 1.9 + vec3(0.012, 0.009, 0.006); vec4 n = texture2D(gBruit, vec2((vPw.x + vPw.z) * 0.23, vPw.y * 0.07)), m = texture2D(gBruit, vec2(vPw.x - vPw.z, vPw.y) * 0.31); diffuseColor.rgb *= 0.78 + 0.44 * n.g; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.11, 0.125, 0.045) * (0.6 + 0.8 * m.b), smoothstep(2.9, 0.3, vPw.y) * smoothstep(0.42, 0.68, m.r) * 0.8); }` }); }
/** Deux matières propres au village : clayonnage des murs et chaume des toits. uv en mètres. */
export function matieres() {
  const faire = (nom, surface) => equiper(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }), { nom, sommetDecl: 'varying vec2 vUv0;', sommet: 'vUv0 = uv;', decl: 'varying vec2 vUv0;', surface });
  return {
    tresse: faire('tresse', `{ vec2 q = vUv0 / vec2(0.17, 0.062); float rang = floor(q.y), f = fract(q.y) * 2.0 - 1.0, onde = 0.5 + 0.5 * sin((q.x + rang) * 3.14159), loin = smoothstep(0.25, 0.8, fwidth(q.y)); vec4 n = texture2D(gBruit, vec2(vUv0.x * 0.7, rang * 0.137)), m = texture2D(gBruit, vUv0 * 0.45); float h = sqrt(max(1.0 - f * f, 0.0)) * (0.35 + 0.65 * onde); diffuseColor.rgb *= mix(0.28 + 0.95 * h, 0.72, loin) * (0.6 + 0.8 * n.r) * (0.75 + 0.5 * m.g); normal = relief(-vViewPosition, normal, h * 0.012 * (1.0 - loin), faceDirection); }`),
    chaume: faire('chaume', `{ vec4 a = texture2D(gBruit, vec2(vUv0.x * 2.6, vUv0.y * 0.22)), b = texture2D(gBruit, vec2(vUv0.x * 9.0, vUv0.y * 0.8)), m = texture2D(gBruit, vUv0 * 0.17); float rang = fract(vUv0.y / 0.42 + (a.g - 0.5) * 0.55); diffuseColor.rgb *= (0.3 + 0.75 * a.r + 0.55 * b.r) * (0.55 + 0.55 * smoothstep(0.0, 0.5, rang)) * (0.6 + 0.7 * m.r); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.065, 0.02), smoothstep(0.62, 0.85, m.g) * 0.6); normal = relief(-vViewPosition, normal, rang * 0.022 + b.r * 0.01, faceDirection); }`),
  };
}

export class Bati {
  /** M : matières du jeu ; monde : collisions. */
  constructor(monde) {
    this.monde = monde; const r = this.r = hasard(2207), n = () => { const l = new Lot(); l.r = r; return l; };
    // gros : ce qu'on voit de loin ; menu : les détails, coupés à distance
    this.L = { bois: n(), ecorce: n(), tresse: n(), chaume: n(), tissu: n(), lueur: n(), bois2: n(), tissu2: n() };
  }
  // ---------------------------------------------------------------- styles
  bois(brun = 0.7, menu = false) { return (menu ? this.L.bois2 : this.L.bois).style({ c: [1, 1, 1], u: [0, 0.1, this.r(), brun], l: [0, 0.6, 0, 0] }); }
  peint(c, menu = false) { return (menu ? this.L.bois2 : this.L.bois).style({ c: teinte(c), u: [0.55, 0.15, this.r(), 0.5], l: [0, 0.6, 0, 0] }); }
  tissu(c, menu = true) { return (menu ? this.L.tissu2 : this.L.tissu).style({ c: teinte(c), u: [0, 0, 0, 0], l: [0, 0, 0, 0] }); }
  lueur(c, k = 3, cli = 0) { return this.L.lueur.style({ c: teinte(c), u: [k, cli, this.r(), 0], l: [0, 0, 0, 0] }); }
  mat(c, quoi = 'tresse') { return this.L[quoi].style({ c: teinte(c), u: [0, 0, 0, 0], l: [0, 0, 0, 0] }); }
  /** Poutre ou planche ; une pièce d'aplomb prend un autre repère que la verticale. */
  poutre(a, b, h, e = h, o = {}, brun = 0.75, menu = false) { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], debout = Math.abs(d[1]) > Math.hypot(d[0], d[2]) * 2; this.bois(brun, menu).barre(V(...a), V(...b), h, e, { ...(debout ? { haut: V(1, 0, 0) } : {}), ...o }); return this; }
  corde(pts, r = 0.022, menu = false, c = '#8a7248') { this.tissu(c, !!menu).tube(pts.map(p => V(...p)), r, { seg: 5, pas: 0.5, tendu: 0.3 }); return this; }
  // ---------------------------------------------------------------- collisions
  // Un meuble qu'un saut enjamberait rejetterait ensuite le marcheur au travers de la cloison voisine : ses boîtes montent à 1,6 m.
  boite(liste, x0, x1, y0, y1, z0, z1) { this.monde[liste].push({ x0, x1, y0, y1, z0, z1 }); }
  sol(x0, x1, z0, z1, y, y2 = y, axe = 'x') { this.monde.planchers.push({ x0, x1, z0, z1, y, y2, axe }); this.boite('tabliers', x0, x1, Math.min(y, y2) - 0.14, Math.min(y, y2) - 0.02, z0, z1); }

  // ---------------------------------------------------------------- arbres
  /** Fût d'écorce : rayons donnés par f(angle, y). */
  fut(x, z, y0, y1, f, seg = 28, rangs = 30, c = [1, 1, 1]) {
    const L = this.L.ecorce.style({ c, u: [0, 0, 0, 0], l: [0, 0, 0, 0] }), base = L.nb, R = Math.max(1, Math.round(f(0, 4) * PI * 2 / 1.25));
    for (let j = 0; j <= rangs; j++) { const y = lerp(y0, y1, (j / rangs) ** 1.5); for (let i = 0; i <= seg; i++) { const a = i / seg * PI * 2, q = f(a, y), d = (f(a + 0.01, y) - f(a - 0.01, y)) / 0.02, n = V(Math.cos(a) * q + Math.sin(a) * d, -(f(a, y + 0.05) - f(a, y - 0.05)) / 0.1 * q, Math.sin(a) * q - Math.cos(a) * d).normalize(); L.sommet(V(x + Math.cos(a) * q, y, z + Math.sin(a) * q), n, i / seg * R, y * 0.55); } }
    for (let j = 0; j < rangs; j++) for (let i = 0; i < seg; i++) { const a = base + j * (seg + 1) + i; L.tri(a, a + 1, a + seg + 1); L.tri(a + 1, a + seg + 2, a + seg + 1); }
  }
  /** Branche ou racine qui s'amincit de r0 à r1. */
  branche(pts, r0, r1 = r0 * 0.25, seg = 8) {
    const c = new THREE.CatmullRomCurve3(pts), n = Math.max(3, Math.ceil(c.getLength() / 0.6)), P = c.getSpacedPoints(n);
    this.L.ecorce.style({ c: [0.92, 0.9, 0.86], u: [0, 0, 0, 0], l: [0, 0, 0, 0] }).balayage(P, i => { const t = P[Math.min(n, i + 1)].clone().sub(P[Math.max(0, i - 1)]).normalize(); return Math.abs(t.y) > 0.92 ? V(1, 0, 0) : V(0, 1, 0); }, Array.from({ length: seg + 1 }, (_, i) => { const a = -i / seg * PI * 2; return [Math.cos(a) * r0, Math.sin(a) * r0]; }).reverse(), { lisse: true, k: t => lerp(1, r1 / r0, t) });
  }
  /** Arbre géant : racines, fût cannelé, charpentières ; renvoie les points où accrocher le feuillage. R : rayon à hauteur de tablier. */
  arbre(x, z, R, H, gy) {
    const r = this.r, p = r() * 6.3, k = 5 + (r() * 3 | 0), f = (a, y) => { const h = Math.max(0, y - gy), pied = Math.exp(-h / 1.15); return R * (1 + 0.42 * pied + 0.18 * pied * Math.sin(a * k + p) + 0.045 * Math.sin(a * 3 + p * 2 + h * 0.45) + 0.03 * Math.sin(a * 11 + h * 1.7)) * (1 - 0.72 * clamp(h / H) ** 2.2); };
    this.fut(x, z, gy - 0.35, gy + H, f);
    for (let i = 0; i < k; i++) { const a = (PI / 2 - p + i * PI * 2) / k, l = R * r.entre(1.7, 2.3); this.branche([V(x + Math.cos(a) * R * 0.75, gy + R * 0.95, z + Math.sin(a) * R * 0.75), V(x + Math.cos(a) * R * 1.35, gy + R * 0.28, z + Math.sin(a) * R * 1.35), V(x + Math.cos(a + r.pm(0.25)) * l, gy - 0.1, z + Math.sin(a + r.pm(0.25)) * l)], R * 0.28, 0.05, 7); }
    const feuilles = [], nb = 9; for (let i = 0; i < nb; i++) { const a = i * 2.39996 + p, h = gy + H * lerp(0.64, 0.96, i / (nb - 1)) + r.pm(0.6), l = H * lerp(0.30, 0.16, i / (nb - 1)) * r.entre(0.85, 1.15), q = f(a, h) * 0.7, A = V(x + Math.cos(a) * q, h, z + Math.sin(a) * q), B = V(x + Math.cos(a) * l * 0.55, h + l * 0.22, z + Math.sin(a) * l * 0.55), C = V(x + Math.cos(a + r.pm(0.4)) * l, h + l * 0.34 + r.pm(0.5), z + Math.sin(a + r.pm(0.4)) * l); this.branche([A, B, C], R * 0.26 * (1 - i / nb * 0.4), 0.05, 7); feuilles.push(C, B.clone().lerp(C, 0.55).add(V(r.pm(1.2), 0.7, r.pm(1.2)))); }
    for (let i = 0; i < 7; i++) feuilles.push(V(x + r.pm(2.4), gy + H + r.entre(-1.5, 1.4), z + r.pm(2.4)));
    this.monde.obstacles.push({ x, z, r: R * 1.3, y0: gy - 1, y1: gy + 1.2 }, { x, z, r: R * 1.04, y0: gy + 1.2, y1: gy + H }); this.boite('tabliers', x - R * 0.72, x + R * 0.72, gy - 0.5, gy + H * 0.8, z - R * 0.72, z + R * 0.72);
    return feuilles;
  }

  // ---------------------------------------------------------------- tabliers et rambardes
  /** Plancher de x0 à x1, z0 à z1, à la hauteur y. trous : ouvertures des rambardes, { n, s, e, o: [[début, fin]] }. arbre : { x, z, R } qui le porte. */
  tablier(x0, x1, z0, z1, y, trous = {}, arbre = null) {
    const r = this.r; this.sol(x0, x1, z0, z1, y);
    for (let z = z0 + 0.12; z < z1; z += 0.238) { const c = z1 - z0 > 0 ? Math.min(z, z1 - 0.11) : z, coupe = x1 - x0 > 6 ? lerp(x0, x1, r.entre(0.32, 0.68)) : null; for (const [a, b] of coupe ? [[x0, coupe - 0.008], [coupe + 0.008, x1]] : [[x0, x1]]) this.poutre([a + r.pm(0.03) - (a === x0 ? 0.04 : 0), y - 0.032 + r.pm(0.004), c], [b + r.pm(0.03) + (b === x1 ? 0.04 : 0), y - 0.032 + r.pm(0.004), c], 0.222, 0.062, { haut: V(0, 0, 1), courbe: 0.004, vrille: 0.006 }, r.entre(0.35, 0.95)); }
    // solives, rives et liens qui reprennent la charge sur le tronc
    const nx = Math.max(2, Math.round((x1 - x0) / 2.2)); for (let i = 0; i <= nx; i++) { const x = lerp(x0 + 0.18, x1 - 0.18, i / nx); this.poutre([x, y - 0.17, z0], [x, y - 0.17, z1], 0.15, 0.2, {}, 0.9); }
    for (const z of [z0 + 0.14, (z0 + z1) / 2, z1 - 0.14]) this.poutre([x0, y - 0.36, z], [x1, y - 0.36, z], 0.2, 0.18, {}, 0.95);
    for (const x of [x0 + 0.02, x1 - 0.02]) this.poutre([x, y - 0.15, z0], [x, y - 0.15, z1], 0.24, 0.07, {}, 0.9);
    for (const z of [z0 + 0.02, z1 - 0.02]) this.poutre([x0, y - 0.15, z], [x1, y - 0.15, z], 0.24, 0.07, {}, 0.9);
    if (arbre) for (const [px, pz] of [[x0 + 0.6, z0 + 0.6], [x1 - 0.6, z0 + 0.6], [x1 - 0.6, z1 - 0.6], [x0 + 0.6, z1 - 0.6], [x0 + 0.4, arbre.z], [x1 - 0.4, arbre.z], [arbre.x, z0 + 0.4], [arbre.x, z1 - 0.4]]) { const dx = px - arbre.x, dz = pz - arbre.z, d = Math.hypot(dx, dz), a = [arbre.x + dx / d * arbre.R * 0.85, y - clamp(d * 0.62, 1.4, 3.2), arbre.z + dz / d * arbre.R * 0.85]; this.poutre(a, [px, y - 0.44, pz], 0.16, 0.16, { courbe: 0.02 }, 0.95); }
    const cote = (long, fixe, a, b, L = []) => { let q = a; for (const [u, v] of [...L].sort((i, j) => i[0] - j[0])) { if (u - q > 0.04) this.rambarde(long, fixe, q, u, y); q = Math.max(q, v); } if (b - q > 0.04) this.rambarde(long, fixe, q, b, y); };
    cote('x', z0, x0, x1, trous.n); cote('x', z1, x0, x1, trous.s); cote('z', x0, z0, z1, trous.o); cote('z', x1, z0, z1, trous.e);
  }
  /** Garde-corps droit le long de `long` ('x' ou 'z') à l'abscisse `fixe`, de a à b : lisses, potelets et croisillons de rameaux. */
  rambarde(long, fixe, a, b, y) {
    const P = (t, h, d = 0) => long === 'x' ? [t, y + h, fixe + d] : [fixe + d, y + h, t], r = this.r;
    if (long === 'x') this.boite('gardes', a, b, y - 0.3, y + 1.6, fixe - 0.1, fixe + 0.1); else this.boite('gardes', fixe - 0.1, fixe + 0.1, y - 0.3, y + 1.6, a, b);
    const n = Math.max(1, Math.round((b - a) / 1.05)); for (let i = 0; i <= n; i++) { const t = lerp(a + 0.05, b - 0.05, i / n); this.poutre(P(t, -0.25), P(t + r.pm(0.015), 1.13 + r.pm(0.04)), 0.1, 0.1); }
    this.poutre(P(a - 0.03, 1.04), P(b + 0.03, 1.04), 0.09, 0.11, {}, 0.5); this.poutre(P(a, 0.56), P(b, 0.56), 0.055, 0.055); this.poutre(P(a, 0.12), P(b, 0.12), 0.11, 0.035);
    for (let i = 0; i < n; i++) { const u = lerp(a, b, i / n) + 0.06, v = lerp(a, b, (i + 1) / n) - 0.06; for (const [p, q, d] of [[0.16, 1.0, 0.025], [1.0, 0.16, -0.025]]) this.corde([P(u, p, d), P((u + v) / 2, (p + q) / 2 + r.pm(0.04), d * 1.6), P(v, q, d)], 0.017, false, '#6e5634'); this.corde([P((u + v) / 2 + r.pm(0.05), 0.12), P((u + v) / 2 + r.pm(0.05), 1.02)], 0.015, false, '#7a6038'); }
  }

  // ---------------------------------------------------------------- ponts de corde
  /** Pont le long de `long` de a à b, d'axe c, de la hauteur ya à yb, avec la flèche donnée. Renvoie ses points de passage [x, y, z]. */
  pont(long, a, b, c, ya, yb, fleche = 0.28) {
    const r = this.r, n = Math.max(4, Math.round((b - a) / 1.15)), l = PONT / 2, hauteur = t => lerp(ya, yb, t) - fleche * 4 * t * (1 - t), P = (s, h, d = 0) => long === 'x' ? [s, h, c + d] : [c + d, h, s], pts = [];
    for (let i = 0; i <= n; i++) pts.push(P(lerp(a, b, i / n), hauteur(i / n)));
    for (let i = 0; i < n; i++) {
      const s0 = lerp(a, b, i / n), s1 = lerp(a, b, (i + 1) / n), y0 = hauteur(i / n), y1 = hauteur((i + 1) / n), q = [s0, s1, c - l, c + l]; if (long === 'x') this.sol(q[0], q[1], q[2], q[3], y0, y1, 'x'); else this.sol(q[2], q[3], q[0], q[1], y0, y1, 'z');
      for (const s of [-1, 1]) { const d0 = s < 0 ? c - l - 0.18 : c + l, e0 = i === 0 ? s0 - 0.1 : s0, e1 = i === n - 1 ? s1 + 0.1 : s1; if (long === 'x') this.boite('gardes', e0, e1, Math.min(y0, y1) - 0.4, Math.max(y0, y1) + 2, d0, d0 + 0.18); else this.boite('gardes', d0, d0 + 0.18, Math.min(y0, y1) - 0.4, Math.max(y0, y1) + 2, e0, e1); }
    }
    const pas = 0.25, nb = Math.round((b - a) / pas); for (let i = 0; i < nb; i++) { const t = (i + 0.5) / nb, s = lerp(a, b, t), y = hauteur(t) - 0.028, m = (hauteur(Math.min(1, t + 0.02)) - hauteur(Math.max(0, t - 0.02))) / ((b - a) * (Math.min(1, t + 0.02) - Math.max(0, t - 0.02))), w = PONT + r.entre(0.16, 0.3), e = (b - a) / nb - 0.025 - r() * 0.015; this.bois(r.entre(0.3, 0.9)).boite(long === 'x' ? e : w, 0.055, long === 'x' ? w : e, { x: P(s, 0, r.pm(0.035))[0], y: y + r.pm(0.004), z: P(s, 0, r.pm(0.035))[2], ...(long === 'x' ? { rz: Math.atan(m), ry: r.pm(0.025) } : { rx: -Math.atan(m), ry: r.pm(0.025) }), ch: 0.008 }); }
    for (const s of [-1, 1]) {
      const d = s * (l + 0.08), fil = h => Array.from({ length: n * 2 + 1 }, (_, i) => { const t = i / (n * 2); return P(lerp(a, b, t), hauteur(t) + h - (i % 2 ? 0.03 : 0), d); });
      this.corde(fil(1.1), 0.045); this.corde(fil(0.6), 0.025); this.corde(fil(-0.06), 0.06, false, '#5e4a2c');
      for (let i = 0; i <= n; i++) { const t = i / n, s0 = lerp(a, b, t), y = hauteur(t); this.poutre(P(s0, y - 0.1, d + s * 0.02), P(s0, y + 1.13, d + s * 0.02), 0.065, 0.065, {}, 0.7); }
      for (let i = 0; i < n * 3; i++) { const t = i / (n * 3), u = (i + 1) / (n * 3), h = i % 2; this.corde([P(lerp(a, b, t), hauteur(t) + (h ? 1.08 : -0.04), d), P(lerp(a, b, u), hauteur(u) + (h ? -0.04 : 1.08), d)], 0.014); }
      // poteaux d'amarrage aux deux bouts, plus forts que ceux des rambardes
      for (const [e, y] of [[a, ya], [b, yb]]) { this.poutre(P(e, y - 0.5, d + s * 0.1), P(e, y + 1.55, d + s * 0.1), 0.17, 0.17, {}, 0.9); this.tissu(r.choix(['#a8432c', '#c98a2a', '#2f6d72', '#6d4a80']), false).boite(0.19, 0.07, 0.19, { x: P(e, 0, d + s * 0.1)[0], y: y + 1.36, z: P(e, 0, d + s * 0.1)[2], ch: 0.02 }); }
    }
    return pts;
  }

  // ---------------------------------------------------------------- escaliers
  /** Volée le long de z, d'axe x, de (za, ya) à (zb, yb), sur un sol à la hauteur gy. Marches pleines, mains courantes, et rien qui passe dessous si la tête n'y tient pas. */
  volee(x, za, ya, zb, yb, gy) {
    const r = this.r, l = VOLEE / 2, n = Math.max(1, Math.ceil((zb - za) / 0.55)), h = t => lerp(ya, yb, t), m = (yb - ya) / (zb - za);
    this.sol(x - l, x + l, za, zb, ya, yb, 'z');
    (this.rampes ||= []).push({ x0: x - l, x1: x + l, za, zb, ya, yb });
    for (let i = 0; i < n; i++) {
      const z0 = lerp(za, zb, i / n), z1 = lerp(za, zb, (i + 1) / n), bas = Math.min(h(i / n), h((i + 1) / n)), haut = Math.max(h(i / n), h((i + 1) / n)), fond = bas < gy + 2.6 ? gy - 0.2 : bas - 0.4;
      for (const s of [-1, 1]) this.boite('gardes', s < 0 ? x - l - 0.18 : x + l, s < 0 ? x - l : x + l + 0.18, fond, haut + 2.6, z0, z1);
      if (bas < gy + 2.3 && bas - 0.2 > gy + 0.3) this.boite('blocs', x - l, x + l, gy - 0.2, bas - 0.2, z0, z1);
    }
    const nm = Math.max(1, Math.round((zb - za) / 0.27)); for (let i = 0; i < nm; i++) { const z = lerp(za, zb, (i + 0.5) / nm), y = h((i + 0.5) / nm); this.bois(r.entre(0.3, 0.9)).boite(VOLEE + 0.12, 0.06, (zb - za) / nm - 0.012, { x: x + r.pm(0.012), y: y - 0.024, z, ch: 0.01 }); if (m) this.bois(0.8).boite(VOLEE - 0.1, 0.03, 0.05, { x, y: y - 0.085, z: z - Math.sign(m) * 0.1, ch: 0.006 }); }
    for (const s of [-1, 1]) {
      const d = x + s * (l + 0.06); this.poutre([d, ya - 0.17, za], [d, yb - 0.17, zb], 0.28, 0.1, { courbe: 0, vrille: 0 }, 0.9);
      const np = Math.max(1, Math.round((zb - za) / 1.1)); for (let i = 0; i <= np; i++) { const t = i / np, z = lerp(za, zb, t); this.poutre([d + s * 0.03, h(t) - 0.35, z], [d + s * 0.03, h(t) + 1.12, z], 0.1, 0.1); }
      this.poutre([d, ya + 1.05, za], [d, yb + 1.05, zb], 0.09, 0.1, { courbe: 0.002 }, 0.5); this.corde([[d, ya + 0.56, za], [d, h(0.5) + 0.54, (za + zb) / 2], [d, yb + 0.56, zb]], 0.028);
      for (let i = 0; i < np * 2; i++) { const t = i / (np * 2), u = (i + 1) / (np * 2); this.corde([[d, h(t) + (i % 2 ? 1.0 : 0.05), lerp(za, zb, t)], [d, h(u) + (i % 2 ? 0.05 : 1.0), lerp(za, zb, u)]], 0.015, false, '#6e5634'); }
    }
  }
  /** Béquilles sous une volée, jusqu'au sol. */
  bequille(x, z, y, gy) { for (const s of [-1, 1]) { const d = x + s * (VOLEE / 2 + 0.08); this.poutre([d + s * 0.22, gy - 0.1, z], [d, y - 0.22, z], 0.15, 0.15, {}, 0.95); this.monde.obstacles.push({ x: d + s * 0.18, z, r: 0.12, y0: gy - 1, y1: Math.min(y - 0.3, gy + 2.4) }); } this.poutre([x - VOLEE / 2 - 0.1, y - 0.36, z], [x + VOLEE / 2 + 0.1, y - 0.36, z], 0.14, 0.14); }

  // ---------------------------------------------------------------- feuille de chaume ou de clayonnage
  /** Face plane de sommets a, b, c, (d) avec leurs uv. */
  face(L, pts, uvs) { const n = V().subVectors(pts[1], pts[0]).cross(V().subVectors(pts[2], pts[0])).normalize(); if (n.y < 0) n.negate(); const ids = pts.map((p, i) => L.sommet(p, n, uvs[i][0], uvs[i][1])); for (let i = 1; i < ids.length - 1; i++) L.tri(ids[0], ids[i], ids[i + 1]); }
  /** Toit à quatre pans sur le rectangle donné (débord compris), de l'égout y au faîtage y + h ; franges de paille et arêtiers. */
  toit(x0, x1, z0, z1, y, h, paille) {
    const r = this.r, w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, long = w >= d, f = Math.abs(w - d) / 2, A = V(long ? cx - f : cx, y + h, long ? cz : cz - f), B = V(long ? cx + f : cx, y + h, long ? cz : cz + f), C = [V(x0, y, z0), V(x1, y, z0), V(x1, y, z1), V(x0, y, z1)];
    const pans = long ? [[C[0], C[1], B, A], [C[1], C[2], B], [C[2], C[3], A, B], [C[3], C[0], A]] : [[C[0], C[1], A], [C[1], C[2], B, A], [C[2], C[3], B], [C[3], C[0], A, B]];
    for (const p of pans) { const L = this.mat(paille, 'chaume'), e = p[1].clone().sub(p[0]), lon = e.length(); e.divideScalar(lon); this.face(L, p, p.map(q => { const v = q.clone().sub(p[0]), u = v.dot(e); return [u, v.addScaledVector(e, -u).length()]; })); const n = Math.round(lon / 0.16); for (let i = 0; i < n; i++) { const q = p[0].clone().addScaledVector(e, (i + r()) / n * lon), m = p[0].clone().add(p[1]).multiplyScalar(0.5), hors = V(m.x - cx, 0, m.z - cz).normalize(); this.tissu(r() < 0.5 ? paille : '#8a6a34').tube([q.clone().add(V(0, 0.03, 0)), q.clone().addScaledVector(hors, 0.06).add(V(0, -r.entre(0.1, 0.24), 0))], 0.018, { seg: 3, pas: 0.3 }); } }
    for (const [a, b] of [[C[0], A], [C[3], A], [C[1], B], [C[2], B]]) this.tissu('#7a5c30', false).tube([a, b], 0.07, { seg: 6, pas: 0.5 });
    this.tissu('#6a4e28', false).tube([A.clone().add(V(0, 0.02, 0)), B.clone().add(V(0.001, 0.02, 0.001))], 0.13, { seg: 8, pas: 0.4 }); this.poutre([cx, y + h, cz], [cx + r.pm(0.05), y + h + 0.55, cz + r.pm(0.05)], 0.09, 0.09);
    return this;
  }

  // ---------------------------------------------------------------- cabanes
  /** Cabane sur un tablier : porte au côté `cote` ('n', 's', 'e', 'o'), centrée à `p` le long de ce mur ; fenêtre ronde de bois en face. */
  cabane(x0, x1, z0, z1, y, cote, p, { mur = '#a8824c', paille = '#a98a4a', cadre = '#7a4a2a', fanion = '#a8432c' } = {}) {
    const r = this.r, H = 2.32, e = 0.07, murs = { n: ['x', z0 + e, x0, x1], s: ['x', z1 - e, x0, x1], o: ['z', x0 + e, z0, z1], e: ['z', x1 - e, z0, z1] }, oppose = { n: 's', s: 'n', e: 'o', o: 'e' }[cote];
    for (const [k, [long, fixe, a, b]] of Object.entries(murs)) {
      const P = (t, h, d = 0) => long === 'x' ? [t, y + h, fixe + d] : [fixe + d, y + h, t];
      const pan = (u, v, h0, h1, col = true) => { const w = v - u; if (w < 0.03) return; const m = P((u + v) / 2, (h0 + h1) / 2); this.mat(mur).boite(long === 'x' ? w : 0.09, h1 - h0, long === 'x' ? 0.09 : w, { x: m[0], y: m[1], z: m[2], ch: 0 }); if (!col) return; if (long === 'x') this.boite('blocs', u, v, y + h0, y + h1, fixe - e, fixe + e); else this.boite('blocs', fixe - e, fixe + e, y + h0, y + h1, u, v); };
      if (k === cote) {
        pan(a, p - 0.72, 0, H); pan(p + 0.72, b, 0, H); pan(p - 0.72, p + 0.72, 2.2, H);
        for (const s of [-1, 1]) this.poutre(P(p + s * 0.76, 0), P(p + s * 0.76, 2.24), 0.13, 0.17, {}, 0.6); this.peint(cadre).boite(long === 'x' ? 1.72 : 0.19, 0.14, long === 'x' ? 0.19 : 1.72, { x: P(p, 2.22)[0], y: y + 2.22, z: P(p, 2.22)[2], ch: 0.02 });
        // rideau de toile relevé sur le côté
        this.tissu(fanion).tube([V(...P(p - 0.6, 2.12)), V(...P(p - 0.68, 1.2)), V(...P(p - 0.72, 0.35))], 0.085, { seg: 8, pas: 0.15 });
      } else if (k === oppose) {
        const m = (a + b) / 2; pan(a, m - 0.42, 0, H); pan(m + 0.42, b, 0, H); pan(m - 0.42, m + 0.42, 0, 1.0, false); pan(m - 0.42, m + 0.42, 1.7, H, false); if (long === 'x') this.boite('blocs', m - 0.42, m + 0.42, y, y + H, fixe - e, fixe + e); else this.boite('blocs', fixe - e, fixe + e, y, y + H, m - 0.42, m + 0.42);
        for (const h of [1.0, 1.7]) this.poutre(P(m - 0.46, h), P(m + 0.46, h), 0.08, 0.14, {}, 0.6); for (const s of [-0.43, 0, 0.43]) this.poutre(P(m + s, 1.0), P(m + s, 1.7), 0.05, 0.05);
      } else pan(a, b, 0, H);
      for (const h of [0.07, H - 0.05]) { if (k === cote && h < 1) { this.poutre(P(a, h), P(p - 0.7, h), 0.12, 0.15); this.poutre(P(p + 0.7, h), P(b, h), 0.12, 0.15); } else this.poutre(P(a, h), P(b, h), 0.12, 0.15); }
    }
    for (const x of [x0 + e, x1 - e]) for (const z of [z0 + e, z1 - e]) this.poutre([x, y - 0.05, z], [x + r.pm(0.02), y + H + 0.08, z + r.pm(0.02)], 0.17, 0.17, {}, 0.85);
    this.toit(x0 - 0.42, x1 + 0.42, z0 - 0.42, z1 + 0.42, y + H - 0.02, 1.55 + r.entre(-0.1, 0.25), paille);
    this.boite('tabliers', x0, x1, y + H, y + H + 0.16, z0, z1);
  }

  // ---------------------------------------------------------------- petites choses
  /** Lanterne d'osier et de papier : point d'accroche en haut. */
  lanterne(x, y, z, { fil = 0.25, c = '#ff9c38', k = 2.3 } = {}) {
    this.corde([[x, y, z], [x + 0.005, y - fil, z]], 0.007, true, '#2a2016'); const b = y - fil;
    this.lueur(c, k, 1).entrer(x, b - 0.15, z).tour([[0, -0.11], [0.085, -0.085], [0.115, 0], [0.085, 0.085], [0, 0.11]], 9).sortir();
    this.bois(0.9, true).entrer(x, b - 0.15, z).tour([[0, 0.1], [0.1, 0.1], [0.04, 0.17], [0, 0.17]], 9).tour([[0, -0.15], [0.05, -0.13], [0.07, -0.1], [0, -0.1]], 9).sortir();
    for (let i = 0; i < 4; i++) { const a = i * PI / 2 + 0.4, u = Math.cos(a), v = Math.sin(a); this.bois(0.9, true).tube([V(x + u * 0.07, b - 0.06, z + v * 0.07), V(x + u * 0.128, b - 0.15, z + v * 0.128), V(x + u * 0.06, b - 0.26, z + v * 0.06)], 0.008, { seg: 4, pas: 0.07 }); }
  }
  /** Botte d'herbes qui sèche, pendue par le pied. */
  botte(x, y, z) { const r = this.r, c = r.choix(['#6a7a34', '#8a7a3a', '#7a4a6a', '#a8903a', '#4f6a3a']); this.corde([[x, y, z], [x, y - 0.1, z]], 0.006, true); for (let i = 0; i < 9; i++) this.tissu(c).tube([V(x, y - 0.1, z), V(x + r.pm(0.05), y - 0.24, z + r.pm(0.05)), V(x + r.pm(0.11), y - r.entre(0.34, 0.48), z + r.pm(0.11))], 0.012, { seg: 3, pas: 0.12 }); this.tissu('#b8975a').entrer(x, y - 0.13, z).tour([[0.035, -0.02], [0.035, 0.02]], 7).sortir(); }
  /** Fil tendu de a à b avec un creux, garni par f(point). */
  fil(a, b, creux, n, f, menu = true) { const q = t => [lerp(a[0], b[0], t), lerp(a[1], b[1], t) - creux * 4 * t * (1 - t), lerp(a[2], b[2], t)]; this.corde(Array.from({ length: 9 }, (_, i) => q(i / 8)), 0.012, menu, '#4a3a22'); for (let i = 0; i < n; i++) f(q((i + 0.5) / n), i); }
  /** Guirlande de fanions de couleur. */
  fanions(a, b, creux = 0.25) { const dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l, C = ['#b0392a', '#d99a2b', '#2f7a80', '#6f4a8a', '#c9c1a4', '#4f7a34']; this.fil(a, b, creux, Math.round(l / 0.34), (p, i) => { const L = this.tissu(C[i % C.length]), n = V(-uz, 0, ux), ids = [[-0.11, 0], [0.11, 0], [this.r.pm(0.03), -0.25]].map(([s, h]) => L.sommet(V(p[0] + ux * s, p[1] + h, p[2] + uz * s), n, s, h)); L.tri(ids[0], ids[1], ids[2]); }); }
  /** Bannière teinte pendue sous une rive ; n : normale horizontale. */
  banniere(x, y, z, n, w, h, c) { const t = V(-n[1], 0, n[0]), L = this.tissu(c, false); L.nappe([0, 0.25, 0.5, 0.75, 1], [0, 0.34, 0.67, 1], (u, v) => V(x + t.x * (u - 0.5) * w + n[0] * (0.04 + Math.sin(u * 9 + v * 4) * 0.045 * v), y - v * h - (v === 1 ? (u === 0.5 ? 0.22 : 0) : 0), z + t.z * (u - 0.5) * w + n[1] * (0.04 + Math.sin(u * 9 + v * 4) * 0.045 * v)), { sv: 1 }); this.tissu('#d8c99a').boite(Math.abs(t.x) * w * 0.8 + 0.03, 0.09, Math.abs(t.z) * w * 0.8 + 0.03, { x: x + n[0] * 0.07, y: y - h * 0.4, z: z + n[1] * 0.07 }); this.poutre([x - t.x * w * 0.56 + n[0] * 0.03, y, z - t.z * w * 0.56 + n[1] * 0.03], [x + t.x * w * 0.56 + n[0] * 0.03, y, z + t.z * w * 0.56 + n[1] * 0.03], 0.06, 0.06, {}, 0.8, true); }
  /** Caisse, coffre ou étagère basse ; dur : arrête le marcheur. */
  caisse(x, y, z, w, h, d, { dur = true, c = null } = {}) { (c ? this.peint(c) : this.bois(0.6)).boite(w, h, d, { x, y: y + h / 2, z, ch: 0.02 }); for (const s of [-1, 1]) this.bois(0.9, true).boite(w + 0.02, 0.05, 0.03, { x, y: y + h * 0.72, z: z + s * d / 2 }); if (dur) this.boite('gardes', x - w / 2, x + w / 2, y, y + Math.max(h, 1.6), z - d / 2, z + d / 2); }
  /** Pot ou jarre de terre. */
  jarre(x, y, z, k = 1, c = '#9a5a36') { this.tissu(c, false).entrer(x, y, z, 0, 0, 0, k).tour([[0, 0], [0.09, 0], [0.16, 0.12], [0.15, 0.24], [0.07, 0.33], [0.09, 0.37], [0.07, 0.37], [0, 0.34]], 14).sortir(); }
}

/** Touffe de cartes de feuillage : n cartes dans une boule de rayon 1, prêtes pour la matière des feuilles de la forêt. */
export function touffe(graine, n, cases, taille) {
  const r = hasard(graine), P = [], N = [], U = [], C = [], A = [], I = [];
  for (let k = 0; k < n; k++) {
    const d = V(r.pm(1), r.pm(1), r.pm(1)).normalize(), o = d.clone().multiplyScalar(r.entre(0.25, 0.8)), v = d.clone().add(V(r.pm(0.6), r.pm(0.4) - 0.15, r.pm(0.6))).normalize(), s = V(0, 1, 0).cross(v).normalize().applyAxisAngle(v, r.pm(1.2)), t = taille * r.entre(0.75, 1.25), l0 = P.length / 3, w = r.entre(0.75, 1.15), cas = r.choix(cases), nz = s.clone().cross(v).normalize();
    for (let j = 0; j <= 1; j++) for (let i = 0; i <= 2; i++) { const p = o.clone().addScaledVector(v, t * j - t * 0.35).addScaledVector(s, (i - 1) * t / 2).addScaledVector(nz, i === 1 ? t * 0.09 : 0), q = p.clone().normalize(); q.y += 0.6; q.normalize(); P.push(p.x, p.y, p.z); N.push(q.x, q.y, q.z); U.push(...caseUv(cas, i / 2, j)); C.push(w, w * r.entre(0.92, 1.06), w); A.push(0.025 + j * 0.02, clamp(0.72 + p.y * 0.28, 0.45, 1.05)); }
    for (const [a, e] of [[0, 1], [1, 2]]) I.push(l0 + a, l0 + e, l0 + a + 3, l0 + a + 3, l0 + e, l0 + e + 3);
  }
  const g = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', P, 3], ['normal', N, 3], ['uv', U, 2], ['color', C, 3], ['aV', A, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); g.setIndex(I); g.computeBoundingSphere(); return g;
}
export { CASE };
