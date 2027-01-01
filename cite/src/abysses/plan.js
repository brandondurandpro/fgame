// Le plan de la base sous-marine et sa physique. Aucun rendu ici : les mêmes polygones servent au décor (base.js)
// et aux collisions. Repère : plancher à y = 0, le sas au sud (+z), le hangar au nord (-z). Unités : le mètre.
import { RAYON, pousserHors, dansObstacle, solDisques } from '../mondes/physique.js';

export const PORTE_H = 3.2;            // hauteur des ouvertures
export const EPAIS = 0.3;              // épaisseur des parois

const rect = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
/** Octogone à côtés droits d'apothème a : bords parallèles aux axes. */
const octo = (cx, cz, a) => {
  const R = a / Math.cos(Math.PI / 8);
  return Array.from({ length: 8 }, (_, k) => { const t = Math.PI / 8 + k * Math.PI / 4; return [cx + Math.cos(t) * R, cz + Math.sin(t) * R]; });
};

// bords : 'verre' (baie), 'mur' (plein), 'vide' (rien : extrémité d'un couloir). rect : nord(z0), est, sud(z1), ouest.
export const PIECES = [
  { id: 'sas', nom: 'Sas de plongée', poly: octo(0, 34, 5.5), h: 6, bord: 'verre' },
  { id: 'galerie', nom: 'Galerie des courants', poly: rect(-2.2, 10, 2.2, 28.5), h: 3.4, bords: ['vide', 'verre', 'vide', 'verre'], voute: 4.6 },
  { id: 'observatoire', nom: 'Observatoire', poly: octo(0, 0, 10), h: 5, bord: 'verre', dome: 10 },
  { id: 'salon', nom: 'Salon panoramique', poly: [[-15, -10], [-15, 10], [-28, 10], [-33, 5], [-33, -5], [-28, -10]], h: 5, bord: 'verre' },
  { id: 'laboratoire', nom: 'Laboratoire marin', poly: rect(15, -10, 32, 10), h: 4.6, bord: 'verre' },
  { id: 'plongee', nom: 'Centre de plongée', poly: rect(-9, -27, 9, -15), h: 4.4, bords: ['verre', 'verre', 'verre', 'verre'] },
  { id: 'hangar', nom: 'Hangar et puits de lune', poly: rect(-13, -56, 13, -32), h: 10, bord: 'verre' },
  { id: 'couloirO', nom: 'Coursive ouest', poly: rect(-15, -2, -10, 2), h: 3.4, bords: ['verre', 'vide', 'verre', 'vide'], couloir: true },
  { id: 'couloirE', nom: 'Coursive est', poly: rect(10, -2, 15, 2), h: 3.4, bords: ['verre', 'vide', 'verre', 'vide'], couloir: true },
  { id: 'couloirN', nom: 'Coursive nord', poly: rect(-2, -15, 2, -10), h: 3.4, bords: ['vide', 'verre', 'vide', 'verre'], couloir: true },
  { id: 'couloirH', nom: 'Coursive du hangar', poly: rect(-2, -32, 2, -27), h: 3.4, bords: ['vide', 'verre', 'vide', 'verre'], couloir: true },
];
export const piece = id => PIECES.find(p => p.id === id);

// Les percements des murs. axe : direction du mur ('x' ou 'z') ; porte : un sas coulissant s'y ouvre.
// face : le côté d'où l'on arrive (l'enseigne de `nom` y est accrochée)
const O = (x, z, axe, w, porte, nom, face, retour) => ({ x, z, axe, w, porte, nom, face, retour });
export const OUVERTURES = [
  O(0, 28.5, 'x', 4.4, true, 'Galerie des courants', 1, 'Sas de plongée'), O(0, 10, 'x', 4.4, true, 'Observatoire', 1, 'Vers le sas'),
  O(-10, 0, 'z', 4, false), O(-15, 0, 'z', 4, true, 'Salon panoramique', 1, 'Observatoire'),
  O(10, 0, 'z', 4, false), O(15, 0, 'z', 4, true, 'Laboratoire marin', -1, 'Observatoire'),
  O(0, -10, 'x', 4, false), O(0, -15, 'x', 4, true, 'Centre de plongée', 1, 'Observatoire'),
  O(0, -27, 'x', 4, false), O(0, -32, 'x', 4, true, 'Hangar · puits de lune', 1, 'Centre de plongée'),
];

