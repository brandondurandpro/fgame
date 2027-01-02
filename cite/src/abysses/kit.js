// Le kit de pièces de la base, dans la langue du vaisseau : panneaux épais chanfreinés à rainures profondes, montants
// boulonnés, goussets qui taillent les baies et les portes en octogones, radiateurs, câbles, blocs de feux blancs,
// voyants ambrés, caillebotis. Chaque pièce est préparée une fois (arêtes, usure) puis recopiée à sa place ; tout est
// fusionné par salle. Repère d'un mur : x le long du mur, y vers le haut, z vers l'extérieur (parement intérieur z = -0.15).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { preparer, bloc, plaque, rouleau, boulon, tube, transformer, triangles } from './navire/aretes.js';
import { Z } from './navire/modele.js';
import { dalle, retrait } from './outils.js';
import { PORTE_H } from './plan.js';

export const oct = (x0, y0, x1, y1, c) => [[x0 + c, y0], [x1 - c, y0], [x1, y0 + c], [x1, y1 - c], [x1 - c, y1], [x0 + c, y1], [x0, y1 - c], [x0, y0 + c]];
const T = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);
const RX = a => new THREE.Matrix4().makeRotationX(a), RY = a => new THREE.Matrix4().makeRotationY(a), RZ = a => new THREE.Matrix4().makeRotationZ(a);
/** Plaque dans le plan (x, y), épaisse de z0 à z0 + ep. */
export const panneau = (contour, z0, ep, c = 0.012, trous = []) => transformer(plaque(contour, ep, c, trous), T(0, 0, z0));
/** Barreau carré chanfreiné de a à b (w en travers, d en profondeur). */
export function entre(a, b, w, d, c = 0.025, depasse = 0) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), y = B.clone().sub(A), l = y.length();
  y.normalize();
  const x = new THREE.Vector3().crossVectors(y, Math.abs(y.z) > 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1)).normalize();
  const m = new THREE.Matrix4().makeBasis(x, y, new THREE.Vector3().crossVectors(x, y)).setPosition(A.add(B).multiplyScalar(0.5));
  return transformer(bloc(w, l + depasse, d, 0, 0, 0, c), m);
}

// ------------------------------------------------------------------ fusion : copier une pièce préparée à sa place
// attributs tassés (44 octets par sommet au lieu de 88) : on en affiche des millions
const VECTEURS = ['normal', 'aN0', 'aN1', 'aN2'];
export function fusionner(liste) {
  let n = 0;
  for (const [g] of liste) n += g.attributes.position.count;
  const sortie = { position: new THREE.BufferAttribute(new Float32Array(n * 3), 3), zone: new THREE.BufferAttribute(new Uint8Array(n * 4), 4), aD: new THREE.Float16BufferAttribute(new Uint16Array(n * 4), 4), aC: new THREE.BufferAttribute(new Int8Array(n * 4), 4) };
  for (const nom of VECTEURS) sortie[nom] = new THREE.BufferAttribute(new Int8Array(n * 4), 4, true);
  const v = new THREE.Vector3(), nm = new THREE.Matrix3();
  let o = 0;
  for (const [g, m] of liste) {
    const src = g.attributes, cnt = src.position.count, miroir = m.determinant() < 0;
    nm.getNormalMatrix(m);
    for (let i = 0; i < cnt; i++) {
      const s = miroir ? i - i % 3 + [0, 2, 1][i % 3] : i, j = o + i;
      v.fromBufferAttribute(src.position, s).applyMatrix4(m); sortie.position.setXYZ(j, v.x, v.y, v.z);
      for (const nom of VECTEURS) {
        v.fromBufferAttribute(src[nom], s);
        if (v.x || v.y || v.z) v.applyMatrix3(nm).normalize();
        sortie[nom].setXYZ(j, v.x, v.y, v.z);
      }
      sortie.zone.setX(j, src.zone.getX(s));
      sortie.aD.setXYZ(j, src.aD.getX(s), src.aD.getY(s), src.aD.getZ(s));
      sortie.aC.setXYZ(j, src.aC.getX(s), src.aC.getY(s), src.aC.getZ(s));
    }
    o += cnt;
  }
  const g = new THREE.BufferGeometry();
  for (const nom in sortie) g.setAttribute(nom, sortie[nom]);
  return g;
}

