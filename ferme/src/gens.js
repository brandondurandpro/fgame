// Corps des villageois : un seul maillage articulé par personne (un appel de dessin), habits en couleurs de sommets, outils en main et poses.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { equiper } from './matieres.js';
import { clamp, lerp, doux } from './calcul.js';

const PI = Math.PI, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), v1 = V(), teintes = new Map(), teinte = c => { if (!teintes.has(c)) teintes.set(c, new THREE.Color(c)); return teintes.get(c); };
// os : +x est la gauche du corps (face à +z)
const BASSIN = 0, BUSTE = 1, TETE = 2, BG = 3, AG = 4, BD = 5, AD = 6, CG = 7, JG = 8, PG = 9, CD = 10, JD = 11, PD = 12, OUTIL = 13;
/** [parent (-1 : le maillage), position au repos] */
const OS = [[-1, [0, 0.94, 0]], [BASSIN, [0, 1.02, 0]], [BUSTE, [0, 1.47, 0]], [BUSTE, [0.19, 1.39, 0]], [BG, [0.215, 1.11, 0]], [BUSTE, [-0.19, 1.39, 0]], [BD, [-0.215, 1.11, 0]],
  [BASSIN, [0.095, 0.92, 0]], [CG, [0.095, 0.50, 0]], [JG, [0.095, 0.09, 0]], [BASSIN, [-0.095, 0.92, 0]], [CD, [-0.095, 0.50, 0]], [JD, [-0.095, 0.09, 0]], [-1, [0, 0, 0]]];
const CUISSE = 0.42, JAMBE = 0.41;

export function matiereGens() { const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, side: THREE.DoubleSide }); m.userData.marque = 0.90; return equiper(m, { nom: 'habitant' }); }

