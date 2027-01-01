// Les quartiers : couchettes en alcôve, cloisons ajourées, table commune, office et effets personnels.
// decorer({ lot, monde, M, j, n, y, h, groupe, q }) : lot.add(matiere, geometrie, tuile) ; monde.obstacles[j] / monde.disques[j] ;
// y = sol, h = plafond ; peut renvoyer une fonction (secondes, position) appelée tant que le niveau est affiché.
// Ce fichier fournit aussi à la nef et au belvédère leurs repères locaux (le dessin et la collision d'un même geste).
import * as THREE from 'three';
import { rng } from '../../../src/util.js';
import { EP, NOYAU, pan } from '../tour.js';

const TAU = Math.PI * 2;

/** Repère posé en (x, y, z) et tourné de ry : u le long de l'objet, alt au-dessus du sol, v vers l'avant. */
export function repere(lot, monde, j, x, y, z, ry = 0) {
  const c = Math.cos(ry), s = Math.sin(ry), ici = (u, v) => [x + u * c + v * s, z - u * s + v * c];
  const add = (mat, g, tuile) => lot.add(mat, g.rotateY(ry).translate(x, y, z), tuile);
  return {
    add, ici, ry,
    bloc: (mat, w, h, d, u, alt, v, tuile) => add(mat, new THREE.BoxGeometry(w, h, d).translate(u, alt, v), tuile),
    /** Fût de cylindre posé sur `alt` (r0 en haut, r1 en bas). */
    fut: (mat, r0, r1, h, u, alt, v, n = 16, tuile) => add(mat, new THREE.CylinderGeometry(r0, r1, h, n).translate(u, alt + h / 2, v), tuile),
    tore: (mat, r, e, u, alt, v, n = 32) => add(mat, new THREE.TorusGeometry(r, e, 6, n).rotateX(Math.PI / 2).translate(u, alt, v)),
    boule: (mat, r, u, alt, v) => add(mat, new THREE.SphereGeometry(r, 10, 8).translate(u, alt, v)),
    /** Collision rectangulaire ; `bas` : la caméra peut passer par-dessus. */
    solide(u, v, w, d, haut, bas) { const [X, Z] = ici(u, v); monde.obstacles[j].push({ x: X, z: Z, hx: w / 2, hz: d / 2, a: -ry, y1: y + haut, bas }); },
    rond(u, v, r, haut, bas) { const [X, Z] = ici(u, v); monde.obstacles[j].push({ x: X, z: Z, r, y1: y + haut, bas }); },
  };
}

/** Repère collé au pan k : v = 0 sur le mur intérieur, v > 0 vers la salle. */
export function mural(lot, monde, j, y, ap, k, retrait = EP) {
  const f = pan(k, ap, retrait), um = (f.u0 + f.u1) / 2, p = f.point(um, 0, 0);
  return { ...repere(lot, monde, j, p.x, y, p.z, Math.atan2(-f.nx, -f.nz)), L: f.u1 - f.u0, um };
}

/** Toile peinte par code, répétable. */
export function toile(w, h, peindre) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; peindre(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}

/** Matière mate qui garde un peu de sa couleur dans la pénombre. */
export const mat = (color, o = {}, lueur = 0.1) => new THREE.MeshStandardMaterial({ color, roughness: 0.92, metalness: 0, emissive: color, emissiveIntensity: lueur, emissiveMap: o.map ?? null, ...o });

/** Panneau de w × h percé de feuilles alternées, épais de 6 cm, debout, centré sur u, posé sur 0. */
export function claustra(w, h) {
  const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h); s.lineTo(-w / 2, h); s.closePath();
  const nx = Math.floor((w - 0.2) / 0.5), ny = Math.floor((h - 0.2) / 0.42);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = (i - (nx - 1) / 2) * 0.5, y = h / 2 + (j - (ny - 1) / 2) * 0.42, a = (i + j) % 2 ? 0.6 : -0.6, c = Math.cos(a) * 0.19, d = Math.sin(a) * 0.19;
    const p = new THREE.Path(); p.moveTo(x - c, y - d);
    p.quadraticCurveTo(x + d * 0.95, y - c * 0.95, x + c, y + d); p.quadraticCurveTo(x - d * 0.95, y + c * 0.95, x - c, y - d); s.holes.push(p);
  }
  return new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: false, curveSegments: 5 }).translate(0, 0, -0.03);
}