export function chantier() {
  const cache = new Map(), lots = new Map(), bilan = { triangles: 0, details: 0, pieces: 0 }, fins = [];
  // le menu détail (boulons, voyants, câbles) est à part : on ne le dessine que de près
  const menu = t => {
    if (t[0].lisse) return true;
    for (let a = 0; a < 3; a++) { let mi = 1e9, ma = -1e9; for (const f of t) for (const p of f) { mi = Math.min(mi, p[a]); ma = Math.max(ma, p[a]); } if (ma - mi > 0.13) return false; }
    return true;
  };
  /** [[zone, triangles], …] → géométries prêtes pour la matière : { gros, fin }. */
  const preparerPiece = solides => {
    const lots = [[], []];
    for (const [zone, t] of solides) if (t.length) lots[menu(t) ? 1 : 0].push(preparer(t, zone));
    const [gros, fin] = lots.map(l => { if (l.length < 2) return l[0] ?? null; const g = mergeGeometries(l); l.forEach(x => x.dispose()); return g; });
    return { gros, fin, dispose() { gros?.dispose(); fin?.dispose(); } };
  };
  /** Une pièce répétée : préparée à la première demande, gardée sous sa clé. */
  const piece = (cle, fabrique) => { let g = cache.get(cle); if (!g) cache.set(cle, g = preparerPiece(fabrique())); return g; };
  const ranger = (p, m, salle, mode) => {
    for (const [g, fin] of [[p.gros, ''], [p.fin, 'fin']]) {
      if (!g) continue;
      const k = `${mode}|${salle}|${fin}`; (lots.get(k) ?? lots.set(k, []).get(k)).push([g, m]);
      bilan.triangles += g.attributes.position.count / 3; if (fin) bilan.details += g.attributes.position.count / 3;
    }
    bilan.pieces++;
  };
  const uniques = [];
  return {
    piece, bilan,
    /** Place une copie de la pièce. */
    poser(g, m, salle, mode = 'interieur') { ranger(g, m.clone(), salle, mode); },
    /** Des solides qui ne serviront qu'une fois, donnés en repère monde (ou par la matrice). */
    unique(solides, salle, { m = new THREE.Matrix4(), mode = 'interieur' } = {}) { const g = preparerPiece(solides); uniques.push(g); ranger(g, m.clone(), salle, mode); },
    /** Un maillage par salle et par variante (l'élimination hors champ joue salle par salle). */
    monter(groupe, matieres) {
      for (const [k, liste] of lots) {
        const [mode, salle, fin] = k.split('|'), m = new THREE.Mesh(fusionner(liste), matieres[mode]);
        m.name = `kit ${mode} ${salle}${fin ? ' ' + fin : ''}`; groupe.add(m);
        if (fin) { m.geometry.computeBoundingBox(); fins.push(m); }
      }
      lots.clear(); uniques.forEach(g => g.dispose()); cache.forEach(g => g.dispose()); cache.clear();
    },
    /** Le menu détail ne se voit qu'à quelques mètres. */
    trier(oeil) { for (const m of fins) m.visible = m.geometry.boundingBox.distanceToPoint(oeil) < 9; },
  };
}