// ------------------------------------------------------------------ pièces : géométries indexées portant position, normale, couleur et os
/** Ajoute couleur et liaison ; os : numéro, ou fonction (x, y, z) => [os, os2, part de os2]. */
function lier(g, couleur, os) {
  g.deleteAttribute('uv'); const p = g.attributes.position, n = p.count, col = new Float32Array(n * 3), si = new Uint8Array(n * 4), sw = new Float32Array(n * 4), c = teinte(couleur);
  for (let i = 0; i < n; i++) { const q = typeof os === 'function' ? os(p.getX(i), p.getY(i), p.getZ(i)) : [os, os, 0]; c.toArray(col, i * 3); si[i * 4] = q[0]; si[i * 4 + 1] = q[1]; sw[i * 4] = 1 - q[2]; sw[i * 4 + 1] = q[2]; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); return g;
}
/** Boule déformée. */
const boule = (c, os, rx, ry, rz, x, y, z, a = 10, b = 8) => lier(new THREE.SphereGeometry(1, a, b).scale(rx, ry, rz).translate(x, y, z), c, os);
const bloc = (c, os, w, h, d, x, y, z, rx = 0) => lier(new THREE.BoxGeometry(w, h, d).rotateX(rx).translate(x, y, z), c, os);
const cyl = (c, os, r0, r1, h, x, y, z, n = 8, ouvert = false) => lier(new THREE.CylinderGeometry(r0, r1, h, n, 1, ouvert).translate(x, y, z), c, os);
/** Manchon passant par des anneaux montants [y, rx, rz, x, z, couleur, os] ; couleur : fonction possible de l'angle (0 : devant). Fermé aux bouts. */
function manchon(anneaux, n = 10) {
  const pos = [], col = [], si = [], sw = [], idx = [];
  const point = (x, y, z, c, q) => { pos.push(x, y, z); const k = teinte(c); col.push(k.r, k.g, k.b); si.push(q[0], q[1], 0, 0); sw.push(1 - q[2], q[2], 0, 0); };
  for (const [y, rx, rz, cx, cz, c, os] of anneaux) for (let i = 0; i < n; i++) { const a = i / n * 2 * PI, x = cx + Math.sin(a) * rx, z = cz + Math.cos(a) * rz; point(x, y, z, typeof c === 'function' ? c(a > PI ? a - 2 * PI : a) : c, typeof os === 'function' ? os(x, y, z) : Array.isArray(os) ? os : [os, os, 0]); }
  const L = anneaux.length; for (let r = 0; r < L - 1; r++) for (let i = 0; i < n; i++) { const a = r * n + i, b = r * n + (i + 1) % n; idx.push(a, b, b + n, a, b + n, a + n); }
  for (const [r, haut] of [[0, false], [L - 1, true]]) { const [y, , , cx, cz, c, os] = anneaux[r], k = pos.length / 3; point(cx, y, cz, typeof c === 'function' ? c(0) : c, typeof os === 'function' ? os(cx, y, cz) : Array.isArray(os) ? os : [os, os, 0]); for (let i = 0; i < n; i++) { const a = r * n + i, b = r * n + (i + 1) % n; if (haut) idx.push(k, a, b); else idx.push(k, b, a); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

/** Le corps habillé. h : { peau, cheveux, haut, bas, chaussures, marque, coiffure, barbe, couvre, gilet, tablier, jupe, tunique, cape, bottes, epaules, courtes, carrure, outil, dos } */
function batir(h) {
  const L = [], c = h.carrure || 1;
  for (const s of [1, -1]) {
    const cuisse = s > 0 ? CG : CD, jambe = cuisse + 1, pied = cuisse + 2, x = s * 0.095, tige = h.bottes || 0.15, m = y => y < 0.44 ? [jambe, jambe, 0] : y > 0.57 ? [cuisse, cuisse, 0] : [jambe, cuisse, doux(0.44, 0.57, y)], a = (y, rx, col) => [y, rx * c * 1.1, rx * 1.18 * c, x, -0.005, col, m(y)];
    const profil = [[0.08, 0.042], [0.15, 0.046], [0.28, 0.056], [0.40, 0.052], [0.46, 0.054], [0.50, 0.056], [0.55, 0.062], [0.72, 0.074], [0.90, 0.084], [0.97, 0.066]], rayon = y => { const i = profil.findIndex(q => q[0] >= y), [y1, r1] = profil[i], [y0, r0] = profil[Math.max(0, i - 1)]; return y1 === y0 ? r1 : lerp(r0, r1, (y - y0) / (y1 - y0)); };
    L.push(manchon([...profil.filter(q => q[0] < tige).map(([y, r]) => a(y, r * 1.1, h.chaussures)), a(tige, rayon(tige) * 1.12, h.chaussures), a(tige, rayon(tige), h.bas), ...profil.filter(q => q[0] > tige).map(([y, r]) => a(y, r, h.bas))], 9));
    L.push(boule(h.chaussures, pied, 0.056 * c, 0.046, 0.115, x, 0.046, 0.035));
    // bras : manche jusqu'au poignet, ou retroussée au coude
    const b = s > 0 ? BG : BD, av = b + 1, bm = y => y < 1.06 ? [av, av, 0] : y > 1.17 ? [b, b, 0] : [av, b, doux(1.06, 1.17, y)], bx = y => s * (y > 1.11 ? lerp(0.215, 0.19, (y - 1.11) / 0.28) * (0.5 + 0.5 * c) : lerp(0.235, 0.215, (y - 0.84) / 0.27) * (0.5 + 0.5 * c)), br = (y, r, col) => [y, r * c * 1.16, r * c * 1.16, bx(y), 0.004, col, bm(y)], bas = h.courtes ? h.peau : h.haut;
    L.push(manchon([br(0.84, 0.028, bas), br(0.95, 0.035, bas), br(1.07, 0.040, bas), br(1.07, 0.041, h.haut), br(1.11, 0.043, h.haut), br(1.16, 0.045, h.haut), br(1.28, 0.049, h.haut), br(1.38, 0.056, h.haut), br(1.425, 0.032, h.haut)], 8));
    L.push(boule(h.peau, av, 0.026, 0.048, 0.036, bx(0.84), 0.80, 0.012, 8, 6), boule(h.peau, av, 0.010, 0.025, 0.010, bx(0.84) - s * 0.012, 0.815, 0.045, 5, 4));
    if (h.epaules) L.push(boule(h.epaules, b, 0.075, 0.045, 0.080, s * 0.20 * (0.5 + 0.5 * c), 1.395, 0));
    if (h.marque && s > 0) L.push(cyl(h.marque, b, 0.061 * c, 0.060 * c, 0.05, bx(1.26), 1.26, 0.004, 9, true));
  }
  const cote = (k, part) => (x) => [k, x > 0 ? CG : CD, part * clamp(Math.abs(x) / 0.08)];
  // bassin, ceinture, buste, cou
  L.push(manchon([[0.855, 0.11, 0.08, 0, 0, h.bas, BASSIN], [0.91, 0.150 * c, 0.108 * c, 0, -0.004, h.bas, BASSIN], [0.98, 0.146 * c, 0.112 * c, 0, 0, h.bas, BASSIN], [1.05, 0.130 * c, 0.102 * c, 0, 0, h.bas, BASSIN]], 12));
  const E = 1.12, ventre = h.gilet ? a => Math.abs(a) < 0.3 ? h.haut : h.gilet : h.tablier ? a => Math.abs(a) < 0.9 ? h.tablier : h.haut : h.haut, poitrine = h.gilet ? ventre : h.haut, g = h.gilet ? 1.06 : 1;
  L.push(manchon([[1.01, 0.136 * c * g, 0.098 * E * c * g, 0, 0, ventre, [BASSIN, BUSTE, 0.4]], [1.09, 0.130 * c * g, 0.093 * E * c * g, 0, 0, ventre, BUSTE], [1.20, 0.148 * c * g, 0.106 * E * c * g, 0, 0.004, ventre, BUSTE], [1.30, 0.170 * c * g, 0.112 * E * c * g, 0, 0.002, poitrine, BUSTE], [1.38, 0.187 * c, 0.098 * E * c * g, 0, -0.006, poitrine, BUSTE], [1.435, 0.148 * c, 0.086, 0, -0.01, h.haut, BUSTE], [1.465, 0.066, 0.058, 0, -0.008, h.haut, BUSTE]], 16));
  L.push(cyl(h.ceinture || '#2a1c10', BASSIN, 0.148 * c, 0.148 * c, 0.045, 0, 1.035, 0, 16, true).scale(1, 1, 0.80));
  L.push(manchon([[1.43, 0.047, 0.047, 0, -0.008, h.peau, BUSTE], [1.50, 0.043, 0.043, 0, -0.004, h.peau, [BUSTE, TETE, 0.6]], [1.56, 0.045, 0.045, 0, 0, h.peau, TETE]], 8));
  if (h.jupe) L.push(manchon([[0.34, 0.215, 0.185, 0, 0, h.jupe, cote(BASSIN, 0.75)], [0.55, 0.19, 0.165, 0, 0, h.jupe, cote(BASSIN, 0.65)], [0.80, 0.17 * c, 0.135 * c, 0, 0, h.jupe, cote(BASSIN, 0.4)], [1.04, 0.131 * c, 0.10 * c, 0, 0, h.jupe, BASSIN]], 14));
  if (h.tunique) L.push(manchon([[0.66, 0.195 * c, 0.165 * c, 0, 0, h.tunique, cote(BASSIN, 0.65)], [0.86, 0.178 * c, 0.145 * c, 0, 0, h.tunique, cote(BASSIN, 0.35)], [0.98, 0.160 * c, 0.126 * c, 0, 0, h.tunique, BASSIN], [1.10, 0.138 * c, 0.108 * c, 0, 0, h.tunique, BUSTE]], 14), cyl(h.marque, BASSIN, 0.158 * c, 0.158 * c, 0.06, 0, 1.03, 0, 16, true).scale(1, 1, 0.80));
  if (h.tablier) L.push(lier(new THREE.CylinderGeometry(0.150 * c, 0.185 * c, 0.50, 12, 3, true, -1.05, 2.1).scale(1, 1, 0.86).translate(0, 0.80, 0.006), h.tablier, cote(BASSIN, 0.6)));
  if (h.foulard) L.push(lier(new THREE.TorusGeometry(0.058, 0.02, 6, 14).rotateX(PI / 2).translate(0, 1.465, -0.004), h.foulard, BUSTE));
  if (h.cape) { const q = new THREE.CylinderGeometry(0.17, 0.30, 0.74, 12, 4, true, PI - 1.35, 2.7).scale(1, 1, 0.72).translate(0, 1.07, -0.012); L.push(lier(q, h.cape, (x, y) => [BUSTE, BASSIN, 1 - doux(0.9, 1.25, y)])); }
  if (h.dos === 'hotte') L.push(cyl('#6a4a26', BUSTE, 0.105, 0.075, 0.34, 0, 1.23, -0.17, 9), cyl('#8a6a3a', BUSTE, 0.112, 0.112, 0.04, 0, 1.40, -0.17, 9), boule('#4a6a28', BUSTE, 0.09, 0.05, 0.08, 0, 1.43, -0.17, 7, 5));
  if (h.dos === 'sac') L.push(boule('#5a4a2c', BUSTE, 0.13, 0.17, 0.085, 0, 1.22, -0.16), bloc('#3a2a18', BUSTE, 0.2, 0.06, 0.06, 0, 1.40, -0.15));
  // tête
  const tete = new THREE.SphereGeometry(1, 18, 14), p = tete.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < 0) { const k = 1 + y * 0.26; p.setX(i, p.getX(i) * k); if (p.getZ(i) < 0) p.setZ(i, p.getZ(i) * k); } } tete.scale(0.092, 0.115, 0.102).computeVertexNormals(); L.push(lier(tete.translate(0, 1.615, 0.004), h.peau, TETE));
  for (const s of [-1, 1]) L.push(boule('#e4ded2', TETE, 0.0125, 0.009, 0.007, s * 0.032, 1.626, 0.094, 8, 6), boule('#2c1a0e', TETE, 0.0062, 0.0062, 0.004, s * 0.031, 1.626, 0.1005, 6, 5), bloc(h.cheveux, TETE, 0.032, 0.007, 0.009, s * 0.033, 1.646, 0.097), boule(h.peau, TETE, 0.012, 0.026, 0.018, s * 0.092, 1.612, -0.002, 7, 5));
  L.push(boule(h.peau, TETE, 0.014, 0.024, 0.020, 0, 1.597, 0.100, 8, 6), bloc('#8a3e36', TETE, 0.032, 0.007, 0.006, 0, 1.563, 0.0915));
  const calotte = (col, rx, ry, rz, y, z, penche, theta = 0.52) => lier(new THREE.SphereGeometry(1, 16, 8, 0, 2 * PI, 0, PI * theta).scale(rx, ry, rz).rotateX(penche).translate(0, y, z), col, TETE), ch = h.coiffure;
  if (ch !== 'chauve') L.push(calotte(h.cheveux, 0.101, 0.126, 0.114, 1.620, -0.004, -0.42)); else L.push(boule(h.cheveux, TETE, 0.096, 0.035, 0.085, 0, 1.59, -0.022));
  if (ch === 'long') L.push(manchon([[1.40, 0.060, 0.028, 0, -0.085, h.cheveux, [TETE, BUSTE, 0.6]], [1.50, 0.092, 0.048, 0, -0.068, h.cheveux, TETE], [1.62, 0.092, 0.062, 0, -0.045, h.cheveux, TETE]], 10));
  if (ch === 'chignon') L.push(boule(h.cheveux, TETE, 0.05, 0.045, 0.045, 0, 1.665, -0.108));
  if (ch === 'queue') L.push(manchon([[1.43, 0.012, 0.012, 0, -0.15, h.cheveux, TETE], [1.55, 0.035, 0.03, 0, -0.14, h.cheveux, TETE], [1.66, 0.022, 0.022, 0, -0.10, h.cheveux, TETE]], 7));
  if (ch === 'tresses') for (const s of [-1, 1]) L.push(manchon([[1.37, 0.012, 0.012, s * 0.10, 0.03, h.cheveux, [TETE, BUSTE, 0.5]], [1.43, 0.026, 0.024, s * 0.098, 0.02, h.cheveux, TETE], [1.52, 0.020, 0.018, s * 0.095, -0.01, h.cheveux, TETE], [1.61, 0.028, 0.028, s * 0.085, -0.035, h.cheveux, TETE]], 7));
  if (h.barbe) L.push(lier(new THREE.SphereGeometry(1, 12, 6, 0, PI, PI * 0.62, PI * 0.38).scale(0.083, 0.128, 0.110).translate(0, 1.612, 0.004), h.cheveux, TETE), bloc(h.cheveux, TETE, 0.05, 0.011, 0.012, 0, 1.575, 0.097));
  const w = h.couvre, cw = h.teinteCouvre;
  if (w === 'casque') L.push(calotte(cw, 0.113, 0.118, 0.124, 1.660, -0.004, -0.12, 0.5), lier(new THREE.TorusGeometry(0.117, 0.01, 5, 20).rotateX(PI / 2).scale(1, 1, 1.07).rotateX(-0.12).translate(0, 1.662, -0.004), cw, TETE), bloc(cw, TETE, 0.018, 0.022, 0.2, 0, 1.775, -0.02, -0.12));
  if (w === 'kepi') L.push(cyl(cw, TETE, 0.098, 0.104, 0.062, 0, 1.718, -0.004, 14), bloc(cw, TETE, 0.11, 0.009, 0.07, 0, 1.69, 0.115, 0.12));
  if (w === 'paille') L.push(cyl(cw, TETE, 0.205, 0.215, 0.012, 0, 1.702, 0, 18), cyl(cw, TETE, 0.075, 0.108, 0.07, 0, 1.742, 0, 14), cyl(h.marque, TETE, 0.105, 0.109, 0.02, 0, 1.718, 0, 14, true));
  if (w === 'capuche') L.push(lier(new THREE.SphereGeometry(1, 16, 12, PI / 2 + 0.95, 2 * PI - 1.9, 0, PI * 0.74).scale(0.126, 0.148, 0.135).translate(0, 1.622, -0.008), cw, TETE), manchon([[1.43, 0.13, 0.10, 0, -0.02, cw, BUSTE], [1.49, 0.075, 0.07, 0, -0.035, cw, [BUSTE, TETE, 0.5]]], 12));
  if (w === 'feuilles') for (let i = 0; i < 13; i++) { const a = i / 13 * 2 * PI; L.push(lier(new THREE.SphereGeometry(1, 6, 4).scale(0.022, 0.008, 0.044).rotateX(-0.9).rotateY(a).translate(Math.sin(a) * 0.104, 1.682 + Math.cos(a) * 0.02 + (i % 2) * 0.012, Math.cos(a) * 0.112 - 0.004), i % 3 ? cw : '#a8722a', TETE)); }
  if (w === 'bandeau') L.push(lier(new THREE.TorusGeometry(0.102, 0.012, 5, 20).rotateX(PI / 2).scale(1, 1, 1.1).rotateX(-0.25).translate(0, 1.668, -0.002), cw, TETE));
  // outil : modelé autour de la poignée (origine)
  const o = h.outil, bois = '#5a3c20', fer = '#8a8a86';
  if (o === 'lance') L.push(cyl(bois, OUTIL, 0.016, 0.018, 1.90, 0, 0.02, 0, 7), cyl(fer, OUTIL, 0.001, 0.034, 0.17, 0, 1.05, 0, 6), cyl(h.marque, OUTIL, 0.024, 0.024, 0.07, 0, 0.93, 0, 7));
  if (o === 'houe') L.push(cyl(bois, OUTIL, 0.015, 0.015, 1.05, 0, -0.30, 0, 7), bloc(fer, OUTIL, 0.13, 0.018, 0.10, 0, -0.82, 0.045));
  if (o === 'louche') L.push(cyl(bois, OUTIL, 0.009, 0.009, 0.36, 0, -0.12, 0, 6), lier(new THREE.SphereGeometry(0.038, 9, 5, 0, 2 * PI, PI / 2, PI / 2).translate(0, -0.30, 0), fer, OUTIL));
  if (o === 'panier') L.push(cyl('#7a5a2e', OUTIL, 0.125, 0.095, 0.12, 0, -0.19, 0, 11, true), cyl('#5a3e1e', OUTIL, 0.095, 0.095, 0.012, 0, -0.248, 0, 11), lier(new THREE.TorusGeometry(0.12, 0.009, 5, 12, PI).translate(0, -0.13, 0), '#5a3e1e', OUTIL), boule('#7a2a2a', OUTIL, 0.08, 0.035, 0.08, 0, -0.14, 0, 7, 4), boule('#4a6a28', OUTIL, 0.05, 0.03, 0.05, 0.04, -0.12, 0.02, 6, 4));
  if (o === 'baton') L.push(cyl(bois, OUTIL, 0.017, 0.022, 1.48, 0, -0.20, 0, 7), boule(bois, OUTIL, 0.032, 0.04, 0.032, 0, 0.55, 0, 7, 5));
  const geo = mergeGeometries(L); for (const q of L) q.dispose(); return geo;
}

// ------------------------------------------------------------------ poses : [bassin y, bassin z, buste x, buste y, tête x, tête y, bras g x, z, coude g, bras d x, z, coude d, cuisse g, genou g, pied g, cuisse d, genou d, pied d]
const HY = 0, HZ = 1, TX = 2, TY = 3, KX = 4, KY = 5, AGX = 6, AGZ = 7, CGX = 8, ADX = 9, ADZ = 10, CDX = 11, LG = 12, N = 18;
/** Jambe : cheville visée en (avant z, hauteur y), hanche à la hauteur hh. */
function jambe(P, i, z, y, hh) {
  const dy = hh - y, d = clamp(Math.hypot(z, dy), 0.2, CUISSE + JAMBE - 1e-4), a = Math.acos(clamp((CUISSE * CUISSE + d * d - JAMBE * JAMBE) / (2 * CUISSE * d), -1, 1)), b = Math.acos(clamp((CUISSE * CUISSE + JAMBE * JAMBE - d * d) / (2 * CUISSE * JAMBE), -1, 1));
  P[i] = -(Math.atan2(z, dy) + a); P[i + 1] = PI - b; P[i + 2] = -(P[i] + P[i + 1]);
}
/** Longueur d'un cycle de marche, corps à l'échelle 1 : le pied d'appui recule exactement aussi vite que le corps avance. */
export const FOULEE = 1.05;
const pas = p => { p -= Math.floor(p); if (p < 0.6) return [FOULEE * (0.3 - p), 0]; const q = (p - 0.6) / 0.4; return [lerp(-0.3, 0.3, doux(0, 1, q)) * FOULEE, Math.sin(PI * q) * 0.085]; };
/** Les pas raccourcissent en pente (dénivelé par mètre) : la phase doit avancer d'autant plus vite pour que le pied d'appui ne glisse pas. */
export const raccourci = pente => 1 / (1 + Math.abs(pente) * 0.6);
function marche(P, phi, bras, pente) {
  const G = pas(phi), D = pas(phi + 0.5); let hh = 0.915; for (const q of [G, D]) { q[0] *= raccourci(pente); if (!q[1]) hh = Math.min(hh, 0.09 + q[0] * pente + Math.sqrt(0.826 ** 2 - q[0] * q[0])); }
  P[HY] = hh + 0.02; P[HZ] = 0; [G, D].forEach(([z, h], k) => { jambe(P, LG + k * 3, z, 0.09 + h + z * pente, hh); P[LG + k * 3 + 2] -= Math.atan(pente); });
  const s = Math.cos(phi * 2 * PI); P[TX] = 0.05; P[TY] = s * 0.07; P[AGX] = s * 0.38 * bras; P[ADX] = -s * 0.38 * bras; P[AGZ] = 0.07; P[ADZ] = -0.07; P[CGX] = -0.25 + s * 0.12; P[CDX] = -0.25 - s * 0.12;
}
/** Pose au repos selon l'activité ; t : temps propre du personnage. */
function repos(P, quoi, t) {
  P.fill(0); const r = Math.sin(t * 1.6), lent = Math.sin(t * 0.37); P[HY] = 0.935; P[TX] = r * 0.012; P[TY] = lent * 0.08; P[KY] = Math.sin(t * 0.53) * 0.45 * Math.sin(t * 0.17); P[AGZ] = 0.08 + r * 0.01; P[ADZ] = -0.08 - r * 0.01; P[CGX] = P[CDX] = -0.12;
  for (const i of [LG, LG + 3]) { P[i] = -0.02; P[i + 1] = 0.04; P[i + 2] = -0.02; }
  if (quoi === 'garde') { P[TX] = -0.04; P[KY] = Math.sin(t * 0.33) * 0.8; P[ADX] = -0.22; P[ADZ] = -0.16; P[CDX] = -1.15; P[AGX] = 0.06; }
  else if (quoi === 'bras-croises') { P[AGX] = P[ADX] = -0.35; P[AGZ] = -0.12; P[ADZ] = 0.12; P[CGX] = -1.75; P[CDX] = -1.6; P[TX] = -0.03; }
  else if (quoi === 'marchand') { const g = Math.max(0, Math.sin(t * 0.9)) ** 3; P[TX] = 0.08 + r * 0.01; P[AGX] = -0.35 - g * 0.5; P[ADX] = -0.35; P[CGX] = -0.9 - g * 0.5; P[CDX] = -1.0; P[AGZ] = 0.12 + g * 0.2; P[ADZ] = -0.1; }
  else if (quoi === 'jardine') { const k = 0.5 + 0.5 * Math.sin(t * 2.4); P[HY] = 0.86; P[HZ] = -0.05; P[TX] = 0.48 + k * 0.16; P[TY] = 0; P[KX] = -0.15; P[KY] = 0; P[ADX] = -0.85 - (1 - k) * 0.75; P[CDX] = -0.35; P[AGX] = -0.75 - (1 - k) * 0.65; P[CGX] = -0.75; P[AGZ] = -0.22; P[ADZ] = 0.06; jambe(P, LG, 0.17, 0.09, 0.84); jambe(P, LG + 3, -0.14, 0.09, 0.84); }
  else if (quoi === 'cuisine') { P[TX] = 0.20; P[TY] = Math.sin(t * 2.1) * 0.05; P[KX] = 0.15; P[KY] *= 0.3; P[ADX] = -0.80 + Math.sin(t * 2.6) * 0.14; P[ADZ] = -0.06 + Math.cos(t * 2.6) * 0.16; P[CDX] = -0.75; P[AGX] = -0.15; P[CGX] = -0.5; P[AGZ] = 0.2; }
  else if (quoi === 'assis') { P[HY] = 0.545; P[TX] = 0.06 + r * 0.015; P[AGX] = P[ADX] = -0.42; P[CGX] = P[CDX] = -0.85; P[AGZ] = -0.02; P[ADZ] = 0.02; for (const i of [LG, LG + 3]) { P[i] = -1.48; P[i + 1] = 1.48 + Math.sin(t * 0.4 + i) * 0.05; P[i + 2] = 0; } }
  else if (quoi === 'coussin') { P[HY] = 0.19; P[TX] = 0.16 + r * 0.015; P[AGX] = P[ADX] = -0.75; P[CGX] = P[CDX] = -0.65; P[AGZ] = -0.03; P[ADZ] = 0.03; for (const i of [LG, LG + 3]) { P[i] = -2.08; P[i + 1] = 1.55 + Math.sin(t * 0.3 + i) * 0.04; P[i + 2] = 0.5; } }
  else if (quoi === 'enfant') { const s = Math.max(0, Math.sin(t * 2.2)) * Math.max(0, Math.sin(t * 0.31)); P[HY] = 0.935 - s * 0.05; P[AGX] = -s * 2.4; P[ADX] = Math.sin(t * 1.3) * 0.25; P[AGZ] = 0.12 + s * 0.2; P[KY] = Math.sin(t * 1.1) * 0.6; }
}

export class Corps {
  /** h : apparence (voir batir), taille et échelle de tête comprises. */
  constructor(h, matiere) {
    const geo = batir(h), m = this.maille = new THREE.SkinnedMesh(geo, matiere), os = this.os = OS.map(() => new THREE.Bone());
    OS.forEach(([parent, p], i) => { const q = parent < 0 ? [0, 0, 0] : OS[parent][1]; os[i].position.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]); (parent < 0 ? m : os[parent]).add(os[i]); });
    m.updateMatrixWorld(true); m.bind(new THREE.Skeleton(os)); m.boundingSphere = new THREE.Sphere(V(0, 0.9, 0), 1.35); m.boundingBox = null; m.castShadow = m.receiveShadow = true;
    os[TETE].scale.setScalar(h.tete || 1); this.o = new THREE.Group(); this.o.add(m); this.o.scale.setScalar(h.taille || 1); this.outil = h.outil; this.P = new Float32Array(N); this.Q = new Float32Array(N); this.R = new Float32Array(N); this.pose = null;
  }
  /** e : { quoi (pose au repos), t, phi (phase de marche), allure (0 arrêt, 1 en marche), regard: [tangage, lacet] | null, peur (0..1) }. */
  animer(dt, e) {
    const P = this.P, Q = this.Q, neuf = !this.pose, k = neuf ? 1 : 1 - Math.exp(-7 * dt); if (neuf) this.pose = new Float32Array(N); const C = this.pose;
    repos(Q, e.quoi, e.t); if (e.regard) { Q[KX] = e.regard[0]; Q[KY] = e.regard[1]; } if (e.peur > 0) { const s = Math.sin(e.t * 17) * 0.1; Q[AGX] = Q[ADX] = -1.25 + s; Q[CGX] = Q[CDX] = -1.15; Q[AGZ] = 0.35; Q[ADZ] = -0.35; Q[TX] = -0.08; }
    for (let i = 0; i < N; i++) C[i] += (Q[i] - C[i]) * k; P.set(C);
    if (e.allure > 0.01) { const R = this.R; R.set(C); marche(R, e.phi, this.outil === 'lance' || this.outil === 'panier' ? 0.55 : 1, e.pente || 0); if (this.outil === 'lance' || this.outil === 'baton') { R[ADX] = -0.22 + R[ADX] * 0.3; R[CDX] = -1.15; R[ADZ] = -0.16; } for (let i = 0; i < N; i++) if (i !== KX && i !== KY) P[i] += (R[i] - P[i]) * e.allure; }
    const o = this.os; o[BASSIN].position.set(0, P[HY], P[HZ]); o[BUSTE].rotation.set(P[TX], P[TY], 0); o[TETE].rotation.set(P[KX], P[KY], 0); o[BG].rotation.set(P[AGX], 0, P[AGZ]); o[AG].rotation.set(P[CGX], 0, 0); o[BD].rotation.set(P[ADX], 0, P[ADZ]); o[AD].rotation.set(P[CDX], 0, 0);
    for (let s = 0; s < 2; s++) for (let j = 0; j < 3; j++) o[(s ? CD : CG) + j].rotation.x = P[LG + s * 3 + j];
    if (this.outil) this.tenir(e);
  }
  /** Place l'outil dans la main (gauche pour le panier). */
  tenir(e) {
    const main = this.os[this.outil === 'panier' ? AG : AD], U = this.os[OUTIL]; this.o.updateMatrixWorld(true); v1.set(0, -0.30, 0.018).applyMatrix4(main.matrixWorld); this.maille.worldToLocal(v1); U.position.copy(v1); U.rotation.set(0, 0, 0);
    if (this.outil === 'houe') U.rotation.x = e.quoi === 'jardine' && e.allure < 0.5 ? -0.55 - Math.sin(e.t * 2.4) * 0.25 : 2.7;
    else if (this.outil === 'louche' && e.allure > 0.5) U.rotation.x = 0.5;
    else if (this.outil === 'lance' || this.outil === 'baton') U.position.y = Math.max(U.position.y, this.outil === 'lance' ? 0.93 : 0.94);
  }
}