/** Le bassin du hangar (puits ouvert sur l'océan). */
export const PUITS = { x0: -6, x1: 6, z0: -52, z1: -38, eau: -0.55, fond: -4.6 };
/** Le vaisseau au mouillage : position de son centre, proue au nord, rampe posée sur le quai sud. */
export const AMARRAGE = { x: 0, y: 1.28, z: -43.7, yaw: 0 };
export const MILIEU = 1.45;                 // hauteur du centre au-dessus du ventre
// repère du vaisseau (z vers l'arrière) ramené au monde
const PLANCHER_BORD = AMARRAGE.y - MILIEU + 0.29, CHARNIERE_Z = 3.75, BOUT_RAMPE = 6.05, PASSAGE = 1.2;
export const ASCENSEUR = { x: 0, z: 38.1, r: 1.2 };
/** Les piles qui posent la base sur le fond : [x, z]. */
export const BEQUILLES = [[-3, 34], [3, 34], [-6, -5], [6, -5], [-6, 5], [6, 5], [-27, -6], [-27, 6], [-18, -6], [-18, 6], [19, -6], [19, 6], [28, -6], [28, 6], [-6.5, -18], [6.5, -18], [-6.5, -24], [6.5, -24], [-11, -34], [11, -34], [-11, -54], [11, -54], [0, 19]];

/** Distance signée de (x, z) au bord d'un polygone convexe : négative à l'intérieur. */
export function ecart(poly, x, z) {
  let cx = 0, cz = 0; for (const p of poly) { cx += p[0]; cz += p[1]; } cx /= poly.length; cz /= poly.length;
  let max = -Infinity;
  for (let i = 0; i < poly.length; i++) {
    const [ax, az] = poly[i], [bx, bz] = poly[(i + 1) % poly.length];
    let nx = bz - az, nz = ax - bx; const l = Math.hypot(nx, nz); nx /= l; nz /= l;
    if ((cx - ax) * nx + (cz - az) * nz > 0) { nx = -nx; nz = -nz; }
    max = Math.max(max, (x - ax) * nx + (z - az) * nz);
  }
  return max;
}

/** Les morceaux pleins d'un bord, une fois les ouvertures retirées : [[t0, t1]] en mètres depuis le début. */
export function decouper(a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L;
  const trous = [];
  for (const o of OUVERTURES) {
    const t = (o.x - a[0]) * ux + (o.z - a[1]) * uz, loin = Math.abs((o.x - a[0]) * uz - (o.z - a[1]) * ux);
    if (loin < 0.05 && t > 0.2 && t < L - 0.2) trous.push([Math.max(0, t - o.w / 2), Math.min(L, t + o.w / 2), o]);
  }
  trous.sort((p, q) => p[0] - q[0]);
  const pleins = []; let d = 0;
  for (const [t0, t1] of trous) { if (t0 - d > 0.06) pleins.push([d, t0]); d = t1; }
  if (L - d > 0.06) pleins.push([d, L]);
  return { pleins, trous, L, ux, uz, a: Math.atan2(uz, ux) };
}