// ------------------------------------------------------------------ les pièces d'un mur
/** Soubassement d'une travée de largeur w : caisson, panneaux à rainures, lisse d'appui ; radiateur en option. */
function soubassement(w, radiateur) {
  const s = [
    [Z.sombre, bloc(w, 0.36, 0.3, w / 2, 0.18, 0, 0.015)],
    [Z.meca, bloc(w, 0.07, 0.38, w / 2, 0.4, 0, 0.02)],
    [Z.plaque, panneau(oct(0.12, 0.045, w - 0.12, 0.335, 0.075), 0.14, 0.05)],
  ];
  // les grandes travées portent deux panneaux
  const n = w > 2.3 ? 2 : 1, l = (w - 0.2) / n;
  for (let k = 0; k < n; k++) {
    const a = 0.1 + k * l + (k ? 0.04 : 0), b = 0.1 + (k + 1) * l - (k < n - 1 ? 0.04 : 0);
    if (radiateur && k === 0) {
      for (let x = a + 0.08; x < b - 0.05; x += 0.085) s.push([Z.noir, bloc(0.034, 0.27, 0.07, x, 0.19, -0.185, 0.008)]);
      for (const y of [0.05, 0.33]) s.push([Z.meca, bloc(b - a, 0.045, 0.085, (a + b) / 2, y, -0.185, 0.012)]);
      continue;
    }
    const u = b - a, fentes = u > 0.7 ? [oct(a + u * 0.22, 0.115, a + u * 0.78, 0.16, 0.018), oct(a + u * 0.22, 0.22, a + u * 0.78, 0.265, 0.018)] : [];
    s.push([Z.plaque, panneau(oct(a, 0.045, b, 0.335, 0.075), -0.2, 0.05, 0.012, fentes)]);
    for (const x of [a + 0.07, b - 0.07]) for (const y of [0.09, 0.29]) s.push([Z.acier, boulon([x, y, -0.2], [0, 0, -1], 0.018)]);
  }
  return s;
}
/** Linteau sous le plafond (y de -0.55 à 0) : poutre, panneau rainuré, bloc de feu ou voyant, deux câbles. */
function linteau(w, feu) {
  const s = [
    [Z.sombre, bloc(w, 0.45, 0.3, w / 2, -0.225, 0, 0.015)],
    [Z.meca, bloc(w, 0.07, 0.36, w / 2, -0.47, 0, 0.02)],
    [Z.peint, panneau(oct(0.07, -0.41, w - 0.07, -0.04, 0.11), -0.2, 0.05, 0.012, w > 1.3 ? [oct(0.2, -0.36, 0.34, -0.09, 0.05), oct(w - 0.34, -0.36, w - 0.2, -0.09, 0.05)] : [])],
    [Z.peint, panneau(oct(0.07, -0.41, w - 0.07, -0.04, 0.11), 0.15, 0.05)],
  ];
  if (feu && w > 1) s.push([Z.meca, bloc(0.6, 0.18, 0.05, w / 2, -0.225, -0.215, 0.025)], [Z.blanc, bloc(0.48, 0.075, 0.03, w / 2, -0.225, -0.243, 0.008)]);
  else s.push([Z.meca, bloc(0.16, 0.11, 0.035, w / 2, -0.225, -0.212, 0.014)], [Z.ambre, bloc(0.07, 0.03, 0.02, w / 2, -0.225, -0.236, 0.005)]);
  for (const [dy, z] of [[-0.53, -0.185], [-0.565, -0.16]]) s.push([Z.noir, tube([[0, dy, z], [w * 0.5, dy - 0.025, z - 0.008], [w, dy, z]], 0.017, 5, 6)]);
  s.push([Z.acier, bloc(0.04, 0.09, 0.06, w * 0.28, -0.53, -0.17, 0.008)]);
  return s;
}
/** Montant entre deux travées : fût chanfreiné, semelle et chapiteau boulonnés, nervure, voyant. */
function pilier(h) {
  const s = [
    [Z.peint, bloc(0.24, h, 0.36, 0, h / 2, 0, 0.055)],
    [Z.meca, bloc(0.42, 0.16, 0.46, 0, 0.08, 0, 0.04)], [Z.meca, bloc(0.42, 0.22, 0.46, 0, h - 0.11, 0, 0.055)],
    [Z.sombre, bloc(0.11, h - 1.3, 0.05, 0, h / 2 - 0.03, -0.2, 0.018)],
    [Z.sombre, bloc(0.11, h - 1.1, 0.05, 0, h / 2, 0.2, 0.018)],
    [Z.noir, bloc(0.07, 0.16, 0.025, 0, 1.45, -0.232, 0.008)], [Z.ambre, bloc(0.026, 0.09, 0.012, 0, 1.45, -0.247, 0.003)],
  ];
  for (const x of [-0.14, 0.14]) s.push([Z.acier, boulon([x, 0.16, -0.16], [0, 1, 0], 0.022)], [Z.acier, boulon([x, h - 0.11, -0.23], [0, 0, -1], 0.022)]);
  return s;
}
/** Gousset d'angle d'une baie : le triangle qui la taille en octogone (coin en (0, 0), branches +x et +y). */
function gousset(b) {
  return [
    [Z.sombre, panneau([[0, 0], [b, 0], [b, 0.07], [0.07, b], [0, b]], -0.11, 0.22, 0.018)],
    [Z.plaque, panneau([[0.035, 0.035], [b - 0.15, 0.035], [0.035, b - 0.15]], -0.145, 0.04, 0.01)],
    [Z.acier, boulon([b * 0.22, b * 0.22, -0.148], [0, 0, -1], 0.022)],
  ];
}