/** Lanterne de papier pendue à son câble, du plafond (toit) jusqu'à la hauteur alt. */
function lanterne(R, M, papier, u, v, alt, toit, r = 0.5) {
  R.fut(M.noir, 0.018, 0.018, toit - alt - r * 1.2, u, alt + r * 1.2, v, 5);
  R.add(papier, new THREE.SphereGeometry(r, 16, 10).scale(1, 1.25, 1).translate(u, alt, v));
  for (const [k, dy] of [[0.5, 1.15], [1.01, 0], [0.5, -1.15]]) R.tore(M.laiton, r * k, 0.02, u, alt + r * dy, v, 24);
  for (let i = 0; i < 4; i++) R.add(M.bois, new THREE.TorusGeometry(r * 1.005, 0.012, 4, 24).scale(1, 1.25, 1).rotateY(i * Math.PI / 4).translate(u, alt, v));
  R.fut(M.laiton, 0.04, 0.09, 0.18, u, alt + r * 1.2, v, 8); R.fut(M.laiton, 0.02, 0.02, 0.35, u, alt - r * 1.55, v, 5);
}

/** Petits objets posés sur une surface : livres, bocal, tasse, galet de cristal, cadre. */
function bibelots(R, M, T, r, u, alt, v, large) {
  let x = u - large / 2 + 0.08;
  while (x < u + large / 2 - 0.18) {
    const k = r();
    if (k < 0.32) { const nb = 2 + r() * 4 | 0; for (let i = 0; i < nb && x < u + large / 2 - 0.1; i++) { const e = 0.05 + r() * 0.05, hh = 0.22 + r() * 0.13; R.bloc(T.couleurs[r() * 4 | 0], e, hh, 0.18, x, alt + hh / 2, v); x += e + 0.008; } x += 0.1; }
    else if (k < 0.5) { R.fut(T.verre, 0.07, 0.09, 0.24, x + 0.08, alt, v, 10); R.fut(M.laiton, 0.05, 0.05, 0.04, x + 0.08, alt + 0.24, v, 10); x += 0.28; }
    else if (k < 0.64) { R.fut(M.laiton, 0.065, 0.05, 0.11, x + 0.07, alt, v, 10); R.tore(M.laiton, 0.065, 0.008, x + 0.07, alt + 0.11, v, 12); x += 0.24; }
    else if (k < 0.74) { R.add(M.eau, new THREE.OctahedronGeometry(0.08).scale(1, 1.5, 1).translate(x + 0.1, alt + 0.14, v)); R.fut(M.bronze, 0.07, 0.09, 0.04, x + 0.1, alt, v, 8); x += 0.3; }
    else if (k < 0.86) { R.add(M.laiton, new THREE.BoxGeometry(0.28, 0.36, 0.03).translate(x + 0.16, alt + 0.18, v - 0.04)); R.bloc(T.couleurs[r() * 4 | 0], 0.21, 0.29, 0.012, x + 0.16, alt + 0.18, v - 0.018); x += 0.4; }
    else x += 0.25;
  }
}