export function creerPlan() {
  const murs = [], meubles = [], disques = [];
  for (const p of PIECES) p.poly.forEach((A, i) => {
    const B = p.poly[(i + 1) % p.poly.length], type = p.bords?.[i] ?? p.bord ?? 'verre';
    if (type === 'vide') return;
    const { pleins, ux, uz, a } = decouper(A, B);
    for (const [t0, t1] of pleins) {
      const m = (t0 + t1) / 2;
      murs.push({ x: A[0] + ux * m, z: A[1] + uz * m, hx: (t1 - t0) / 2, hz: EPAIS / 2, a, y1: p.dome ?? p.h });
    }
  });
  // garde-corps du puits de lune : trop haut pour être sauté
  {
    const m = 0.3, { x0, x1, z0, z1 } = PUITS, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, hx = (x1 - x0) / 2 + m, hz = (z1 - z0) / 2 + m;
    meubles.push({ x: cx, z: cz - hz, hx: hx + 0.08, hz: 0.08, a: 0, y1: 1.15, garde: true });
    for (const s of [-1, 1]) {
      meubles.push({ x: cx + s * hx, z: cz, hx: 0.08, hz: hz + 0.08, a: 0, y1: 1.15, garde: true });
      const a = PASSAGE, b = hx + 0.08;        // le bord sud, de part et d'autre de la rampe
      meubles.push({ x: cx + s * (a + b) / 2, z: cz + hz, hx: (b - a) / 2, hz: 0.08, a: 0, y1: 1.15, garde: true });
    }
  }
  // ------------------------------------------------------------ à bord du vaisseau au mouillage
  const navire = { aQuai: true, dedans: false };
  const bx = (x, z, w, d, y1 = 3) => ({ x: AMARRAGE.x + x, z: AMARRAGE.z + z, hx: w / 2, hz: d / 2, a: 0, y1 });
  const bord = [bx(0, -3.35, 3.6, 0.6), { x: AMARRAGE.x, z: AMARRAGE.z - 2.2, r: 0.36, y1: 2 }];
  for (const s of [-1, 1]) bord.push(
    bx(s * 1.72, 0.35, 0.22, 6.8),                          // flancs
    bx(s * 1.33, 1.9, 0.6, 3.5, 1.2),                       // banquettes
    bx(s * 1.08, -2.8, 0.84, 0.66, 1.4),                    // consoles latérales
    bx(s * 1.24, -1.0, 1.16, 0.18),                         // cloison
    bx(s * 1.44, 3.9, 0.58, 0.4),                           // montants de la porte
    bx(s * 1.2, (CHARNIERE_Z + BOUT_RAMPE) / 2, 0.12, BOUT_RAMPE - CHARNIERE_Z));       // bords de la rampe
  const portillon = { x: 0, z: PUITS.z1 + 0.3, hx: PASSAGE, hz: 0.08, a: 0, y1: 1.15 };
  /** Repère du vaisseau, ou null s'il n'est pas là. */
  const local = (x, z) => navire.aQuai ? [x - AMARRAGE.x, z - AMARRAGE.z] : null;
  const dansCabine = (x, z) => { const l = local(x, z); return !!l && Math.abs(l[0]) < 1.75 && l[1] > -3.1 && l[1] <= CHARNIERE_Z; };
  const surRampe = (x, z) => { const l = local(x, z); return !!l && Math.abs(l[0]) < PASSAGE && l[1] > CHARNIERE_Z && l[1] <= BOUT_RAMPE + 0.1; };
  /** Hauteur du plancher de bord ou de la rampe sous (x, z), ou null. */
  const solBord = (x, z) => dansCabine(x, z) ? PLANCHER_BORD
    : surRampe(x, z) ? PLANCHER_BORD + 0.04 - 0.14 * Math.min(1, (z - AMARRAGE.z - CHARNIERE_Z) / (BOUT_RAMPE - CHARNIERE_Z)) : null;
  /** La caméra contre la coque : dedans quand le personnage est à bord, dehors sinon. */
  function pleinBord(q) {
    if (!navire.aQuai) return false;
    const x = q.x - AMARRAGE.x, z = q.z - AMARRAGE.z, h = q.y - PLANCHER_BORD;
    if (navire.dedans) {
      if (z > CHARNIERE_Z) return !(Math.abs(x) < 0.95 && h > 0.12 && h < 1.95) && z < CHARNIERE_Z + 1.2;
      if (Math.abs(z + 1.0) < 0.16 && (Math.abs(x) > 0.5 || h > 1.75)) return true;
      return !(Math.abs(x) < 1.34 && h > 0.15 && h < 2.15 && z > -3.0);
    }
    return Math.abs(x) < 2.05 && h < 2.75 && h > -0.4 && z > -4.9 && z < 4.6;
  }

  const portes = OUVERTURES.filter(o => o.porte).map(o => ({ ...o, ouvert: 0 }));
  const barriere = p => ({ x: p.x, z: p.z, hx: p.w / 2, hz: 0.12, a: p.axe === 'x' ? 0 : Math.PI / 2, y1: PORTE_H });

  /** La pièce qui contient (x, z), avec `marge` de retrait, ou null. */
  const pieceEn = (x, z, marge = 0) => PIECES.find(p => ecart(p.poly, x, z) <= -marge) ?? null;
  const passage = (x, z, marge = 0) => OUVERTURES.find(o => {
    const u = o.axe === 'x' ? x - o.x : z - o.z, v = o.axe === 'x' ? z - o.z : x - o.x;
    return Math.abs(u) <= o.w / 2 - marge && Math.abs(v) <= 0.65;
  }) ?? null;

  /** Filet de sécurité : rien ne doit sortir de la base, même poussé de travers par un meuble. */
  function ramener(p) {
    if (PIECES.some(q => ecart(q.poly, p.x, p.z) <= 0.001)) return;
    let meilleur = null, l = Infinity;
    for (const q of PIECES) q.poly.forEach((A, i) => {
      const B = q.poly[(i + 1) % q.poly.length], dx = B[0] - A[0], dz = B[1] - A[1];
      const t = Math.max(0, Math.min(1, ((p.x - A[0]) * dx + (p.z - A[1]) * dz) / (dx * dx + dz * dz)));
      const x = A[0] + dx * t, z = A[1] + dz * t, d = Math.hypot(p.x - x, p.z - z);
      if (d < l) { l = d; meilleur = [x, z]; }
    });
    p.x = meilleur[0]; p.z = meilleur[1];
  }

  const monde = {
    sol: (x, z, pieds) => solBord(x, z) ?? Math.max(0, solDisques(x, z, pieds, disques)),
    plafond: (x, z) => dansCabine(x, z) ? PLANCHER_BORD + 2.15 : pieceEn(x, z)?.h ?? PORTE_H,
    pousser(p, pieds) {
      pousserHors(p, pieds, meubles);
      pousserHors(p, pieds, navire.aQuai ? bord : [portillon]);
      pousserHors(p, pieds, portes.filter(q => q.ouvert < 0.6).map(barriere));
      pousserHors(p, pieds, murs);       // les murs en dernier : ils l'emportent
      ramener(p);
      navire.dedans = dansCabine(p.x, p.z);
    },
    /** Vrai si la caméra ne doit pas aller là : les vitres sont pleines. */
    plein(q, pieds) {
      if (navire.dedans) return pleinBord(q);
      if (q.y < 0.18 || pleinBord(q)) return true;
      const dans = PIECES.some(p => q.y < p.h - 0.18 && ecart(p.poly, q.x, q.z) <= -0.16);
      if (!dans && !(q.y < PORTE_H - 0.1 && passage(q.x, q.z, 0.2))) return true;
      if (murs.some(o => dansObstacle(q, o, 0.1))) return true;
      if (portes.some(p => p.ouvert < 0.6 && dansObstacle(q, barriere(p)))) return true;
      return meubles.some(o => !o.garde && dansObstacle(q, o));
    },
    dansCabine: () => false,
    /** Appelée à chaque pas de physique par creerJoueur : c'est elle qui fait vivre les portes. */
    ascenseur(h, p) {
      for (const q of portes) {
        const pres = p && Math.hypot(p.x - q.x, p.z - q.z) < 3.8;
        q.ouvert = Math.max(0, Math.min(1, q.ouvert + (pres ? h / 0.4 : -h / 0.6)));
      }
      return 0;
    },
    devantPorte: () => false,
  };

  return { murs, meubles, disques, portes, pieceEn, passage, monde, RAYON, navire, dansCabine, surRampe };
}