/**
 * Habille un pan de mur vitré : de l'origine o = [x, z] dans la direction u = [ux, uz], longueur L, hauteur h.
 * Le verre reste à la charge de l'appelant, au milieu de l'épaisseur.
 */
export function pan(ch, salle, o, u, L, h) {
  const n = Math.max(1, Math.round(L / 3.1)), w = L / n, cle = Math.round(w * 100);
  const base = new THREE.Matrix4().makeBasis(new THREE.Vector3(u[0], 0, u[1]), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-u[1], 0, u[0])).setPosition(o[0], 0, o[1]);
  const a = m => base.clone().multiply(m);
  for (let i = 0; i < n; i++) {
    const x = i * w, radiateur = w > 1.2 && (i % 3 === 1);
    ch.poser(ch.piece(`soub${cle}${radiateur}`, () => soubassement(w, radiateur)), a(T(x, 0, 0)), salle);
    ch.poser(ch.piece(`lint${cle}${i % 2}`, () => linteau(w, i % 2 === 0)), a(T(x, h, 0)), salle);
    // les quatre goussets de la baie (et ceux de la traverse si le mur est haut)
    const x0 = x + (i ? 0.12 : 0.12), x1 = x + w - 0.12, b = Math.min(0.5, w * 0.24), g = ch.piece(`gous${Math.round(b * 100)}`, () => gousset(b));
    const baies = h > 6.5 ? [[0.43, h * 0.52 - 0.02], [h * 0.52 + 0.2, h - 0.5]] : [[0.43, h - 0.5]];
    for (const [y0, y1] of baies) for (const [px, py, sx, sy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]])
      ch.poser(g, a(T(px, py, 0).multiply(new THREE.Matrix4().makeScale(sx, sy, 1))), salle);
    if (h > 6.5) ch.poser(ch.piece(`trav${cle}`, () => [[Z.sombre, bloc(w, 0.18, 0.34, w / 2, 0.09, 0, 0.03)], [Z.meca, bloc(w - 0.5, 0.07, 0.04, w / 2, 0.09, -0.19, 0.012)]]), a(T(x, h * 0.52, 0)), salle);
  }
  const p = ch.piece(`pil${Math.round(h * 100)}`, () => pilier(h));
  if (L > 0.6) for (let i = 0; i <= n; i++) ch.poser(p, a(T(i * w, 0, 0)), salle);
  else ch.unique([[Z.sombre, bloc(L, h, 0.32, L / 2, h / 2, 0, 0.03)]], salle, { m: base });
}

// ------------------------------------------------------------------ les portes
/** Encadrement octogonal d'une ouverture de largeur w, dans un mur de direction x (ry = 0) ou z. */
export function arche(ch, salle, x, z, ry, w) {
  const solides = () => {
    const s = [], H = PORTE_H, e = w / 2;
    for (const c of [-1, 1]) {
      s.push([Z.peint, bloc(0.24, H, 0.62, c * (e - 0.09), H / 2, 0, 0.06)], [Z.meca, bloc(0.34, 0.2, 0.7, c * (e - 0.06), 0.1, 0, 0.05)]);
      const coin = [[c * (e - 0.2), H - 0.74], [c * (e - 0.2), H - 0.07], [c * (e - 0.87), H - 0.07]];
      s.push([Z.peint, panneau(c > 0 ? coin.reverse() : coin, -0.25, 0.5, 0.035)]);
      for (const f of [-1, 1]) {
        s.push([Z.meca, bloc(0.09, 1.7, 0.05, c * (e - 0.09), 1.45, f * 0.32, 0.015)], [Z.blanc, bloc(0.028, 1.5, 0.02, c * (e - 0.09), 1.45, f * 0.35, 0.006)]);
        s.push([Z.ambre, bloc(0.07, 0.03, 0.02, c * (e - 0.09), 2.48, f * 0.325, 0.005)]);
        s.push([Z.acier, boulon([c * (e - 0.38), H - 0.24, f * 0.25], [0, 0, f], 0.028)]);
        for (const y of [0.42, 2.72]) s.push([Z.acier, boulon([c * (e - 0.09), y, f * 0.31], [0, 0, f], 0.024)]);
      }
      s.push([Z.noir, tube([[c * (e - 0.18), 0.2, 0.2], [c * (e - 0.23), 1.4, 0.22], [c * (e - 0.2), H - 0.7, 0.18]], 0.018, 5, 10)]);
    }
    s.push([Z.peint, bloc(w + 0.2, 0.36, 0.64, 0, H + 0.08, 0, 0.08)], [Z.meca, bloc(w - 0.9, 0.09, 0.52, 0, H - 0.13, 0, 0.025)]);
    s.push([Z.blanc, bloc(w - 1.7, 0.02, 0.12, 0, H - 0.18, 0, 0.005)]);
    for (const f of [-1, 1]) s.push([Z.plaque, panneau(oct(-e + 0.5, H + 0.0, e - 0.5, H + 0.19, 0.07), f > 0 ? 0.31 : -0.355, 0.045, 0.01, [oct(-0.5, H + 0.07, 0.5, H + 0.12, 0.018)])]);
    s.push([Z.grille, bloc(w - 0.4, 0.014, 0.72, 0, 0.006, 0, 0.004)]);
    return s;
  };
  ch.poser(ch.piece(`arche${w}`, solides), T(x, 0, z).multiply(RY(ry)), salle);
}