/** Une alcôve à deux couchettes, adossée au mur : centre u, large de 4,5 m, profonde de 2,8 m. */
function alcove(R, M, T, r, u, i) {
  const drap = T.couleurs[i % 4], autre = T.couleurs[(i + 1 + (r() * 2 | 0)) % 4], cote = r() < 0.5 ? 1 : -1;
  R.bloc(T.tentures[i % 4], 4.2, 3.5, 0.08, u, 1.85, 0.08, 2);
  // les deux couchettes : cadre de bois, matelas, oreiller, couverture retombante
  for (const base of [0, 2.25]) {
    R.bloc(M.bois, 4.28, base ? 0.16 : 0.46, 1.5, u, base + (base ? 0.22 : 0.23), 0.82);
    R.bloc(M.laiton, 4.3, 0.05, 0.05, u, base + (base ? 0.29 : 0.45), 1.58);
    const m = base + (base ? 0.4 : 0.56);
    R.bloc(T.lin, 4.05, 0.2, 1.34, u, m, 0.82, 1);
    R.add(T.lin, new THREE.SphereGeometry(0.3, 12, 8).scale(1, 0.42, 1.5).translate(u - cote * 1.65, m + 0.17, 0.8));
    R.bloc(base ? autre : drap, 2.5, 0.09, 1.4, u + cote * 0.72, m + 0.13, 0.84, 1.2);
    R.bloc(base ? autre : drap, 2.5, 0.34, 0.05, u + cote * 0.72, m - 0.04, 1.565, 1.2);
    if (r() < 0.7) R.add(autre, new THREE.CylinderGeometry(0.14, 0.14, 1.15, 10).rotateX(Math.PI / 2).translate(u + cote * 1.75, m + 0.3, 0.84), 1);
  }
  // tablette entre les deux lits, avec les affaires de chacun
  R.bloc(M.bois, 3.6, 0.06, 0.34, u, 1.38, 0.28); bibelots(R, M, T, r, u, 1.41, 0.3, 3.4);
  R.bloc(M.bois, 2.4, 0.06, 0.3, u - cote * 0.6, 3.25, 0.26); bibelots(R, M, T, r, u - cote * 0.6, 3.28, 0.28, 2.2);
  R.bloc(M.ambre, 3.8, 0.04, 0.04, u, 2.22, 0.2);
  // montants et échelle
  for (const s of [-2.1, 2.1]) R.fut(M.laiton, 0.05, 0.05, 2.3, u + s, 0.4, 1.56, 8);
  for (const s of [-0.22, 0.22]) R.fut(M.laiton, 0.03, 0.03, 2.9, u + cote * 1.35 + s, 0, 1.64, 6);
  for (let k = 0; k < 7; k++) R.bloc(M.bois, 0.44, 0.04, 0.06, u + cote * 1.35, 0.32 + k * 0.37, 1.64);
  // rideau plissé à demi tiré, sur sa tringle
  R.add(M.laiton, new THREE.CylinderGeometry(0.025, 0.025, 4.3, 6).rotateZ(Math.PI / 2).translate(u, 2.2, 1.66));
  const pli = new THREE.PlaneGeometry(1.1, 1.62, 18, 1), p = pli.attributes.position;
  for (let k = 0; k < p.count; k++) p.setZ(k, Math.sin(p.getX(k) * 22) * 0.07);
  pli.computeVertexNormals(); R.add(drap, pli.translate(u - cote * 1.55, 1.37, 1.7));
  R.solide(u, 0.84, 4.3, 1.7, 2.9);
  // coffre au pied du lit, bottes, sac ou tabouret
  const c = u - cote * 1.75;
  R.bloc(M.bois, 0.92, 0.5, 0.52, c, 0.25, 1.96); R.add(M.bronze, new THREE.CylinderGeometry(0.26, 0.26, 0.92, 12, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).scale(1, 0.55, 1).translate(c, 0.5, 1.96));
  for (const s of [-0.32, 0.32]) R.bloc(M.laiton, 0.06, 0.54, 0.54, c + s, 0.26, 1.96);
  R.solide(c, 1.96, 1, 0.6, 1.4, true);
  if (r() < 0.75) for (const s of [0, 0.24]) { R.fut(T.cuir, 0.08, 0.08, 0.34, u + cote * 0.3 + s, 0, 1.78, 10); R.bloc(T.cuir, 0.16, 0.1, 0.28, u + cote * 0.3 + s, 0.05, 1.88); }
  else R.add(autre, new THREE.SphereGeometry(0.28, 10, 8).scale(1, 1.1, 0.75).translate(u + cote * 0.4, 0.3, 1.85), 0.8);
  // linteau et enseigne lumineuse de l'alcôve
  R.bloc(M.bronze, 4.5, 0.4, 0.3, u, 3.85, 2.55); R.bloc(M.ambre, 4.1, 0.05, 0.08, u, 3.63, 2.55);
  R.add(M.laiton, new THREE.TorusGeometry(0.75, 0.06, 6, 24, Math.PI).translate(u, 4.05, 2.55));
  R.add(M.blanc, new THREE.SphereGeometry(0.09, 10, 8).translate(u, 4.42, 2.55));
  R.bloc(M.bronze, 4.5, 0.12, 2.7, u, 4.05, 1.25);
}

/** Cloison entre deux alcôves (ou isolée) : cadre de laiton et claustra. */
function cloison(R, M, u, v, fond, haut = 3.75) {
  R.add(M.bronze, claustra(fond - 0.1, haut - 0.5).rotateY(Math.PI / 2).translate(u, 0.4, v));
  R.bloc(M.bronze, 0.16, 0.4, fond, u, 0.2, v); R.bloc(M.laiton, 0.14, 0.12, fond, u, haut - 0.04, v);
  R.bloc(M.bronze, 0.2, haut + 0.2, 0.2, u, (haut + 0.2) / 2, v + fond / 2); R.boule(M.laiton, 0.12, u, haut + 0.3, v + fond / 2);
  R.solide(u, v, 0.22, fond + 0.2, haut);
}

