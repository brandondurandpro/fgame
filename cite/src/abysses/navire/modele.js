// Le vaisseau assemblé : la coque du fichier, plus tout ce qu'il ne contient pas — panneaux épais, boulonnerie,
// col et montants de la porte arrière, encadrement du pare-brise, blocs moteurs, radiateurs, feux, soute, cockpit,
// dessus antidérapant de la rampe. Repère du vaisseau : proue vers -z, plancher à y = 0,29, ventre à y = 0.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { preparer, bloc, plaque, rouleau, barre, boulon, tube, transformer, affiner, normale, centre } from './aretes.js';
import { coque, CHARNIERE, PENTE } from './coque.js';

// ---------------------------------------------------------------- les zones de la matière (matiere.js)
export const Z = {
  peint: 0, plaque: 1, meca: 2, noir: 3, acier: 4, ventre: 5, jaune: 6, sombre: 7, grille: 8, bronze: 9,
  cabine: 10, sol: 11, coussin: 12, console: 13, cloison: 14, mecaC: 15, acierC: 16, noirC: 17, olivec: 18, rougeC: 19, orange: 26, cuir: 27, laque: 28, bois: 29,
  blanc: 20, ambre: 21, cyan: 22, rouge: 23, bandeau: 24, phare: 25,
};

export const PLANCHER = 0.29;
export const OEIL = [0, 1.6, -2.38];                 // les yeux du pilote assis
export const SIEGE = [0, -2.2];                      // [x, z] du fauteuil
export const PHARES = [[-1.02, 0.7, -4.62], [1.02, 0.7, -4.62]];
export const ANGLE_ARRIERE = Math.atan(PENTE);
export const LONGUEUR_RAMPE = 2.35;

const AXE = 1.25, DEG = Math.PI / 180;
// rayon intérieur de la cabine autour de l'axe, tous les 15° depuis le zénith (relevé sur le modèle)
const INTERIEUR = [1.44, 1.45, 1.44, 1.51, 1.6, 1.74, 1.73, 1.76, 1.75];
const rayonInterieur = a => { const k = Math.min(7.999, Math.abs(a) / (15 * DEG)), i = k | 0; return INTERIEUR[i] + (INTERIEUR[i + 1] - INTERIEUR[i]) * (k - i); };
export const demiLargeur = y => { let x = 1.75; for (let k = 0; k < 3; k++) { const r = rayonInterieur(Math.atan2(x, y - AXE)); x = Math.sqrt(Math.max(0, r * r - (y - AXE) ** 2)); } return x; };

/** Profil extérieur de la coque, relevé tous les 2° au droit de z = 0 (les rainures sont enjambées). */
function profil(liste) {
  const ray = new THREE.Ray(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), h = new THREE.Vector3();
  const proches = liste.filter(t => Math.min(t[0][2], t[1][2], t[2][2]) <= 0.01 && Math.max(t[0][2], t[1][2], t[2][2]) >= -0.01);
  const brut = [];
  for (let d = 0; d <= 120; d += 2) {
    ray.origin.set(0, AXE, 0); ray.direction.set(Math.sin(d * DEG), Math.cos(d * DEG), 0);
    let r = 1.65;
    for (const t of proches) if (ray.intersectTriangle(a.set(...t[0]), b.set(...t[1]), c.set(...t[2]), false, h)) r = Math.max(r, h.distanceTo(ray.origin));
    brut.push(Math.min(r, 2.06));
  }
  const lisse = brut.map((_, i) => Math.max(...brut.slice(Math.max(0, i - 5), i + 6)));
  const doux = lisse.map((_, i) => { const l = lisse.slice(Math.max(0, i - 4), i + 5); return l.reduce((s, v) => s + v, 0) / l.length; });
  return a0 => { const k = Math.min(doux.length - 1.001, Math.abs(a0) / (2 * DEG)), i = k | 0; return doux[i] + (doux[i + 1] - doux[i]) * (k - i); };
}

/** Octogone : un rectangle aux coins abattus. */
const oct = (x0, y0, x1, y1, c) => [[x0 + c, y0], [x1 - c, y0], [x1, y0 + c], [x1, y1 - c], [x1 - c, y1], [x0 + c, y1], [x0, y1 - c], [x0, y0 + c]];
/** Contour élargi de d (polygone convexe anti-horaire). */
function elargir(poly, d) {
  const n = poly.length, droites = poly.map((a, i) => {
    const b = poly[(i + 1) % n], nx = b[1] - a[1], ny = a[0] - b[0], l = Math.hypot(nx, ny);
    return [nx / l, ny / l, (nx * a[0] + ny * a[1]) / l + d];
  });
  return droites.map((q, i) => { const p = droites[(i + n - 1) % n], det = p[0] * q[1] - p[1] * q[0]; return [(p[2] * q[1] - p[1] * q[2]) / det, (p[0] * q[2] - p[2] * q[0]) / det]; });
}