/** Un vantail de porte (repère : centré en x, posé en y = 0) : tôle épaisse, hublot octogonal, rainures. */
export function vantail(ch, largeur, haut) {
  const d = largeur / 2, hublot = oct(-d * 0.56, 1.3, d * 0.56, 2.34, 0.2);
  return ch.piece(`vantail${Math.round(largeur * 100)}`, () => {
    const s = [
      [Z.peint, panneau(oct(-d + 0.006, 0.012, d - 0.006, haut, 0.02), -0.045, 0.09, 0.016, [hublot])],
      [Z.meca, panneau(oct(-d * 0.7, 1.16, d * 0.7, 2.48, 0.28), -0.075, 0.15, 0.02, [hublot])],
      [Z.noir, bloc(largeur - 0.1, 0.24, 0.13, 0, 0.17, 0, 0.02)],
    ];
    for (const f of [-1, 1]) {
      s.push([Z.plaque, panneau(oct(-d * 0.76, 0.42, d * 0.76, 1.02, 0.12), f > 0 ? 0.04 : -0.07, 0.03, 0.01, [oct(-d * 0.5, 0.6, d * 0.5, 0.65, 0.02), oct(-d * 0.5, 0.78, d * 0.5, 0.83, 0.02)])]);
      s.push([Z.plaque, panneau(oct(-d * 0.76, 2.62, d * 0.76, haut - 0.1, 0.1), f > 0 ? 0.04 : -0.07, 0.03, 0.01)]);
      s.push([Z.ambre, bloc(0.12, 0.028, 0.012, 0, 2.55, f * 0.06, 0.004)]);
      for (const x of [-d * 0.86, d * 0.86]) for (const y of [0.5, 1.1, 2.62]) s.push([Z.acier, boulon([x, y, f * 0.046], [0, 0, f], 0.018)]);
    }
    return s;
  });
}

// ------------------------------------------------------------------ sols, plafonds, nervures
/** Vrai si (x, z) est dans le polygone convexe, à au moins m de ses bords. */
function dedans(poly, x, z, m) {
  let cx = 0, cz = 0; for (const p of poly) { cx += p[0] / poly.length; cz += p[1] / poly.length; }
  return poly.every((a, i) => {
    const b = poly[(i + 1) % poly.length];
    let nx = b[1] - a[1], nz = a[0] - b[0]; const l = Math.hypot(nx, nz); nx /= l; nz /= l;
    if ((cx - a[0]) * nx + (cz - a[1]) * nz > 0) { nx = -nx; nz = -nz; }
    return (x - a[0]) * nx + (z - a[1]) * nz <= -m;
  });
}
const surTrou = (trous, x, z, m) => trous.some(t => {
  const xs = t.map(p => p[0]), zs = t.map(p => p[1]);
  return x > Math.min(...xs) - m && x < Math.max(...xs) + m && z > Math.min(...zs) - m && z < Math.max(...zs) + m;
});