/** Niche haute : les couchettes qu'on aperçoit aux étages, derrière leur balcon. */
function nicheHaute(R, M, T, r, u, alt) {
  const t = T.couleurs[r() * 4 | 0];
  R.bloc(T.tentures[r() * 4 | 0], 3.5, 2.7, 0.1, u, alt + 1.45, 0.08, 2);
  R.bloc(M.bronze, 4.2, 0.24, 1.15, u, alt, 0.55); R.bloc(M.ambre, 3.8, 0.05, 0.06, u, alt - 0.15, 1.08);
  for (const s of [-1.9, 1.9]) { R.bloc(M.bronze, 0.22, 3.1, 0.5, u + s, alt + 1.65, 0.28); R.add(M.laiton, new THREE.ConeGeometry(0.2, 0.7, 4).rotateX(Math.PI).translate(u + s, alt - 0.45, 0.35)); }
  R.add(M.laiton, new THREE.TorusGeometry(1.9, 0.11, 6, 24, Math.PI).scale(1, 0.55, 1).translate(u, alt + 3.2, 0.3));
  if (r() < 0.55) R.add(M.ambre, new THREE.SphereGeometry(0.11, 8, 6).translate(u + (r() - 0.5) * 2.4, alt + 2.4, 0.3));
  R.bloc(T.lin, 2.8, 0.22, 0.7, u, alt + 0.45, 0.45, 1); R.bloc(t, 1.7, 0.08, 0.76, u + (r() < 0.5 ? -0.5 : 0.5), alt + 0.6, 0.46, 1.2);
  if (r() < 0.6) R.bloc(t, 0.85, 2.3, 0.08, u + (r() < 0.5 ? -1.3 : 1.3), alt + 1.6, 0.35, 1);
  for (let k = -4; k <= 4; k++) R.fut(M.laiton, 0.025, 0.025, 0.85, u + k * 0.46, alt + 0.12, 1.06, 6);
  R.bloc(M.bois, 4.1, 0.08, 0.12, u, alt + 1.0, 1.06);
}

