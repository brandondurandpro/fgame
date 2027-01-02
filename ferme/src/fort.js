// Les Palissades : village fortifié dans les bois, à l'ouest de la piste. Repère du village : u vers l'est, w vers le sud, hauteurs depuis le sol.
// Palissade de rondins, porte à l'est où passe le pick-up, trois tours de guet, chemin de ronde au nord, sept maisons (fortmaisons.js), place, puits, feu commun, étal et potager.
//
// Contrat d’un village : creerX({ jeu, scene, M, monde, maison, nature, perso, terrain, renderer, camera }) renvoie (ou promet)
//   { cle, nom, groupe, postes: [{ x, y, z, cap, activite, metier }], chemins: [[[x, y, z], [x, y, z]], …], maj(dt) }
// Repère du monde. Les habitants (habitants.js) se tiennent aux postes et ne marchent que le long des chemins.
// activite : 'garde', 'marchand', 'jardine', 'cuisine', 'assis', 'repos', 'enfant'. metier : texte libre facultatif.
// Collisions : monde.planchers ({x0,x1,z0,z1,y,y2,axe} : sol à plat si y2 === y, sinon rampe selon axe 'x' ou 'z'), monde.blocs et monde.gardes (boîtes x0,x1,y0,y1,z0,z1),
// monde.obstacles (cercles {x,z,r,y0,y1}, ou segments {a:[x,z],b:[x,z],r,y0,y1}).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { VOILE, toile } from './arme.js';
import { VILLAGES } from './relief.js';
import { V } from './outils.js';
import { chantier, SOL, PI } from './fortkit.js';
import { maisons, MAISONS } from './fortmaisons.js';

/** Tracé de la palissade, de la porte à la porte. */
const ENCEINTE = [[24, 2.85], [24, 13], [14, 23], [-14, 23], [-24, 13], [-24, -13], [-14, -23], [14, -23], [24, -13], [24, -2.85]];
const PANNEAU = { x: -72.6, z: -33.4 };