/** Plancher en caillebotis, avec sa bordure de tôles boulonnées. */
export function caillebotis(ch, salle, poly, trous = [], { bords, grille = true } = {}) {
  if (grille) ch.unique([[Z.grille, triangles(dalle(poly, 0.001, true, trous))]], salle);
  poly.forEach((A, i) => {
    if (bords?.[i] === 'vide') return;
    const B = poly[(i + 1) % poly.length], l = Math.hypot(B[0] - A[0], B[1] - A[1]);
    let cx = 0, cz = 0; for (const p of poly) { cx += p[0] / poly.length; cz += p[1] / poly.length; }
    let nx = -(B[1] - A[1]) / l, nz = (B[0] - A[0]) / l;
    if ((cx - A[0]) * nx + (cz - A[1]) * nz < 0) { nx = -nx; nz = -nz; }
    const m = new THREE.Matrix4().makeRotationY(-Math.atan2(B[1] - A[1], B[0] - A[0])).setPosition((A[0] + B[0]) / 2 + nx * 0.34, 0, (A[1] + B[1]) / 2 + nz * 0.34);
    const s = [];
    const n = Math.max(1, Math.round((l - 0.5) / 1.6)), w = (l - 0.5) / n;
    for (let k = 0; k < n; k++) {
      s.push([Z.sombre, bloc(w - 0.03, 0.016, 0.32, -(l - 0.5) / 2 + w * (k + 0.5), 0.004, 0, 0.006)]);
      for (const x of [-w / 2 + 0.1, w / 2 - 0.1]) s.push([Z.acier, boulon([-(l - 0.5) / 2 + w * (k + 0.5) + x, 0.012, 0], [0, 1, 0], 0.016)]);
    }
    ch.unique(s, salle, { m });
  });
}

/** Caisson de plafond de 2,2 m : tôle octogonale à deux rainures, suspendue sous le plafond (y = 0). */
const caisson = (c, feu, zone) => () => {
  const a = c / 2 - 0.11, plat = l => transformer(l, RX(Math.PI / 2));
  const s = [[feu ? Z.plaque : zone, plat(panneau(oct(-a, -a, a, a, a * 0.34), 0.03, 0.075, 0.022, [oct(-a * 0.62, -a * 0.56, a * 0.62, -a * 0.44, 0.04), oct(-a * 0.62, a * 0.44, a * 0.62, a * 0.56, 0.04)]))]];
  if (feu) s.push([Z.meca, bloc(0.78, 0.07, 0.36, 0, -0.12, 0, 0.022)], [Z.blanc, bloc(0.64, 0.02, 0.22, 0, -0.16, 0, 0.005)]);
  else s.push([Z.meca, plat(panneau(oct(-a * 0.3, -a * 0.3, a * 0.3, a * 0.3, a * 0.12), 0.09, 0.04, 0.012))]);
  for (const x of [-1, 1]) for (const z of [-1, 1]) s.push([Z.acier, boulon([x * a * 0.72, -0.1, z * a * 0.72], [0, -1, 0], 0.022)]);
  return s;
};
/** Plafond technique : fond sombre, poutres, caissons et câbles (trous : les verrières). */
export function plafond(ch, salle, poly, h, trous = [], { fond, caissons = true, zone = Z.peint } = {}) {
  if (!fond) ch.unique([[Z.sombre, triangles(dalle(poly, h, false, trous))]], salle);
  const xs = poly.map(p => p[0]), zs = poly.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
  const nx = Math.max(1, Math.round((x1 - x0) / 2.4)), nz = Math.max(1, Math.round((z1 - z0) / 2.4)), cx = (x1 - x0) / nx, cz = (z1 - z0) / nz, c = Math.min(cx, cz, 2.5);
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz && caissons; j++) {
    const x = x0 + cx * (i + 0.5), z = z0 + cz * (j + 0.5), m = c / 2 - 0.1;
    if (![[-m, -m], [m, -m], [-m, m], [m, m]].every(([a, b]) => dedans(poly, x + a * 0.8, z + b * 0.8, 0.05)) || surTrou(trous, x, z, m)) continue;
    const feu = (i + j) % 2 === 0;
    ch.poser(ch.piece(`caisson${Math.round(c * 100)}${feu}${zone}`, caisson(c, feu, zone)), T(x, h, z), salle);
  }
  // les poutres, coupées aux bords et aux verrières, et leurs deux câbles
  const poutres = [];
  const ligne = (fixe, deLe, au, selonX) => {
    let debut = null;
    const pas = 0.2, dehors = t => { const [x, z] = selonX ? [t, fixe] : [fixe, t]; return !dedans(poly, x, z, 0.12) || surTrou(trous, x, z, 0.12); };
    for (let t = deLe; t <= au + pas; t += pas) {
      const hors = t > au || dehors(t);
      if (!hors && debut === null) debut = t;
      if (hors && debut !== null) {
        const a = debut, b = t - pas; debut = null;
        if (b - a < 0.6) continue;
        const P = (u, y, d = 0) => selonX ? [u, y, fixe + d] : [fixe + d, y, u];
        poutres.push([Z.meca, entre(P(a, h - 0.07), P(b, h - 0.07), 0.16, 0.14, 0.03)]);
        if (!selonX) for (const d of [-0.11, 0.115]) poutres.push([Z.noir, tube([P(a, h - 0.15, d), P((a + b) / 2, h - 0.185, d), P(b, h - 0.15, d)], 0.022, 5, 12)]);
      }
    }
  };
  for (let i = 1; i < nx; i++) ligne(x0 + cx * i, z0, z1, false);
  for (let j = 1; j < nz; j++) ligne(z0 + cz * j, x0, x1, true);
  if (poutres.length) ch.unique(poutres, salle);
}