export function construire(matiere) {
  const C = coque(), R = profil(C.corps);
  const lots = { corps: [], trappe: [], [-1]: [], [1]: [] };
  const ajouter = (ou, liste, zone) => { if (liste.length) lots[ou].push(preparer(liste, zone)); };
  const pose = (ou, zone, ...listes) => listes.forEach(l => ajouter(ou, l, zone));

  // ------------------------------------------------------------ la coque du fichier, zone par face
  // la paroi intérieure du fichier est entièrement doublée plus bas : la garder la ferait percer l'habillage
  const doublee = t => {
    const c = centre(t), n = normale(t), a = Math.atan2(c[0], c[1] - AXE), r = Math.hypot(c[0], c[1] - AXE);
    if (!(c[2] > -0.95 && c[2] < 3.55 && c[1] > 0.45 && Math.abs(a) < 112 * DEG && r < rayonInterieur(a) + 0.07)) return false;
    // face tournée vers la cabine, ou éclat qui dépasse dans la cabine
    return -n[0] * c[0] - n[1] * (c[1] - AXE) > 0.5 * r || t.some(p => Math.hypot(p[0], p[1] - AXE) < rayonInterieur(Math.atan2(p[0], p[1] - AXE)) - 0.04);
  };
  ajouter('corps', C.corps.filter(t => !doublee(t)), (t, n, c) => {
    const a = Math.atan2(c[0], c[1] - AXE), r = Math.hypot(c[0], c[1] - AXE);
    const dedans = c[2] > -3.9 && c[2] < 3.75 + (c[1] - 0.25) * PENTE && c[1] > 0.25 && c[1] < 2.75 && r < rayonInterieur(a) + 0.07 && Math.abs(c[0]) < 1.84;
    if (dedans && n[1] > 0.9 && c[1] < 0.3) return Z.sol;
    if (dedans && (-n[0] * c[0] - n[1] * (c[1] - AXE) > -0.25 * r)) return Z.cabine;
    if (n[1] < -0.7 && c[1] < 0.45) return Z.ventre;
    return Z.peint;
  });
  ajouter('trappe', C.trappe, Z.peint);
  for (const s of [-1, 1]) ajouter(s, C.nacelles[s], Z.peint);

  // ------------------------------------------------------------ plaques courbées sur la coque
  const R0 = 1.8;
  /** contour en (u = angle × R0, z) ; e0 / e1 : écart au profil ; recul : z cisaillé comme la face arrière. */
  function courbe(ou, zone, contour, e0, e1, { c = 0.022, trous = [], rayon = R, cisaille = 0 } = {}) {
    const plate = affiner(plaque(contour, e1 - e0, c, trous), 0, 0.13);
    ajouter(ou, plate.map(t => {
      const f = normale(t);                       // normale de la face à plat : elle est ensuite cintrée avec la plaque
      const u = [], n = [];
      for (const [x, v, w] of t) {
        const a = x / R0, r = rayon(a) + e0 + w, y = AXE + Math.cos(a) * r, s = Math.sin(a), co = Math.cos(a);
        u.push([s * r, y, v + cisaille * (y - 0.25)]);
        // base duale du cintrage : l'éclairage reste lisse quel que soit le découpage
        const pente = (rayon(a + 0.05) - rayon(a - 0.05)) / 0.1, tu = (f[0] - f[2] * pente / R0) * R0 / r;
        const nx = co * tu + s * f[2], ny = -s * tu + co * f[2] - cisaille * f[1], l = Math.hypot(nx, ny, f[1]) || 1;
        n.push([nx / l, ny / l, f[1] / l]);
      }
      // le cintrage retourne l'espace : deux sommets échangés remettent les faces à l'endroit
      const tri = [u[0], u[2], u[1]];
      tri.n = [n[0], n[2], n[1]];
      return tri;
    }), zone);
  }
  /** Boulon posé sur la coque à (angle, z). */
  function clou(a, z, e, ou = 'corps', rayon = R, dedans = false, zone = dedans ? Z.acierC : Z.acier, cisaille = 0) {
    const r = rayon(a) + e, n = [Math.sin(a), Math.cos(a), 0], y = AXE + n[1] * r;
    pose(ou, zone, boulon([n[0] * r, y, z + cisaille * (y - 0.25)], dedans ? [-n[0], -n[1], 0] : n, 0.024));
  }
  const avant = a => AXE + Math.cos(a) * R(a) - 5.12, arriere = a => 3.75 + (AXE + Math.cos(a) * R(a) - 0.25) * PENTE;
  /** Un grand panneau lisse et épais (et son symétrique) : fentes longues, redans, boulons aux seuls angles. */
  function panneau(a0, a1, z0, z1, { e = 0.075, encoche = 0, fentes = [], zone = Z.plaque } = {}) {
    for (const s of a0 < 0 ? [1] : [1, -1]) {
      const [b0, b1] = s > 0 ? [a0, a1] : [-a1, -a0];
      const u0 = b0 * DEG * R0, u1 = b1 * DEG * R0, um = (u0 + u1) / 2, zm = (z0 + z1) / 2;
      let contour = oct(u0, z0, u1, z1, 0.12);
      if (encoche) {                                      // un redan au milieu d'un long côté
        const x = s > 0 ? u1 : u0, sens = s > 0 ? -1 : 1;
        const redan = [[x, zm - 0.55], [x + sens * encoche, zm - 0.38], [x + sens * encoche, zm + 0.38], [x, zm + 0.55]];
        contour.splice(s > 0 ? 3 : 7, 0, ...(s > 0 ? redan : redan.reverse()));
      }
      courbe('corps', zone, contour, -0.03, e, { c: 0.03, trous: fentes.map(([du, f0, f1]) => oct(um + du - 0.045, z0 + (z1 - z0) * f0, um + du + 0.045, z0 + (z1 - z0) * f1, 0.028)) });
      for (const a of [u0 / R0 + 0.06, u1 / R0 - 0.06]) for (const z of [z0 + 0.18, z0 + 0.42, z1 - 0.42, z1 - 0.18]) clou(a, z, e);
    }
  }
  // l'échine à longues fentes, puis de grands panneaux séparés par des rainures larges
  panneau(-11, 11, -2.25, 3.25, { e: 0.13, fentes: [[-0.19, 0.07, 0.4], [0.19, 0.07, 0.4], [-0.19, 0.47, 0.9], [0.19, 0.47, 0.9]] });
  panneau(-6, 6, 3.4, 3.9, { e: 0.17 });
  panneau(16, 40, -2.3, 0.35, { encoche: 0.14, e: 0.09 });
  panneau(16, 40, 0.55, 3.7, { e: 0.1, fentes: [[0.22, 0.12, 0.42], [0.22, 0.56, 0.9]] });
  panneau(47, 69, -2.15, 1.45, { encoche: 0.18, e: 0.085 });
  panneau(47, 69, 1.65, 3.6, { e: 0.065 });
  panneau(76, 99, -3.15, 0.75, { encoche: 0.18, e: 0.09, fentes: [[-0.14, 0.62, 0.9]] });
  // longerons fins entre les rangées
  for (const a of [12.5, 43.5, 71]) for (const s of [1, -1]) courbe('corps', Z.meca, oct((s * a - 1) * DEG * R0, -1.9, (s * a + 1) * DEG * R0, a > 60 ? 0.8 : 3.5, 0.012), -0.03, 0.035, { c: 0.01 });

  // ------------------------------------------------------------ le col de la porte arrière, épais et débordant
  {
    const a1 = 104 * DEG * R0, a2 = 34 * DEG * R0;
    courbe('corps', Z.peint, [[-a1, -0.52], [-a2 - 0.25, -0.52], [-a2, -0.68], [a2, -0.68], [a2 + 0.25, -0.52], [a1, -0.52], [a1, -0.06], [a1 - 0.12, 0.04], [-a1 + 0.12, 0.04], [-a1, -0.06]].map(([u, v]) => [u, v + 3.75]),
      0.0, 0.27, { c: 0.07, cisaille: PENTE });
    for (const a of [-76, -38, 38, 76]) courbe('corps', Z.plaque, oct((a - 13) * DEG * R0, 3.75 - 0.44, (a + 13) * DEG * R0, 3.75 - 0.1, 0.08), 0.24, 0.31, { cisaille: PENTE });
    for (const a of [-92, -60, -54, -22, -16, 16, 22, 54, 60, 92]) clou(a * DEG, 3.75 - 0.27, 0.27, 'corps', R, false, Z.acier, PENTE);
    for (const a of [-62, 62]) { const r = R(a * DEG) + 0.3, y = AXE + Math.cos(a * DEG) * r; pose('corps', Z.meca, bloc(0.22, 0.14, 0.62, Math.sin(a * DEG) * r, y, 3.75 + (y - 0.25) * PENTE - 0.5, 0.035, 0, 0, -a * DEG)); }
  }

  // ------------------------------------------------------------ montants et linteau de la porte (repère de la face arrière)
  const ca = Math.cos(ANGLE_ARRIERE), sa = Math.sin(ANGLE_ARRIERE);
  const FACE = new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, ca, sa), new THREE.Vector3(0, -sa, ca)).setPosition(...CHARNIERE);
  const surFace = (ou, zone, liste, w = 0) => pose(ou, zone, transformer(liste, FACE.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, w))));
  for (const s of [-1, 1]) {
    const m = l => l.map(([x, y]) => [x * s, y]), ord = l => s > 0 ? l : [...l].reverse();
    surFace('corps', Z.peint, plaque(ord(m([[1.17, -0.04], [1.52, -0.04], [1.64, 0.35], [1.66, 1.75], [1.4, 2.2], [0.98, 2.5], [0.76, 2.42], [1.17, 2.08]])), 0.24, 0.045), -0.04);
    surFace('corps', Z.plaque, plaque(ord(m(oct(1.24, 0.2, 1.54, 1.0, 0.07))), 0.08, 0.02), 0.18);
    surFace('corps', Z.plaque, plaque(ord(m(oct(1.24, 1.12, 1.54, 1.86, 0.07))), 0.08, 0.02), 0.18);
    for (const v of [0.28, 0.9, 1.22, 1.76]) for (const x of [1.29, 1.49]) surFace('corps', Z.acier, boulon([s * x, v, 0], [0, 0, 1]), 0.27);
    surFace('corps', Z.meca, barre([s * 1.2, 0.08, 0], [s * 1.2, 2.0, 0], 0.035), 0.22);
    surFace('corps', Z.ambre, bloc(0.05, 0.22, 0.04, s * 1.2, 1.06, 0), 0.27);
  }
  surFace('corps', Z.peint, plaque([[-0.76, 2.4], [0.76, 2.4], [0.98, 2.52], [0.6, 2.66], [-0.6, 2.66], [-0.98, 2.52]], 0.24, 0.045), -0.04);
  surFace('corps', Z.meca, plaque([[-0.5, 2.44], [0.5, 2.44], [0.34, 2.57], [-0.34, 2.57]], 0.07, 0.018), 0.19);
  surFace('corps', Z.peint, plaque(oct(-1.5, -0.24, 1.5, -0.02, 0.06), 0.2, 0.035), -0.06);          // seuil

  // ------------------------------------------------------------ le nez : encadrement du pare-brise et blindage
  const v2 = Math.SQRT1_2;
  // (u = x, v = y·√2, w vers l'intérieur) sur la paroi avant inclinée à 45°
  const NEZ = new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, v2, v2), new THREE.Vector3(0, -v2, v2)).setPosition(0, 0, -5.12);
  const surNez = (zone, liste, w = 0) => pose('corps', zone, transformer(liste, NEZ.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, w))));
  const enV = l => l.map(([x, y]) => [x, y / v2]);
  const baie = [[-1.2, 1.02], [1.2, 1.02], [1.12, 1.78], [0.6, 2.15], [-0.6, 2.15], [-1.12, 1.78]];
  const VB = enV(baie);
  surNez(Z.meca, plaque(elargir(VB, 0.14), 0.19, 0.025, [VB]), -0.028);                              // dormant, d'une paroi à l'autre
  surNez(Z.peint, plaque(elargir(VB, 0.25), 0.07, 0.022, [elargir(VB, 0.07)]), -0.075);             // bourrelet extérieur
  surNez(Z.console, plaque(elargir(VB, 0.17), 0.05, 0.014, [elargir(VB, -0.02)]), 0.14);             // garniture intérieure
  for (const p of elargir(VB, 0.16)) surNez(Z.acier, boulon([p[0], p[1], 0], [0, 0, -1], 0.032), -0.08);
  for (const [a, b] of [[VB[0], VB[1]], [VB[3], VB[4]]]) for (let t = 0.14; t < 0.9; t += 0.18) surNez(Z.acier, boulon([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + (a[1] > 2.5 ? 0.16 : -0.16), 0], [0, 0, -1]), -0.08);
  for (const x of [-0.56, 0.56]) surNez(Z.meca, barre([x * 1.08, VB[0][1], 0], [x * 0.9, VB[3][1], 0], 0.026), 0.07);
  surNez(Z.plaque, plaque(enV([[-1.2, 0.46], [1.2, 0.46], [1.36, 0.62], [1.36, 0.82], [0.62, 0.84], [0.48, 0.74], [-0.48, 0.74], [-0.62, 0.84], [-1.36, 0.82], [-1.36, 0.62]]), 0.12, 0.035), -0.09);
  surNez(Z.plaque, plaque(enV([[-0.62, 2.32], [0.62, 2.32], [0.44, 2.52], [-0.44, 2.52]]), 0.11, 0.03), -0.085);
  for (const [x, y, z] of PHARES) {
    pose('corps', Z.noir, bloc(0.38, 0.24, 0.28, x, y, z + 0.16, 0.05));
    pose('corps', Z.phare, bloc(0.27, 0.14, 0.05, x, y, z + 0.015, 0.015));
    for (const d of [-0.05, 0.05]) pose('corps', Z.meca, bloc(0.012, 0.16, 0.02, x + d, y, z - 0.015, 0.004));
  }

  // ------------------------------------------------------------ le ventre : patins et trappes techniques
  for (const s of [-1, 1]) {
    pose('corps', Z.meca, bloc(0.24, 0.14, 4.4, s * 1.0, 0.02, -0.5, 0.045));
    for (const z of [-2.5, -0.9, 0.7]) pose('corps', Z.noir, bloc(0.36, 0.1, 0.5, s * 1.0, 0.07, z, 0.03));
  }
  for (const z of [-2.2, -0.4, 1.4]) { pose('corps', Z.plaque, bloc(1.3, 0.08, 1.4, 0, -0.01, z, 0.028)); for (const x of [-0.55, 0.55]) for (const d of [-0.58, 0.58]) pose('corps', Z.acier, boulon([x, -0.055, z + d], [0, -1, 0])); }

  // ------------------------------------------------------------ nacelles : moteurs, radiateurs, feux, vérins
  for (const s of [-1, 1]) {
    const B = (zone, w, h, d, x, y, z, c, rz = 0, rx = 0) => pose(s, zone, bloc(w, h, d, s * x, y, z, c, rx, 0, -s * rz));
    // le bloc moteur noir et sa carapace
    B(Z.noir, 0.56, 0.5, 2.2, 2.5, 1.72, 2.55, 0.07);
    for (const [z, d] of [[1.75, 0.5], [2.4, 0.66], [3.16, 0.7]]) { B(Z.noir, 0.46, 0.09, d, 2.5, 2.0, z, 0.03); B(Z.meca, 0.07, 0.34, d - 0.12, 2.815, 1.72, z, 0.02); }
    for (let z = 1.62; z < 3.5; z += 0.3) for (const x of [2.33, 2.67]) pose(s, Z.acier, boulon([s * x, 2.05, z], [0, 1, 0], 0.022));
    // phare blanc intense à l'arrière du bloc, dans son boîtier peint
    B(Z.peint, 0.72, 0.82, 0.32, 2.5, 1.72, 3.76, 0.1);
    B(Z.noir, 0.58, 0.68, 0.06, 2.5, 1.72, 3.92, 0.025);
    B(Z.blanc, 0.48, 0.58, 0.04, 2.5, 1.72, 3.955, 0.02);
    for (const d of [-0.045, 0.045]) B(Z.meca, 0.018, 0.54, 0.02, 2.5 + d, 1.72, 3.985, 0.005);
    // et un plus petit à l'avant
    B(Z.peint, 0.46, 0.44, 0.22, 2.5, 1.7, 1.38, 0.07);
    B(Z.phare, 0.28, 0.24, 0.04, 2.5, 1.7, 1.255, 0.014);
    // le berceau qui porte le moteur
    B(Z.meca, 0.44, 0.24, 1.9, 2.52, 1.37, 2.55, 0.05);
    B(Z.peint, 0.22, 0.24, 2.9, 2.78, 1.44, 2.55, 0.07);
    // radiateur : de grandes ailettes noires inclinées entre la coque et le moteur
    B(Z.noir, 0.86, 0.07, 2.3, 2.16, 1.08, 2.45, 0.02, -0.62);
    for (let i = 0; i < 12; i++) B(Z.meca, 0.86, 0.24, 0.07, 2.12, 1.18, 1.43 + i * 0.187, 0.018, -0.62);
    for (const z of [1.28, 3.64]) B(Z.peint, 0.98, 0.3, 0.12, 2.14, 1.14, z, 0.045, -0.62);
    // le grand carénage évasé, qui descend vers le large
    {
      const prof = [[2.62, 1.5], [2.9, 1.52], [3.5, 1.02], [3.62, 0.86], [3.46, 0.8], [3.24, 0.98], [2.9, 1.24], [2.66, 1.26]];
      pose(s, Z.peint, transformer(plaque(prof, 2.75, 0.06), new THREE.Matrix4().makeTranslation(0, 0, 1.15)).map(t => s > 0 ? t : [t[0], t[2], t[1]].map(p => [-p[0], p[1], p[2]])));
      for (const z of [1.5, 2.25, 3.0, 3.6]) B(Z.plaque, 0.64, 0.07, 0.4, 3.2, 1.34, z, 0.024, -0.69);
      for (const z of [1.25, 3.8]) for (const x of [2.8, 3.3]) pose(s, Z.acier, boulon([s * x, x < 3 ? 1.54 : 1.19, z], [s * 0.64, 0.77, 0], 0.028));
    }
    B(Z.plaque, 0.14, 0.5, 2.4, 2.96, 0.55, 2.45, 0.05, 0.34);
    // durites de refroidissement, ailettes fines, tuyère à brides et trappes de visite
    for (const [z, h] of [[1.9, 0], [2.6, 0.04], [3.3, -0.03]]) pose(s, Z.noir, tube([[s * 2.24, 1.86 + h, z], [s * 2.0, 1.9 + h, z + 0.06], [s * 1.82, 1.62, z + 0.1], [s * 1.72, 1.3, z + 0.08]], 0.05, 8, 18));
    for (const [y, ray] of [[1.5, 0.028], [1.6, 0.017]]) pose(s, Z.acier, tube([[s * 2.2, y, 1.4], [s * 2.18, y + 0.03, 2.5], [s * 2.2, y, 3.62]], ray, 7, 12));
    for (const z of [1.9, 2.6, 3.3]) B(Z.meca, 0.1, 0.2, 0.08, 2.2, 1.55, z, 0.02);
    for (let i = 0; i < 24; i++) B(Z.noir, 0.8, 0.14, 0.018, 2.14, 1.16, 1.38 + i * 0.094, 0.005, -0.62);
    for (const [ray, e, z] of [[0.2, 0.08, 3.98], [0.15, 0.14, 4.02]]) pose(s, e < 0.1 ? Z.acier : Z.noir, rouleau(ray, e, 16, 0.02, new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(s * 2.22, 1.3, z - 0.12)));
    for (let k = 0; k < 8; k++) pose(s, Z.acier, boulon([s * 2.22 + Math.cos(k * Math.PI / 4) * 0.175, 1.3 + Math.sin(k * Math.PI / 4) * 0.175, 3.9], [0, 0, 1], 0.016));
    for (const [y, z] of [[1.72, 1.9], [1.72, 2.7], [1.72, 3.3]]) { B(Z.plaque, 0.03, 0.24, 0.34, 2.865, y, z, 0.01); for (const dy of [-0.09, 0.09]) for (const dz of [-0.13, 0.13]) pose(s, Z.acier, boulon([s * 2.88, y + dy, z + dz], [s, 0, 0], 0.012)); }
    // voyants ambrés
    for (const [x, y, z] of [[2.8, 1.18, 1.25], [2.8, 1.18, 3.86], [2.24, 0.72, 3.9]]) { pose(s, Z.meca, rouleau(0.07, 0.08, 12, 0.012, new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(s * x, y, z))); pose(s, Z.ambre, rouleau(0.045, 0.04, 12, 0.01, new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(s * x, y, z + 0.055))); }
    // bras : la tige suit la nacelle, le fourreau reste sur la coque
    for (const z of [1.5, 3.15]) {
      pose(s, Z.acier, barre([s * 1.62, 1.07, z], [s * 2.5, 1.07, z], 0.075, 14));
      pose(s, Z.meca, bloc(0.2, 0.3, 0.3, s * 2.46, 1.07, z, 0.05));
      pose('corps', Z.meca, bloc(0.34, 0.3, 0.44, s * 1.98, 1.07, z, 0.06));
      pose('corps', Z.noir, rouleau(0.115, 0.1, 14, 0.02, new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(s * 2.18, 1.07, z)));
      for (const d of [-0.15, 0.15]) pose('corps', Z.acier, boulon([s * 2.02, 1.23, z + d], [0, 1, 0], 0.022));
    }
    pose(s, Z.noir, barre([s * 2.12, 0.66, 2.3], [s * 2.7, 0.9, 2.3], 0.06));
    pose(s, Z.acier, barre([s * 2.55, 0.838, 2.3], [s * 2.86, 0.97, 2.3], 0.035));
  }

  // ------------------------------------------------------------ la soute
  pose('corps', Z.sol, bloc(3.0, 0.04, 6.74, 0, PLANCHER - 0.02, 0.36, 0.008));
  pose('corps', Z.mecaC, bloc(0.05, 0.02, 6.1, -0.6, PLANCHER + 0.008, 0.66, 0.006), bloc(0.05, 0.02, 6.1, 0.6, PLANCHER + 0.008, 0.66, 0.006));
  {                                                                              // picots antidérapants
    const picot = bloc(0.05, 0.022, 0.05, 0, 0, 0, 0.012), l = [];
    for (let z = -1.75, j = 0; z < 3.6; z += 0.115, j++) for (let x = -0.5 + (j % 2) * 0.06; x <= 0.51; x += 0.12) l.push(...picot.map(t => t.map(p => [p[0] + x, p[1] + PLANCHER + 0.006, p[2] + z])));
    ajouter('corps', l, Z.sol);
  }
  for (const s of [-1, 1]) {
    // banquettes : caisson, quatre assises et quatre dossiers
    pose('corps', Z.cabine, bloc(0.56, 0.34, 3.4, s * 1.33, 0.45, 1.9, 0.04));
    for (let i = 0; i < 4; i++) {
      const z = 0.62 + i * 0.85;
      pose('corps', Z.coussin, bloc(0.54, 0.13, 0.8, s * 1.3, 0.68, z, 0.045), bloc(0.14, 0.56, 0.8, s * 1.55, 1.08, z, 0.055, 0, 0, -s * 0.16));
      pose('corps', Z.mecaC, bloc(0.04, 0.1, 0.5, s * 1.042, 0.46, z, 0.01));
      pose('corps', Z.ambre, bloc(0.012, 0.016, 0.18, s * 1.02, 0.46, z, 0.004));
    }
    pose('corps', Z.bandeau, bloc(0.015, 0.025, 3.2, s * 1.06, 0.31, 1.9, 0.005));
    pose('corps', Z.mecaC, tube([[s * 1.4, 1.62, 0.3], [s * 1.4, 1.62, 1.9], [s * 1.4, 1.62, 3.5]], 0.025, 8, 12));
    // coffres en hauteur et bandeaux lumineux
    for (const [z0, z1] of [[-0.74, 0.58], [0.76, 2.02], [2.2, 3.46]]) {
      // des coffres à faces planes, posés au rayon : leurs arêtes restent nettes
      const a = s * 55 * DEG, R1 = rayonInterieur(a), zm = (z0 + z1) / 2, sur = e => [Math.sin(a) * (R1 + e), AXE + Math.cos(a) * (R1 + e), zm];
      pose('corps', Z.cabine, bloc(0.5, 0.15, z1 - z0 - 0.08, ...sur(-0.15), 0.03, 0, 0, -a));
      pose('corps', Z.cabine, bloc(0.4, 0.026, z1 - z0 - 0.2, ...sur(-0.232), 0.008, 0, 0, -a));
      const r = R1 - 0.255;
      pose('corps', Z.acierC, bloc(0.05, 0.03, 0.26, Math.sin(a) * r, AXE + Math.cos(a) * r, (z0 + z1) / 2, 0.01, 0, 0, -a));
    }
    const u0 = s * 22.5 * DEG * R0, u1 = s * 28 * DEG * R0;
    courbe('corps', Z.mecaC, oct(Math.min(u0, u1) - 0.05, -0.82, Math.max(u0, u1) + 0.05, 3.5, 0.03), -0.11, -0.05, { rayon: rayonInterieur, c: 0.014 });
    courbe('corps', Z.bandeau, oct(Math.min(u0, u1) + 0.035, -0.72, Math.max(u0, u1) - 0.035, 3.4, 0.015), -0.122, -0.104, { rayon: rayonInterieur, c: 0.005 });
  }
  // l'habillage : grands caissons entre les couples, séparés par des joints profonds
  const COUPLES = [-0.9, 0.67, 2.11, 3.52];
  // une doublure continue derrière les panneaux : les joints ne montrent jamais la coque brute
  courbe('corps', Z.cloison, oct(-118 * DEG * R0, -1.02, 118 * DEG * R0, 3.64, 0.02), -0.052, -0.024, { rayon: rayonInterieur, c: 0.006 });
  // et jusqu'au plan incliné de la porte arrière
  courbe('corps', Z.cabine, oct(-118 * DEG * R0, 2.55, 118 * DEG * R0, 3.72, 0.02), -0.058, -0.03, { rayon: rayonInterieur, c: 0.006, cisaille: PENTE });
  for (const [z0, z1] of [[-1.0, 0.64], [0.7, 2.08], [2.14, 3.62], [-2.95, -1.12]]) for (const [b0, b1] of [[-19, 19], [21, 63], [65, 108], [-63, -21], [-108, -65]]) {
    const u0 = b0 * DEG * R0, u1 = b1 * DEG * R0, avant = z1 < -1;
    if (avant && b0 > -20 && b0 < 0) continue;                       // au-dessus du pilote : le plafonnier
    if (avant && (b0 > 60 || b0 < -100)) continue;                   // sous le pare-brise : les consoles
    courbe('corps', Z.cabine, oct(u0, z0 + (avant ? 0.35 : 0.02), u1, z1 - 0.02, 0.09), -0.07, 0.02, { rayon: rayonInterieur, c: 0.022 });
    for (const a of [b0 + 4, b1 - 4]) for (const z of [z0 + (avant ? 0.47 : 0.14), z1 - 0.14]) clou(a * DEG, z, -0.07, 'corps', rayonInterieur, true);
  }
  // couples : les arceaux de la charpente intérieure
  for (const z of COUPLES) {
    courbe('corps', Z.mecaC, oct(-110 * DEG * R0, z - 0.082, 110 * DEG * R0, z + 0.082, 0.03), -0.125, -0.02, { rayon: rayonInterieur, c: 0.02 });
    for (let a = -96; a <= 96; a += 16) clou(a * DEG, z, -0.125, 'corps', rayonInterieur, true);
  }

  // faisceaux de câbles sous les coffres et au faîte, tenus par des colliers ; gaines le long des couples
  {
    const P = (a, z, retrait) => { const r = rayonInterieur(a * DEG) - retrait; return [Math.sin(a * DEG) * r, AXE + Math.cos(a * DEG) * r, z]; };
    const arrets = [-0.86, 0.02, 0.67, 1.4, 2.11, 2.82, 3.46];
    for (const s of [-1, 1]) {
      for (const [a, ray, zone] of [[33, 0.022, Z.noirC], [36.5, 0.015, Z.noirC], [39, 0.01, Z.olivec], [72, 0.018, Z.noirC], [96, 0.028, Z.noirC]]) {
        const pts = [];
        arrets.forEach((z, i) => { pts.push(P(s * a, z, 0.105)); if (i + 1 < arrets.length) pts.push(P(s * (a + (i % 2 ? 0.8 : -0.8)), (z + arrets[i + 1]) / 2, 0.118)); });
        pose('corps', zone, tube(pts, ray, 5, 42));
      }
      for (const z of [0.02, 1.4, 2.82]) for (const a of [36, 72, 96]) { const [x, y] = P(s * a, z, 0.11); pose('corps', Z.acierC, bloc(0.04, 0.16, 0.05, x, y, z, 0.01, 0, 0, -s * a * DEG)); }
      // deux gaines annelées qui montent du plancher à la voûte
      for (const z of [0.5, 2.28]) {
        pose('corps', Z.noirC, tube([108, 92, 76, 60, 46, 30].map((a, i) => P(s * a, z + Math.sin(i * 1.3) * 0.025, 0.115)), 0.032, 7, 30));
        for (const a of [100, 84, 68, 52, 38]) { const [x, y] = P(s * a, z, 0.115); pose('corps', Z.mecaC, rouleau(0.043, 0.03, 10, 0.006, new THREE.Matrix4().makeRotationZ(-s * (a + 90) * DEG).setPosition(x, y, z))); }
      }
    }
    // le matériel accroché aux parois, au-dessus des dossiers : repère posé sur la paroi (x = vers l'axe)
    const surParoi = (s, a, z, liste, zone) => {
      const [x, y] = P(s * a, z, 0.1), m = new THREE.Matrix4().makeRotationZ(s > 0 ? Math.PI - (a - 90) * DEG : (a - 90) * -DEG).setPosition(x, y, z);
      pose('corps', zone, transformer(liste, m));
    };
    const coffret = (s, z, led) => {
      surParoi(s, 80, z, bloc(0.13, 0.4, 0.5, 0.03, 0, 0, 0.035), Z.olivec);
      surParoi(s, 80, z, bloc(0.025, 0.32, 0.4, 0.1, 0, 0, 0.012), Z.cloison);
      surParoi(s, 80, z, bloc(0.04, 0.035, 0.18, 0.125, -0.07, 0, 0.012), Z.noirC);
      for (const dz of [-0.17, 0.17]) for (const dy of [-0.13, 0.13]) surParoi(s, 80, z + dz, boulon([0.115, dy, 0], [1, 0, 0], 0.014), Z.acierC);
      surParoi(s, 80, z + 0.12, bloc(0.012, 0.022, 0.05, 0.117, 0.1, 0, 0.003), led);
    };
    const grille = (s, z) => {
      surParoi(s, 78, z, bloc(0.07, 0.42, 0.56, 0.02, 0, 0, 0.022), Z.mecaC);
      for (let k = -3; k <= 3; k++) surParoi(s, 78, z, bloc(0.03, 0.022, 0.46, 0.065, k * 0.052, 0, 0.007), Z.noirC);
    };
    const bouteilles = (s, z) => {
      for (const dz of [-0.13, 0.13]) {
        surParoi(s, 82, z + dz, rouleau(0.075, 0.46, 12, 0.035, new THREE.Matrix4().makeTranslation(0.05, 0, 0)), Z.rougeC);
        surParoi(s, 82, z + dz, rouleau(0.028, 0.08, 8, 0.008, new THREE.Matrix4().makeTranslation(0.05, 0.27, 0)), Z.acierC);
      }
      for (const dy of [-0.12, 0.12]) surParoi(s, 82, z, bloc(0.025, 0.04, 0.48, 0.13, dy, 0, 0.008), Z.noirC);
    };
    const ecranParoi = (s, z) => {
      surParoi(s, 78, z, bloc(0.08, 0.34, 0.46, 0.02, 0, 0, 0.028), Z.console);
      surParoi(s, 78, z, bloc(0.012, 0.22, 0.34, 0.064, 0.02, 0, 0.004), Z.noirC);
      for (let i = 0; i < 4; i++) surParoi(s, 78, z - 0.04 + (i % 2) * 0.05, bloc(0.006, 0.012, 0.2 - i * 0.025, 0.072, 0.09 - i * 0.045, 0, 0.002), Z.cyan);
      for (let i = 0; i < 3; i++) surParoi(s, 78, z - 0.1 + i * 0.1, bloc(0.02, 0.03, 0.05, 0.07, -0.135, 0, 0.007), i ? Z.acierC : Z.ambre);
    };
    coffret(-1, -0.35, Z.cyan); grille(-1, 1.0); bouteilles(-1, 1.82); coffret(-1, 3.0, Z.ambre);
    ecranParoi(1, -0.35); coffret(1, 1.02, Z.ambre); grille(1, 1.86); bouteilles(1, 3.05);
    // harnais sur les dossiers, sangles et boucles
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) for (const dz of [-0.17, 0.17]) {
      const z = 0.62 + i * 0.85 + dz;
      pose('corps', Z.noirC, bloc(0.018, 0.46, 0.055, s * 1.47, 1.08, z, 0.006, 0, 0, -s * 0.16));
      pose('corps', Z.acierC, bloc(0.03, 0.05, 0.07, s * 1.455, 0.98, z, 0.008, 0, 0, -s * 0.16));
    }
    // trappes de plancher de part et d'autre de l'allée
    for (const s of [-1, 1]) for (const z of [-0.2, 1.6]) {
      pose('corps', Z.mecaC, bloc(0.3, 0.012, 0.9, s * 0.82, PLANCHER + 0.004, z, 0.004));
      for (let k = -3; k <= 3; k++) pose('corps', Z.noirC, bloc(0.24, 0.006, 0.045, s * 0.82, PLANCHER + 0.012, z + k * 0.115, 0.002));
      for (const dz of [-0.41, 0.41]) for (const dx of [-0.11, 0.11]) pose('corps', Z.acierC, boulon([s * 0.82 + dx, PLANCHER + 0.012, z + dz], [0, 1, 0], 0.014));
    }
  }

  // cloison entre la soute et le poste, avec son passage
  {
    const bord = [];
    for (let y = PLANCHER; y < 2.6; y += 0.2) bord.push([demiLargeur(y) - 0.005, y]);
    const dessus = [];
    for (let a = 34; a >= -34; a -= 8) dessus.push([Math.sin(a * DEG) * 1.44, AXE + Math.cos(a * DEG) * 1.44]);
    const U = [[0.64, PLANCHER], ...bord.filter(p => p[1] < 2.44), ...dessus, ...bord.filter(p => p[1] < 2.44).reverse().map(([x, y]) => [-x, y]), [-0.64, PLANCHER], [-0.64, 1.9], [-0.42, 2.18], [0.42, 2.18], [0.64, 1.9]];
    pose('corps', Z.cloison, transformer(plaque(U, 0.12, 0.025), new THREE.Matrix4().makeTranslation(0, 0, -1.06)));
    const cadre = [[0.64, PLANCHER], [0.76, PLANCHER], [0.76, 1.95], [0.48, 2.3], [-0.48, 2.3], [-0.76, 1.95], [-0.76, PLANCHER], [-0.64, PLANCHER], [-0.64, 1.9], [-0.42, 2.18], [0.42, 2.18], [0.64, 1.9]];
    pose('corps', Z.mecaC, transformer(plaque(cadre, 0.18, 0.03), new THREE.Matrix4().makeTranslation(0, 0, -1.09)));
    for (const s of [-1, 1]) {
      pose('corps', Z.cyan, bloc(0.014, 1.5, 0.02, s * 0.70, 1.15, -0.9, 0.004));
      pose('corps', Z.cabine, bloc(0.4, 0.7, 0.06, s * 1.12, 1.2, -0.9, 0.018));
      for (let i = 0; i < 5; i++) pose('corps', i % 3 ? Z.cyan : Z.ambre, bloc(0.2, 0.022, 0.012, s * 1.12, 1.4 - i * 0.09, -0.866, 0.004));
    }
  }

  // ------------------------------------------------------------ le poste de pilotage
  {
    const [sx, sz] = SIEGE;
    pose('corps', Z.mecaC, rouleau(0.22, 0.06, 20, 0.018, new THREE.Matrix4().makeTranslation(sx, PLANCHER + 0.03, sz)), rouleau(0.1, 0.36, 16, 0.02, new THREE.Matrix4().makeTranslation(sx, PLANCHER + 0.22, sz)));
    pose('corps', Z.console, bloc(0.66, 0.1, 0.62, sx, 0.74, sz, 0.035));
    pose('corps', Z.coussin, bloc(0.54, 0.09, 0.54, sx, 0.82, sz, 0.035));
    pose('corps', Z.console, bloc(0.68, 0.96, 0.14, sx, 1.24, sz + 0.34, 0.05, 0.14));
    pose('corps', Z.coussin, bloc(0.44, 0.74, 0.09, sx, 1.2, sz + 0.25, 0.035, 0.14), bloc(0.3, 0.2, 0.1, sx, 1.78, sz + 0.36, 0.04, 0.14));
    for (const s of [-1, 1]) {
      pose('corps', Z.console, bloc(0.11, 0.1, 0.56, sx + s * 0.4, 0.99, sz - 0.02, 0.035));
      pose('corps', Z.mecaC, bloc(0.06, 0.24, 0.1, sx + s * 0.4, 0.84, sz + 0.14, 0.02), barre([sx + s * 0.4, 1.02, sz - 0.24], [sx + s * 0.4, 1.17, sz - 0.28], 0.022));
      pose('corps', Z.noir, rouleau(0.038, 0.08, 12, 0.014, new THREE.Matrix4().makeTranslation(sx + s * 0.4, 1.2, sz - 0.29)));
      pose('corps', Z.coussin, bloc(0.09, 0.62, 0.2, sx + s * 0.31, 1.3, sz + 0.27, 0.035, 0.14));
    }
    // la planche de bord, d'un flanc à l'autre sous le pare-brise
    const coupe = [[-3.98, 0.9], [-3.86, 1.0], [-3.22, 1.05], [-3.02, 0.9], [-3.02, 0.7], [-3.75, 0.62]];
    const prisme = (pts, largeur, x, c) => transformer(plaque(pts, largeur, c), new THREE.Matrix4().makeRotationY(-Math.PI / 2).setPosition(x + largeur / 2, 0, 0));
    pose('corps', Z.console, prisme(coupe, 2.5, 0, 0.035));
    pose('corps', Z.mecaC, bloc(2.46, 0.035, 0.05, 0, 0.885, -3.005, 0.012));
    pose('corps', Z.cyan, bloc(2.3, 0.008, 0.012, 0, 0.862, -2.985, 0.003));
    // le capot de l'écran
    pose('corps', Z.console, bloc(0.94, 0.025, 0.16, 0, 1.3, -3.3, 0.009, -0.42), bloc(0.025, 0.24, 0.14, -0.46, 1.18, -3.26, 0.008, -0.42), bloc(0.025, 0.24, 0.14, 0.46, 1.18, -3.26, 0.008, -0.42));
    for (const s of [-1, 1]) {
      // consoles latérales : cadrans, touches, manettes
      pose('corps', Z.console, bloc(0.72, 0.12, 0.64, s * 1.02, 0.92, -2.82, 0.04, 0.2), bloc(0.6, 0.32, 0.5, s * 1.08, 0.72, -2.8, 0.04));
      for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) {
        const x = s * (0.8 + i * 0.1), z = -3.0 + j * 0.1, y = 0.985 - (z + 2.82) * 0.2;
        pose('corps', (i * 3 + j) % 11 === 0 ? Z.ambre : (i + j * 2) % 7 === 0 ? Z.rouge : (i + j) % 4 === 0 ? Z.cyan : Z.mecaC, bloc(0.066, 0.028, 0.066, x, y, z, 0.01, 0.2));
      }
      for (let i = 0; i < 3; i++) pose('corps', Z.acierC, barre([s * (0.86 + i * 0.16), 0.99, -2.58], [s * (0.86 + i * 0.16), 1.08, -2.62], 0.012), rouleau(0.022, 0.035, 10, 0.008, new THREE.Matrix4().makeTranslation(s * (0.86 + i * 0.16), 1.095, -2.627)));
      // rampes de voyants sur la planche
      for (let i = 0; i < 7; i++) pose('corps', i % 4 === 1 ? Z.ambre : Z.cyan, bloc(0.05, 0.012, 0.03, s * (0.6 + i * 0.085), 1.052, -3.38, 0.005));
      for (const x of [0.66, 0.98]) {
        const m = new THREE.Matrix4().makeRotationX(0.75).setPosition(s * x, 1.07, -3.18);
        pose('corps', Z.mecaC, transformer(plaque(oct(-0.13, -0.085, 0.13, 0.085, 0.03), 0.03, 0.008, [oct(-0.11, -0.065, 0.11, 0.065, 0.02)]), m.clone().multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2))));
        for (let i = 0; i < 4; i++) pose('corps', Z.cyan, bloc(0.16 - i * 0.025, 0.006, 0.01, s * x - 0.02 * i, 1.058 + 0.012 * i, -3.14 - i * 0.03, 0.002, 0.75));
      }
      // montants du poste
      pose('corps', Z.mecaC, barre([s * 1.36, 1.0, -3.6], [s * 1.25, 2.2, -2.5], 0.045));
    }
    // plafonnier du poste : une rangée de commutateurs
    pose('corps', Z.console, bloc(1.3, 0.09, 0.4, 0, 2.5, -2.05, 0.03, -0.18));
    for (let i = 0; i < 11; i++) for (let j = 0; j < 2; j++) pose('corps', (i + j * 3) % 5 === 0 ? Z.ambre : Z.acierC, bloc(0.035, 0.03, 0.05, -0.55 + i * 0.11, 2.45 - j * 0.02, -2.13 + j * 0.16, 0.008, -0.18));
  }

  // ------------------------------------------------------------ la rampe : dessus antidérapant, flancs, dos
  const FACE2 = (zone, liste, w) => surFace('trappe', zone, liste, w);
  FACE2(Z.sol, bloc(1.24, 2.18, 0.03, 0, 1.15, 0, 0.008), -0.092);
  {
    const picot = bloc(0.046, 0.046, 0.026, 0, 0, 0, 0.012), l = [];
    for (let v = 0.16, j = 0; v < 2.18; v += 0.095, j++) for (let x = -0.54 + (j % 2) * 0.05; x <= 0.55; x += 0.1) l.push(...picot.map(t => t.map(p => [p[0] + x, p[1] + v, p[2]])));
    FACE2(Z.sol, l, -0.112);
  }
  for (const s of [-1, 1]) {
    FACE2(Z.plaque, plaque(oct(s > 0 ? 0.66 : -0.96, 0.08, s > 0 ? 0.96 : -0.66, 2.02, 0.05), 0.055, 0.016), -0.125);
    FACE2(Z.peint, bloc(0.07, 2.02, 0.11, s * 1.075, 1.06, 0, 0.022), -0.1);
    FACE2(Z.bandeau, bloc(0.014, 1.8, 0.012, s * 0.645, 1.1, 0, 0.004), -0.105);
    for (const v of [0.2, 0.75, 1.3, 1.9]) for (const x of [0.72, 0.9]) FACE2(Z.acier, boulon([s * x, v, 0], [0, 0, -1], 0.022), -0.13);
    FACE2(Z.acier, barre([s * 0.7, 0.04, 0], [s * 1.08, 0.04, 0], 0.055), 0.02);
  }
  FACE2(Z.plaque, plaque(oct(-0.86, 0.22, 0.86, 1.86, 0.14), 0.09, 0.028, [oct(-0.34, 0.72, 0.34, 1.36, 0.1)]), 0.06);
  FACE2(Z.meca, plaque(oct(-0.31, 0.75, 0.31, 1.33, 0.09), 0.08, 0.022), 0.08);
  FACE2(Z.acier, barre([-0.16, 1.04, 0], [0.16, 1.04, 0], 0.028), 0.19);
  for (const x of [-0.16, 0.16]) FACE2(Z.meca, bloc(0.07, 0.07, 0.06, x, 1.04, 0, 0.015), 0.17);
  FACE2(Z.ambre, bloc(0.16, 0.03, 0.02, 0, 1.22, 0, 0.006), 0.165);
  for (const x of [-0.72, -0.36, 0, 0.36, 0.72]) for (const v of [0.34, 1.74]) FACE2(Z.acier, boulon([x, v, 0], [0, 0, 1]), 0.15);

  // ------------------------------------------------------------ assemblage
  const racine = new THREE.Group();
  // le vaisseau masque beaucoup et son nuanceur coûte : d'abord sa profondeur seule, puis lui avant tout le reste
  const profondeur = new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 });
  const prepasses = [];
  const maille = (l, parent, decalage) => {
    const g = mergeGeometries(l); l.forEach(x => x.dispose());
    if (decalage) g.translate(...decalage.map(v => -v));
    const m = new THREE.Mesh(g, matiere); m.renderOrder = -1; parent.add(m);
    const p = new THREE.Mesh(g, profondeur); p.renderOrder = -2; m.add(p); prepasses.push(p);
    return m;
  };
  maille(lots.corps, racine);
  const trappe = new THREE.Group(); trappe.position.set(...CHARNIERE); racine.add(trappe);
  maille(lots.trappe, trappe, CHARNIERE);
  const nacelles = [-1, 1].map(s => { const g = new THREE.Group(); g.userData.s = s; racine.add(g); maille(lots[s], g); return g; });

  // le halo des feux blancs
  const disque = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d'), d = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (let i = 0; i <= 10; i++) { const t = i / 10; d.addColorStop(t, `rgba(255,255,255,${(Math.exp(-t * t * 6.5) - Math.exp(-6.5)).toFixed(3)})`); }
    g.fillStyle = d; g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  })();
  const halo = (parent, x, y, z, taille, force) => {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: disque, color: new THREE.Color(0xcfe8ff).multiplyScalar(force), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    m.position.set(x, y, z); m.scale.set(taille * 0.8, taille, 1); parent.add(m); return m;
  };
  const halos = nacelles.map((g, i) => halo(g, (i ? 1 : -1) * 2.5, 1.72, 4.1, 1.7, 0.2));
  const halosPhares = PHARES.map(([x, y, z]) => halo(racine, x, y, z - 0.14, 1.1, 0.3));

  /** La vitre : le contour de la baie, au milieu de l'épaisseur de la paroi. */
  const vitre = (() => {
    const g = new THREE.ShapeGeometry(new THREE.Shape(elargir(VB, 0.02).map(p => new THREE.Vector2(p[0], p[1]))));
    g.applyMatrix4(NEZ.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.075)));
    return g;
  })();

  return {
    racine, trappe, nacelles, vitre, halos, halosPhares, prepasses, textures: [disque],
    /** ouverture : 0 fermée, 1 posée sur le quai (declivite en radians). */
    rampe(ouverture, declivite = 0.06) { trappe.rotation.x = (Math.PI / 2 + declivite - ANGLE_ARRIERE) * ouverture; },
    /** 0 repliées contre la coque, 1 déployées. */
    deployer(k) {
      for (const n of nacelles) {
        const s = n.userData.s, a = s * 0.2 * k, c = Math.cos(a), si = Math.sin(a), px = s * 2.45, py = 1.4;
        n.rotation.z = a;                                   // bascule autour de son berceau, puis s'écarte
        n.position.set(px - (px * c - py * si) + s * 0.72 * k, py - (px * si + py * c) + 0.16 * k, 0);
      }
    },
  };
}