function ecrivains() {
  const r = rng(91);
  const trame = toile(128, 128, (g, w, h) => {
    g.fillStyle = '#d8d8d8'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < w; i += 3) { g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${0.08 + r() * 0.2})`; g.fillRect(i, 0, 1.5, h); g.fillStyle = `rgba(0,0,0,${0.06 + r() * 0.18})`; g.fillRect(0, i, w, 1.5); }
    g.fillStyle = 'rgba(0,0,0,.28)'; for (const y of [20, 30, 84]) g.fillRect(0, y, w, 5);
    g.fillStyle = 'rgba(255,255,255,.6)'; g.fillRect(0, 25, w, 2);
  });
  const t = (c, l = 0.14) => mat(c, { map: trame, side: THREE.DoubleSide }, l);
  return {
    couleurs: [t(0x9c3b22), t(0x1f6a6a), t(0xb07a24), t(0x4a5a2c)],
    tentures: [t(0x5a2418, 0.2), t(0x153c44, 0.2), t(0x5c421a, 0.2), t(0x2e3a1e, 0.2)],
    lin: t(0xcdb893, 0.1), cuir: mat(0x3a2012, { roughness: 0.6 }), verre: mat(0x3f8f86, { roughness: 0.12, metalness: 0.2 }, 0.25),
    pain: mat(0xb9772f, {}, 0.12), terre: mat(0x8a4a2a, { roughness: 0.75 }), feuille: mat(0x3e7a34, { side: THREE.DoubleSide }, 0.18),
    papier: new THREE.MeshStandardMaterial({ color: 0x3a2410, emissive: 0xffbc6a, emissiveIntensity: 0.85, roughness: 0.9 }),
  };
}

/** Tapis tissé : bordures, médaillon et franges. */
const tapis = (fond, filet, motif) => mat(0xffffff, { map: toile(512, 256, (g, w, h) => {
  g.fillStyle = fond; g.fillRect(0, 0, w, h);
  for (const [m, e, c] of [[8, 14, filet], [30, 4, motif], [44, 8, filet]]) { g.strokeStyle = c; g.lineWidth = e; g.strokeRect(m, m, w - 2 * m, h - 2 * m); }
  for (let i = 0; i < 5; i++) { const x = 100 + i * 78, y = h / 2, k = i === 2 ? 58 : 34;
    for (const [q, c] of [[1, filet], [0.72, fond], [0.46, motif], [0.18, filet]]) { g.fillStyle = c; g.beginPath(); g.moveTo(x - k * q, y); g.lineTo(x, y - k * q); g.lineTo(x + k * q, y); g.lineTo(x, y + k * q); g.fill(); } }
  g.fillStyle = motif; for (let x = 56; x < w - 50; x += 18) for (const y of [62, h - 68]) g.fillRect(x, y, 8, 8);
}) }, 0.12);

export function plante(R, M, T, r, u, alt, v, k = 1) {
  R.fut(T.terre, 0.22 * k, 0.15 * k, 0.34 * k, u, alt, v, 12); R.tore(M.laiton, 0.22 * k, 0.018, u, alt + 0.34 * k, v, 16);
  for (let i = 0; i < 16; i++) {
    const a = r() * TAU, l = (0.35 + r() * 0.5) * k, f = new THREE.PlaneGeometry(0.12 * k, l).translate(0, l / 2, 0).rotateX(0.2 + r() * 0.8).rotateY(a);
    R.add(T.feuille, f.translate(u, alt + 0.3 * k, v));
  }
}

/** Le coin des ablutions et celui des bagages, entre le noyau et les alcôves du fond. */
function H_fond(lot, monde, M, T, r, j, y, toit) {
  // la vasque : bassin de laiton sur pied, eau claire, col de cygne et bancs
  const L = repere(lot, monde, j, 13, y, -15);
  L.fut(M.bronze, 0.5, 0.75, 0.3, 0, 0, 0, 12); L.fut(M.bronze, 0.3, 0.3, 0.5, 0, 0.3, 0, 12); L.fut(M.laiton, 1.5, 0.6, 0.35, 0, 0.8, 0, 32);
  L.tore(M.laiton, 1.5, 0.07, 0, 1.15, 0, 48); L.fut(M.eau, 1.38, 1.38, 0.02, 0, 1.138, 0, 32);
  L.fut(M.laiton, 0.07, 0.1, 1.2, 0, 1.1, 0, 10); L.add(M.laiton, new THREE.TorusGeometry(0.35, 0.05, 6, 20, Math.PI).translate(0.35, 2.3, 0));
  L.fut(M.eau, 0.018, 0.018, 1.17, 0.7, 1.13, 0, 6); L.rond(0, 0, 1.58, 1.4, true);
  for (let k = 0; k < 5; k++) { const a = k / 5 * TAU; L.fut(T.terre, 0.07, 0.09, 0.22, Math.sin(a) * 1.3, 1.16, Math.cos(a) * 1.3, 10); }
  lanterne(L, M, T.papier, 0, 0, 4.4, toit, 0.5);
  // le fil à linge entre deux mâts
  const F = repere(lot, monde, j, 7.5, y, -21, 0);
  for (const u of [-2.6, 2.6]) { F.fut(M.bois, 0.07, 0.1, 2.7, u, 0, 0, 10); F.boule(M.laiton, 0.11, u, 2.76, 0); F.fut(M.bronze, 0.3, 0.38, 0.14, u, 0, 0, 10); }
  F.bloc(M.laiton, 5.2, 0.03, 0.03, 0, 2.55, 0);
  for (let k = 0; k < 5; k++) { const h = 0.8 + r() * 0.8; F.bloc(k % 2 ? T.lin : T.couleurs[r() * 4 | 0], 0.75, h, 0.03, -2 + k, 2.55 - h / 2, 0, 1); }
  F.solide(0, 0, 5.8, 0.75, 2.8);
  // les malles empilées, avec un instrument à cordes et des rouleaux
  const B = repere(lot, monde, j, -12.5, y, -15, 0.7);
  for (const [u, alt, v, w, h, c] of [[0, 0, 0, 1.6, 0.8, 0], [1.75, 0, 0.1, 1.3, 0.65, 1], [0.1, 0.8, 0, 1.15, 0.55, 2], [-1.55, 0, -0.1, 1.1, 1.0, 3]]) {
    B.bloc(c % 2 ? M.bois : T.cuir, w, h, 0.85, u, alt + h / 2, v, 1);
    for (const s of [-0.32, 0.32]) B.bloc(M.laiton, 0.07, h + 0.03, 0.88, u + s * w, alt + h / 2, v);
    B.bloc(M.laiton, 0.18, 0.2, 0.04, u, alt + h * 0.7, v + 0.44);
  }
  B.add(M.bois, new THREE.SphereGeometry(0.34, 16, 12).scale(1, 1.25, 0.45).translate(1.75, 1.07, 0.1)); B.add(M.bois, new THREE.BoxGeometry(0.1, 0.95, 0.08).translate(1.75, 1.85, 0.1)); B.add(M.noir, new THREE.CircleGeometry(0.1, 16).translate(1.75, 1.1, 0.26));
  for (let k = 0; k < 3; k++) B.add(T.couleurs[k], new THREE.CylinderGeometry(0.17, 0.17, 1.5, 12).rotateZ(Math.PI / 2).translate(-0.9 + k * 0.08, 0.17 + (k === 2 ? 0.28 : 0), 0.65 + (k === 2 ? 0.17 : k * 0.34)), 1);
  B.solide(0.05, 0.2, 4.4, 1.6, 1.4, true);
  lanterne(B, M, T.papier, 0, 0.8, 4, toit, 0.5);
}

export function decorer({ lot, monde, M, j, n, y }) {
  const r = rng(404), T = ecrivains(), toit = n.salle;

  // ------------------------------------------------ les alcôves, sur sept pans, et deux étages de niches au-dessus
  let i = 0;
  for (const k of [1, 2, 3, 4, 5, 6, 7]) {
    const R = mural(lot, monde, j, y, n.ap, k);
    for (const u of [-4.5, 0, 4.5]) { alcove(R, M, T, r, u, i++); nicheHaute(R, M, T, r, u, 5.6); nicheHaute(R, M, T, r, u, 13.6); }
    for (const u of [-6.75, -2.25, 2.25, 6.75]) {
      cloison(R, M, u, 1.38, 2.6);
      R.bloc(M.noir, 0.06, 0.3, 0.06, u, 3.05, 2.78); R.add(T.papier, new THREE.SphereGeometry(0.14, 10, 8).scale(1, 1.4, 1).translate(u, 2.75, 2.86));
      // pilastres qui montent d'un étage à l'autre
      R.fut(M.mur, 0.16, 0.2, toit - 4.6, u, 4.1, 0.2, 8, 3);
      for (const a of [5.4, 9.4, 13.4, 17.4]) R.tore(M.laiton, 0.23, 0.04, u, a, 0.2, 14);
    }
  }

  // ------------------------------------------------ l'office, sur le pan de façade
  const F = mural(lot, monde, j, y, n.ap, 0);
  F.bloc(M.bronze, 13.6, 0.92, 0.9, 0, 0.46, 0.52); F.bloc(M.bois, 13.9, 0.08, 1.02, 0, 0.96, 0.54); F.bloc(M.ambre, 13.4, 0.04, 0.04, 0, 0.86, 0.99);
  for (let u = -6.2; u <= 6.3; u += 1.24) { F.bloc(M.mur, 1.06, 0.62, 0.05, u, 0.43, 0.99, 3); F.bloc(M.laiton, 0.34, 0.04, 0.05, u, 0.66, 1.03); }
  F.solide(0, 0.54, 13.9, 1.1, 1.4, true);
  for (const a of [2.05, 2.95]) {
    for (const u of [-4.6, 4.6]) { F.bloc(M.bois, 4.4, 0.07, 0.42, u, a, 0.3); bibelots(F, M, T, r, u, a + 0.035, 0.32, 4.2); }
  }
  for (const u of [-6.8, -2.4, 2.4, 6.8]) { F.bloc(M.bronze, 0.14, 3.6, 0.5, u, 2.3, 0.25); F.boule(M.laiton, 0.12, u, 4.2, 0.4); }
  F.add(M.bronze, new THREE.CylinderGeometry(0.55, 1.6, 1.1, 4).rotateY(Math.PI / 4).translate(0, 2.9, 0.75));
  F.bloc(M.ambre, 1.9, 0.05, 0.9, 0, 2.34, 0.75); F.fut(M.bronze, 0.3, 0.3, toit - 3.4, 0, 3.4, 0.5, 10);
  F.add(M.grille, new THREE.PlaneGeometry(2.6, 0.9).translate(0, 1.6, 0.06));
  for (const u of [-0.9, -0.45, 0.45, 0.9]) { F.fut(M.noir, 0.006, 0.006, 0.45, u, 1.9, 0.6, 4); F.add(T.terre, new THREE.SphereGeometry(0.17, 12, 8, 0, TAU, Math.PI / 2).translate(u, 1.9, 0.6)); }
  for (const u of [-3.3, -0.35, 0.35, 3.3]) { F.fut(T.terre, 0.14, 0.2, 0.34, u, 1.0, 0.45, 12); F.fut(M.laiton, 0.16, 0.16, 0.04, u, 1.34, 0.45, 12); }
  for (const u of [-5.6, -2.2, 2.4, 5.4]) for (let k = 0; k < 3; k++) F.add(T.pain, new THREE.SphereGeometry(0.15, 10, 8).scale(1.4, 0.75, 1).translate(u + k * 0.32 - 0.3, 1.1, 0.5 + (k % 2) * 0.15), 0.6);
  for (const u of [-9, 9]) { plante(F, M, T, r, u, 0, 0.8, 1.6); F.rond(u, 0.8, 0.45, 1.4, true); }

  // ------------------------------------------------ la table commune, ses bancs et son tapis
  const C = repere(lot, monde, j, 0, y, 11);
  C.add(tapis('#6e2616', '#d6a95c', '#1d5c5e'), new THREE.PlaneGeometry(12, 5.4).rotateX(-Math.PI / 2).translate(0, 0.008, 0));
  C.bloc(M.bois, 8.6, 0.1, 1.45, 0, 0.84, 0); C.bloc(M.laiton, 8.64, 0.03, 1.49, 0, 0.775, 0);
  for (const u of [-3.6, 0, 3.6]) { C.bloc(M.bronze, 0.18, 0.78, 0.9, u, 0.39, 0); C.bloc(M.laiton, 0.34, 0.08, 1.15, u, 0.04, 0); }
  C.bloc(M.bronze, 7.2, 0.1, 0.1, 0, 0.3, 0);
  for (const v of [-1.18, 1.18]) {
    C.bloc(M.bois, 8, 0.09, 0.44, 0, 0.47, v); C.bloc(T.couleurs[v < 0 ? 1 : 0], 7.8, 0.07, 0.4, 0, 0.55, v, 1.2);
    for (const u of [-3.7, -1.25, 1.25, 3.7]) C.bloc(M.bronze, 0.14, 0.44, 0.36, u, 0.22, v);
  }
  C.bloc(T.couleurs[2], 7.6, 0.012, 0.44, 0, 0.897, 0, 1.2);
  for (let u = -3.6; u <= 3.7; u += 1.2) for (const v of [-0.48, 0.48]) {
    if (r() < 0.85) { C.fut(M.laiton, 0.17, 0.11, 0.06, u, 0.89, v, 14); if (r() < 0.6) C.boule(r() < 0.5 ? T.pain : T.feuille, 0.07, u, 0.97, v); }
    if (r() < 0.7) C.fut(T.verre, 0.05, 0.04, 0.14, u + 0.32, 0.89, v * 0.7, 10);
  }
  for (const u of [-2.4, 0, 2.4]) { C.fut(M.laiton, 0.14, 0.18, 0.05, u, 0.9, 0, 12); C.fut(T.papier, 0.09, 0.09, 0.26, u, 0.95, 0, 12); C.fut(M.laiton, 0.02, 0.12, 0.1, u, 1.21, 0, 10); }
  for (const u of [-1.2, 1.2]) { C.fut(T.terre, 0.09, 0.15, 0.32, u, 0.9, 0.05, 12); C.fut(T.terre, 0.06, 0.05, 0.1, u, 1.22, 0.05, 10); }
  C.solide(0, 0, 8.7, 2.85, 1.4, true);
  for (const u of [-3, 0, 3]) lanterne(C, M, T.papier, u, 0, u ? 4.4 : 5.2, toit, u ? 0.46 : 0.66);

  // ------------------------------------------------ cloisons ajourées isolées, qui séparent le dortoir du commun
  for (const s of [-1, 1]) for (const z of [-1.8, 4.2]) {
    const R = repere(lot, monde, j, s * 9.6, y, z);
    cloison(R, M, 0, 0, 3.2, 3.4);
  }

  // ------------------------------------------------ à l'ouest, le coin de veillée : table basse, coussins, jeu de pions
  const V = repere(lot, monde, j, -15, y, 1.5);
  V.add(tapis('#123f46', '#caa254', '#8c3320'), new THREE.PlaneGeometry(6.4, 6.4).rotateX(-Math.PI / 2).translate(0, 0.009, 0));
  V.fut(M.bois, 1.05, 1.05, 0.08, 0, 0.44, 0, 24); V.fut(M.bronze, 0.22, 0.5, 0.44, 0, 0, 0, 8); V.tore(M.laiton, 1.05, 0.025, 0, 0.5, 0, 32);
  for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) V.bloc((a + b) % 2 ? M.laiton : M.noir, 0.17, 0.012, 0.17, a * 0.17, 0.527, b * 0.17);
  for (let k = 0; k < 7; k++) { const a = (r() * 5 | 0) - 2, b = (r() * 5 | 0) - 2; V.fut(k % 2 ? M.eau : T.couleurs[0], 0.035, 0.055, 0.12, a * 0.17, 0.53, b * 0.17, 8); }
  V.rond(0, 0, 1.1, 1.4, true);
  for (let k = 0; k < 5; k++) {
    const a = k / 5 * TAU + 0.4, u = Math.sin(a) * 2.25, v = Math.cos(a) * 2.25;
    V.add(T.couleurs[k % 4], new THREE.SphereGeometry(0.52, 14, 10).scale(1, 0.42, 1).translate(u, 0.22, v), 1); V.tore(M.laiton, 0.5, 0.015, u, 0.22, v, 24); V.rond(u, v, 0.48, 0.5, true);
  }
  lanterne(V, M, T.papier, 0, 0, 3.6, toit, 0.6);

  // ------------------------------------------------ à l'est, l'établi : une maquette de voilier, des outils, des casiers
  const E = repere(lot, monde, j, 15, y, 1.5, -Math.PI / 2);
  E.add(tapis('#3c3f22', '#c99a48', '#7c2a1c'), new THREE.PlaneGeometry(6, 3.6).rotateX(-Math.PI / 2).translate(0, 0.009, 0.4));
  E.bloc(M.bois, 3.8, 0.12, 1.2, 0, 0.9, -0.2); for (const u of [-1.7, 1.7]) E.bloc(M.bronze, 0.18, 0.84, 1.0, u, 0.42, -0.2);
  E.bloc(M.bronze, 3.4, 0.08, 0.8, 0, 0.35, -0.2); bibelots(E, M, T, r, 0, 0.39, -0.1, 3.0);
  E.add(M.bois, new THREE.SphereGeometry(0.5, 16, 10, 0, TAU, Math.PI / 2).scale(1.5, 0.6, 0.5).translate(-0.5, 1.36, -0.2));
  E.fut(M.laiton, 0.04, 0.12, 0.1, -0.5, 0.96, -0.2, 8);
  for (const [u, hh] of [[-0.75, 0.85], [-0.25, 1.05]]) { E.fut(M.laiton, 0.012, 0.018, hh, u, 1.36, -0.2, 6); E.add(T.lin, new THREE.PlaneGeometry(0.36, hh * 0.6).translate(u + 0.19, 1.36 + hh * 0.6, -0.2), 0.5); }
  for (let k = 0; k < 6; k++) E.add(M.laiton, new THREE.BoxGeometry(0.06, 0.03, 0.34 + r() * 0.2).rotateY(r() - 0.5).translate(0.45 + k * 0.22, 0.975, -0.15));
  E.solide(0, -0.2, 3.9, 1.3, 1.4, true);
  E.rond(0.2, 1.3, 0.34, 0.7, true); E.fut(M.bois, 0.34, 0.34, 0.08, 0.2, 0.5, 1.3, 16); E.fut(M.bronze, 0.08, 0.22, 0.5, 0.2, 0, 1.3, 8);
  for (const u of [-2.62, 2.62]) {
    for (let a = 0; a < 5; a++) E.bloc(M.bois, 1.3, 0.06, 0.6, u, 0.1 + a * 0.55, -0.3);
    for (const s of [-0.65, 0.65]) E.bloc(M.bronze, 0.08, 2.4, 0.62, u + s, 1.2, -0.3);
    for (let a = 0; a < 4; a++) { if (a % 2) bibelots(E, M, T, r, u, 0.13 + a * 0.55, -0.22, 1.2); else for (const s of [-0.32, 0.3]) E.bloc(T.couleurs[r() * 4 | 0], 0.5, 0.32, 0.46, u + s, 0.29 + a * 0.55, -0.3, 1); }
    E.solide(u, -0.3, 1.4, 0.7, 2.4);
    plante(E, M, T, r, u, 2.35, -0.3, 0.9);
  }
  lanterne(E, M, T.papier, 0, 0.3, 3.5, toit, 0.55);

  // ------------------------------------------------ derrière le noyau : le lavoir, la lingerie et les malles
  H_fond(lot, monde, M, T, r, j, y, toit);

  // le chemin de tapis qui mène de la porte au commun
  const P = repere(lot, monde, j, 0, y, 2);
  P.add(tapis('#153c44', '#c99a48', '#6e2616'), new THREE.PlaneGeometry(9.6, 2.6).rotateX(-Math.PI / 2).rotateY(Math.PI / 2).translate(0, 0.007, 0));

  // ------------------------------------------------ lampions hauts et grand anneau au-dessus du commun
  const H = repere(lot, monde, j, 0, y, 0);
  for (const [u, v, a, k] of [[-11, 12, 7.5, 0.7], [11, 12, 8.6, 0.7], [-7, 3, 9.5, 0.55], [7, 3, 7.8, 0.55], [-13, -12, 6.5, 0.6], [13, -12, 7, 0.6], [-6, -22, 8, 0.6], [6, -22, 6.8, 0.6], [0, 19, 9, 0.8], [-17, 9, 11, 0.6], [17, 9, 10, 0.6]]) lanterne(H, M, T.papier, u, v, a, toit, k);
  // plantes de part et d'autre du commun
  for (const [x, z] of [[-6.6, 16.5], [6.6, 16.5], [-12, 9], [12, 9]]) { plante(H, M, T, r, x, 0, z, 1.9); H.rond(x, z, 0.5, 1.4, true); }
  // le noyau habillé : patères et capes près de la porte
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) {
    const a = s * (0.42 + k * 0.17), R = repere(lot, monde, j, NOYAU.x + Math.sin(a) * NOYAU.rMur, y, NOYAU.z + Math.cos(a) * NOYAU.rMur, a);
    R.boule(M.laiton, 0.07, 0, 2.15, 0.1); R.add(T.couleurs[(k + (s > 0 ? 2 : 0)) % 4], new THREE.ConeGeometry(0.34, 1.3, 10, 1, true).scale(1, 1, 0.4).translate(0, 1.45, 0.17), 1);
    R.bloc(M.bronze, 0.75, 0.12, 0.08, 0, 2.2, 0.04);
  }
}