/** Arceau le long d'une ligne brisée (coursives, voûte, dôme) : fût épais, doublure, boulons et voyants aux brisures. */
export function arceau(points, { large = 0.18, prof = 0.24, voyants = true } = {}) {
  const s = [];
  for (let i = 0; i + 1 < points.length; i++) {
    const a = points[i], b = points[i + 1];
    s.push([Z.peint, entre(a, b, large, prof, 0.04, large * 0.55)]);
  }
  for (let i = 1; i + 1 < points.length; i++) {
    const p = points[i];
    s.push([Z.meca, bloc(large * 1.45, large * 1.45, prof * 1.16, p[0], p[1], p[2], large * 0.4)]);
    for (const f of [-1, 1]) s.push([Z.acier, boulon([p[0], p[1], p[2] + f * prof * 0.58], [0, 0, f], 0.026)]);
    if (voyants) s.push([Z.ambre, bloc(0.05, 0.02, prof * 0.5, p[0], p[1] - large * 0.76, p[2], 0.005)]);
  }
  return s;
}

/** Jupe extérieure : des plaques de blindage rainurées sur chaque face d'un volume, avec quelques feux. */
export function blindage(ch, salle, poly, y0, y1, { bords, ecart = 0.1, feux = true } = {}) {
  let cx = 0, cz = 0; for (const p of poly) { cx += p[0] / poly.length; cz += p[1] / poly.length; }
  const h = y1 - y0;
  poly.forEach((A, i) => {
    if (bords?.[i] === 'vide') return;
    let B = poly[(i + 1) % poly.length], a = A;
    const l = Math.hypot(B[0] - A[0], B[1] - A[1]);
    let ux = (B[0] - A[0]) / l, uz = (B[1] - A[1]) / l;
    if ((-uz) * ((A[0] + B[0]) / 2 - cx) + ux * ((A[1] + B[1]) / 2 - cz) < 0) { a = B; ux = -ux; uz = -uz; }
    const base = new THREE.Matrix4().makeBasis(new THREE.Vector3(ux, 0, uz), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-uz, 0, ux)).setPosition(a[0] - uz * ecart, y0, a[1] + ux * ecart);
    const n = Math.max(1, Math.round(l / 2.2)), w = l / n;
    for (let k = 0; k < n; k++) {
      const feu = feux && k % 3 === 1;
      const g = ch.piece(`blin${Math.round(w * 100)}${Math.round(h * 100)}${feu}`, () => {
        const s = [[Z.peint, panneau(oct(0.05, 0.02, w - 0.05, h - 0.02, h * 0.28), 0, 0.09, 0.022, [oct(w * 0.14, h * 0.36, w * 0.4, h * 0.46, h * 0.04), oct(w * 0.6, h * 0.54, w * 0.86, h * 0.64, h * 0.04)])],
          [Z.meca, bloc(w, h * 0.7, 0.04, w / 2, h / 2, 0, 0.01)]];
        if (feu) s.push([Z.meca, bloc(0.4, h * 0.34, 0.07, w / 2, h / 2, 0.1, 0.02)], [Z.blanc, bloc(0.3, h * 0.18, 0.03, w / 2, h / 2, 0.14, 0.008)]);
        for (const x of [0.18, w - 0.18]) for (const y of [h * 0.22, h * 0.78]) s.push([Z.acier, boulon([x, y, 0.09], [0, 0, 1], 0.026)]);
        return s;
      });
      ch.poser(g, base.clone().multiply(T(k * w, 0, 0)), salle, 'exterieur');
    }
  });
}
export { T, RX, RY, RZ };