export function creerFort(o) {
  const { jeu, scene, M, monde, maison, terrain, camera } = o, C = VILLAGES.find(q => q.cle === 'fort'), K = chantier(M, monde, C), { L, I, r } = K;

  // ---------------------------------------------------------------- la palissade
  for (let i = 0; i < ENCEINTE.length - 1; i++) {
    const a = ENCEINTE[i], b = ENCEINTE[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l, n = Math.round(l / 0.29), dedans = [-uz, ux]; if (dedans[0] * a[0] + dedans[1] * a[1] > 0) { dedans[0] *= -1; dedans[1] *= -1; }
    for (let k = 0; k <= n; k++) { const u = a[0] + dx * k / n + r.pm(0.015), w = a[1] + dz * k / n + r.pm(0.015), R = 0.13 + r() * 0.035, h = 3.2 + r() * 0.4;
      L.bois.style(K.bois(0.6 + r() * 0.4, 0.15 + r() * 0.55, 0.1 + r() * 0.25)).dans([u, 0, w, r() * 6, r.pm(0.012), r.pm(0.012)], q => q.tour([[0, -0.4], [R, -0.4], [R * 0.93, h], [0.012, h + 0.34]], 7)); }
    // lisses intérieures, collision d'un seul tenant, et de quoi retenir la caméra
    for (const y of [0.85, 2.15]) K.barre(L.bois, K.bois(0.8, 0.25), [a[0] + dedans[0] * 0.17, y, a[1] + dedans[1] * 0.17], [b[0] + dedans[0] * 0.17, y, b[1] + dedans[1] * 0.17], 0.16, 0.08);
    K.segment(a, b, 0.2);
    if (!dx || !dz) K.toit(Math.min(a[0], b[0]) - 0.16, Math.max(a[0], b[0]) + 0.16, Math.min(a[1], b[1]) - 0.16, Math.max(a[1], b[1]) + 0.16, -0.5, 3.5);
    else for (let k = 0, m = Math.ceil(l / 0.35); k <= m; k++) { const u = a[0] + dx * k / m, w = a[1] + dz * k / m; K.toit(u - 0.22, u + 0.22, w - 0.22, w + 0.22, -0.5, 3.5); }
  }

  // ---------------------------------------------------------------- la porte
  const noir = K.uni('#24211c');
  for (const k of [-1, 1]) {
    K.tronc(L.bois, K.bois(0.75, 0.3), [24, -0.4, k * 2.95], [24, 4.55, k * 2.95], 0.3, 0.25, 12); K.rond(24, k * 2.95, 0.3, 5);
    for (const y of [0.5, 2.4, 4.4]) K.tronc(L.mat, noir, [24, y, k * 2.95], [24, y + 0.09, k * 2.95], 0.31, 0.31, 12);
    // battant ouvert vers l'intérieur
    const A = [23.75, k * 2.72], B = [21.3, k * 3.0], P = (f, y, e = 0) => [A[0] + (B[0] - A[0]) * f, y, A[1] + (B[1] - A[1]) * f + e];
    for (let i = 0; i < 11; i++) K.barre(L.bois, K.bois(0.5 + r() * 0.4, 0.2 + r() * 0.5), P((i + 0.5) / 11, 0.08), P((i + 0.5) / 11, 2.95 + r() * 0.12), 0.22, 0.09, { haut: V(1, 0, 0) });
    for (const y of [0.5, 2.5]) K.barre(L.bois, K.bois(0.85, 0.25), P(0, y, -k * 0.09), P(1, y, -k * 0.09), 0.17, 0.07), K.barre(L.mat, noir, P(0, y + 0.13, -k * 0.09), P(0.75, y + 0.13, -k * 0.09), 0.06, 0.09);
    K.barre(L.bois, K.bois(0.85, 0.25), P(0.04, 0.55, -k * 0.09), P(0.96, 2.45, -k * 0.09), 0.14, 0.06); K.segment(A, B, 0.1);
    K.lanterne(24.34, 2.75, k * 2.95);
  }
  K.barre(L.bois, K.bois(0.8, 0.2), [24, 4.15, -3.4], [24, 4.15, 3.4], 0.3, 0.3);
  for (const k of [-1, 1]) K.barre(L.bois, K.bois(0.5, 0.35), [24 + k * 0.48, 4.5, -3.3], [24 + k * 0.03, 4.95, -3.3], 0.07, 0.07), K.barre(L.bois, K.peint('#5e3a2c', 0.7), [24 + k * 0.3, 4.66, -3.45], [24 + k * 0.3, 4.66, 3.45], 0.72, 0.05, { haut: V(-k * 0.45, 0.45, 0).normalize() });

  // ---------------------------------------------------------------- escaliers, plates-formes et chemin de ronde
  /** Escalier le long de `axe`, de a0 (hauteur h0) à a1 (hauteur h1), large de t0 à t1. */
  const rampe = (axe, a0, a1, h0, h1, t0, t1) => {
    const X = axe === 'x', P = (a, y, t) => X ? [a, y, t] : [t, y, a], H = a => h0 + (h1 - h0) * (a - a0) / (a1 - a0), B = (x0, x1, z0, z1, y0, y1) => X ? K.garde(x0, x1, z0, z1, y0, y1) : K.garde(z0, z1, x0, x1, y0, y1);
    if (X) K.plancher(a0, a1, t0, t1, h0, h1, 'x'); else K.plancher(t0, t1, a0, a1, h0, h1, 'z');
    const n = Math.ceil(Math.abs(h1 - h0) / 0.22), p = (a1 - a0) / n; for (let i = 0; i < n; i++) { const a = a0 + p * (i + 0.5); K.barre(L.bois, K.bois(0.45 + r() * 0.25, 0.4 + r() * 0.3), P(a, H(a) - 0.035, t0), P(a, H(a) - 0.035, t1), p * 0.95, 0.07, { haut: X ? V(1, 0, 0) : V(0, 0, 1) }); }
    for (const t of [t0 - 0.03, t1 + 0.03]) { K.barre(L.bois, K.bois(0.75, 0.25), P(a0, H(a0) - 0.14, t), P(a1, H(a1) - 0.14, t), 0.2, 0.08); K.barre(L.bois, K.bois(0.6, 0.4), P(a0, H(a0) + 0.95, t), P(a1, H(a1) + 0.95, t), 0.07, 0.09); for (let i = 0; i <= 3; i++) { const a = a0 + (a1 - a0) * i / 3; K.barre(L.bois, K.bois(0.7, 0.3), P(a, Math.max(-0.1, H(a) - 0.2), t), P(a, H(a) + 0.95, t), 0.08, 0.08); } }
    for (let s = a0; s < a1 - 0.01; s += 0.5) { const e = Math.min(a1, s + 0.5), bas = Math.min(H(s), H(e)), haut = Math.max(H(s), H(e)); if (bas > 0.46) B(s, e, t0, t1, -0.5, bas - 0.02); if (haut > 0.3) { B(s, e, t0 - 0.08, t0, bas + 0.5, haut + 1.15); B(s, e, t1, t1 + 0.08, bas + 0.5, haut + 1.15); } }
  };
  /** Tablier de planches à la hauteur h ; poteaux en `pieds`. */
  const deck = (u0, u1, w0, w1, h, pieds) => {
    for (let w = w0; w < w1 - 0.02; w += 0.22) { const e = Math.min(0.215, w1 - w); K.barre(L.bois, K.bois(0.45 + r() * 0.3, 0.35 + r() * 0.35), [u0, h - 0.035, w + e / 2], [u1, h - 0.035, w + e / 2], e, 0.07, { haut: V(0, 0, 1) }); }
    K.plancher(u0, u1, w0, w1, h); K.toit(u0, u1, w0, w1, h - 0.14, h - 0.01);
    for (const w of [w0 + 0.1, w1 - 0.1]) K.barre(L.bois, K.bois(0.8, 0.2), [u0, h - 0.16, w], [u1, h - 0.16, w], 0.18, 0.12);
    for (const [u, w] of pieds) { K.tronc(L.bois, K.bois(0.75, 0.3), [u, -0.3, w], [u, h - 0.1, w], 0.13, 0.11); K.bloc(u - 0.12, u + 0.12, w - 0.12, w + 0.12, -0.5, h - 0.15); }
  };
  /** Garde-corps d'un point à un autre (selon u ou w). */
  const rail = (a, b, h) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / 1.1)); for (let i = 0; i <= n; i++) { const u = a[0] + (b[0] - a[0]) * i / n, w = a[1] + (b[1] - a[1]) * i / n; K.barre(L.bois, K.bois(0.7, 0.3), [u, h - 0.1, w], [u, h + 1.0, w], 0.08, 0.08); }
    for (const y of [0.55, 1.0]) K.barre(L.bois, K.bois(0.6, 0.4), [a[0], h + y, a[1]], [b[0], h + y, b[1]], 0.09, 0.07);
    K.garde(Math.min(a[0], b[0]) - 0.05, Math.max(a[0], b[0]) + 0.05, Math.min(a[1], b[1]) - 0.05, Math.max(a[1], b[1]) + 0.05, h + 0.3, h + 1.3);
  };
  /** Toit de tour sur quatre montants, et un fanion. */
  const coiffe = (u0, u1, w0, w1, h, hex) => {
    for (const u of [u0 + 0.08, u1 - 0.08]) for (const w of [w0 + 0.08, w1 - 0.08]) K.barre(L.bois, K.bois(0.8, 0.25), [u, h, w], [u, h + 2.4, w], 0.12, 0.12);
    K.croupe(u0, u1, w0, w1, { h: h + 2.38, haut: 1.0, couv: 'bardeaux', hex: '#5e4030', debord: 0.3 });
    const u = (u0 + u1) / 2, w = (w0 + w1) / 2; K.tronc(L.bois, K.bois(0.6, 0.5), [u, h + 3.4, w], [u, h + 4.9, w], 0.035, 0.025, 6); K.barre(L.tissu, K.uni(hex), [u + 0.03, h + 4.62, w], [u + 0.95, h + 4.5, w], 0.4, 0.015, { courbe: 0.06 });
    K.lanterne(u, h + 2.12, w);
  };
  // les deux tours de la porte
  for (const k of [-1, 1]) {
    const w0 = k < 0 ? -6.8 : 4, w1 = k < 0 ? -4 : 6.8, t0 = k < 0 ? -6 : 4.8, t1 = k < 0 ? -4.8 : 6, h = 3.5;
    rampe('x', 14.9, 20.05, 0, h, t0, t1); deck(20, 22.8, w0, w1, h, [[20.12, w0 + 0.12], [20.12, w1 - 0.12], [22.68, w0 + 0.12], [22.68, w1 - 0.12]]);
    rail([20, w0], [22.8, w0], h); rail([20, w1], [22.8, w1], h); rail([22.8, w0], [22.8, w1], h); rail([20, w0], [20, t0 - 0.03], h); rail([20, t1 + 0.03], [20, w1], h);
    for (const u of [20.12, 22.68]) K.barre(L.bois, K.bois(0.8, 0.25), [u, 0.3, w0 + 0.12], [u, h - 0.4, w1 - 0.12], 0.1, 0.08);
    coiffe(20, 22.8, w0, w1, h, '#8a2a20');
  }
  // le chemin de ronde du nord et la tour de l'angle
  { const h = 2.6;
    rampe('z', -21.45, -16.4, h, 0, 5.3, 6.7); deck(-11, 14, -22.8, -21.4, h, [-8, -4.5, -1, 2.5, 9.5, 13.8].map(u => [u, -21.52]));
    rail([-11, -21.4], [5.27, -21.4], h); rail([6.73, -21.4], [14, -21.4], h); rail([14, -22.8], [14, -21.4], h);
    deck(-13.8, -11, -22.8, -20, h, [[-13.68, -22.68], [-13.68, -20.12], [-11.12, -20.12]]);
    rail([-13.8, -22.8], [-13.8, -20], h); rail([-13.8, -20], [-11, -20], h); rail([-11, -21.4], [-11, -20], h);
    coiffe(-13.8, -11, -22.8, -20, h, '#2e4a6a');
    for (const u of [-7, 1, 10]) K.caisse(u, -22.65, 0.3, h, I);
  }

  maisons(K);

  // ---------------------------------------------------------------- la place : le puits
  { const u = 0, w = 4.5;
    for (let j = 0; j < 4; j++) for (let i = 0; i < 16; i++) { const a = (i + (j % 2) / 2) / 16 * 2 * PI; K.pave(L.mat, K.uni(['#77736a', '#8a857a', '#66625a'][r() * 3 | 0]), -0.17, 0.17, -0.09, 0.09, -0.12, 0.12, { x: u + Math.cos(a) * 0.82, y: 0.1 + j * 0.18, z: w + Math.sin(a) * 0.82, ry: PI / 2 - a, ch: 0.04 }); }
    L.mat.style(K.uni('#55524a')).dans([u, 0, w], q => q.tour([[0.7, -0.05], [0.7, 0.74], [0.96, 0.74], [0.96, 0.8], [0.7, 0.8]], 24)); K.tronc(L.mat, K.uni('#0c1416'), [u, 0.02, w], [u, 0.3, w], 0.7, 0.7, 20); K.rond(u, w, 0.96, 1.6); K.toit(u - 0.9, u + 0.9, w - 0.9, w + 0.9, -0.5, 0.8);
    for (const k of [-1, 1]) K.barre(L.bois, K.bois(0.75, 0.3), [u + k * 0.92, 0, w], [u + k * 0.92, 2.25, w], 0.13, 0.13);
    K.tronc(L.bois, K.bois(0.5, 0.4), [u - 0.92, 1.75, w], [u + 0.92, 1.75, w], 0.07); K.tronc(L.mat, K.uni('#a08a5a'), [u, 1.05, w], [u, 1.7, w], 0.012, 0.012, 5); L.bois.style(K.bois(0.6, 0.35)).dans([u, 0.82, w], q => q.tour([[0, 0], [0.13, 0], [0.16, 0.24], [0.14, 0.23]], 12));
    for (const k of [-1, 1]) K.barre(L.bois, K.peint('#5e4030', 0.65), [u - 1.15, 2.42, w + k * 0.32], [u + 1.15, 2.42, w + k * 0.32], 0.8, 0.05, { haut: V(0, -0.38, k * 0.65).normalize() });
  }
  // ---- le feu commun, ses bancs et la table de la cantine
  { const u = -7, w = 0;
    for (let i = 0; i < 12; i++) { const a = i / 12 * 2 * PI; K.boule(L.mat, K.uni('#6d6961', 0.7 + r() * 0.5), u + Math.cos(a) * 0.62, 0.06, w + Math.sin(a) * 0.62, 0.17, 0.11, 0.17); }
    for (let i = 0; i < 5; i++) { const a = i / 5 * 2 * PI; K.tronc(L.bois, K.bois(1, 0, 0.6), [u + Math.cos(a) * 0.46, 0.04, w + Math.sin(a) * 0.46], [u - Math.cos(a) * 0.08, 0.2, w - Math.sin(a) * 0.08], 0.065, 0.055, 7); }
    K.pave(L.lueur, K.feu('#ff5008', 2.2), u - 0.2, u + 0.2, 0.01, 0.07, w - 0.2, w + 0.2);
    // trépied et marmite
    for (let i = 0; i < 3; i++) { const a = i / 3 * 2 * PI + 0.5; K.tronc(L.mat, noir, [u + Math.cos(a) * 0.68, 0, w + Math.sin(a) * 0.68], [u, 1.55, w], 0.022, 0.022, 6); }
    K.tronc(L.mat, noir, [u, 0.92, w], [u, 1.5, w], 0.006, 0.006, 4); L.mat.style(noir).dans([u, 0.62, w], q => q.tour([[0, 0], [0.16, 0.02], [0.23, 0.15], [0.19, 0.29], [0.21, 0.31], [0.17, 0.3], [0.17, 0.2], [0, 0.2]], 16)); K.tronc(L.mat, K.uni('#8a4a1e'), [u, 0.8, w], [u, 0.86, w], 0.18);
    K.rond(u, w, 0.75, 1.4);
    K.banc(-8.1, -5.9, -2.2, -1.86); K.banc(-8.1, -5.9, 1.96, 2.3);
    // auvent de toile et grande table
    for (const a of [-10.4, -5.05]) for (const b of [4.0, 6.8]) { K.barre(L.bois, K.bois(0.7, 0.35), [a, -0.1, b], [a, b < 5 ? 2.55 : 2.3, b], 0.1, 0.1); K.rond(a, b, 0.07, 2.6); }
    for (let i = 0; i < 9; i++) K.barre(L.tissu, K.uni(i % 2 ? '#c8b48c' : '#8a5a32'), [-10.6 + i * 0.65 + 0.32, 2.62, 3.75], [-10.6 + i * 0.65 + 0.32, 2.32, 7.05], 0.655, 0.02, { haut: V(1, 0, 0), courbe: 0.07 }); K.toit(-10.6, -4.8, 3.8, 7.0, 2.5);
    K.table(-9.6, -6.2, 5.0, 5.9, 0); K.banc(-9.5, -6.3, 4.4, 4.72, 0); K.banc(-9.5, -6.3, 6.18, 6.5, 0); for (let i = 0; i < 5; i++) K.bol(-9.2 + i * 0.66, 0.76, 5.22 + (i % 2) * 0.42); K.pot(-6.5, 0.76, 5.65, '#5a6a4a', 1.4);
    K.tonneau(-10.1, 6.2, 0, I, true); K.lanterne(-7.8, 2.15, 5.4, I);
    // bois fendu à côté du feu
    for (let j = 0; j < 3; j++) for (let i = 0; i < 5 - j; i++) K.tronc(L.bois, K.bois(0.5 + r() * 0.4, 0.4 + r() * 0.4), [-10.9, 0.1 + j * 0.17, -1.6 + i * 0.2 + j * 0.1], [-10.1, 0.1 + j * 0.17, -1.6 + i * 0.2 + j * 0.1], 0.095, 0.09, 8); K.garde(-10.95, -10.05, -1.75, -0.65, -0.5, 0.75);
  }
  // ---- l'étal de troc
  { for (const u of [10, 13]) for (const w of [-7.7, -5.4]) { K.barre(L.bois, K.bois(0.7, 0.35), [u, -0.1, w], [u, w < -6 ? 2.5 : 2.2, w], 0.09, 0.09); K.rond(u, w, 0.06, 2.4); }
    for (let i = 0; i < 8; i++) K.barre(L.tissu, K.uni(i % 2 ? '#d8c9a0' : '#9a3428'), [9.8 + i * 0.425 + 0.21, 2.58, -7.95], [9.8 + i * 0.425 + 0.21, 2.18, -5.0], 0.43, 0.02, { haut: V(1, 0, 0), courbe: 0.06 }); K.toit(9.8, 13.2, -7.9, -5.1, 2.4);
    for (let i = 0; i < 3; i++) K.barre(L.bois, K.bois(0.4, 0.55), [10, 0.9, -6.05 + i * 0.23], [13, 0.9, -6.05 + i * 0.23], 0.22, 0.06, { haut: V(0, 0, 1) });
    for (let u = 10.1; u < 12.95; u += 0.2) K.barre(L.bois, K.bois(0.5 + r() * 0.4, 0.3), [u, 0.02, -5.48], [u, 0.86, -5.48], 0.19, 0.05, { haut: V(1, 0, 0) });
    K.garde(10, 13, -6.2, -5.45, -0.5, 1.15);
    for (let i = 0; i < 4; i++) K.pot(10.3 + i * 0.22, 0.93, -5.9 + (i % 2) * 0.22, ['#8a5a3a', '#b8a678', '#5a6a4a', '#4a5a6a'][i], 0.9);
    for (let i = 0; i < 14; i++) K.boule(I.mat, K.uni(i < 7 ? '#a8381e' : '#c8902a'), (i < 7 ? 11.35 : 11.95) + r() * 0.3, 0.97 + r() * 0.06, -5.95 + r() * 0.35, 0.055);
    for (let i = 0; i < 4; i++) K.tronc(I.tissu, K.uni(['#6a2e4a', '#2e5a6a', '#c8a04a', '#5a6a3a'][i]), [12.4 + i * 0.13, 0.98, -6.05], [12.4 + i * 0.13, 0.98, -5.6], 0.065, 0.065, 10);
    K.caisse(13.5, -6.0, 0.6); K.caisse(13.55, -6.65, 0.5); K.caisse(13.5, -6.2, 0.42, 0.6); K.lanterne(10.15, 1.95, -5.3, I);
  }
  // ---- le potager, au sud-est
  { for (const [u0, u1] of [[8.9, 11.2], [12.8, 14.8]]) { K.pave(L.mat, K.uni('#3a2616'), u0, u1, -0.05, 0.09, 15.9, 20.5); for (const u of [u0, u1]) K.barre(L.bois, K.bois(0.6, 0.3), [u, 0.07, 15.9], [u, 0.07, 20.5], 0.14, 0.05);
      K.garde(u0, u1, 15.9, 20.5, -0.5, 0.65);
      for (let i = 0, u = u0 + 0.35; u < u1 - 0.2; u += 0.55, i++) for (let w = 16.25; w < 20.3; w += 0.42) { const e = (i + (u0 > 12 ? 2 : 0)) % 4, x = u + r.pm(0.05), z = w + r.pm(0.05), k = 0.8 + r() * 0.45;
          if (e === 0) { K.boule(I.mat, K.uni('#6f8f4a', k), x, 0.17, z, 0.12 * k, 0.1 * k); for (let q = 0; q < 5; q++) { const a = q * 1.26; K.boule(I.mat, K.uni('#4a6a34', k), x + Math.cos(a) * 0.13, 0.12, z + Math.sin(a) * 0.13, 0.09, 0.035, 0.09); } }
          else if (e === 1) for (let q = 0; q < 3; q++) K.tronc(I.mat, K.uni('#5a8a3a', k), [x, 0.08, z], [x + r.pm(0.1), 0.38 * k, z + r.pm(0.1)], 0.028, 0.004, 5);
          else if (e === 2) { K.tronc(I.bois, K.bois(0.6, 0.4), [x, 0, z], [x, 0.95, z], 0.015, 0.015, 5); for (let q = 0; q < 4; q++) { K.boule(I.mat, K.uni('#3f6028', k), x + r.pm(0.09), 0.25 + q * 0.17, z + r.pm(0.09), 0.1, 0.08); if (r() < 0.6) K.boule(I.mat, K.uni('#b8321e'), x + r.pm(0.13), 0.22 + q * 0.17, z + r.pm(0.13), 0.04); } }
          else { K.boule(I.mat, K.uni('#c8761e', k), x, 0.16, z, 0.11 * k, 0.08 * k); K.boule(I.mat, K.uni('#556a2c', k), x + 0.13, 0.11, z - 0.08, 0.14, 0.03, 0.12); } } }
    // clôture basse, ouverte au nord
    const clo = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(l / 0.8); for (let i = 0; i <= n; i++) { const u = a[0] + (b[0] - a[0]) * i / n, w = a[1] + (b[1] - a[1]) * i / n; K.tronc(L.bois, K.bois(0.6, 0.4), [u, -0.1, w], [u, 0.75, w], 0.04, 0.035, 6); } for (const y of [0.35, 0.65]) K.barre(L.bois, K.bois(0.45, 0.5), [a[0], y, a[1]], [b[0], y, b[1]], 0.09, 0.035); K.segment(a, b, 0.05, -1, 0.9); };
    clo([8.6, 15.4], [11.2, 15.4]); clo([12.8, 15.4], [15.1, 15.4]); clo([15.1, 15.4], [15.1, 20.9]); clo([15.1, 20.9], [8.6, 20.9]); clo([8.6, 20.9], [8.6, 15.4]);
    // épouvantail
    K.tronc(L.bois, K.bois(0.7, 0.35), [14.2, 0, 20.6], [14.2, 1.75, 20.6], 0.04); K.tronc(L.bois, K.bois(0.7, 0.35), [13.65, 1.35, 20.6], [14.75, 1.35, 20.6], 0.03); K.pave(L.tissu, K.uni('#7a4a2e'), 13.95, 14.45, 0.8, 1.45, 20.52, 20.68, { ch: 0.06 }); K.boule(L.tissu, K.uni('#b89a62'), 14.2, 1.7, 20.6, 0.15); K.tronc(L.tissu, K.uni('#4a3a22'), [14.2, 1.8, 20.6], [14.2, 2.02, 20.6], 0.23, 0.04, 10);
  }
  // ---- lanternes sur poteaux
  for (const [u, w] of [[7, 3.4], [7, -3.6], [-4, -7.6], [-12.4, 2.6], [-2.6, 8.4], [10.4, 7.2], [-13, -15.5]]) { K.barre(L.bois, K.bois(0.8, 0.3), [u, -0.2, w], [u, 2.5, w], 0.12, 0.12); K.barre(L.bois, K.bois(0.8, 0.3), [u, 2.45, w], [u + 0.45, 2.45, w], 0.07, 0.07); K.lanterne(u + 0.4, 2.14, w); K.rond(u, w, 0.08, 2.6); }
  // ---- le coin ouest : tonneaux, bûcher, linge qui sèche ; le pas de tir au nord-est
  for (const [u, w] of [[-22.9, 1.2], [-22.9, 1.95], [-22.4, 1.55]]) K.tonneau(u, w, 0, L, u > -22.5);
  for (let j = 0; j < 4; j++) for (let i = 0; i < 9 - j; i++) K.tronc(L.bois, K.bois(0.55 + r() * 0.4, 0.35 + r() * 0.45), [-23.2, 0.11 + j * 0.19, -4.6 + i * 0.22 + j * 0.11], [-22.1, 0.11 + j * 0.19, -4.6 + i * 0.22 + j * 0.11], 0.11, 0.1, 8); K.garde(-23.3, -22.0, -4.75, -2.7, -0.5, 0.9);
  for (const w of [-1.5, -9]) { K.barre(L.bois, K.bois(0.7, 0.35), [-21.5, -0.1, w], [-21.5, 1.9, w], 0.09, 0.09); K.rond(-21.5, w, 0.06, 2); }
  K.tronc(L.mat, K.uni('#a08a5a'), [-21.5, 1.85, -9], [-21.5, 1.85, -1.5], 0.008, 0.008, 4); for (let i = 0; i < 6; i++) { const w = -8.3 + i * 1.15, h = 0.5 + r() * 0.45; K.barre(L.tissu, K.uni(['#c8bc9c', '#8a3a2a', '#3a5270', '#6a6a3a', '#b8a070'][i % 5]), [-21.5, 1.85 - h / 2, w], [-21.5, 1.85 - h / 2, w + 0.5 + r() * 0.3], h, 0.015, { courbe: 0.04 }); }
  for (const [u, w] of [[16.5, -14.5], [18.5, -12.5]]) { K.tronc(L.bois, K.bois(0.6, 0.4), [u, 0, w], [u, 1.5, w], 0.06); K.tronc(L.tissu, K.uni('#b89a5a'), [u, 0.65, w], [u, 1.35, w], 0.22, 0.19, 12); K.boule(L.tissu, K.uni('#b89a5a'), u, 1.62, w, 0.17); K.tronc(L.bois, K.bois(0.6, 0.4), [u - 0.45, 1.15, w], [u + 0.45, 1.15, w], 0.035); K.rond(u, w, 0.25, 1.7); }
  for (const [u, w, a] of [[15, -20, 0.2], [15.9, -19.4, 1.5], [15.5, -19.8, 0.9]]) K.pave(I.tissu, K.uni('#c8a646'), -0.5, 0.5, 0, 0.45, -0.28, 0.28, { x: u, y: w === -19.8 ? 0.65 : 0.23, z: w, ry: a, ch: 0.08 });
  K.garde(14.4, 16.5, -20.3, -18.9, -0.5, 1.0);

  // ---------------------------------------------------------------- les écriteaux
  const ecrit = (texte, fleche = 0) => toile(512, (g, n) => { g.canvas.height = 128; g.fillStyle = '#6a4a2c'; g.fillRect(0, 0, n, 128); for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '30,18,8' : '150,110,70'},.22)`; g.fillRect(r() * n - 60, r() * 128, 40 + r() * 200, 1 + r() * 3); } g.strokeStyle = '#2a1a0c'; g.lineWidth = 8; g.strokeRect(6, 6, n - 12, 116); g.fillStyle = '#eadfbe'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `bold ${fleche ? 46 : 52}px Georgia, serif`; g.fillText((fleche < 0 ? '◀  ' : '') + texte + (fleche > 0 ? '  ▶' : ''), n / 2, 68, n - 40); });
  const affiches = [], affiche = (tex, x, y, z, ry, l, h) => { const g = new THREE.PlaneGeometry(l, h), m = new THREE.Mesh(g, M.affiche(tex)), n = g.attributes.position.count; g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3)); g.setAttribute('aU', new THREE.BufferAttribute(new Float32Array(Array.from({ length: n }, () => [0, 0.35, 0, 0]).flat()), 4)); g.setAttribute('aL', new THREE.BufferAttribute(new Float32Array(n * 4), 4)); m.position.set(x, y, z); m.rotation.y = ry; m.receiveShadow = true; m.name = 'ecriteau'; affiches.push(m); K.groupe.add(m); };
  { const t = ecrit('LES PALISSADES'); K.pave(L.bois, K.bois(0.8, 0.3), 23.94, 24.06, 3.25, 3.95, -1.75, 1.75); for (const k of [-1, 1]) affiche(t, C.x + 24 + k * 0.066, SOL + 3.6, C.z, k * PI / 2, 3.4, 0.68); for (const w of [-1.5, 1.5]) K.tronc(L.mat, noir, [24, 3.9, w], [24, 4.05, w], 0.012, 0.012, 4); }
  // poteau indicateur, au départ du sentier : hors des collisions du village, un cercle suffit
  { const { x, z } = PANNEAU, y = terrain.hauteur(x, z), u = x - C.x, w = z - C.z, h = y - SOL;
    K.tronc(L.bois, K.bois(0.75, 0.35), [u, h - 0.4, w], [u, h + 1.66, w], 0.09, 0.08, 8); K.pave(L.bois, K.bois(0.5, 0.5), u - 0.95, u + 0.75, h + 1.65, h + 2.1, w - 0.05, w + 0.05); K.barre(L.bois, K.bois(0.5, 0.5), [u - 0.92, h + 1.875, w], [u - 1.2, h + 1.875, w], 0.32, 0.09);
    affiche(ecrit('Les Palissades', 1), x - 0.1, y + 1.875, z - 0.056, PI, 1.6, 0.4); affiche(ecrit('Les Palissades', -1), x - 0.1, y + 1.875, z + 0.056, 0, 1.6, 0.4); monde.obstacles.push({ x, z, r: 0.14, y0: y - 1, y1: y + 2.3 }); }

  K.monter();

  // ---------------------------------------------------------------- flammes, halos et fumées
  const lueurTex = toile(64, (g, n) => { const h = n / 2, q = g.createRadialGradient(h, h, 0, h, h, h); q.addColorStop(0, 'rgba(255,220,160,1)'); q.addColorStop(0.25, 'rgba(255,160,70,.45)'); q.addColorStop(1, 'rgba(255,120,40,0)'); g.fillStyle = q; g.fillRect(0, 0, n, n); });
  const ajout = { ...VOILE, blending: THREE.CustomBlending, blendDst: THREE.OneFactor }, vifs = new THREE.Group(); K.groupe.add(vifs);
  const matFlamme = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 0.9, 0.16), opacity: 0.6, side: THREE.DoubleSide, ...ajout }), matSol = new THREE.MeshBasicMaterial({ map: lueurTex, color: new THREE.Color(1.2, 0.55, 0.18), opacity: 0.35, ...ajout });
  const foyer = (u, y, w, k, sol = true) => {
    const g = new THREE.Group(), parts = []; for (let i = 0; i < 6; i++) { const a = i * 1.1, d = i ? 0.1 : 0, h = (i ? 0.26 + (i % 3) * 0.08 : 0.55) * k; parts.push(new THREE.ConeGeometry((i ? 0.06 : 0.11) * k, h, 7, 1, true).translate(Math.cos(a) * d * k, h / 2, Math.sin(a) * d * k)); }
    const f = new THREE.Mesh(mergeGeometries(parts), matFlamme); g.add(f); g.position.set(C.x + u, SOL + y, C.z + w); vifs.add(g);
    if (sol) { const d = new THREE.Mesh(new THREE.CircleGeometry(2.6 * k, 28).rotateX(-PI / 2), matSol); d.position.set(C.x + u, SOL + 0.03, C.z + w); vifs.add(d); } return { f, x: C.x + u, y: SOL + y, z: C.z + w };
  };
  const feux = [foyer(-7, 0.07, 0, 1), foyer(17.15, 0.8, 12.5, 0.8, false), foyer(-7.62, 0.08, -11.25, 0.55, false)];
  const matHalo = new THREE.PointsMaterial({ map: lueurTex, size: 1.1, color: new THREE.Color(1.5, 1.0, 0.55), opacity: 0.55, ...ajout });
  { const g = new THREE.BufferGeometry(), P = new Float32Array(K.halos.length); for (let i = 0; i < P.length; i += 3) P.set([C.x + K.halos[i], SOL + K.halos[i + 1], C.z + K.halos[i + 2]], i); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); const p = new THREE.Points(g, matHalo); p.name = 'halos'; vifs.add(p); }

  // ---------------------------------------------------------------- butin : à des places fixes, pris une fois pour toutes (inventaire)
  jeu.inventaire?.ajouter([
    [-7.0, 0.77, 5.45, 'repas', 2], [-9.3, 0.77, 5.5, 'conserve', 1], [0.88, 0.81, 4.5, 'eau', 1], [0.95, 0.55, -16.05, 'argent', 35], [-4.2, 0.81, -12.7, 'conserve', 2],
    [-16.6, 0.51, -10.15, 'bandage', 2], [-17.6, 0.81, 8.0, 'eau', 2], [14.5, 0.81, -11.9, 'bandage', 1], [-6.6, 0.81, 14.6, 'argent', 15], [1.75, 0.81, 14.8, 'planches', 12],
    [11.55, 0.9, 11.9, 'munitions', 18], [15.2, 0.05, 12.6, 'pierre', 6], [-21.6, 0.05, -3.4, 'bois', 6], [-7, 2.91, -22.65, 'munitions', 12],
  ].map(([u, y, w, objet, n]) => ({ x: C.x + u, y: SOL + y, z: C.z + w, objet, n })), 'semis');

  // ---------------------------------------------------------------- noms affichés (repère de la maison)
  if (jeu.lieux) { maison.updateWorldMatrix(true, false); const lieu = (nom, u0, u1, w0, w1) => { const c = maison.worldToLocal(V(C.x + (u0 + u1) / 2, 0, C.z + (w0 + w1) / 2)), a = (u1 - u0) / 2, b = (w1 - w0) / 2; return { nom, x0: c.x - a, x1: c.x + a, z0: c.z - b, z1: c.z + b, y0: -1, y1: 12 }; };
    jeu.lieux.unshift(...MAISONS.map(([n, u0, u1, w0, w1]) => lieu('Les Palissades · ' + n, u0, u1, w0, w1)), lieu('Les Palissades · La place', -12, 14, -8, 8), lieu('Les bois · Les Palissades', -26, 26, -25, 25)); }

  // ---------------------------------------------------------------- là où vivent les habitants : points [u, w, hauteur], liaisons et postes
  const N = {
    dehors: [27.5, 0], porte: [24, 0], p1: [20, 0], e: [14.3, 0], m: [9.3, 0], c: [3, 0], o: [-3.5, 0],
    gExt: [26.4, -3.4], gInt: [23, 2.1],
    nA: [14.3, -5.4], nB: [14.9, -5.4], nC: [20.05, -5.4, 3.5], nT: [21.7, -5.4, 3.5], sA: [14.3, 5.4], sB: [14.9, 5.4], sC: [20.05, 5.4, 3.5], sT: [21.7, 5.4, 3.5],
    r0: [9.3, -8.8], r1: [6, -8.8], r2: [6, -16.4], r3: [6, -21.45, 2.6], r4: [6, -22.1, 2.6], ronde: [-2, -22.1, 2.6], r5: [-11, -22.1, 2.6], tour: [-12.4, -21.4, 2.6],
    mz: [11.5, -8.8], marchand: [11.5, -6.8], mp: [11.5, -11.4, 0.04], marthe: [11.5, -13.2, 0.04],
    h0: [-2, -4], h1: [-2, -8.8], h2: [-2, -11.4, 0.04], h3: [-2, -13.2, 0.04], chef: [1, -13.2, 0.04], table: [-2.9, -12.9, 0.04],
    ov: [-9, -8.8], ro: [-12.3, -8], rp: [-15.3, -8, 0.04], case: [-17, -8, 0.04],
    ouest: [-12.8, -3], ouest2: [-12.8, 0], cq: [-13.4, 6], cp: [-16.4, 6, 0.04], carree: [-18.2, 6, 0.04],
    cuis: [-9.6, 0], cuisine: [-8.4, 0], b0: [-4.6, -2], bancN: [-7, -2], bn: [-5.6, -2], b1: [-4.6, 2.1], bancS: [-7, 2.1], bs: [-5.6, 2.1],
    l0: [-4.5, 3], l1: [-4.5, 8.8], l2: [-4.5, 12.6, 0.04], l3: [-9.5, 12.6, 0.04], lg: [-9.5, 18, 0.04],
    k0: [4, 8.8], k1: [4, 10.8], cabane: [4, 14, 0.04],
    f0: [9.3, 6.4], f1: [14.2, 6.4], forge: [14.4, 10.9],
    g0: [9.3, 14.5], g1: [12, 14.5], j1: [12, 17], j2: [12, 19.4], enf1: [1.2, -3.2], enf2: [-2.4, 2.3],
  };
  const liens = ['dehors porte p1 e m c o', 'dehors gExt', 'porte gInt', 'e nA nB nC nT', 'e sA sB sC sT', 'm r0 r1 r2 r3 r4 ronde r5 tour', 'r0 mz marchand', 'mz mp marthe',
    'c h0 h1 h2 h3 chef', 'h3 table', 'h1 ov ro rp case', 'ro ouest ouest2 cq cp carree', 'ouest2 cuis cuisine', 'o b0 bn', 'o b1 bs', 'o l0 l1 l2 l3 lg', 'c k0 k1 cabane', 'm f0 f1 forge', 'f0 g0 g1 j1 j2', 'h0 enf1', 'o enf2'];
  const pt = k => { const [u, w, h = 0] = N[k]; return [C.x + u, SOL + h, C.z + w]; };
  const chemins = liens.flatMap(s => { const p = s.split(' '); return p.slice(1).map((k, i) => [pt(p[i]), pt(k)]); });
  const postes = [
    ['gExt', PI / 2, 'garde', 'Sentinelle de la porte'], ['gInt', PI / 2, 'garde', 'Portier'], ['nT', PI / 2, 'garde', 'Guetteur'], ['sT', PI / 2, 'garde', 'Guetteuse'], ['tour', -2.4, 'garde', 'Veilleur du nord'],
    ['marchand', 0, 'marchand', 'Troqueuse'], ['cuisine', PI / 2, 'cuisine', 'Cantinière'], ['j1', -PI / 2, 'jardine', 'Maraîcher'], ['j2', PI / 2, 'jardine', 'Maraîchère'],
    ['bancN', 0, 'assis', 'Vieux chasseur'], ['bancS', PI, 'assis', 'Conteuse'], ['chef', -PI / 2, 'repos', 'Doyenne'], ['forge', PI / 2, 'repos', 'Forgeron'], ['case', -PI / 2, 'repos', 'Guérisseuse'],
    ['enf1', -2.2, 'enfant'], ['enf2', 1.2, 'enfant'],
  ].map(([k, cap, activite, metier]) => { const [x, y, z] = pt(k); return { x, y, z, cap, activite, metier, banc: activite === 'assis' }; });

  let t = 0, fumee = 0;
  return {
    cle: 'fort', nom: C.nom, groupe: K.groupe, postes, chemins,
    maj(dt) {
      t += dt; const d = Math.hypot(camera.position.x - C.x, camera.position.z - C.z); K.groupe.visible = d < 240 && camera.position.y > -1; if (!K.groupe.visible) return; K.dedans.visible = d < 62;
      for (const [i, q] of feux.entries()) q.f.scale.set(1 + 0.09 * Math.sin(t * 11.3 + i), 0.9 + 0.17 * Math.sin(t * 7.1 + i * 2) + 0.12 * Math.sin(t * 17.7), 1 + 0.09 * Math.cos(t * 9.7));
      matSol.opacity = 0.32 + 0.05 * Math.sin(t * 8.3) + 0.03 * Math.sin(t * 19.1); matHalo.opacity = 0.52 + 0.05 * Math.sin(t * 5.3) * Math.sin(t * 2.1);
      if (d < 75 && (fumee -= dt) <= 0) { fumee = 0.28; for (const [x, y, z] of [[feux[0].x, feux[0].y + 0.9, feux[0].z], [C.x + 17.25, SOL + 4.2, C.z + 12.85], [C.x - 7.78, SOL + 4.0, C.z - 11.25]]) jeu.poussiere?.jeter(x + r.pm(0.08), y, z + r.pm(0.08), 0.12 + r.pm(0.08), 0.55, r.pm(0.08), { d: 3.2, s0: 0.15, s1: 1.1, o: 0.09, c: [0.42, 0.40, 0.38] }); }
    }
  };
}
